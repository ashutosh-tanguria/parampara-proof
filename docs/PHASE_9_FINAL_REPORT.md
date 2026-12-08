# Phase 9 implementation and release report

## Checkpoint and gap inventory

| Status at 3b33b8a | Scope |
| --- | --- |
| Existing implementation with regression evidence | CLIP reports, local and optional hosted evidence explanations, curated lessons, opt-in offline reader, journals and portfolio, approved artisan profiles, free bookings and mentorship, private messaging, marketplace inventory and test orders, verification, moderation and isolated consensual research. |
| Existing functionality to extend | Hosted AI validation, complete regional copy, paid teaching, order fulfilment, scoped course retrieval, accessibility and release verification. |
| New application work | Guided projects and digital practice, instructor-built curricula, structured enrollment and assignments, teaching transaction and reporting infrastructure, institutional education. |
| Provider and owner activation | Hosted AI credentials, verified merchant test and live accounts, settlements, production infrastructure and legal review. |
| Human evidence | Practitioner review of new lesson content, independent learning evaluation, institutional determination, real device and assistive technology testing. |

The protected eight-artifact manifest matched at baseline. Work is confined to the existing FastAPI, React and SQLite application.

## Implemented and reused

| Area | Result in the local checkpoint |
| --- | --- |
| Interactive education | Twelve original projects across six traditions. Illustrated roadmaps, animated playback, drawing and colouring, written physical practice, local step Coach, account progress and private reflections. |
| Creator teaching | Approved artisans can publish and archive courses, author modules and ordered lessons, link a public visual project or credited YouTube resource, accept written assignments and provide feedback. |
| Commerce | Free and sandbox-paid course access, local paid workshop and mentorship reservations, central order history, full refunds and reversible teaching earnings. Existing marketplace stock reservation and signed payment reconciliation are reused. |
| Intelligence | Frozen CLIP, existing hybrid reports and optional hosted provider. The Studio Coach uses the active published step. The local course Coach reuses BM25/keyword fusion over the authorized lesson. |
| Trust and operations | Adult classrooms, account-bound invitations, free course assignments, scoped progress reports, notifications, deletion requests, data exports, correlated audit events and database-derived operation counts. Existing private messaging, moderation and research controls remain active. |

Migrations 013–017 add guided progress, teaching and ledger records, classroom membership, notifications, deletion requests and audit correlation. A read-only backup and restore verified SQLite integrity and preserved counts in 15 account and research tables. An initial test import opened the default local database and applied additive migrations before the test bootstrap was isolated. Later tests used isolated data directories.

## Model and dependency verification

- All eight protected artifact hashes matched. The same cached CLIP revision and frozen classifier remained active.
- Across seven existing fixtures, the largest absolute deltas were 2.38 × 10⁻⁷ in the 512-dimensional embeddings, 2.98 × 10⁻⁷ in guard probabilities and 3.26 × 10⁻⁷ in classifier probabilities. Top classes matched for all seven.
- Python and npm audits reported zero known advisories in the tested environment. Ruff, TypeScript, ESLint and production build passed. Python recorded 164 passes, one known Gond expected failure and one intentionally excluded classifier-fitting test. Vitest recorded 30 passes.
- The built entry JavaScript was approximately 113 kB gzip and the Studio route approximately 9.4 kB gzip.

[Security remediation](SECURITY_REMEDIATION.md) · [Browser evidence](evidence/phase-09/README.md)

## Browser regression

The first full-matrix attempt recorded 225 passes, 11 failures, two configured skips, two interrupted cases and 222 unrun cases when the run was stopped for the expedited handoff. The failures concerned eight mode-specific artwork assertions, one duplicated fixture locator and two Chromium requests that reported a network change.

The subsequent focused desktop/mobile run had 50 passes and two Madhubani assertion failures. Both Madhubani cases passed after the advanced test was updated to verify either the style estimate or the existing uncertainty state. The final targeted route and classroom run recorded four passes and two configured skips. The final mobile Studio and commerce run recorded five passes. Together these runs verified all observed failing cases. The complete matrix remains unfinished.

## Remaining scope

The local engineering checkpoint is usable. Phase 9 product and release completion remains open.

- Marathi, Odia, Bengali and Hindi navigation has partial coverage. Studio lesson content, the local Coach and substantial course, commerce and operational copy remain English. Practitioner review is pending.
- Creator-authored visual asset uploads, learner photo checkpoints, artwork attachments to assignments, course/media moderation and versioning, unified discovery, expanded commerce and business analytics remain open.
- Public guest Studio practice works offline after saving the pack. Signed-in progress, paid content and offline account synchronization require more work.
- Institutional learning supports adult groups and free assigned courses. Contracts, paid institutional entitlements and coordinator delegation are open.
- Host deployment, containers, provider activation and settlements, physical devices, screen readers, and legal and institutional approval remain pending. No remote push, public deployment, real sale or payout occurred.

[Studio guide](INTERACTIVE_ART_STUDIO.md) · [Creator Studio](CREATOR_STUDIO_GUIDE.md) · [Commercial operations](COMMERCIAL_OPERATIONS.md) · [Production readiness](PRODUCTION_READINESS.md) · [Owner activation](OWNER_ACTIVATION_CHECKLIST.md)

## Local startup

Run from the repository root with the installed Python environment and approved local CLIP cache.

```bash
npm --prefix frontend ci
npm --prefix frontend run build
mkdir -p .pytest_cache/phase9
local_run=$(mktemp -d "$PWD/.pytest_cache/phase9/demo.XXXXXX")
APP_ENV=development DATA_DIR="$local_run/db" UPLOAD_DIR="$local_run/uploads" \
  PAYMENT_MODE=local_test HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 \
  .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Open [the Studio](http://127.0.0.1:8000/interactive-studio), [courses](http://127.0.0.1:8000/courses) or [Creator Studio](http://127.0.0.1:8000/creator-studio).
