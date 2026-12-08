# API reference

Base URL: the same origin as the site (`http://localhost:8000` in production mode, proxied from Vite in development). All responses are JSON. Interactive docs: `/docs`.

## Error shape
Every error, including 404 and validation errors, looks like this. Stack traces are never sent to clients (they go to the server log with the request id).

```json
{ "error": { "code": "model_unavailable", "message": "Analysis is temporarily unavailable. Please try again later." } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_request` | Missing field or wrong type |
| 400 | `art_form_required`, `unknown_art_form` | `art_form` missing or not one of the six slugs |
| 400 | `empty_file`, `file_too_large`, `unsupported_type`, `unreadable_image`, `image_too_small`, `too_many_pixels` | Upload checks (below) |
| 404 | `not_found`, `art_form_not_found`, `analysis_not_found`, `post_not_found` | Unknown route or id (analysis ids expire after 24 h) |
| 413 | `request_too_large` | Request body more than about 11 MB |
| 429 | `rate_limited` | Too many requests; `Retry-After` header set |
| 503 | `model_unavailable` | The model did not load |
| 504 | `timeout` | Inference took longer than `ANALYZE_TIMEOUT_S` |
| 500 | `internal_error` | Unexpected; see server log |

Every response has an `X-Request-ID` header (send your own to correlate logs).

## Endpoints

### `GET /api/health`
```json
{ "status": "ok", "version": "1.1.0", "model_loaded": true, "clip_model": "openai/clip-vit-base-patch32",
  "sklearn_version": "1.6.1", "classes": ["gond","madhubani","pattachitra","warli"],
  "model_version": "CLIP openai/clip-vit-base-patch32 + LogisticRegression (sklearn 1.6.1)", "error": null }
```
`status` is `"degraded"` with `model_loaded: false` and an `error` text if the model could not load. The API still serves content.

### `GET /api/art-forms`
`{"art_forms": [{"slug","name","subtitle","category","image_slug","automated_supported","origin","quote","overview"}]}`. Six entries. `image_slug` is a key into the frontend image manifest, or `null` when unavailable. Phase 1 includes a licensed Pattachitra reference.

### `GET /api/art-forms/{slug}`
Slug is case-insensitive. Adds `key_characteristics[]` (`id,title,description,tip`), `materials_and_techniques[]`, `common_mistakes[]`, `next_exercise`, `gallery[]` (`{title,image_slug}`; may be empty). Unknown slug: 404 `art_form_not_found`.

### `GET /api/lessons` and `GET /api/lessons/{id}`
Fifteen lesson records across the six forms. Each record includes `id`, `title`, `art_form`, `summary`, `status: "available"`, `stage`, `minutes` (reading and practice estimate), `materials[]`, `steps[]`, `technique_note`, `practice`, `sources[]` and `automated_supported`. The catalogue also retains `common_mistakes`, `practice_exercises` and `tips`. Detail returns one item or `404 lesson_not_found`.

### `GET /api/learning-progress`
Requires a signed-in account. Returns a map of lesson IDs to `{saved, completed, practised, viewed_at}`. Guest progress stays in browser storage.

### `POST /api/learning-progress/{id}`
Requires a signed-in account and accepted origin. Patch fields in `{saved?, completed?, practised?, viewed?}`; omitted fields are preserved. `viewed: true` records the current UTC timestamp. Unknown lessons return 404.

### `POST /api/analyze` (multipart/form-data)
Fields: `image` (file, required), `art_form` (slug, required), `user_note` (optional, 500 chars max), `language` (ignored; always English).

Upload rules (identical on the client, `frontend/src/lib/validate.ts`): JPG, PNG or WEBP **verified by content** (the file name and `Content-Type` are not trusted); at most 10 MB; shortest side at least 30 px (224 px or more recommended); at most 40 megapixels; EXIF rotation applied; CMYK, greyscale, palette and alpha converted to RGB (alpha flattened on white); animated WEBP/APNG uses the first frame; corrupt or truncated files get a 400. The stored copy is re-encoded (metadata dropped) under a random id; the original file name is never used.

Example response (`overall_score` is always `null`):
```json
{
  "id": "3f2c...32 hex", "image_url": "/uploads/3f2c....jpg", "created_at": "2026-10-27T15:04:05Z",
  "target_art_form": "warli", "target_name": "Warli Painting", "automated_supported": true,
  "model_version": "CLIP openai/clip-vit-base-patch32 + LogisticRegression (sklearn 1.6.1)",
  "probabilities": {"gond": 0.01, "madhubani": 0.10, "pattachitra": 0.16, "warli": 0.74},
  "predicted_art_form": "warli", "style_match_score": 0.74, "overall_score": null,
  "overall_assessment": "The model's closest style is Warli (74%). This is a style-similarity estimate, not a judgement of quality or authenticity.",
  "style_match_comment": "Classifier probability for Warli Painting: 74%. These are model outputs, not measures of artistic correctness.",
  "looks_like_artwork": true,
  "confidence_note": "A rough estimate from a small model (about 79% accuracy in cross-validation). It can be wrong.",
  "warnings": [],
  "strengths": ["Tentative visual signal consistent with ..."],
  "areas_for_improvement": [{"feature","issue","why_it_matters","fix"}],
  "feature_checks": [{"id","title","status":"present|weak|unsure|manual_review","description","tip"}],
  "next_exercise": "...", "reference_image_slug": "warli", "user_note": null, "language": "English"
}
```
- `style_match_score` is the model's probability for the **chosen** style, 0 to 1. Show it as "Style similarity", never as a score out of 100.
- `unsure` = the check is not reliable; show "Unable to assess". Only 4 of 20 checks can be `present` or `weak`.
- If `looks_like_artwork` is `false` (the image looks like a photo, screenshot, document or blank page): `probabilities` is `{}`, `predicted_art_form` is `null`, no feature checks. Show `overall_assessment` instead of an estimate.
- Kalamkari and pottery: `automated_supported: false`, `probabilities: {}`, `predicted_art_form: null`, every check has status `manual_review`. No probabilities are ever invented.
- `confidence_note` starts with "Low confidence" when no class reaches 50%.

When `VISION_ADVANCED_FEEDBACK_ENABLED=1`, responses can include `advanced_analysis` (schema `1.0`) with photo visibility, palette, typed evidence, credited references, review state and an exercise. A degraded style model in opt-in mode can still yield photo and lesson guidance. The base response continues to work for older clients.

### `GET /api/models/status`
Reports active legacy readiness and optional reference retrieval status. An authorised development request can also see review-head metadata. Review execution uses allowlisted fixtures and a bearer token. See the [operator guide](ml/PHASE_2BCD_HANDOFF.md#controlled-review-and-promotion).

### `GET /api/analysis/{id}`
The same object as above, available to its owner through the signed-in session or an opaque HttpOnly guest cookie. Unauthorised, unknown, malformed or expired IDs return 404. Records are bounded (500) and expire after `UPLOAD_TTL_HOURS`. Results are volatile across restarts.

### `DELETE /api/analysis/{id}`
The owner may delete a review and its stored image. Returns 204 on success or 404 for an unavailable review. A previously shared attachment becomes unavailable.

### `GET /uploads/{id}.jpg`
The stored, re-encoded image, served only to the owner with `Cache-Control: private, no-store`. Deleted after the TTL. The audio and image policies permit same-origin microphone and camera controls.

### `GET /api/coach/status`
Returns `{external}` with `local`, `available` or `unavailable`. No secrets or provider settings are returned.

### `POST /api/chat`

Send `{message, thread_id?, request_id?, account_id?, guest_done?, allow_external?}`. A saved thread requires a unique 32-character lowercase hexadecimal request ID. Retrying with the same ID and message returns the stored response. A concurrent edit can yield `409 thread_changed`. A guest can provide up to 30 completed or practised lesson IDs from browser progress. Signed-in progress comes from SQLite. Use `account_id: 0` to assert a guest session.

For compatibility, stateless calls accept `art_form`, `lesson_id`, `analysis_id` and `previous_analysis_id`. For a saved thread the server uses the stored context. The coach uses up to 500 characters of a question and rejects bodies over 16 KiB or message strings over 2,000 characters. Private reviews must belong to the session. Unavailable stateless review context returns a notice and public guidance.

Responses include `response`, `art_form`, `intent`, `language`, `provider`, `evidence[]`, `observations_used[]`, `uncertainty[]`, `practice_exercises[]`, `recommended_lessons[]`, `sources[]` and `suggestions[]`. Legacy `art_name`, `references[]` and `lesson` remain available. Observations identify the reported field and its limitations. Evidence ranks are search positions.

### `/api/coach/threads`

- `GET` returns recent conversation IDs and titles for the current visitor. For guests it also establishes the browser's private visitor cookie.
- `POST` creates a conversation with a client-generated hex `id` and optional `account_id`, `art_form`, `lesson_id`, `analysis_id` and `previous_analysis_id`. Unavailable or foreign reports produce `404`.
- `GET /{id}` resumes with the recent turns, lesson, preferences and an authorized review preview when available.
- `PATCH /{id}` accepts `title`, `art_form`, `detach_review`, `preferences` or `account_id`. Preferences contain `language` (`auto`, `en`, `hi`), `level` (`beginner`, `familiar`, `intermediate`, `exploring`), `goal` (180 characters) and `minutes` (5–180 or null).
- `DELETE /{id}` removes the conversation and its turns. Other owners receive the same `404` as for a missing conversation.

Coach replies and thread routes are private and non-cacheable. Thread writes share the coach rate limit. The server keeps up to 30 conversations per visitor and 24 recent turns per conversation.

### `GET /api/community`
Returns the newest posts with `is_sample`, `is_mine` and `liked_by_me`. The latter two fields are evaluated for the requester. Counts and posts are bounded in memory and reset on server restart.

### `POST /api/community/{id}/like`
`{liked: true|false}` sets the visitor's like. Missing body means true. Returns `{id, likes, liked_by_me}`. Repeated identical changes for one visitor are idempotent.

### `POST /api/artworks` and `GET /media/community/{post_id}.jpg`
Posting requires a title of 3–80 characters and an art form. Optional `analysis_id` must refer to a still-available review the visitor owns and match its form. An attached image is served through the public community media route until expiry. The private analysis object, private media path and learner note are omitted from posts.

### `GET /api/portfolio`
`{"user":{"name":"Guest","bio":"..."},"storage":"browser"}`. A guest's history and saved items live in the browser (`localStorage`); the server never lists other people's analyses.

### `GET /api/credits`
`{"credits":[{"title","source_url","license","author","art"}], "note": "..."}`. From `backend/image_credits.csv` with author HTML reduced to plain text.

## Limits and headers
Rate limit: `RATE_LIMIT_PER_MIN` requests per minute per IP on `/api/analyze` and `/api/chat` (0 disables). CORS only allows `ALLOWED_ORIGINS` (never `*`). Responses carry `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and a `Content-Security-Policy` (`FRAME_ANCESTORS` controls embedding).

## Changes from the first version
`image` URLs became `image_slug` keys; `reference_artwork` became `reference_image_slug`; `reference_gallery` became `gallery`; `/api/portfolio` no longer returns analyses; `/api/credits` and `like` bodies are new; the seeded sample analysis and "Ananya S." were removed. New response fields: `looks_like_artwork`, `confidence_note`, `warnings`.

Phase 1 art-form details add `region`, `cultural_context` and institutional `sources[]`. Guidance-only uploads return written feedback even when CLIP is unavailable.
