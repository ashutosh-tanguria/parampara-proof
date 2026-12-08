# Phase 1 test report · 8 December 2026

## Automated and browser checks

| Check | Observed result |
| --- | --- |
| Clean dependency installation | Python 3.12 virtual environment created with CPU PyTorch and the recorded Transformers runtime. Fresh `npm ci` from the Phase 1 lockfile succeeded with 0 npm audit findings. |
| Python lint | `ruff check backend scripts ml tests` passed. Archived Colab training notebook excluded because the original notebook is frozen and had pre-existing lint issues. |
| Backend | 96 passed, 1 expected failure. Real CLIP and the bundled classifier loaded. Guest and account ownership, manual guidance with no model, TTL, inference timeouts, lesson progress and optional coach fallback are covered. |
| Frontend | TypeScript, ESLint, 30 Vitest checks and the Vite production build passed. |
| Chromium Playwright | 239 passed and 193 intentional skips. The accessible-name and demo-cover rerun passed 41 checks with 31 intentional skips. A final targeted rerun after homepage optimization passed 15 checks with 13 intentional skips. The per-width matrix ran on the desktop project. Flow scenarios ran on desktop and Pixel 5 emulation. |
| Accessibility | 30 desktop/mobile axe checks using the WCAG 2.0–2.2 A/AA rule tags produced zero final violations. Initial visible-label/name mismatches in the menu, upload examples and listings were corrected. |
| Assets | 88 responsive JPEG/WebP variants decoded with the declared widths. The original source contact sheet and current desktop/mobile captures were visually reviewed. |
| Further browser checks | 72 route visits across Chromium desktop, Chromium mobile and Firefox desktop. These included seeded detail, create and edit routes and signed-out account and messaging. No horizontal overflow or unexpected browser console error in that run. |
| Signed-in journey | Browser automation verified a lesson save, completion, a CLIP-backed analysis, contextual coach response, portfolio history and a public-marketplace enquiry followed by a two-user conversation on desktop and mobile. |
| Model integrity | Six pre-edit SHA-256 checks passed. `scripts/verify_model.py` matched seven manifest entries, including both model content files. |
| Local demo | Linux build, database setup, seed, SPA/static hosting and cached/offline CLIP startup were observed. |
| External coach | Controlled provider response and rate-limit fallback passed. Contextual report requests remained on the local path. |

### Baseline and issues found during QA

The pre-edit frontend build, typecheck, lint and 30 unit tests passed. The initial backend baseline ran while the CLIP weights were uncached, so it skipped the model-dependent cases. Baseline desktop and phone screenshots are in [phase-1-baseline](screenshots/phase-1-baseline/). Initial Phase 1 browser checks identified a hidden report title when printing, missing top-level headings on signed-out routes, a hidden reference panel that confused image QA, and a test assertion using old offline copy. These were fixed before the green sweep. The old community test was sensitive to shared server state and a broad locator. The product also incorrectly labelled every learner post “Shared by you”. Ownership is now evaluated per visitor, and tests use distinct titles and scoped assertions.

### Homepage performance

Lighthouse 13.7 simulated mobile results from two cold local homepage visits using the same Chrome executable. These are lab measurements. The baseline performance score varied between 67 and 76 across two runs.

| Metric | Baseline in the comparison | Phase 1 |
| --- | ---: | ---: |
| Performance score | 67 | 86 |
| Accessibility, best practices and SEO | 100 each | 100 each |
| First contentful paint | 1.1 s | 0.9 s |
| Largest contentful paint | 5.3 s | 4.2 s |
| Cumulative layout shift | 0.271 | 0.001 |
| Total blocking time | 50 ms | 50 ms |
| Transferred bytes | 1,407 KiB | 1,300 KiB |

The initial redesign scored 59 and shifted the footer while the home route loaded. The optimized build makes Home available with the first route render, sizes images to their visible width, and preloads the current hero only from the home document. The largest-contentful-paint time is still 4.2 seconds under mobile throttling. Protected screens and lessons retain route-based code splitting.

### Expected failure

`test_gond_sample_is_recognised_as_gond` remains an expected failure: the original illustrated Gond fixture ranks as Madhubani. The shipped credited Gond photo is a display and upload example. The app uses the original model and historical probabilities.

### Scope

- Chromium widths checked were 320, 360, 390, 430, 768, 1024, 1280, 1440, 1536 and 1920 px. Playwright also checked skip navigation, reduced motion, zoom layout, print, cancellation, invalid upload recovery, uncertainty, guidance, browser history refresh, community ownership and offline error retry.
- Remaining physical-device work includes camera capture, Hindi speech recognition, on-device playback and a manual screen-reader pass. Neither an automated scan nor emulation establishes full WCAG conformance.
- Docker and PowerShell were unavailable in this Linux environment. Public hosting, a live external provider, licensed educator video playback, real learner testing and practitioner review remain open.
- [Phase 1 screenshots](screenshots/phase-1/README.md) and [model hashes](PHASE_1_MODEL_SHA256.txt) accompany this report.

## Phase 3 · Art Coach

The development check used the cached production model for bounded inference and separate temporary SQLite and upload directories.

| Check | Result |
| --- | --- |
| Python regression and coach evaluation | 146 passed, 0 failed, 0 skipped, 1 expected Gond failure. The one existing test that fits a synthetic classifier was deselected by name. |
| Frontend unit and static checks | 30 passed, 0 failed, 0 skipped. TypeScript, ESLint, Ruff and the Vite production build passed. |
| Full default Chromium regression | 247 passed, 203 configured skips, 0 failed across desktop and mobile. |
| Final default coach and end-to-end flows | 50 passed, 4 configured skips, 0 failed. |
| Final opt-in desktop and mobile Chromium | 18 passed, 0 skipped, 0 failed. Covered opt-in analysis, comparison and deletion, retrieval, conversation controls, learning progress, multilingual, privacy and loopback provider fallback. |

The [evaluation set](../tests/coach_eval_cases.py) contains 48 authored retrieval questions and 12 authored response-routing questions, plus the separate access, provider and workflow scenarios in [the tests](../tests/test_coach_phase3.py). The questions have one expected relevant chunk each. Hit rate and recall therefore agree on this set. At rank 1 the index found 46/48. At rank 4 it found 48/48, with mean reciprocal rank 0.979, all 42 expected unique chunks covered, and zero wrong-art hits after filtering. These are local corpus benchmarks with authored judgments. They do not measure cultural correctness or generalization to independent learner questions.

In 40 warm, in-process API calls with a single SQLite conversation, the local reply took a median 5.54 ms and the conversation read took 6.08 ms. Local retrieval across the 48 evaluation questions took a median 0.03 ms. The example answer averaged 596 characters, using a 577-character teaching chunk. The benchmark made zero external calls. It excludes image inference, browser rendering and live-provider latency. Reproduce from the project root with `.venv/bin/python -m scripts.evaluate_coach` using a temporary `DATA_DIR` and `UPLOAD_DIR`.

Both final Playwright runs printed their completed summaries. The surrounding shell was terminated during teardown after the summaries were written.

Provider tests used controlled valid, malformed, rate-limited and timed-out responses, including invalid credentials, unsupported citations and fabricated visual claim patterns. No live provider metrics were collected. All eight protected files matched the existing manifest after the work.

## Phase 4 engineering verification

### Python

- The final offline suite passed 150 tests, with 1 historical Gond expected failure and 1 deliberate classifier-fitting exclusion (`head_predictions_reload_and_metrics`). A later compatibility run caught an extra field in the legacy Coach status response. The response shape was restored and research status moved into the private workspace. The focused research and Coach API regression passed 33 tests. A populated legacy SQLite migration preserved the fixture account and completed lesson.
- Synthetic tests use isolated SQLite databases. They exercise grant history, cross-account access, specialization, blind review, annotations, revisions, Coach moderation, pilot controls, withdrawal, and archive schema and hashes.

### Frontend

- Typecheck, ESLint and the production build passed. Vitest passed 30 tests across 2 files.

### Chromium

- The isolated desktop and mobile-sized research journey passed in the default configuration. An initial run timed out on an ambiguous label, which was replaced with an explicit form label association.
- Eight opt-in advanced-analysis and private Coach tests passed across desktop and mobile. Two research cases in that run encountered a harness synchronization problem before the follow-up appeared. After waiting for both submissions, desktop and mobile each passed with advanced analysis, blind review, drawn regions and the export journey enabled.
- All 450 legacy cases were accounted for across the interrupted and resumed Chromium runs. Final outcomes were 247 passed and 203 configured skips. The resumed run initially timed out on the 1024-pixel Coach route. The targeted continuation passed that case.
- The existing loopback external-provider browser test requires a separate fixture. It was a configured skip. Provider fallback also has Python mock coverage.
- Chromium mobile reports are viewport emulation. Physical devices and assistive technology remain open.

### Model integrity

- The eight starting and final digests match [the Phase 4 manifest](PHASE_4_MODEL_SHA256.txt) and the prior integrity report. The production classifier loaded from the existing cached weights. No fitting, training, fine-tuning, bulk embeddings, experimental activation or model download occurred.


## Phases 5–8

See [the local implementation report](FINAL_PRODUCT_IMPLEMENTATION.md) for the local product regression, model integrity, dependency scan and retrieval measurement.
