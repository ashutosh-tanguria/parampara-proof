"""Phase 10 Product Audit: Dual-Domain RAG Evaluation, Coach Persistence & Fallback, Localization Edge Cases, and Dance Classrooms."""
from __future__ import annotations

import io
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from backend.coach_knowledge import KnowledgeIndex, documents
from backend.main import create_app
from backend.model_service import Knowledge
from backend.mudra.coach import answer_dance_coach
from backend.mudra.hand_detection import _union_boxes, image_sharpness_and_brightness
from backend.mudra.knowledge import DanceKnowledgeIndex, ensure_corpus_file
from backend.mudra.preprocessing import CropBox
from backend.supplemental_knowledge import supplement

ROOT = Path(__file__).resolve().parent.parent


class _FailingGateway:
    """Simulates an OpenRouter timeout / HTTP 503 returning None."""
    def generate(self, *_args, **_kwargs):
        return None


class _InvalidCitationGateway:
    """Simulates an LLM hallucinating an unauthorized source_id."""
    def generate(self, *_args, **_kwargs):
        return {
            "answer": "Pathaka holds all four fingers straight and joined with the thumb tucked inward beside the palm.",
            "source_ids": ["nonexistent-fabricated-source"],
            "suggestions": ["Compare Pathaka and Tripathaka"],
        }


def test_dual_domain_rag_evaluation_set():
    """Representative 18-query RAG evaluation measuring Top-3 Recall and strict domain isolation."""
    dance_idx = DanceKnowledgeIndex(ensure_corpus_file())
    dance_eval = [
        ("What is Bharatanatyam nritta and nritya?", {"bharatanatyam-foundations", "dance-lesson-bn-1-intro"}),
        ("Difference between single-hand Asamyuta and double-hand Samyuta hastas", {"bharatanatyam-single-vs-double", "dance-lesson-bn-1-intro"}),
        ("How do I perform Pataka?", {"mudra-pathaka", "dance-lesson-bn-2-pataka"}),
        ("Explain Tripataka finger position", {"mudra-tripathaka", "dance-lesson-bn-2-pataka"}),
        ("What does Shikhara mean?", {"mudra-sikharam", "dance-lesson-bn-2-fist-lotus"}),
        ("How to form Kapittha?", {"mudra-kapith", "dance-lesson-bn-2-fist-lotus"}),
        ("What is Kartarimukha?", {"mudra-katrimukha"}),
        ("Tell me about Bhramara mudra", {"mudra-bramaram", "dance-lesson-bn-3-thumb-touches"}),
        ("How is Shankha double hand mudra formed?", {"mudra-shanka", "dance-lesson-bn-4-symbolic-pairs"}),
        ("What is the difference between Pathaka and Tripathaka?", {"bharatanatyam-similar-comparisons", "dance-lesson-bn-2-pataka", "mudra-tripathaka"}),
        ("How to photograph a full-body mudra clearly?", {"bharatanatyam-capture-guidance", "dance-lesson-bn-1-framing"}),
        ("Give me a five-minute daily mudra routine", {"bharatanatyam-practice-routines"}),
    ]
    dance_hits_ok = 0
    for query, expected in dance_eval:
        hits = dance_idx.search(query, limit=3)
        hit_ids = {h.chunk["id"] for h in hits}
        assert all(h.chunk["domain"] == "dance" for h in hits), f"Domain leak on {query!r}"
        if hit_ids & expected:
            dance_hits_ok += 1
    assert dance_hits_ok == len(dance_eval), f"Dance RAG Recall@3 was {dance_hits_ok}/{len(dance_eval)}"

    # Visual Arts RAG evaluation (must remain 100% isolated from dance!)
    kb = Knowledge(ROOT / "backend").kb
    art_idx = KnowledgeIndex((*documents(kb), *supplement()))
    art_eval = [
        ("How do I draw Warli human figures?", "warli"),
        ("What materials does Madhubani painting use?", "madhubani"),
        ("Gond dots and dashes pattern", "gond"),
        ("Pattachitra prepared cotton cloth", "pattachitra"),
        ("Kalamkari mordant indigo cloth", "kalamkari"),
        ("Pottery coil and pinch hand-building", "pottery"),
    ]
    art_hits_ok = 0
    for query, expected_art in art_eval:
        hits = art_idx.search(query, limit=3)
        assert hits, f"No visual arts hits for {query!r}"
        assert all(h.document.art_form != "bharatanatyam" for h in hits)
        if any(h.document.art_form == expected_art for h in hits):
            art_hits_ok += 1
    assert art_hits_ok == len(art_eval), f"Visual Arts RAG Recall@3 was {art_hits_ok}/{len(art_eval)}"


def test_dance_coach_external_fallback_and_citation_guard(settings):
    settings.coach_provider = "openai-compatible"
    settings.coach_base_url = "https://openrouter.ai/api/v1"
    settings.coach_model = "openrouter/free"
    settings.coach_api_key = "test-placeholder-key"

    idx = DanceKnowledgeIndex(ensure_corpus_file())
    # 1. Provider outage -> deterministic local_fallback
    r1 = answer_dance_coach(
        "How do I perform Pathaka?",
        settings=settings,
        gateway=_FailingGateway(),
        gesture_slug="pathaka",
        index=idx,
    )
    assert r1["provider"] == "local_fallback"
    assert "Pathaka" in r1["response"] or "Pataka" in r1["response"]

    # 2. Invalid fabricated citation -> rejected, deterministic local_fallback used
    r2 = answer_dance_coach(
        "How do I perform Pathaka?",
        settings=settings,
        gateway=_InvalidCitationGateway(),
        gesture_slug="pathaka",
        index=idx,
    )
    assert r2["provider"] == "local_fallback"
    assert "nonexistent-fabricated-source" not in r2["source_ids"]


def test_dance_coach_history_persistence_and_owner_isolation(settings):
    app = create_app(settings, load_model=False)
    with TestClient(app) as user_a, TestClient(app) as user_b:
        r = user_a.post("/api/mudra/coach", json={"message": "What is Anjali?", "gesture_slug": "anjali"})
        assert r.status_code == 200

        hist_a = user_a.get("/api/mudra/coach/history").json()["turns"]
        assert len(hist_a) == 1
        assert hist_a[0]["question"] == "What is Anjali?"

        # Separate session must NEVER see user_a's private Dance Coach history
        hist_b = user_b.get("/api/mudra/coach/history").json()["turns"]
        assert hist_b == []

        # Clear history works for owner
        assert user_a.delete("/api/mudra/coach/history").status_code == 204
        assert user_a.get("/api/mudra/coach/history").json()["turns"] == []


def test_hand_quality_metrics_and_combined_two_hand_box():
    # Dark flat image -> low sharpness & low brightness
    dark = Image.new("RGB", (256, 256), (10, 10, 10))
    sharp, bright = image_sharpness_and_brightness(dark)
    assert sharp < 1.0 and bright < 20.0

    # Two separate hand boxes merge into one combined box preserving relative spacing
    left = CropBox(0.15, 0.30, 0.20, 0.25)
    right = CropBox(0.55, 0.32, 0.20, 0.26)
    combined = _union_boxes([left, right], pad=0.04)
    assert combined.x <= left.x
    assert combined.x + combined.w >= right.x + right.w
    assert combined.y <= left.y
    assert combined.y + combined.h >= right.y + right.h

    # Rotated EXIF JPEG is cleanly transposed on decode
    im = Image.new("RGB", (300, 150), (180, 130, 100))
    exif = im.getexif()
    exif[274] = 6  # Rotate 90 CW
    buf = io.BytesIO()
    im.save(buf, "JPEG", exif=exif)
    from backend.uploads import decode_image
    decoded = decode_image(buf.getvalue(), 10 * 1024 * 1024, 40_000_000)
    assert decoded.size == (150, 300)


def test_bharatanatyam_classroom_course_assignment_and_adult_consent(settings):
    app = create_app(settings, load_model=False)
    with TestClient(app) as coordinator, TestClient(app) as learner:
        # Coordinator signs up as Bharatanatyam instructor and publishes a free course
        rc = coordinator.post("/api/auth/signup", json={
            "username": "dance.coord@example.com",
            "password": "StrongPassword123",
            "display_name": "Kalakshetra Coordinator",
            "role": "craftsperson",
            "art_form": "bharatanatyam",
            "region": "Chennai",
        })
        assert rc.status_code == 201
        cid_user = rc.json()["user"]["id"]
        assert coordinator.put("/api/studio/profile", json={
            "language": "en",
            "specialties": ["bharatanatyam"],
            "background": "Classical Bharatanatyam instructor.",
            "teaching": "Introductory mudras.",
            "portfolio_url": "",
            "publication": True,
        }).status_code == 200
        with app.state.db.connect() as conn:
            conn.execute(
                "INSERT INTO product_reviews(user_id, scope, subject, evidence, status) VALUES (?, 'artisan', '', 'Approved', 'approved')",
                (cid_user,),
            )

        course = coordinator.post("/api/courses", json={
            "title": "Adult Bharatanatyam Classroom Cohort",
            "summary": "Foundational Asamyuta Hastas for university cultural club.",
            "description": "Guided weekly module for Pathaka, Tripathaka, and Anjali.",
            "art_form": "bharatanatyam",
            "level": "beginner",
            "language": "en",
            "objectives": "Recognize and form introductory single-hand mudras.",
            "prerequisites": "",
            "materials": "",
            "minutes": 30,
            "price_minor": 0,
            "rights_confirmed": True,
        })
        assert course.status_code == 201
        course_id = course.json()["id"]
        lesson = coordinator.post(f"/api/courses/{course_id}/lessons", json={
            "module": "Foundations",
            "position": 1,
            "title": "Pathaka Posture",
            "instructions": "Keep all four fingers joined and thumb bent inward.",
            "steps": "Relax shoulders\nJoin fingers",
            "preview": True,
            "assignment": "",
        })
        assert lesson.status_code == 201
        lesson_id = lesson.json()["id"]
        assert coordinator.post(f"/api/courses/{course_id}/state/publish").status_code == 200

        # Learner signs up
        rl = learner.post("/api/auth/signup", json={
            "username": "adult.dancer@example.com",
            "password": "StrongPassword123",
            "display_name": "Riya Student",
            "role": "learner",
        })
        assert rl.status_code == 201

        # Create org -> group -> invite -> adult join -> assign dance course
        oid = coordinator.post("/api/classrooms/organizations", json={"name": "IIT KGP Dance Society"}).json()["id"]
        gid = coordinator.post(f"/api/classrooms/organizations/{oid}/groups", json={"name": "Bharatanatyam 101"}).json()["id"]
        code = coordinator.post(f"/api/classrooms/groups/{gid}/invitations", json={"username": "adult.dancer@example.com"}).json()["code"]

        # Rejects non-adult join
        assert learner.post("/api/classrooms/join", json={"code": code, "adult_and_agree": False}).status_code == 400
        # Accepts adult consent join
        assert learner.post("/api/classrooms/join", json={"code": code, "adult_and_agree": True}).status_code == 201

        assert coordinator.put(f"/api/classrooms/groups/{gid}/assignments", json={"course_id": course_id}).status_code == 200

        # Learner has automatic entitlement through classroom assignment and completes dance lesson
        assert learner.post(f"/api/courses/{course_id}/lessons/{lesson_id}/complete").status_code == 200

        report = coordinator.get(f"/api/classrooms/groups/{gid}").json()
        assert any(c["course_id"] == course_id for c in report["courses"])
        assert any(p["display_name"] == "Riya Student" and p["completed"] == 1 for p in report["progress"])
