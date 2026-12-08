# Parampara Proof

Start with the [Phase 1 review walkthrough and local setup](docs/REVIEW_DEMO_GUIDE.md). See [test results](docs/TEST_REPORT.md) and [known limitations](docs/KNOWN_LIMITATIONS.md). See the [Phase 2B–2D handoff](docs/ml/PHASE_2BCD_HANDOFF.md) for the optional educational review, frozen datasets and Colab workflow.

A free, open-source learning aid for traditional Indian art. Explore six art forms, then upload a painting to see **which of four styles it most resembles**, with practice tips. It is a competition prototype by students of IIT Kharagpur.

> **Honest by design.** The checker gives a *style-similarity estimate* from a small model. It is **not** a quality score, a grade, a certificate of authenticity or an expert judgement. See [Model summary](#model-summary-honest) and `docs/MODEL_CARD.md`.

**Who it is for:** learners and hobbyists practising Madhubani, Warli, Gond or Pattachitra who want a quick, private second opinion and next-step exercises; teachers who want a simple classroom demo of how image models see art.

| Home | Upload and analyse | Results |
|---|---|---|
| ![Home](docs/screenshots/phase-1/home-desktop.png) | ![Analyse](docs/screenshots/phase-1/artwork-upload-desktop.png) | ![Warli results](docs/screenshots/phase-1/analysis-results-desktop.png) |

[Mobile homepage](docs/screenshots/phase-1/home-mobile.png) and [supporting screenshots](docs/screenshots/phase-1/). Screenshots outside the Phase 1 folders show the historical prototype.

## Features
- **Explore** six art forms (Madhubani, Warli, Gond, Pattachitra, Kalamkari, pottery) with overview, history, techniques, common mistakes, gallery and a practice exercise.
- **Analyse** a painting: drag and drop or pick a file, choose the art form, see real upload progress (with cancel and retry), and get probabilities for the four supported styles, feature signals, strengths, areas to improve and a next exercise.
- **Honest results:** "Style similarity" (not a score), a low-confidence warning below 50%, "Unable to assess" for unreliable checks, a not-a-painting guard, and a note when the closest style differs from the one you chose.
- **Share and print:** explicitly share an artwork and title to the community, or print the private report.
- **Art Coach** with lesson and authorised review context, browser speech support, and optional per-question external AI. The default runs locally.
- **Community and portfolio** with labelled sample posts, owner-scoped reviews, saved lessons and practice progress. Signed-in lesson progress follows the account.
- Responsive from 320 px phones to 1920 px screens, keyboard accessible, reduced-motion aware.
- Kalamkari and pottery are guidance only: no automated analysis, no probabilities.

## Model summary (honest)
- **What:** CLIP ViT-B/32 image embedding -> logistic regression over 4 classes (Madhubani, Warli, Gond, Pattachitra), plus 20 CLIP text prompts used as a feature checker.
- **Data:** 132 cleaned images from Wikimedia Commons (Madhubani 30, Warli 41, Gond 33, Pattachitra 28); 179 were collected. Licences and authors: `backend/image_credits.csv`.
- **Accuracy (reported by the team):** 79% in 5-fold cross-validation; 78% on a separate 20% hold-out (27 images). F1: Gond 0.90, Warli 0.85, Pattachitra 0.85, **Madhubani 0.49 (weak)**.
- **Feature checks:** only **4 of 20** are reliable (Warli: white on earth, geometric figures, circle dance; Pattachitra: big eyes). All others show "Unable to assess".
- **What it is not:** a quality or authenticity score. `overall_score` is always `null`.
- **Known limits:** trained on photographs, so it can misjudge illustrations. In our own check it recognised the Warli sample illustration but not the Gond one (`sample_data/README.md`). Beginner drawings, photos, screenshots and mixed styles can fall anywhere.
- **Content:** descriptions and tips are curated by the team and **have not been reviewed by traditional artists**.
- Illustrations on the site are **AI-generated** and are not photographs of real artworks or artists.

## Phase 1 learning studio

Six written learning paths include 15 illustrated lessons, a drawing workspace and progress tracking. Approved model styles can move from lesson to practice upload and comparison. Kalamkari and pottery have written self-review which works without the model. The app offers a partial Hindi interface and English lesson content. See [optional coach setup](docs/AI_COACH_SETUP.md) and [image credits](docs/ASSET_CREDITS.md).

## Architecture
```mermaid
flowchart LR
    B[Browser: React SPA] -->|/api, /uploads| S[FastAPI + uvicorn]
    S --> M[CLIP + classifier + guard]
    S --> K[Curated knowledge JSON]
    S --> D[(Uploads, deleted after 24 h)]
    S -->|serves| F[frontend/dist]
    M --> H[(Hugging Face cache, ~600 MB)]
```
More diagrams (request sequence, model pipeline, training, deployment, route map): `docs/TECHNICAL_DESIGN.md`.

The [Phase 3 Art Coach](docs/PHASE_3_PROGRESS.md) supports private conversations, six traditions, evidence-grounded feedback and personalized practice plans. See [coach setup](docs/AI_COACH_SETUP.md).

## Setup

**Prerequisites:** Git; Python 3.12 (3.10 to 3.12 should work; tested on 3.12); Node.js 20 or newer (tested on 22 and 24); about 3 GB free disk (PyTorch and the CLIP weights); 2 GB RAM minimum. Internet is needed **once**, to download the CLIP weights (about 600 MB).

[Phase 9 implementation and verification](docs/PHASE_9_FINAL_REPORT.md)

### 1. Backend (all platforms)

Phase 1 was verified with Python 3.12 and Node 22.22.1. The current frontend test tools require Node 22.12 or newer in the Node 22 release line.
```bash
git clone <this repository> && cd <folder>

# Windows PowerShell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
# macOS / Linux
python3 -m venv .venv && source .venv/bin/activate

# CPU-only PyTorch first (much smaller than the default), then the rest
pip install torch==2.13.0 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt            # add: -r requirements-dev.txt for tests and lint
```
`scikit-learn` is pinned to **1.6.1** because the saved model was created with it; the API refuses to analyse with a different version.

Use an approved CLIP cache for inference. Provision a missing cache separately using the pinned-revision setup command. The application itself loads only local files.
```bash
python scripts/download_model.py
# afterwards, run without network access:
#   Windows PowerShell:  $env:HF_HUB_OFFLINE = "1"
#   macOS / Linux:       export HF_HUB_OFFLINE=1
```

### 2. Frontend
```bash
cd frontend
npm ci
```

### 3. Run
**Built app (one port, also used in Docker):**
```bash
cd frontend && npm run build && cd ..
uvicorn backend.main:app --port 8000        # from the repository root
# open http://localhost:8000
```
**Development mode (hot reload):** two terminals.
```bash
uvicorn backend.main:app --reload --port 8000     # repository root
cd frontend && npm run dev                        # http://localhost:5173, proxies /api, /uploads and /media to 8000
```
The server loads the model at startup (a few seconds after the weights are cached). Check `http://localhost:8000/api/health`: `"model_loaded": true`.

### 4. Tests and checks
```bash
ruff check backend scripts ml tests           # lint (Python)
pytest                                        # backend tests; model tests need the CLIP weights
cd frontend
npm run check                                 # typecheck, lint, vitest, build
npx playwright install chromium               # once
npx playwright test                           # end-to-end; needs `npm run build` first. Set PYTHON to your venv's python
python ../scripts/verify_model.py             # model file checksums
```
Latest results: `docs/TEST_REPORT.md`.

## Demo: accounts, craftspeople videos, marketplace and messages
These pages are a **demo** of where the platform could go. Everything seeded is labelled "Demo data"; nobody is verified; the marketplace has no checkout and takes no payments.
```powershell
.\.venv\Scripts\python.exe scripts\seed_demo.py     # once: creates 3 demo craftspeople, 1 demo learner, 6 placeholder videos, 8 listings
```
Data lives in a local SQLite file under `backend/data/` (git-ignored). Demo logins (password `Demo-Pass-2026`, local demo only): `demo.madhubani@example.com`, `demo.warli@example.com`, `demo.gond@example.com` (Craftsperson) and `demo.learner@example.com` (Learner).
- **Login:** username (email-style) + password; passwords are hashed with scrypt; the session is a signed HTTP-only cookie. Set `APP_ENV=production`, `COOKIE_SECURE=1` and a unique 32-character or longer `SESSION_SECRET` for a deployment. Production disables login to seeded accounts.
- **Videos:** craftspeople add a YouTube link or upload MP4/WebM (max 50 MB, checked by content). YouTube loads only after you press play.
- **Messages:** one-to-one text, polled every few seconds, shown as plain text only.
- **Marketplace:** indicative prices in INR, up to 4 images per listing (JPG/PNG/WebP, 5 MB each). No "verified" or "authentic" labels anywhere.
- Demo listing pictures are the team's AI-generated illustrations, not real products. Demo videos are placeholders with no video attached.

## Docker
```bash
docker compose up --build        # then open http://localhost:8000
```
The image builds the frontend, installs CPU-only PyTorch, verifies the model checksums and bakes the CLIP weights in at build time, so the running container needs no internet. Uploads live in a volume (`/data/uploads`) and are deleted after 24 hours. The container runs as a non-root user with `STRICT_MODEL_CHECK=1` (it refuses to start if the model files do not match `backend/model_manifest.json`).

## Environment variables
Copy `.env.example` to `.env` (optional). Real environment variables win over `.env`.

| Name | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | Port (used by Docker's `CMD`; pass `--port` to uvicorn locally) |
| `LOG_LEVEL` | `INFO` | JSON log level |
| `MODEL_DIR` | `backend` | Folder holding the model and content files |
| `UPLOAD_DIR` | `backend/uploads` | Where re-encoded uploads are stored |
| `UPLOAD_TTL_HOURS` | `24` | Uploads and analyses older than this are deleted |
| `MAX_UPLOAD_MB` | `10` | Maximum upload size (the web UI text assumes 10) |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:8000` | Comma-separated CORS origins (no `*`) |
| `RATE_LIMIT_PER_MIN` | `20` | Per-IP requests per minute for `/api/analyze` and `/api/chat` (0 = off) |
| `HF_HOME` | Hugging Face default | Cache folder for the CLIP weights |
| `HF_HUB_OFFLINE` | `0` | Set `1` to forbid network access once the weights are cached |
| `MAX_CONCURRENT_INFERENCE` | `2` | Parallel analyses |
| `ANALYZE_TIMEOUT_S` | `60` | Per-analysis timeout (504 afterwards) |
| `CLEANUP_INTERVAL_S` | `600` | How often expired uploads are removed |
| `STRICT_MODEL_CHECK` | `0` | `1` = refuse to start if the model cannot load or fails the checksum, class or version check. Otherwise the API starts "degraded" and `/api/analyze` returns 503 |
| `DATA_DIR` | `backend/data` | SQLite database and uploaded videos/listing images |
| `SESSION_SECRET` | dev default (warns) | Secret for signing login cookies; set your own for any public site |
| `COOKIE_SECURE` | `0` | `1` marks the login cookie Secure (use with HTTPS) |
| `SESSION_DAYS` | `7` | Login lifetime |
| `FRAME_ANCESTORS` | `'none'` | CSP `frame-ancestors` (set to `https://huggingface.co` for a Space) |

## Deployment notes
- **Hugging Face Space (Docker) or Render:** use the `Dockerfile`; expose port 8000 (`PORT`). Allow **at least 2 GB RAM**. Mount the approved Hugging Face cache read-only. The Docker build and startup use no checkpoint downloads. For a Space set `FRAME_ANCESTORS=https://huggingface.co`.
- Analysis results and community state are held in memory. Private uploads expire by default after 24 hours and the authenticated lesson state is persisted in SQLite. Configure a durable `DATA_DIR` for account data.
- Behind a proxy the per-IP rate limit sees the proxy's address; put rate limiting at the proxy for real deployments.

## API
Summary: `GET /api/health`, `/api/art-forms`, `/api/art-forms/{slug}`, `/api/lessons`, `/api/credits`, `/api/community`, `/api/portfolio`, `/api/analysis/{id}`; `POST /api/analyze`, `/api/chat`, `/api/community/{id}/like`, `/api/artworks`. Full request and response examples and error shapes: [`docs/API.md`](docs/API.md). Interactive docs at `/docs` when running.

## Project structure
```
backend/          FastAPI app (main, config, uploads, stores, chat, model_service, content),
                  model files, model_manifest.json
frontend/         React + TypeScript + Vite + Tailwind (src/, e2e/, public/assets/ = optimised images)
design-source/    Original illustrations and UI mockups (source of truth, not shipped)
scripts/          build_images.py, verify_model.py, download_model.py, calibrate_guard.py
ml/               train_clip_classifier.py (reproduces the model from data/<art_form>/*.jpg)
tests/            pytest suites
sample_data/      Sample and junk images, expected_results.json
docs/             TECHNICAL_DESIGN, MODEL_CARD, API, TEST_REPORT, UI_SPEC, IMAGE_INVENTORY, ASSET_CREDITS, ASSET_GAPS, screenshots
```

## Limitations
- Small model and dataset; Madhubani is weak; results on illustrations, sketches or photos can be wrong.
- The not-a-painting guard was calibrated on only seven images.
- Written studio lessons have no recorded videos. Community posts and likes are in memory and lack a moderation queue.
- The Hindi interface covers selected navigation and controls. Lessons and coach answers are in English.
- Content is not yet reviewed by traditional artists.

## Roadmap
More art forms (pottery and dance among them); artisan profiles and a directory; teaching and workshops; a marketplace with human verification; Madhubani data clean-up and more training data (including illustrations and phone photos); review of all content by practising artists.

## Team
Ashutosh Tanguria, Prithika Banerjee, Shreesh Tripathi, IIT Kharagpur.

## Licence and credits
Code: MIT (`LICENSE`). Third-party software: `THIRD_PARTY_NOTICES.md`. Images and data keep their own licences: `docs/ASSET_CREDITS.md`, `backend/image_credits.csv` and the app's Credits page. Illustrations are AI-generated.

### Phase 4 research workspace

Sign in and open **Account → Research & practitioner review** to access optional consent, practitioner reviews and adult educational pilots. Coordinator access requires the server-side staff command and an existing account. Start with the [Phase 4 handoff](docs/PHASE_4_REPORT.md) and [coordinator setup](docs/RESEARCH_DATA_GOVERNANCE.md).

### Phases 5–8 local handoff

See [the implementation and verification report](docs/FINAL_PRODUCT_IMPLEMENTATION.md) for the hybrid analysis, offline learning, artisan studio, workshops, test checkout, verification, moderation and operations flows. The existing four-class CLIP path uses the approved local cache. The release notes identify remaining production and research validation.
