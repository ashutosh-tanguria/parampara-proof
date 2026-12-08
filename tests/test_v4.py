"""Tests for experimental V4 NumPy inference, compatibility, modes, fallback, and evaluation."""
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend import hybrid
from backend.coach_knowledge import KnowledgeIndex, documents
from backend.coach_workflow import answer
from backend.config import ROOT
from backend.main import create_app
from backend.model_service import EXPECTED_CLASSES, Knowledge, ModelService
from backend.vision.evidence import AdvancedReport
from backend.vision.v4 import (
    V4_ENCODER_ID,
    V4_ENCODER_REVISION,
    V4_MODEL_ID,
    V4ArtifactError,
    V4Head,
    stable_softmax,
)
from backend.vision.visual import assess_image, make_report
from scripts.evaluate_v4 import evaluate_unseen
from tests.conftest import post_image, sample_bytes


def _write_v4_bundle(directory: Path, W: np.ndarray | None = None, b: np.ndarray | None = None, *, with_manifest: bool = True) -> str:
    directory.mkdir(parents=True, exist_ok=True)
    W = np.zeros((4, 512), dtype=np.float64) if W is None else W
    b = np.zeros((4,), dtype=np.float64) if b is None else b
    np.savez(directory / "classifier_weights.npz", W=W, b=b, classes=np.array(EXPECTED_CLASSES))
    meta = {
        "kind": "clip",
        "encoder_id": V4_ENCODER_ID,
        "revision": V4_ENCODER_REVISION,
        "dimension": 512,
        "l2_normalized": True,
        "rgb_exif_transpose": True,
        "preprocessing": {
            "crop_size": {"height": 224, "width": 224},
            "size": {"shortest_edge": 224},
            "do_center_crop": True,
            "do_normalize": True,
            "do_resize": True,
            "do_convert_rgb": True,
            "do_rescale": True,
            "resample": 3,
            "image_mean": [0.48145466, 0.4578275, 0.40821073],
            "image_std": [0.26862954, 0.26130258, 0.27577711],
        },
    }
    (directory / "model_meta.json").write_text(json.dumps(meta), encoding="utf-8")
    manifest_bytes = b"image_id,art_form,split\n1,warli,train\n"
    sha = hashlib.sha256(manifest_bytes).hexdigest()
    if with_manifest:
        (directory / "split_manifest.csv").write_bytes(manifest_bytes)
    status = {
        "dataset_sha256": sha,
        "status": "experimental",
        "independent_test": False,
        "rights_verified": False,
        "production_approved": False,
    }
    (directory / "research_status.json").write_text(json.dumps(status), encoding="utf-8")
    return sha


def _make_stub_service(tmp_path: Path, probs_v1=(0.1, 0.1, 0.2, 0.6), emb_val=0.0):
    knowledge = Knowledge(ROOT / "backend")
    svc = object.__new__(ModelService)
    svc.model_dir = ROOT / "backend"
    svc.knowledge = knowledge
    svc.meta = {"sklearn_version": "1.6.1", "clip_model": V4_ENCODER_ID}
    svc.clip_name = V4_ENCODER_ID
    svc.model_version = f"CLIP {V4_ENCODER_ID} + LogisticRegression (sklearn 1.6.1)"
    svc._clip = (object(), object(), object())
    svc._guard_text = np.zeros((17, 512), dtype=np.float32)
    svc.feature_stats = json.loads((ROOT / "backend" / "feature_stats.json").read_text(encoding="utf-8"))
    svc.text_feats = {}
    emb = np.zeros(512, dtype=np.float32)
    emb[0] = 1.0 if emb_val == 0.0 else emb_val
    svc.embed = lambda _im: emb
    svc.artwork_probability = lambda _emb: 0.95
    svc.embedding_identity = lambda: {"model": V4_ENCODER_ID, "revision": "3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268", "dimensions": 512}
    svc.clf = SimpleNamespace(
        classes_=np.array(EXPECTED_CLASSES),
        predict_proba=lambda _x: np.array([probs_v1], dtype=np.float64),
    )
    return svc


def test_stable_softmax_extreme_logits():
    probs = stable_softmax(np.array([1000.0, 1001.0, 999.0, -1000.0]))
    assert np.isfinite(probs).all()
    assert abs(float(probs.sum()) - 1.0) < 1e-12
    assert probs[1] > probs[0] > probs[2] > probs[3]


def test_v4_head_validates_artifacts_and_rejects_tampering(tmp_path):
    v4_dir = tmp_path / "v4"
    W = np.zeros((4, 512), dtype=np.float64)
    W[3, 0] = 2.0  # favors warli when emb[0] > 0
    b = np.array([0.0, 0.0, 0.0, 0.5], dtype=np.float64)
    _write_v4_bundle(v4_dir, W, b)

    head = V4Head(v4_dir)
    assert head.compatible_with({"model": V4_ENCODER_ID, "revision": "3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268", "dimensions": 512})
    assert head.compatible_with({"model": V4_ENCODER_ID, "revision": V4_ENCODER_REVISION, "dimensions": 512})
    assert not head.compatible_with({"model": V4_ENCODER_ID, "revision": "unknown", "dimensions": 512})

    vec = np.zeros(512, dtype=np.float32)
    vec[0] = 1.0
    probs = head.predict(vec)
    assert set(probs) == set(EXPECTED_CLASSES)
    assert abs(sum(probs.values()) - 1.0) < 1e-3
    assert max(probs, key=probs.get) == "warli"

    # Tampered split_manifest.csv fails dataset checksum verification.
    (v4_dir / "split_manifest.csv").write_text("tampered\n", encoding="utf-8")
    with pytest.raises(V4ArtifactError, match="SHA-256 mismatch"):
        V4Head(v4_dir)

    # Restoring manifest and tampering weights shape fails validation.
    _write_v4_bundle(v4_dir, np.zeros((3, 512)), np.zeros((3,)))
    with pytest.raises(V4ArtifactError, match="Unexpected V4 weight shapes"):
        V4Head(v4_dir)

    # Object-dtype npz fails allow_pickle=False loading cleanly.
    _write_v4_bundle(v4_dir, W, b)
    np.savez(v4_dir / "classifier_weights.npz", W=np.array([{"bad": 1}], dtype=object), b=b, classes=np.array(EXPECTED_CLASSES))
    with pytest.raises(V4ArtifactError, match="Failed loading"):
        V4Head(v4_dir)


def test_real_v4_artifacts_parity_and_checksum():
    v4_dir = ROOT / "research_artifacts" / "v4"
    if not (v4_dir / "classifier_weights.npz").is_file():
        pytest.skip("Private research_artifacts/v4 not present")
    import joblib

    head = V4Head(v4_dir)
    clf = joblib.load(v4_dir / "classifier.joblib")
    rng = np.random.default_rng(7)
    X = rng.normal(size=(8, 512)).astype(np.float32)
    X /= np.linalg.norm(X, axis=1, keepdims=True)
    for vec in X:
        p_np = head.predict_proba(vec)
        p_sk = clf.predict_proba([vec])[0]
        assert np.max(np.abs(p_np - p_sk)) < 1e-12


def test_v4_modes_fallback_and_production_lock(settings, tmp_path):
    v4_dir = tmp_path / "v4"
    W = np.zeros((4, 512), dtype=np.float64)
    W[1, 0] = 3.0  # madhubani
    _write_v4_bundle(v4_dir, W, np.zeros((4,), dtype=np.float64))
    svc = _make_stub_service(tmp_path)  # legacy predicts warli

    # 1. Explicit legacy mode keeps V1 active (rollback option).
    settings.vision_model_mode = "legacy"
    with TestClient(create_app(settings, service=svc)) as client:
        status = client.get("/api/models/status").json()
        assert status["active"] == "legacy"
        res = post_image(client, sample_bytes("sample-warli.jpg")).json()
        assert res["predicted_art_form"] == "warli"
        assert "experimental_model" not in res and "model_comparison" not in res

    # 2. Automatic local development/test mode selects V4 on shared encoder without V1 calibration strings.
    settings.vision_model_mode = "auto"
    settings.v4_artifact_dir = v4_dir
    with TestClient(create_app(settings, service=svc)) as client:
        status = client.get("/api/models/status").json()
        assert status["active"] == "v4_experimental"
        v4_entry = next(m for m in status["models"] if m["id"] == V4_MODEL_ID)
        assert v4_entry["ready"] is True and v4_entry["production_approved"] is False
        res = post_image(client, sample_bytes("sample-warli.jpg"), art_form="madhubani").json()
        assert res["experimental_model"] == "v4"
        assert res["predicted_art_form"] == "madhubani"
        assert res["uncertain_prediction"] is False
        assert "F1 0.49" not in " ".join(res["warnings"])
        assert "79%" not in res["confidence_note"]
        assert "model_comparison" not in res

    # 3. Missing V4 artifacts cleanly fall back to legacy V1.
    settings.v4_artifact_dir = tmp_path / "missing-v4"
    with TestClient(create_app(settings, service=svc)) as client:
        status = client.get("/api/models/status").json()
        assert status["active"] == "legacy"
        res = post_image(client, sample_bytes("sample-warli.jpg")).json()
        assert res["predicted_art_form"] == "warli" and "experimental_model" not in res

    # 4. Developer-only comparison mode keeps V1 active on public /api/analyze and exposes comparison on token-gated review API.
    embed_calls = 0
    orig_embed = svc.embed

    def counting_embed(im):
        nonlocal embed_calls
        embed_calls += 1
        return orig_embed(im)

    svc.embed = counting_embed
    settings.vision_model_mode = "v4_compare"
    settings.vision_review_token = "temporary-dev-review-token-0000"
    settings.v4_artifact_dir = v4_dir
    with TestClient(create_app(settings, service=svc)) as client:
        res = post_image(client, sample_bytes("sample-warli.jpg")).json()
        assert embed_calls == 1
        assert res["predicted_art_form"] == "warli"
        assert "model_comparison" not in res
        rev = client.post("/api/models/review/warli", headers={"Authorization": f"Bearer {settings.vision_review_token}"}).json()
        assert rev["legacy"]["prediction"] == "warli"
        assert rev["v4"]["prediction"] == "madhubani"

    # 5. Production mode locks V4 out and enforces legacy default.
    settings.production = settings.cookie_secure = True
    settings.session_secret = "temporary-production-test-secret-0123456789"
    settings.vision_model_mode = "auto"
    with TestClient(create_app(settings, service=svc), base_url="https://testserver") as client:
        assert client.get("/api/models/status").json()["active"] == "legacy"
        res = post_image(client, sample_bytes("sample-warli.jpg")).json()
        assert res["predicted_art_form"] == "warli" and "experimental_model" not in res


def test_v4_evidence_rag_openrouter_and_coach_integration(tmp_path):
    v4_dir = tmp_path / "v4"
    # Weak margin (max prob ~0.27 < 0.5) is automatically flagged as uncertain instead of showing misleading confidence.
    W = np.zeros((4, 512), dtype=np.float64)
    W[3, 0] = 0.1
    _write_v4_bundle(v4_dir, W, np.zeros((4,), dtype=np.float64))
    head = V4Head(v4_dir)
    svc = _make_stub_service(tmp_path)
    emb = svc.embed(None)
    uncertain_report = svc.analyze_embedding(emb, "warli", 0.95, v4_head=head)
    assert uncertain_report["uncertain_prediction"] is True

    from PIL import Image
    im = Image.new("RGB", (256, 256), (160, 80, 50))
    quality = assess_image(im, im.size)
    adv_uncertain = make_report(im, quality, uncertain_report, [])
    assert adv_uncertain.state == "uncertain_style"

    # Clear V4 match (high margin and matches target) produces style_estimate with uncalibrated limitations.
    W_clear = np.zeros((4, 512), dtype=np.float64)
    W_clear[3, 0] = 3.0
    _write_v4_bundle(v4_dir, W_clear, np.zeros((4,), dtype=np.float64))
    clear_head = V4Head(v4_dir)
    report = svc.analyze_embedding(emb, "warli", 0.95, v4_head=clear_head)
    assert report["predicted_art_form"] == "warli" and report["uncertain_prediction"] is False
    adv = make_report(im, quality, report, [])
    AdvancedReport.model_validate(adv.model_dump())
    assert adv.state == "style_estimate"
    style_ev = next(e for e in adv.evidence if e.feature_id == "style_estimate")
    assert any("uncalibrated" in lim.lower() for lim in style_ev.limitations)
    report["advanced_analysis"] = adv.model_dump()

    kb = json.loads((ROOT / "backend" / "knowledge_base.json").read_text(encoding="utf-8"))
    index = KnowledgeIndex(documents(kb))
    hyb = hybrid.local_report(report, index, external=True)
    assert hyb.evidence.predicted_art_form == "warli"
    assert any("Experimental V4" in lim for lim in hyb.evidence.limitations)

    captured = {}

    class StubGateway:
        def generate(self, purpose, instructions, payload, *, consent):
            captured["purpose"] = purpose
            captured["payload"] = payload
            return {
                "focus": "style",
                "source_id": hyb.teaching[0]["id"],
                "lesson_id": hyb.practice[0].lesson_id,
                "explanation": "Compare the uncalibrated model estimate with credited Warli wall studies and check spacing.",
                "next_steps": ["Sketch one balanced row of figures."],
            }

    enhanced = hybrid.enhance(hyb, StubGateway(), include_observations=True)
    assert enhanced["status"] == "ai_assisted"
    assert "Uncalibrated style-similarity" in captured["payload"]["confidence_warning"]

    coach = answer(index, kb, "Why is the model uncertain?", analysis=report)
    assert "uncalibrated" in coach.response.lower()


@pytest.mark.model
def test_v4_real_clip_end_to_end_and_eval_workflow(settings, service, tmp_path):
    v4_dir = ROOT / "research_artifacts" / "v4"
    if not (v4_dir / "classifier_weights.npz").is_file():
        pytest.skip("Private research_artifacts/v4 not present")

    settings.vision_model_mode = "v4_experimental"
    settings.vision_advanced_feedback = True
    with TestClient(create_app(settings, service=service)) as client:
        res = post_image(client, sample_bytes("sample-madhubani.jpg"), art_form="madhubani").json()
        assert res["experimental_model"] == "v4"
        assert res["predicted_art_form"] == "madhubani"
        assert res["probabilities"]["madhubani"] > 0.8
        junk = post_image(client, sample_bytes("junk-blank.jpg"), art_form="warli").json()
        assert junk["looks_like_artwork"] is False and junk["probabilities"] == {}

    # Independent evaluation workflow using a synthetic unseen folder (copies of sample_data).
    unseen_dir = tmp_path / "unseen"
    for cls, name in (("warli", "sample-warli.jpg"), ("madhubani", "sample-madhubani.jpg")):
        (unseen_dir / cls).mkdir(parents=True)
        (unseen_dir / cls / name).write_bytes(sample_bytes(name))
    summary = evaluate_unseen(
        [(unseen_dir / "warli" / "sample-warli.jpg", "warli"),
         (unseen_dir / "madhubani" / "sample-madhubani.jpg", "madhubani")],
        service,
        V4Head(v4_dir),
    )
    assert summary["dataset"]["evaluated"] == 2
    assert summary["v4"]["accuracy"] == 1.0
    assert summary["v1"]["accuracy"] == 0.5
