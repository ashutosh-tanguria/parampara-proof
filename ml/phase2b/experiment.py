"""Fit fixed research heads on the frozen pilot train partition and evaluate frozen cohorts."""
import argparse
import resource
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

import numpy as np
from PIL import Image
from scipy.special import softmax
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, precision_recall_curve, roc_auc_score, roc_curve
from threadpoolctl import threadpool_limits

from ml.phase2a.dataset import CLASSES, check_split, digest, dump, read
from ml.phase2a.experiment import create_encoder, metrics, normalize, open_rgb, probability_metrics, temperature_fit
from ml.phase2b.dataset import MANIFESTS, ML, RAW, SPLIT

PILOT = ML / "datasets/splits/pilot-grouped-v1.json"
PILOT_RAW = ML / "datasets/raw/commons-v1"
CONFIG = ML / "configs/pilot.json"
CANDIDATE = ML / "phase2b/candidates/clip-logistic-pilot-v1"


def curves(positive, negative, validation, limits=None):
    """Score inlier acceptance. Operating point is a development quantile or a frozen legacy threshold."""
    y = np.r_[np.ones(len(positive)), np.zeros(len(negative))]
    scores = np.r_[positive, negative]
    fpr, tpr, _ = roc_curve(y, scores)
    precision, recall, _ = precision_recall_curve(y, scores)
    threshold = float(np.quantile(validation, .10, method="lower")) if limits is None else limits
    return {
        "positive": len(positive), "negative": len(negative), "experimental_threshold": threshold,
        "auroc": roc_auc_score(y, scores), "auprc_positive": average_precision_score(y, scores),
        "positive_accepted": int(np.sum(positive >= threshold)),
        "negative_accepted": int(np.sum(negative >= threshold)),
        "roc": [fpr.tolist(), tpr.tolist()], "pr": [recall.tolist(), precision.tolist()],
    }


def risk_coverage(y, probs):
    order = np.argsort(-probs.max(axis=1), kind="stable")
    incorrect = (y != np.asarray(CLASSES)[probs.argmax(axis=1)])[order]
    distinct = np.r_[np.diff(probs.max(axis=1)[order]) != 0, True]
    indices = np.arange(1, len(y) + 1)[distinct]
    return {"coverage": (indices / len(y)).tolist(),
            "risk": (np.cumsum(incorrect)[distinct] / indices).tolist()}


def research(args):
    if args.package and (args.encoder != "clip" or CANDIDATE.exists()):
        raise ValueError("Packaging requires CLIP and a new candidate version directory.")
    split = read(PILOT)
    museum = read(SPLIT)
    pilot = read(MANIFESTS / "pilot-cleaned-v1.json")
    check_split(split, pilot["rows"], pilot["near_pairs"])
    config = read(CONFIG)
    encoder, timings = create_encoder(args, config)
    rows = split["rows"]
    train, val, test = (np.array([r["split"] == k for r in rows]) for k in ("train", "validation", "test"))
    y = np.array([r["art_form"] for r in rows])
    x = encoder.files(rows, PILOT_RAW, config["batch_size"])
    museum_x = encoder.files(museum["rows"], RAW, config["batch_size"])
    museum_y = np.array([r["art_form"] for r in museum["rows"]])
    supported = np.isin(museum_y, CLASSES)
    prototypes = normalize([x[train & (y == c)].mean(axis=0) for c in CLASSES])
    sim = x @ prototypes.T
    baselines = {}
    start = perf_counter()
    with threadpool_limits(limits=config["threads"]):
        model = LogisticRegression(C=10, class_weight="balanced", max_iter=3000).fit(x[train], y[train])
    fit_ms = (perf_counter() - start) * 1000
    probs = model.predict_proba(x)
    for name, pred, museum_pred in (
        ("fixed_logistic", model.predict(x), model.predict(museum_x)),
        ("cosine_prototype", np.array(CLASSES)[sim.argmax(1)], np.array(CLASSES)[(museum_x @ prototypes.T).argmax(1)]),
    ):
        baselines[name] = {part: metrics(y[mask], pred[mask], probs[mask] if name == "fixed_logistic" else None)
                           for part, mask in (("validation", val), ("test", test))}
        labels = museum_y[supported]
        predictions = museum_pred[supported]
        baselines[name]["museum_madhubani_only"] = {
            "n": len(labels), "correct": int(np.sum(labels == predictions)),
            "prediction_counts": dict(Counter(predictions)),
        }

    temperature = temperature_fit(y[val], probs[val])
    calibrated = softmax(np.log(np.clip(probs[test], 1e-12, 1)) / temperature, axis=1)
    confidence = {
        "status": "exploratory; fitted only on 18 pilot validation images",
        "temperature": temperature,
        "raw_test": probability_metrics(y[test], probs[test]),
        "temperature_test": probability_metrics(y[test], calibrated),
        "risk_coverage": risk_coverage(y[test], probs[test]),
        "examples": [{"image_id": r["image_id"], "true": label, "prediction": pred,
                      "max_probability": float(p.max()), "entropy_nats": float(-p @ np.log(np.clip(p, 1e-12, 1))),
                      "margin": float(np.sort(p)[-1] - np.sort(p)[-2])}
                     for r, label, pred, p in zip([r for r, use in zip(rows, test) if use], y[test],
                                                 model.predict(x[test]), probs[test])],
    }
    negatives = [r for r in pilot["rows"]
                 if r.get("diagnostic_domain") in {"unsupported_artwork", "non_artwork"}
                 and r["review_status"] in {"accepted", "incorrect_label"}]
    ood = {}
    negative_x = encoder.files(negatives, PILOT_RAW, config["batch_size"])
    neg_domains = np.array([r["diagnostic_domain"] for r in negatives])

    def score_methods(a):
        p = model.predict_proba(a)
        return {"max_probability": p.max(axis=1), "prototype_cosine": (a @ prototypes.T).max(axis=1),
                "inverse_entropy": 1 + (p * np.log(np.clip(p, 1e-12, 1))).sum(axis=1) / np.log(len(CLASSES))}
    development, pilot_scores, negative_scores, museum_scores = map(score_methods, (x[val], x[test], negative_x, museum_x))
    if args.encoder == "clip":
        from backend.model_service import ARTWORK_THRESHOLD, GUARD_ART_PROMPTS, GUARD_OTHER_PROMPTS
        guard_text = encoder.texts(GUARD_ART_PROMPTS + GUARD_OTHER_PROMPTS)
        for a, target in ((x[val], development), (x[test], pilot_scores), (negative_x, negative_scores),
                          (museum_x, museum_scores)):
            target["legacy_artwork_prompt"] = softmax(100 * a @ guard_text.T, axis=1)[:, :len(GUARD_ART_PROMPTS)].sum(1)
    for domain, label in (("unsupported_artwork", "unsupported"), ("non_artwork", "non_artwork")):
        ood[domain] = {}
        for name in development:
            fixed_threshold = ARTWORK_THRESHOLD if name == "legacy_artwork_prompt" else None
            # For artwork-versus-non-artwork, unsupported paintings are also inliers.
            # For supported-style OOD, only the four supported categories are inliers.
            pilot_positive = pilot_scores[name]
            museum_positive = museum_scores[name][supported]
            if domain == "non_artwork":
                pilot_positive = np.r_[pilot_positive, negative_scores[name][neg_domains == "unsupported_artwork"]]
                museum_positive = np.r_[museum_positive, museum_scores[name][museum_y == "unsupported"]]
            ood[domain][name] = {
                "pilot": curves(pilot_positive, negative_scores[name][neg_domains == domain], development[name], fixed_threshold),
                "museum": curves(museum_positive, museum_scores[name][museum_y == label], development[name], fixed_threshold),
                "pilot_supported_rejected": int(np.sum(pilot_scores[name] < (
                    fixed_threshold if fixed_threshold is not None else np.quantile(development[name], .10, method="lower")))),
            }

    test_rows = [r for r, use in zip(rows, test) if use]
    stress = {}
    if not args.skip_stress:
        for name, operation in {
            "short_edge_96": lambda im: im.resize(tuple(round(n * 96 / min(im.size)) for n in im.size), Image.Resampling.LANCZOS),
            "rotation_12deg": lambda im: im.rotate(12, resample=Image.Resampling.BICUBIC, fillcolor=(235, 229, 223)),
        }.items():
            altered = np.vstack([encoder.images([operation(open_rgb(PILOT_RAW / r["file"]))
                                                 for r in test_rows[i:i+config["batch_size"]]])
                                 for i in range(0, len(test_rows), config["batch_size"])])
            pred = model.predict(altered)
            result = metrics(y[test], pred)
            stress[name] = result | {"accuracy_delta": result["accuracy"] - baselines["fixed_logistic"]["test"]["accuracy"],
                                     "changed_predictions": int(np.sum(pred != model.predict(x[test])))}

    output = {
        "encoder": encoder.identity, "cache_key": encoder.key, "dataset": split["dataset_version"],
        "split_sha256": digest(PILOT), "museum_split_sha256": digest(SPLIT), "fit_ms": fit_ms,
        "runtime": timings | {"cache_hits": encoder.hits, "peak_rss_mib": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024},
        "models": baselines, "confidence": confidence, "ood": ood, "stress": stress,
        "limitations": ["Frozen pilot is previously observed", "Museum diagnostics cover one supported class and one collection",
                        "Negative scores are exploratory and have no approved operating point"],
    }
    dump(args.output, output)
    if args.package:
        CANDIDATE.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=CANDIDATE.parent) as temporary:
            staging = Path(temporary) / "candidate"
            head = staging / "head.json"
            dump(head, {"classes": list(model.classes_), "coefficients": model.coef_.tolist(), "intercepts": model.intercept_.tolist()})
            manifest = {
                "id": "clip-logistic-pilot-v1", "version": "1.0.0", "format": "linear-softmax-json-v1",
                "encoder": encoder.spec, "encoder_file_sha256": encoder.identity["file_sha256"],
                "preprocessing": encoder.identity["preprocess"], "classifier": model.get_params(),
                "classes": list(CLASSES), "dataset": split["dataset_version"], "split": split["split_version"],
                "training_seed": config["seed"], "packages": encoder.identity["packages"],
                "training_timestamp": datetime.now(timezone.utc).isoformat(),
                "pilot_test": baselines["fixed_logistic"]["test"], "calibration": "research only; raw scores served",
                "ood": "research only; no decision threshold served", "sha256": digest(head),
                "licences": {"encoder": "MIT (OpenAI CLIP)", "training_images": "mixed item-level licences; research only pending review"},
                "limitations": output["limitations"] + ["Zero consented beginner examples; no promotion"],
            }
            dump(staging / "manifest.json", manifest)
            staging.rename(CANDIDATE)
    print(args.output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--encoder", choices=("clip", "dinov2"), required=True)
    parser.add_argument("--encoder-dir", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--device", default="cpu")
    parser.add_argument("--network-weights", action="store_true")
    parser.add_argument("--skip-stress", action="store_true")
    parser.add_argument("--package", action="store_true")
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Choose a new result path.")
    research(args)
