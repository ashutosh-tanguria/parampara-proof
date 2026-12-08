"""Lightweight independent evaluation comparing V1 (legacy) and V4 (experimental) on unseen artworks.

Usage:
    .venv/bin/python scripts/evaluate_v4.py --dataset-dir path/to/unseen_artworks
    .venv/bin/python scripts/evaluate_v4.py --manifest path/to/unseen.csv [--ood-dir path/to/ood] [--out report.json]

Expected directory layout: <dataset-dir>/<class_name>/*.{jpg,jpeg,png,webp}
Expected CSV columns: file_path (or path), art_form (or label)
"""
import argparse
import csv
import hashlib
import json
import statistics
import sys
from pathlib import Path
from time import perf_counter

import numpy as np
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.config import load_settings  # noqa: E402
from backend.model_service import ARTWORK_THRESHOLD, EXPECTED_CLASSES, Knowledge, ModelService  # noqa: E402
from backend.uploads import decode_image, downscale  # noqa: E402
from backend.vision.v4 import V4Head  # noqa: E402

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def _file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _known_v4_hashes(v4_dir: Path) -> set[str]:
    manifest = v4_dir / "split_manifest.csv"
    if not manifest.is_file():
        return set()
    known: set[str] = set()
    with open(manifest, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            for key in ("sha256", "original_sha256"):
                val = (row.get(key) or "").strip().lower()
                if val:
                    known.add(val)
    return known


def _collect_items(dataset_dir: Path | None, manifest_path: Path | None) -> list[tuple[Path, str]]:
    items: list[tuple[Path, str]] = []
    if dataset_dir is not None:
        for cls in EXPECTED_CLASSES:
            cls_dir = dataset_dir / cls
            if not cls_dir.is_dir():
                continue
            for p in sorted(cls_dir.rglob("*")):
                if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                    items.append((p, cls))
    if manifest_path is not None:
        base = manifest_path.parent
        with open(manifest_path, encoding="utf-8") as f:
            for row in csv.DictReader(f):
                raw_path = (row.get("file_path") or row.get("path") or "").strip()
                label = (row.get("art_form") or row.get("label") or "").strip().lower()
                if not raw_path or label not in EXPECTED_CLASSES:
                    continue
                p = Path(raw_path)
                if not p.is_absolute():
                    p = base / p
                if p.is_file():
                    items.append((p, label))
    return items


def _calibration_metrics(y_true: list[str], probs_list: list[np.ndarray]) -> dict:
    idx_map = {c: i for i, c in enumerate(EXPECTED_CLASSES)}
    probs = np.vstack(probs_list)
    y_idx = np.array([idx_map[y] for y in y_true])
    one_hot = np.eye(len(EXPECTED_CLASSES))[y_idx]
    brier = float(np.mean(np.sum((probs - one_hot) ** 2, axis=1)))
    p_true = np.clip(probs[np.arange(len(y_idx)), y_idx], 1e-12, 1.0)
    nll = float(-np.mean(np.log(p_true)))
    return {"brier_score": round(brier, 4), "log_loss": round(nll, 4)}


def _evaluate_model(name: str, y_true: list[str], preds: list[str], probs_list: list[np.ndarray]) -> dict:
    macro_f1 = float(f1_score(y_true, preds, labels=EXPECTED_CLASSES, average="macro", zero_division=0))
    per_class = classification_report(y_true, preds, labels=EXPECTED_CLASSES, output_dict=True, zero_division=0)
    weakest_f1 = min(per_class[c]["f1-score"] for c in EXPECTED_CLASSES)
    return {
        "model": name,
        "n": len(y_true),
        "accuracy": round(float(accuracy_score(y_true, preds)), 4),
        "macro_f1": round(macro_f1, 4),
        "weakest_class_f1": round(float(weakest_f1), 4),
        "calibration": _calibration_metrics(y_true, probs_list),
        "per_class": {
            c: {
                "precision": round(float(per_class[c]["precision"]), 4),
                "recall": round(float(per_class[c]["recall"]), 4),
                "f1": round(float(per_class[c]["f1-score"]), 4),
                "support": int(per_class[c]["support"]),
            }
            for c in EXPECTED_CLASSES
        },
        "confusion_matrix": confusion_matrix(y_true, preds, labels=EXPECTED_CLASSES).tolist(),
    }


def evaluate_unseen(
    items: list[tuple[Path, str]],
    svc: ModelService,
    v4: V4Head,
    *,
    known_hashes: set[str] | None = None,
    ood_paths: list[Path] | None = None,
    max_bytes: int = 10 * 1024 * 1024,
    max_pixels: int = 40_000_000,
) -> dict:
    """Run shared-encoder V1 vs V4 comparison on genuinely unseen images without bulk saving embeddings."""
    if not v4.compatible_with(svc.embedding_identity()):
        raise RuntimeError("V4 head is incompatible with the loaded CLIP encoder")

    known_hashes = known_hashes or set()
    y_true: list[str] = []
    v1_preds, v4_preds = [], []
    v1_probs_all, v4_probs_all = [], []
    guard_blocked, skipped_overlap = 0, 0
    clip_ms, v1_ms, v4_ms = [], [], []

    for path, label in items:
        if known_hashes and _file_sha256(path) in known_hashes:
            skipped_overlap += 1
            continue
        im = downscale(decode_image(path.read_bytes(), max_bytes, max_pixels))
        t0 = perf_counter()
        emb = svc.embed(im)
        clip_ms.append((perf_counter() - t0) * 1000)

        if svc.artwork_probability(emb) < ARTWORK_THRESHOLD:
            guard_blocked += 1

        t1 = perf_counter()
        p1 = svc.clf.predict_proba([emb])[0]
        v1_ms.append((perf_counter() - t1) * 1000)

        t2 = perf_counter()
        p4 = v4.predict_proba(emb)
        v4_ms.append((perf_counter() - t2) * 1000)

        y_true.append(label)
        v1_probs_all.append(np.asarray(p1, dtype=np.float64))
        v4_probs_all.append(p4)
        v1_preds.append(EXPECTED_CLASSES[int(np.argmax(p1))])
        v4_preds.append(EXPECTED_CLASSES[int(np.argmax(p4))])

    if not y_true:
        raise RuntimeError(f"No unseen samples left to evaluate (skipped_overlap={skipped_overlap})")

    ood_summary = None
    if ood_paths:
        ood_blocked, ood_v1_max, ood_v4_max = 0, [], []
        for path in ood_paths:
            im = downscale(decode_image(path.read_bytes(), max_bytes, max_pixels))
            emb = svc.embed(im)
            if svc.artwork_probability(emb) < ARTWORK_THRESHOLD:
                ood_blocked += 1
            ood_v1_max.append(float(np.max(svc.clf.predict_proba([emb])[0])))
            ood_v4_max.append(float(np.max(v4.predict_proba(emb))))
        ood_summary = {
            "n": len(ood_paths),
            "guard_blocked": ood_blocked,
            "v1_mean_max_prob": round(float(statistics.mean(ood_v1_max)), 4),
            "v4_mean_max_prob": round(float(statistics.mean(ood_v4_max)), 4),
        }

    agreement = sum(a == b for a, b in zip(v1_preds, v4_preds)) / len(y_true)
    return {
        "dataset": {
            "evaluated": len(y_true),
            "skipped_v4_overlap": skipped_overlap,
            "guard_blocked_on_art": guard_blocked,
            "classes": EXPECTED_CLASSES,
        },
        "v1": _evaluate_model("v1_legacy", y_true, v1_preds, v1_probs_all),
        "v4": _evaluate_model("v4_experimental", y_true, v4_preds, v4_probs_all),
        "agreement": round(float(agreement), 4),
        "latency_ms": {
            "clip_median": round(float(statistics.median(clip_ms)), 2),
            "v1_head_median": round(float(statistics.median(v1_ms)), 4),
            "v4_head_median": round(float(statistics.median(v4_ms)), 4),
        },
        "ood": ood_summary,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Independent evaluation comparing V1 and V4 on unseen artworks.")
    ap.add_argument("--dataset-dir", type=Path, default=None, help="Directory with <class>/<image> folders")
    ap.add_argument("--manifest", type=Path, default=None, help="CSV manifest with file_path and art_form columns")
    ap.add_argument("--ood-dir", type=Path, default=None, help="Optional directory of OOD/non-artwork images")
    ap.add_argument("--v4-dir", type=Path, default=None, help="Override V4 artifacts directory")
    ap.add_argument("--out", type=Path, default=None, help="Optional output JSON report path")
    ap.add_argument("--allow-overlap", action="store_true", help="Do not skip images matching V4 split_manifest.csv hashes")
    args = ap.parse_args()

    if args.dataset_dir is None and args.manifest is None:
        ap.error("Provide --dataset-dir and/or --manifest pointing to genuinely unseen artworks.")

    items = _collect_items(args.dataset_dir, args.manifest)
    if not items:
        print("No valid images found.", file=sys.stderr)
        return 1

    settings = load_settings()
    v4_dir = args.v4_dir or settings.v4_artifact_dir
    v4 = V4Head(v4_dir)
    svc = ModelService(settings.model_dir, Knowledge(settings.model_dir))
    svc.load_clip()

    ood_paths = []
    if args.ood_dir and args.ood_dir.is_dir():
        ood_paths = sorted(p for p in args.ood_dir.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXTS)

    known = set() if args.allow_overlap else _known_v4_hashes(v4_dir)
    report = evaluate_unseen(
        items,
        svc,
        v4,
        known_hashes=known,
        ood_paths=ood_paths,
        max_bytes=settings.max_upload_bytes,
        max_pixels=settings.max_pixels,
    )
    output = json.dumps(report, indent=2)
    print(output)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(output + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
