# Parampara Proof · Phase 2A implementation report

8 December 2026 IST · Team Nirmaan 51, IIT Kharagpur

## A. Executive summary

Phase 2A preserved the 1.1.0 application and ran isolated baseline, transfer, calibration and robustness experiments. A reconstructed Wikimedia Commons pilot yielded 82 provisional supported-style images. CLIP plus logistic regression scored 15/16 on the grouped test. DINOv2 plus logistic regression scored 14/16, missing both Gond examples. The current artwork guard accepted eight of eight unsupported paintings and three of ten non-artworks at its existing threshold. The data justify continuing to use the frozen application model while obtaining independent and practitioner-reviewed evidence.

## B. Production model integrity

The supplied workspace contained no Git metadata. A source-only checkpoint was written before edits. Its archive digest and paths are in the [Phase 1 baseline](PHASE_1_BASELINE.md). Eight protected files matched their pre-edit and Phase 1 expected hashes. The application verifier rechecked the seven files listed inside its manifest, and all six historically recorded artifact digests matched. The checksum register gives each original and final SHA-256 in full. The frozen classifier remained `openai/clip-vit-base-patch32` plus scikit-learn 1.6.1 logistic regression. [Checksum register](PRODUCTION_MODEL_CHECKSUMS.json).

## C. Dataset report

Of 206 candidate files, 154 downloaded and decoded, 48 were excluded up front and four failed fetch or size validation. The provisional four-style benchmark comprises 18 Gond, 20 Madhubani, 17 Odisha Pattachitra and 27 Warli. Additional diagnostics use separate negative domains. There were zero byte-identical files, four manually identified duplicates/related views and ten cases pending practitioner review. The accepted 82 grouped into 52 source/session/artist units. Most artist identities remain unknown and the only download platform was Commons. The pilot contains no consented learner work. Item licences and attribution are recorded for the 154 downloaded files. See the [quality report](DATASET_QUALITY_REPORT.md), [licensing](DATASET_LICENSING.md) and [source register](DATASET_SOURCE_REGISTER.csv).

## D. Research findings

The checked-in notebook records the original 132-image training pipeline, the 79% row-wise CV and 78% 27-image holdout. The final export refit all retained data. The raw historical dataset, exact split membership and revision are unavailable for independent reproduction. [Model audit](EXISTING_MODEL_AUDIT.md).

FolkTalent reports 2,279 images after processing/augmentation across 12 traditions including the four current styles, 91.83% test accuracy and 84.15% weighted validation tagging mAP. Published materials did not yield a verifiable downloadable corpus, code, checkpoints, item provenance or reusable terms. Its tags are methodological references. TIAPD documents a Pinterest-sourced retrieval corpus, which stayed out of the pilot. [FolkTalent paper](https://arxiv.org/abs/2405.08776), [TIAPD](https://doi.org/10.1038/s40494-025-01918-1), [literature review](LITERATURE_REVIEW.md).

## E. Experimental leaderboard

| Same 16 pooled test images | Correct | Macro F1 | Weakest class F1 |
|---|---:|---:|---:|
| CLIP + logistic regression | 15/16 | .889 | .667 |
| CLIP + RBF SVM or small MLP | 15/16 each | .889 | .667 |
| CLIP + k-NN | 14/16 | .845 | .667 |
| CLIP zero-shot, three prompt variants | 14/16 each | .820 | .500 |
| DINOv2 + logistic regression | 14/16 | .703 | .000 |
| CLIP + linear SVM | 12/16 | .604 | .000 |
| Frozen production head, possible training overlap | 15/16 | .914 | .800 |

The [full dashboard](EXPERIMENT_RESULTS.md) links all candidate metrics, validation, predictions, classifier resources and figures. The test Gond examples come from one photographer group. No claim of broader deployment performance follows from these counts.

## F. Failure analysis

Gond was the weakest pilot class for both reconstructed logistic models. The frozen head instead misclassified one Madhubani reference on this split and remains weak on the known synthetic examples. Ambiguous palette and capture effects deserve separate controlled data. Temperature scaling improved test NLL for CLIP but worsened it for DINOv2. Both model selection and calibration remain fragile at this support. [Errors](ERROR_ANALYSIS.md), [calibration](CONFIDENCE_CALIBRATION.md), [OOD evaluation](OOD_RESEARCH_REPORT.md).

## G. Feature detection research

All 20 existing prompts were audited. Four separate their own style in the historical statistic. None has measured practitioner-labelled feature accuracy. The new taxonomy separates shape, palette, repetition, motifs, applicability and visibility. Start with localized Warli figures, Madhubani line-pair borders, Gond repeated fill marks and Pattachitra outlines. Material origin, ritual and teaching significance require further evidence and interpretation. Feature and evidence schemas prevent unsupported model scores and regions from appearing as validated findings. [Taxonomy](FEATURE_TAXONOMY.md), [feature plan](FEATURE_RESEARCH_REPORT.md), [evidence](EVIDENCE_SCHEMA.md).

## H. Computational requirements

The 2-core i3-1115G4 laptop with 7.0 GiB RAM and no CUDA handled CPU batches of four. CLIP used 605 MB weights, 126 ms warm per image and about 922 MiB process peak RSS. DINOv2 used 88 MB weights, 131 ms and about 615 MiB. These timings include preprocessing on two threads and exclude HTTP and file read. The small heads fit quickly on CPU. SigLIP 2 has a pinned [Colab workflow](../../ml/notebooks/phase2a_frozen_encoders.ipynb). Hosted execution, larger VLMs and grounding experiments remain unverified.

## I. Testing

Final model integrity and checksum checks passed. Python reported 109 passed and one expected Gond failure, covering 96 production and 13 research passes. Frontend typecheck, lint, 30 unit tests and build passed. All 12 focused Chromium desktop and simulated mobile checks passed. The live health endpoint confirmed offline model readiness. The research CLI restored/verified all 154 on-disk snapshots by SHA-256, checked the 82-row split and generated figures and review galleries. Docker/Podman, native Windows, physical phones, screen readers and live external providers were unavailable or outside the executed checks. [Baseline detail](PHASE_1_BASELINE.md).

## J. Files created and changed

- [Stage progress](PHASE_2A_PROGRESS.md), [research references](RESEARCH_REFERENCES.md), [model matrix](MODEL_RESEARCH_MATRIX.csv) and [Phase 2B proposal](PHASE_2B_RECOMMENDATION.md).
- [Research command](../../ml/phase2a/__main__.py), [dataset pipeline](../../ml/phase2a/dataset.py), [Commons collection](../../ml/phase2a/commons.py), [experiments](../../ml/phase2a/experiment.py) and [research tests](../../ml/tests/test_phase2a.py).
- [Acquisition record](../../ml/datasets/manifests/commons-acquisition-v1.json), [review ledger](../../ml/datasets/annotations/pilot-review-v1.csv), [split](../../ml/datasets/splits/pilot-grouped-v1.json) and [configuration](../../ml/configs/pilot.json).
- Source ignore rules now cover raw research images, cached embeddings, generated thumbnails and experimental weights.

## K. How to run

Run these commands from the repository root in the existing Python environment. The signed-off pilot uses its recorded acquisition manifest instead of refreshing metadata into the frozen version.

```bash
# Source discovery and incremental acquisition into a new working snapshot
.venv/bin/python -m ml.phase2a discover --discovery ml/reports/local/discovery-fresh.json
.venv/bin/python -m ml.phase2a download --discovery ml/reports/local/discovery-fresh.json \
  --acquisition ml/reports/local/acquisition-fresh.json --raw ml/datasets/raw/fresh --limit 160

# Exact pilot reproducibility using the recorded URLs and checksums
.venv/bin/python -m ml.phase2a restore --output ml/reports/local/restore-status.json
.venv/bin/python -m ml.phase2a clean
.venv/bin/python -m ml.phase2a gallery
.venv/bin/python -m ml.phase2a split
.venv/bin/python -m ml.phase2a check

# Fit and evaluate. Choose new output paths for reruns.
export OMP_NUM_THREADS=2 MKL_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 TOKENIZERS_PARALLELISM=false
.venv/bin/python -m ml.phase2a benchmark --encoder clip --output ml/reports/local/clip-rerun
.venv/bin/python -m ml.phase2a benchmark --encoder dinov2 \
  --encoder-dir ml/artifacts/encoders/dinov2-small --output ml/reports/local/dino-rerun
.venv/bin/python -m ml.phase2a diagnostics --output ml/reports/local/diagnostics-rerun.json
.venv/bin/python -m ml.phase2a.plot
.venv/bin/python -m pytest -o addopts='' -q ml/tests
```

For an empty cache the pinned weight download is opt-in with `--network-weights`. Omit `--encoder-dir` when downloading DINOv2 through that path. The local DINOv2 directory contains three files from the pinned official checkpoint. Use `uv pip install --python .venv/bin/python -r ml/requirements-research.txt` for plotting if needed. If Wikimedia bytes change or rate-limits block a restore, keep the checksum mismatch visible and use an authorized retained snapshot. New images and altered reviews require new dataset/split versions. The split SHA-256 used for the published runs is `a3f76f7c1bb1e3a6a76c38d5988879e9daf90f3fc5fbcb55cf7891c3e9fd2ffe`.

## L. Research limitations

Single-platform and provisional labels, unknown artist IDs, missing historical membership, two same-session test Gond images, a small negative set, four acquisition failures and absent practitioner or learner annotations bound the results. No source-independent production replacement estimate is available. The local SciPy build warned about an unused `iprint` option in scikit-learn solvers. Fits and serialization completed. The first CLIP metric export failed on a NumPy float, was corrected and rerun with the same configuration and partition. The resulting JSON was read back by the reporting tool. No external learner artwork was used.

## M. Recommended Phase 2B direction

Choose Option E for the application. Use CLIP logistic as the Phase 2B baseline and DINOv2 as a compact challenger. Complete permissions, independent grouped data and real learner collection first. Test separate supported-style and artwork gates, fit calibration on validation and assess feature feedback with practitioners. Require explicit approval before changing the production classifier or exposing experimental observations. [Recommendation and promotion gates](PHASE_2B_RECOMMENDATION.md).

## N. Mentor review summary

- CLIP and a small logistic head fit the initial small dataset and run on a CPU. The shipped bundle and current demo were preserved and verified.
- The original numbers come from a small row-stratified historical evaluation. Phase 2A added traceable data, group-aware testing and separate guard checks.
- Two locally measured encoders and five head families exposed meaningful class and validation/test differences, including Gond failures on the compact checkpoint.
- The next collection needs distinct creators and sources, consented learner images and a rights ledger. Style scores, observation accuracy and educational outcomes get separate evaluations.
- Practitioners will mark observable techniques, applicability and disagreement. The proposed study compares blinded rated technique change after practice, along with usefulness and understanding.
- Learners' private production artwork stays outside research collection. Permission, cultural context and independent evidence precede any feedback rollout.
