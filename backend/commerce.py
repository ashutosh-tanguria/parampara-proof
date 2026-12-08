"""Transactional catalogue checkout and isolated test-mode payments."""
import json
import time
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Header, Request
from pydantic import Field

from . import auth, payments
from .ecosystem import Body, approved, audit
from .errors import AppError

router = APIRouter(prefix="/api/shop")


class Quantity(Body):
    quantity: int = Field(ge=0, le=20)


class Stock(Body):
    available: int = Field(ge=0, le=1000000)


class Checkout(Body):
    idempotency_key: str = Field(pattern=r"^[a-zA-Z0-9_-]{16,80}$")


def restore_stock(conn, order_id):
    conn.execute("""UPDATE product_stock SET available=min(1000000, available + (
        SELECT quantity FROM product_order_items i WHERE i.order_id=? AND i.listing_id=product_stock.listing_id))
        WHERE listing_id IN (SELECT listing_id FROM product_order_items WHERE order_id=?)""", (order_id, order_id))


def expire(conn):
    for row in conn.execute("""UPDATE product_orders SET state='expired' WHERE state='pending'
                             AND expires_at<=? AND (mode='local_test' OR (mode='razorpay_test' AND gateway_id IS NULL
                                 AND gateway_claim_until IS NULL)) RETURNING id""", (int(time.time()),)).fetchall():
        restore_stock(conn, row["id"])


def cleanup(db):
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        expire(conn)


def buyer_order(conn, uid, order_id):
    row = conn.execute("SELECT * FROM product_orders WHERE id=? AND buyer_id=?", (order_id, uid)).fetchone()
    if not row:
        raise AppError(404, "order_missing", "This order is unavailable.")
    return row


def serialize(conn, row):
    items = conn.execute("SELECT listing_id,title,unit_price,quantity,fulfillment FROM product_order_items WHERE order_id=?",
                         (row["id"],))
    teaching = conn.execute("SELECT course_id,workshop_id,title FROM teaching_sales WHERE order_id=?", (row["id"],)).fetchone()
    offer = {"course" if teaching["course_id"] else "workshop": dict(teaching)} if teaching else {}
    return {key: row[key] for key in ("id", "state", "subtotal", "tax", "fees", "currency", "mode", "expires_at", "gateway_url")} | {
        "items": [dict(item) for item in items], **offer}


CART = """SELECT c.listing_id,l.owner_id,l.title,c.quantity,l.price_inr*100 unit_price,
         coalesce(s.available,0) available,l.is_demo,
         EXISTS(SELECT 1 FROM product_reviews r WHERE r.user_id=l.owner_id AND r.scope='seller'
                AND r.subject='' AND r.status='approved') AND NOT EXISTS (SELECT 1 FROM hidden_resources h
                WHERE h.resource_type='listing' AND h.resource_id=CAST(l.id AS TEXT)) seller_approved
         FROM cart_items c JOIN listings l ON l.id=c.listing_id
         LEFT JOIN product_stock s ON s.listing_id=l.id WHERE c.buyer_id=? ORDER BY l.id"""


@router.get("/status")
def status(request: Request):
    return {"checkout": payments.enabled(request.app.state.settings)}


@router.get("/listings/{lid}")
def availability(lid: int, request: Request):
    with request.app.state.db.connect() as conn:
        row = conn.execute("""SELECT l.owner_id,l.is_demo,coalesce(s.available,0) available
                             FROM listings l LEFT JOIN product_stock s ON s.listing_id=l.id WHERE l.id=?""", (lid,)).fetchone()
        if not row or conn.execute("SELECT 1 FROM hidden_resources WHERE resource_type='listing' AND resource_id=?", (str(lid),)).fetchone():
            raise AppError(404, "listing_missing", "This listing is unavailable.")
        verified = not row["is_demo"] and approved(conn, row["owner_id"], "seller")
        reviews = conn.execute("""SELECT f.rating,f.comment FROM product_feedback f JOIN product_orders o ON o.id=f.order_id
                 WHERE f.listing_id=? AND o.state='sandbox_paid' ORDER BY o.created_at DESC LIMIT 25""", (lid,))
        return {"available": row["available"] if verified else 0, "seller_approved": verified,
                "feedback": [dict(item) for item in reviews], "checkout": payments.enabled(request.app.state.settings)}


@router.put("/listings/{lid}/stock")
def stock(lid: int, req: Stock, request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT is_demo FROM listings WHERE id=? AND owner_id=?", (lid, user["id"])).fetchone()
        if not row or row["is_demo"] or not approved(conn, user["id"], "seller"):
            raise AppError(403, "seller_approval_required", "Approved sellers can set stock for their own listings.")
        conn.execute("""INSERT INTO product_stock VALUES (?,?) ON CONFLICT(listing_id) DO UPDATE SET available=excluded.available""",
                     (lid, req.available))
        audit(conn, user["id"], "stock_updated", str(lid))
    return {"ok": True}


@router.get("/cart")
def cart(request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        items = [dict(row) for row in conn.execute(CART, (user["id"],))]
        saved = [dict(row) for row in conn.execute("""SELECT l.id,l.title FROM saved_listings s JOIN listings l ON l.id=s.listing_id
                            WHERE s.buyer_id=? ORDER BY l.id LIMIT 100""", (user["id"],))]
        return {"items": items, "saved": saved, "subtotal": sum(item["quantity"] * item["unit_price"] for item in items)}


@router.put("/cart/{lid}")
def update_cart(lid: int, req: Quantity, request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if not req.quantity:
            conn.execute("DELETE FROM cart_items WHERE buyer_id=? AND listing_id=?", (uid, lid))
        else:
            row = conn.execute("SELECT owner_id,is_demo FROM listings WHERE id=?", (lid,)).fetchone()
            if not row or row["owner_id"] == uid or row["is_demo"] or not approved(conn, row["owner_id"], "seller"):
                raise AppError(409, "listing_unavailable", "This listing is unavailable for checkout.")
            if not conn.execute("SELECT 1 FROM cart_items WHERE buyer_id=? AND listing_id=?", (uid, lid)).fetchone():
                count = conn.execute("SELECT count(*) FROM cart_items WHERE buyer_id=?", (uid,)).fetchone()[0]
                if count >= 30:
                    raise AppError(409, "cart_full", "The cart can hold up to 30 different listings.")
            conn.execute("INSERT INTO cart_items VALUES (?,?,?) ON CONFLICT(buyer_id,listing_id) DO UPDATE SET quantity=excluded.quantity",
                         (uid, lid, req.quantity))
    return {"ok": True}


@router.put("/saved/{lid}/{state}")
def save_listing(lid: int, state: Literal["save","remove"], request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if state == "remove":
            conn.execute("DELETE FROM saved_listings WHERE buyer_id=? AND listing_id=?", (uid, lid))
        else:
            if not conn.execute("SELECT 1 FROM listings WHERE id=?", (lid,)).fetchone():
                raise AppError(404, "listing_missing", "This listing is unavailable.")
            if conn.execute("SELECT count(*) FROM saved_listings WHERE buyer_id=?", (uid,)).fetchone()[0] >= 100:
                raise AppError(409, "saved_limit", "You can save up to 100 listings.")
            conn.execute("INSERT OR IGNORE INTO saved_listings VALUES (?,?)", (uid, lid))
    return {"ok": True}


@router.post("/orders", status_code=201)
def checkout(req: Checkout, request: Request, user=Depends(auth.require_user)):
    mode = payments.enabled(request.app.state.settings)
    if mode == "disabled":
        raise AppError(409, "checkout_disabled", "Sandbox checkout is disabled on this server.")
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        expire(conn)
        existing = conn.execute("SELECT * FROM product_orders WHERE buyer_id=? AND request_id=?",
                                (uid, req.idempotency_key)).fetchone()
        if existing:
            return serialize(conn, existing)
        if conn.execute("SELECT 1 FROM product_orders WHERE buyer_id=? AND state='pending'", (uid,)).fetchone():
            raise AppError(409, "pending_order", "Resolve your pending order before starting another.")
        items = conn.execute(CART, (uid,)).fetchall()
        if not items or any(row["is_demo"] or not row["seller_approved"] or row["available"] < row["quantity"] for row in items):
            raise AppError(409, "invalid_cart", "Review the cart. An item may have sold out or become unavailable.")
        order_id = uuid.uuid4().hex
        subtotal = sum(row["quantity"] * row["unit_price"] for row in items)
        if subtotal <= 0 or subtotal > 10_000_000:
            raise AppError(409, "order_limit", "The sandbox order is outside the supported price range.")
        conn.execute("""INSERT INTO product_orders(id,buyer_id,request_id,state,subtotal,mode,expires_at)
                        VALUES (?,?,?,'pending',?,?,?)""", (order_id, uid, req.idempotency_key, subtotal, mode, int(time.time()) + 1800))
        for item in items:
            conn.execute("UPDATE product_stock SET available=available-? WHERE listing_id=?", (item["quantity"], item["listing_id"]))
            conn.execute("""INSERT INTO product_order_items(order_id,listing_id,seller_id,title,unit_price,quantity)
                            VALUES (?,?,?,?,?,?)""",
                         (order_id, item["listing_id"], item["owner_id"], item["title"], item["unit_price"], item["quantity"]))
        conn.execute("DELETE FROM cart_items WHERE buyer_id=?", (uid,))
        audit(conn, uid, "test_order_reserved", order_id)
        return serialize(conn, buyer_order(conn, uid, order_id))


@router.get("/orders")
def orders(request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        expire(conn)
        rows = conn.execute("SELECT * FROM product_orders WHERE buyer_id=? ORDER BY rowid DESC LIMIT 100", (uid,))
        seller = conn.execute("""SELECT i.order_id,i.listing_id,i.title,i.quantity,i.unit_price,i.fulfillment,o.state,o.mode
                                   FROM product_order_items i JOIN product_orders o ON o.id=i.order_id
                                   WHERE i.seller_id=? ORDER BY o.rowid DESC LIMIT 100""", (uid,))
        return {"orders": [serialize(conn, row) for row in rows], "seller": [dict(row) for row in seller]}


@router.post("/orders/{oid}/{action}")
def transition(oid: str, action: Literal["cancel","local-pay","refund","gateway-link","reconcile"], request: Request,
               user=Depends(auth.require_user)):
    uid = user["id"]
    settings = request.app.state.settings
    db = request.app.state.db
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        expire(conn)
    if action in {"gateway-link", "reconcile"}:
        return gateway_action(db, settings, uid, oid, action)
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = buyer_order(conn, uid, oid)
        if action == "local-pay" and row["state"] == "pending" and row["mode"] == payments.enabled(settings) == "local_test":
            conn.execute("UPDATE product_orders SET state='sandbox_paid' WHERE id=?", (oid,))
            conn.execute("INSERT INTO payment_events(event_id,order_id,event_type) VALUES (?,?,?)", ("local-" + oid, oid, "sandbox.simulated"))
        elif action == "cancel" and row["state"] == "pending" and row["mode"] == "local_test":
            restore_stock(conn, oid)
            conn.execute("UPDATE product_orders SET state='cancelled' WHERE id=?", (oid,))
        elif action == "refund" and row["state"] == "sandbox_paid":
            workshop = conn.execute("""SELECT w.starts_at FROM teaching_sales s
                                    JOIN workshops w ON w.id=s.workshop_id WHERE s.order_id=?""", (oid,)).fetchone()
            if workshop and datetime.fromisoformat(workshop["starts_at"]).timestamp() <= time.time():
                raise AppError(409, "refund_window_closed", "This workshop refund window closed when the session started.")
            state = "requested" if row["mode"] == "razorpay_test" else "completed"
            if state == "completed":
                restore_stock(conn, oid)
            conn.execute("INSERT INTO product_refunds(order_id,amount,state) VALUES (?,?,?)",
                         (oid, row["subtotal"] + row["tax"] + row["fees"], state))
            conn.execute("UPDATE product_orders SET state=? WHERE id=?",
                         ("sandbox_refunded" if state == "completed" else "refund_pending", oid))
        else:
            raise AppError(409, "order_state", "This action is unavailable for the order.")
        audit(conn, uid, "test_order_" + action, oid)
        return serialize(conn, buyer_order(conn, uid, oid))


def gateway_action(db, settings, uid, oid, action):
    now = int(time.time())
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = buyer_order(conn, uid, oid)
        if payments.enabled(settings) != "razorpay_test" or row["mode"] != "razorpay_test" or row["state"] != "pending":
            raise AppError(409, "sandbox_disabled", "Razorpay Test Mode is unavailable for this order.")
        if action == "gateway-link":
            if row["gateway_url"]:
                return serialize(conn, row)
            if row["expires_at"] <= now or (row["gateway_claim_until"] or 0) > now:
                raise AppError(409, "gateway_pending", "Checkout is processing or its payment window has expired.")
            conn.execute("UPDATE product_orders SET gateway_claim_until=? WHERE id=?", (now + 30, oid))
    if action == "gateway-link":
        link = payments.publish_link(settings, row)
        if not link:
            raise AppError(503, "gateway_unavailable", "Test checkout is unavailable. The order remains pending.")
        with db.connect() as conn:
            conn.execute("UPDATE product_orders SET gateway_id=?,gateway_url=? WHERE id=? AND state='pending'", (*link, oid))
            audit(conn, uid, "test_gateway_link", oid)
    else:
        link_id = row["gateway_id"]
        if not link_id or not payments.LINK_ID.fullmatch(link_id):
            raise AppError(409, "gateway_missing", "The test payment link is unavailable.")
        link = payments.request(settings, f"payment_links/{link_id}") or {}
        event = link.get("status")
        if event in {"expired", "cancelled"} and link.get("id") == link_id and link.get("reference_id") == oid:
            record_webhook(db, f"reconciled-{link_id}-{event}", "payment_link." + event, {"payment_link": {"entity": link}})
        elif event == "paid" and link.get("id") == link_id:
            entries = link.get("payments") or []
            payment_id = entries[0].get("payment_id", "") if len(entries) == 1 else ""
            if payments.PAYMENT_ID.fullmatch(payment_id):
                payment = payments.request(settings, f"payments/{payment_id}") or {}
                record_webhook(db, f"reconciled-{link_id}-paid", "payment_link.paid",
                               {"payment_link": {"entity": link}, "payment": {"entity": payment}})
        elif event is None:
            raise AppError(503, "gateway_unavailable", "The test provider is unavailable.")
    with db.connect() as conn:
        return serialize(conn, buyer_order(conn, uid, oid))


@router.post("/webhooks/razorpay")
async def razorpay_webhook(request: Request, x_razorpay_signature: str = Header(default=""),
                           x_razorpay_event_id: str = Header(default="", max_length=140)):
    settings = request.app.state.settings
    if payments.enabled(settings) != "razorpay_test":
        raise AppError(404, "sandbox_disabled", "This webhook is unavailable.")
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 65536:
            raise AppError(413, "body_limit", "This webhook is too large.")
    if not x_razorpay_event_id or not payments.verify(raw, x_razorpay_signature, settings.payment_webhook_secret):
        raise AppError(403, "signature_invalid", "Webhook signature is invalid.")
    try:
        payload = json.loads(raw)
        event = payload["event"]
        if event not in {"payment_link.paid", "payment_link.expired", "payment_link.cancelled", "refund.processed"}:
            return {"ok": True}
        data = payload["payload"]
    except (ValueError, KeyError, TypeError):
        raise AppError(422, "event_invalid", "Webhook event is malformed.") from None
    from starlette.concurrency import run_in_threadpool

    return await run_in_threadpool(record_webhook, request.app.state.db, x_razorpay_event_id, event, data)


def record_webhook(db, event_id, event, data):
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if conn.execute("SELECT 1 FROM payment_events WHERE event_id=?", (event_id,)).fetchone():
            return {"ok": True}
        try:
            if event == "refund.processed":
                refund = data["refund"]["entity"]
                order = conn.execute("SELECT * FROM product_orders WHERE payment_id=? AND mode='razorpay_test'",
                                     (refund["payment_id"],)).fetchone()
                if order and order["state"] in {"refund_pending", "sandbox_paid"} and refund["amount"] == order["subtotal"] + order["tax"] + order["fees"]:
                    conn.execute("""INSERT INTO product_refunds(order_id,amount,state) VALUES (?,?,'completed')
                                    ON CONFLICT(order_id) DO UPDATE SET state='completed'""", (order["id"], refund["amount"]))
                    conn.execute("UPDATE product_orders SET state='sandbox_refunded' WHERE id=?", (order["id"],))
                    restore_stock(conn, order["id"])
            else:
                link = data["payment_link"]["entity"]
                order = conn.execute("SELECT * FROM product_orders WHERE gateway_id=? AND mode='razorpay_test'",
                                     (link["id"],)).fetchone()
                if not order:
                    candidate = conn.execute("SELECT gateway_claim_until FROM product_orders WHERE id=? AND mode='razorpay_test'",
                                              (link.get("reference_id"),)).fetchone()
                    if candidate and candidate["gateway_claim_until"]:
                        raise AppError(503, "link_pending", "The test payment link is still being associated.")
                if order and order["state"] == "pending":
                    if link.get("reference_id") != order["id"]:
                        raise ValueError
                    if event == "payment_link.paid":
                        payment = data["payment"]["entity"]
                        total = order["subtotal"] + order["tax"] + order["fees"]
                        if (link["reference_id"] != order["id"] or link["amount_paid"] != total
                                or payment["amount"] != total or payment["currency"] != order["currency"]
                                or payment["status"] != "captured" or not payments.PAYMENT_ID.fullmatch(payment["id"])):
                            raise ValueError
                        conn.execute("UPDATE product_orders SET state='sandbox_paid',payment_id=? WHERE id=?", (payment["id"], order["id"]))
                    else:
                        restore_stock(conn, order["id"])
                        conn.execute("UPDATE product_orders SET state=? WHERE id=?",
                                     ("expired" if event.endswith("expired") else "cancelled", order["id"]))
            conn.execute("INSERT INTO payment_events(event_id,order_id,event_type) VALUES (?,?,?)",
                         (event_id, order["id"] if order else None, event))
        except (ValueError, KeyError, TypeError):
            raise AppError(422, "event_invalid", "Webhook data did not match this order.") from None
    return {"ok": True}


@router.post("/orders/{oid}/items/{lid}/complete")
def fulfill(oid: str, lid: int, request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        updated = conn.execute("""UPDATE product_order_items SET fulfillment='completed' WHERE order_id=? AND listing_id=?
                              AND seller_id=? AND EXISTS(SELECT 1 FROM product_orders WHERE id=? AND state='sandbox_paid')""",
                               (oid, lid, user["id"], oid)).rowcount
        if not updated:
            raise AppError(404, "order_item_missing", "This paid test item is unavailable.")
    return {"ok": True}


class Feedback(Body):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(max_length=500)


@router.put("/orders/{oid}/feedback/{lid}")
def review(oid: str, lid: int, req: Feedback, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        order = buyer_order(conn, user["id"], oid)
        eligible = conn.execute("SELECT 1 FROM product_order_items WHERE order_id=? AND listing_id=? AND fulfillment='completed'",
                                (oid, lid)).fetchone()
        if order["state"] != "sandbox_paid" or not eligible:
            raise AppError(409, "review_unavailable", "This review requires a completed test order item.")
        conn.execute("""INSERT INTO product_feedback VALUES (?,?,?,?) ON CONFLICT(order_id,listing_id)
                        DO UPDATE SET rating=excluded.rating,comment=excluded.comment""", (oid, lid, req.rating, req.comment))
    return {"ok": True}
