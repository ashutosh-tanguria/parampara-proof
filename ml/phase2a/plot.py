"""Generate figures and a local misclassification gallery from the pilot evidence."""
import argparse
from collections import Counter
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from sklearn.metrics import precision_recall_curve, roc_curve  # noqa: E402

from .dataset import ROOT, gallery, read  # noqa: E402

ML = ROOT / "ml"


def save(fig, out, name):
    fig.tight_layout()
    fig.savefig(out / f"{name}.png", dpi=150, bbox_inches="tight")
    plt.close(fig)


def plots(clip, dino, diagnostics, cleaned, out):
    out.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({"font.size": 10, "axes.spines.top": False, "axes.spines.right": False})
    blue, rust = "#315a7d", "#a44728"
    runs = [clip, dino]
    short = ["CLIP ViT-B/32", "DINOv2-S/14"]
    rows = cleaned["rows"]
    classes = clip["classes"]
    accepted = [r for r in rows if r["review_status"] == "accepted" and r["domain"] == "finished_artwork"]
    fig, axes = plt.subplots(1, 3, figsize=(12, 3.8))
    keys = [classes, ["cc-by-sa", "cc-by", "CC0/PD"]]
    counts = [Counter(r["art_form"] for r in accepted),
              Counter("cc-by-sa" if r["licence"].startswith("cc-by-sa") else "cc-by"
                      if r["licence"].startswith("cc-by") else "CC0/PD" for r in rows)]
    for ax, labels, count, title in zip(axes, keys, counts, ["Accepted paintings", "Licences of fetched files"]):
        bars = ax.bar(labels, [count[k] for k in labels], color=blue)
        ax.bar_label(bars)
        ax.tick_params(axis="x", rotation=25)
        ax.set_title(title)
        ax.set_ylabel("Images")
    axes[2].hist([min(r["width"], r["height"]) for r in rows], bins=[0, 224, 500, 960, 1920, 3000, 4500], color=rust)
    axes[2].set_title("Downloaded image resolution")
    axes[2].set_xlabel("Short side (pixels)")
    axes[2].set_ylabel("Images")
    save(fig, out, "dataset")
    weights = [r["encoder"]["weight_bytes"] / 1e6 for r in runs]
    latency = [r["timings"]["warm_processor_plus_encoder_ms_median"] for r in runs]
    heads = [r["candidates"]["logistic_reconstruction"]["metrics"]["test"] for r in runs]
    fig, axes = plt.subplots(1, 3, figsize=(12, 3.7))
    x = np.arange(len(classes))
    for i, name in enumerate(short):
        axes[0].bar(x + .32 * i, [heads[i]["per_class"][c]["f1-score"] for c in classes],
                    .30, label=name, color=(blue, rust)[i])
        for ax, v in zip(axes[1:], (weights[i], latency[i])):
            ax.scatter(v, heads[i]["macro_f1"], color=(blue, rust)[i], label=name, s=65)
    axes[0].set_xticks(x + .16, classes, rotation=25)
    axes[0].set_ylabel("Test F1 by class")
    axes[0].set_ylim(0, 1.1)
    axes[0].legend(loc="lower right", fontsize=8)
    for ax, label in zip(axes[1:], ("Weight file (MB)", "Warm image encoding (ms)")):
        ax.set_xlabel(label)
        ax.set_ylabel("Test macro F1")
        ax.set_ylim(.6, 1)
    fig.suptitle("Frozen encoder + logistic regression · same 16 test images")
    save(fig, out, "encoder-comparison")

    fig, axes = plt.subplots(1, 2, figsize=(9, 4.3), layout="constrained")
    for ax, vals, name in zip(axes, heads, short):
        mat = np.asarray(vals["confusion_matrix"])
        ax.imshow(mat, vmin=0, vmax=mat.max(), cmap="Blues")
        for i in range(len(classes)):
            for j in range(len(classes)):
                ax.text(j, i, mat[i, j], ha="center", va="center", color="white" if mat[i, j] >= 4 else "black")
        ax.set_xticks(x, classes, rotation=40, ha="right")
        ax.set_yticks(x, classes)
        ax.set(xlabel="Prediction", ylabel="Reference label", title=name)
    fig.savefig(out / "confusion.png", dpi=150, bbox_inches="tight")
    plt.close(fig)

    fig, axes = plt.subplots(2, 2, figsize=(9, 7))
    for (roc_ax, pr_ax), domain in zip(axes.T, ("non_artwork", "unsupported_artwork")):
        positives = diagnostics["supported"]
        negatives = [r for r in diagnostics["fixtures"] + diagnostics["additional_negatives"] if r["domain"] == domain]
        y = [1] * len(positives) + [0] * len(negatives)
        for method, label in [("guard", "Artwork prompt"), ("msp", "Head confidence"), ("prototype", "Prototype cosine")]:
            values = [r[method] for r in positives + negatives]
            fpr, tpr, _ = roc_curve(y, values)
            precision, recall, _ = precision_recall_curve(y, values)
            roc_ax.step(fpr, tpr, where="post", label=label)
            pr_ax.step(recall[::-1], precision[::-1], where="post", label=label)
        roc_ax.plot([0, 1], [0, 1], "--", color="grey", linewidth=1)
        roc_ax.set(xlabel="False acceptance of negatives", ylabel="Supported artwork recall",
                   title=f"{domain.replace('_', ' ').capitalize()} · {len(negatives)} negatives")
        roc_ax.legend(loc="lower right", fontsize=8)
        pr_ax.axhline(sum(y) / len(y), color="grey", linestyle="--", linewidth=1)
        pr_ax.set(xlabel="Supported artwork recall", ylabel="Supported artwork precision")
    save(fig, out, "ood-roc")

    fig, axes = plt.subplots(1, 2, figsize=(9, 3.7))
    for ax, run, name in zip(axes, runs, short):
        logit = run["candidates"]["logistic_reconstruction"]
        raw = logit["metrics"]["test"]["probability_diagnostics"]["bins"]
        temp = logit["calibration"]["test_after_temperature"]["bins"]
        ax.plot([0, 1], [0, 1], "--", color="grey", linewidth=1)
        for bins, color, label in [(raw, blue, "Before"), (temp, rust, "Validation-fit temperature")]:
            ax.scatter([b["confidence"] for b in bins], [b["accuracy"] for b in bins],
                       s=[14 * b["n"] for b in bins], color=color, label=label, alpha=.8)
        ax.set(xlabel="Mean confidence", ylabel="Observed accuracy", title=name, xlim=(0, 1.04), ylim=(0, 1.07))
        ax.legend(loc="upper left", fontsize=8)
    fig.suptitle("Exploratory reliability · dot area represents bin size · n=16 per panel")
    save(fig, out, "reliability")

    fig, ax = plt.subplots(figsize=(6.3, 3.7))
    for run, name in zip(runs, short):
        predictions = run["candidates"]["logistic_reconstruction"]["test_predictions"]
        thresholds = sorted({max(p["probabilities"].values()) for p in predictions}, reverse=True)
        coverage, risk = [], []
        for threshold in thresholds:
            kept = [p for p in predictions if max(p["probabilities"].values()) >= threshold]
            coverage.append(len(kept) / len(predictions))
            risk.append(sum(p["prediction"] != p["art_form"] for p in kept) / len(kept))
        ax.step(coverage, risk, label=name, where="post")
    ax.set(xlabel="Fraction of test cases with a prediction", ylabel="Error rate among retained cases",
           title="Exploratory confidence ranking · 16 held-out images")
    ax.legend()
    save(fig, out, "risk-coverage")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--clip", type=Path, default=ML / "experiments/pilot-clip-v1/results.json")
    parser.add_argument("--dino", type=Path, default=ML / "experiments/pilot-dinov2/results.json")
    parser.add_argument("--diagnostics", type=Path, default=ML / "reports/pilot-diagnostics.json")
    parser.add_argument("--cleaned", type=Path, default=ML / "datasets/manifests/pilot-cleaned-v1.json")
    parser.add_argument("--raw", type=Path, default=ML / "datasets/raw/commons-v1")
    parser.add_argument("--figures", type=Path, default=ML / "reports/figures")
    args = parser.parse_args()
    clip, dino, stress, cleaned = map(read, (args.clip, args.dino, args.diagnostics, args.cleaned))
    if len({clip["split_sha256"], dino["split_sha256"], stress["split_sha256"]}) != 1:
        raise ValueError("Figures require identical frozen partitions")
    plots(clip, dino, stress, cleaned, args.figures)
    predictions = {}
    misses = set()
    for name, candidate in (("CLIP logistic", clip["candidates"]["logistic_reconstruction"]),
                            ("DINOv2 logistic", dino["candidates"]["logistic_reconstruction"]),
                            ("Production (overlap-prone)", clip["candidates"]["production_frozen_overlap"])):
        for row in candidate["test_predictions"]:
            ident = row["image_id"]
            predictions.setdefault(ident, {})[name] = {"prediction": row["prediction"], "probabilities": row["probabilities"]}
            if row["prediction"] != row["art_form"]:
                misses.add(ident)
    gallery([r for r in cleaned["rows"] if r["image_id"] in misses], cleaned["near_pairs"], args.raw,
            ML / "reports/local/pilot-errors.html", predictions)


if __name__ == "__main__":
    main()
