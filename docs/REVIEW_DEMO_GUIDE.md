# Parampara Proof review demo · 8 December 2026

## Start locally

Use Python 3.12 and Node 22.12 or newer. Run these commands from the project root.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements-dev.txt
npm --prefix frontend ci
python scripts/download_model.py
HF_HUB_OFFLINE=1 bash scripts/run_demo.sh
```

On Windows use `py -3.12 -m venv .venv`, activate `.venv\Scripts\Activate.ps1`, run the same install and download commands, set `$env:HF_HUB_OFFLINE = "1"` and run `.\scripts\run_demo.ps1`. On a machine with the model cache and dependencies already ready, only the last startup command is needed. The Linux startup path is covered by local verification. PowerShell needs a Windows run.

Open `http://localhost:8000`. Before sharing your screen, check `http://localhost:8000/api/health` for `"model_state":"ready"`. The first download is roughly 600 MB. Wait for readiness before using the automated review. Use the same origin for the whole demo so the guest session cookies are available.

## Five-minute sequence

1. Open Home, choose **Explore Art Forms**, then open **Warli**. Show the regional context and the credited reference in Gallery.
2. Choose **Start a lesson**. Open the drawing workspace or go to **Human Figures** for the joined-triangle exercise. Save the lesson and mark an exercise complete. Open Learn or Portfolio to show progress.
3. Open **Analyse** and select the Warli classroom sample. Keep Warli selected and submit. Point out the predicted style, the probabilities, the image comparison and one feature you can check yourself. The sample demonstrates the workflow. Its result does not measure the model's accuracy.
4. Choose **Ask the Art Coach** from the result and ask “What should I practise next?” or “Why is the model uncertain?” Open the lesson from the answer.
5. At a 390 px mobile viewport, use **Learn** and **Analyse** in the bottom bar. Show **Artisans** from the header menu if time permits. One seeded tutorial opens an illustrated lesson. Marketplace and enquiry items carry demo labels.

Local-only demo usernames include `demo.learner@example.com` and `demo.warli@example.com`. Password for both is `Demo-Pass-2026`. Use the learner login to show SQLite-backed lesson progress. If demonstrating messaging, sign into the craftsperson account in a separate browser profile after sending an enquiry from the learner account.

## Backup if the classifier cannot load

The Warli lesson, local coach, and all other educational pages work while the model starts. Use the Kalamkari or pottery upload to show written self-review without CLIP. Open the [captured Warli review](screenshots/phase-1/analysis-results-desktop.png) and identify it as a previously completed analysis. Keep the external coach disabled for the main demo.

Explain the limits openly. The original model supports four styles and four of twenty feature checks met the team's reliability criteria. Madhubani remains weak. The legacy Gond sample's mismatch is still an expected regression-test failure. Reviews expire and are lost when the API restarts. See [known limitations](KNOWN_LIMITATIONS.md).


## Phase 3 coach walkthrough

1. Open **Warli → Ask the Art Coach** and ask how to draw human figures. Expand **Reading sources**, open the lesson, then return and ask a follow-up.
2. Mark a lesson complete. From Portfolio choose **Plan my next practice**. Ask what to practise next and mark the suggested lesson exercise practised.
3. In an opt-in artwork review, choose **Ask the Art Coach** and ask what the palette shows. Ask whether it can assess a specific motif, then compare the answer with the review’s available evidence.
4. Rename the chat, refresh to resume it, and delete a test conversation from the sidebar. Try a Hindi or Hinglish question and check the language preference and source-language note.

[Setup and provider configuration](AI_COACH_SETUP.md) · [Desktop](screenshots/phase-3/coach-desktop.png) · [Mobile emulation](screenshots/phase-3/coach-mobile.png)

## Phase 4 synthetic walkthrough

With cached weights and the frontend built, use a fresh local database for the demo. The browser scenario creates its own test accounts.

```bash
demo_dir="$(mktemp -d)"
project_dir="$PWD"
cd frontend
DATA_DIR="$demo_dir/data" UPLOAD_DIR="$demo_dir/uploads" PP_RESEARCH_DEMO=1 \
PP_RESEARCH_E2E_DATA="$demo_dir/data" E2E_PORT=8144 \
PP_RESEARCH_EVIDENCE="$project_dir/docs/evidence/phase-04" \
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHON="$project_dir/.venv/bin/python" \
npm run test:e2e -- research.spec.ts
```

The walkthrough starts with a private analysis, then records consent, assigns a specialist, saves an independent feature observation and returns a human practice recommendation. It also opens a tutorial-only pilot, exercises baseline and follow-up, moderates a cultural correction, exports a synthetic dataset and confirms withdrawal blocks later access. The [screenshots](evidence/phase-04/README.md) show the local demo.

### Mentor review

- Classification accuracy estimates style similarity on particular images. Educational evidence requires comparable practice, baseline and follow-up work, and transparent assessment of learning objectives.
- Practitioners define culturally appropriate criteria and can dispute the AI. The review order limits anchoring. Moderation records the correction and preserves attribution.
- The tutorial comparison uses the same core lesson. Report paired criterion changes, missing assessments, attrition and separate questionnaire findings.
- Feature annotations describe visible observations. They preserve variation, uncertainty and reviewer disagreement and can support later Colab research.
- Granular consent, specialist authorization and export provenance keep private learning distinct from research use. The demo and its archive are labelled synthetic.
- The existing classifier is frozen. Engineering tests verify behavior. Institutional review, real participation, consented beginner work and physical accessibility tests are still needed.
