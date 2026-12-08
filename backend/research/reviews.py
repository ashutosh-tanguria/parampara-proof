"""Specialization-gated reviews, blind artwork assessment and moderated corrections."""
import json

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response

from ..auth import require_user
from ..coach_knowledge import Document
from . import forms as f
from . import store as s
from .participation import active_enrollment, owned_art

router = APIRouter(prefix="/api/research", tags=["Research reviews"])


def eligible(db, uid, art):
    profile = s.row(db, "SELECT * FROM research_practitioners WHERE user_id=? AND status='approved'", (uid,))
    return profile if profile and art in json.loads(profile["traditions"]) else None


def insert_review(db, kind, target, art, learner=None, thread=None, context="", reviewer=None, synthetic=0):
    key = s.identifier("review")
    db.execute("""INSERT INTO research_reviews(id,kind,target,art,learner,thread,context,reviewer,status,cohort_key,synthetic)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
               (key, kind, target, art, learner, thread, context, reviewer,
                "assigned" if reviewer else "requested", s.identifier("sequence"), synthetic))
    return key


def latest(db, review, mode=None, submitted=None):
    return s.row(db, """SELECT * FROM research_revisions WHERE review=? AND (? IS NULL OR mode=?)
                        AND (? IS NULL OR submitted=?) ORDER BY version DESC LIMIT 1""",
                 (review, mode, mode, submitted, submitted))


def version_view(version):
    return {"version": version["version"], "mode": version["mode"], "submitted": bool(version["submitted"]),
            "response": json.loads(version["response"])}


def coach_turn(db, uid, target, thread):
    return s.row(db, """SELECT reply FROM coach_turns WHERE owner=? AND id=? AND thread_id=?
                        AND (review_expires IS NULL OR review_expires > unixepoch())""",
                 (f"user:{uid}", target, thread))


def live_art(db, item):
    return s.row(db, "SELECT * FROM research_art WHERE id=? AND expires_at > datetime('now')", (item["target"],))


def consented(db, item):
    kind, uid, target = item["kind"], item["learner"], item["target"]
    if item["status"] in {"withdrawn", "cancelled"}:
        return False
    if kind == "knowledge":
        return True
    if kind == "coach":
        return s.has_consent(db, uid, "coach_review", target) and bool(coach_turn(db, uid, target, item["thread"]))
    return s.has_consent(db, uid, "artwork_review", target) and bool(live_art(db, item))


def reviewer_item(db, uid, review):
    item = s.must(db, "SELECT * FROM research_reviews WHERE id=? AND reviewer=?", (review, uid))
    if not eligible(db, uid, item["art"]) or not consented(db, item):
        raise s.missing()
    return item


def request_artwork(db, uid, art):
    if not s.has_consent(db, uid, "artwork_review", art["id"]):
        raise s.denied("Grant practitioner review consent for this artwork first.")
    existing = s.row(db, """SELECT id FROM research_reviews WHERE kind='artwork' AND target=?
                            AND status NOT IN ('withdrawn','cancelled')""", (art["id"],))
    return existing["id"] if existing else insert_review(db, "artwork", art["id"], art["art"], uid, synthetic=art["synthetic"])


@router.post("/reviews/artwork", status_code=201)
def request_art(body: f.ReviewRequest, request: Request, user=Depends(require_user)):
    with request.app.state.db.connect() as db:
        s.write(db)
        art = owned_art(db, user["id"], body.artwork)
        if s.row(db, """SELECT 1 FROM research_assessments WHERE art_id=?""", (art["id"],)):
            raise s.conflict("Request both independent assessments together from your pilot workspace.")
        review = request_artwork(db, user["id"], art)
    return {"id": review}


@router.post("/studies/{study}/reviews")
def pair_reviews(study: f.Key, request: Request, user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        enrollment = active_enrollment(db, uid, study)
        if enrollment["stage"] not in {"followup_complete", "review_pending"}:
            raise s.conflict("Complete baseline and follow-up before requesting independent reviews.")
        items = db.execute("SELECT art_id FROM research_assessments WHERE study=? AND learner=? ORDER BY phase DESC",
                           (study, uid)).fetchall()
        if len(items) != 2 or any(not item["art_id"] for item in items):
            raise s.conflict("Both assessment artworks must be available.")
        result = [request_artwork(db, uid, owned_art(db, uid, item["art_id"])) for item in items]
        db.execute("UPDATE research_enrollment SET stage='review_pending' WHERE study=? AND learner=?", (study, uid))
    return {"reviews": result}


@router.post("/reviews/coach", status_code=201)
def share_coach(body: f.CoachShare, request: Request, user=Depends(require_user)):
    s.require_ai_access(request)
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        turn = coach_turn(db, uid, body.turn, body.thread)
        if not turn:
            raise s.missing("Choose a response from your saved conversation.")
        reply = json.loads(turn["reply"])
        if reply.get("art_form") and reply["art_form"] != body.art:
            raise s.invalid("Choose the art tradition identified in the reply.")
        active = s.row(db, """SELECT id,thread FROM research_reviews WHERE kind='coach' AND learner=? AND target=?
                              AND status NOT IN ('withdrawn','cancelled')""", (uid, body.turn))
        if active:
            if active["thread"] != body.thread:
                raise s.conflict("This response identifier is already shared.")
            return {"id": active["id"]}
        if s.row(db, """SELECT count(*) n FROM research_reviews WHERE kind='coach' AND learner=?
                        AND status NOT IN ('withdrawn','cancelled')""", (uid,))["n"] >= 30:
            raise s.conflict("Withdraw an older Coach review before sharing another.")
        s.register(db, uid)
        s.grant(db, uid, "coach_review", body.turn)
        key = insert_review(db, "coach", body.turn, body.art, uid, body.thread, synthetic=int(s.demo_mode(request)))
    return {"id": key}


@router.get("/queue")
def queue(request: Request, view: str = Query("learner", pattern=r"^(learner|practitioner|coordinator)$"),
          art: f.Art | None = None, kind: str | None = Query(None, pattern=r"^(artwork|coach|knowledge)$"),
          status: str | None = Query(None, max_length=24), priority: int | None = Query(None, ge=0, le=2),
          since: str | None = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
          page: int = Query(1, ge=1, le=10000), user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        clauses, args = ["r.synthetic=?"], [int(s.demo_mode(request))]
        if view == "coordinator":
            if not s.is_staff(db, uid):
                raise s.denied()
        elif view == "practitioner":
            profile = s.must(db, "SELECT traditions FROM research_practitioners WHERE user_id=? AND status='approved'", (uid,))
            clauses.extend(("r.reviewer=?", "r.art IN (SELECT value FROM json_each(?))",
                            "r.status NOT IN ('withdrawn','cancelled')"))
            args.extend((uid, profile["traditions"]))
        else:
            clauses.append("r.learner=?")
            args.append(uid)
        for column, value in (("art", art), ("kind", kind), ("status", status), ("priority", priority)):
            if value is not None:
                clauses.append(f"r.{column}=?")
                args.append(value)
        if since is not None:
            clauses.append("r.created_at>=?")
            args.append(since)
        where = "WHERE " + " AND ".join(clauses) if clauses else ""
        order = "r.cohort_key" if view == "practitioner" else "r.created_at DESC,r.id"
        items = db.execute(f"""SELECT r.*,p.code AS reviewer_code FROM research_reviews r LEFT JOIN research_people p ON p.user_id=r.reviewer
                               {where} ORDER BY r.priority DESC,{order} LIMIT 30 OFFSET ?""", (*args, (page - 1) * 30))
        output = []
        for item in items:
            if view == "practitioner" and not consented(db, item):
                continue
            data = {key: item[key] for key in ("id", "kind", "art", "status", "priority")}
            if view != "practitioner":
                data.update(target=item["target"], reviewer=item["reviewer_code"], created_at=item["created_at"])
            output.append(data)
        return output


@router.post("/staff/reviews/{review}/assign")
def assign(review: f.Key, body: f.Assign, request: Request, user=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        s.write(db)
        item = s.must(db, "SELECT * FROM research_reviews WHERE id=?", (review,))
        practitioner = s.must(db, "SELECT user_id FROM research_people WHERE code=?", (body.practitioner,))["user_id"]
        profile = eligible(db, practitioner, item["art"])
        if (not profile or profile["synthetic"] != item["synthetic"] or item["synthetic"] != int(s.demo_mode(request))
                or practitioner == item["learner"] or not consented(db, item)):
            raise s.denied("Choose an approved specialist with a consented item and no ownership conflict.")
        others = s.row(db, """SELECT 1 FROM research_reviews WHERE id<>? AND kind=? AND target=? AND reviewer=?
                              AND status NOT IN ('cancelled','withdrawn')""", (review, item["kind"], item["target"], practitioner))
        if others:
            raise s.conflict("This practitioner already has a review of this item.")
        unavailable = item["reviewer"] and not eligible(db, item["reviewer"], item["art"])
        if item["status"] == "requested" or (unavailable and item["status"] in {"assigned", "in_progress", "revision_requested"}
                                             and not latest(db, review, submitted=1)):
            if unavailable:
                db.execute("DELETE FROM research_revisions WHERE review=?", (review,))
                db.execute("UPDATE research_reviews SET context='',audit_opened=0 WHERE id=?", (review,))
                s.audit(db, user["id"], "review_reassigned", review)
            db.execute("UPDATE research_reviews SET reviewer=?,status='assigned',priority=? WHERE id=?",
                       (practitioner, body.priority, review))
        elif item["kind"] == "artwork" and item["status"] in {"assigned", "in_progress", "completed", "revision_requested"}:
            count = s.row(db, """SELECT count(*) n FROM research_reviews WHERE kind='artwork' AND target=?
                                  AND status NOT IN ('cancelled','withdrawn')""", (item["target"],))["n"]
            if count >= 5:
                raise s.conflict("This artwork has reached the five-review limit.")
            review = insert_review(db, item["kind"], item["target"], item["art"], item["learner"], reviewer=practitioner, synthetic=item["synthetic"])
            db.execute("UPDATE research_reviews SET priority=? WHERE id=?", (body.priority, review))
        else:
            raise s.conflict("This review has already been assigned.")
        s.audit(db, user["id"], "review_assigned", review, practitioner=body.practitioner)
    return {"id": review}


@router.get("/reviews/{review}")
def detail(review: f.Key, request: Request, mode: f.Mode = "independent", user=Depends(require_user)):
    uid = user["id"]
    with request.app.state.db.connect() as db:
        db.execute("BEGIN")
        item = s.must(db, "SELECT * FROM research_reviews WHERE id=?", (review,))
        own = item["learner"] == uid
        if own:
            if not consented(db, item):
                raise s.missing()
        else:
            reviewer_item(db, uid, review)
        data = {key: item[key] for key in ("id", "kind", "art", "status", "priority", "context")}
        independent = latest(db, review, "independent", 1)
        audited = latest(db, review, "audit", 1)
        last = latest(db, review)
        data["version"] = last["version"] if last else 0
        data["is_learner"] = own
        limited = s.tutorial_only(db, uid)
        if item["kind"] == "artwork":
            art = live_art(db, item)
            data.update(image=f"/api/research/reviews/{review}/image", objective=art["objective"],
                        lesson=art["lesson"], rubric=s.rubric_for(db, item["art"], art["lesson"], item["target"]),
                        can_audit=bool(independent and art["evidence"] and not limited), audit_opened=bool(item["audit_opened"]))
            if (own or mode == "audit" and item["audit_opened"]) and data["can_audit"]:
                data["ai_evidence"] = json.loads(art["evidence"])
            if mode == "audit" and (not data["can_audit"] or not (own or item["audit_opened"])):
                raise s.denied("Submit an independent review before opening the AI audit.")
        elif item["kind"] == "coach":
            if limited:
                raise s.denied("Coach review is available after your tutorial-only activity.")
            reply = json.loads(coach_turn(db, item["learner"], item["target"], item["thread"])["reply"])
            data["coach_reply"] = {k: reply.get(k) for k in ("response", "evidence", "language")}
        else:
            doc = current_document(request, item["target"])
            data["document"] = doc.model_dump(mode="json")
        data["independent"] = version_view(independent) if independent else None
        data["audit"] = version_view(audited) if audited and not limited and (mode == "audit" or own) else None
        if not own:
            draft = latest(db, review, mode)
            data["draft"] = version_view(draft) if draft and not draft["submitted"] and item["status"] != "revision_requested" else None
            data["history"] = [version_view(v) for v in db.execute(
                "SELECT * FROM research_revisions WHERE review=? AND (mode=? OR ?='audit') ORDER BY version DESC LIMIT 30",
                (review, mode, mode))]
        return data


@router.get("/reviews/{review}/image")
def review_image(review: f.Key, request: Request, user=Depends(require_user)):
    with request.app.state.db.connect() as db:
        db.execute("BEGIN")
        item = s.must(db, "SELECT * FROM research_reviews WHERE id=? AND kind='artwork'", (review,))
        if item["learner"] != user["id"]:
            reviewer_item(db, user["id"], review)
        if not consented(db, item):
            raise s.missing()
        image = live_art(db, item)["image"]
    return Response(image, media_type="image/jpeg")


@router.post("/reviews/{review}/audit")
def open_audit(review: f.Key, request: Request, user=Depends(require_user)):
    s.require_ai_access(request)
    with request.app.state.db.connect() as db:
        s.write(db)
        item = reviewer_item(db, user["id"], review)
        if item["kind"] != "artwork" or not latest(db, review, "independent", 1) or not live_art(db, item)["evidence"]:
            raise s.denied("Submit an independent assessment with AI evidence available before opening the audit.")
        db.execute("UPDATE research_reviews SET audit_opened=1 WHERE id=?", (review,))
    return {"opened": True}


def validate_review(db, item, body):
    kind = item["kind"]
    submitted = body.action == "submit"
    if kind == "artwork":
        art = live_art(db, item)
        if body.mode == "audit":
            if not item["audit_opened"] or not latest(db, item["id"], "independent", 1) or not art["evidence"]:
                raise s.denied("Submit the independent assessment before seeing the AI report.")
            if body.rubric or body.annotations:
                raise s.invalid("Rubric results and annotations belong to the independent assessment.")
        else:
            if body.agreement or body.disagreement or body.ai_unassessable:
                raise s.invalid("AI comparison belongs to the AI audit.")
            keys = set(s.rubric_for(db, item["art"], art["lesson"], item["target"]))
            if not set(body.rubric).issubset(keys):
                raise s.invalid("Choose criteria from the assigned exercise.")
            if submitted and body.assessability == "assessable" and set(body.rubric) != keys:
                raise s.invalid("Score each criterion or choose an unassessable result.")
            observed = {annotation.feature for annotation in body.annotations}
            if len(observed) != len(body.annotations) or not observed.issubset(f.TAXONOMY.get(item["art"], {})):
                raise s.invalid("Use each feature at most once and choose from the tradition's taxonomy.")
        if body.assessability != "assessable" and (body.rubric or body.annotations):
            raise s.invalid("An unassessable submission cannot include rubric ratings or annotations.")
    elif body.mode != "independent" or body.rubric or body.annotations:
        raise s.invalid("Artwork assessment fields do not apply to this review.")
    elif kind == "coach":
        if not set(body.coach).issubset(f.COACH_DIMENSIONS):
            raise s.invalid("Choose available Coach rating dimensions.")
        if submitted and set(body.coach) != set(f.COACH_DIMENSIONS):
            raise s.invalid("Rate each Coach dimension or choose not assessable.")
    elif submitted:
        if not body.knowledge_status or (body.knowledge_status == "reviewed_with_corrections" and not body.correction):
            raise s.invalid("Choose a finding and include replacement wording when proposing a correction.")


@router.post("/reviews/{review}/revisions")
def revise(review: f.Key, body: f.Review, request: Request, user=Depends(require_user)):
    if body.mode == "audit":
        s.require_ai_access(request)
    with request.app.state.db.connect() as db:
        s.write(db)
        item = reviewer_item(db, user["id"], review)
        prior = latest(db, review)
        version = prior["version"] if prior else 0
        if version != body.expected_version:
            raise s.conflict("This review changed. Reload it before saving.")
        if version >= 60:
            raise s.conflict("The revision limit for this review was reached.")
        if item["kind"] == "knowledge" and s.row(db, "SELECT 1 FROM research_publications WHERE review=?", (review,)):
            raise s.conflict("Start a new review to amend a published correction.")
        transitions = {"decline": {"assigned", "in_progress"}, "request_context": {"assigned", "in_progress"}}
        if body.action in transitions and item["status"] not in transitions[body.action]:
            raise s.conflict("This review cannot enter that state.")
        if body.action == "decline":
            status = "requested" if item["learner"] is not None else "cancelled"
            db.execute("DELETE FROM research_revisions WHERE review=?", (review,))
            db.execute("UPDATE research_reviews SET status=?,reviewer=NULL,context='' WHERE id=?", (status, review))
            s.audit(db, user["id"], "review_declined", review)
            return {"status": status, "version": 0}
        if body.action == "request_context":
            if not body.notes:
                raise s.invalid("Explain what additional context is needed.")
            db.execute("UPDATE research_reviews SET context=?,status='revision_requested' WHERE id=?", (body.notes, review))
            return {"status": "revision_requested", "version": version}
        if item["status"] == "revision_requested":
            raise s.conflict("Wait for the learner’s clarification before continuing.")
        validate_review(db, item, body)
        if body.mode == "independent" and item["audit_opened"]:
            raise s.conflict("Independent revisions are locked once an AI audit has been saved.")
        submitted = body.action == "submit"
        db.execute("INSERT INTO research_revisions(review,version,mode,response,submitted) VALUES (?,?,?,?,?)",
                   (review, version + 1, body.mode, body.model_dump_json(exclude={"action", "expected_version"}), int(submitted)))
        status = ("submitted" if item["kind"] == "knowledge" else "completed") if submitted else (
            item["status"] if latest(db, review, submitted=1) else "in_progress")
        db.execute("UPDATE research_reviews SET status=? WHERE id=?", (status, review))
    return {"status": status, "version": version + 1}


class Clarification(f.Input):
    text: f.Short


@router.post("/reviews/{review}/context")
def clarify(review: f.Key, body: Clarification, request: Request, user=Depends(require_user)):
    with request.app.state.db.connect() as db:
        s.write(db)
        item = s.must(db, "SELECT * FROM research_reviews WHERE id=? AND learner=?", (review, user["id"]))
        if item["status"] != "revision_requested" or not consented(db, item):
            raise s.conflict("There is no open request for clarification.")
        db.execute("UPDATE research_reviews SET context=?,status='in_progress' WHERE id=?",
                   ((item["context"] + "\nLearner clarification: " + body.text)[:2000], review))
    return {"status": "in_progress"}


def current_document(request, key):
    index = s.refresh_knowledge(request.app)
    doc = index.docs.get(key)
    if not doc:
        doc = next((doc for doc in request.app.state.research_base_documents if doc.document_id == key), None)
    if not doc:
        raise s.missing("Choose an existing knowledge item.")
    return doc


@router.get("/knowledge")
def knowledge(request: Request, user=Depends(require_user)):
    uid = user["id"]
    index = s.refresh_knowledge(request.app)
    with request.app.state.db.connect() as db:
        profile = s.row(db, "SELECT traditions FROM research_practitioners WHERE user_id=? AND status='approved'", (uid,))
        staff = s.is_staff(db, uid)
        if not profile and not staff:
            raise s.denied("Approved practitioners and coordinators can view the knowledge review catalogue.")
        traditions = json.loads(profile["traditions"]) if profile else []
        states = {v["document"]: json.loads(v["response"])["status"]
                  for v in db.execute("SELECT document,response FROM research_publications WHERE synthetic=? ORDER BY version", (int(s.demo_mode(request)),))}
        pending = {r["target"] for r in db.execute("""SELECT DISTINCT target FROM research_reviews WHERE kind='knowledge'
                                                     AND synthetic=? AND status IN ('assigned','in_progress','submitted')""", (int(s.demo_mode(request)),))}
        return [doc.model_dump(mode="json") | {"review_status": "practitioner_review_pending" if entry.document_id in pending
                else states.get(entry.document_id, doc.review_status)} for entry in request.app.state.research_base_documents
                if staff or entry.art_form in traditions for doc in [index.docs.get(entry.document_id, entry)]]


@router.post("/knowledge/{document}/review", status_code=201)
def start_knowledge(document: f.Key, request: Request, user=Depends(require_user)):
    doc = current_document(request, document)
    uid = user["id"]
    with request.app.state.db.connect() as db:
        s.write(db)
        profile = eligible(db, uid, doc.art_form)
        if not profile or profile["synthetic"] != int(s.demo_mode(request)):
            raise s.denied("An approved specialization is required to assess this knowledge item.")
        existing = s.row(db, """SELECT id FROM research_reviews WHERE kind='knowledge' AND target=? AND reviewer=?
                                AND synthetic=? AND status IN ('assigned','in_progress','submitted')""", (document, uid, int(s.demo_mode(request))))
        key = existing["id"] if existing else insert_review(db, "knowledge", document, doc.art_form, reviewer=uid, synthetic=int(s.demo_mode(request)))
        if not existing:
            revision = s.row(db, "SELECT coalesce(max(version),0) n FROM research_publications WHERE document=? AND synthetic=?", (document, int(s.demo_mode(request))))["n"]
            db.execute("UPDATE research_reviews SET context=? WHERE id=?", (str(revision), key))
    return {"id": key}


class Moderation(f.Input):
    approve: bool
    notes: f.Notes


@router.post("/staff/knowledge/{review}/moderate")
def moderate(review: f.Key, body: Moderation, request: Request, user=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        s.write(db)
        item = s.must(db, "SELECT * FROM research_reviews WHERE id=? AND kind='knowledge'", (review,))
        revision = latest(db, review, "independent", 1)
        if item["status"] != "submitted" or not revision or item["synthetic"] != int(s.demo_mode(request)):
            raise s.conflict("Choose a submitted correction.")
        if item["reviewer"] == user["id"] or not eligible(db, item["reviewer"], item["art"]):
            raise s.denied("An independent coordinator and an approved originating specialist are required.")
        found = json.loads(revision["response"])
        version = s.row(db, "SELECT coalesce(max(version),0) n FROM research_publications WHERE document=? AND synthetic=?", (item["target"], item["synthetic"]))["n"]
        if body.approve:
            if str(version) != item["context"]:
                raise s.conflict("A newer knowledge version was published. Ask for a fresh review of that version.")
            prior = s.row(db, "SELECT response FROM research_publications WHERE document=? AND version=?", (item["target"], version))
            doc = next(d for d in request.app.state.research_base_documents if d.document_id == item["target"])
            change = {"status": found["knowledge_status"], "content": found["correction"]
                      if found["knowledge_status"] == "reviewed_with_corrections"
                      else json.loads(prior["response"])["content"] if prior else doc.content}
            Document.model_validate(doc.model_dump() | {"content": change["content"], "review_status": change["status"]})
            version = s.row(db, "SELECT coalesce(max(version),0)+1 n FROM research_publications WHERE document=?", (item["target"],))["n"]
            db.execute("INSERT INTO research_publications(document,version,response,review,actor,synthetic) VALUES (?,?,?,?,?,?)",
                       (item["target"], version, s.encode(change), review, user["id"], item["synthetic"]))
        db.execute("UPDATE research_reviews SET status=? WHERE id=?", ("completed" if body.approve else "cancelled", review))
        s.audit(db, user["id"], "knowledge_published" if body.approve else "knowledge_returned", review, notes=body.notes)
    s.refresh_knowledge(request.app)
    return {"published": body.approve, "version": version}


@router.get("/staff/knowledge/{review}")
def moderation_detail(review: f.Key, request: Request, _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        item = s.must(db, "SELECT * FROM research_reviews WHERE id=? AND kind='knowledge'", (review,))
        revision = latest(db, review, "independent", 1)
        if not revision:
            raise s.missing("There is no submitted proposal.")
    return {"document": current_document(request, item["target"]).model_dump(mode="json"), "proposal": version_view(revision)}
