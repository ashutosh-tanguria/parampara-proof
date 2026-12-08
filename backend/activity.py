"""Private in-app activity and explicit account deletion requests."""
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request

from . import auth
from .ecosystem import Body, audit
from .errors import AppError

router = APIRouter(prefix="/api/activity", tags=["account activity"])
Category = Literal["learning", "messages", "commerce", "trust"]


class Preference(Body):
    enabled: bool


class Deletion(Body):
    confirm: Literal["REQUEST DELETION"]


@router.get("")
def feed(request: Request, before: int | None = Query(default=None, gt=0), user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        rows = conn.execute("""SELECT id,category,message,href,read_at,created_at FROM user_notifications
               WHERE user_id=? AND (? IS NULL OR id<?) ORDER BY id DESC LIMIT 50""", (uid, before, before))
        prefs = conn.execute("SELECT category,enabled FROM notification_preferences WHERE user_id=?", (uid,))
        count = conn.execute("SELECT count(*) FROM user_notifications WHERE user_id=? AND read_at IS NULL", (uid,)).fetchone()[0]
        return {"notifications": [dict(row) for row in rows], "unread": count,
                "preferences": {row["category"]: bool(row["enabled"]) for row in prefs}}


@router.patch("/{notification_id}/read", status_code=204)
def read(notification_id: int, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        if not conn.execute("""UPDATE user_notifications SET read_at=coalesce(read_at,datetime('now'))
             WHERE user_id=? AND id=?""", (user["id"], notification_id)).rowcount:
            raise AppError(404, "notification_missing", "This notification is unavailable.")


@router.put("/preferences/{category}", status_code=204)
def set_preference(category: Category, req: Preference, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("""INSERT INTO notification_preferences VALUES (?,?,?) ON CONFLICT(user_id,category)
                 DO UPDATE SET enabled=excluded.enabled""", (user["id"], category, req.enabled))


@router.get("/deletion")
def deletion_status(request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        row = conn.execute("SELECT requested_at FROM account_deletion_requests WHERE user_id=?", (user["id"],)).fetchone()
        return {"requested_at": row["requested_at"] if row else None}


@router.post("/deletion", status_code=201)
def request_deletion(req: Deletion, request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        changed = conn.execute("INSERT OR IGNORE INTO account_deletion_requests(user_id) VALUES (?)", (uid,)).rowcount
        if changed:
            audit(conn, uid, "account_deletion_requested", str(uid))
    return {"requested": True}


@router.delete("/deletion", status_code=204)
def withdraw_deletion(request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        if conn.execute("DELETE FROM account_deletion_requests WHERE user_id=?", (uid,)).rowcount:
            audit(conn, uid, "account_deletion_withdrawn", str(uid))
