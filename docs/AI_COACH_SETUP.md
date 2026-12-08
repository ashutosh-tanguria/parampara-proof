# Art Coach setup

Run from the repository root after installing the [project dependencies](../README.md#setup).

```bash
npm --prefix frontend run build
.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/chat`. The default local coach uses the curated lessons, existing SQLite progress and authorized report evidence. It works while the production image model is starting. To try the opt-in palette, photo-quality and credited reference observations, stop the server and run:

```bash
VISION_ADVANCED_FEEDBACK_ENABLED=1 .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

New conversations are saved in the app database. Account conversations follow the signed-in account. Guest conversations are scoped to the browser’s visitor cookie and expire after 30 days of inactivity or when the browser loses the cookie. Earlier browser-only conversations are available as a read-only archive in the sidebar. The voice button uses browser speech services on request. Speech recognition may send audio to the browser vendor.

## Optional Chat Completions provider

Set these variables in the server environment or your private project-root `.env`, then restart FastAPI. This is an example for a compatible endpoint. Use a model your account supports for JSON Chat Completions.

```dotenv
AI_COACH_PROVIDER=openai-compatible
AI_COACH_BASE_URL=https://api.groq.com/openai/v1
AI_COACH_MODEL=
AI_COACH_API_KEY=
AI_COACH_TIMEOUT_SECONDS=8
AI_COACH_MAX_OUTPUT_TOKENS=450
```

Use the base URL without `/chat/completions`. HTTPS is accepted, with HTTP available on loopback for local gateways. The status endpoint reports configuration availability. [Groq Chat Completions API](https://console.groq.com/docs/api-reference#chat-create)

For an eligible general English question, select **Send this question to the configured AI provider** before submitting. The single request contains the current question, the retrieved public teaching text and allowed source IDs. Artwork, progress, learning goals and conversation history stay local. The consent resets on submission. Timeout, configuration, network, rate-limit and output-validation failures return the structured local answer. The application supplies the reading and lesson links. A controlled fixture verified these paths. Live provider behaviour remains untested.

See the [Phase 3 report](PHASE_3_PROGRESS.md) for retrieval, privacy, evidence policy and evaluation.
