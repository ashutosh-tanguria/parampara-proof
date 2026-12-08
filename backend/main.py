"""Parampara Proof API. Run from the repository root: uvicorn backend.main:app"""
import asyncio
import contextlib
import json
import logging
import os
import re
import secrets
import time
import uuid
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import (
    activity,
    auth,
    classrooms,
    coach_provider,
    coach_threads,
    commerce,
    community_tools,
    ecosystem,
    hybrid,
    listings,
    messaging,
    studio_learning,
    teaching,
    trust,
    videos,
)
from . import chat as chat_module
from .coach_knowledge import SemanticSearch, documents, normalize
from .coach_workflow import FOLLOWUP, Preferences, answer
from .config import DEV_SECRET, Settings, load_settings
from .content import AUTOMATED, CATALOGUE, COMMON_MISTAKES, GALLERY, SAMPLE_POSTS, clean_quote, guidance_report, hero_image, load_credits
from .db import Database
from .errors import AppError, error_response, install_error_handlers
from .lessons import CONTEXT, LESSON_BY_ID, LESSONS, sources
from .model_service import Knowledge, ModelService, friendly_model_error
from .mudra.hand_detection import HandLocalizer
from .mudra.knowledge import ensure_corpus_file
from .mudra.model_service import MudraModelService
from .mudra.routes import create_mudra_router
from .observability import request_id_var
from .research import participation, reporting, reviews
from .research import store as research
from .stores import BoundedStore, RateLimiter
from .supplemental_knowledge import supplement
from .uploads import AnalysisBodyLimit, cleanup_uploads, decode_image, downscale, save_upload
from .vision import review as vision_review
from .vision.provider import analyze_with_evidence
from .vision.registry import VisionRegistry
from .vision.visual import assess_image, make_report, palette

log = logging.getLogger("parampara")
ID_RE = re.compile(r"^[0-9a-f]{32}$")
CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        data = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(record.created)), "level": record.levelname,
                "logger": record.name, "msg": record.getMessage(), "request_id": request_id_var.get()}
        for k in ("method", "path", "status", "ms", "art_form", "inference_ms"):
            if hasattr(record, k):
                data[k] = getattr(record, k)
        if record.exc_info:
            data["exc"] = self.formatException(record.exc_info)
        return json.dumps(data)


def configure_logging(level: str) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger("parampara")
    root.handlers = [handler]
    root.setLevel(level)
    root.propagate = False


class ChatRequest(BaseModel):
    message: str = Field(default="", max_length=2000)
    art_form: str | None = Field(default=None, max_length=40)
    lesson_id: str | None = Field(default=None, max_length=60)
    analysis_id: str | None = Field(default=None, max_length=32)
    previous_analysis_id: str | None = Field(default=None, max_length=32)
    allow_external: bool = False
    thread_id: str | None = Field(default=None, pattern=coach_threads.HEX_ID)
    request_id: str | None = Field(default=None, pattern=coach_threads.HEX_ID)
    account_id: int | None = None
    guest_done: list[str] = Field(default_factory=list, max_length=30)


class ProgressRequest(BaseModel):
    account_id: int | None = None
    saved: bool | None = None
    completed: bool | None = None
    practised: bool | None = None
    viewed: bool = False


class PracticeReflection(BaseModel):
    reflection: str = Field(default="", max_length=1500)


class LikeRequest(BaseModel):
    liked: bool = True


class ArtworkRequest(BaseModel):
    title: str
    art_form: str
    analysis_id: str | None = None


def clean_text(value: str | None, limit: int) -> str:
    return CONTROL_CHARS.sub("", value or "").strip()[:limit]


def create_app(settings: Settings | None = None, service: ModelService | None = None, load_model: bool = True,
               coach_semantic: SemanticSearch | None = None,
               mudra_service: MudraModelService | None = None,
               hand_localizer: HandLocalizer | None = None) -> FastAPI:
    """service: use an already-loaded model (tests). load_model=False: start without a model (503 on analyze)."""
    settings = settings or load_settings()
    if settings.production and (len(settings.session_secret) < 32 or settings.session_secret in {DEV_SECRET, "change-me-to-a-long-random-string"} or not settings.cookie_secure):
        raise RuntimeError("Production requires COOKIE_SECURE=1 and a unique SESSION_SECRET of at least 32 characters.")
    if not settings.production and os.getenv("PP_RESEARCH_DEMO") == "1":
        defaults = Settings()
        if (settings.data_dir.resolve() == defaults.data_dir.resolve()
                or settings.upload_dir.resolve() == defaults.upload_dir.resolve()):
            raise RuntimeError("PP_RESEARCH_DEMO requires dedicated DATA_DIR and UPLOAD_DIR paths.")
    configure_logging(settings.log_level)
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    Image.MAX_IMAGE_PIXELS = settings.max_pixels  # Pillow's own decompression-bomb guard

    vision = VisionRegistry(settings)
    analyses = BoundedStore(500)
    limiter = RateLimiter(settings.rate_limit_per_min)
    community_limiter = RateLimiter(settings.rate_limit_per_min)
    inference_jobs: set[asyncio.Task] = set()
    credits: list[dict] = []

    async def cleanup_loop(app: FastAPI):
        ttl = settings.upload_ttl_hours * 3600
        while True:
            await asyncio.sleep(settings.cleanup_interval_s)
            removed = cleanup_uploads(settings.upload_dir, ttl)
            purged = analyses.purge_older_than(ttl)
            await run_in_threadpool(coach_threads.purge, app.state.db)
            await run_in_threadpool(research.purge, app.state.db)
            await run_in_threadpool(commerce.cleanup, app.state.db)
            await run_in_threadpool(auth.purge_sessions, app.state.db)
            if removed or purged:
                log.info("cleanup removed %d files and %d analyses", removed, purged)

    def build_model() -> ModelService:
        svc = ModelService(settings.model_dir, app.state.knowledge)
        svc.load_clip(min(4, os.cpu_count() or 2))
        return svc

    async def load_model_task(app: FastAPI):
        """Load CLIP and the classifier. Runs in the background so the API (and the content pages) are available
        immediately while the approved cached weights are loading."""
        try:
            app.state.model = await run_in_threadpool(build_model)
            app.state.model_state = "ready"
            app.state.model_error = None
            log.info("model ready")
        except Exception as e:
            app.state.model_state = "failed"
            app.state.model_error = friendly_model_error(e)
            log.error("model could not be loaded: %s: %s", type(e).__name__, e, exc_info=True)
            if settings.strict_model_check:
                raise

    @contextlib.asynccontextmanager
    async def lifespan(app: FastAPI):
        try:
            app.state.knowledge = Knowledge(settings.model_dir)
            app.state.research_base_documents = (*documents(app.state.knowledge.kb), *supplement())
            app.state.research_semantic = coach_semantic
            research.refresh_knowledge(app)
            credits.extend(load_credits(settings.model_dir / "image_credits.csv"))
        except Exception as e:
            log.error("content files could not be read from %s: %s", settings.model_dir, e)
            raise RuntimeError(f"Content files are missing or unreadable in {settings.model_dir} ({e}). Is MODEL_DIR correct?") from e
        app.state.model = None
        app.state.model_error = None
        app.state.model_state = "loading"
        app.state.semaphore = asyncio.Semaphore(settings.max_concurrent_inference)
        loader = None
        if service is not None:
            app.state.model, app.state.model_state = service, "ready"
        elif not load_model:
            app.state.model_state, app.state.model_error = "failed", "Model loading is switched off."
        elif settings.strict_model_check:
            await load_model_task(app)  # refuse to start if the model cannot load
        else:
            loader = asyncio.create_task(load_model_task(app))
        task = asyncio.create_task(cleanup_loop(app))
        try:
            yield
        finally:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task
            if loader and not loader.done():
                loader.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await loader
            if inference_jobs:
                await asyncio.gather(*inference_jobs, return_exceptions=True)

    app = FastAPI(title="Parampara Proof API", description="Style-similarity checker and learning content for Indian folk art.", version=settings.version, lifespan=lifespan)
    install_error_handlers(app)
    app.state.settings = settings
    app.state.analyses = analyses
    app.state.mudra_model = mudra_service if mudra_service is not None else MudraModelService(
        settings.mudra_archive_path, settings.mudra_runtime_dir, enabled=settings.mudra_enabled,
    )
    app.state.hand_localizer = hand_localizer if hand_localizer is not None else HandLocalizer(settings.mediapipe_models_dir)
    ensure_corpus_file()
    app.state.db = Database(settings.data_dir / "app.db")
    posts = community_tools.PostStore(app.state.db, SAMPLE_POSTS)
    app.state.posts = posts
    gateway = coach_provider.Gateway(settings, app.state.db)
    app.state.coach_gateway = gateway
    with app.state.db.connect() as db:
        db.executescript(coach_threads.SCHEMA)
    research.install(app.state.db)
    app.state.auth_limiter = RateLimiter(max(1, settings.auth_rate_limit_per_min) if settings.production else settings.auth_rate_limit_per_min)
    if settings.session_secret == DEV_SECRET:
        log.warning("SESSION_SECRET is not set: using the built-in development secret. Fine for a local demo, NOT for a public site.")

    app.add_middleware(coach_threads.CoachBodyLimit)
    app.add_middleware(AnalysisBodyLimit, max_bytes=settings.max_upload_bytes + 1024 * 1024)
    if settings.trusted_hosts:
        app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.trusted_hosts, www_redirect=False)
    app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins, allow_credentials=False, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Content-Type"])

    @app.middleware("http")
    async def request_middleware(request: Request, call_next):
        rid = request.headers.get("x-request-id", "")[:64] or uuid.uuid4().hex[:12]
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,64}", rid):
            rid = uuid.uuid4().hex[:12]
        token = request_id_var.set(rid)
        start = time.perf_counter()
        try:
            length = request.headers.get("content-length")
            path = request.url.path
            limit = (videos.MAX_VIDEO_BYTES if path == "/api/videos/upload" else 4 * listings.MAX_IMAGE_BYTES if path.endswith("/images") else settings.max_upload_bytes) + 1024 * 1024
            coach_request = path == "/api/chat" or path.startswith("/api/coach/threads")
            research_request = path.startswith("/api/research/")
            if coach_request or path.startswith(("/api/shop", "/api/studio", "/api/trust", "/api/community", "/api/guided-projects", "/api/courses", "/api/classrooms", "/api/activity")):
                limit = 64 * 1024 if path.endswith("/webhooks/razorpay") else 16 * 1024
            if research_request and not re.fullmatch(r"/api/research/studies/[^/]+/artwork", path):
                limit = min(limit, 96 * 1024)
            if request.method in {"POST", "PUT", "PATCH"} and length and length.isdigit() and int(length) > limit:
                response = error_response(413, "request_too_large", "The request is too large.")
            else:
                response = await call_next(request)
            h = response.headers
            if coach_request or research_request or path.startswith(("/api/auth", "/api/shop", "/api/studio", "/api/guided-projects/", "/api/courses", "/api/classrooms", "/api/activity", "/api/trust", "/api/conversations", "/api/community", "/api/analysis", "/api/mudra/practice", "/api/mudra/progress", "/api/mudra/coach", "/api/mudra/analyze", "/api/mudra/localize", "/api/mudra/crops")):
                h["Cache-Control"] = "private, no-store"
            h["X-Request-ID"] = rid
            h["X-Content-Type-Options"] = "nosniff"
            h["Referrer-Policy"] = "strict-origin-when-cross-origin"
            h["Permissions-Policy"] = "camera=(self), geolocation=(), microphone=(self)"
            h["Content-Security-Policy"] = (
                "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; "
                f"font-src 'self' data:; connect-src 'self'; frame-src https://www.youtube-nocookie.com; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors {settings.frame_ancestors}"
            )
            log_path = "/api/analysis/{id}" if path.startswith("/api/analysis/") else "/uploads/{file}" if path.startswith("/uploads/") else path
            if path.startswith("/api/coach/threads/"):
                log_path = "/api/coach/threads/{id}"
            if research_request:
                log_path = "/api/research/{route}"
            if path.startswith(("/api/studio/", "/api/trust/", "/api/shop/", "/api/community/", "/api/courses/", "/api/classrooms/", "/api/activity/")):
                log_path = "/".join(path.split("/")[:3]) + "/{route}"
            log.info("request", extra={"method": request.method, "path": log_path, "status": response.status_code, "ms": round((time.perf_counter() - start) * 1000)})
            return response
        finally:
            request_id_var.reset(token)

    def rate_limit(request: Request) -> None:
        wait = limiter.check(request.client.host if request.client else "unknown")
        if wait:
            raise AppError(429, "rate_limited", "Too many requests. Please wait a moment and try again.", {"Retry-After": str(int(wait))})

    app.state.coach_rate_limit = rate_limit

    def kb() -> dict:
        return app.state.knowledge.kb

    # ---- health and content ---------------------------------------------------------------------------------
    def visitor(request: Request, response: Response | None = None) -> str | None:
        user = auth.current_user(request)
        if user is not None:
            return f"user:{user['id']}"
        token = request.cookies.get("pp_visitor", "")
        if re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
            return f"guest:{token}"
        if response is None:
            return None
        token = secrets.token_urlsafe(32)
        response.set_cookie("pp_visitor", token, max_age=30 * 86400, httponly=True, samesite="lax", secure=settings.cookie_secure)
        return f"guest:{token}"

    def owned_analysis(analysis_id: str, request: Request):
        saved = analyses.get(analysis_id, settings.upload_ttl_hours * 3600) if ID_RE.fullmatch(analysis_id) else None
        if saved and saved["owner"] == visitor(request):
            return saved["report"]
        return None

    app.state.owned_analysis = owned_analysis
    app.include_router(participation.router)
    app.include_router(reviews.router)
    app.include_router(reporting.router)

    def community_post(record: dict, owner: str | None) -> dict:
        post = {key: value for key, value in record.items() if not key.startswith("_")}
        post["is_mine"] = bool(owner and record.get("_owner") == owner)
        post["liked_by_me"] = bool(owner and owner in record.get("_likers", ()))
        if (record.get("_owner") or "").startswith("user:"):
            post["author_id"] = int(record["_owner"].split(":")[1])
        if record.get("_analysis_id") and not analyses.get(record["_analysis_id"], settings.upload_ttl_hours * 3600):
            post["image_url"] = None
        return post

    @app.get("/api/health")
    def health():
        svc: ModelService | None = app.state.model
        loaded = svc is not None and svc.ready
        return {
            "status": "ok" if loaded else ("loading" if app.state.model_state == "loading" else "degraded"),
            "version": settings.version,
            "model_loaded": loaded,
            "model_state": app.state.model_state,
            "clip_model": svc.clip_name if svc else None,
            "sklearn_version": svc.meta.get("sklearn_version") if svc else None,
            "classes": [str(c) for c in svc.clf.classes_] if svc else [],
            "model_version": svc.model_version if svc else None,
            "error": None if loaded else (app.state.model_error or "The model is still loading."),
        }

    @app.get("/api/ready")
    def readiness():
        with app.state.db.connect() as conn:
            conn.execute("SELECT 1 FROM product_migrations LIMIT 1").fetchone()
        ready = app.state.model is not None and app.state.model.ready
        return JSONResponse({"status": "ready" if ready else "degraded", "model_loaded": ready},
                            status_code=200 if ready else 503, headers={"Cache-Control": "no-store"})

    @app.get("/api/art-forms")
    def art_forms():
        out = []
        for slug, (subtitle, category, image) in CATALOGUE.items():
            info = kb().get(slug)
            if not info:
                continue
            out.append({"slug": slug, "name": info.get("name", slug.capitalize()), "subtitle": subtitle, "category": category, "image_slug": image,
                        "automated_supported": slug in AUTOMATED, "origin": info.get("origin", ""), "quote": clean_quote(info.get("quote")), "overview": info.get("overview", "")})
        return {"art_forms": out}

    @app.get("/api/art-forms/{slug}")
    def art_form_detail(slug: str):
        key = slug.lower().strip()
        info = kb().get(key)
        if not info or key not in CATALOGUE:
            raise AppError(404, "art_form_not_found", f"We could not find an art form called '{clean_text(slug, 40)}'.")
        return {
            "slug": key, "name": info.get("name", key.capitalize()), "image_slug": hero_image(key), "automated_supported": key in AUTOMATED,
            "origin": info.get("origin", ""), "quote": clean_quote(info.get("quote")), "overview": info.get("overview", ""),
            "key_characteristics": info.get("key_characteristics", []), "materials_and_techniques": info.get("materials_and_techniques", []),
            "common_mistakes": info.get("common_mistakes", []), "next_exercise": info.get("next_exercise", ""),
            "gallery": [{"title": t, "image_slug": s} for t, s in GALLERY.get(key, [])],
            "region": CONTEXT[key][0], "cultural_context": CONTEXT[key][1], "sources": sources(key),
        }

    @app.get("/api/lessons")
    def lessons():
        exercises, tips = [], []
        for slug in CATALOGUE:
            info = kb().get(slug, {})
            name = info.get("name", slug.capitalize())
            if info.get("next_exercise"):
                exercises.append({"id": f"ex-{slug}", "title": f"Practice exercise: {name}", "art_form": name.split(" ")[0].strip("/"), "steps": info["next_exercise"]})
            for c in info.get("key_characteristics", [])[:2]:
                tips.append({"art_form": name.split(" ")[0].strip("/"), "tip": c.get("tip", "")})
        return {"lessons": LESSONS, "common_mistakes": COMMON_MISTAKES, "practice_exercises": exercises, "tips": [t for t in tips if t["tip"]]}

    @app.get("/api/lessons/{lesson_id}")
    def lesson_detail(lesson_id: str):
        lesson = LESSON_BY_ID.get(lesson_id)
        if not lesson:
            raise AppError(404, "lesson_not_found", "This lesson could not be found.")
        return lesson

    @app.get("/api/learning-progress")
    def get_learning_progress(response: Response, user=Depends(auth.require_user)):
        response.headers["Cache-Control"] = "private, no-store"
        with app.state.db.connect() as db:
            rows = db.execute("SELECT lesson_id, saved, completed, practised, viewed_at FROM lesson_progress WHERE user_id = ?", (user["id"],)).fetchall()
        return {r["lesson_id"]: {"saved": bool(r["saved"]), "completed": bool(r["completed"]), "practised": bool(r["practised"]), "viewed_at": r["viewed_at"]} for r in rows}

    @app.post("/api/learning-progress/{lesson_id}")
    def update_learning_progress(lesson_id: str, body: ProgressRequest, user=Depends(auth.require_user)):
        if body.account_id is not None and body.account_id != user["id"]:
            raise AppError(403, "account_changed", "Your signed-in account changed. Reload the lesson and try again.")
        if lesson_id not in LESSON_BY_ID:
            raise AppError(404, "lesson_not_found", "This lesson could not be found.")
        viewed_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()) if body.viewed else None
        with app.state.db.connect() as db:
            db.execute("""INSERT INTO lesson_progress (user_id, lesson_id, saved, completed, practised, viewed_at)
                          VALUES (?, ?, COALESCE(?, 0), COALESCE(?, 0), COALESCE(?, 0), ?)
                          ON CONFLICT(user_id, lesson_id) DO UPDATE SET
                            saved = COALESCE(?, saved), completed = COALESCE(?, completed),
                            practised = COALESCE(?, practised), viewed_at = COALESCE(excluded.viewed_at, viewed_at)""",
                       (user["id"], lesson_id, body.saved, body.completed, body.practised, viewed_at,
                        body.saved, body.completed, body.practised))
            if body.practised is True:
                research.record_practice(db, user["id"], lesson_id)
        return {"ok": True}

    @app.get("/api/credits")
    def credits_endpoint():
        return {"credits": credits, "note": (
            f"{len(credits)} images were collected from Wikimedia Commons for training. The cleaned training set used 132 of them; "
            "the list does not record which. Attribution is required for CC BY and CC BY-SA licences.")}

    async def run_inference(operation):
        semaphore = app.state.semaphore
        start = time.perf_counter()
        try:
            await asyncio.wait_for(semaphore.acquire(), timeout=settings.analyze_timeout_s)
            job = asyncio.create_task(run_in_threadpool(operation))
            inference_jobs.add(job)

            def release_slot(task):
                inference_jobs.discard(task)
                semaphore.release()
                if not task.cancelled():
                    task.exception()

            job.add_done_callback(release_slot)
            remaining = max(0, settings.analyze_timeout_s - (time.perf_counter() - start))
            return await asyncio.wait_for(asyncio.shield(job), timeout=remaining)
        except TimeoutError:
            raise AppError(504, "timeout", "The analysis took too long. Please try again.") from None

    @app.get("/api/models/status")
    def models_status(request: Request, response: Response):
        response.headers["Cache-Control"] = "no-store"
        return vision.status(app.state.model, reviewer=vision.authorized(request.headers.get("authorization", "")))

    @app.post("/api/models/review/{fixture}")
    async def review_model(fixture: str, request: Request, response: Response, _rl: None = Depends(rate_limit)):
        auth._check_origin(request)
        if not vision.authorized(request.headers.get("authorization", "")) or fixture not in vision_review.FIXTURES:
            raise AppError(404, "review_not_found", "This evaluation is unavailable.")
        svc = app.state.model
        if not svc or not svc.ready:
            raise AppError(503, "model_unavailable", "The legacy model is not available for comparison.")
        response.headers["Cache-Control"] = "no-store"
        return await run_inference(lambda: vision_review.compare_fixture(fixture, svc, vision, settings))

    # ---- analysis -------------------------------------------------------------------------------------------
    @app.post("/api/analyze")
    async def analyze(request: Request, response: Response, image: UploadFile = File(...), art_form: str = Form(""), user_note: str | None = Form(None),
                      language: str | None = Form("English"), share_artwork_evidence: bool = Form(False),
                      _rl: None = Depends(rate_limit)):
        auth._check_origin(request)
        await run_in_threadpool(research.require_ai_access, request)
        art = art_form.lower().strip()
        if not art:
            raise AppError(400, "art_form_required", "Please choose an art form.")
        if art not in CATALOGUE:
            raise AppError(400, "unknown_art_form", f"Unknown art form. Choose one of: {', '.join(CATALOGUE)}.")
        try:
            data = await image.read(settings.max_upload_bytes + 1)
        finally:
            await image.close()
        im = await run_in_threadpool(decode_image, data, settings.max_upload_bytes, settings.max_pixels)
        size = im.size
        im = await run_in_threadpool(downscale, im)
        note = clean_text(user_note, 500) or None
        svc: ModelService | None = app.state.model
        available = svc is not None and svc.ready
        automated = art in AUTOMATED
        quality = await run_in_threadpool(assess_image, im, size) if vision.advanced else None

        def educational(legacy, embedding=None, *, model_unavailable=False):
            if quality is not None:
                try:
                    refs = []
                    if embedding is not None and vision.references and vision.compatible(svc, vision.references.encoder):
                        refs = vision.references.matches(embedding, art)
                    legacy["advanced_analysis"] = make_report(im, quality, legacy, refs, model_unavailable=model_unavailable).model_dump()
                except Exception:
                    log.warning("Advanced analysis unavailable; serving the base report")
            return legacy

        if quality is not None and quality.limited_visibility:
            thin = guidance_report(kb(), art, note) | {
                "automated_supported": automated, "looks_like_artwork": False, "feature_checks": [],
                "overall_assessment": quality.guidance[-1], "confidence_note": "The image has too little visible detail.",
            }
            result = await run_in_threadpool(educational, thin)
        elif not automated:
            result = await run_in_threadpool(educational, guidance_report(kb(), art, note))
        elif not available:
            if app.state.model_state == "loading":
                raise AppError(503, "model_loading", "The model is still loading. Please try again in a minute.", {"Retry-After": "15"})
            if not vision.advanced:
                raise AppError(503, "model_unavailable", f"Analysis is temporarily unavailable. {app.state.model_error or ''}".strip())
            legacy = guidance_report(kb(), art, note) | {
                "overall_assessment": "Style analysis is temporarily unavailable. You can still review your photo and continue the lesson.",
                "confidence_note": "Style analysis was unavailable.",
            }
            result = await run_in_threadpool(educational, legacy, model_unavailable=True)
        else:
            def analyze_ready():
                v4_head = vision.active_v4(svc)
                compare = vision.v4_compare_active()
                if not vision.advanced and v4_head is None and not compare:
                    return svc.analyze_image(im, art, note)
                report, embedding = analyze_with_evidence(svc, im, art, note, v4_head=v4_head)
                if vision.advanced:
                    report = educational(report, embedding)
                if compare:
                    art_prob = svc.artwork_probability(embedding) if report.get("looks_like_artwork") else 0.0
                    cmp_result = vision.compare_embedding(embedding, art, report, art_prob, svc)
                    # Model comparison stays strictly developer-only (server log / review API, never public UI).
                    log.info("developer_model_comparison", extra={
                        "art_form": art, "agreement": cmp_result.get("agreement"),
                        "legacy": cmp_result["legacy"]["predicted_art_form"],
                        "v4": cmp_result["v4"].get("predicted_art_form"),
                    })
                return report

            t0 = time.perf_counter()
            result = await run_inference(analyze_ready)
            log.info("analysis done", extra={"art_form": art, "inference_ms": round((time.perf_counter() - t0) * 1000)})

        file_id, name = await run_in_threadpool(save_upload, im, settings.upload_dir)
        result["id"] = file_id
        result["image_url"] = f"/uploads/{name}"
        result["created_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        if "advanced_analysis" not in result:
            def local_photo():
                photo = quality or assess_image(im, size)
                swatches = [] if photo.limited_visibility else palette(im)[0]
                return {"quality": {"guidance": photo.guidance}, "palette": [swatch.model_dump() for swatch in swatches]}
            result["photo_observations"] = await run_in_threadpool(local_photo)
        result["hybrid_report"] = (await run_in_threadpool(
            structured_analysis, result, request, automatic=True, include_observations=share_artwork_evidence
        )).model_dump()
        analyses.put(file_id, {"owner": visitor(request, response), "report": result | {"created_at_epoch": time.time()}})
        response.headers["Cache-Control"] = "private, no-store"
        return result

    def structured_analysis(record: dict, request: Request, *, automatic: bool = False, include_observations: bool = False):
        user = auth.current_user(request)
        progress = {}
        if user:
            with app.state.db.connect() as db:
                progress = {row["lesson_id"]: dict(row) for row in db.execute(
                    "SELECT lesson_id, completed FROM lesson_progress WHERE user_id=?", (user["id"],)
                )}
        index = research.refresh_knowledge(app)
        external = settings.analysis_enhancement and coach_provider.status(settings) == "available"
        report = hybrid.local_report(record, index, external, progress)
        if automatic and settings.analysis_enhancement and settings.coach_provider != "local":
            if include_observations:
                report.enhancement = hybrid.enhance(report, gateway, include_observations=True)
            else:
                # Build a separate public template so the provider receives no artwork, observations or account progress.
                public = hybrid.local_report({"target_art_form": record["target_art_form"]}, index, external)
                report.enhancement = hybrid.enhance(public, gateway, include_observations=False)
        return report

    @app.post("/api/analysis/{analysis_id}/explanation")
    def enhance_analysis(analysis_id: str, consent: hybrid.EnhancementRequest, request: Request, response: Response,
                         _rl: None = Depends(rate_limit)):
        auth._check_origin(request)
        research.require_ai_access(request)
        record = owned_analysis(analysis_id, request)
        if not record:
            raise AppError(404, "analysis_not_found", "This analysis is unavailable.")
        response.headers["Cache-Control"] = "private, no-store"
        output = hybrid.enhance(structured_analysis(record, request), gateway)
        if not owned_analysis(analysis_id, request):
            raise AppError(404, "analysis_not_found", "This analysis is unavailable.")
        return output

    @app.get("/api/analysis/{analysis_id}")
    def get_analysis(analysis_id: str, request: Request, response: Response):
        research.require_ai_access(request)
        record = owned_analysis(analysis_id, request)
        if not record:
            raise AppError(404, "analysis_not_found", "We could not find this analysis. It may have expired (results are deleted after 24 hours).")
        response.headers["Cache-Control"] = "private, no-store"
        return {key: value for key, value in record.items() if key != "created_at_epoch"}

    @app.put("/api/studio/practice/{analysis_id}")
    def save_practice(analysis_id: str, body: PracticeReflection, request: Request, user=Depends(auth.require_user)):
        research.require_ai_access(request)
        record = owned_analysis(analysis_id, request)
        if not record:
            raise AppError(404, "analysis_not_found", "This analysis is unavailable.")
        plan = structured_analysis(record, request)
        with app.state.db.connect() as conn:
            conn.execute("""INSERT INTO practice_plans(user_id,analysis_id,art_form,reflection,exercises)
                VALUES (?,?,?,?,?) ON CONFLICT(user_id,analysis_id) DO UPDATE SET reflection=excluded.reflection,
                exercises=excluded.exercises,updated_at=datetime('now')""",
                (user["id"], analysis_id, record["target_art_form"], body.reflection,
                 json.dumps([item.model_dump() for item in plan.practice])))
        return {"ok": True}

    @app.delete("/api/studio/practice/{analysis_id}", status_code=204)
    def delete_practice(analysis_id: str, user=Depends(auth.require_user)):
        with app.state.db.connect() as conn:
            conn.execute("DELETE FROM practice_plans WHERE user_id=? AND analysis_id=?", (user["id"], analysis_id))
        return Response(status_code=204)

    @app.delete("/api/analysis/{analysis_id}", status_code=204)
    async def delete_analysis(analysis_id: str, request: Request):
        auth._check_origin(request)
        if not owned_analysis(analysis_id, request):
            raise AppError(404, "analysis_not_found", "This analysis is unavailable.")
        await run_in_threadpool((settings.upload_dir / f"{analysis_id}.jpg").unlink, missing_ok=True)
        analyses.discard(analysis_id)
        with app.state.db.connect() as conn:
            conn.execute("UPDATE workshop_bookings SET shared_analysis=NULL WHERE shared_analysis=?", (analysis_id,))
        await run_in_threadpool(coach_threads.forget_review, app.state.db, analysis_id)
        await run_in_threadpool(research.forget_analysis, app.state.db, analysis_id)
        return Response(status_code=204, headers={"Cache-Control": "private, no-store"})

    @app.get("/uploads/{file_name}")
    def private_image(file_name: str, request: Request):
        if not file_name.endswith(".jpg") or not owned_analysis(file_name[:-4], request):
            raise AppError(404, "image_not_found", "This image is unavailable.")
        path = settings.upload_dir / file_name
        if not path.is_file():
            raise AppError(404, "image_not_found", "This image is unavailable.")
        return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})

    @app.get("/media/listings/{name}")
    def listing_image(name: str):
        if not re.fullmatch(r"[a-f0-9]{32}\.jpg", name):
            raise AppError(404, "image_not_found", "This listing image is unavailable.")
        with app.state.db.connect() as conn:
            image = conn.execute(f"""SELECT 1 FROM listing_images i JOIN listings l ON l.id=i.listing_id
                                  WHERE i.file_name=? AND {listings.VISIBLE}""", (name,)).fetchone()
        file = settings.data_dir / "uploads" / "listings" / name
        if not image or not file.is_file():
            raise AppError(404, "image_not_found", "This listing image is unavailable.")
        return FileResponse(file, media_type="image/jpeg", headers={"Cache-Control": "no-store"})

    @app.get("/media/community/{post_id}.jpg")
    def shared_image(post_id: str):
        with app.state.db.connect() as conn:
            if post_id in trust.hidden(conn, "community"):
                raise AppError(404, "image_not_found", "This shared image is unavailable.")
        post = posts.get(post_id)
        analysis_id = post.get("_analysis_id") if post else None
        if not analysis_id or not analyses.get(analysis_id, settings.upload_ttl_hours * 3600):
            raise AppError(404, "image_not_found", "This shared image is unavailable.")
        path = settings.upload_dir / f"{analysis_id}.jpg"
        if not path.is_file():
            raise AppError(404, "image_not_found", "This shared image is unavailable.")
        return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "no-store"})

    # ---- chat -----------------------------------------------------------------------------------------------
    @app.get("/api/coach/status")
    def coach_status():
        return {"external": coach_provider.status(settings)}

    app.include_router(coach_threads.routes(app.state.db, visitor, owned_analysis, rate_limit))

    @app.post("/api/chat")
    def chat(req: ChatRequest, request: Request, response: Response, _rl: None = Depends(rate_limit)):
        research.require_ai_access(request)
        auth._check_origin(request)
        response.headers.update(coach_threads.PRIVATE)
        message = " ".join(req.message.split())[:chat_module.MAX_MESSAGE_CHARS]
        thread = None
        owner = None
        preferences = Preferences()
        last_question = ""
        art_form, lesson_id, analysis_id, previous_id = req.art_form, req.lesson_id, req.analysis_id, req.previous_analysis_id
        db = app.state.db
        if req.thread_id:
            if not req.request_id or not message:
                raise AppError(400, "invalid_turn", "Enter a question and supply a request identifier.")
            owner = coach_threads.scope(request, response, visitor, req.account_id)
            with db.connect() as conn:
                thread = coach_threads.get_thread(conn, owner, req.thread_id)
                saved = conn.execute("SELECT * FROM coach_turns WHERE owner=? AND thread_id=? AND id=?",
                                     (owner, req.thread_id, req.request_id)).fetchone()
            if saved:
                if saved["question"] != message or not coach_threads.visible_turn(saved, request, owned_analysis):
                    raise AppError(409, "turn_unavailable", "Retry with a fresh question.")
                return json.loads(saved["reply"])
            art_form, lesson_id = thread["art_form"], thread["lesson_id"]
            analysis_id, previous_id = thread["analysis_id"], thread["previous_analysis_id"]
            preferences = Preferences.model_validate_json(thread["preferences"])
            last_question = thread["focus_question"]
            if analysis_id and FOLLOWUP.fullmatch(normalize(message)):
                with db.connect() as conn:
                    recent = conn.execute("""SELECT * FROM coach_turns WHERE owner=? AND thread_id=? AND analysis_id=?
                                           ORDER BY seq DESC LIMIT 6""", (owner, req.thread_id, analysis_id)).fetchall()
                last_question = next((row["question"] for row in recent if coach_threads.visible_turn(row, request, owned_analysis)
                                      and not FOLLOWUP.fullmatch(normalize(row["question"]))), "")
        user = auth.current_user(request)
        progress = {}
        if user:
            with db.connect() as conn:
                progress = {row["lesson_id"]: dict(row) for row in conn.execute(
                    "SELECT lesson_id, completed, practised, saved FROM lesson_progress WHERE user_id=?", (user["id"],))}
        elif req.guest_done:
            progress = {key: {"practised": True} for key in req.guest_done if key in LESSON_BY_ID}
        analysis = owned_analysis(analysis_id, request) if analysis_id else None
        previous = owned_analysis(previous_id, request) if previous_id and previous_id != analysis_id else None
        result = answer(research.refresh_knowledge(app), kb(), message, art_hint=art_form if art_form in CATALOGUE else None,
                        lesson=LESSON_BY_ID.get(lesson_id), analysis=analysis, previous=previous,
                        missing_context=bool((analysis_id and not analysis) or (previous_id and not previous)),
                        last_question=last_question, preferences=preferences, progress=progress)
        if (settings.coach_provider != "local" and not analysis_id and not previous_id
                and result.intent in {"explain", "practice", "plan"} and result.evidence):
            # Retrieval uses the learner's text locally. Only the selected public teaching notes cross the provider boundary.
            ids = {item["document_id"] for item in result.evidence}
            notes_parts = [f"{item['title']}: {item['relevant_content'][:650]}" for item in result.evidence]
            if result.practice_exercises:
                ex = result.practice_exercises[0]
                notes_parts.append(f"Suggested exercise ({ex.title}): {ex.activity} Self-check: {ex.self_check}")
            notes = "\n".join(notes_parts)
            focus_title = result.evidence[0]["title"]
            topic = result.topic or ("practice planning" if result.intent == "plan" else "practice")
            prompt = f"Explain {topic} ({focus_title}) for {result.art_name}."
            if result.intent == "practice":
                prompt = f"Give concise step-by-step beginner practice guidance for {focus_title} in {result.art_name}."
            elif result.intent == "plan":
                prompt = f"Summarize a practical beginner study plan for {focus_title} in {result.art_name}."
            rewritten = gateway.rewrite(prompt, notes, ids, consent=True, language=result.language)
            if rewritten:
                result.response = rewritten if result.intent == "explain" else f"{result.response}\n\n{rewritten}"
                result.provider = "external"
            else:
                result.provider = "local_fallback"
        if thread:
            ids = (analysis_id if analysis else None, previous_id if previous else None)
            expires = min((float(record["created_at_epoch"]) + settings.upload_ttl_hours * 3600
                           for record in (analysis, previous) if record), default=None)
            with db.connect() as conn:
                conn.execute("BEGIN IMMEDIATE")
                latest = coach_threads.get_thread(conn, owner, req.thread_id)
                saved = conn.execute("SELECT * FROM coach_turns WHERE owner=? AND thread_id=? AND id=?",
                                     (owner, req.thread_id, req.request_id)).fetchone()
                if saved and saved["question"] == message and coach_threads.visible_turn(saved, request, owned_analysis):
                    return json.loads(saved["reply"])
                if saved or latest["version"] != thread["version"] or any(key and not owned_analysis(key, request) for key in ids):
                    raise AppError(409, "thread_changed", "The conversation or review changed. Reload before trying again.")
                coach_threads.store_turn(conn, thread, req.request_id, message, result, ids, expires)
        return result.model_dump()

    # ---- community and portfolio ----------------------------------------------------------------------------
    app.state.visitor = visitor

    @app.get("/api/community")
    def community(request: Request, response: Response):
        response.headers["Cache-Control"] = "private, no-store"
        owner = posts.origin(visitor(request))
        user = auth.current_user(request)
        with app.state.db.connect() as conn:
            hidden = trust.hidden(conn, "community")
            preferences = list(conn.execute("SELECT kind,value FROM community_preferences WHERE user_id=?",
                                            (user["id"],))) if user else []
        blocked = {"user:" + row["value"] for row in preferences if row["kind"] == "blocked"}
        muted = {row["value"] for row in preferences if row["kind"] == "muted"}
        saved = {row["value"] for row in preferences if row["kind"] == "saved"}
        return {"artworks": [community_post(p, owner) | {"saved_by_me": p["id"] in saved} for p in posts.values()
                             if p["id"] not in hidden | muted and p.get("_owner") not in blocked]}

    @app.post("/api/community/{post_id}/like")
    def like(post_id: str, request: Request, response: Response, body: LikeRequest | None = None):
        auth._check_origin(request)
        if community_limiter.check(request.client.host if request.client else "unknown"):
            raise AppError(429, "rate_limited", "Please wait before changing more likes.")
        owner = posts.origin(visitor(request, response))
        should_like = body is None or body.liked

        def change(post):
            likers = set(post.get("_likers", ()))
            if should_like:
                if len(likers) >= 1000 and owner not in likers:
                    raise AppError(409, "like_limit", "This demo post has reached its like limit.")
                likers.add(owner)
            else:
                likers.discard(owner)
            return {**post, "_likers": likers, "likes": len(likers)}

        with app.state.db.connect() as conn:
            community_tools.visible(conn, request, post_id)
        updated = posts.update(post_id, change)
        if not updated:
            raise AppError(404, "post_not_found", "That post no longer exists.")
        return {"id": post_id, "likes": updated["likes"], "liked_by_me": owner in updated["_likers"]}

    @app.post("/api/artworks", status_code=201)
    def share_artwork(req: ArtworkRequest, request: Request, response: Response):
        auth._check_origin(request)
        if community_limiter.check(request.client.host if request.client else "unknown"):
            raise AppError(429, "rate_limited", "Please wait before posting again.")
        title = clean_text(req.title, 80)
        if len(title) < 3:
            raise AppError(400, "invalid_title", "Please enter a title of at least 3 characters.")
        art = req.art_form.lower().strip()
        if art not in CATALOGUE:
            raise AppError(400, "unknown_art_form", "Please choose a valid art form.")
        image_url = None
        post_id = f"user-{uuid.uuid4().hex}"
        if req.analysis_id:
            record = owned_analysis(req.analysis_id, request)
            if not record:
                raise AppError(400, "analysis_not_found", "That analysis is unavailable, so its image cannot be attached.")
            if record["target_art_form"] != art:
                raise AppError(400, "analysis_art_mismatch", "Choose the same art form as the attached analysis.")
            image_url = f"/media/community/{post_id}.jpg"
        owner = posts.origin(visitor(request, response))
        post = {"id": post_id, "title": title, "art_form": art, "artist": "Learner",
                "image_slug": None, "image_url": image_url, "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "likes": 0, "comments": 0,
                "is_sample": False, "_owner": owner, "_analysis_id": req.analysis_id}
        posts.put(post_id, post)
        return community_post(post, owner)

    @app.get("/api/portfolio")
    def portfolio():
        # History is kept in the visitor's browser; the server never lists other people's analyses.
        return {"user": {"name": "Guest", "bio": "Guest profile. Your history and saved items are stored in this browser only."}, "storage": "browser"}

    app.include_router(community_tools.router)
    app.include_router(ecosystem.router)
    app.include_router(studio_learning.router)
    app.include_router(teaching.router)
    app.include_router(classrooms.router)
    app.include_router(activity.router)
    app.include_router(commerce.router)
    app.include_router(trust.router)
    app.include_router(auth.router)
    app.include_router(auth.people)
    app.include_router(videos.router)
    app.include_router(listings.router)
    app.include_router(messaging.router)
    app.include_router(create_mudra_router())
    (settings.data_dir / "uploads").mkdir(parents=True, exist_ok=True)
    app.mount("/media", StaticFiles(directory=settings.data_dir / "uploads"), name="media")  # videos and listing images
    _mount_spa(app, settings.dist_dir)
    return app


def _mount_spa(app: FastAPI, dist: Path) -> None:
    """Serve the built frontend with SPA fallback. API and file-like paths that do not exist return JSON 404."""
    if not (dist / "index.html").exists():
        return
    dist = dist.resolve()
    index = dist / "index.html"

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str):
        if full_path.startswith(("api/", "uploads/", "media/")):
            raise AppError(404, "not_found", "Not found.")
        candidate = (dist / full_path).resolve()
        try:
            candidate.relative_to(dist)  # blocks ../ path traversal
        except ValueError:
            return JSONResponse({"error": {"code": "not_found", "message": "Not found."}}, status_code=404)
        if not full_path:
            # Only the home document should fetch the hero before React renders.
            document = await run_in_threadpool(index.read_text, encoding="utf-8")
            return HTMLResponse(document.replace("<!-- pp-home-preload-start", "", 1).replace("pp-home-preload-end -->", "", 1))
        if candidate.is_file():
            return FileResponse(candidate)
        if "." in Path(full_path).name:  # a missing asset, not an app route
            return JSONResponse({"error": {"code": "not_found", "message": "Not found."}}, status_code=404)
        return FileResponse(index)


app = create_app()
