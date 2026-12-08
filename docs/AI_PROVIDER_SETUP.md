# Hosted AI setup

The provider runs automatically once configured. Put the following in your private project-root `.env`, fill the key, then restart FastAPI.

```dotenv
AI_COACH_PROVIDER=openai-compatible
AI_COACH_BASE_URL=https://openrouter.ai/api/v1
AI_COACH_MODEL=openrouter/free
AI_COACH_API_KEY=
AI_COACH_TIMEOUT_SECONDS=25
AI_COACH_MAX_OUTPUT_TOKENS=1500
AI_ANALYSIS_ENHANCEMENT_ENABLED=1
```

Groq documents Chat Completions, Bearer auth, JSON Object and JSON Schema output, and low, medium and high reasoning effort for GPT-OSS 20B. The app uses JSON Object mode plus backend validation so it can use a wider range of compatible providers. Costs and account limits depend on the host. [Groq model](https://console.groq.com/docs/model/openai/gpt-oss-20b) · [Chat Completions](https://console.groq.com/docs/api-reference#chat-create) · [Structured outputs](https://console.groq.com/docs/structured-outputs)

- Check `curl -fsS http://127.0.0.1:8000/api/coach/status`. `available` means the configuration passed local checks.
- In Art Coach, ask a question such as “What materials are used in Warli?” Look for the AI Coach label. The backend retrieves notes locally and sends the selected public teaching text and a generated topic prompt. Raw questions and private reviews stay local.
- Run a new artwork review. When enhancement is enabled, hosted AI automatically generates a grounded explanation and practice focus from public content for the selected tradition. The upload, note, model observations and learner progress stay local unless the learner explicitly enables the disclosed visual-observations preference (which shares only minimized style probabilities, uncertainty flags and photo-quality guidance — never the image or personal note). The saved report works if the provider falls back.
- Switch to `AI_COACH_PROVIDER=local` and restart to disable all external generation. To disable only artwork requests, set `AI_ANALYSIS_ENHANCEMENT_ENABLED=0`.
- To switch vendors, change the endpoint, model and key. The host must be on `AI_COACH_ALLOWED_HOSTS` and use HTTPS on port 443. OpenRouter uses its Chat Completions base at `https://openrouter.ai/api/v1` with `data_collection: "deny"`. For the `openrouter/free` router, provider fallbacks across free endpoints and `reasoning: {"effort": "minimal"}` are enabled automatically; pinned models opt out of provider fallbacks. Development-only loopback inference requires `AI_COACH_ALLOW_LOOPBACK=1` and a literal `127.0.0.1` or `[::1]`.

[OpenRouter API reference](https://openrouter.ai/docs/api_reference/overview)

The server rejects redirects, limits retries to designated upstream failures, and records estimated token reservations and response status without logging messages or keys. Daily attempt, monthly estimated token and per-process concurrency caps are in `.env.example`. A successful provider response does not guarantee it passed application validation.

Before learner activation, record the provider model, response time, fallback result and whether the response passed structure and evidence validation. Keep the test synthetic and use explicitly authorized quota. The Studio step Coach also uses the configured provider automatically over published step guidance. Course passage lookup stays local.
