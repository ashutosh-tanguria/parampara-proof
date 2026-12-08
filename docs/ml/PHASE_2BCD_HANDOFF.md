# Parampara Proof · Phases 2B–2D handoff

## Run locally

From the project root, build the frontend with `npm --prefix frontend run build`. Use the existing Python environment or follow the [setup guide](../../README.md#setup). These are alternative server commands.

```bash
.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
VISION_ADVANCED_FEEDBACK_ENABLED=1 .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

The second command enables the versioned educational review. Both use the existing production classifier. Photo dimensions, visibility hints, full-frame swatches and credited examples supplement the review. The selected lesson defines the exercise, with a palette-based self-check when one colour covers most of the image. Compare two private attempts from the same art form and delete a review with its image from its results page.

The results view distinguishes pixel observations, style estimates, inability to assess a motif and curated guidance. A blank or clipped image gets a retake instruction. A weak or mismatched style gets an uncertain result. Kalamkari and pottery use guided review. General unfamiliar-style detection remains unvalidated. The protected route can show raw line/texture and motif prompt diagnostics for controlled fixtures. Those measurements neither locate motifs nor establish teaching claims.

The four credited references were published in Phase 1. The compact index filters and deduplicates by selected art form before returning matches. Each form currently has one example. Reference relevance for learners has yet to be evaluated. Palette calculations cover the photograph, including the frame, paper and background. Unknown pigments, materials or technique remain unknown.

A controlled Warli demonstration returned a 960 × 640 image and four main swatches, led by `#91331a` at 15.8%. The linked Human Figures lesson proposed drawing three figures across a strip and asking someone to identify the actions. A blank demo produced a retake step instead of a palette.

Both reviews must belong to the requesting visitor or signed-in account before the local coach can compare their photos. Practice history uses existing browser storage, and the server holds private reviews for the existing TTL. The feature has no database migration. The optional provider continues serving opted-in general questions; private review and comparison context stays local.

## Dataset and Colab

```bash
.venv/bin/python -m ml.phase2a check
.venv/bin/python -m ml.phase2b.dataset check
```

[Phase 2B Colab notebook](../../ml/notebooks/phase2b_colab.ipynb) contains restoration, hash and split verification, cache-aware training, calibration, evaluation and optional numeric export. Its training controls default to off and all cells have empty execution records. Use permission-cleared copies of the raw assets and embeddings. For missing public bytes, the notebook provides checksum-verified restoration commands. For a new independent study, freeze new cohort identities and hashes before training or threshold selection.

The prior Commons pilot remains 82 provisional supported paintings: 18 Gond, 20 Madhubani, 17 Odisha Pattachitra and 27 Warli. The frozen split is 48 train, 18 validation and 16 test. Phase 2B added 27 CC0 catalogue images: 11 Mithila paintings, 11 Mughal paintings and five object photographs. All downloaded items passed the file and provenance checks; zero were excluded for known exact or perceptual overlaps. The new [acquisition manifest](../../ml/datasets/manifests/cma-acquisition-v1.json) and [diagnostic split](../../ml/datasets/splits/cma-source-diagnostic-v1.json) preserve attribution, item source, download URL, hashes and conservative collection groups. Screening compared with available Commons records and demo assets. The complete historical 132-image hash list remains unavailable; creator provenance is incomplete. The museum diagnostic has one supported class and one collection, and non-artwork here means a photograph outside the painting/drawing task. There are zero consented beginner images. FolkTalent describes seller-sourced artwork and no clearly reusable image distribution was found in the authors’ public material. [Cleveland Museum Open Access](https://openaccess-api.clevelandart.org/) · [FolkTalent paper](https://arxiv.org/abs/2405.08776)

## Research already run before the training override

| Frozen encoder and head | Pilot accuracy | Macro F1 | Weakest F1 | Museum Madhubani | Encoder MB | Warm encode | Peak process RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CLIP + fixed logistic | 15/16 | .889 | .667 | 11/11 | 605 | 87.6 ms | 989 MiB |
| CLIP + cosine prototype | 15/16 | .889 | .667 | 10/11 | 605 | 87.6 ms | 989 MiB |
| DINOv2 + fixed logistic | 14/16 | .703 | .000 | 11/11 | 88 | 98.0 ms | 557 MiB |
| DINOv2 + cosine prototype | 13/16 | .640 | .000 | 11/11 | 88 | 98.0 ms | 557 MiB |

Warm times are medians of five batch-one calls on a four-logical-CPU i3-1115G4, with two CPU threads and cached model weights. CLIP load plus hashing took 1.06 s; DINOv2 took 0.70 s. Reused 98 CLIP and 82 DINOv2 embeddings. No further model fit, sweep, extraction run or Colab cell was run after the override. The pre-override numeric head is archived in the ignored research artifacts tree, outside the app’s review path.

CLIP pilot NLL was .503 raw and .345 after fitting temperature on the 18 validation images; pilot ECE was .257 and .110. DINOv2 NLL worsened from .653 to 1.145 following that treatment. These estimates come from 16 previously studied images. At a threshold set from the provisional validation 10th percentile, CLIP prototype similarity accepted 4/8 pilot unsupported paintings and 3/11 Mughal paintings, and rejected 2/16 supported pilot works. The frozen artwork prompt accepted 8/8 pilot unsupported paintings, 3/8 pilot real non-artwork inputs and 3/5 museum objects. A positive in the non-artwork check means any painting or drawing, including an unsupported tradition. A positive in style OOD means a supported tradition. The CLIP logistic head held at 15/16 after resizing to 96 px, and dropped to 14/16 after a 12° rotation. DINOv2 dropped to 13/16 at 96 px and held at 14/16 after rotation. [CLIP records](../../ml/reports/phase2b-clip.json) · [DINOv2 records](../../ml/reports/phase2b-dinov2.json) · [Research figures](../../ml/reports/figures/phase2b-diagnostics.png)

## Controlled review and promotion

`GET /api/models/status` reports legacy readiness and optional reference-index readiness. The built-in fixtures review endpoint requires development mode, a 24-or-more-character bearer token and either `VISION_MODEL_MODE=review` or `VISION_SHADOW_MODE=1`. Bind the review workstation server to loopback. The path accepts the IDs `warli`, `gond`, `madhubani`, `unsupported`, `blank` and `document`. It has no learner upload, persistence or public execution path. Review shows separate scores. Shadow returns a transient agreement summary. The current candidate fallback reports unavailable and still provides the frozen result.

```bash
export VISION_REVIEW_TOKEN="$(
  .venv/bin/python -c 'import secrets; print(secrets.token_urlsafe(32))'
)"
VISION_MODEL_MODE=review .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
# From another shell where the same token is set
curl -fsS -X POST -H "Authorization: Bearer $VISION_REVIEW_TOKEN" \
  http://127.0.0.1:8000/api/models/review/warli
```

After a future reviewed Colab export, the local registry can load `head.json` and `manifest.json` at `ml/phase2b/candidates/clip-logistic-pilot-v1/`. It checks the numeric format, class order, bounds, head checksum and encoder compatibility. Do not use arbitrary joblib files. Reference index creation is available via `python -m scripts.build_reference_index` for a future authorised index rebuild; the supplied index works as shipped.

**Recommendation. Retain the existing production model and collect independent evaluation data.** Before any promotion, measure weakest-class performance and calibration on independent grouped finished and consented beginner work. Evaluate separate artwork and OOD gates at preregistered operating points. Complete item-rights review, practitioner feedback review and target-laptop checks. Request explicit owner approval once those gates pass. For educator review and consent, use the existing [annotation guide](PRACTITIONER_ANNOTATION_GUIDE.md), [pilot protocol](LEARNER_PILOT_PROTOCOL.md), [feedback rubric](FEEDBACK_VALIDATION_RUBRIC.md) and [annotation template](../../ml/datasets/annotations/practitioner_template.csv).

## Verification commands

```bash
HF_HUB_OFFLINE=1 OMP_NUM_THREADS=2 .venv/bin/pytest tests ml/tests -k 'not test_head_predictions_reload_and_metrics'
.venv/bin/ruff check backend scripts ml tests
npm --prefix frontend run check
# In frontend, set PYTHON to the project .venv/bin/python and use temporary DATA_DIR and UPLOAD_DIR.
npx playwright test
VISION_ADVANCED_FEEDBACK_ENABLED=1 npx playwright test e2e/advanced.spec.ts
```

On this laptop a three-request ASGI smoke benchmark with one stock illustration measured median warm request times of 222 ms in legacy mode and 284 ms with evidence enabled. Two simultaneous requests completed in 238 ms and 438 ms wall time, respectively. The process peaked at 877 MiB RSS and took 10.85 s to load and warm the frozen model while browser tests were running. These are measurements from one host and one fixture. [Runtime measurements](../../ml/reports/phase2d-runtime.json)

The [eight-file integrity register](../../ml/reports/phase2b-2d-integrity.json) records matching start and final hashes. The workspace has no Git history. The start-of-work source checkpoint is beside the project folder at `parampara-phase2b-start-source.tar.gz` (SHA-256 `7c660304ffd225241b397587828c61e234540660dcf2bc97407b60405e2b11bb`).

Python verification passed 117 tests, preserved the known Gond expected failure and omitted the existing synthetic classifier-fitting test after the override. Frontend lint, typecheck, 30 unit tests and production build passed. The full default Chromium suite recorded 234 passes, 199 configured skips and five harness failures from overlapping Playwright outputs and an in-progress build. All five passed in a separate rerun. All six opt-in Chromium journeys passed on the desktop and mobile profiles. Real-device performance, independent four-class evaluation, practitioner feedback approval and live external-provider behaviour remain unverified.
