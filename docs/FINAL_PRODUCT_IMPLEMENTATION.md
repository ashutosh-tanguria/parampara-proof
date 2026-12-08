# Parampara Proof phases 5–8 · local engineering handoff

The existing React, FastAPI and SQLite application now has hybrid artwork reports and an optional hosted explanation, public offline lessons, an account practice journal, the approved artisan directory, free workshops and mentorship, inventory and sandbox orders, verification records, moderation, and a role-gated operations workspace. The original catalogue, classifier, Art Coach, private analysis, messaging, and Phase 4 research workflows remain in use.

| Area | Entry points | Implementation |
| --- | --- | --- |
| Artwork and learning | `/analyse`, `/analysis/:id`, `/chat`, `/learn`, `/portfolio` | Provenance-labelled reports and three suggested exercises where available. Private saved practice plans and goal schedules. An opt-in offline reader only caches the public lesson pack. |
| Inclusion | `/language`, `/offline-lessons.html` | English and Hindi labels, draft Bengali, Odia and Marathi navigation, voice input choices where supported, offline navigation and keyboard focus. Major lesson and product copy has English fallback. |
| Artisans and teaching | `/artisans`, `/artisan-studio`, `/workshops`, `/api/studio` | Separate approvals, published profiles, seat reservations with concurrency protection, licensed-link meeting access, selected summary sharing, attendance and feedback. |
| Marketplace | `/marketplace`, `/orders`, `/api/shop` | Listings reuse, saved products, transactional reservations, order snapshots, signed webhook reconciliation, test refunds and seller feedback. |
| Trust and moderation | `/records`, `/verify/:id`, `/community`, `/operations`, `/api/trust` | Scope-specific printable records, revocable public status, documentary review, persistent interactions, report triage and accountable decisions. |
| Persistence and operations | `backend/migrations/005–012`, `deploy/`, `scripts/database_maintenance.py` | Versioned additive migrations, scoped role provisioning, revocable account sessions, provider quotas, structured application logs, database backup and verified restore. |

## Start and demonstrate

```bash
npm --prefix frontend ci
npm --prefix frontend run build
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

1. Register a learner. Open and complete a lesson, analyse a local or bundled sample, save the practice plan and find it in the portfolio. Disconnect after saving the public lesson pack and open a lesson in the offline reader.
2. Try a consented AI explanation if compatible Test Mode or hosted AI credentials are available. The local report and Art Coach work independently of those credentials. [Provider setup](AI_PROVIDER_SETUP.md)
3. On an isolated local database, register a craftsperson and a separate operator account. Run `.venv/bin/python -m scripts.product_staff OPERATOR_EMAIL administrator`. Submit artisan and seller applications, review them from `/operations`, publish a free workshop and book it from the learner account.
4. Set `PAYMENT_MODE=local_test` and restart. Create a listing with stock as the approved seller, reserve and run sandbox checkout from the learner’s Orders page. [Artisan and commerce guide](ARTISAN_AND_COMMERCE_GUIDE.md)
5. Request a participation or maker-declaration record, verify its public metadata, then review a community report through Operations. [Trust guide](TRUST_AND_VERIFICATION.md)

## Release boundaries

Live Groq and Razorpay Test Mode credentials, production payments, paid workshop activation, shipping, settlement and merchant arrangements remain open. The local fallback and signed payment logic have fixture coverage. Operator identity checks, course and translation review, broader content administration, and a formal appeal operation need operational follow-through. Actual participant enrolment, practitioner onboarding and institutional authorization remain pending. The included research and operator evidence uses isolated test fixtures.

Physical mobile, low-end-device performance, microphone and screen-reader validation remain open. Regional navigation is available, with native-speaker validation and full critical-flow translations outstanding. Compose and the proxy configuration are prepared for staging. The retained Transformers version has nine published advisories in the audited environment, which blocks public launch pending compatibility verification on a patched runtime.

Model and dataset work remains frozen, including new candidate activation. [Future model intake](FUTURE_MODEL_INTEGRATION.md) · [Deployment and backup](DEPLOYMENT_GUIDE.md) · [Hybrid architecture](HYBRID_AI_ARCHITECTURE.md) · [Terminology](ART_TERMINOLOGY.md)

## Verification and measured performance

The locally cached CPU model reproduced the existing Gond expected failure. The one classifier-fitting ML test was excluded by name. Protected hashes are checked with `sha256sum -c docs/PRODUCT_MODEL_SHA256.txt`. The upgrade and backup test restores a populated legacy database to a new file and checks its account and lesson state.

The 51-document authored retrieval benchmark found the expected result at rank 1 in 50/54 cases and within rank 4 in 54/54. Mean reciprocal rank was 0.960. No result crossed the selected tradition. Median retrieval was 0.024 ms. In 40 warm in-process requests against isolated SQLite, local Coach POST took a median 5.815 ms and p95 9.749 ms. The measured path used no external calls or image inference. The production entry JavaScript compressed to about 112 kB, with secondary routes split into separate chunks.

Runtime npm audit reported zero advisories. Python dependency remediation updated `filelock` and `setuptools` and reduced the scan from 44 findings in three packages to nine in the deliberately retained `transformers` pin. The app requires a new review of that runtime before public release. [filelock release](https://pypi.org/project/filelock/4.3.3/) · [setuptools release](https://pypi.org/project/setuptools/84.2.1/)

### Automated checks

- Python regression on the final tree passed 158 tests. One historical Gond case was an expected failure and one classifier-fitting test was deselected. Zero skips or unexpected failures.
- TypeScript, ESLint, Ruff, and production build passed. Vitest passed 30 tests.
- The focused Chromium run passed 12 desktop and mobile-emulated journeys covering advanced analysis, offline lessons, language switching, review and export, booking, sandbox checkout and private practice plans.
- The full browser suite recorded 249 passes, 205 configured skips and two portfolio locator failures. The locator was narrowed to the actual saved analysis link, and both corrected desktop and mobile tests passed on rerun.
- Keyboard focus, horizontal overflow, reduced motion and zoom are exercised in the browser suite. Automated passes cover the scripted flows. Physical assistive technology and a full conformance assessment remain open.

The [browser screenshots](evidence/product/README.md) use temporary fixture accounts. The [protected-artifact manifest](PRODUCT_MODEL_SHA256.txt) matched at baseline and final verification.
