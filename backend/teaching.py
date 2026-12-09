"""Instructor-authored courses with explicit preview, purchase and enrollment boundaries."""
import json
import time
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, Query, Request
from pydantic import Field

from . import auth, commerce, payments, trust, videos
from .coach_knowledge import Document, KnowledgeIndex, Source
from .db import like_pattern
from .ecosystem import LANGUAGES, Body, audit, require_published
from .errors import AppError
from .mudra.catalog import MUDRA_BY_SLUG
from .research import store as research
from .studio_learning import Question
from .studio_projects import PROJECT_BY_ID

router = APIRouter(prefix="/api/courses", tags=["courses"])
COURSES = """SELECT c.*, u.display_name instructor,
                   (SELECT COUNT(*) FROM teaching_lessons l WHERE l.course_id=c.id) lessons
             FROM teaching_courses c JOIN users u ON c.creator_id=u.id"""
COURSE_FIELDS = ("title", "summary", "description", "art_form", "level", "language", "objectives",
                 "prerequisites", "materials", "minutes", "price_minor", "rights_confirmed")
Level = Literal["beginner", "intermediate", "advanced"]


class Course(Body):
    title: str = Field(min_length=3, max_length=120)
    summary: str = Field(min_length=8, max_length=260)
    description: str = Field(min_length=8, max_length=2400)
    art_form: str
    level: Level
    language: LANGUAGES
    objectives: str = Field(min_length=5, max_length=800)
    prerequisites: str = Field(default="", max_length=500)
    materials: str = Field(default="", max_length=500)
    minutes: int = Field(ge=1, le=6000)
    price_minor: int = Field(ge=0, le=10_000_000)
    rights_confirmed: bool = False


class Lesson(Body):
    module: str = Field(min_length=1, max_length=100)
    position: int = Field(ge=1, le=50)
    title: str = Field(min_length=3, max_length=120)
    instructions: str = Field(min_length=5, max_length=3600)
    steps: str = Field(default="", max_length=2400)
    preview: bool = False
    youtube_url: str = Field(default="", max_length=500)
    video_start: int | None = Field(default=None, ge=0, le=43200)
    video_end: int | None = Field(default=None, ge=1, le=43200)
    video_credit: str = Field(default="", max_length=240)
    project_id: str | None = Field(default=None, max_length=100)
    assignment: str = Field(default="", max_length=900)


class Reflection(Body):
    reflection: str = Field(min_length=10, max_length=2400)


class Feedback(Body):
    feedback: str = Field(min_length=4, max_length=2000)


def get_course(conn, cid):
    row = conn.execute(COURSES + " WHERE c.id=?", (cid,)).fetchone()
    if not row:
        raise AppError(404, "course_missing", "This course is unavailable.")
    return row


def missing_lesson():
    return AppError(404, "lesson_missing", "This course lesson is unavailable.")


def enrolment(conn, row, uid):
    if uid is None:
        return False
    if conn.execute("SELECT 1 FROM teaching_enrollments WHERE course_id=? AND learner_id=?", (row["id"], uid)).fetchone():
        return True
    if conn.execute("""SELECT 1 FROM education_assignments a JOIN education_members m ON m.group_id=a.group_id
                   WHERE a.course_id=? AND m.learner_id=?""", (row["id"], uid)).fetchone():
        return True
    return has_purchase(conn, row["id"], uid)


def has_purchase(conn, cid, uid):
    return bool(conn.execute("""SELECT 1 FROM teaching_sales s JOIN product_orders o ON o.id=s.order_id
                                WHERE s.course_id=? AND o.buyer_id=?
                                AND o.state IN ('sandbox_paid','refund_pending')""", (cid, uid)).fetchone())


def self_learning(conn, row, uid):
    if uid == row["creator_id"] or not enrolment(conn, row, uid):
        raise AppError(403, "enrollment_required", "Enroll in this course to save your learning work.")


def authorizes(conn, row, uid):
    if row["creator_id"] != uid:
        raise AppError(404, "course_missing", "This course is unavailable.")


def draft_only(row):
    if row["state"] != "draft":
        raise AppError(409, "course_locked", "Published course content is fixed for enrolled learners. Create a new draft for revisions.")


def fields(req):
    art = auth.validate_art_form(req.art_form)
    return tuple(art if key == "art_form" else getattr(req, key) for key in COURSE_FIELDS)


def lesson_summary(row):
    return {key: row[key] for key in ("id", "module", "position", "title", "preview")}


def lesson_content(row):
    return dict(row) | {"steps": json.loads(row["steps"])}


@router.get("")
def catalogue(request: Request, q: str = Query(default="", max_length=120), art_form: str = "",
              domain: Literal["visual_arts", "dance"] | None = None,
              language: LANGUAGES | None = None, level: Level | None = None,
              price: Literal["free", "paid"] | None = None, offset: int = Query(default=0, ge=0, le=10000)):
    pattern = like_pattern(q.strip())
    if art_form:
        auth.validate_art_form(art_form)
    domain_clause = (
        " AND c.art_form='bharatanatyam'" if domain == "dance"
        else " AND c.art_form!='bharatanatyam'" if domain == "visual_arts"
        else ""
    )
    with request.app.state.db.connect() as conn:
        rows = conn.execute(COURSES + f""" WHERE c.state='published'{domain_clause}
            AND (c.title LIKE ? ESCAPE '\\' OR c.summary LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\')
            AND (?='' OR c.art_form=?) AND (? IS NULL OR c.language=?) AND (? IS NULL OR c.level=?)
            AND (? IS NULL OR (c.price_minor=0 AND ?='free') OR (c.price_minor>0 AND ?='paid'))
            ORDER BY c.published_at DESC,c.id LIMIT 24 OFFSET ?""",
            (pattern, pattern, pattern, art_form, art_form, language, language, level, level, price, price, price, offset))
        return {"courses": [dict(row) for row in rows]}


@router.get("/creator")
def creator(request: Request, user=Depends(auth.require_craftsperson)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        courses = conn.execute(COURSES + " WHERE c.creator_id=? ORDER BY c.created_at DESC,c.id LIMIT 100", (uid,))
        submissions = conn.execute("""SELECT l.course_id,l.id lesson_id,l.title,s.learner_id,s.reflection,s.feedback,
                                     s.submitted_at,s.reviewed_at,u.display_name
            FROM teaching_submissions s JOIN teaching_lessons l ON l.id=s.lesson_id
            JOIN teaching_courses c ON c.id=l.course_id JOIN users u ON u.id=s.learner_id
            WHERE c.creator_id=? ORDER BY s.reviewed_at IS NOT NULL,s.submitted_at DESC LIMIT 100""", (uid,))
        ledger = conn.execute("""SELECT l.*,s.title,o.mode FROM teaching_ledger l JOIN teaching_sales s ON s.order_id=l.order_id
                                 JOIN product_orders o ON o.id=s.order_id
                                 WHERE s.creator_id=? ORDER BY l.rowid DESC LIMIT 100""", (uid,))
        totals = conn.execute("""SELECT coalesce(sum(l.gross_minor),0) gross,coalesce(sum(l.fee_minor),0) fees,
                                 coalesce(sum(l.net_minor),0) net FROM teaching_ledger l JOIN teaching_sales s
                                 ON s.order_id=l.order_id WHERE s.creator_id=?""", (uid,)).fetchone()
        return {"courses": [dict(row) for row in courses], "submissions": [dict(row) for row in submissions],
                "ledger": [dict(row) for row in ledger], "totals": dict(totals)}


@router.get("/mine")
def mine(request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        rows = conn.execute(COURSES + """ WHERE EXISTS (SELECT 1 FROM teaching_enrollments e
             WHERE e.course_id=c.id AND e.learner_id=?) OR EXISTS (
             SELECT 1 FROM teaching_sales s JOIN product_orders o ON o.id=s.order_id
             WHERE s.course_id=c.id AND o.buyer_id=? AND o.state IN ('sandbox_paid','refund_pending')) OR EXISTS (
             SELECT 1 FROM education_assignments a JOIN education_members m ON m.group_id=a.group_id
             WHERE a.course_id=c.id AND m.learner_id=?)
             ORDER BY c.published_at DESC,c.id LIMIT 100""", (user["id"], user["id"], user["id"]))
        return {"courses": [dict(row) for row in rows]}


@router.post("", status_code=201)
def create_course(req: Course, request: Request, user=Depends(auth.require_craftsperson)):
    cid = uuid4().hex
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("""INSERT INTO teaching_courses(id,creator_id,title,summary,description,art_form,level,language,
                        objectives,prerequisites,materials,minutes,price_minor,rights_confirmed)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", (cid, user["id"], *fields(req)))
        audit(conn, user["id"], "course_draft_created", cid)
    return {"id": cid}


@router.get("/{cid}")
def detail(cid: str, request: Request):
    user = auth.current_user(request)
    uid = user["id"] if user else None
    with request.app.state.db.connect() as conn:
        course = get_course(conn, cid)
        owner = course["creator_id"] == uid
        enrolled = enrolment(conn, course, uid)
        if not (course["state"] == "published" or owner or enrolled):
            raise AppError(404, "course_missing", "This course is unavailable.")
        lessons = conn.execute("SELECT * FROM teaching_lessons WHERE course_id=? ORDER BY position", (cid,))
        done = [row[0] for row in conn.execute("""SELECT p.lesson_id FROM teaching_progress p
              JOIN teaching_lessons l ON l.id=p.lesson_id WHERE p.learner_id=? AND l.course_id=?""", (uid, cid))] if enrolled else []
        return {"course": dict(course), "owner": owner, "enrolled": enrolled, "completed": done,
                "lessons": [lesson_content(row) if owner else lesson_summary(row) for row in lessons],
                "checkout": payments.enabled(request.app.state.settings)}


@router.put("/{cid}")
def edit_course(cid: str, req: Course, request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        course = get_course(conn, cid)
        authorizes(conn, course, user["id"])
        draft_only(course)
        conn.execute("""UPDATE teaching_courses SET title=?,summary=?,description=?,art_form=?,level=?,language=?,
                     objectives=?,prerequisites=?,materials=?,minutes=?,price_minor=?,rights_confirmed=? WHERE id=?""",
                     (*fields(req), cid))
    return {"id": cid}


@router.post("/{cid}/lessons", status_code=201)
def save_lesson(cid: str, req: Lesson, request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        course = get_course(conn, cid)
        authorizes(conn, course, user["id"])
        draft_only(course)
        youtube_id = videos.parse_youtube(req.youtube_url) if req.youtube_url else None
        if req.project_id:
            if course["art_form"] == "bharatanatyam" and req.project_id.startswith("hasta:"):
                hasta_slug = req.project_id.split(":", 1)[1]
                if hasta_slug not in MUDRA_BY_SLUG:
                    raise AppError(400, "project_mismatch", "Choose a valid Bharatanatyam Hasta Studio demonstration.")
            elif PROJECT_BY_ID.get(req.project_id, {}).get("art_form") != course["art_form"]:
                raise AppError(400, "project_mismatch", "Choose a public project from the course's art form.")
        if (youtube_id and not req.video_credit) or (not youtube_id and (req.video_start is not None or req.video_end is not None)):
            raise AppError(400, "video_metadata", "Provide video attribution and use timestamps only with a YouTube link.")
        if req.video_end is not None and req.video_end <= (req.video_start or 0):
            raise AppError(400, "video_timestamp", "The video end must be later than its start.")
        steps = [line.strip() for line in req.steps.splitlines() if line.strip()]
        if len(steps) > 20:
            raise AppError(400, "too_many_steps", "Use up to 20 tutorial steps per lesson.")
        row = conn.execute("""INSERT INTO teaching_lessons(id,course_id,position,module,title,instructions,steps,preview,
             youtube_id,video_start,video_end,video_credit,project_id,assignment) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
             ON CONFLICT(course_id,position) DO UPDATE SET module=excluded.module,title=excluded.title,
             instructions=excluded.instructions,steps=excluded.steps,preview=excluded.preview,youtube_id=excluded.youtube_id,
             video_start=excluded.video_start,video_end=excluded.video_end,video_credit=excluded.video_credit,
             project_id=excluded.project_id,assignment=excluded.assignment RETURNING id""",
            (uuid4().hex, cid, req.position, req.module, req.title, req.instructions, json.dumps(steps), req.preview,
             youtube_id, req.video_start, req.video_end, req.video_credit, req.project_id, req.assignment)).fetchone()
        return {"id": row["id"]}


@router.delete("/{cid}/lessons/{lid}", status_code=204)
def delete_lesson(cid: str, lid: str, request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        course = get_course(conn, cid)
        authorizes(conn, course, user["id"])
        draft_only(course)
        if not conn.execute("DELETE FROM teaching_lessons WHERE id=? AND course_id=?", (lid, cid)).rowcount:
            raise missing_lesson()


@router.post("/{cid}/state/{state}")
def change_state(cid: str, state: Literal["publish", "archive"], request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        course = get_course(conn, cid)
        authorizes(conn, course, user["id"])
        if state == "publish":
            draft_only(course)
            require_published(conn, user["id"])
            if not course["rights_confirmed"] or not course["lessons"]:
                raise AppError(409, "publishing_incomplete", "Add a lesson and confirm content rights before publishing.")
            for row in conn.execute("SELECT project_id FROM teaching_lessons WHERE course_id=? AND project_id IS NOT NULL", (cid,)):
                if PROJECT_BY_ID.get(row["project_id"], {}).get("art_form") != course["art_form"]:
                    raise AppError(409, "project_mismatch", "Review guided project links for the course's art form.")
            conn.execute("UPDATE teaching_courses SET state='published',published_at=datetime('now') WHERE id=?", (cid,))
        elif course["state"] == "published":
            conn.execute("UPDATE teaching_courses SET state='archived' WHERE id=?", (cid,))
        else:
            raise AppError(409, "invalid_course_state", "Only a published course can be archived.")
        audit(conn, user["id"], "course_" + state, cid)
    return {"id": cid}


@router.post("/{cid}/enroll", status_code=201)
def enroll(cid: str, request: Request, user=Depends(auth.require_user)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        course = get_course(conn, cid)
        if course["state"] != "published" or course["creator_id"] == user["id"]:
            raise AppError(409, "enrollment_unavailable", "Enrollment is unavailable.")
        if course["price_minor"]:
            raise AppError(403, "purchase_required", "A confirmed course purchase is required.")
        conn.execute("INSERT OR IGNORE INTO teaching_enrollments(course_id,learner_id) VALUES (?,?)", (cid, user["id"]))
    return {"id": cid}


@router.post("/{cid}/checkout", status_code=201)
def checkout(cid: str, req: commerce.Checkout, request: Request, user=Depends(auth.require_user)):
    mode = payments.enabled(request.app.state.settings)
    if mode == "disabled":
        raise AppError(409, "checkout_disabled", "Sandbox checkout is disabled on this server.")
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        commerce.expire(conn)
        existing = conn.execute("""SELECT o.*,s.course_id FROM product_orders o LEFT JOIN teaching_sales s ON s.order_id=o.id
                         WHERE o.buyer_id=? AND o.request_id=?""", (uid, req.idempotency_key)).fetchone()
        if existing:
            if existing["course_id"] != cid:
                raise AppError(409, "checkout_conflict", "This request already identifies a different order.")
            return {"id": existing["id"]}
        course = get_course(conn, cid)
        if course["state"] != "published" or course["creator_id"] == uid or not course["price_minor"] or enrolment(conn, course, uid):
            raise AppError(409, "checkout_unavailable", "This course is unavailable for purchase.")
        require_published(conn, course["creator_id"])
        if conn.execute("SELECT 1 FROM product_orders WHERE buyer_id=? AND state='pending'", (uid,)).fetchone():
            raise AppError(409, "pending_order", "Resolve your pending order before starting another.")
        oid = uuid4().hex
        price = course["price_minor"]
        conn.execute("""INSERT INTO product_orders(id,buyer_id,request_id,state,subtotal,mode,expires_at)
                   VALUES (?,?,?,'pending',?,?,?)""", (oid, uid, req.idempotency_key, price, mode, int(time.time()) + 1800))
        conn.execute("""INSERT INTO teaching_sales(order_id,course_id,creator_id,title,gross_minor,fee_minor)
                   VALUES (?,?,?,?,?,0)""", (oid, cid, course["creator_id"], course["title"], price))
        audit(conn, uid, "course_sandbox_order_reserved", oid)
    return {"id": oid}


def get_lesson(conn, cid, lid):
    row = conn.execute("SELECT * FROM teaching_lessons WHERE course_id=? AND id=?", (cid, lid)).fetchone()
    if not row:
        raise missing_lesson()
    return row


@router.get("/{cid}/lessons/{lid}")
def read_lesson(cid: str, lid: str, request: Request):
    user = auth.current_user(request)
    uid = user["id"] if user else None
    with request.app.state.db.connect() as conn:
        course = get_course(conn, cid)
        lesson = get_lesson(conn, cid, lid)
        enrolled = enrolment(conn, course, uid)
        if not (uid == course["creator_id"] or enrolled or (lesson["preview"] and course["state"] == "published")):
            raise missing_lesson()
        submission = conn.execute("SELECT reflection,feedback,reviewed_at FROM teaching_submissions WHERE lesson_id=? AND learner_id=?",
                                  (lid, uid)).fetchone() if enrolled else None
        return {"course": dict(course), "lesson": lesson_content(lesson), "enrolled": enrolled,
                "submission": dict(submission) if submission else None}


@router.post("/{cid}/lessons/{lid}/complete")
def mark_done(cid: str, lid: str, request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        course = get_course(conn, cid)
        self_learning(conn, course, uid)
        lesson = get_lesson(conn, cid, lid)
        if lesson["assignment"] and not conn.execute("""SELECT 1 FROM teaching_submissions
               WHERE lesson_id=? AND learner_id=? AND reviewed_at IS NOT NULL""", (lid, uid)).fetchone():
            raise AppError(409, "review_required", "Submit this assignment and receive instructor feedback first.")
        conn.execute("INSERT OR IGNORE INTO teaching_progress(lesson_id,learner_id) VALUES (?,?)", (lid, uid))
        done = conn.execute("""SELECT count(*) FROM teaching_progress p JOIN teaching_lessons l ON l.id=p.lesson_id
                                WHERE l.course_id=? AND p.learner_id=?""", (cid, uid)).fetchone()[0]
        record = trust.completion(conn, uid, "course_completion", "teaching:" + cid,
                    {"title": course["title"], "instructor": course["instructor"], "lessons_completed": done}) if done == course["lessons"] else None
    return {"completed": done, "record": record}


@router.put("/{cid}/lessons/{lid}/submission")
def submit(cid: str, lid: str, req: Reflection, request: Request, user=Depends(auth.require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        self_learning(conn, get_course(conn, cid), uid)
        if not get_lesson(conn, cid, lid)["assignment"]:
            raise AppError(409, "assignment_missing", "This lesson has no assignment.")
        row = conn.execute("SELECT reviewed_at FROM teaching_submissions WHERE lesson_id=? AND learner_id=?", (lid, uid)).fetchone()
        if row and row["reviewed_at"]:
            raise AppError(409, "assignment_reviewed", "This reviewed submission is a teaching record.")
        conn.execute("""INSERT INTO teaching_submissions(lesson_id,learner_id,reflection) VALUES (?,?,?)
                        ON CONFLICT(lesson_id,learner_id) DO UPDATE SET reflection=excluded.reflection,submitted_at=datetime('now')""",
                     (lid, uid, req.reflection))
    return {"id": lid}


@router.put("/{cid}/lessons/{lid}/submissions/{learner_id}")
def feedback(cid: str, lid: str, learner_id: int, req: Feedback, request: Request, user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        authorizes(conn, get_course(conn, cid), user["id"])
        get_lesson(conn, cid, lid)
        if not conn.execute("""UPDATE teaching_submissions SET feedback=?,reviewed_at=datetime('now')
                WHERE lesson_id=? AND learner_id=?""", (req.feedback, lid, learner_id)).rowcount:
            raise AppError(404, "submission_missing", "This assignment is unavailable.")
        audit(conn, user["id"], "course_assignment_reviewed", lid)
    return {"id": lid}


@router.post("/{cid}/lessons/{lid}/coach")
def coach(cid: str, lid: str, req: Question, request: Request):
    auth._check_origin(request)
    research.require_ai_access(request)
    payload = read_lesson(cid, lid, request)
    course = payload["course"]
    lesson = payload["lesson"]
    label = "Instructor-authored · " + lesson["title"]
    source = Source(
        title=label,
        url="/dance/bharatanatyam" if course["art_form"] == "bharatanatyam" else "/art-forms/" + course["art_form"],
        source_type="instructor",
    )
    chunks = [lesson["instructions"], *lesson["steps"]]
    index = KnowledgeIndex(Document(
        document_id=f"instruction-{number}", art_form=course["art_form"], topic="technique",
        title=f"{lesson['title']} · {'Read' if number == 0 else f'Step {number}'}", content=content,
        language=course["language"], difficulty=course["level"], review_status="instructor_authored", sources=(source,),
    ) for number, content in enumerate(chunks))
    hits = index.search(req.question, art=course["art_form"], language=course["language"], limit=1)
    return {
        "excerpt": hits[0].document.content if hits else "This lesson has no matching passage. Try a term from its instructions.",
        "source": label, "url": f"/courses/{cid}/lessons/{lid}",
    }


@router.patch("/{cid}/lessons/{lid}/position/{direction}")
def reorder(cid: str, lid: str, direction: Literal["earlier", "later"], request: Request,
            user=Depends(auth.require_craftsperson)):
    with request.app.state.db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        course = get_course(conn, cid)
        authorizes(conn, course, user["id"])
        draft_only(course)
        current = get_lesson(conn, cid, lid)
        adjacent_sql = ("SELECT id,position FROM teaching_lessons WHERE course_id=? AND position<? ORDER BY position DESC LIMIT 1"
                        if direction == "earlier" else
                        "SELECT id,position FROM teaching_lessons WHERE course_id=? AND position>? ORDER BY position LIMIT 1")
        neighbor = conn.execute(adjacent_sql, (cid, current["position"])).fetchone()
        if neighbor:
            # Position 51 is reserved for a transaction-local move.
            conn.execute("UPDATE teaching_lessons SET position=51 WHERE id=?", (lid,))
            conn.execute("UPDATE teaching_lessons SET position=? WHERE id=?", (current["position"], neighbor["id"]))
            conn.execute("UPDATE teaching_lessons SET position=? WHERE id=?", (neighbor["position"], lid))
    return {"id": lid}
