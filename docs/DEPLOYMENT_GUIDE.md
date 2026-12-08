# Local startup and deployment preparation

Run from the repository root. The development environment must already have the approved CLIP cache and Python dependencies installed. See the README setup for dependency installation.

```bash
npm --prefix frontend ci
npm --prefix frontend run build
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 .venv/bin/python -m scripts.database_maintenance migrate
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Open `http://127.0.0.1:8000`. `/api/health` provides liveness and the model state. `/api/ready` returns HTTP 503 until the SQLite and model checks succeed. For Vite development, run `npm --prefix frontend run dev` alongside FastAPI. Installable offline learning uses the built application on localhost or HTTPS.

**Compose** accepts an existing readable Hugging Face cache set via `PP_HF_CACHE`. The image verifies the bundled artifacts and stays offline for model loading. The non-root app uses data and upload volumes and a read-only image filesystem for the approved artifacts and a read-only mount for the cached encoder. This environment had no Docker engine for image testing.

**Staging and production** use `APP_ENV=staging` and `APP_ENV=production` respectively, `COOKIE_SECURE=1`, a unique 32+ character `SESSION_SECRET`, and explicit trusted HTTPS origins. Check certificate paths, forwarded headers, bandwidth and body limits with [the proxy example](../deploy/nginx.conf.example). Keep a single worker until temporary artwork storage and worker-local inference limits have been redesigned for multiple processes. Use host log collection for structured application events. Place credentials outside the image and restrict access to logs, databases, uploads and backups.

**Migrations and recovery** use a pre-release SQLite backup and consistent uploaded-file snapshot. Stop writes when taking a combined database and file backup. Test restoration to a new path with:

```bash
.venv/bin/python -m scripts.database_maintenance backup /secure/parampara-before.db
.venv/bin/python -m scripts.database_maintenance verify /secure/parampara-before.db
.venv/bin/python -m scripts.database_maintenance restore /secure/parampara-before.db --target /secure/restored-app.db
```

For rollback, stop the app, restore the verified database and matching files onto the previous release, then check readiness and run a read-only smoke test. Preserve the failed release state separately for diagnosis. Schedule private-upload cleanup, backup rotation and access review according to the deployment's approved retention policy.

The session upgrade preserves accounts and data. Existing sessions expire at rollout and users sign in again to receive new revocable cookies.
