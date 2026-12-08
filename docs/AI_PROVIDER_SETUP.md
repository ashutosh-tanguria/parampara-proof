# Optional hosted AI

The default is local. Put the following in your private project-root `.env`, fill the key, then restart FastAPI.

```dotenv
AI_COACH_PROVIDER=openai-compatible
AI_COACH_BASE_URL=https://api.groq.com/openai/v1
AI_COACH_MODEL=openai/gpt-oss-20b
AI_COACH_API_KEY=
AI_COACH_TIMEOUT_SECONDS=8
AI_COACH_MAX_OUTPUT_TOKENS=450
AI_COACH_REASONING_EFFORT=low
AI_ANALYSIS_ENHANCEMENT_ENABLED=1
```

Groq documents Chat Completions, Bearer auth, JSON Object and JSON Schema output, and low, medium and high reasoning effort for GPT-OSS 20B. The app uses JSON Object mode plus backend validation so it can use a wider range of compatible providers. Costs and account limits depend on the host. [Groq model](https://console.groq.com/docs/model/openai/gpt-oss-20b) · [Chat Completions](https://console.groq.com/docs/api-reference#chat-create) · [Structured outputs](https://console.groq.com/docs/structured-outputs)

- Check `curl -fsS http://127.0.0.1:8000/api/coach/status`. `available` means the configuration passed local checks.
- In Art Coach, ask an eligible general English question such as “What materials are used in Warli?” and explicitly allow sending that turn. Look for the external answer provenance.
- Run an artwork review, check its separate sharing control and request an explanation. The local practice plan is available even when an enhanced explanation falls back.
- Switch to `AI_COACH_PROVIDER=local` and restart to disable all external generation. To disable only artwork requests, set `AI_ANALYSIS_ENHANCEMENT_ENABLED=0`.
- To switch vendors, change the endpoint, model and key. The host must be on `AI_COACH_ALLOWED_HOSTS` and use HTTPS on port 443. OpenRouter can use its Chat Completions base at `https://openrouter.ai/api/v1` with a compatible JSON-capable model. This configuration opts out of OpenRouter provider fallbacks and restricts routing to providers that deny data collection. Development-only loopback inference requires `AI_COACH_ALLOW_LOOPBACK=1` and a literal `127.0.0.1` or `[::1]`.

[OpenRouter API reference](https://openrouter.ai/docs/api_reference/overview)

The server rejects redirects, limits retries to designated upstream failures, and records estimated token reservations and response status without logging messages or keys. Daily attempt, monthly estimated token and per-process concurrency caps are in `.env.example`. A successful provider response does not guarantee it passed application validation. No live credential was exercised.

Before learner activation, record the provider model, response time, fallback result and whether the response passed structure and evidence validation. Keep the test synthetic and use explicitly authorized quota. The Studio step Coach and course passage lookup always use local authored guidance.
