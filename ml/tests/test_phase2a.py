import csv
import io
import json
from pathlib import Path
from types import SimpleNamespace

import joblib
import numpy as np
import pytest
from PIL import Image
from pydantic import ValidationError

from ml.phase2a import commons
from ml.phase2a import dataset as d
from ml.phase2a.annotations import Evidence, FeatureObservation
from ml.phase2a.experiment import classifier_candidates, load_vector, metrics, normalize, predict, temperature_fit


def images(tmp_path):
    for name in ("sample-a.jpg", "sample-b.jpg"):
        Image.new("RGB", (200, 220), "tan").save(tmp_path / name)
    out = []
    for idx, name in enumerate(("sample-a.jpg", "sample-b.jpg")):
        out.append(d.inspect_image(tmp_path / name) | {
            "image_id": name[:-4], "file": name, "art_form": "warli", "domain": "unreviewed",
            "source_url": "https://example.org/object", "original_file_url": "https://example.org/file",
            "licence": "cc0", "licence_url": "https://creativecommons.org/publicdomain/zero/1.0/",
            "source_collection": "fixture", "attribution": "Fixture source", "download_status": "downloaded",
            "downloaded_at": "2026-12-08T00:00:00Z",
        })
    return out


def test_manifest_required_provenance_and_safe_paths(tmp_path):
    row = images(tmp_path)[0]
    d.ManifestRow.model_validate(row)
    for field in ("attribution", "source_url", "licence", "licence_url", "original_file_url", "sha256"):
        with pytest.raises(ValidationError):
            d.ManifestRow.model_validate({k: v for k, v in row.items() if k != field})
    with pytest.raises(ValidationError):
        d.ManifestRow.model_validate(row | {"file": "../outside.jpg"})


def test_decoding_missing_invalid_transparent_and_orientation(tmp_path):
    rows = images(tmp_path)
    (tmp_path / rows[1]["file"]).write_bytes(b"not an image")
    valid, rejected, _ = d.clean(rows + [rows[0] | {"image_id": "missing", "file": "missing.jpg"}], tmp_path, None)
    assert [x["image_id"] for x in valid] == ["sample-a"]
    assert {x["image_id"] for x in rejected} == {"sample-b", "missing"}
    png = tmp_path / "transparent.png"
    Image.new("RGBA", (200, 220), (10, 10, 20, 50)).save(png)
    assert "transparency" in d.inspect_image(png)["quality_flags"]
    bad_ext = tmp_path / "bad.jpg"
    bad_ext.write_bytes(png.read_bytes())
    with pytest.raises(ValueError, match="extension mismatch"):
        d.inspect_image(bad_ext)
    rotated = tmp_path / "rotated.jpg"
    exif = Image.Exif()
    exif[274] = 6
    Image.new("RGB", (200, 240), "tomato").save(rotated, exif=exif)
    facts = d.inspect_image(rotated)
    assert (facts["width"], facts["height"], facts["orientation_corrected"]) == (240, 200, True)


def test_exact_duplicate_and_cross_label_exclusion(tmp_path):
    rows = images(tmp_path)
    result, errors, _ = d.clean(rows, tmp_path, None)
    assert not errors
    assert result[1]["duplicate_of"] == result[0]["image_id"]
    assert result[1]["review_status"] == "duplicate"
    result, _, _ = d.clean([rows[0], rows[1] | {"art_form": "gond"}], tmp_path, None)
    assert {x["review_status"] for x in result} == {"requires_practitioner_review"}


def test_review_metadata_required(tmp_path):
    rows = images(tmp_path)
    review = tmp_path / "review.csv"
    with review.open("w") as f:
        writer = csv.DictWriter(f, fieldnames=d.DOSSIER_FIELDS)
        writer.writeheader()
        writer.writerow({"image_id": "sample-a", "decision": "accepted"})
    with pytest.raises(ValueError, match="series or domain"):
        d.clean(rows, tmp_path, review)


def test_grouping_and_split_integrity():
    import hashlib

    rows = [{"image_id": f"{art}-{i}", "art_form": art, "file": f"{art}-{i}.jpg",
             "review_status": "accepted", "domain": "finished_artwork", "artist": None,
             "sha256": hashlib.sha256(f"{art}-{i}".encode()).hexdigest(), "series_id": f"{art}-{i}"}
            for art in d.CLASSES for i in range(8)]
    rows[0]["artist"] = rows[1]["artist"] = "Known creator"
    rows[2]["series_id"] = rows[1]["series_id"]
    pairs = [[rows[2]["image_id"], rows[3]["image_id"], 3]]
    config = {"dataset_version": "fixture", "split_version": "fixture", "seed": 10, "folds": 3}
    split = d.make_split(rows, pairs, config)
    assert split == d.make_split(rows[::-1], pairs, config)
    assert len({r["split"] for r in split["rows"] if r["image_id"] in {x["image_id"] for x in rows[:4]}}) == 1
    bad = split | {"rows": split["rows"][:-1]}
    with pytest.raises(ValueError, match="incomplete"):
        d.check_split(bad, rows, pairs)
    bad_rows = [dict(r) for r in split["rows"]]
    bad_rows[0]["split"] = next(s for s in ("train", "validation", "test") if s != bad_rows[0]["split"])
    with pytest.raises(ValueError, match="leakage"):
        d.check_split(split | {"rows": bad_rows}, rows, pairs)


def test_near_duplicate_detection():
    a = {"image_id": "a", "sha256": "one", "perceptual_hash": "0000000000000000"}
    b = {"image_id": "b", "sha256": "two", "perceptual_hash": "0000000000000007"}
    assert list(d.near_pairs([a, b])) == [["a", "b", 3]]
    assert not list(d.near_pairs([a, b], threshold=2))


def test_restore_refuses_changed_bytes(tmp_path, monkeypatch):
    row = images(tmp_path)[0] | {"collection_status": "eligible", "legacy_deleted": False,
                                 "download_url": "https://upload.wikimedia.org/f.jpg"}
    (tmp_path / row["file"]).unlink()
    changed = io.BytesIO()
    Image.new("RGB", (200, 220), "white").save(changed, format="JPEG")
    class Response(io.BytesIO):
        headers = SimpleNamespace(get_content_type=lambda: "image/jpeg")
    monkeypatch.setattr(commons, "fetch", lambda url, consume, hosts: consume(Response(changed.getvalue())))
    output = tmp_path / "status.json"
    commons.download([row], output, tmp_path, 1, restore=True)
    assert d.read(output)[0]["download_status"] == "failed"
    assert not (tmp_path / row["file"]).exists()


def test_cache_shape_norm_and_corruption(tmp_path):
    x = normalize([[3, 4], [4, 3]])
    assert x.shape == (2, 2)
    assert np.isfinite(x).all() and np.allclose(np.linalg.norm(x, axis=1), 1)
    with pytest.raises(ValueError):
        normalize([[np.nan, 1]])
    with pytest.raises(ValueError):
        normalize([[0, 0]])
    cache = tmp_path / "row.npy"
    np.save(cache, x[0], allow_pickle=False)
    assert np.array_equal(load_vector(cache, 2), x[0])
    assert load_vector(cache, 3) is None
    cache.write_bytes(b"broken")
    assert load_vector(cache, 2) is None


def test_consistent_exif_preprocessing(tmp_path):
    from ml.phase2a.experiment import open_rgb

    rows = images(tmp_path)
    im = open_rgb(tmp_path / rows[0]["file"])
    assert im.mode == "RGB" and im.size == (200, 220)
    assert np.array_equal(np.asarray(im), np.asarray(open_rgb(tmp_path / rows[0]["file"])))


def test_head_predictions_reload_and_metrics(tmp_path):
    labels = np.array(d.CLASSES * 3)
    x = np.vstack([np.eye(4)] * 3)
    model = classifier_candidates(42, len(x))["logistic_reconstruction"][0].fit(x, labels)
    pred, probs = predict(model, x)
    assert pred.shape == (12,) and probs.shape == (12, 4)
    assert np.allclose(probs.sum(1), 1)
    assert metrics(labels, pred, probs)["macro_f1"] == 1
    assert .25 <= temperature_fit(labels, probs) <= 6
    path = tmp_path / "experimental.joblib"
    joblib.dump(model, path)
    assert np.array_equal(predict(joblib.load(path), x)[0], pred)
    json.dumps(metrics(labels, pred, probs), allow_nan=False)


def test_feature_applicability_and_unknown_feature():
    assert FeatureObservation(art_form="warli", feature_id="linework").status == "not_reviewed"
    with pytest.raises(ValidationError):
        FeatureObservation(art_form="warli", feature_id="unlisted")
    with pytest.raises(ValidationError):
        FeatureObservation(art_form="gond", feature_id="pattern_fill_marks", status="absent")
    assert FeatureObservation(art_form="gond", feature_id="pattern_fill_marks",
                              status="absent", applicability="optional").status == "absent"


def test_evidence_rejects_unvalidated_regions_and_scores():
    value = {"art_form": "warli", "feature_id": "linework", "applicability": "applicable",
             "status": "present", "artwork_id": "example", "producer_type": "model_observation",
             "method": "research_clip", "method_version": "v1", "calibration_status": "not_validated",
             "limitations": ["Feature-level labels pending"]}
    assert Evidence.model_validate(value).score is None
    with pytest.raises(ValidationError):
        Evidence.model_validate(value | {"score": .9})
    with pytest.raises(ValidationError):
        Evidence.model_validate(value | {"regions": [{"x_min": .1, "x_max": .5, "y_min": .1, "y_max": .5}]})


def test_research_isolation_against_frozen_record():
    path = Path(d.ROOT / "docs/ml/PRODUCTION_MODEL_CHECKSUMS.json")
    record = d.read(path)
    assert all(d.digest(d.ROOT / name) == row["before_sha256"] for name, row in record.items())
