# Out-of-distribution research

Treat artwork detection, supported-style detection, closed-set style inference and image assessability as separate decisions. In this diagnostic use 16 provisional test paintings as positives, then evaluate two negative sets separately. Eight provisional unsupported-artwork negatives include Kalamkari, Pichwai, Kangra and legacy Gond keyword mismatches. Ten non-artwork negatives include two bundled fixtures plus photos of streets and a park, a manuscript, a map and a banner. Legacy negatives may overlap earlier training and are convenience samples. Additional synthetic/other craft fixtures are reported case by case outside the curves.

| Negative set | Candidate | AUROC | AUPRC, supported positive | FPR at ≥95% supported recall |
|---|---|---:|---:|---:|
| Unsupported artwork, n=8 | Artwork prompt mass | .711 | .801 | .50 |
|  | Frozen head max probability | .422 | .619 | 1.00 |
|  | Maximum cosine to training-class prototype | .797 | .885 | .50 |
| Non-artwork, n=10 | Artwork prompt mass | 1.000 | 1.000 | .00 |
|  | Frozen head max probability | .550 | .761 | 1.00 |
|  | Maximum cosine to training-class prototype | 1.000 | 1.000 | .00 |

FPR at 95% is a descriptive curve point on these examples. At the application's pre-existing guard threshold (.5), all eight unsupported works and three of ten non-artworks were accepted. Zero of 16 supported finished samples were rejected. The 1.000 non-artwork AUROC reports ranking on a small convenience set, while the deployed threshold made three errors. No new threshold was selected. [Machine-readable diagnostics](../../ml/reports/pilot-diagnostics.json), [ROC and precision–recall curves](../../ml/reports/figures/ood-roc.png).

Future evaluation should compare entropy and MSP, nearest neighbour and prototype distance, a dedicated art guard, and energy on comparable logits. A 512-D unregularized covariance estimate is infeasible with the current sample count, so test shrinkage or reduce dimensions on training only before any Mahalanobis variant. Use independent unsupported styles and broad authorized non-art inputs including selfies with consent, food, landscapes, screenshots, documents, product photos, blank images, charts, abstract and mixed sketches. Separate hard-domain rejection costs and assessability. Tune only on grouped validation and report false accept/reject, FPR at fixed recall, AUROC, positive-class AUPRC and selective risk on clean, beginner and low-quality domains. [Hendrycks and Gimpel](https://arxiv.org/abs/1610.02136), [Liu et al.](https://arxiv.org/abs/2010.03759).

## Production artwork guard and robustness

The blank and text fixtures scored .027 and .003. Synthetic Kalamkari and pottery scored .836 and .936. The production API routes an explicitly selected guidance-only type separately. These numbers characterize what the guard would do if the visual input reached the four-class path. A legacy map scored .954, a manuscript .857 and a banner .624. These illustrate where painting-like texture and document composition are difficult to separate.

On the same 16 supported paintings, the frozen untransformed head got 15 right. Darkening retained 15/16. Lower contrast, 12° rotation, JPEG quality 35, a new grey border and a 12% edge crop each yielded 14/16. Blur yielded 15/16 but changed two predictions. A mild quadrilateral warp yielded 16/16. None crossed the artwork guard rejection threshold. These are paired sensitivity checks with a frozen model and convenience data. They establish no performance value for real learners.
