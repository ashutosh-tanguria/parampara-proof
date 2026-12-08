"""SQLite-backed coach conversations scoped to an account or the existing guest cookie."""
import hashlib
import json
import re
import time

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field

from .auth import _check_origin, current_user
from .coach_knowledge import normalize
from .coach_workflow import FOLLOWUP, Preferences
from .content import CATALOGUE
from .errors import AppError, error_response
from .lessons import LESSON_BY_ID

HEX_ID = r"^[0-9a-f]{32}$"
MAX_THREADS = 30
MAX_TURNS = 24
GUEST_TTL = 30 * 86400
PRIVATE = {"Cache-Control": "private, no-store"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS coach_threads (
  owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL,
  art_form TEXT, lesson_id TEXT, analysis_id TEXT, previous_analysis_id TEXT,
  preferences TEXT NOT NULL DEFAULT '{}', focus_question TEXT NOT NULL DEFAULT '',
  updated REAL NOT NULL, version INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (owner, id)
);
CREATE INDEX IF NOT EXISTS coach_threads_recent ON coach_threads(owner, updated DESC);
CREATE TABLE IF NOT EXISTS coach_turns (
  seq INTEGER PRIMARY KEY, owner TEXT NOT NULL, thread_id TEXT NOT NULL, id TEXT NOT NULL,
  question TEXT NOT NULL, reply TEXT NOT NULL, analysis_id TEXT, previous_analysis_id TEXT,
  review_expires REAL,
  UNIQUE(owner, thread_id, id),
  FOREIGN KEY (owner, thread_id) REFERENCES coach_threads(owner, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS coach_turns_expiry ON coach_turns(review_expires);
"""


class CoachBodyLimit:
    """Bound JSON bodies, including requests without a Content-Length header."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in {"POST", "PATCH", "PUT"}:
            await self.app(scope, receive, send)
            return
        path = scope["path"]
        research = path.startswith("/api/research/") and not re.fullmatch(r"/api/research/studies/[^/]+/artwork", path)
        product = (path.startswith(("/api/shop/", "/api/studio/", "/api/trust/", "/api/community/"))
                   and path != "/api/shop/webhooks/razorpay")
        explanation = path.startswith("/api/analysis/") and path.endswith("/explanation")
        if not (research or product or explanation or path == "/api/chat" or path.startswith("/api/coach/threads")):
            await self.app(scope, receive, send)
            return
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > (96 if research else 16) * 1024:
                response = error_response(413, "request_too_large", "The request is too large.", PRIVATE)
                await response(scope, receive, send)
                return
            body.extend(chunk)
            if not message.get("more_body"):
                break

        buffered = bytes(body)

        async def replay():
            nonlocal buffered
            if buffered is None:
                return await receive()
            data, buffered = buffered, None
            return {"type": "http.request", "body": data, "more_body": False}

        await self.app(scope, replay, send)


class Context(BaseModel):
    art_form: str | None = Field(default=None, max_length=40)
    lesson_id: str | None = Field(default=None, max_length=60)
    analysis_id: str | None = Field(default=None, pattern=HEX_ID)
    previous_analysis_id: str | None = Field(default=None, pattern=HEX_ID)


class CreateThread(Context):
    id: str = Field(pattern=HEX_ID)
    account_id: int | None = None


class EditThread(BaseModel):
    title: str | None = Field(default=None, max_length=80)
    art_form: str | None = Field(default=None, max_length=40)
    preferences: Preferences | None = None
    detach_review: bool = False
    account_id: int | None = None


def scope(request, response, visitor, account_id=None):
    user = current_user(request)
    if account_id is not None and account_id != (user["id"] if user else 0):
        raise AppError(403, "account_changed", "Your account changed. Reload to continue.")
    response.headers.update(PRIVATE)
    if user:
        return f"user:{user['id']}"
    token = visitor(request, response).split(":", 1)[1]
    return "guest:" + hashlib.sha256(token.encode()).hexdigest()


def get_thread(db, owner: str, identifier: str):
    row = db.execute("SELECT * FROM coach_threads WHERE owner=? AND id=?", (owner, identifier)).fetchone()
    if not row or (owner.startswith("guest:") and row["updated"] < time.time() - GUEST_TTL):
        raise AppError(404, "thread_not_found", "This conversation is unavailable.")
    return row


def visible_turn(row, request, owned_analysis):
    return all(not row[key] or owned_analysis(row[key], request) for key in ("analysis_id", "previous_analysis_id"))


def view(row, request, owned_analysis, turns=None):
    review = owned_analysis(row["analysis_id"], request) if row["analysis_id"] else None
    data = {"id": row["id"], "title": row["title"], "art_form": row["art_form"], "lesson_id": row["lesson_id"],
            "has_review": bool(row["analysis_id"]), "review": None, "preferences": json.loads(row["preferences"])}
    if review:
        data["review"] = {"image_url": review["image_url"], "art_form": review["target_art_form"]}
    if turns is not None:
        data["turns"] = [{"id": turn["id"], "question": turn["question"], "reply": json.loads(turn["reply"])}
                         for turn in turns if visible_turn(turn, request, owned_analysis)]
    return data


def forget_review(database, analysis_id):
    with database.connect() as db:
        db.execute("DELETE FROM coach_turns WHERE analysis_id=? OR previous_analysis_id=?", (analysis_id, analysis_id))
        db.execute("""UPDATE coach_threads SET analysis_id=CASE WHEN analysis_id=? THEN NULL ELSE analysis_id END,
                   previous_analysis_id=CASE WHEN previous_analysis_id=? THEN NULL ELSE previous_analysis_id END,
                   focus_question='', version=version+1
                   WHERE analysis_id=? OR previous_analysis_id=?""", (analysis_id,) * 4)


def purge(database):
    now = time.time()
    with database.connect() as db:
        db.execute("DELETE FROM coach_turns WHERE review_expires < ?", (now,))
        db.execute("DELETE FROM coach_threads WHERE owner LIKE 'guest:%' AND updated < ?", (now - GUEST_TTL,))


def routes(database, visitor, owned_analysis, rate_limit):
    from .research.store import require_ai_access

    router = APIRouter(prefix="/api/coach/threads")

    @router.get("")
    def list_threads(request: Request, response: Response):
        require_ai_access(request)
        owner = scope(request, response, visitor)
        with database.connect() as db:
            records = db.execute("""SELECT id, title FROM coach_threads WHERE owner=? AND updated>=?
                                 ORDER BY updated DESC, id LIMIT ?""",
                                 (owner, time.time() - GUEST_TTL if owner.startswith("guest:") else 0, MAX_THREADS))
            return [dict(row) for row in records]

    @router.post("", status_code=201)
    def create_thread(body: CreateThread, request: Request, response: Response, _rl: None = Depends(rate_limit)):
        _check_origin(request)
        require_ai_access(request)
        owner = scope(request, response, visitor, body.account_id)
        lesson = LESSON_BY_ID.get(body.lesson_id)
        analysis = owned_analysis(body.analysis_id, request) if body.analysis_id else None
        if body.art_form and body.art_form not in CATALOGUE or body.lesson_id and not lesson:
            raise AppError(400, "invalid_context", "Choose an available art form or lesson.")
        if ((body.analysis_id and not analysis) or
                (body.previous_analysis_id and (not analysis or body.previous_analysis_id == body.analysis_id or
                 not owned_analysis(body.previous_analysis_id, request)))):
            raise AppError(404, "review_unavailable", "The private review is unavailable.")
        art = body.art_form or (lesson["art_form"] if lesson else None) or (analysis["target_art_form"] if analysis else None)
        with database.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            now = time.time()
            if owner.startswith("guest:"):
                db.execute("DELETE FROM coach_threads WHERE owner=? AND updated<?", (owner, now - GUEST_TTL))
            existing = db.execute("SELECT id FROM coach_threads WHERE owner=? AND id=?", (owner, body.id)).fetchone()
            if not existing:
                count = db.execute("SELECT count(*) FROM coach_threads WHERE owner=?", (owner,)).fetchone()[0]
                if count >= MAX_THREADS:
                    raise AppError(409, "thread_limit", f"Delete a conversation before creating more than {MAX_THREADS}.")
                db.execute("""INSERT INTO coach_threads(owner,id,title,art_form,lesson_id,analysis_id,previous_analysis_id,updated)
                              VALUES(?,?,?,?,?,?,?,?)""",
                           (owner, body.id, "New chat", art, body.lesson_id, body.analysis_id, body.previous_analysis_id, now))
            row = get_thread(db, owner, body.id)
        return view(row, request, owned_analysis, ())

    @router.get("/{identifier}")
    def load_thread(identifier: str, request: Request, response: Response):
        require_ai_access(request)
        owner = scope(request, response, visitor)
        with database.connect() as db:
            row = get_thread(db, owner, identifier)
            turns = db.execute("SELECT * FROM coach_turns WHERE owner=? AND thread_id=? ORDER BY seq",
                               (owner, identifier)).fetchall()
        return view(row, request, owned_analysis, turns)

    @router.patch("/{identifier}")
    def edit_thread(identifier: str, body: EditThread, request: Request, response: Response,
                    _rl: None = Depends(rate_limit)):
        _check_origin(request)
        require_ai_access(request)
        owner = scope(request, response, visitor, body.account_id)
        if body.art_form and body.art_form not in CATALOGUE:
            raise AppError(400, "invalid_context", "Choose an available art form.")
        with database.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = get_thread(db, owner, identifier)
            title = " ".join(body.title.split()) if body.title is not None else row["title"]
            if not title:
                raise AppError(400, "invalid_title", "Enter a conversation title.")
            change_art = "art_form" in body.model_fields_set and body.art_form != row["art_form"]
            art = body.art_form if change_art else row["art_form"]
            db.execute("""UPDATE coach_threads SET title=?, art_form=?, lesson_id=?, analysis_id=?,
                          previous_analysis_id=?, preferences=?, focus_question=?, version=version+1, updated=?
                          WHERE owner=? AND id=?""",
                       (title, art, None if change_art else row["lesson_id"], None if body.detach_review else row["analysis_id"],
                        None if body.detach_review else row["previous_analysis_id"],
                        body.preferences.model_dump_json() if body.preferences else row["preferences"],
                        "" if change_art or body.detach_review else row["focus_question"], time.time(), owner, identifier))
            row = get_thread(db, owner, identifier)
        return view(row, request, owned_analysis)

    @router.delete("/{identifier}", status_code=204)
    def delete_thread(identifier: str, request: Request, response: Response, _rl: None = Depends(rate_limit)):
        _check_origin(request)
        owner = scope(request, response, visitor)
        with database.connect() as db:
            get_thread(db, owner, identifier)
            db.execute("DELETE FROM coach_threads WHERE owner=? AND id=?", (owner, identifier))
            from .research.store import retire_missing_coach

            retire_missing_coach(db)
        return Response(status_code=204, headers=PRIVATE)

    return router


def store_turn(db, thread, request_id, question, result, analysis_ids, expires):
    owner, identifier = thread["owner"], thread["id"]
    title = thread["title"]
    if title == "New chat":
        title = f"{result.art_form.capitalize()} review" if any(analysis_ids) and result.art_form else (
            "Artwork review" if any(analysis_ids) else question[:60])
    art = result.art_form or thread["art_form"]
    switched = art != thread["art_form"]
    followup = result.intent != "unsupported" and not FOLLOWUP.fullmatch(normalize(question))
    db.execute("""UPDATE coach_threads SET title=?, art_form=?, lesson_id=?, focus_question=?, version=version+1, updated=?
                  WHERE owner=? AND id=?""", (title, art, None if switched else thread["lesson_id"],
               "" if any(analysis_ids) else question if followup else thread["focus_question"] if not switched else "",
               time.time(), owner, identifier))
    db.execute("""INSERT INTO coach_turns(owner,thread_id,id,question,reply,analysis_id,previous_analysis_id,review_expires)
                  VALUES(?,?,?,?,?,?,?,?)""",
               (owner, identifier, request_id, question, result.model_dump_json(), *analysis_ids, expires))
    db.execute("""DELETE FROM coach_turns WHERE owner=? AND thread_id=? AND seq NOT IN
                  (SELECT seq FROM coach_turns WHERE owner=? AND thread_id=? ORDER BY seq DESC LIMIT ?)""",
               (owner, identifier, owner, identifier, MAX_TURNS))
