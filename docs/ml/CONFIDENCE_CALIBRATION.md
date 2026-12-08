# Calibration and selective prediction

Head probabilities and CLIP prompt scores require domain-specific assessment. Multiclass Brier is the mean squared error summed over the four class probabilities. ECE uses five equal-width bins with bin support recorded. Temperature scaling applies softmax(log(p)/T) with T fitted by validation NLL. It retains the probability ranking and leaves style top-1 unchanged. [Guo et al.](https://arxiv.org/abs/1706.04599).

| Reconstruction | Validation-fit T | Test NLL raw → fitted | Test Brier raw → fitted | Test ECE raw → fitted |
|---|---:|---:|---:|---:|
| CLIP logistic | 0.486 | .503 → .345 | .234 → .157 | .257 → .110 |
| DINOv2 logistic | .250, lower bound | .653 → 1.145 | .301 → .249 | .177 → .106 |

DINOv2's validation head was perfect on 18 correlated photos. Scaling sharpened both wrong test decisions. The lower ECE obscures worse NLL. The plot exposes sparse bins and small support. With only 16 test images and a single test Gond photographer, these results carry no reliable threshold or calibration recommendation. [Reliability figure](../../ml/reports/figures/reliability.png), [descriptive risk–coverage plot](../../ml/reports/figures/risk-coverage.png).

Collect a larger grouped validation set, including ambiguous and beginner items. Compare scalar temperature against uncalibrated probabilities and, where support permits, Platt or isotonic scaling. Fit them on validation or out-of-fold development predictions. Predefine acceptance thresholds using error costs and per-domain coverage targets. Report NLL, Brier, reliability bin support and selective risk across threshold sweeps on an untouched test. A style-confidence score is about the classifier's choice among its supported labels. Assessability and supported-style uncertainty need separate signals and human review.
