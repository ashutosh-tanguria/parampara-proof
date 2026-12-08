"""Learner consent, practitioner onboarding, and optional educational pilots."""
import io
import json
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from fastapi.responses import Response
from PIL import Image

from ..auth import require_user
from ..errors import AppError
from . import forms as f
from . import store as s

router = APIRouter(prefix="/api/research", tags=["Research"])


def public_study(item):
    protocol = json.loads(item["protocol"])
    lesson = s.lesson_for(item["lesson"])
    return {"id": item["id"], "title": item["title"], "lesson": item["lesson"], "status": item["status"],
            "lesson_title": lesson["title"], "art": lesson["art_form"], **protocol}


def owned_art(db, uid, artwork):
    return s.must(db, """SELECT * FROM research_art WHERE id=? AND learner=? AND expires_at>datetime('now')""", (artwork, uid))


@router.get("/workspace")
def workspace(request: Request, user=Depends(require_user)):
    uid = user["id"]
    index = s.refresh_knowledge(request.app)
    semantic = "available" if index.semantic else "stale" if request.app.state.research_semantic else "inactive"
    with request.app.state.db.connect() as db:
        person = s.row(db, "SELECT code FROM research_people WHERE user_id=?", (uid,))
        practitioner = s.row(db, "SELECT * FROM research_practitioners WHERE user_id=?", (uid,))
        current = s.pilot_status(db, uid)
        arts = db.execute("""SELECT id,art,lesson,objective,rights,domain,expires_at FROM research_art
                            WHERE learner=? AND expires_at>datetime('now') ORDER BY rowid DESC""", (uid,))
        consents = db.execute("""SELECT purpose,scope,version,policy,granted_at,withdrawn_at,expires_at FROM research_consent
                                WHERE learner=? ORDER BY id DESC LIMIT 200""", (uid,))
        return {
            "participant": person["code"] if person else None, "demo": s.demo_mode(request),
            "coordinator": s.is_staff(db, uid), "pilot": dict(current) if current else None, "semantic_index": semantic,
            "practitioner": {"status": practitioner["status"], "traditions": json.loads(practitioner["traditions"]),
                             "profile": json.loads(practitioner["profile"])} if practitioner else None,
            "artworks": [dict(art) for art in arts], "consents": [dict(consent) for consent in consents],
            "purposes": f.PURPOSES, "consent_version": f.VERSION, "policy": f.POLICY,
            "rubric_levels": f.SCALE_ANCHORS, "taxonomy_version": f.VERSION, "taxonomy": f.TAXONOMY,
            "coach_dimensions": f.COACH_DIMENSIONS, "coach_errors": list(f.ErrorTag.__args__),
        }


@router.get("/intervention")
def intervention(request: Request, user=Depends(require_user)):
    with request.app.state.db.connect() as db:
        return {"tutorial_only": s.tutorial_only(db, user["id"])}


@router.post("/consents")
def consent(body: f.Consent, request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        if body.purpose in {"pilot", "usability"}:
            enrollment = s.must(db, "SELECT stage FROM research_enrollment WHERE study=? AND learner=?", (body.scope, uid))
            if body.purpose == "pilot":
                if body.granted:
                    raise s.invalid("Grant pilot consent by enrolling in an open study.")
                s.withdraw_study(db, uid, body.scope)
                return {"granted": False}
            if body.granted and (enrollment["stage"] == "withdrawn" or not s.has_consent(db, uid, "pilot", body.scope)):
                raise s.conflict("Active pilot consent is required.")
        elif body.purpose == "coach_review":
            if body.granted:
                raise s.invalid("Share an individual saved reply to grant this permission.")
            s.must(db, "SELECT 1 FROM research_reviews WHERE learner=? AND target=? AND kind='coach'", (uid, body.scope))
        else:
            owned_art(db, uid, body.scope)
        if body.granted:
            s.grant(db, uid, body.purpose, body.scope)
        else:
            s.revoke(db, uid, body.purpose, body.scope)
    return {"granted": body.granted}


@router.post("/practitioners")
def apply(body: f.Practitioner, request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        existing = s.row(db, "SELECT status FROM research_practitioners WHERE user_id=?", (uid,))
        if existing and existing["status"] not in {"pending", "rejected", "withdrawn"}:
            raise s.conflict("Contact the coordinator to update an application under review or an approved profile.")
        code = s.register(db, uid)
        db.execute("""INSERT INTO research_practitioners(user_id,profile,status,synthetic) VALUES (?,?,'pending',?)
                      ON CONFLICT(user_id) DO UPDATE SET profile=excluded.profile,status='pending',traditions='[]',synthetic=excluded.synthetic""",
                   (uid, body.model_dump_json(), int(s.demo_mode(request))))
        s.audit(db, uid, "application_submitted", code)
    return {"status": "pending"}


@router.delete("/practitioners")
def withdraw_application(request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        person = s.must(db, "SELECT code FROM research_people WHERE user_id=?", (uid,))
        db.execute("UPDATE research_practitioners SET status='withdrawn',traditions='[]',profile='{}' WHERE user_id=?", (uid,))
        s.audit(db, uid, "practitioner_withdrawn", person["code"])
    return {"status": "withdrawn"}


@router.get("/staff/practitioners")
def practitioners(request: Request, page: int = Query(1, ge=1, le=10000), _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        items = db.execute("""SELECT r.profile,r.status,r.traditions,p.code FROM research_practitioners r
                             JOIN research_people p ON p.user_id=r.user_id WHERE r.synthetic=? ORDER BY r.user_id LIMIT 30 OFFSET ?""", (int(s.demo_mode(request)), (page - 1) * 30))
        return [{"code": p["code"], "status": p["status"], "profile": json.loads(p["profile"]),
                 "traditions": json.loads(p["traditions"])} for p in items]


@router.post("/staff/practitioners/{code}")
def verify(code: f.Key, body: f.Verification, request: Request, user=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        s.write(db)
        practitioner = s.must(db, """SELECT r.* FROM research_practitioners r JOIN research_people p
                                     ON p.user_id=r.user_id WHERE p.code=? AND r.synthetic=?""", (code, int(s.demo_mode(request))))
        if practitioner["user_id"] == user["id"]:
            raise s.denied("A coordinator cannot verify their own practitioner application.")
        transitions = {"pending": {"under_review", "approved", "rejected"}, "under_review": {"approved", "rejected"},
                       "approved": {"approved", "suspended"}, "suspended": {"approved", "rejected"}}
        if body.status not in transitions.get(practitioner["status"], set()):
            raise s.conflict("Choose a valid verification action for this application.")
        traditions = sorted(set(body.traditions))
        applied = json.loads(practitioner["profile"])["traditions"]
        if body.status == "approved" and (not traditions or not set(traditions).issubset(applied)):
            raise s.invalid("Approve at least one tradition from the application.")
        db.execute("UPDATE research_practitioners SET status=?,traditions=? WHERE user_id=?",
                   (body.status, s.encode(traditions if body.status == "approved" else []), practitioner["user_id"]))
        s.audit(db, user["id"], "practitioner_" + body.status, code, notes=body.notes, traditions=traditions)
    return {"status": body.status}


@router.post("/artworks", status_code=201)
def artwork(body: f.Artwork, request: Request, user=Depends(require_user)):
    s.require_ai_access(request)
    settings = request.app.state.settings
    uid = user["id"]
    synthetic = s.demo_mode(request)
    if user["is_demo"] and not synthetic:
        raise s.denied("Use a personal account for research participation.")
    s.lesson_for(body.lesson)
    with request.app.state.db.connect() as db:
        s.write(db)
        report = request.app.state.owned_analysis(body.analysis_id, request)
        path = settings.upload_dir / f"{body.analysis_id}.jpg"
        if not report or not path.is_file() or report["target_art_form"] != s.lesson_for(body.lesson)["art_form"]:
            raise s.missing("Choose your own available analysis for a lesson in the same art form.")
        if s.row(db, "SELECT id FROM research_art WHERE source=?", (body.analysis_id,)):
            raise s.conflict("This analysis is already in your research artwork.")
        try:
            image = s.image_bytes(path.read_bytes(), settings)
        except FileNotFoundError as exc:
            raise s.missing("This artwork was removed.") from exc
        evidence = {key: report[key] for key in ("overall_assessment", "feature_checks", "advanced_analysis",
                     "what_matches", "what_to_improve", "next_steps", "confidence_note") if key in report}
        art_id = s.add_art(db, uid, body.lesson, body.objective, image, synthetic=synthetic,
                           source=body.analysis_id, evidence=evidence, rights=body.rights,
                           domain=body.domain, original_group=body.original_group)
    return {"id": art_id}


@router.get("/artworks/{artwork}/image")
def own_image(artwork: f.Key, request: Request, user=Depends(require_user)):
    with request.app.state.db.connect() as db:
        art = owned_art(db, user["id"], artwork)
    return Response(art["image"], media_type="image/jpeg")


@router.delete("/artworks/{artwork}")
def delete_art(artwork: f.Key, request: Request, user=Depends(require_user)):
    with request.app.state.db.connect() as db:
        s.write(db)
        s.erase_art(db, owned_art(db, user["id"], artwork))
    return {"removed": True}


@router.get("/studies")
def studies(request: Request, page: int = Query(1, ge=1, le=10000), user=Depends(require_user)):
    with request.app.state.db.connect() as db:
        items = db.execute("""SELECT s.*,e.arm,e.stage,e.experience FROM research_studies s
                             LEFT JOIN research_enrollment e ON s.id=e.study AND e.learner=?
                             WHERE ((s.status='open' AND s.synthetic=?) OR e.learner IS NOT NULL)
                             ORDER BY s.created_at DESC,s.id LIMIT 30 OFFSET ?""",
                           (user["id"], int(s.demo_mode(request)), (page - 1) * 30))
        return [public_study(item) | {k: item[k] for k in ("arm", "stage", "experience")} for item in items]


@router.post("/staff/studies", status_code=201)
def create_study(body: f.Study, request: Request, user=Depends(s.staff)):
    if body.synthetic != s.demo_mode(request):
        raise s.invalid("Synthetic studies require the isolated demonstration server.")
    s.lesson_for(body.lesson)
    identifier = s.identifier("study")
    with request.app.state.db.connect() as db:
        db.execute("INSERT INTO research_studies(id,title,lesson,protocol,seed,synthetic) VALUES (?,?,?,?,?,?)",
                   (identifier, body.title, body.lesson, body.model_dump_json(), s.random_seed(), int(body.synthetic)))
        s.audit(db, user["id"], "study_created", identifier)
    return {"id": identifier}


@router.patch("/staff/studies/{study}/status")
def study_status(study: f.Key, status: Literal["open", "closed"], request: Request, user=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        s.write(db)
        item = s.must(db, "SELECT status FROM research_studies WHERE id=? AND synthetic=?", (study, int(s.demo_mode(request))))
        if (item["status"], status) not in {("draft", "open"), ("open", "closed")}:
            raise s.conflict("This study cannot enter that state.")
        if status == "closed" and s.row(db, """SELECT 1 FROM research_enrollment WHERE study=?
                                              AND stage NOT IN ('completed','withdrawn')""", (study,)):
            raise s.conflict("Resolve active enrollments before closing the study.")
        db.execute("UPDATE research_studies SET status=? WHERE id=?", (status, study))
        s.audit(db, user["id"], "study_" + status, study)
    return {"status": status}


@router.post("/studies/{study}/enroll", status_code=201)
def enroll(study: f.Key, body: f.Enrollment, request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        s.must(db, "SELECT id FROM research_studies WHERE id=? AND status='open' AND synthetic=?", (study, int(s.demo_mode(request))))
        if user["is_demo"] and not s.demo_mode(request):
            raise s.denied("Use a personal account to join this study.")
        if s.pilot_status(db, uid) or s.row(db, "SELECT 1 FROM research_enrollment WHERE study=? AND learner=?", (study, uid)):
            raise s.conflict("You are already enrolled, previously withdrew, or have another active pilot.")
        code = s.register(db, uid)
        s.grant(db, uid, "pilot", study)
        db.execute("INSERT INTO research_enrollment(study,learner,experience) VALUES (?,?,?)", (study, uid, body.experience))
    return {"participant": code, "stage": "consented"}


@router.post("/staff/studies/{study}/participants/{code}/assignment")
def allocate(study: f.Key, code: f.Key, body: f.Allocation, request: Request, user=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        s.write(db)
        item = s.must(db, """SELECT e.*,s.protocol,s.seed FROM research_enrollment e
                             JOIN research_studies s ON s.id=e.study JOIN research_people p ON p.user_id=e.learner
                             WHERE s.id=? AND p.code=? AND s.status='open' AND s.synthetic=?""",
                      (study, code, int(s.demo_mode(request))))
        if item["stage"] != "consented" or not s.has_consent(db, item["learner"], "pilot", study):
            raise s.conflict("This participant cannot be assigned.")
        protocol = json.loads(item["protocol"])
        if (protocol["assignment"] == "manual") != bool(body.arm):
            raise s.invalid("Use the assignment method frozen in the study protocol.")
        stratum = item["experience"] if protocol["stratify"] else "all"
        position = s.row(db, """SELECT count(*) n FROM research_enrollment WHERE study=? AND arm IS NOT NULL
                                AND (?='all' OR experience=?)""", (study, stratum, stratum))["n"]
        arm = body.arm or s.assignment(item["seed"], position, stratum)
        db.execute("""UPDATE research_enrollment SET arm=?,method=?,assigned_at=datetime('now'),stage='baseline_pending',
                      allocation_position=? WHERE study=? AND learner=?""",
                   (arm, protocol["assignment"], position, study, item["learner"]))
        s.audit(db, user["id"], "study_assignment", study, participant=code, method=protocol["assignment"],
                position=position, stratum=stratum)
    return {"arm": arm}


def active_enrollment(db, uid, study):
    item = s.must(db, """SELECT e.*,s.protocol,s.lesson,s.synthetic FROM research_enrollment e
                         JOIN research_studies s ON s.id=e.study WHERE e.study=? AND e.learner=? AND s.status='open'""", (study, uid))
    if not s.has_consent(db, uid, "pilot", study):
        raise s.denied("Active pilot consent is required.")
    return item


@router.post("/studies/{study}/artwork", status_code=201)
def study_artwork(study: f.Key, request: Request, image: Annotated[UploadFile, File()],
                  rights: Annotated[bool, Form()] = False, user=Depends(require_user)):
    settings = request.app.state.settings
    with request.app.state.db.connect() as db:
        active_enrollment(db, user["id"], study)
    try:
        data = s.image_bytes(image.file.read(settings.max_upload_bytes + 1), settings)
    finally:
        image.file.close()
    with request.app.state.db.connect() as db:
        s.write(db)
        item = active_enrollment(db, user["id"], study)
        if item["stage"] not in {"baseline_pending", "followup_pending"}:
            raise s.conflict("Artwork can be added during a baseline or follow-up assessment.")
        protocol = json.loads(item["protocol"])
        art = s.add_art(db, user["id"], item["lesson"], protocol["objective"], data, rights=rights,
                        synthetic=item["synthetic"], study=study, phase=item["stage"].removesuffix("_pending"))
    return {"id": art}


@router.get("/studies/{study}/assessments")
def assessments(study: f.Key, request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.must(db, "SELECT 1 FROM research_enrollment WHERE study=? AND learner=?", (study, uid))
        if not s.has_consent(db, uid, "pilot", study):
            return []
        items = db.execute("""SELECT a.*,r.image FROM research_assessments a LEFT JOIN research_art r
                              ON r.id=a.art_id AND r.expires_at>datetime('now') WHERE a.study=? AND a.learner=?""", (study, uid))
        result = []
        for item in items:
            dimensions = None
            if item["image"]:
                with Image.open(io.BytesIO(item["image"])) as photo:
                    dimensions = list(photo.size)
            result.append({"phase": item["phase"], "artwork": item["art_id"] if dimensions else None,
                           "dimensions": dimensions, **json.loads(item["response"])})
        return result


@router.post("/studies/{study}/assessments/{phase}")
def assess(study: f.Key, phase: Literal["baseline", "followup"], body: f.Assessment,
           request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        item = active_enrollment(db, uid, study)
        if item["stage"] != f"{phase}_pending":
            raise s.conflict("Complete the preceding pilot step before submitting this assessment.")
        art = owned_art(db, uid, body.artwork)
        if art["study"] != study or art["phase"] != phase or art["synthetic"] != item["synthetic"]:
            raise s.invalid("Choose artwork from the assigned lesson and research environment.")
        previous = s.row(db, "SELECT 1 FROM research_assessments WHERE art_id=?", (art["id"],))
        if previous:
            raise s.conflict("Use a distinct submission for each assessment.")
        protocol = json.loads(item["protocol"])
        if (body.survey or body.comments) and (phase != "followup" or not s.has_consent(db, uid, "usability", study)):
            raise s.denied("Questionnaire data requires follow-up and separate usability consent.")
        if not set(body.survey).issubset(protocol["survey"]):
            raise s.invalid("Choose questionnaire items from the frozen study protocol.")
        db.execute("INSERT INTO research_assessments VALUES (?,?,?,?,?)", (study, uid, phase, art["id"],
                   body.model_dump_json(exclude={"artwork"})))
        stage = "baseline_complete" if phase == "baseline" else "followup_complete"
        db.execute("UPDATE research_enrollment SET stage=? WHERE study=? AND learner=?", (stage, study, uid))
    return {"stage": stage}


@router.post("/studies/{study}/activity")
def activity(study: f.Key, request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        item = active_enrollment(db, uid, study)
        progress = s.row(db, "SELECT practised,completed,viewed_at FROM lesson_progress WHERE user_id=? AND lesson_id=?",
                         (uid, item["lesson"]))
        if item["stage"] != "baseline_complete" or not progress or not (item["practice_confirmed"] and progress["practised"] and progress["completed"]):
            raise s.conflict("After baseline, finish the lesson and mark the guided exercise practised.")
        db.execute("""UPDATE research_enrollment SET stage='followup_pending',activity_at=datetime('now')
                      WHERE study=? AND learner=?""", (study, uid))
    return {"stage": "followup_pending"}


@router.post("/studies/{study}/finish")
def finish(study: f.Key, request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        item = active_enrollment(db, uid, study)
        if item["stage"] not in {"followup_complete", "review_pending"}:
            raise s.conflict("Complete both assessments before finishing your participation.")
        stage = "completed"
        if item["stage"] == "review_pending":
            pending = s.row(db, """SELECT 1 FROM research_reviews r JOIN research_assessments a ON a.art_id=r.target
                                    WHERE a.study=? AND a.learner=? AND r.kind='artwork'
                                    AND r.status NOT IN ('completed','withdrawn','cancelled')""", (study, uid))
            if pending:
                raise AppError(409, "review_pending", "Your independent reviews are still pending.")
        db.execute("UPDATE research_enrollment SET stage=? WHERE study=? AND learner=?", (stage, study, uid))
    return {"stage": stage}
