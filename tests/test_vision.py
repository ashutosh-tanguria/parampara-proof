import hashlib
import json

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from pydantic import ValidationError

from backend.main import create_app
from backend.vision.evidence import AdvancedReport, Evidence
from backend.vision.references import ReferenceIndex
from backend.vision.registry import CANDIDATE_ID, Candidate
from backend.vision.visual import assess_image, palette, research_line_texture
from tests.conftest import post_image, sample_bytes


def test_photo_evidence_keeps_blank_and_sparse_images_distinct():
    blank = Image.new("RGB", (256, 256), "white")
    assert assess_image(blank, (256, 256)).limited_visibility
    ImageDraw.Draw(blank).line((10, 20, 200, 190), fill="black", width=3)
    quality = assess_image(blank, (1500, 2000))
    assert not quality.limited_visibility
    assert (quality.width, quality.height) == (1500, 2000)
    directions = research_line_texture(blank)
    assert directions["validation_status"] == "experimental" and sum(directions["orientations_0_to_180"]) > 0


def test_palette_proportions_are_deterministic():
    image = Image.new("RGB", (200, 200), "#cc5020")
    image.paste("#00aa88", (0, 0, 50, 200))
    first = palette(image)
    assert first == palette(image)
    swatches, remaining = first
    assert [(s.hex, s.proportion) for s in swatches] == [("#cc5020", .75), ("#00aa88", .25)]
    assert remaining == 0


def test_candidate_accepts_only_verified_numerical_head(tmp_path):
    classes = ["gond", "madhubani", "pattachitra", "warli"]
    raw = json.dumps({"classes": classes, "coefficients": [[0.0] * 512] * 4, "intercepts": [0, 0, 0, 0]}).encode()
    head = tmp_path / "head.json"
    head.write_bytes(raw)
    manifest = {"id": CANDIDATE_ID, "version": "1.0.0", "format": "linear-softmax-json-v1",
                "preprocessing": "pillow-exif-rgb-native-hf-v1", "classes": classes,
                "encoder": {"model": "openai/clip-vit-base-patch32"}, "sha256": hashlib.sha256(raw).hexdigest()}
    (tmp_path / "manifest.json").write_text(json.dumps(manifest))
    assert Candidate(tmp_path).predict(np.zeros(512)) == dict.fromkeys(classes, .25)
    head.write_bytes(raw + b" ")
    with pytest.raises(ValueError, match="integrity"):
        Candidate(tmp_path)


def test_reference_index_filters_and_has_attributions():
    index = ReferenceIndex()
    vector = index.vectors[0]
    warli = index.matches(vector, "warli")
    assert warli[0].licence_url.startswith("https://") and warli[0].artist is None
    assert not index.matches(vector, "pottery")
    assert all(r.art_form == "gond" for r in index.matches(vector, "gond"))


def test_evidence_rejects_validation_mismatch():
    with pytest.raises(ValidationError):
        Evidence(feature_id="motif", category="feature", observation="Motif",
                 method="unreviewed", evidence_type="experimental_observation",
                 validation_status="practitioner_validated", limitations=["No ground truth"])


def test_advanced_quality_fallback_coach_and_deletion(settings):
    settings.vision_advanced_feedback = True
    with TestClient(create_app(settings, load_model=False)) as owner, TestClient(create_app(settings, load_model=False)) as stranger:
        result = post_image(owner, sample_bytes("sample-warli.jpg"), user_note="Make the spaces even")
        assert result.status_code == 200
        record = result.json()
        advanced = AdvancedReport.model_validate(record["advanced_analysis"])
        assert advanced.state == "assessment_unavailable" and advanced.palette
        url = f"/api/analysis/{record['id']}"
        assert owner.get(url).json() == record
        assert stranger.get(url).status_code == stranger.delete(url).status_code == 404
        answer = owner.post("/api/chat", json={"message": "What does the palette show?", "analysis_id": record["id"],
                                              "allow_external": True}).json()
        assert advanced.palette[0].hex in answer["response"] and answer["provider"] == "local"
        current = post_image(owner, sample_bytes("sample-warli.jpg"), user_note="Try a second layout").json()
        reply = owner.post("/api/chat", json={"message": "Compare with my previous practice", "analysis_id": current["id"],
                                             "previous_analysis_id": record["id"]}).json()
        assert "largest sampled colour" in reply["response"]
        limited = post_image(owner, sample_bytes("junk-blank.jpg")).json()["advanced_analysis"]
        assert limited["state"] == "insufficient_visibility"
        assert not limited["palette"] and limited["quality"]["guidance"]
        assert owner.delete(url).status_code == 204
        assert owner.get(url).status_code == owner.get(record["image_url"]).status_code == 404


def test_default_and_review_are_separate(settings, service, monkeypatch):
    def missing_candidate():
        raise FileNotFoundError

    monkeypatch.setattr("backend.vision.registry.Candidate", missing_candidate)
    settings.vision_model_mode = "review"
    settings.vision_review_token = "temporary-test-token-000000000"
    with TestClient(create_app(settings, service=service)) as client:
        headers = {"Authorization": f"Bearer {settings.vision_review_token}"}
        assert client.get("/api/models/status").json()["active"] == "legacy"
        assert "mode" not in client.get("/api/models/status").json()
        assert client.post("/api/models/review/warli").status_code == 404
        assert client.post("/api/models/review/learner-upload", headers=headers).status_code == 404
        result = client.post("/api/models/review/warli", headers=headers).json()
        assert result["legacy"]["prediction"] == "warli" and result["candidate"]["state"] == "unavailable"
        assert "line_texture" in result["experimental"]
        assert not list(settings.upload_dir.glob("*.jpg"))
        report = post_image(client, sample_bytes("sample-warli.jpg")).json()
        assert "advanced_analysis" not in report


def test_shadow_fixture_and_production_lock(settings, service):
    settings.vision_shadow = True
    settings.vision_review_token = "temporary-test-token-000000000"
    headers = {"Authorization": f"Bearer {settings.vision_review_token}"}
    with TestClient(create_app(settings, service=service)) as client:
        result = client.post("/api/models/review/warli", headers=headers).json()
        assert result["mode"] == "shadow" and "experimental" not in result
    settings.production = settings.cookie_secure = True
    settings.session_secret = "temporary-production-test-secret-0123456789"
    with TestClient(create_app(settings, service=service), base_url="https://testserver") as client:
        assert client.post("/api/models/review/warli", headers=headers).status_code == 404


def test_chunked_multipart_request_cannot_exceed_limit(settings, client_no_model):
    boundary = "assessment-test"
    header = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; "
              "filename=\"file.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n").encode()
    end = f"\r\n--{boundary}--\r\n".encode()

    def content():
        yield header
        for _ in range(settings.max_upload_mb + 2):
            yield b"x" * (1024 * 1024)
        yield end

    result = client_no_model.post("/api/analyze", headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
                                  content=content())
    assert result.status_code in {400, 413}
    assert "size" in result.json()["error"]["message"]
    assert not list(settings.upload_dir.glob("*.jpg"))
