"""Render recorded diagnostics. This module only reads JSON and does not load a model."""
import argparse
from pathlib import Path

import matplotlib
import numpy as np

from ml.phase2a.dataset import read

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

LABELS = ["Gond", "Madhubani", "Pattachitra", "Warli"]


def render(clip_path, dino_path, output):
    clip, dino = read(clip_path), read(dino_path)
    fig, axes = plt.subplots(2, 3, figsize=(13, 7.7), layout="constrained")
    fig.suptitle("Parampara Proof  |  Phase 2B exploratory diagnostics", fontsize=17, fontweight="bold")
    for ax, report, name in zip(axes[0, :2], (clip, dino), ("CLIP", "DINOv2")):
        matrix = np.asarray(report["models"]["fixed_logistic"]["test"]["confusion_matrix"])
        ax.imshow(matrix, cmap="Greens", vmin=0, vmax=max(1, matrix.max()))
        ax.set(xticks=range(4), yticks=range(4), xticklabels=LABELS, yticklabels=LABELS,
               xlabel="Predicted", ylabel="Catalogue / review label", title=f"{name} pilot confusion · n=16")
        ax.tick_params(axis="x", labelrotation=26)
        for (i, j), n in np.ndenumerate(matrix):
            ax.text(j, i, n, ha="center", va="center", color="white" if n > matrix.max() / 2 else "#10251c")
    ax = axes[0, 2]
    counts = [clip["models"]["fixed_logistic"]["museum_madhubani_only"]["n"],
              clip["ood"]["unsupported_artwork"]["prototype_cosine"]["museum"]["negative"],
              clip["ood"]["non_artwork"]["prototype_cosine"]["museum"]["negative"]]
    bars = ax.barh(["Madhubani", "Mughal paintings", "Object photographs"], counts,
                   color=["#3f7162", "#ae6447", "#747e91"])
    ax.bar_label(bars, padding=3)
    ax.set(xlim=(0, 13), title="Museum diagnostic · count of items", xlabel="Items from one museum")
    ax.invert_yaxis()
    ax = axes[1, 0]
    ax.plot([0, 1], [0, 1], color="#888", linestyle=":")
    for key, label, color in (("raw_test", "Raw", "#3f7162"), ("temperature_test", "Pilot temperature", "#ae6447")):
        bins = clip["confidence"][key]["bins"]
        ax.scatter([b["confidence"] for b in bins], [b["accuracy"] for b in bins],
                   s=[20+b["n"]*8 for b in bins], label=label, color=color, alpha=.8)
    ax.set(xlim=(0, 1.04), ylim=(0, 1.04), xlabel="Mean forecast probability", ylabel="Observed accuracy",
           title="CLIP reliability · n=16")
    ax.legend(fontsize=8, loc="lower right")
    ax = axes[1, 1]
    for report, label, color in ((clip, "CLIP", "#3f7162"), (dino, "DINOv2", "#ae6447")):
        risk = report["confidence"]["risk_coverage"]
        ax.step(risk["coverage"], risk["risk"], where="post", label=label, color=color)
    ax.set(xlim=(0, 1.03), ylim=(0, .55), xlabel="Coverage", ylabel="Error among retained items",
           title="Pilot risk and coverage · n=16")
    ax.legend(fontsize=8)
    ax = axes[1, 2]
    for method, label, color in (("max_probability", "CLIP maximum probability", "#ae6447"),
                                  ("prototype_cosine", "CLIP prototype cosine", "#3f7162")):
        score = clip["ood"]["unsupported_artwork"][method]["museum"]
        ax.step(*score["roc"], where="post", color=color, label=f"{label} · AUC {score['auroc']:.2f}")
    ax.plot([0, 1], [0, 1], color="#888", linestyle=":")
    ax.set(xlim=(0, 1.03), ylim=(0, 1.03), xlabel="Mughal paintings accepted", ylabel="Madhubani accepted",
           title="Museum supported-style ROC · 11 + 11")
    ax.legend(fontsize=7, loc="lower right")
    output.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(output, dpi=160)
    plt.close(fig)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("clip_json", type=Path)
    parser.add_argument("dino_json", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    render(args.clip_json, args.dino_json, args.output)
