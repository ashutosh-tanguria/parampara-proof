"""Comprehensive Phase 10 verification suite for Bharatanatyam Dance & V2 Mudra Expansion."""
from __future__ import annotations

import io
import zipfile
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.main import create_app
from backend.mudra.catalog import MUDRA_CATALOG, resolve_mudra
from backend.mudra.coach import answer_dance_coach
from backend.mudra.hand_detection import HandLocalizer
from backend.mudra.importer import EXPECTED_WEIGHT_HASHES, safe_extract_mudra_archive, sha256_file
from backend.mudra.knowledge import DanceKnowledgeIndex, ensure_corpus_file
from backend.mudra.model_service import MudraModelService, load_static_metadata
from backend.mudra.preprocessing import (
    CONVNEXT_MEAN,
    CONVNEXT_STD,
    EFFNET_MEAN,
    EFFNET_STD,
    INPUT_SIZE,
    LETTERBOX_GRAY,
    CropBox,
    apply_crop,
    letterbox_rgb,
    prepare_ensemble_inputs,
)

ROOT = Path(__file__).resolve().parent.parent

PROTECTED_PAINTING_HASHES = {
    "backend/clf.joblib": "28563db107c33513c526145303af76977136ed14eb06ee705f4121cf072a8328",
    "backend/clip_features.json": "4cf53ec4d332a012d9f6b30aa07d4176d927d01ba3f1de04b9e9dc4ec60c1789",
    "backend/feature_stats.json": "b42dbe119717ab8aeb89505db9bcec157c5aa85c9b4edc7c59acfde2faf12093",
    "backend/knowledge_base.json": "2f9070c4905a7923ef3657bb3b7d083ce550e3865f08311da80959c3bf37155a",
    "backend/model_manifest.json": "5bc1c5b3cc1559e48aa64666319031e66311e3fa142b058779e853fcd87f4b07",
    "backend/model_meta.json": "99f49b31a06aed5f2eae6bd7a53e17d6abfff1f0ac7ea59ee66792072c325111",
    "backend/text_feats.json": "2524953b90bc9ba8e19334b7d2f15c53bca1cb1730909d49fdaec0758d58af3a",
    "backend/image_credits.csv": "7e94ee7bff356347421863ed4d0feccd68425f0aa4e0b2519ed9f3837003d998",
}


def _jpeg_bytes(size=(320, 240), color=(190, 140, 110)) -> bytes:
    im = Image.new("RGB", size, color)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=90)
    return buf.getvalue()


@pytest.fixture(scope="session")
def real_mudra_service():
    archive = ROOT / "model_imports" / "mudra" / "Mudra_Candidate_v2.zip"
    runtime = ROOT / "backend" / "data" / "models" / "mudra_v2"
    if not archive.is_file() and not all((runtime / f).is_file() for f in EXPECTED_WEIGHT_HASHES):
        pytest.skip("Mudra_Candidate_v2.zip not available")
    svc = MudraModelService(archive, runtime, enabled=True)
    svc.ensure_loaded()
    return svc


def test_protected_painting_artifact_checksums_unchanged():
    for rel, expected in PROTECTED_PAINTING_HASHES.items():
        actual = sha256_file(ROOT / rel)
        assert actual == expected, f"Protected artifact changed: {rel}"


def test_archive_integrity_and_zip_traversal_guard(tmp_path):
    bad_zip = tmp_path / "evil.zip"
    with zipfile.ZipFile(bad_zip, "w") as zf:
        zf.writestr("../escape.pt", b"bad")
    with pytest.raises(ValueError):
        safe_extract_mudra_archive(bad_zip, tmp_path / "out")

    meta = load_static_metadata()
    assert len(meta["classes"]) == 50
    assert meta["verification"]["sha256sums_verified"] is True
    assert meta["verification"]["calibration_verified"] is False
    assert meta["verification"]["weight_hash_parity_verified"] is False


def test_exact_letterbox_and_separate_per_model_normalization():
    rect = Image.new("RGB", (400, 200), (255, 0, 0))
    lb = letterbox_rgb(rect)
    assert lb.size == (INPUT_SIZE, INPUT_SIZE)
    arr = np.asarray(lb)
    # Top padding row must be exact grey 127
    assert tuple(arr[0, 0]) == (LETTERBOX_GRAY, LETTERBOX_GRAY, LETTERBOX_GRAY)
    # Center row must preserve red without stretching
    assert tuple(arr[128, 128]) == (255, 0, 0)

    cx, ex, _ = prepare_ensemble_inputs(rect)
    assert cx.shape == (1, 3, 256, 256)
    assert ex.shape == (1, 3, 256, 256)
    assert not np.allclose(cx.numpy(), ex.numpy())
    # Verify exact normalization formulas at top-left grey pixel (127/255)
    g = 127.0 / 255.0
    assert pytest.approx(cx[0, 0, 0, 0].item(), abs=1e-4) == (g - CONVNEXT_MEAN[0]) / CONVNEXT_STD[0]
    assert pytest.approx(ex[0, 0, 0, 0].item(), abs=1e-4) == (g - EFFNET_MEAN[0]) / EFFNET_STD[0]

    cropped = apply_crop(rect, CropBox(0.25, 0.25, 0.5, 0.5))
    assert cropped.size == (200, 100)


def test_real_v2_ensemble_cpu_inference(real_mudra_service):
    im = Image.new("RGB", (300, 220), (185, 135, 105))
    out = real_mudra_service.predict(im, top_k=3)
    assert out.model_version == "mudra_v2"
    assert out.calibration_verified is False
    assert out.fusion_method == "provisional_equal_logit_average"
    assert len(out.predictions) == 3
    assert out.predicted_gesture in real_mudra_service.classes
    assert 0.0 < out.top_raw_probability <= 1.0
    assert out.timings_ms["convnext_ms"] > 0
    assert out.timings_ms["efficientnet_ms"] > 0


def test_catalog_50_classes_and_spelling_aliases():
    assert len(MUDRA_CATALOG) == 50
    single = [m for m in MUDRA_CATALOG if m["gesture_type"] == "single_hand"]
    double = [m for m in MUDRA_CATALOG if m["gesture_type"] == "double_hand"]
    assert len(single) == 29
    assert len(double) == 21
    assert resolve_mudra("Pataka")["model_label"] == "Pathaka"
    assert resolve_mudra("Tripataka")["model_label"] == "Tripathaka"
    assert resolve_mudra("Shikhara")["model_label"] == "Sikharam"
    assert resolve_mudra("Katakamukha_1")["model_label"] == "Katakamukha_1"
    assert resolve_mudra("Katakamukha_2")["model_label"] == "Katakamukha_2"
    assert resolve_mudra("Katakamukha_3")["model_label"] == "Katakamukha_3"


def test_hand_localizer_graceful_unavailable(tmp_path):
    loc = HandLocalizer(tmp_path / "missing_mediapipe")
    assert loc.available is False
    res = loc.localize(Image.new("RGB", (400, 300), (140, 110, 90)))
    assert res.detector_available is False
    assert res.quality_status == "detector_unavailable"
    assert res.recommended_mode == "original_hand_image"


def test_dance_rag_isolation_and_coach_fallback(settings):
    chunks = ensure_corpus_file()
    assert len(chunks) >= 60
    idx = DanceKnowledgeIndex(chunks)

    hits_pathaka = idx.search("What is Pathaka?", limit=3)
    assert hits_pathaka[0].chunk["id"] == "mudra-pathaka"
    assert all(h.chunk["domain"] == "dance" for h in hits_pathaka)

    hits_cmp = idx.search("What is the difference between Pathaka and Tripathaka?", limit=4)
    ids = {h.chunk["id"] for h in hits_cmp}
    assert ids & {"bharatanatyam-similar-comparisons", "dance-lesson-bn-2-pataka", "mudra-tripathaka"}

    # Coach runs cleanly offline/local without external provider
    reply = answer_dance_coach(
        "Why did my model predict Matsya instead of Varaha?",
        settings=settings,
        gateway=None,
        gesture_slug="varaha",
        index=idx,
    )
    assert reply["domain"] == "dance"
    assert reply["provider"] == "local"
    assert "Matsya" in reply["response"] or "Varaha" in reply["response"]
    assert "bharatanatyam-model-limitations" in reply["source_ids"]


def test_mudra_api_end_to_end_and_ownership(settings, real_mudra_service):
    app = create_app(settings, load_model=False, mudra_service=real_mudra_service)
    with TestClient(app) as c:
        # Domains & traditions
        doms = c.get("/api/domains").json()["domains"]
        assert {d["id"] for d in doms} == {"visual_arts", "dance"}
        trads = c.get("/api/dance/traditions").json()["traditions"]
        assert trads[0]["slug"] == "bharatanatyam"
        assert trads[0]["gesture_count"] == 50

        # Health & model info
        health = c.get("/api/mudra/health").json()
        assert health["model"]["model_loaded"] is True
        info = c.get("/api/mudra/model-info").json()
        assert info["num_classes"] == 50
        assert info["calibration_verified"] is False
        assert pytest.approx(info["reported_metrics"]["accuracy"], abs=1e-4) == 0.943419

        # Search by alternative spelling
        g_res = c.get("/api/mudra/gestures?q=Pataka").json()
        assert any(g["model_label"] == "Pathaka" for g in g_res["gestures"])

        # Save & study gesture
        saved = c.post("/api/mudra/gestures/pathaka/save", json={"saved": True, "studied": True})
        assert saved.status_code == 200
        assert saved.json()["saved"] is True

        # Lessons & quiz progress
        lessons = c.get("/api/mudra/lessons").json()
        assert len(lessons["modules"]) == 6
        assert len(lessons["lessons"]) == 12
        prog_up = c.post("/api/mudra/lessons/bn-1-intro/progress", json={"completed": True, "quiz_correct": 2, "quiz_total": 2})
        assert prog_up.status_code == 200

        # Hand localize
        img = _jpeg_bytes((480, 360))
        loc = c.post("/api/mudra/localize", files={"image": ("hand.jpg", img, "image/jpeg")}, data={"expected_gesture": "Pathaka"})
        assert loc.status_code == 200
        assert "quality_status" in loc.json()

        # Analyze with manual crop
        an = c.post(
            "/api/mudra/analyze",
            files={"image": ("fullbody.jpg", img, "image/jpeg")},
            data={
                "target_gesture": "Pathaka",
                "input_mode": "manual_hand_crop",
                "practice_mode": "guided_practice",
                "crop_x": "0.2",
                "crop_y": "0.2",
                "crop_w": "0.6",
                "crop_h": "0.6",
            },
        )
        assert an.status_code == 200
        body = an.json()
        assert body["model_version"] == "mudra_v2"
        assert body["input"]["mode"] == "manual_hand_crop"
        assert len(body["predictions"]) == 3
        assert body["assessment"]["calibration_verified"] is False
        crop_url = body["crop_preview_url"]
        attempt_id = body["id"]

        # Owner can read crop & history; separate visitor cannot!
        assert c.get(crop_url).status_code == 200
        hist = c.get("/api/mudra/practice/history").json()["attempts"]
        assert any(a["id"] == attempt_id for a in hist)

        with TestClient(app) as other:
            assert other.get(crop_url).status_code == 404
            assert other.delete(f"/api/mudra/practice/{attempt_id}").status_code == 404

        # Save reflection & ask coach with attempt context
        assert c.post("/api/mudra/practice", json={"attempt_id": attempt_id, "reflection": "Keep fingers joined"}).status_code == 200
        coach = c.post("/api/mudra/coach", json={"message": "How do I improve Pathaka?", "gesture_slug": "pathaka", "attempt_id": attempt_id})
        assert coach.status_code == 200
        assert coach.json()["domain"] == "dance"

        # Check progress summary
        prog = c.get("/api/mudra/progress").json()
        assert prog["lessons_completed"] == 1
        assert prog["practice_attempts"] >= 1
        assert prog["quizzes_completed"] >= 1

        # Delete attempt also removes crop preview
        assert c.delete(f"/api/mudra/practice/{attempt_id}").status_code == 204
        assert c.get(crop_url).status_code == 404


def test_failure_recovery_model_unavailable_and_detector_unavailable(settings, tmp_path):
    disabled_mudra = MudraModelService(tmp_path / "missing.zip", tmp_path / "missing_dir", enabled=False)
    missing_loc = HandLocalizer(tmp_path / "missing_mp")
    app = create_app(settings, load_model=False, mudra_service=disabled_mudra, hand_localizer=missing_loc)
    with TestClient(app) as c:
        # Lessons & encyclopedia still work 100%!
        assert c.get("/api/mudra/gestures").status_code == 200
        assert c.get("/api/mudra/lessons").status_code == 200
        # Localize degrades gracefully
        loc = c.post("/api/mudra/localize", files={"image": ("a.jpg", _jpeg_bytes(), "image/jpeg")})
        assert loc.status_code == 200
        assert loc.json()["detector_available"] is False
        # Analyze returns honest 503
        an = c.post("/api/mudra/analyze", files={"image": ("a.jpg", _jpeg_bytes(), "image/jpeg")})
        assert an.status_code == 503
        assert an.json()["error"]["code"] == "mudra_model_unavailable"


def test_dance_instructor_course_assignment_and_review_journey(settings, real_mudra_service):
    app = create_app(settings, load_model=False, mudra_service=real_mudra_service)
    with TestClient(app) as instructor, TestClient(app) as learner:
        # 1. Dance instructor signs up with bharatanatyam specialty
        r = instructor.post("/api/auth/signup", json={
            "username": "guru.dance@example.com",
            "password": "StrongPassword123",
            "display_name": "Meenakshi Devi",
            "role": "craftsperson",
            "art_form": "bharatanatyam",
            "region": "Chennai, Tamil Nadu",
        })
        assert r.status_code == 201

        # Save practitioner profile with bharatanatyam and approve via DB (same as platform review)
        assert instructor.put("/api/studio/profile", json={
            "language": "en",
            "specialties": ["bharatanatyam"],
            "background": "Classical Bharatanatyam teacher in Kalakshetra tradition.",
            "teaching": "Beginner hastas and adavus.",
            "portfolio_url": "",
            "publication": True,
        }).status_code == 200

        uid = r.json()["user"]["id"]
        with app.state.db.connect() as conn:
            conn.execute(
                "INSERT INTO product_reviews(user_id, scope, subject, evidence, status) VALUES (?, 'artisan', '', 'Verified credentials', 'approved')",
                (uid,),
            )

        # Verify dance instructor shows up under domain=dance with correct category
        artisans = learner.get("/api/studio/artisans?domain=dance").json()["artisans"]
        assert any(a["user_id"] == uid and a["practitioner_category"] == "Classical Dance Instructor" for a in artisans)

        # 2. Instructor creates Bharatanatyam course, adds lesson + assignment, publishes
        cr = instructor.post("/api/courses", json={
            "title": "Bharatanatyam Mudra Foundations",
            "summary": "Learn the core Asamyuta Hastas with structured weekly practice.",
            "description": "Step-by-step foundational training in Pathaka, Tripathaka, and Anjali.",
            "art_form": "bharatanatyam",
            "level": "beginner",
            "language": "en",
            "objectives": "Form crisp beginner mudras with calm posture and eye gaze.",
            "prerequisites": "None",
            "materials": "Comfortable practice attire",
            "minutes": 45,
            "price_minor": 0,
            "rights_confirmed": True,
        })
        assert cr.status_code == 201
        cid = cr.json()["id"]

        ls = instructor.post(f"/api/courses/{cid}/lessons", json={
            "module": "Module 1",
            "position": 1,
            "title": "Mastering Pathaka and Tripathaka",
            "instructions": "Hold Pathaka cleanly for 4 counts, then bend only the ring finger for Tripathaka.",
            "steps": "Relax shoulders\nJoin four fingers\nBend ring finger smoothly",
            "preview": True,
            "assignment": "Describe your practice observations for Pathaka and Tripathaka.",
        })
        assert ls.status_code == 201
        lid = ls.json()["id"]

        pub = instructor.post(f"/api/courses/{cid}/state/publish")
        assert pub.status_code == 200

        # 3. Learner discovers dance course, enrolls, submits assignment
        found = learner.get("/api/courses?domain=dance").json()["courses"]
        assert any(c["id"] == cid and c["art_form"] == "bharatanatyam" for c in found)

        lr = learner.post("/api/auth/signup", json={
            "username": "student.dance@example.com",
            "password": "StrongPassword123",
            "display_name": "Ananya Learner",
            "role": "learner",
        })
        assert lr.status_code == 201
        lid_user = lr.json()["user"]["id"]

        assert learner.post(f"/api/courses/{cid}/enroll").status_code == 201
        sub = learner.put(
            f"/api/courses/{cid}/lessons/{lid}/submission",
            json={"reflection": "Practised Pathaka and kept my little finger upright during Tripathaka."},
        )
        assert sub.status_code == 200

        # 4. Instructor reviews submission & learner completes lesson
        fb = instructor.put(
            f"/api/courses/{cid}/lessons/{lid}/submissions/{lid_user}",
            json={"feedback": "Great steady alignment—keep relaxing the shoulder as you bend the ring finger."},
        )
        assert fb.status_code == 200
        assert learner.post(f"/api/courses/{cid}/lessons/{lid}/complete").status_code == 200
