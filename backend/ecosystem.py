"""Artisan publication, teaching and private learning support."""
import json
import time
from datetime import UTC, datetime
from typing import Literal
from urllib.parse import urlsplit
from uuid import uuid4

from fastapi import APIRouter, Depends, Query, Request
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from . import auth, payments
from .db import like_pattern
from .errors import AppError
from .lessons import LESSONS
from .observability import request_id_var

router = APIRouter(prefix="/api/studio")
LANGUAGES = Literal["en", "hi", "bn", "or", "mr"]
Skill = Literal["beginner", "intermediate", "all"]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def audit(conn, actor: int | None, action: str, subject: str, reason: str = ""):
    conn.execute("INSERT INTO product_audit(actor_id,activity,subject,reason,request_id) VALUES (?,?,?,?,?)",
                 (actor, action, subject, reason, request_id_var.get()))


def roles(conn, uid: int):
    return {row[0] for row in conn.execute("SELECT role FROM product_roles WHERE user_id=?", (uid,))}


def approved(conn, uid: int, scope: str) -> bool:
    return bool(conn.execute("SELECT 1 FROM product_reviews WHERE user_id=? AND scope=? AND subject='' AND status='approved'",
                             (uid, scope)).fetchone())


def require_published(conn, uid: int):
    if not approved(conn, uid, "artisan") or not conn.execute(
        "SELECT 1 FROM artisan_profiles WHERE user_id=? AND publication=1", (uid,)
    ).fetchone():
        raise AppError(403, "artisan_approval_required", "Publish your profile and complete platform artisan review first.")


def https_link(value: str):
    if not value:
        return value
    try:
        url = urlsplit(value)
        if url.scheme == "https" and url.hostname and not url.username and not url.password and not any(c.isspace() for c in value):
            return value
    except ValueError:
        pass
    raise AppError(422, "invalid_url", "Enter a valid HTTPS link.")


class Profile(Body):
    language: LANGUAGES
    specialties: list[str] = Field(min_length=1, max_length=6)
    background: str = Field(min_length=10, max_length=1500)
    teaching: str = Field(default="", max_length=1500)
    portfolio_url: str = Field(default="", max_length=500)
    publication: bool


class Application(Body):
    evidence: str = Field(min_length=15, max_length=3000)


@router.get("/me")
def studio(request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        profile = conn.execute("SELECT * FROM artisan_profiles WHERE user_id=?", (uid,)).fetchone()
        reviews = conn.execute("SELECT id,scope,subject,status,rationale FROM product_reviews WHERE user_id=?", (uid,)).fetchall()
        own = conn.execute("SELECT * FROM workshops WHERE artisan_id=? ORDER BY starts_at LIMIT 100", (uid,)).fetchall()
        return {
            "profile": (dict(profile) | {"specialties": json.loads(profile["specialties"])}) if profile else None,
            "applications": [dict(row) for row in reviews], "workshops": [dict(row) for row in own],
            "roles": sorted(roles(conn, uid)),
        }


@router.put("/profile")
def save_profile(req: Profile, request: Request, user=Depends(auth.require_craftsperson)):
    specialties = sorted({auth.validate_art_form(art) for art in req.specialties})
    with request.app.state.db.connect() as conn:
        conn.execute("""INSERT INTO artisan_profiles(user_id,language,specialties,background,teaching,portfolio_url,publication)
                        VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET language=excluded.language,
                        specialties=excluded.specialties,background=excluded.background,teaching=excluded.teaching,
                        portfolio_url=excluded.portfolio_url,publication=excluded.publication,updated_at=datetime('now')""",
                     (user["id"], req.language, json.dumps(specialties), req.background, req.teaching,
                      https_link(req.portfolio_url), req.publication))
    return {"ok": True}


def submit(conn, uid: int, scope: str, subject: str, evidence: str):
    previous = conn.execute("SELECT id,status FROM product_reviews WHERE user_id=? AND scope=? AND subject=?",
                            (uid, scope, subject)).fetchone()
    if previous and previous["status"] in {"approved", "submitted", "under_review", "suspended"}:
        raise AppError(409, "review_in_progress", "This review is already active.")
    review = conn.execute("""INSERT INTO product_reviews(user_id,scope,subject,evidence) VALUES (?,?,?,?)
                            ON CONFLICT(user_id,scope,subject) DO UPDATE SET evidence=excluded.evidence,status='submitted',
                            updated_at=datetime('now'),reviewer_id=NULL,rationale='' RETURNING id""",
                          (uid, scope, subject, evidence)).fetchone()
    audit(conn, uid, "submitted_" + scope, str(review["id"]))
    return review["id"]


@router.post("/applications/{scope}", status_code=201)
def apply(scope: Literal["artisan", "seller"], req: Application, request: Request, user=Depends(auth.require_craftsperson)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if not conn.execute("SELECT 1 FROM artisan_profiles WHERE user_id=?", (uid,)).fetchone():
            raise AppError(409, "profile_required", "Save your artisan profile before applying.")
        return {"id": submit(conn, uid, scope, "", req.evidence)}


@router.get("/artisans")
def artisans(request: Request, art: str | None = None, domain: Literal["visual_arts", "dance"] | None = None):
    if art:
        art = auth.validate_art_form(art)
    domain_clause = (
        " AND EXISTS(SELECT 1 FROM json_each(p.specialties) WHERE value='bharatanatyam')" if domain == "dance"
        else " AND EXISTS(SELECT 1 FROM json_each(p.specialties) WHERE value!='bharatanatyam')" if domain == "visual_arts"
        else ""
    )
    with request.app.state.db.connect() as conn:
        rows = conn.execute(f"""SELECT p.user_id,p.language,p.specialties,u.display_name,u.region
              FROM artisan_profiles p JOIN users u ON u.id=p.user_id
              JOIN product_reviews r ON r.user_id=p.user_id AND r.scope='artisan' AND r.subject='' AND r.status='approved'
              WHERE p.publication=1 AND u.is_demo=0{domain_clause} AND (? IS NULL OR EXISTS(
                SELECT 1 FROM json_each(p.specialties) WHERE value=?))
              AND NOT EXISTS(SELECT 1 FROM hidden_resources h WHERE h.resource_type='artisan'
                 AND h.resource_id=CAST(p.user_id AS TEXT)) ORDER BY u.display_name LIMIT 100""", (art, art))
        out = []
        for row in rows:
            specs = json.loads(row["specialties"])
            category = "Classical Dance Instructor" if "bharatanatyam" in specs else "Traditional Art Practitioner"
            out.append(dict(row) | {"specialties": specs, "practitioner_category": category})
        return {"artisans": out}


@router.get("/artisans/{uid}")
def artisan(uid: int, request: Request):
    with request.app.state.db.connect() as conn:
        row = conn.execute("""SELECT p.*,u.display_name,u.region,u.bio FROM artisan_profiles p JOIN users u ON u.id=p.user_id
                             WHERE p.user_id=? AND p.publication=1 AND u.is_demo=0""", (uid,)).fetchone()
        if not row or not approved(conn, uid, "artisan") or conn.execute(
            "SELECT 1 FROM hidden_resources WHERE resource_type='artisan' AND resource_id=?", (str(uid),)
        ).fetchone():
            raise AppError(404, "artisan_missing", "This artisan profile is unavailable.")
        return dict(row) | {"specialties": json.loads(row["specialties"]), "status": "platform_approved"}


class Workshop(Body):
    kind: Literal["workshop", "mentorship"] = "workshop"
    title: str = Field(min_length=3, max_length=90)
    art_form: str
    description: str = Field(min_length=8, max_length=1000)
    skill: Skill
    language: LANGUAGES
    format: Literal["online", "in_person"]
    starts_at: AwareDatetime
    minutes: int = Field(ge=15, le=480)
    capacity: int = Field(ge=1, le=100)
    price_minor: int = Field(default=0, ge=0, le=10_000_000)
    materials: str = Field(max_length=500)
    outcomes: str = Field(max_length=500)
    cancellation_policy: str = Field(min_length=5, max_length=500)
    location: str = Field(default="", max_length=200)
    meeting_url: str = Field(default="", max_length=500)
    publish: bool = False


@router.post("/workshops", status_code=201)
def create_workshop(req: Workshop, request: Request, user=Depends(auth.require_craftsperson)):
    art = auth.validate_art_form(req.art_form)
    if req.starts_at <= datetime.now(UTC):
        raise AppError(422, "past_start", "Enter a future start time.")
    if req.kind == "mentorship" and req.capacity != 1:
        raise AppError(422, "mentorship_capacity", "Mentorship is one-to-one.")
    if req.publish and ((req.format == "online" and not req.meeting_url) or
                        (req.format == "in_person" and not req.location)):
        raise AppError(422, "location_required", "Provide a location or meeting link before publishing.")
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if req.publish:
            require_published(conn, user["id"])
        row = conn.execute("""INSERT INTO workshops(artisan_id,kind,title,art_form,description,skill,language,format,
              starts_at,minutes,capacity,price_minor,materials,outcomes,cancellation_policy,location,meeting_url,state)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id""",
                           (user["id"], req.kind, req.title, art, req.description, req.skill, req.language, req.format,
                            req.starts_at.astimezone(UTC).isoformat(), req.minutes, req.capacity, req.price_minor,
                            req.materials, req.outcomes, req.cancellation_policy, req.location, https_link(req.meeting_url),
                            "published" if req.publish else "draft")).fetchone()
        return {"id": row["id"]}


PUBLIC_WORKSHOPS = """SELECT w.id,w.artisan_id,w.kind,w.title,w.art_form,w.description,w.skill,w.language,w.format,
        w.starts_at,w.minutes,w.capacity,w.price_minor,w.materials,w.outcomes,w.cancellation_policy,w.location,
        u.display_name,
        w.capacity-(SELECT count(*) FROM workshop_bookings b WHERE b.workshop_id=w.id AND b.state!='cancelled')
        -(SELECT count(*) FROM teaching_sales s JOIN product_orders o ON o.id=s.order_id
          WHERE s.workshop_id=w.id AND o.state='pending' AND o.expires_at>unixepoch()) seats
        FROM workshops w JOIN users u ON u.id=w.artisan_id JOIN artisan_profiles a ON a.user_id=w.artisan_id
        JOIN product_reviews r ON r.user_id=w.artisan_id AND r.scope='artisan' AND r.subject='' AND r.status='approved'
        WHERE w.state='published' AND a.publication=1 AND u.is_demo=0
        AND NOT EXISTS (SELECT 1 FROM hidden_resources h
        WHERE (h.resource_type='workshop' AND h.resource_id=CAST(w.id AS TEXT))
        OR (h.resource_type='artisan' AND h.resource_id=CAST(w.artisan_id AS TEXT)))"""


@router.get("/workshops")
def workshops(request: Request, art: str | None = None, domain: Literal["visual_arts", "dance"] | None = None,
              language: LANGUAGES | None = None, skill: Skill | None = None,
              q: str = Query(default="", max_length=80), max_price: int | None = Query(default=None, ge=0),
              artisan_id: int | None = None):
    domain_clause = (
        " AND w.art_form='bharatanatyam'" if domain == "dance"
        else " AND w.art_form!='bharatanatyam'" if domain == "visual_arts"
        else ""
    )
    with request.app.state.db.connect() as conn:
        rows = conn.execute(PUBLIC_WORKSHOPS + f"""{domain_clause}
            AND w.starts_at>? AND (? IS NULL OR w.art_form=?) AND (? IS NULL OR w.language=?)
            AND (? IS NULL OR w.skill=?) AND (? IS NULL OR w.price_minor<=?) AND (? IS NULL OR w.artisan_id=?)
            AND (w.title LIKE ? ESCAPE '\\' OR w.description LIKE ? ESCAPE '\\') ORDER BY w.starts_at LIMIT 100""",
                            (datetime.now(UTC).isoformat(), art, art, language, language, skill, skill, max_price,
                             max_price, artisan_id, artisan_id, like_pattern(q), like_pattern(q)))
        return {"workshops": [dict(row) for row in rows], "paid_booking": payments.enabled(request.app.state.settings) == "local_test"}


class WorkshopState(Body):
    state: Literal["published", "cancelled"]


@router.patch("/workshops/{wid}")
def workshop_state(wid: int, req: WorkshopState, request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM workshops WHERE id=? AND artisan_id=?", (wid, user["id"])).fetchone()
        if not row:
            raise AppError(404, "workshop_missing", "This workshop is unavailable.")
        if req.state == "published":
            require_published(conn, user["id"])
            if (row["state"] != "draft" or row["starts_at"] <= datetime.now(UTC).isoformat()
                    or not row["meeting_url" if row["format"] == "online" else "location"]):
                raise AppError(409, "workshop_state", "Only future drafts with a location or meeting link can be published.")
        else:
            if row["price_minor"] and row["starts_at"] <= datetime.now(UTC).isoformat():
                raise AppError(409, "workshop_started", "A paid session can only be cancelled before it starts.")
            conn.execute("""INSERT INTO product_refunds(order_id,amount,state)
                         SELECT o.id,o.subtotal+o.tax+o.fees,'completed' FROM product_orders o
                         JOIN teaching_sales s ON s.order_id=o.id
                         WHERE s.workshop_id=? AND o.state='sandbox_paid' AND o.mode='local_test'""", (wid,))
            conn.execute("""UPDATE product_orders SET state=CASE state WHEN 'sandbox_paid' THEN 'sandbox_refunded'
                         ELSE 'cancelled' END WHERE mode='local_test' AND state IN ('sandbox_paid','pending')
                         AND id IN (SELECT order_id FROM teaching_sales WHERE workshop_id=?)""", (wid,))
            conn.execute("UPDATE workshop_bookings SET state='cancelled',shared_analysis=NULL WHERE workshop_id=? AND state='confirmed'", (wid,))
        conn.execute("UPDATE workshops SET state=? WHERE id=?", (req.state, wid))
        audit(conn, user["id"], "workshop_" + req.state, str(wid))
    return {"ok": True}


@router.post("/workshops/{wid}/bookings", status_code=201)
def book(wid: int, request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute(PUBLIC_WORKSHOPS + " AND w.id=? AND w.starts_at>?",
                           (wid, datetime.now(UTC).isoformat())).fetchone()
        if not row or row["artisan_id"] == uid:
            raise AppError(404, "workshop_missing", "This workshop cannot be booked.")
        previous = conn.execute("SELECT id,state FROM workshop_bookings WHERE workshop_id=? AND learner_id=?", (wid, uid)).fetchone()
        if previous and previous["state"] != "cancelled":
            return dict(previous)
        if row["price_minor"]:
            return reserve_paid_session(conn, request, row, uid)
        if row["seats"] <= 0:
            raise AppError(409, "workshop_full", "This session is full.")
        booking = conn.execute("""INSERT INTO workshop_bookings(workshop_id,learner_id,state) VALUES (?,?,'confirmed')
                                  ON CONFLICT(workshop_id,learner_id) DO UPDATE SET state='confirmed',shared_analysis=NULL,feedback=''
                                  RETURNING id,state""", (wid, uid)).fetchone()
        return dict(booking)


def reserve_paid_session(conn, request, workshop, uid):
    from . import commerce

    if payments.enabled(request.app.state.settings) != "local_test":
        raise AppError(409, "paid_workshops_disabled", "Paid session booking is available in the local sandbox.")
    commerce.expire(conn)
    existing = conn.execute("""SELECT o.id,s.workshop_id FROM product_orders o
        LEFT JOIN teaching_sales s ON s.order_id=o.id WHERE o.buyer_id=? AND o.state='pending'""", (uid,)).fetchone()
    if existing:
        if existing["workshop_id"] == workshop["id"]:
            return {"order_id": existing["id"], "state": "pending_payment"}
        raise AppError(409, "pending_order", "Resolve your pending order before booking.")
    if workshop["seats"] <= 0:
        raise AppError(409, "workshop_full", "This session is full.")
    oid = uuid4().hex
    expiry = min(int(time.time()) + 1800, int(datetime.fromisoformat(workshop["starts_at"]).timestamp()))
    amount = workshop["price_minor"]
    conn.execute("""INSERT INTO product_orders(id,buyer_id,request_id,state,subtotal,mode,expires_at)
                    VALUES (?,?,?,'pending',?,'local_test',?)""", (oid, uid, oid, amount, expiry))
    conn.execute("""INSERT INTO teaching_sales(order_id,workshop_id,creator_id,title,gross_minor,fee_minor)
                    VALUES (?,?,?,?,?,0)""", (oid, workshop["id"], workshop["artisan_id"], workshop["title"], amount))
    audit(conn, uid, "session_sandbox_order_reserved", oid)
    return {"order_id": oid, "state": "pending_payment"}


@router.get("/bookings")
def bookings(request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        rows = conn.execute("""SELECT b.*,w.title,w.kind,w.starts_at,w.artisan_id,w.price_minor,u.display_name AS learner,
                 CASE WHEN b.state='confirmed' AND w.state='published' THEN w.meeting_url ELSE '' END meeting_url
                 FROM workshop_bookings b JOIN workshops w ON w.id=b.workshop_id JOIN users u ON u.id=b.learner_id
                 WHERE b.learner_id=? OR w.artisan_id=? ORDER BY w.starts_at DESC LIMIT 150""", (uid, uid))
        return {"bookings": [dict(row) for row in rows]}


class BookingUpdate(Body):
    action: Literal["cancel","attended","no_show","share","unshare"]
    analysis_id: str | None = Field(default=None, pattern=r"^[a-f0-9]{32}$")
    feedback: str = Field(default="", max_length=1500)


@router.patch("/bookings/{bid}")
def update_booking(bid: int, req: BookingUpdate, request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("""SELECT b.*,w.artisan_id,w.starts_at FROM workshop_bookings b JOIN workshops w ON w.id=b.workshop_id
                              WHERE b.id=? AND (b.learner_id=? OR w.artisan_id=?)""", (bid, uid, uid)).fetchone()
        if not row:
            raise AppError(404, "booking_missing", "This booking is unavailable.")
        if req.action == "unshare" and row["learner_id"] == uid:
            conn.execute("UPDATE workshop_bookings SET shared_analysis=NULL WHERE id=?", (bid,))
        elif row["state"] != "confirmed":
            raise AppError(409, "booking_state", "Only confirmed bookings can be changed.")
        elif req.action == "cancel" and row["starts_at"] > datetime.now(UTC).isoformat():
            if conn.execute("""SELECT 1 FROM teaching_sales s JOIN product_orders o ON o.id=s.order_id
                    WHERE s.workshop_id=? AND o.buyer_id=? AND o.state='sandbox_paid'""",
                    (row["workshop_id"], row["learner_id"])).fetchone():
                raise AppError(409, "refund_required", "Use the sandbox order to refund this paid reservation.")
            conn.execute("UPDATE workshop_bookings SET state='cancelled',shared_analysis=NULL WHERE id=?", (bid,))
        elif req.action in {"attended", "no_show"} and row["artisan_id"] == uid and row["starts_at"] <= datetime.now(UTC).isoformat():
            conn.execute("UPDATE workshop_bookings SET state=?,feedback=?,shared_analysis=NULL WHERE id=?",
                         (req.action, req.feedback, bid))
        elif req.action == "share" and row["learner_id"] == uid and req.analysis_id and request.app.state.owned_analysis(req.analysis_id, request):
            conn.execute("UPDATE workshop_bookings SET shared_analysis=? WHERE id=?", (req.analysis_id, bid))
        else:
            raise AppError(409, "booking_action", "This action is unavailable for the booking.")
        audit(conn, uid, "booking_" + req.action, str(bid))
    return {"ok": True}


@router.get("/bookings/{bid}/shared")
def shared_practice(bid: int, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        row = conn.execute("""SELECT b.shared_analysis,b.learner_id FROM workshop_bookings b
                             JOIN workshops w ON w.id=b.workshop_id WHERE b.id=? AND b.state='confirmed'
                             AND w.state='published' AND w.artisan_id=?""", (bid, user["id"])).fetchone()
        if not approved(conn, user["id"], "artisan"):
            row = None
    record = request.app.state.analyses.get(row["shared_analysis"], request.app.state.settings.upload_ttl_hours * 3600) if row and row["shared_analysis"] else None
    if not record or record["owner"] != f"user:{row['learner_id']}":
        raise AppError(404, "shared_review_missing", "No active review is shared with you.")
    report = record["report"]
    return {key: report[key] for key in ("target_art_form", "next_exercise", "overall_assessment")}


class Goal(Body):
    goal: str = Field(max_length=200)
    weekly_minutes: int = Field(ge=0, le=1680)
    next_practice: AwareDatetime | None = None


@router.get("/learning")
def learning(request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        goal = conn.execute("SELECT * FROM learning_goals WHERE user_id=?", (user["id"],)).fetchone()
        plans = conn.execute("SELECT * FROM practice_plans WHERE user_id=? ORDER BY updated_at DESC LIMIT 100", (user["id"],))
        return {"goal": dict(goal) if goal else None,
                "plans": [dict(row) | {"exercises": json.loads(row["exercises"])} for row in plans]}


@router.put("/learning/goal")
def save_goal(req: Goal, request: Request, user=Depends(auth.require_user)):
    target = req.next_practice.astimezone(UTC).isoformat() if req.next_practice else None
    with request.app.state.db.connect() as conn:
        conn.execute("""INSERT INTO learning_goals VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
                        goal=excluded.goal,weekly_minutes=excluded.weekly_minutes,next_practice=excluded.next_practice""",
                     (user["id"], req.goal, req.weekly_minutes, target))
    return {"ok": True}


@router.get("/learning/paths")
def paths():
    return {"paths": {art: [{"id": lesson["id"], "title": lesson["title"], "stage": lesson["stage"],
                             "suggested_prerequisite": candidates[i-1]["id"] if i else None}
                            for i, lesson in enumerate(candidates)]
                      for art in auth.ART_FORMS if (candidates := [lesson for lesson in LESSONS if lesson["art_form"] == art])}}


class Reschedule(Body):
    starts_at: AwareDatetime


@router.patch("/workshops/{wid}/schedule")
def reschedule(wid: int, req: Reschedule, request: Request, user=Depends(auth.require_craftsperson)):
    now = datetime.now(UTC)
    if req.starts_at <= now:
        raise AppError(422, "past_start", "Enter a future start time.")
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM workshops WHERE id=? AND artisan_id=?", (wid, user["id"])).fetchone()
        if not row or row["state"] == "cancelled" or row["starts_at"] <= now.isoformat():
            raise AppError(409, "reschedule_unavailable", "Only upcoming sessions can be rescheduled.")
        conn.execute("UPDATE workshops SET starts_at=? WHERE id=?", (req.starts_at.astimezone(UTC).isoformat(), wid))
        audit(conn, user["id"], "workshop_rescheduled", str(wid))
    return {"ok": True}


class WorkshopReview(Body):
    rating: int = Field(ge=1, le=5)
    body: str = Field(max_length=500)


@router.put("/bookings/{bid}/review")
def workshop_review(bid: int, req: WorkshopReview, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if not conn.execute("SELECT 1 FROM workshop_bookings WHERE id=? AND learner_id=? AND state='attended'",
                            (bid, user["id"])).fetchone():
            raise AppError(409, "attendance_required", "Review sessions after confirmed attendance.")
        conn.execute("""INSERT INTO workshop_reviews(booking_id,rating,body) VALUES (?,?,?)
                     ON CONFLICT(booking_id) DO UPDATE SET rating=excluded.rating,body=excluded.body""",
                     (bid, req.rating, req.body))
    return {"ok": True}


@router.get("/workshops/{wid}/reviews")
def workshop_reviews(wid: int, request: Request):
    with request.app.state.db.connect() as conn:
        if not conn.execute(PUBLIC_WORKSHOPS + " AND w.id=?", (wid,)).fetchone():
            raise AppError(404, "workshop_missing", "This workshop is unavailable.")
        return {"reviews": [dict(row) for row in conn.execute("""SELECT r.rating,r.body FROM workshop_reviews r JOIN workshop_bookings b
                ON b.id=r.booking_id WHERE b.workshop_id=? ORDER BY r.created_at DESC LIMIT 30""", (wid,))]}
