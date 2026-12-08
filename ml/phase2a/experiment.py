"""Reproducible frozen encoder experiments; every trained artifact stays under ml/artifacts."""
import hashlib
import importlib.metadata
import json
import platform
import resource
import statistics
import time
from io import BytesIO
from pathlib import Path
from tempfile import NamedTemporaryFile

import joblib
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from scipy.optimize import minimize_scalar
from scipy.special import softmax
from sklearn.base import clone
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    balanced_accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    log_loss,
    roc_auc_score,
    roc_curve,
)
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.svm import SVC, LinearSVC
from threadpoolctl import threadpool_limits

from .dataset import CLASSES, ROOT, digest, dump

ML = ROOT / "ml"
BACKEND = ROOT / "backend"


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


def packages():
    return {name: importlib.metadata.version(name) for name in
            ("torch", "transformers", "numpy", "scikit-learn", "scipy", "pillow", "joblib")}


def hardware():
    cpu = platform.processor()
    if Path("/proc/cpuinfo").exists():
        cpu = next((s.split(":", 1)[1].strip() for s in Path("/proc/cpuinfo").read_text().splitlines()
                    if s.startswith("model name")), cpu)
    return {"platform": platform.platform(), "cpu": cpu, "python": platform.python_version()}


def normalize(values):
    a = np.asarray(values, dtype=np.float32)
    norms = np.linalg.norm(a, axis=-1, keepdims=True)
    if not np.isfinite(a).all() or not np.isfinite(norms).all() or np.any(norms == 0):
        raise ValueError("Invalid embedding values")
    return a / norms


class Encoder:
    def __init__(self, args, cfg):
        import torch
        from huggingface_hub import snapshot_download
        from transformers import AutoImageProcessor, CLIPModel, CLIPProcessor, Dinov2Model, Siglip2VisionModel

        self.torch = torch
        torch.set_num_threads(cfg["threads"])
        self.device = args.device
        self.name = args.encoder
        self.spec = cfg["encoders"][self.name]
        start = time.perf_counter()
        if args.encoder_dir:
            path = args.encoder_dir
        else:
            suffix = "*.bin" if self.name == "clip" else "*.safetensors"
            path = Path(snapshot_download(self.spec["model"], revision=self.spec["revision"],
                        allow_patterns=["*.json", "merges.txt", suffix], local_files_only=not args.network_weights))
        files = sorted(p for p in path.iterdir() if p.is_file() and
                       (p.suffix in {".safetensors", ".bin", ".json"} or p.name == "merges.txt"))
        weights = next((p for p in files if p.suffix == (".bin" if self.name == "clip" else ".safetensors")), None)
        if weights is None:
            raise ValueError(f"Expected checkpoint weights in {path}")
        if self.name == "clip" and args.encoder_dir:
            raise ValueError("Use the pinned Hugging Face cache for the production-compatible CLIP run.")
        self.identity = self.spec | {"file_sha256": {p.name: digest(p) for p in files},
                                     "weight_bytes": weights.stat().st_size, "device": self.device,
                                     "packages": packages(), "preprocess": "pillow-exif-rgb-native-hf-v1"}
        self.key = fingerprint(self.identity)[:24]
        opts = {"local_files_only": True}
        if self.name == "clip":
            self.processor = CLIPProcessor.from_pretrained(path, use_fast=False, **opts)
            self.model = CLIPModel.from_pretrained(path, use_safetensors=False, **opts)
        else:
            model_type = {"dinov2": Dinov2Model, "siglip2": Siglip2VisionModel}[self.name]
            self.processor = AutoImageProcessor.from_pretrained(path, use_fast=False, **opts)
            self.model = model_type.from_pretrained(path, use_safetensors=True, **opts)
        self.model = self.model.eval().to(self.device)
        self.load_ms = (time.perf_counter() - start) * 1000
        self.cache = ML / "embeddings" / self.key
        self.cache.mkdir(parents=True, exist_ok=True)
        self.timings = []
        self.hits = 0

    def images(self, images):
        start = time.perf_counter()
        with self.torch.inference_mode():
            inputs = self.processor(images=images, return_tensors="pt").to(self.device)
            if self.name == "clip":
                output = self.model.get_image_features(**inputs)
                values = output if self.torch.is_tensor(output) else output.pooler_output
            elif self.name == "dinov2":
                values = self.model(**inputs).last_hidden_state[:, 0]
            else:
                values = self.model(**inputs).pooler_output
            vec = normalize(values.cpu().numpy())
        self.timings.append((time.perf_counter() - start) * 1000 / len(images))
        if vec.shape != (len(images), self.spec["dimensions"]):
            raise ValueError(f"Unexpected embedding shape: {vec.shape}")
        return vec

    def texts(self, texts):
        with self.torch.inference_mode():
            inputs = self.processor(text=texts, return_tensors="pt", padding=True, truncation=True).to(self.device)
            output = self.model.get_text_features(**inputs)
            values = output if self.torch.is_tensor(output) else output.pooler_output
            return normalize(values.cpu().numpy())

    def files(self, rows, raw, batch_size):
        results, pending = {}, []
        for row in rows:
            ident, sha = row["image_id"], row["sha256"]
            path = raw / row["file"]
            if digest(path) != sha:
                raise ValueError(f"Source bytes changed: {ident}")
            cache = self.cache / f"{sha}.npy"
            vector = load_vector(cache, self.spec["dimensions"])
            if vector is not None:
                self.hits += 1
                results[ident] = vector
            else:
                pending.append((ident, path, cache))
        for start in range(0, len(pending), batch_size):
            batch = pending[start:start + batch_size]
            vectors = self.images([open_rgb(path) for _, path, _ in batch])
            for (ident, _, cache), vector in zip(batch, vectors):
                results[ident] = vector
                with NamedTemporaryFile(dir=self.cache, delete=False) as f:
                    temp = Path(f.name)
                    try:
                        np.save(f, vector, allow_pickle=False)
                        f.flush()
                        temp.replace(cache)
                    finally:
                        temp.unlink(missing_ok=True)
        return np.asarray([results[r["image_id"]] for r in rows])


def load_vector(path, dimensions):
    try:
        vector = np.load(path, allow_pickle=False)
        if vector.shape == (dimensions,) and np.isfinite(vector).all() and np.isclose(np.linalg.norm(vector), 1, atol=1e-5):
            return vector
    except (OSError, ValueError, EOFError):
        pass
    return None


def open_rgb(path):
    with Image.open(path, formats=["JPEG", "PNG", "WEBP"]) as image:
        if image.width * image.height > 24_000_000:
            raise ValueError("Image exceeds pixel limit")
        return ImageOps.exif_transpose(image).convert("RGB")


def create_encoder(args, config):
    encoder = Encoder(args, config)
    im = Image.new("RGB", (224, 224), (128, 128, 128))
    encoder.images([im])
    cold_ms = encoder.timings[-1]
    timings = []
    for _ in range(5):
        encoder.images([im])
        timings.append(encoder.timings[-1])
    encoder.timings.clear()
    return encoder, {"load_and_hash_ms": encoder.load_ms, "image_first_ms": cold_ms,
                     "warm_processor_plus_encoder_ms_median": statistics.median(timings),
                     "warm_batch_size": 1, "warm_repeats": len(timings)}


def classifier_candidates(seed, samples):
    return {
        "majority": [DummyClassifier(strategy="most_frequent")],
        "logistic_reconstruction": [LogisticRegression(C=10, class_weight="balanced", max_iter=3000)],
        "logistic_tuned": [LogisticRegression(C=c, class_weight="balanced", max_iter=3000) for c in (.1, 1, 10)],
        "linear_svm": [LinearSVC(C=c, class_weight="balanced", random_state=seed) for c in (.1, 1, 10)],
        "rbf_svm": [SVC(C=c, class_weight="balanced") for c in (.1, 1, 10)],
        "knn": [KNeighborsClassifier(n_neighbors=k, metric="cosine", weights="distance") for k in (1, 3, 5) if k <= samples],
        "small_mlp": [MLPClassifier(hidden_layer_sizes=(32,), alpha=a, max_iter=450,
                                    solver="lbfgs", random_state=seed) for a in (.01, .1)],
    }


def metrics(y, pred, probs=None):
    report = classification_report(y, pred, labels=CLASSES, output_dict=True, zero_division=0)
    result = {"n": len(y), "accuracy": accuracy_score(y, pred), "balanced_accuracy": balanced_accuracy_score(y, pred),
              "macro_f1": report["macro avg"]["f1-score"], "weighted_f1": report["weighted avg"]["f1-score"],
              "per_class": {label: report[label] for label in CLASSES},
              "confusion_matrix": confusion_matrix(y, pred, labels=CLASSES).tolist()}
    if probs is not None:
        result["probability_diagnostics"] = probability_metrics(y, probs)
    return result


def probability_metrics(y, probs):
    target = np.asarray(y)[:, None] == np.array(CLASSES)
    confidence = probs.max(axis=1)
    correct = target[np.arange(len(y)), probs.argmax(axis=1)]
    bins = []
    for lo in np.linspace(0, .8, 5):
        in_bin = (confidence >= lo) & ((confidence < lo + .2) | ((lo > .79) & (confidence <= 1)))
        if in_bin.any():
            bins.append({"lo": float(lo), "n": int(in_bin.sum()), "confidence": float(confidence[in_bin].mean()),
                         "accuracy": float(correct[in_bin].mean())})
    ece = sum(b["n"] * abs(b["accuracy"] - b["confidence"]) for b in bins) / len(y)
    return {"nll": log_loss(y, probs, labels=CLASSES), "brier_multiclass": float(np.mean(np.sum((probs - target) ** 2, axis=1))),
            "ece_5_bins": ece, "bins": bins}


def temperature_fit(y, probs):
    logp = np.log(np.clip(probs, 1e-12, 1))
    def objective(t):
        return log_loss(y, softmax(logp / t, axis=1), labels=CLASSES)

    return float(minimize_scalar(objective, bounds=(.25, 6.0), method="bounded").x)


def predict(model, x):
    if list(model.classes_) != list(CLASSES):
        raise ValueError("Unrecognized class ordering")
    y = model.predict(x)
    probs = model.predict_proba(x) if hasattr(model, "predict_proba") else None
    if probs is not None and (probs.shape != (len(x), len(CLASSES)) or not np.allclose(probs.sum(axis=1), 1)):
        raise ValueError("Invalid output probabilities")
    return y, probs


def prediction_rows(rows, pred, probs):
    return [r | {"prediction": str(label), "probabilities":
                 dict(zip(CLASSES, map(float, probs[i]))) if probs is not None else None}
            for i, (r, label) in enumerate(zip(rows, pred))]


def record_model(model, x, masks, rows, labels, seconds, artifact):
    if artifact:
        joblib.dump(model, artifact)
        loaded = joblib.load(artifact)
        if not np.array_equal(model.predict(x[:1]), loaded.predict(x[:1])):
            raise ValueError("Serialized model changed predictions")
    times = []
    for _ in range(9):
        start = time.perf_counter()
        predict(model, x[:1])
        times.append((time.perf_counter() - start) * 1000)
    partitions = {}
    for name, mask in masks.items():
        pred, probs = predict(model, x[mask])
        partitions[name] = metrics(labels[mask], pred, probs)
    pred, probs = predict(model, x[masks["test"]])
    test_rows = [r for r in rows if r["split"] == "test"]
    return {"metrics": partitions, "test_predictions": prediction_rows(test_rows, pred, probs),
            "training_seconds": seconds, "head_ms_median": statistics.median(times),
            "head_bytes": artifact.stat().st_size if artifact else (BACKEND / "clf.joblib").stat().st_size,
            "artifact": str(artifact.relative_to(ROOT)) if artifact else "backend/clf.joblib"}


def benchmark(args, config, split, output):
    result_path = output / "results.json"
    if output.exists() or result_path.exists():
        raise ValueError("Output exists. Select a new --output directory to preserve the previous run.")
    encoder, timings = create_encoder(args, config)
    rows = split["rows"]
    masks = {s: np.asarray([r["split"] == s for r in rows]) for s in ("train", "validation", "test")}
    labels = np.asarray([r["art_form"] for r in rows])
    tr, va, te = (masks[name] for name in ("train", "validation", "test"))
    x = encoder.files(rows, args.raw, config["batch_size"])
    run_id = f"{output.name}-{fingerprint([split, config, encoder.identity])[:12]}"
    artifacts = ML / "artifacts" / "experimental" / run_id
    artifacts.mkdir(parents=True, exist_ok=False)
    results = {}
    with threadpool_limits(limits=config["threads"]):
        for name, candidates in classifier_candidates(config["seed"], int(tr.sum())).items():
            best = (float("-inf"), None, None)
            tried = []
            for candidate in candidates:
                start = time.perf_counter()
                model = clone(candidate).fit(x[tr], labels[tr])
                elapsed = time.perf_counter() - start
                score = f1_score(labels[va], model.predict(x[va]), labels=CLASSES, average="macro", zero_division=0)
                tried.append({"parameters": model.get_params(), "macro_f1": score, "training_seconds": elapsed})
                if score > best[0]:
                    best = (score, model, elapsed)
            results[name] = record_model(best[1], x, masks, rows, labels, best[2], artifacts / (name + ".joblib"))
            results[name]["trials"] = tried
            results[name]["selected_parameters"] = best[1].get_params()
            if name == "logistic_reconstruction":
                _, val_probs = predict(best[1], x[va])
                t = temperature_fit(labels[va], val_probs)
                _, test_probs = predict(best[1], x[te])
                p = softmax(np.log(np.clip(test_probs, 1e-12, 1)) / t, axis=1)
                results[name]["calibration"] = {"temperature_fitted_on_validation": t,
                                                "test_after_temperature": probability_metrics(labels[te], p)}
        if args.encoder == "clip":
            from backend.model_service import check_manifest
            check_manifest(BACKEND)
            frozen = joblib.load(BACKEND / "clf.joblib")
            results["production_frozen_overlap"] = record_model(frozen, x, masks, rows, labels, None, None)
            for mode in ("name", "descriptive", "ensemble"):
                prompts = [config["prompts"][label] for label in CLASSES]
                text = normalize(np.asarray([encoder.texts(p[:1] if mode == "name" else p[1:2] if mode == "descriptive" else p).mean(0)
                                              for p in prompts]))
                prob = softmax(100 * x @ text.T, axis=1)
                pred = np.asarray(CLASSES)[prob.argmax(1)]
                results["zero_" + mode] = {
                    "metrics": {part: metrics(labels[mask], pred[mask], prob[mask]) for part, mask in masks.items()},
                    "test_predictions": prediction_rows([r for r in rows if r["split"] == "test"], pred[te], prob[te]),
                    "head_bytes": int(text.nbytes), "head_ms_median": None, "training_seconds": None}
    dump(result_path, {"experiment_id": run_id, "dataset_version": split["dataset_version"],
         "split_version": split["split_version"], "split_sha256": digest(args.split), "config_sha256": digest(args.config),
         "seed": config["seed"], "encoder": encoder.identity, "hardware": hardware(), "batch_size": config["batch_size"],
         "timings": timings | {"cache_hits": encoder.hits, "peak_process_rss_mib": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024},
         "classes": CLASSES, "candidates": results})
    print(result_path)


def neighbors(rows, args, config, output):
    encoder, _ = create_encoder(args, config)
    x = encoder.files(rows, args.raw, config["batch_size"])
    similarities = x @ x.T
    result = [{"a": row["image_id"], "b": rows[j]["image_id"], "cosine": float(score)}
              for i, row in enumerate(rows) for j, score in enumerate(similarities[i, :i])
              if score >= .96 and row["sha256"] != rows[j]["sha256"]]
    dump(output, sorted(result, key=lambda r: -r["cosine"]))
    print(len(result), "candidate pairs above cosine 0.96")


def diagnostics(args, config, split, reviewed, output):
    """Separate stress tests of the frozen production stack. No tuning on these rows."""
    if args.encoder != "clip" or output.exists():
        raise ValueError("Diagnostics require CLIP and a new output path")
    from backend.model_service import GUARD_ART_PROMPTS, GUARD_OTHER_PROMPTS, check_manifest
    check_manifest(BACKEND)
    model = joblib.load(BACKEND / "clf.joblib")
    encoder, _ = create_encoder(args, config)
    test = [r for r in split["rows"] if r["split"] == "test"]
    train = [r for r in split["rows"] if r["split"] == "train"]
    gold = encoder.files(test, args.raw, config["batch_size"])
    train_x = encoder.files(train, args.raw, config["batch_size"])
    guard_text = encoder.texts(GUARD_ART_PROMPTS + GUARD_OTHER_PROMPTS)
    prototypes = normalize(np.asarray([train_x[[r["art_form"] == label for r in train]].mean(0) for label in CLASSES]))

    def score(x):
        pred, probs = predict(model, x)
        guard = softmax(100 * x @ guard_text.T, axis=1)[:, :len(GUARD_ART_PROMPTS)].sum(1)
        return [{"prediction": str(p), "guard": float(g), "probabilities": dict(zip(CLASSES, map(float, pp))),
                 "msp": float(pp.max()), "prototype": float(max(proto))}
                for p, pp, g, proto in zip(pred, probs, guard, x @ prototypes.T)]

    files = {"junk-blank.jpg": "non_artwork", "junk-text-document.png": "non_artwork",
             "sample-kalamkari.jpg": "synthetic_unsupported", "sample-pottery.jpg": "craft_fixture",
             "sample-gond.jpg": "synthetic_gond", "sample-warli.jpg": "synthetic_warli",
             "sample-madhubani.jpg": "synthetic_madhubani"}
    fixture_x = encoder.images([open_rgb(ROOT / "sample_data" / file) for file in files])
    negative = [r for r in reviewed if r["review_status"] in {"accepted", "incorrect_label"}
                and r.get("diagnostic_domain") in {"unsupported_artwork", "non_artwork"}]
    direct = []
    if negative:
        x = encoder.files(negative, args.raw, config["batch_size"])
        direct = [{"image_id": r["image_id"], "domain": r["diagnostic_domain"]} | value for r, value in zip(negative, score(x))]
    registered = [{"image_id": name, "domain": domain} | row for (name, domain), row in zip(files.items(), score(fixture_x))]
    positive = [{"image_id": r["image_id"], "domain": "supported_finished"} | v for r, v in zip(test, score(gold))]
    comparisons = {}
    for domain in ("unsupported_artwork", "non_artwork"):
        negatives = [r for r in direct + registered if r["domain"] == domain]
        if not negatives:
            continue
        y = [1] * len(positive) + [0] * len(negatives)
        methods = ("guard", "msp", "prototype")
        comparisons[domain] = {}
        for method in methods:
            values = [r[method] for r in positive + negatives]
            fpr, tpr, _ = roc_curve(y, values)
            comparisons[domain][method] = {"n_positive": len(positive), "n_negative": len(negatives),
                "auroc": roc_auc_score(y, values), "auprc_supported_positive": average_precision_score(y, values),
                "fpr_at_95_tpr": float(min(fpr[tpr >= .95])),
                "false_accept_at_0_5": float(np.mean(np.asarray(values[len(positive):]) >= .5)),
                "false_reject_at_0_5": float(np.mean(np.asarray(values[:len(positive)]) < .5))}
    def jpeg(im):
        buffer = BytesIO()
        im.save(buffer, "JPEG", quality=35)
        with Image.open(buffer) as compressed:
            return compressed.convert("RGB")

    def perspective(im):
        w, h = im.size
        quad = (0, 0, .05 * w, h, .92 * w, .95 * h, w, .04 * h)
        return im.transform(im.size, Image.Transform.QUAD, quad, Image.Resampling.BICUBIC)

    def added_background(im):
        border = max(1, round(min(im.size) * .12))
        return ImageOps.expand(im, border=border, fill=(214, 220, 224))

    transforms = {
        "darken_0.6": lambda im: ImageEnhance.Brightness(im).enhance(.6),
        "contrast_0.65": lambda im: ImageEnhance.Contrast(im).enhance(.65),
        "rotate_12deg": lambda im: im.rotate(12, resample=Image.Resampling.BICUBIC, fillcolor=(235, 229, 223)),
        "blur_radius_2": lambda im: im.filter(ImageFilter.GaussianBlur(2)),
        "jpeg_quality_35": jpeg,
        "quadrilateral_warp": perspective,
        "background_border_12pct": added_background,
        "crop_12pct": lambda im: im.crop((0, 0, round(im.width * .88), round(im.height * .88))),
    }
    base = np.asarray([r["prediction"] for r in positive])
    y = [r["art_form"] for r in test]
    stress = {}
    for name, operation in transforms.items():
        changed = []
        for start in range(0, len(test), config["batch_size"]):
            batch = test[start:start + config["batch_size"]]
            changed.extend(score(encoder.images([operation(open_rgb(args.raw / r["file"])) for r in batch])))
        pred = [r["prediction"] for r in changed]
        stress[name] = {"accuracy": accuracy_score(y, pred), "prediction_flips": int(np.sum(pred != base)),
                        "guard_rejections": sum(r["guard"] < .5 for r in changed)}
    dump(output, {"split_sha256": digest(args.split), "fixtures": registered, "supported": positive,
                  "additional_negatives": direct, "comparisons": comparisons, "robustness": stress,
                  "clean_accuracy": accuracy_score(y, base)})
    print(output)
