"""Synthetic protocol journeys in isolated SQLite databases."""
import hashlib
import io
import json
import secrets
import time
from uuid import uuid4
from zipfile import ZipFile

import pytest
from fastapi.testclient import TestClient

from backend.auth import SESSION_COOKIE
from backend.main import create_app
from backend.research import reporting, store
from tests.conftest import image_bytes, post_image

BASE = "/api/research"
LESSON = "l-3"


def ok(response, code=200):
    assert response.status_code == code, response.text
    return response.json()


@pytest.fixture()
def actors(settings):
    with TestClient(create_app(settings, load_model=False)) as running:
        app = running.app
        clients = []
        # Fixture identities exist only in the test database.
        with app.state.db.connect() as db:
            for name in ("learner", "staff", "artist", "other", "second"):
                uid = db.execute("INSERT INTO users(username,display_name,role,password_hash) VALUES (?,?,?,?)",
                                 (name + "@example.invalid", "Test " + name, "learner", "unusable")).lastrowid
                client = TestClient(app)
                token = secrets.token_urlsafe(32)
                db.execute("INSERT INTO sessions VALUES (?,?,?)", (hashlib.sha256(token.encode()).hexdigest(), uid, int(time.time()) + 86400))
                client.cookies.set(SESSION_COOKIE, token)
                clients.append(client)
                if name == "staff":
                    store.register(db, uid)
                    db.execute("INSERT INTO research_staff VALUES (?)", (uid,))
        yield app, *clients
        for client in clients:
            client.close()


def apply(artist, staff, art="warli"):
    body = {"name": "Synthetic specialist", "traditions": [art], "experience": "Test teaching notes",
            "biography": "", "languages": ["English"], "availability": "Fixture", "agreed": True}
    assert artist.post(BASE + "/practitioners", json=body | {"status": "approved"}).status_code == 400
    assert ok(artist.post(BASE + "/practitioners", json=body))["status"] == "pending"
    code = ok(artist.get(BASE + "/workspace"))["participant"]
    decision = {"status": "approved", "traditions": [art], "notes": "Synthetic verification in a test"}
    assert artist.post(BASE + "/staff/practitioners/" + code, json=decision).status_code == 403
    assert ok(staff.post(BASE + "/staff/practitioners/" + code, json=decision))["status"] == "approved"
    return code


def grant(learner, purpose, scope, granted=True):
    return ok(learner.post(BASE + "/consents", json={"purpose": purpose, "scope": scope, "granted": granted}))


def seed_art(app, learner, *, synthetic=False, rights=True):
    from backend.research.store import image_bytes as normalize

    image = normalize(image_bytes(), app.state.settings)
    owner = ok(learner.get("/api/auth/me"))["user"]["id"]
    source = uuid4().hex
    (app.state.settings.upload_dir / f"{source}.jpg").write_bytes(image)
    app.state.analyses.put(source, {"owner": f"user:{owner}", "report": {
        "target_art_form": "warli", "id": source, "image_url": f"/uploads/{source}.jpg",
        "created_at_epoch": time.time(), "overall_assessment": "Fixture observation",
        "feature_checks": [{"id": "linework", "status": "present"}],
    }})
    if synthetic:
        with app.state.db.connect() as db:
            return store.add_art(db, owner, LESSON, "Connect a figure", image, synthetic=True, rights=rights), source
    art = ok(learner.post(BASE + "/artworks", json={"analysis_id": source, "lesson": LESSON, "objective": "Connect a figure",
                                                  "rights": rights, "agreed": True}), 201)["id"]
    return art, source


def assign(staff, review, code, expected=200):
    r = staff.post(f"{BASE}/staff/reviews/{review}/assign", json={"practitioner": code})
    return ok(r, expected) if expected == 200 else r.status_code


def revise(artist, review, version=0, **data):
    return artist.post(f"{BASE}/reviews/{review}/revisions", json={"mode": "independent", "action": "submit",
                       "expected_version": version, **data})


def annotation(status="present"):
    return {"feature": "geometric_figure_construction", "status": status, "applicability": "applicable", "regions": []}


def test_blind_review_withdrawal_and_export(actors):
    app, learner, staff, artist, other, second = actors
    reviewer = apply(artist, staff)
    wrong_specialty = apply(other, staff, "gond")
    second_reviewer = apply(second, staff)
    art, source = seed_art(app, learner)
    data = {"analysis_id": source, "lesson": LESSON, "objective": "Private", "agreed": True}
    assert other.post(BASE + "/artworks", json=data).status_code == 404
    assert other.get("/uploads/" + source + ".jpg").status_code == 404
    assert learner.post(BASE + "/reviews/artwork", json={"artwork": art}).status_code == 403
    grant(learner, "artwork_review", art)
    review = ok(learner.post(BASE + "/reviews/artwork", json={"artwork": art}), 201)["id"]
    assert assign(staff, review, wrong_specialty, 403) == 403
    assign(staff, review, reviewer)
    assert second.get(f"{BASE}/reviews/{review}/image").status_code == 404
    assert other.get(f"{BASE}/reviews/{review}").status_code == 404
    assert artist.get(f"{BASE}/reviews/{review}?mode=audit").status_code == 403
    item = ok(artist.get(f"{BASE}/reviews/{review}"))
    assert "ai_evidence" not in item and "target" not in item
    assert artist.get(item["image"]).headers["cache-control"] == "private, no-store"
    assert ok(revise(artist, review, action="request_context", notes="What was the exercise?"))["status"] == "revision_requested"
    assert second.post(f"{BASE}/reviews/{review}/context", json={"text": "Unknown"}).status_code == 404
    assert ok(learner.post(f"{BASE}/reviews/{review}/context", json={"text": "Figure practice"}))["status"] == "in_progress"
    rubric = dict.fromkeys(item["rubric"], "developing")
    assert revise(artist, review, annotations=[annotation(), annotation()], rubric=rubric).status_code == 400
    assert revise(artist, review, annotations=[annotation() | {"feature": "bogus"}], rubric=rubric).status_code == 400
    assert revise(artist, review, annotations=[annotation("bogus")], rubric=rubric).status_code == 400
    assert revise(artist, review, taxonomy_version="0.1", rubric=rubric).status_code == 400
    bad = annotation() | {"regions": [{"x_min": 0.7, "y_min": 0, "x_max": 0.5, "y_max": 1}]}
    assert revise(artist, review, annotations=[bad], rubric=rubric).status_code == 400
    good = annotation() | {"regions": [{"x_min": 0.1, "y_min": 0.1, "x_max": 0.5, "y_max": 0.8}], "notes": "personal free-text"}
    assert ok(revise(artist, review, action="draft", annotations=[good]))["status"] == "in_progress"
    assert ok(artist.get(f"{BASE}/reviews/{review}"))["draft"]["response"]["annotations"][0] == good | {"confidence": None}
    assert ok(revise(artist, review, 1, annotations=[good], rubric=rubric, strengths="Connected forms",
                     next_practice="Vary pose"))["version"] == 2
    assert revise(artist, review, 1, rubric=rubric).status_code == 409
    assert ok(artist.post(f"{BASE}/reviews/{review}/audit", json={}))["opened"]
    assert ok(artist.get(f"{BASE}/reviews/{review}?mode=audit"))["ai_evidence"]["overall_assessment"] == "Fixture observation"
    assert revise(artist, review, 2, rubric=rubric).status_code == 409
    assert ok(revise(artist, review, 2, mode="audit", disagreement="Overstated result"))["status"] == "completed"
    owner = ok(learner.get(f"{BASE}/reviews/{review}"))
    assert owner["independent"]["response"]["strengths"] == "Connected forms"
    assert owner["audit"]["response"]["disagreement"] == "Overstated result"
    second_item = assign(staff, review, second_reviewer)["id"]
    assert "ai_evidence" not in ok(second.get(BASE + "/reviews/" + second_item))
    assert ok(revise(second, second_item, rubric=rubric, annotations=[annotation("absent")]))["status"] == "completed"
    analytics = ok(staff.get(BASE + "/staff/analytics"))
    key = "warli/geometric_figure_construction"
    assert analytics["features"][key]["disagreements"] == 1
    assert analytics["features"][key]["n"] == 1
    agreement_url = f"{BASE}/staff/reviews/{review}/agreement"
    assert ok(staff.get(agreement_url))["ratings"]["geometric_figure_construction"] == {"present": 1, "absent": 1}
    ok(staff.post(agreement_url, json={"feature": "geometric_figure_construction", "disposition": "variation_retained", "notes": "Fixture variation"}))
    assert ok(staff.get(agreement_url))["history"][0]["disposition"] == "variation_retained"
    payload = {"purpose": "model_development", "artworks": [art], "privacy_checked": True}
    assert artist.post(BASE + "/staff/exports", json=payload).status_code == 403
    assert staff.post(BASE + "/staff/exports", json=payload).status_code == 403
    grant(learner, "dataset", art)
    assert staff.post(BASE + "/staff/exports", json=payload).status_code == 403
    grant(learner, "model_development", art)
    archived = staff.post(BASE + "/staff/exports", json=payload)
    assert archived.status_code == 200
    zipped = ZipFile(io.BytesIO(archived.content))
    assert zipped.testzip() is None
    for line in zipped.read("SHA256SUMS").decode().splitlines():
        digest, path = line.split("  ")
        assert hashlib.sha256(zipped.read(path)).hexdigest() == digest
    provenance = zipped.read("manifests/provenance.csv").decode()
    assert "participant_group" in provenance and "@example.invalid" not in provenance
    assert b"personal free-text" not in zipped.read("annotations/artwork_features.jsonl")
    assert len(zipped.read("annotations/artwork_features.jsonl").splitlines()) == 2
    grant(learner, "model_development", art, False)
    assert staff.post(BASE + "/staff/exports", json=payload).status_code == 403
    entries = ok(staff.get(BASE + "/staff/exports"))
    assert entries[0]["revoked_at"] is not None
    assert ok(staff.get(f'{BASE}/staff/exports/{entries[0]["id"]}/withdrawals')) == {"affected_artworks": [art]}
    grant(learner, "artwork_review", art, False)
    assert artist.get(f"{BASE}/reviews/{review}/image").status_code == 404
    assert learner.get(f"{BASE}/reviews/{review}").status_code == 404
    grant(learner, "artwork_review", art)
    history = ok(learner.get(BASE + "/workspace"))["consents"]
    versions = [c for c in history if c["purpose"] == "artwork_review"]
    assert len(versions) == 2 and versions[0]["withdrawn_at"] is None and versions[1]["withdrawn_at"]
    assert learner.delete("/api/analysis/" + source).status_code == 204
    assert learner.get(f"{BASE}/artworks/{art}/image").status_code == 404


def study_setup(staff, *, synthetic=False, method="manual"):
    data = {"title": "Fixture pilot", "lesson": LESSON, "protocol_version": "1.0", "objective": "Connect a figure",
            "primary": "technique", "rubric": {"technique": "Connect the relevant shapes"}, "assignment": method,
            "synthetic": synthetic}
    study = ok(staff.post(BASE + "/staff/studies", json=data), 201)["id"]
    path = f"{BASE}/staff/studies/{study}"
    assert ok(staff.patch(path + "/status?status=open"))["status"] == "open"
    return study


def test_pilot_assessments_and_group_enforcement(actors):
    _, learner, staff, artist, other, _ = actors
    reviewer = apply(artist, staff)
    study = study_setup(staff)
    path, staff_path = f"{BASE}/studies/{study}", f"{BASE}/staff/studies/{study}"
    empty = ok(staff.get(staff_path + "/analytics"))
    assert empty["progress"]["enrolled"] == 0
    assert ok(learner.post("/api/chat", json={"message": "How do I practise Warli?"}))["response"]
    assert learner.post(path + "/enroll", json={"adult": False, "experience": "none", "consent": True}).status_code == 400
    code = ok(learner.post(path + "/enroll", json={"adult": True, "experience": "none", "consent": True}), 201)["participant"]
    alloc = staff_path + f"/participants/{code}/assignment"
    assert learner.post(alloc, json={"arm": "ai_assisted"}).status_code == 403
    assert ok(staff.post(alloc, json={"arm": "tutorial_only"}))["arm"] == "tutorial_only"
    assert staff.post(alloc, json={"arm": "ai_assisted"}).status_code == 409
    assert learner.post("/api/chat", json={"message": "How do I practise Warli?"}).status_code == 403
    assert learner.get("/api/coach/threads").status_code == 403
    assert post_image(learner, image_bytes()).status_code == 403
    assert ok(other.post("/api/chat", json={"message": "How do I practise Warli?"}))["response"]
    assert learner.post(path + "/activity", json={}).status_code == 409
    baseline = ok(learner.post(path + "/artwork", files={"image": ("fixture.jpg", image_bytes())}), 201)["id"]
    assert learner.post(path + "/assessments/followup", json={"artwork": baseline, "self_assessment": "test"}).status_code == 409
    assert ok(learner.post(path + "/assessments/baseline", json={"artwork": baseline, "self_assessment": "Test baseline"}))["stage"] == "baseline_complete"
    assert learner.post(path + "/activity", json={}).status_code == 409
    ok(learner.post("/api/learning-progress/" + LESSON, json={"completed": True, "practised": True}))
    assert ok(learner.post(path + "/activity", json={}))["stage"] == "followup_pending"
    follow = ok(learner.post(path + "/artwork", files={"image": ("fixture.jpg", image_bytes(color=(50, 90, 80)))}), 201)["id"]
    body = {"artwork": follow, "self_assessment": "Test follow-up", "survey": {"understanding": "agree"}}
    assert learner.post(path + "/assessments/followup", json=body).status_code == 403
    grant(learner, "usability", study)
    assert ok(learner.post(path + "/assessments/followup", json=body))["stage"] == "followup_complete"
    assert learner.post(path + "/reviews", json={}).status_code == 403
    grant(learner, "artwork_review", baseline)
    grant(learner, "artwork_review", follow)
    reviews = ok(learner.post(path + "/reviews", json={}))["reviews"]
    assert learner.post(path + "/finish", json={}).status_code == 409
    for review, rating in zip(reviews, ("demonstrated", "developing")):
        assign(staff, review, reviewer)
        response = ok(artist.get(f"{BASE}/reviews/{review}"))
        assert "stage" not in response and "arm" not in response and "phase" not in response
        assert ok(revise(artist, review, rubric={"technique": rating}))["status"] == "completed"
    assert ok(learner.post(path + "/finish", json={}))["stage"] == "completed"
    metrics = ok(staff.get(staff_path + "/analytics"))
    assert metrics["progress"]["completed"] == 1
    assert metrics["groups"]["tutorial_only"]["criteria"]["technique"]["change"]["median"] == 1
    assert metrics["groups"]["ai_assisted"]["criteria"]["technique"]["change"]["n"] == 0
    assert metrics["questionnaire"]["understanding"] == {"agree": 1}
    grant(learner, "pilot", study, False)
    assert ok(learner.get(path + "/assessments")) == []
    assert learner.get(f"{BASE}/artworks/{baseline}/image").status_code == 404
    assert ok(learner.post("/api/chat", json={"message": "How do I practise Warli?"}))["response"]
    assert ok(staff.get(staff_path + "/analytics"))["progress"]["withdrawn"] == 1
    assert store.assignment("reproducible", 0, "none") == store.assignment("reproducible", 0, "none")
    assert store.assignment("reproducible", 0, "none") != store.assignment("reproducible", 1, "none")


def test_coach_response_privacy_and_moderated_retrieval(actors):
    app, learner, staff, reviewer, other, _ = actors
    code = apply(reviewer, staff)
    thread = ok(learner.post("/api/coach/threads", json={"art_form": "warli", "id": uuid4().hex}), 201)["id"]
    turn = uuid4().hex
    ok(learner.post("/api/chat", json={"thread_id": thread, "request_id": turn, "message": "How do I draw Warli figures?"}))
    data = {"thread": thread, "turn": turn, "art": "warli", "agreed": True}
    assert other.post(BASE + "/reviews/coach", json=data).status_code == 404
    review = ok(learner.post(BASE + "/reviews/coach", json=data), 201)["id"]
    assign(staff, review, code)
    item = ok(reviewer.get(BASE + "/reviews/" + review))
    assert item["coach_reply"]["response"] and "question" not in item["coach_reply"]
    from backend.research.forms import COACH_DIMENSIONS

    assert ok(revise(reviewer, review, coach=dict.fromkeys(COACH_DIMENSIONS, "sound"),
                     errors=["unsupported_visual_claim"]))["status"] == "completed"
    assert ok(staff.get(BASE + "/staff/analytics"))["coach"]["reviewed"] == 1
    assert learner.delete("/api/coach/threads/" + thread).status_code == 204
    assert reviewer.get(BASE + "/reviews/" + review).status_code == 404
    doc = next(d for d in ok(reviewer.get(BASE + "/knowledge")) if d["art_form"] == "warli")
    key = doc["document_id"]
    review = ok(reviewer.post(BASE + "/knowledge/" + key + "/review", json={}), 201)["id"]
    phrase = "Synthetic cultural review vocabulary test zircon geometries"
    assert ok(revise(reviewer, review, knowledge_status="reviewed_with_corrections", correction=phrase))["status"] == "submitted"
    assert app.state.coach_index.docs[key].content != phrase
    assert reviewer.post(f"{BASE}/staff/knowledge/{review}/moderate", json={"approve": True, "notes": "Test"}).status_code == 403
    assert ok(staff.post(f"{BASE}/staff/knowledge/{review}/moderate", json={"approve": True, "notes": "Synthetic review"}))["version"] == 1
    revised_doc = app.state.coach_index.docs[key]
    assert revised_doc.content == phrase
    assert [item.model_dump(mode="json") for item in revised_doc.sources] == doc["sources"]
    assert any(hit.document.document_id == key for hit in app.state.coach_index.search(phrase, art="warli"))


def test_synthetic_separation_empty_template_and_denominators(actors, monkeypatch):
    app, learner, staff, artist, _, _ = actors
    synthetic, _ = seed_art(app, learner, synthetic=True)
    assert staff.post(BASE + "/staff/exports", json={"purpose": "dataset", "artworks": [synthetic],
                                                    "privacy_checked": True}).status_code == 404
    template = staff.post(BASE + "/staff/exports", json={"purpose": "dataset"})
    archive = ZipFile(io.BytesIO(template.content))
    metadata = json.loads(archive.read("metadata/dataset_version.json"))
    assert metadata["schema_only"] and not metadata["synthetic"]
    monkeypatch.setenv("PP_RESEARCH_DEMO", "1")
    code = apply(artist, staff)
    grant(learner, "artwork_review", synthetic)
    grant(learner, "dataset", synthetic)
    review = ok(learner.post(BASE + "/reviews/artwork", json={"artwork": synthetic}), 201)["id"]
    assign(staff, review, code)
    item = ok(artist.get(BASE + "/reviews/" + review))
    ok(revise(artist, review, rubric=dict.fromkeys(item["rubric"], "developing"), annotations=[annotation()]))
    archive = staff.post(BASE + "/staff/exports", json={"purpose": "dataset", "artworks": [synthetic], "privacy_checked": True})
    assert archive.status_code == 200, archive.text
    metadata = json.loads(ZipFile(io.BytesIO(archive.content)).read("metadata/dataset_version.json"))
    assert metadata["synthetic"] and not metadata["schema_only"]
    assert ok(staff.get(BASE + "/staff/analytics"))["approved_practitioners"] == 1
    monkeypatch.delenv("PP_RESEARCH_DEMO")
    assert ok(staff.get(BASE + "/staff/analytics"))["approved_practitioners"] == 0
    assert reporting.agreement([]) == {"n": 0, "agreement": None, "kappa": None}
    assert reporting.agreement([("present", "present"), ("absent", "absent")])["kappa"] == 1
