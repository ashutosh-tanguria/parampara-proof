"""Adult classrooms. Joining deliberately shares only progress counts and display names."""
import hashlib
import secrets
import time
from datetime import UTC
from uuid import uuid4

from fastapi import APIRouter, Depends, Request
from pydantic import AwareDatetime, Field

from . import auth
from .ecosystem import Body, audit
from .errors import AppError

router = APIRouter(prefix="/api/classrooms", tags=["institutional learning"])


class Name(Body):
    name: str = Field(min_length=3, max_length=100)


class Invite(Body):
    username: str = Field(min_length=3, max_length=254)


class Join(Body):
    code: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    adult_and_agree: bool


class Assignment(Body):
    course_id: str = Field(pattern=r"^[a-f0-9]{32}$")
    due_at: AwareDatetime | None = None


def group_owned(conn, gid, uid):
    row = conn.execute("""SELECT g.id,g.name,g.organization_id,o.name organization
                        FROM education_groups g JOIN education_organizations o ON o.id=g.organization_id
                        WHERE g.id=? AND o.coordinator_id=?""", (gid, uid)).fetchone()
    if not row:
        raise AppError(404, "group_unavailable", "This classroom group is unavailable.")
    return row


@router.get("")
def dashboard(request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        organizations = conn.execute("SELECT id,name FROM education_organizations WHERE coordinator_id=? ORDER BY created_at", (uid,))
        groups = conn.execute("""SELECT g.id,g.name,g.organization_id FROM education_groups g
                                 JOIN education_organizations o ON o.id=g.organization_id
                                 WHERE o.coordinator_id=? ORDER BY g.created_at""", (uid,))
        enrolled = conn.execute("""SELECT g.id,g.name,o.name organization,m.joined_at FROM education_members m
              JOIN education_groups g ON g.id=m.group_id JOIN education_organizations o ON o.id=g.organization_id
              WHERE m.learner_id=? ORDER BY m.joined_at DESC LIMIT 100""", (uid,))
        assigned = conn.execute("""SELECT a.group_id,a.course_id,a.due_at,c.title FROM education_assignments a
             JOIN education_members m ON m.group_id=a.group_id JOIN teaching_courses c ON c.id=a.course_id
             WHERE m.learner_id=? ORDER BY a.due_at,a.course_id LIMIT 100""", (uid,))
        return {"organizations": [dict(row) for row in organizations], "groups": [dict(row) for row in groups],
                "enrolled": [dict(row) for row in enrolled], "assignments": [dict(row) for row in assigned]}


@router.post("/organizations", status_code=201)
def create_org(req: Name, request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    key = uuid4().hex
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if conn.execute("SELECT count(*) FROM education_organizations WHERE coordinator_id=?", (uid,)).fetchone()[0] >= 10:
            raise AppError(409, "organization_limit", "This account has reached its organization limit.")
        conn.execute("INSERT INTO education_organizations(id,coordinator_id,name) VALUES (?,?,?)", (key, uid, req.name))
        audit(conn, uid, "learning_organization_created", key)
    return {"id": key}


@router.post("/organizations/{oid}/groups", status_code=201)
def create_group(oid: str, req: Name, request: Request, user=Depends(auth.require_user)):
    key = uuid4().hex
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if not conn.execute("SELECT 1 FROM education_organizations WHERE id=? AND coordinator_id=?", (oid, uid)).fetchone():
            raise AppError(404, "organization_unavailable", "This learning organization is unavailable.")
        if conn.execute("SELECT count(*) FROM education_groups WHERE organization_id=?", (oid,)).fetchone()[0] >= 25:
            raise AppError(409, "group_limit", "This organization has reached its group limit.")
        conn.execute("INSERT INTO education_groups(id,organization_id,name) VALUES (?,?,?)", (key, oid, req.name))
        audit(conn, uid, "classroom_group_created", key)
    return {"id": key}


@router.post("/groups/{gid}/invitations", status_code=201)
def invite(gid: str, req: Invite, request: Request, user=Depends(auth.require_user)):
    code = secrets.token_urlsafe(32)
    now = int(time.time())
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        group_owned(conn, gid, user["id"])
        conn.execute("DELETE FROM education_invites WHERE group_id=? AND expires_at<=?", (gid, now))
        target = conn.execute("SELECT id FROM users WHERE username=? AND is_demo=0 AND NOT EXISTS (SELECT 1 FROM account_suspensions WHERE user_id=users.id)",
                              (req.username.casefold(),)).fetchone()
        if not target or target["id"] == user["id"]:
            raise AppError(400, "learner_unavailable", "Enter an eligible Parampara Proof account username.")
        if conn.execute("SELECT count(*) FROM education_invites WHERE group_id=?", (gid,)).fetchone()[0] >= 100:
            raise AppError(409, "invitation_limit", "This group already has 100 active invitations.")
        conn.execute("""INSERT INTO education_invites VALUES (?,?,?,?) ON CONFLICT(group_id,learner_id)
                      DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at""",
                     (hashlib.sha256(code.encode()).hexdigest(), gid, target["id"], now + 86400))
        audit(conn, user["id"], "classroom_invite_created", gid)
    return {"code": code, "expires_at": now + 86400}


@router.post("/join", status_code=201)
def join(req: Join, request: Request, user=Depends(auth.require_user)):
    if not req.adult_and_agree:
        raise AppError(400, "classroom_consent_required", "Confirm that you are an adult and agree to classroom progress sharing.")
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("""DELETE FROM education_invites WHERE token_hash=? AND learner_id=? AND expires_at>?
                             RETURNING group_id""", (hashlib.sha256(req.code.encode()).hexdigest(), uid, int(time.time()))).fetchone()
        if not row:
            raise AppError(404, "invitation_unavailable", "This invitation is unavailable for your account.")
        gid = row["group_id"]
        if conn.execute("SELECT count(*) FROM education_members WHERE group_id=?", (gid,)).fetchone()[0] >= 100:
            raise AppError(409, "classroom_full", "This classroom group is full.")
        conn.execute("INSERT OR IGNORE INTO education_members(group_id,learner_id) VALUES (?,?)", (gid, uid))
        audit(conn, uid, "classroom_joined", gid)
    return {"id": gid}


@router.delete("/groups/{gid}/membership", status_code=204)
def leave(gid: str, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("DELETE FROM education_members WHERE group_id=? AND learner_id=?", (gid, user["id"]))
        audit(conn, user["id"], "classroom_left", gid)


@router.put("/groups/{gid}/assignments")
def assign(gid: str, req: Assignment, request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        group_owned(conn, gid, uid)
        if not conn.execute("SELECT 1 FROM teaching_courses WHERE id=? AND state='published' AND price_minor=0",
                            (req.course_id,)).fetchone():
            raise AppError(409, "course_unavailable", "Classroom assignments use published free courses.")
        conn.execute("""INSERT INTO education_assignments VALUES (?,?,?) ON CONFLICT(group_id,course_id)
                       DO UPDATE SET due_at=excluded.due_at""",
                     (gid, req.course_id, req.due_at.astimezone(UTC).isoformat() if req.due_at else None))
        audit(conn, uid, "classroom_course_assigned", gid)
    return {"id": gid}


@router.get("/groups/{gid}")
def report(gid: str, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        group = group_owned(conn, gid, user["id"])
        courses = conn.execute("""SELECT a.course_id,c.title,a.due_at,
             (SELECT count(*) FROM teaching_lessons l WHERE l.course_id=c.id) total
             FROM education_assignments a JOIN teaching_courses c ON c.id=a.course_id WHERE a.group_id=?
             ORDER BY c.title LIMIT 100""", (gid,))
        progress = conn.execute("""SELECT a.course_id,u.display_name,u.id learner_id,
             (SELECT count(*) FROM teaching_progress p JOIN teaching_lessons l ON l.id=p.lesson_id
              WHERE p.learner_id=u.id AND l.course_id=a.course_id) completed
             FROM education_members m JOIN users u ON u.id=m.learner_id
             JOIN education_assignments a ON a.group_id=m.group_id WHERE m.group_id=?
             ORDER BY a.course_id,u.display_name LIMIT 10000""", (gid,))
        return {"group": dict(group), "courses": [dict(row) for row in courses], "progress": [dict(row) for row in progress]}
