"""Persistent community interactions with account-scoped preferences."""
import hashlib
import json
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import Field

from . import auth
from .ecosystem import Body
from .errors import AppError

router = APIRouter(prefix="/api/community")


class PostStore:
    def __init__(self, db, examples):
        self.db = db
        with db.connect() as conn:
            for item in reversed(examples):
                payload = item | {"artist": "Sample member", "image_url": None, "created_at": "Sample",
                                  "likes": 0, "comments": 0, "is_sample": True}
                conn.execute("INSERT OR IGNORE INTO community_posts VALUES (?,?)", (item["id"], json.dumps(payload)))

    @staticmethod
    def origin(owner):
        if owner and owner.startswith("guest:"):
            return "visitor:" + hashlib.sha256(owner.encode()).hexdigest()
        return owner

    def put(self, key, value):
        with self.db.connect() as conn:
            conn.execute("INSERT INTO community_posts VALUES (?,?)", (key, json.dumps(value)))

    def get(self, key):
        with self.db.connect() as conn:
            row = conn.execute("SELECT payload FROM community_posts WHERE id=?", (key,)).fetchone()
            return json.loads(row["payload"]) if row else None

    def values(self):
        with self.db.connect() as conn:
            return [json.loads(row["payload"]) for row in conn.execute(
                "SELECT payload FROM community_posts ORDER BY rowid DESC LIMIT 250")]

    def update(self, key, operation):
        with self.db.connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT payload FROM community_posts WHERE id=?", (key,)).fetchone()
            if not row:
                return None
            result = operation(json.loads(row["payload"]))
            if "_likers" in result:
                result["_likers"] = sorted(result["_likers"])
            conn.execute("UPDATE community_posts SET payload=? WHERE id=?", (json.dumps(result), key))
            return result


def visible(conn, request, key):
    post = request.app.state.posts.get(key)
    if not post or conn.execute("SELECT 1 FROM hidden_resources WHERE resource_type='community' AND resource_id=?",
                                (key,)).fetchone():
        raise AppError(404, "post_missing", "This post is unavailable.")
    return post


class Comment(Body):
    body: str = Field(min_length=2, max_length=500)


@router.get("/{key}/comments")
def comments(key: str, request: Request):
    user = auth.current_user(request)
    with request.app.state.db.connect() as conn:
        visible(conn, request, key)
        rows = conn.execute("""SELECT c.id,c.body,c.created_at,c.user_id,u.display_name FROM community_comments c
          JOIN users u ON u.id=c.user_id WHERE c.post_id=? AND NOT EXISTS (
          SELECT 1 FROM community_preferences p WHERE p.kind='blocked' AND p.user_id=? AND p.value=CAST(c.user_id AS TEXT))
          ORDER BY c.id DESC LIMIT 50""", (key, user["id"] if user else None))
        return {"comments": [dict(row) for row in rows]}


@router.post("/{key}/comments", status_code=201)
def comment(key: str, req: Comment, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        visible(conn, request, key)
        if conn.execute("SELECT count(*) FROM community_comments WHERE user_id=? AND created_at>datetime('now','-1 hour')",
                        (user["id"],)).fetchone()[0] >= 20:
            raise AppError(429, "comment_limit", "Try commenting again later.")
        row = conn.execute("INSERT INTO community_comments(post_id,user_id,body) VALUES (?,?,?) RETURNING id",
                           (key, user["id"], req.body)).fetchone()
        return {"id": row["id"]}


@router.delete("/{key}/comments/{cid}", status_code=204)
def remove_comment(key: str, cid: int, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("DELETE FROM community_comments WHERE id=? AND post_id=? AND user_id=?", (cid, key, user["id"]))


@router.delete("/{key}", status_code=204)
def remove_post(key: str, request: Request):
    auth._check_origin(request)
    owner = PostStore.origin(request.app.state.visitor(request))
    post = request.app.state.posts.get(key)
    if not owner or not post or owner != post.get("_owner"):
        raise AppError(404, "post_missing", "This post is unavailable.")
    with request.app.state.db.connect() as conn:
        conn.execute("DELETE FROM community_posts WHERE id=?", (key,))
        conn.execute("DELETE FROM community_comments WHERE post_id=?", (key,))
        conn.execute("DELETE FROM community_preferences WHERE kind!='blocked' AND value=?", (key,))


@router.put("/preferences/{kind}/{value}/{action}")
def preference(kind: Literal["saved","muted","blocked"], value: str, action: Literal["add","remove"],
               request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if action == "remove":
            conn.execute("DELETE FROM community_preferences WHERE user_id=? AND kind=? AND value=?", (uid, kind, value))
            return {"ok": True}
        if kind == "blocked":
            if not value.isdigit() or len(value) > 18 or not conn.execute("SELECT 1 FROM users WHERE id=?", (value,)).fetchone():
                raise AppError(404, "user_missing", "This member is unavailable.")
            value = str(int(value))
        else:
            visible(conn, request, value)
        if conn.execute("SELECT count(*) FROM community_preferences WHERE user_id=?", (uid,)).fetchone()[0] >= 500:
            raise AppError(409, "preference_limit", "Remove a preference before adding another.")
        conn.execute("INSERT OR IGNORE INTO community_preferences VALUES (?,?,?)", (uid, kind, value))
    return {"ok": True}


@router.get("/preferences")
def preferences(request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        return {"preferences": [dict(row) for row in conn.execute(
            "SELECT kind,value FROM community_preferences WHERE user_id=? ORDER BY kind,value", (user["id"],))]}
