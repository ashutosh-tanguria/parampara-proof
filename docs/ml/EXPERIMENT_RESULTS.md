# Experimental results dashboard

All contenders below used the same group-held-out 16 paintings. Test macro F1 is descriptive. Hyperparameter selection used only the 18 validation images, and each trainable head used 48 training images. Weakest F1 is over all four classes.

| Encoder and head | Test correct | Balanced accuracy | Macro F1 | Weighted F1 | Weakest F1 |
|---|---:|---:|---:|---:|---:|
| Majority class | 6/16 | .250 | .136 | .205 | .000 |
| CLIP logistic, original settings | 15/16 | .875 | .889 | .931 | .667 |
| CLIP logistic, validation grid | 15/16 | .875 | .889 | .931 | .667 |
| CLIP linear SVM | 12/16 | .625 | .604 | .698 | .000 |
| CLIP RBF SVM | 15/16 | .875 | .889 | .931 | .667 |
| CLIP k-nearest neighbours | 14/16 | .812 | .845 | .869 | .667 |
| CLIP small MLP | 15/16 | .875 | .889 | .931 | .667 |
| CLIP zero-shot name, descriptive, ensemble | 14/16 each | .812 | .820 | .873 | .500 |
| DINOv2 logistic, fixed and validation grid | 14/16 each | .750 | .703 | .818 | .000 |
| DINOv2 linear SVM, RBF SVM, k-NN, MLP | 14/16 each | .750 | .703 | .818 | .000 |
| Frozen production CLIP head, overlap-prone | 15/16 | .938 | .914 | .939 | .800 |

CLIP reconstruction per-class F1 was .667 Gond, .889 Madhubani, 1.000 Odisha Pattachitra and 1.000 Warli. DINOv2 reconstruction yielded .000, .889, 1.000 and .923. Both Gond examples share one test photographer. The recorded validation score for DINOv2 logistic was 1.000 on its 18 examples, but it missed the two hard test Gond examples. CLIP linear SVM won the CLIP validation grid (.826 macro F1) and scored .604 test. These disagreements make a frozen independent follow-up essential.

| Candidate | Encoder weights | Warm image median | Peak process RSS | Logistic head train / prediction |
|---|---:|---:|---:|---:|
| CLIP ViT-B/32 | 605.25 MB | 126 ms | 922 MiB | 13.6 ms / 0.238 ms |
| DINOv2 ViT-S/14 | 88.25 MB | 131 ms | 615 MiB | 9.6 ms / 0.252 ms |

Timings measured on the same i3 with two threads. Warm timing is the median of five single-image calls including preprocessing, excluding file decode, HTTP and load. RSS is the process high-water mark with the encoder and scientific libraries loaded. CLIP reused 82 cached vectors after the near-neighbour run and a corrected save retry. DINOv2 embedded the data in its timed run. RSS and latency estimates are host- and run-dependent. The present evidence makes CLIP logistic the reference for Phase 2B and DINOv2 a compact challenger. Neither shows sufficiently broad documented coverage to be promoted.

- [CLIP metrics and predictions](../../ml/experiments/pilot-clip-v1/results.json) and [DINOv2 metrics and predictions](../../ml/experiments/pilot-dinov2/results.json).
- [Per-class F1 and resource usage](../../ml/reports/figures/encoder-comparison.png), [dataset figures](../../ml/reports/figures/dataset.png), [calibration](CONFIDENCE_CALIBRATION.md), [OOD and capture robustness](OOD_RESEARCH_REPORT.md).
- [Colab frozen encoder workflow](../../ml/notebooks/phase2a_frozen_encoders.ipynb) prepares SigLIP 2. SigLIP 2, OpenCLIP, DINOv3, conventional fine-tuning and grounding models have no measured pilot performance. No hosted Colab execution or paid compute was used.
