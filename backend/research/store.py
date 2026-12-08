"""Research persistence, consent checks, and lifecycle cleanup."""
import hashlib
import io
import json
import os
import secrets
from pathlib import Path
from threading import Lock
from uuid import uuid4

from fastapi import Depends, Request

from ..auth import current_user, require_user
from ..coach_knowledge import Document, KnowledgeIndex
from ..errors import AppError
from ..lessons import LESSON_BY_ID
from ..uploads import decode_image, downscale
from .forms import ART_CRITERIA, POLICY, VERSION

SCHEMA = Path(__file__).with_name("schema.sql").read_text()
ACTIVE = "withdrawn_at IS NULL AND expires_at > datetime('now')"
MAX_ART = 30
MAX_IMAGE = 1024 * 1024
KNOWLEDGE_LOCK = Lock()


def identifier(prefix):
    return f"{prefix}-{uuid4().hex}"


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def missing(message="This research item is unavailable."):
    return AppError(404, "research_not_found", message)


def conflict(message):
    return AppError(409, "research_conflict", message)


def denied(message="This workspace requires research staff access."):
    return AppError(403, "research_forbidden", message)


def invalid(message):
    return AppError(400, "research_invalid", message)


def row(db, sql, params=()):
    return db.execute(sql, params).fetchone()


def must(db, sql, params=()):
    result = row(db, sql, params)
    if result is None:
        raise missing()
    return result


def write(db):
    db.execute("BEGIN IMMEDIATE")


def register(db, uid):
    db.execute("INSERT OR IGNORE INTO research_people VALUES (?,?)", (uid, identifier("pp")))
    return must(db, "SELECT code FROM research_people WHERE user_id=?", (uid,))["code"]


def is_staff(db, uid):
    return bool(row(db, "SELECT 1 FROM research_staff WHERE user_id=?", (uid,)))


def staff(request: Request, user=Depends(require_user)):
    with request.app.state.db.connect() as db:
        if not is_staff(db, user["id"]):
            raise denied()
    return user


def demo_mode(request):
    return synthetic_mode(request.app)


def synthetic_mode(app):
    return not app.state.settings.production and os.getenv("PP_RESEARCH_DEMO") == "1"


def audit(db, actor, kind, subject, **details):
    db.execute("INSERT INTO research_events(actor,kind,subject,details) VALUES (?,?,?,?)",
               (actor, kind, subject, encode(details)))


def has_consent(db, uid, purpose, scope):
    return bool(row(db, f"SELECT 1 FROM research_consent WHERE learner=? AND purpose=? AND scope=? AND {ACTIVE}",
                    (uid, purpose, scope)))


def grant(db, uid, purpose, scope):
    db.execute("""UPDATE research_consent SET withdrawn_at=datetime('now')
                  WHERE learner=? AND purpose=? AND scope=? AND withdrawn_at IS NULL
                  AND expires_at <= datetime('now')""", (uid, purpose, scope))
    db.execute("INSERT OR IGNORE INTO research_consent(learner,purpose,scope,version,policy) VALUES (?,?,?,?,?)",
               (uid, purpose, scope, VERSION, POLICY))


def revoke(db, uid, purpose, scope):
    db.execute("""UPDATE research_consent SET withdrawn_at=datetime('now')
                  WHERE learner=? AND purpose=? AND scope=? AND withdrawn_at IS NULL""", (uid, purpose, scope))
    if purpose == "artwork_review":
        erase_reviews(db, "artwork", scope, uid)
        db.execute("DELETE FROM research_events WHERE kind='annotation_resolution' AND subject=?", (scope,))
        revoke_exports(db, scope)
    if purpose == "coach_review":
        erase_reviews(db, "coach", scope, uid)
    if purpose == "dataset":
        revoke_exports(db, scope)
    if purpose == "model_development":
        revoke_exports(db, scope, model_only=True)
    if purpose == "usability":
        for item in db.execute("SELECT phase,response FROM research_assessments WHERE study=? AND learner=?", (scope, uid)):
            data = json.loads(item["response"])
            data.update(survey={}, comments="")
            db.execute("UPDATE research_assessments SET response=? WHERE study=? AND learner=? AND phase=?",
                       (encode(data), scope, uid, item["phase"]))


def revoke_exports(db, artwork, model_only=False):
    db.execute("""UPDATE research_export_items SET withdrawn_at=coalesce(withdrawn_at,datetime('now'))
                  WHERE artwork=? AND export IN (SELECT id FROM research_exports WHERE ?=0 OR purpose='model_development')""",
               (artwork, model_only))
    db.execute("""UPDATE research_exports SET revoked_at=coalesce(revoked_at,datetime('now')) WHERE id IN
                  (SELECT export FROM research_export_items WHERE artwork=? AND withdrawn_at IS NOT NULL)""", (artwork,))


def erase_reviews(db, kind, target, learner):
    db.execute("""DELETE FROM research_revisions WHERE review IN
                  (SELECT id FROM research_reviews WHERE kind=? AND target=? AND learner=?)""", (kind, target, learner))
    db.execute("""UPDATE research_reviews SET status='withdrawn', context='', thread=NULL
                  WHERE kind=? AND target=? AND learner=? AND status<>'withdrawn'""", (kind, target, learner))


def erase_art(db, art):
    for purpose in ("artwork_review", "dataset", "model_development", "public_display"):
        revoke(db, art["learner"], purpose, art["id"])
    db.execute("DELETE FROM research_art WHERE id=?", (art["id"],))


def forget_analysis(database, source):
    with database.connect() as db:
        write(db)
        art = row(db, "SELECT * FROM research_art WHERE source=?", (source,))
        if art:
            erase_art(db, art)
        retire_missing_coach(db)


def retire_missing_coach(db):
    for item in db.execute("""SELECT DISTINCT learner,target FROM research_reviews r WHERE kind='coach'
                              AND status<>'withdrawn' AND NOT EXISTS
                              (SELECT 1 FROM coach_turns t WHERE t.owner='user:' || r.learner
                               AND t.id=r.target AND t.thread_id=r.thread
                               AND (t.review_expires IS NULL OR t.review_expires > unixepoch()))"""):
        revoke(db, item["learner"], "coach_review", item["target"])


def withdraw_study(db, uid, study):
    for item in db.execute("""SELECT * FROM research_art WHERE learner=? AND study=?""", (uid, study)).fetchall():
        erase_art(db, item)
    db.execute("DELETE FROM research_assessments WHERE learner=? AND study=?", (uid, study))
    for purpose in ("pilot", "usability"):
        revoke(db, uid, purpose, study)
    db.execute("UPDATE research_enrollment SET stage='withdrawn', activity_at=NULL WHERE learner=? AND study=?", (uid, study))


def purge(database):
    with database.connect() as db:
        write(db)
        for consent in db.execute("""SELECT learner,purpose,scope FROM research_consent
                                     WHERE withdrawn_at IS NULL AND expires_at<=datetime('now')""").fetchall():
            if consent["purpose"] == "pilot":
                withdraw_study(db, consent["learner"], consent["scope"])
            else:
                revoke(db, consent["learner"], consent["purpose"], consent["scope"])
        for art in db.execute("SELECT * FROM research_art WHERE expires_at <= datetime('now')").fetchall():
            erase_art(db, art)
        retire_missing_coach(db)


def pilot_status(db, uid):
    return row(db, f"""SELECT e.study,e.arm,e.stage FROM research_enrollment e
                   JOIN research_studies s ON s.id=e.study
                   JOIN research_consent c ON c.scope=e.study AND c.learner=e.learner AND c.purpose='pilot'
                   WHERE e.learner=? AND e.stage NOT IN ('withdrawn','completed') AND s.status='open'
                   AND c.{ACTIVE} ORDER BY e.assigned_at DESC LIMIT 1""", (uid,))


def tutorial_only(db, uid):
    study = pilot_status(db, uid)
    return bool(study and study["arm"] == "tutorial_only")


def require_ai_access(request: Request):
    user = current_user(request)
    if user is None:
        return
    with request.app.state.db.connect() as db:
        limited = tutorial_only(db, user["id"])
    if limited:
        raise denied("Your assigned pilot activity uses the tutorial and guided practice. AI tools return when you finish or withdraw.")


def image_bytes(data, settings):
    image = downscale(decode_image(data, settings.max_upload_bytes, settings.max_pixels), max_side=1200)
    out = io.BytesIO()
    image.save(out, format="JPEG", quality=80, optimize=True)
    value = out.getvalue()
    if len(value) > MAX_IMAGE:
        raise invalid("Choose a smaller artwork image.")
    return value


def lesson_for(lesson):
    found = LESSON_BY_ID.get(lesson)
    if found is None:
        raise invalid("Choose an existing lesson.")
    return found


def add_art(db, uid, lesson, objective, image, *, synthetic, source=None, evidence=None,
            rights=False, domain="beginner_practice", original_group=None, study=None, phase=None):
    if row(db, "SELECT count(*) n FROM research_art WHERE learner=?", (uid,))["n"] >= MAX_ART:
        raise conflict("Remove an older research artwork before adding another.")
    art_id = identifier("art")
    checksum = hashlib.sha256(image).hexdigest()
    if original_group:
        group = must(db, "SELECT original_group FROM research_art WHERE learner=? AND id=?", (uid, original_group))["original_group"]
    else:
        prior = row(db, "SELECT original_group FROM research_art WHERE learner=? AND checksum=?", (uid, checksum))
        group = prior["original_group"] if prior else art_id
    db.execute("""INSERT INTO research_art(id,learner,source,art,lesson,objective,image,evidence,checksum,original_group,
                  rights,domain,synthetic,study,phase) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
               (art_id, uid, source, lesson_for(lesson)["art_form"], lesson, objective, image,
                encode(evidence) if evidence else None, checksum, group, rights, domain, synthetic, study, phase))
    register(db, uid)
    return art_id


def rubric_for(db, art, lesson, target):
    study = row(db, """SELECT s.protocol FROM research_studies s JOIN research_assessments a ON a.study=s.id
                       WHERE a.art_id=?""", (target,))
    if study:
        return json.loads(study["protocol"])["rubric"]
    return {"technique": ART_CRITERIA[art], "objective": lesson_for(lesson)["summary"]}


def refresh_knowledge(app):
    # Workers check the publication revision before a chat. Serialize index replacement within each worker.
    with KNOWLEDGE_LOCK:
        return _refresh_knowledge(app)


def _refresh_knowledge(app):
    flag = int(synthetic_mode(app))
    with app.state.db.connect() as db:
        db.execute("BEGIN")
        rev = row(db, "SELECT coalesce(max(rowid),0) AS n FROM research_publications WHERE synthetic=?", (flag,))["n"]
        marker = (flag, rev)
        if getattr(app.state, "research_knowledge_revision", None) == marker:
            return app.state.coach_index
        replacements = {item["document"]: json.loads(item["response"]) for item in db.execute(
            """SELECT p.* FROM research_publications p JOIN
               (SELECT document,max(version) AS v FROM research_publications WHERE synthetic=? GROUP BY document) q
               ON p.document=q.document AND p.version=q.v""", (flag,))}
    revised = []
    for doc in app.state.research_base_documents:
        change = replacements.get(doc.document_id)
        if change:
            fields = doc.model_dump()
            fields.update(review_status=change["status"], content=change["content"])
            doc = Document.model_validate(fields)
        if doc.review_status != "deprecated":
            revised.append(doc)
    index = KnowledgeIndex(revised, None if rev else app.state.research_semantic)
    app.state.coach_index = index
    app.state.research_knowledge_revision = marker
    return index


def assignment(seed, position, stratum):
    raw = hashlib.sha256(f"{seed}:{stratum}:{position // 2}".encode()).digest()
    return ("tutorial_only", "ai_assisted")[(raw[0] + position % 2) % 2]


def random_seed():
    return secrets.token_hex(24)


def install(database):
    with database.connect() as db:
        db.executescript(SCHEMA)
        write(db)
        changes = {
            "research_practitioners": {"synthetic": "INTEGER NOT NULL DEFAULT 0"},
            "research_reviews": {"synthetic": "INTEGER NOT NULL DEFAULT 0", "audit_opened": "INTEGER NOT NULL DEFAULT 0"},
            "research_art": {"study": "TEXT REFERENCES research_studies(id)", "phase": "TEXT"},
            "research_enrollment": {"practice_confirmed": "INTEGER NOT NULL DEFAULT 0", "allocation_position": "INTEGER"},
            "research_export_items": {"withdrawn_at": "TEXT"},
            "research_publications": {"synthetic": "INTEGER NOT NULL DEFAULT 0"},
        }
        for table, definitions in changes.items():
            existing = {entry["name"] for entry in db.execute(f"PRAGMA table_info({table})")}
            for column, spec in definitions.items():
                if column not in existing:
                    db.execute(f"ALTER TABLE {table} ADD COLUMN {column} {spec}")


def record_practice(db, learner, lesson):
    db.execute("""UPDATE research_enrollment SET practice_confirmed=1 WHERE learner=? AND stage='baseline_complete'
                  AND study IN (SELECT id FROM research_studies WHERE lesson=? AND status='open')""", (learner, lesson))
