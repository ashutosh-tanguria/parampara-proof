"""Scoped internal review, minimal public record verification and moderation."""
import json
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from pydantic import Field

from . import auth, coach_provider, payments
from .ecosystem import Body, audit, roles, submit
from .errors import AppError
from .lessons import LESSONS
from .research import store as research

router = APIRouter(prefix="/api/trust")
CATEGORIES = Literal["copyright","impersonation","harassment","authenticity","inappropriate","fraud","spam"]
LIMITS = {
    "course_completion": "Issuer: Parampara Proof. Records completion marked in this account. Educational participation only.",
    "workshop_participation": "Issuer: Parampara Proof. Records attendance marked by the session host. Educational participation only.",
    "maker_declaration": "Issuer: Parampara Proof. Records the maker’s declaration. Platform review covers supplied documents within the stated scope.",
}


def staff(request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        granted = roles(conn, user["id"])
    if not granted:
        raise AppError(403, "operations_required", "This workspace requires a staff role.")
    return user, granted


def allowed(granted, *expected):
    if not granted.intersection(expected):
        raise AppError(403, "scope_required", "Your role does not grant this operation.")


def hidden(conn, kind: str) -> set[str]:
    return {row[0] for row in conn.execute("SELECT resource_id FROM hidden_resources WHERE resource_type=?", (kind,))}


def record_view(conn, row, *, private=False):
    public = {key: row[key] for key in ("id", "kind", "status", "created_at")}
    public["limitations"] = LIMITS[row["kind"]]
    if row["kind"] == "maker_declaration":
        review = conn.execute("""SELECT status FROM product_reviews WHERE user_id=? AND scope='provenance' AND subject=?""",
                              (row["owner_id"], row["id"])).fetchone()
        public["review"] = review["status"] if review else "unsubmitted"
    if private:
        return public | {"subject": row["subject"], "summary": json.loads(row["summary"]), "public": bool(row["public"])}
    return public


class Declaration(Body):
    title: str = Field(min_length=3, max_length=100)
    art_form: str
    materials: str = Field(default="", max_length=300)
    technique: str = Field(default="", max_length=300)
    location: str = Field(default="", max_length=120)
    creation_date: str = Field(default="", max_length=30)
    rights: str = Field(min_length=3, max_length=300)


@router.post("/declarations", status_code=201)
def declaration(req: Declaration, request: Request, user=Depends(auth.require_craftsperson)):
    art = auth.validate_art_form(req.art_form)
    key = uuid.uuid4().hex
    with request.app.state.db.connect() as conn:
        conn.execute("INSERT INTO product_records(id,owner_id,kind,subject,summary) VALUES (?,?,'maker_declaration',?,?)",
                     (key, user["id"], art, req.model_dump_json()))
    return {"id": key}


class Evidence(Body):
    evidence: str = Field(min_length=15, max_length=3000)


@router.post("/records/{key}/submit")
def submit_record(key: str, req: Evidence, request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if not conn.execute("SELECT 1 FROM product_records WHERE id=? AND owner_id=? AND kind='maker_declaration' AND status='active'",
                            (key, user["id"])).fetchone():
            raise AppError(404, "record_missing", "This record is unavailable.")
        return {"id": submit(conn, user["id"], "provenance", key, req.evidence)}


@router.post("/course/{art}", status_code=201)
def course(art: str, request: Request, user=Depends(auth.require_user)):
    art = auth.validate_art_form(art)
    required = {item["id"] for item in LESSONS if item["art_form"] == art}
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        actual = {row[0] for row in conn.execute("SELECT lesson_id FROM lesson_progress WHERE user_id=? AND completed=1", (user["id"],))}
        if not required or not required.issubset(actual):
            raise AppError(409, "course_incomplete", "Complete all lessons in this tradition first.")
        return completion(conn, user["id"], "course_completion", art, {"tradition": art, "lessons": sorted(required)})


@router.post("/participation/{booking_id}", status_code=201)
def participation(booking_id: int, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("""SELECT w.title,w.starts_at FROM workshop_bookings b JOIN workshops w ON w.id=b.workshop_id
                              WHERE b.id=? AND b.learner_id=? AND b.state='attended'""", (booking_id, user["id"])).fetchone()
        if not row:
            raise AppError(409, "attendance_missing", "The host must mark your attendance first.")
        return completion(conn, user["id"], "workshop_participation", str(booking_id), dict(row))


def completion(conn, owner, kind, subject, summary):
    old = conn.execute("SELECT id FROM product_records WHERE owner_id=? AND kind=? AND subject=? AND status='active'",
                       (owner, kind, subject)).fetchone()
    if old:
        return {"id": old["id"]}
    key = uuid.uuid4().hex
    conn.execute("INSERT INTO product_records(id,owner_id,kind,subject,summary) VALUES (?,?,?,?,?)",
                 (key, owner, kind, subject, json.dumps(summary)))
    return {"id": key}


@router.get("/records")
def records(request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        return {"records": [record_view(conn, row, private=True) for row in conn.execute(
            "SELECT * FROM product_records WHERE owner_id=? ORDER BY rowid DESC LIMIT 100", (user["id"],))]}


@router.patch("/records/{key}/{action}")
def record_state(key: str, action: Literal["publish","unpublish","revoke"], request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        row = conn.execute("SELECT * FROM product_records WHERE id=? AND owner_id=? AND status='active'", (key, user["id"])).fetchone()
        if not row:
            raise AppError(404, "record_missing", "This record is unavailable.")
        conn.execute("UPDATE product_records SET public=?,status=? WHERE id=?",
                     (row["public"] if action == "revoke" else action == "publish", "revoked" if action == "revoke" else "active", key))
        audit(conn, user["id"], "record_" + action, key)
    return {"ok": True}


@router.get("/verify/{key}")
def verify(key: str, request: Request):
    with request.app.state.db.connect() as conn:
        row = conn.execute("SELECT * FROM product_records WHERE id=? AND public=1", (key,)).fetchone()
        if not row:
            raise AppError(404, "record_missing", "This record is unavailable.")
        return record_view(conn, row)


class Report(Body):
    resource_type: Literal["listing","community","artisan","workshop"]
    resource_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,60}$")
    category: CATEGORIES
    detail: str = Field(min_length=3, max_length=1000)


@router.post("/reports", status_code=201)
def report(req: Report, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if conn.execute("SELECT count(*) FROM moderation_reports WHERE reporter_id=? AND created_at > datetime('now','-1 day')",
                        (user["id"],)).fetchone()[0] >= 10:
            raise AppError(429, "report_limit", "Try again tomorrow.")
        if req.resource_type == "community":
            exists = request.app.state.posts.get(req.resource_id)
        else:
            query = {"listing": "SELECT 1 FROM listings WHERE id=?", "artisan": "SELECT 1 FROM users WHERE role='craftsperson' AND id=?",
                     "workshop": "SELECT 1 FROM workshops WHERE id=? AND state='published'"}[req.resource_type]
            exists = conn.execute(query, (req.resource_id,)).fetchone()
        if not exists:
            raise AppError(404, "resource_missing", "This item is unavailable.")
        key = conn.execute("""INSERT INTO moderation_reports(reporter_id,resource_type,resource_id,category,detail)
                             VALUES (?,?,?,?,?) RETURNING id""",
                           (user["id"], req.resource_type, req.resource_id, req.category, req.detail)).fetchone()["id"]
        return {"id": key}


class Decision(Body):
    status: Literal["under_review","more_information_required","approved","rejected","suspended","expired"]
    reason: str = Field(min_length=5, max_length=1200)


@router.patch("/operations/reviews/{rid}")
def decision(rid: int, req: Decision, request: Request, operator=Depends(staff)):
    user, granted = operator
    allowed(granted, "administrator")
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM product_reviews WHERE id=?", (rid,)).fetchone()
        if not row or row["user_id"] == user["id"]:
            raise AppError(404, "review_missing", "This review is unavailable.")
        stages = {
            "submitted": {"under_review","more_information_required","approved","rejected"},
            "under_review": {"more_information_required","approved","rejected"},
            "approved": {"suspended","expired"}, "suspended": {"under_review","expired"},
            "expired": {"under_review"}, "rejected": {"under_review"},
            "more_information_required": {"under_review"},
        }
        if req.status not in stages[row["status"]] or (row["reviewer_id"] and row["reviewer_id"] != user["id"] and row["status"] == "under_review"):
            raise AppError(409, "review_state", "The review is assigned elsewhere or the transition is unavailable.")
        conn.execute("UPDATE product_reviews SET status=?,reviewer_id=?,rationale=?,updated_at=datetime('now') WHERE id=?",
                     (req.status, user["id"], req.reason, rid))
        audit(conn, user["id"], "review_" + req.status, str(rid), req.reason)
    return {"ok": True}


class ModerationDecision(Body):
    status: Literal["dismissed","hidden","restored"]
    reason: str = Field(min_length=5, max_length=1200)


@router.patch("/operations/reports/{rid}")
def moderation(rid: int, req: ModerationDecision, request: Request, operator=Depends(staff)):
    user, granted = operator
    allowed(granted, "administrator", "moderator")
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM moderation_reports WHERE id=?", (rid,)).fetchone()
        if not row:
            raise AppError(404, "report_missing", "This report is unavailable.")
        item = (row["resource_type"], row["resource_id"])
        if req.status == "hidden":
            conn.execute("INSERT OR IGNORE INTO hidden_resources VALUES (?,?)", item)
        elif req.status == "restored":
            conn.execute("DELETE FROM hidden_resources WHERE resource_type=? AND resource_id=?", item)
        conn.execute("UPDATE moderation_reports SET status=?,rationale=? WHERE id=?", (req.status, req.reason, rid))
        audit(conn, user["id"], "report_" + req.status, str(rid), req.reason)
    return {"ok": True}


@router.get("/operations")
def operations(request: Request, operator=Depends(staff), offset: int = Query(default=0, ge=0, le=10000)):
    _, granted = operator
    settings = request.app.state.settings
    sections = {"roles": sorted(granted)}
    with request.app.state.db.connect() as conn:
        if granted & {"administrator", "moderator"}:
            sections["reports"] = [dict(row) for row in conn.execute(
                "SELECT * FROM moderation_reports ORDER BY status='open' DESC,id DESC LIMIT 60 OFFSET ?", (offset,))]
        if "administrator" in granted:
            sections["reviews"] = [dict(row) for row in conn.execute(
                """SELECT r.*,u.display_name FROM product_reviews r JOIN users u ON u.id=r.user_id WHERE u.is_demo=0
                   ORDER BY r.status IN ('submitted','under_review') DESC,r.id DESC LIMIT 60 OFFSET ?""", (offset,))]
            sections["audit"] = [dict(row) for row in conn.execute(
                "SELECT * FROM product_audit ORDER BY id DESC LIMIT 60 OFFSET ?", (offset,))]
            sections["deletion_requests"] = [dict(row) for row in conn.execute("""
                SELECT d.user_id,d.requested_at,u.display_name FROM account_deletion_requests d
                JOIN users u ON u.id=d.user_id ORDER BY d.requested_at LIMIT 60 OFFSET ?""", (offset,))]
            sections["knowledge"] = [{"id": doc.document_id, "title": doc.title, "status": doc.review_status}
                                     for doc in research.refresh_knowledge(request.app).docs.values()]
        if granted & {"administrator", "support"}:
            sections["orders"] = [dict(row) for row in conn.execute(
                """SELECT id,state,subtotal,tax,fees,mode,created_at,payment_id FROM product_orders
                   ORDER BY rowid DESC LIMIT 60 OFFSET ?""", (offset,))]
            sections["metrics"] = dict(conn.execute("""SELECT
                (SELECT count(*) FROM users WHERE is_demo=0 AND role='learner') learners,
                (SELECT count(DISTINCT p.user_id) FROM lesson_progress p JOIN users u ON u.id=p.user_id
                 WHERE u.is_demo=0 AND julianday(p.viewed_at)>julianday('now','-30 days')) active_learning_accounts_30d,
                (SELECT count(*) FROM lesson_progress p JOIN users u ON u.id=p.user_id WHERE u.is_demo=0 AND p.completed=1) completions,
                (SELECT count(*) FROM lesson_progress p JOIN users u ON u.id=p.user_id WHERE u.is_demo=0 AND p.practised=1) lessons_practised,
                (SELECT count(*) FROM guided_project_steps WHERE done=1) guided_steps_completed,
                (SELECT count(*) FROM teaching_courses WHERE state='published') published_instructor_courses,
                (SELECT count(*) FROM teaching_enrollments) free_course_enrollments,
                (SELECT count(*) FROM teaching_progress) instructor_lessons_completed,
                (SELECT count(*) FROM education_assignments) classroom_assignments,
                (SELECT count(*) FROM teaching_ledger WHERE event='sale') sandbox_teaching_sales,
                (SELECT count(*) FROM teaching_ledger WHERE event='refund') sandbox_teaching_refunds,
                (SELECT coalesce(sum(net_minor),0) FROM teaching_ledger) sandbox_teaching_net_minor,
                (SELECT count(*) FROM product_orders WHERE state='pending' AND mode='razorpay_test'
                  AND expires_at<unixepoch() AND gateway_claim_until IS NOT NULL) test_orders_needing_reconciliation,
                (SELECT count(*) FROM coach_turns) stored_coach_turns,
                (SELECT count(*) FROM workshop_bookings WHERE state='confirmed') confirmed_bookings,
                (SELECT count(*) FROM workshop_bookings WHERE state='attended') attendances,
                (SELECT count(*) FROM product_orders WHERE state='sandbox_paid') paid_test_orders,
                (SELECT coalesce(sum(subtotal+tax+fees),0) FROM product_orders WHERE state='sandbox_paid') sandbox_gross_minor,
                (SELECT count(*) FROM product_refunds WHERE state='completed') test_refunds,
                (SELECT count(*) FROM ai_requests) provider_attempts,
                (SELECT coalesce(sum(token_estimate),0) FROM ai_requests) reserved_token_estimate
                """).fetchone()) | {"real_commission": None, "real_payouts": None}
            sections["provider"] = {"coach": coach_provider.status(settings), "payments": payments.enabled(settings)}
    return sections


@router.get("/operations/users")
def managed_users(request: Request, q: str = Query(default="", max_length=120), operator=Depends(staff)):
    from .db import like_pattern

    _, granted = operator
    allowed(granted, "administrator")
    with request.app.state.db.connect() as conn:
        users = conn.execute("""SELECT u.id,u.display_name,u.username,u.role,u.created_at, a.created_at suspended_at,
            EXISTS(SELECT 1 FROM product_roles WHERE user_id=u.id) privileged
            FROM users u LEFT JOIN account_suspensions a ON a.user_id=u.id WHERE u.is_demo=0
            AND (u.display_name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\')
            ORDER BY u.id DESC LIMIT 50""", (like_pattern(q.strip()),) * 2)
        return {"users": [dict(row) for row in users]}


class AccountDecision(Body):
    status: Literal["suspended", "active"]
    reason: str = Field(min_length=5, max_length=1200)


@router.patch("/operations/users/{uid}")
def manage_user(uid: int, req: AccountDecision, request: Request, operator=Depends(staff)):
    user, granted = operator
    allowed(granted, "administrator")
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if user["id"] == uid or roles(conn, uid):
            raise AppError(403, "protected_account", "Operational accounts are managed through staff provisioning.")
        if not conn.execute("SELECT 1 FROM users WHERE id=? AND is_demo=0", (uid,)).fetchone():
            raise AppError(404, "account_missing", "This account is unavailable.")
        if req.status == "suspended":
            conn.execute("""INSERT INTO account_suspensions(user_id,operator_id,reason) VALUES (?,?,?)
                         ON CONFLICT(user_id) DO UPDATE SET operator_id=excluded.operator_id,reason=excluded.reason""",
                         (uid, user["id"], req.reason))
            conn.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
        else:
            conn.execute("DELETE FROM account_suspensions WHERE user_id=?", (uid,))
        audit(conn, user["id"], "account_" + req.status, str(uid), req.reason)
    return {"ok": True}
