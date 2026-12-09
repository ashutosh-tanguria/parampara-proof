"""FastAPI routes for Bharatanatyam dance learning, 50-class mudra catalog, localization, V2 inference, and AI Dance Coach."""
from __future__ import annotations

import asyncio
import json
import logging
import re
import time
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse

from .. import auth, coach_provider
from ..domains import TRADITIONS, serialize_domains
from ..errors import AppError
from ..uploads import decode_image, downscale, save_upload
from .catalog import MUDRA_BY_LABEL, MUDRA_BY_SLUG, MUDRA_CATALOG, resolve_mudra, search_mudras
from .coach import answer_dance_coach
from .curriculum import DANCE_LESSON_BY_ID, DANCE_LESSONS, DANCE_MODULES
from .evidence import build_assessment
from .hand_detection import HandLocalizer, LocalizationResult
from .hasta_studio import ANIMATED_GESTURE_SET, ANIMATED_GESTURE_SLUGS, HASTA_PATHWAYS
from .knowledge import get_dance_index
from .model_service import MudraModelService, load_static_metadata
from .preprocessing import CropBox, apply_crop
from .schemas import DanceCoachRequest, DanceLessonProgressRequest, HastaProgressRequest, SaveMudraRequest, SavePracticeRequest

log = logging.getLogger("parampara.mudra.routes")

PRIVATE_HEADERS = {"Cache-Control": "private, no-store"}
CROP_NAME_RE = re.compile(r"^[0-9a-f]{32}\.jpg$")


def _crop_dir(request: Request) -> Path:
    d = request.app.state.settings.upload_dir / "mudra_crops"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _owner_info(request: Request, response: Response | None = None) -> tuple[str | None, int | None]:
    user = auth.current_user(request)
    if user is not None:
        return f"user:{user['id']}", int(user["id"])
    owner = request.app.state.visitor(request, response)
    return owner, None


def _rate_limit(request: Request) -> None:
    rl = getattr(request.app.state, "coach_rate_limit", None)
    if rl:
        rl(request)


async def _run_bounded(request: Request, operation):
    sem: asyncio.Semaphore = request.app.state.semaphore
    timeout_s = request.app.state.settings.analyze_timeout_s
    t0 = time.perf_counter()
    try:
        await asyncio.wait_for(sem.acquire(), timeout=timeout_s)
        try:
            remaining = max(1.0, timeout_s - (time.perf_counter() - t0))
            return await asyncio.wait_for(run_in_threadpool(operation), timeout=remaining)
        finally:
            sem.release()
    except TimeoutError:
        raise AppError(504, "timeout", "Mudra analysis timed out. Please try again.") from None


def create_mudra_router() -> APIRouter:
    router = APIRouter(tags=["dance-mudra"])

    @router.get("/api/domains")
    def list_domains():
        return {"domains": serialize_domains()}

    @router.get("/api/dance/traditions")
    def dance_traditions():
        b = TRADITIONS["bharatanatyam"]
        return {
            "domain": "dance",
            "traditions": [
                {
                    "slug": b.slug,
                    "name": b.name,
                    "subtitle": b.subtitle,
                    "region": b.region,
                    "ai_supported": b.ai_supported,
                    "ai_scope": b.ai_scope,
                    "route": b.route,
                    "gesture_count": len(MUDRA_CATALOG),
                    "single_hand_count": sum(1 for m in MUDRA_CATALOG if m["gesture_type"] == "single_hand"),
                    "double_hand_count": sum(1 for m in MUDRA_CATALOG if m["gesture_type"] == "double_hand"),
                    "lesson_count": len(DANCE_LESSONS),
                    "module_count": len(DANCE_MODULES),
                }
            ],
        }

    @router.get("/api/mudra/health")
    def mudra_health(request: Request, response: Response):
        response.headers["Cache-Control"] = "no-store"
        svc: MudraModelService = request.app.state.mudra_model
        loc: HandLocalizer = request.app.state.hand_localizer
        return {
            "domain": "dance",
            "tradition": "bharatanatyam",
            "model": svc.health(),
            "hand_localizer": loc.status,
            "coach_external": coach_provider.status(request.app.state.settings),
        }

    @router.get("/api/mudra/model-info")
    def mudra_model_info(request: Request):
        meta = load_static_metadata()
        manifest = meta["manifest"]
        calibration = meta["calibration"]
        split_info = meta["split_info"]
        verification = meta["verification"]
        svc: MudraModelService = request.app.state.mudra_model
        loc: HandLocalizer = request.app.state.hand_localizer
        return {
            "domain": "dance",
            "tradition": "bharatanatyam",
            "model_version": "mudra_v2",
            "status": manifest.get("status"),
            "deployment_status": verification.get("deployment_status"),
            "calibration_verified": verification.get("calibration_verified", False),
            "fusion_method": verification.get("fusion_rule_provenance"),
            "models": [
                {
                    "arch": m["arch"],
                    "timm": m["timm"],
                    "mean": m["mean"],
                    "std": m["std"],
                    "sha256": m["sha256"],
                }
                for m in manifest.get("models", [])
            ],
            "input_size": manifest.get("input_size", 256),
            "letterbox_gray": manifest.get("letterbox_gray", 127),
            "tta": manifest.get("tta", False),
            "exported_temperature": manifest.get("temperature"),
            "exported_threshold": manifest.get("threshold"),
            "num_classes": len(meta["classes"]),
            "single_hand_classes": sum(1 for m in MUDRA_CATALOG if m["gesture_type"] == "single_hand"),
            "double_hand_classes": sum(1 for m in MUDRA_CATALOG if m["gesture_type"] == "double_hand"),
            "reported_metrics": manifest.get("metrics", {}),
            "calibration_metadata": {
                "ece_before": calibration.get("ece_before"),
                "ece_after": calibration.get("ece_after"),
                "calibration_coverage": calibration.get("calibration_coverage"),
                "calibration_accepted_accuracy": calibration.get("calibration_accepted_accuracy"),
                "weight_hash_parity_verified": verification.get("weight_hash_parity_verified", False),
            },
            "evaluation_scope": manifest.get("evaluation_scope"),
            "split_info": {
                "subject_independent": split_info.get("subject_independent", False),
                "policy": split_info.get("policy"),
                "k": split_info.get("k"),
            },
            "dataset": {
                "original_source": "https://github.com/jisharajr/Bharatanatyam-Mudra-Dataset",
                "huggingface_repo": manifest.get("source", {}).get("repo"),
                "revision": manifest.get("source", {}).get("revision"),
                "publisher_reported_images": 28431,
                "volunteers": 15,
                "license_note": manifest.get("source", {}).get("original_license"),
            },
            "production_promotion_blockers": verification.get("production_promotion_blockers", []),
            "hand_localizer": {
                **loc.status,
                "assets": meta.get("mediapipe_provenance", {}),
            },
            "runtime_health": svc.health(),
        }

    @router.get("/api/mudra/gestures")
    def list_gestures(
        request: Request,
        response: Response,
        q: str = Query(default="", max_length=120),
        gesture_type: str = Query(default="all", max_length=30),
        difficulty: str = Query(default="all", max_length=30),
        saved_only: bool = Query(default=False),
    ):
        owner, _ = _owner_info(request)
        saved_map: dict[str, dict] = {}
        if owner:
            with request.app.state.db.connect() as conn:
                rows = conn.execute(
                    "SELECT gesture_slug, saved, studied FROM dance_saved_mudras WHERE owner=?",
                    (owner,),
                ).fetchall()
                saved_map = {r["gesture_slug"]: {"saved": bool(r["saved"]), "studied": bool(r["studied"])} for r in rows}

        items = []
        for m in search_mudras(q=q, gesture_type=gesture_type, difficulty=difficulty):
            state = saved_map.get(m["slug"], {"saved": False, "studied": False})
            if saved_only and not state["saved"]:
                continue
            items.append({**m, **state})

        response.headers.update(PRIVATE_HEADERS)
        return {
            "total": len(items),
            "catalog_total": len(MUDRA_CATALOG),
            "single_hand_total": sum(1 for m in MUDRA_CATALOG if m["gesture_type"] == "single_hand"),
            "double_hand_total": sum(1 for m in MUDRA_CATALOG if m["gesture_type"] == "double_hand"),
            "gestures": items,
        }

    @router.get("/api/mudra/gestures/{slug}")
    def get_gesture(slug: str, request: Request, response: Response):
        m = resolve_mudra(slug)
        if not m:
            raise AppError(404, "gesture_not_found", f"Could not find a Bharatanatyam mudra named '{slug[:40]}'.")
        owner, _ = _owner_info(request)
        saved, studied = False, False
        if owner:
            with request.app.state.db.connect() as conn:
                row = conn.execute(
                    "SELECT saved, studied FROM dance_saved_mudras WHERE owner=? AND gesture_slug=?",
                    (owner, m["slug"]),
                ).fetchone()
                if row:
                    saved, studied = bool(row["saved"]), bool(row["studied"])
        related = [
            {
                "slug": MUDRA_BY_SLUG[s]["slug"],
                "model_label": MUDRA_BY_SLUG[s]["model_label"],
                "display_name": MUDRA_BY_SLUG[s]["display_name"],
                "gesture_type": MUDRA_BY_SLUG[s]["gesture_type"],
                "traditional_meaning": MUDRA_BY_SLUG[s]["traditional_meaning"],
            }
            for s in m["related_slugs"]
            if s in MUDRA_BY_SLUG
        ]
        lessons = [
            {"id": lsn["id"], "title": lsn["title"], "module_title": lsn["module_title"], "minutes": lsn["minutes"]}
            for lsn in DANCE_LESSONS
            if m["slug"] in lsn.get("related_mudras", [])
        ]
        response.headers.update(PRIVATE_HEADERS)
        return {**m, "saved": saved, "studied": studied, "related": related, "lessons": lessons}

    @router.post("/api/mudra/gestures/{slug}/save")
    def save_gesture(slug: str, body: SaveMudraRequest, request: Request, response: Response):
        auth._check_origin(request)
        m = resolve_mudra(slug)
        if not m:
            raise AppError(404, "gesture_not_found", "Gesture not found.")
        owner, user_id = _owner_info(request, response)
        assert owner is not None
        with request.app.state.db.connect() as conn:
            conn.execute(
                """INSERT INTO dance_saved_mudras (owner, user_id, gesture_slug, saved, studied)
                   VALUES (?, ?, ?, COALESCE(?, 0), COALESCE(?, 0))
                   ON CONFLICT(owner, gesture_slug) DO UPDATE SET
                     user_id = COALESCE(excluded.user_id, dance_saved_mudras.user_id),
                     saved = COALESCE(?, dance_saved_mudras.saved),
                     studied = COALESCE(?, dance_saved_mudras.studied),
                     updated_at = datetime('now')""",
                (owner, user_id, m["slug"],
                 int(body.saved) if body.saved is not None else None,
                 int(body.studied) if body.studied is not None else None,
                 int(body.saved) if body.saved is not None else None,
                 int(body.studied) if body.studied is not None else None),
            )
            row = conn.execute(
                "SELECT saved, studied FROM dance_saved_mudras WHERE owner=? AND gesture_slug=?",
                (owner, m["slug"]),
            ).fetchone()
        response.headers.update(PRIVATE_HEADERS)
        return {"slug": m["slug"], "saved": bool(row["saved"]), "studied": bool(row["studied"])}

    @router.get("/api/mudra/lessons")
    def list_dance_lessons(request: Request, response: Response):
        owner, _ = _owner_info(request)
        progress: dict[str, dict] = {}
        if owner:
            with request.app.state.db.connect() as conn:
                for row in conn.execute(
                    "SELECT lesson_id, saved, completed, practised, quiz_correct, quiz_total, viewed_at FROM dance_lesson_progress WHERE owner=?",
                    (owner,),
                ).fetchall():
                    progress[row["lesson_id"]] = {
                        "saved": bool(row["saved"]),
                        "completed": bool(row["completed"]),
                        "practised": bool(row["practised"]),
                        "quiz_correct": row["quiz_correct"],
                        "quiz_total": row["quiz_total"],
                        "viewed_at": row["viewed_at"],
                    }
        response.headers.update(PRIVATE_HEADERS)
        return {"modules": DANCE_MODULES, "lessons": DANCE_LESSONS, "progress": progress}

    @router.get("/api/mudra/lessons/{lesson_id}")
    def get_dance_lesson(lesson_id: str, request: Request, response: Response):
        lesson = DANCE_LESSON_BY_ID.get(lesson_id)
        if not lesson:
            raise AppError(404, "lesson_not_found", "This Bharatanatyam lesson could not be found.")
        owner, _ = _owner_info(request)
        prog = {"saved": False, "completed": False, "practised": False, "quiz_correct": 0, "quiz_total": 0, "viewed_at": None}
        if owner:
            with request.app.state.db.connect() as conn:
                row = conn.execute(
                    "SELECT saved, completed, practised, quiz_correct, quiz_total, viewed_at FROM dance_lesson_progress WHERE owner=? AND lesson_id=?",
                    (owner, lesson_id),
                ).fetchone()
                if row:
                    prog = {
                        "saved": bool(row["saved"]),
                        "completed": bool(row["completed"]),
                        "practised": bool(row["practised"]),
                        "quiz_correct": row["quiz_correct"],
                        "quiz_total": row["quiz_total"],
                        "viewed_at": row["viewed_at"],
                    }
        related_mudras = [MUDRA_BY_SLUG[s] for s in lesson["related_mudras"] if s in MUDRA_BY_SLUG]
        response.headers.update(PRIVATE_HEADERS)
        return {**lesson, "progress": prog, "mudra_details": related_mudras}

    @router.post("/api/mudra/lessons/{lesson_id}/progress")
    def update_dance_lesson_progress(lesson_id: str, body: DanceLessonProgressRequest, request: Request, response: Response):
        auth._check_origin(request)
        if lesson_id not in DANCE_LESSON_BY_ID:
            raise AppError(404, "lesson_not_found", "This Bharatanatyam lesson could not be found.")
        owner, user_id = _owner_info(request, response)
        assert owner is not None
        viewed_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()) if body.viewed else None
        with request.app.state.db.connect() as conn:
            conn.execute(
                """INSERT INTO dance_lesson_progress (owner, user_id, lesson_id, saved, completed, practised, quiz_correct, quiz_total, viewed_at)
                   VALUES (?, ?, ?, COALESCE(?, 0), COALESCE(?, 0), COALESCE(?, 0), COALESCE(?, 0), COALESCE(?, 0), ?)
                   ON CONFLICT(owner, lesson_id) DO UPDATE SET
                     user_id = COALESCE(excluded.user_id, dance_lesson_progress.user_id),
                     saved = COALESCE(?, dance_lesson_progress.saved),
                     completed = COALESCE(?, dance_lesson_progress.completed),
                     practised = COALESCE(?, dance_lesson_progress.practised),
                     quiz_correct = COALESCE(?, dance_lesson_progress.quiz_correct),
                     quiz_total = COALESCE(?, dance_lesson_progress.quiz_total),
                     viewed_at = COALESCE(excluded.viewed_at, dance_lesson_progress.viewed_at),
                     updated_at = datetime('now')""",
                (
                    owner, user_id, lesson_id,
                    int(body.saved) if body.saved is not None else None,
                    int(body.completed) if body.completed is not None else None,
                    int(body.practised) if body.practised is not None else None,
                    body.quiz_correct, body.quiz_total, viewed_at,
                    int(body.saved) if body.saved is not None else None,
                    int(body.completed) if body.completed is not None else None,
                    int(body.practised) if body.practised is not None else None,
                    body.quiz_correct, body.quiz_total,
                ),
            )
            if body.quiz_total is not None and body.quiz_total > 0:
                conn.execute(
                    """INSERT INTO dance_activity_events (id, owner, user_id, activity_type, lesson_id, score, total)
                       VALUES (?, ?, ?, 'lesson_quiz', ?, ?, ?)""",
                    (uuid.uuid4().hex, owner, user_id, lesson_id, body.quiz_correct or 0, body.quiz_total),
                )
        response.headers.update(PRIVATE_HEADERS)
        return {"ok": True}

    @router.post("/api/mudra/localize")
    async def localize_hands(
        request: Request,
        response: Response,
        image: UploadFile = File(...),
        expected_gesture: str | None = Form(None),
        _rl: None = Depends(_rate_limit),
    ):
        auth._check_origin(request)
        settings = request.app.state.settings
        try:
            raw = await image.read(settings.max_upload_bytes + 1)
        finally:
            await image.close()
        im = await run_in_threadpool(decode_image, raw, settings.max_upload_bytes, settings.max_pixels)
        im = await run_in_threadpool(downscale, im, 1600)

        expected_type = "any"
        if expected_gesture:
            m = resolve_mudra(expected_gesture)
            if m:
                expected_type = m["gesture_type"]

        loc: HandLocalizer = request.app.state.hand_localizer
        result: LocalizationResult = await run_in_threadpool(
            loc.localize, im, expected_gesture_type=expected_type
        )
        response.headers.update(PRIVATE_HEADERS)
        return {
            "domain": "dance",
            "tradition": "bharatanatyam",
            "expected_gesture_type": expected_type,
            **result.to_dict(),
        }

    @router.post("/api/mudra/analyze")
    async def analyze_mudra(
        request: Request,
        response: Response,
        image: UploadFile = File(...),
        target_gesture: str | None = Form(None),
        input_mode: str = Form("auto"),
        practice_mode: str = Form("guided_practice"),
        crop_x: float | None = Form(None),
        crop_y: float | None = Form(None),
        crop_w: float | None = Form(None),
        crop_h: float | None = Form(None),
        hand_index: int | None = Form(None),
        _rl: None = Depends(_rate_limit),
    ):
        auth._check_origin(request)
        settings = request.app.state.settings
        svc: MudraModelService = request.app.state.mudra_model
        loc: HandLocalizer = request.app.state.hand_localizer

        if practice_mode not in {"guided_practice", "free_recognition", "recall_challenge", "reference_study"}:
            practice_mode = "guided_practice"

        intended_record = resolve_mudra(target_gesture) if target_gesture else None
        intended_label = intended_record["model_label"] if intended_record else None
        expected_type = intended_record["gesture_type"] if intended_record else "any"

        try:
            raw = await image.read(settings.max_upload_bytes + 1)
        finally:
            await image.close()
        im = await run_in_threadpool(decode_image, raw, settings.max_upload_bytes, settings.max_pixels)
        im = await run_in_threadpool(downscale, im, 1600)

        # Step 1: Hand localization (always runs independently; gracefully degrades if unavailable)
        loc_res: LocalizationResult = await run_in_threadpool(
            loc.localize, im, expected_gesture_type=expected_type
        )

        # Step 2: Determine effective crop box and input_mode
        selected_box: CropBox | None = None
        effective_mode = input_mode

        if input_mode == "manual_hand_crop" and None not in (crop_x, crop_y, crop_w, crop_h):
            selected_box = CropBox(x=crop_x, y=crop_y, w=crop_w, h=crop_h).clamp()
            effective_mode = "manual_hand_crop"
        elif input_mode == "original_hand_image":
            selected_box = None
            effective_mode = "original_hand_image"
        else:
            # 'auto' or 'automatic_hand_crop'
            if hand_index is not None and 0 <= hand_index < len(loc_res.hands):
                selected_box = loc_res.hands[hand_index].box
                effective_mode = "automatic_hand_crop"
            elif loc_res.recommended_mode == "automatic_hand_crop" and loc_res.recommended_box is not None:
                selected_box = loc_res.recommended_box
                effective_mode = "automatic_hand_crop"
            elif input_mode == "automatic_hand_crop" and loc_res.recommended_box is not None:
                selected_box = loc_res.recommended_box
                effective_mode = "automatic_hand_crop"
            else:
                selected_box = None
                effective_mode = "original_hand_image"

        analysis_im = apply_crop(im, selected_box) if selected_box is not None else im

        # Check model availability before running inference
        if not svc.enabled:
            raise AppError(
                503,
                "mudra_model_unavailable",
                "The Bharatanatyam mudra recognition model is currently unavailable. Lessons, encyclopedia, and study tools remain available.",
            )

        t_start = time.perf_counter()
        try:
            inf = await _run_bounded(request, lambda: svc.predict(analysis_im, top_k=3))
        except FileNotFoundError as exc:
            raise AppError(503, "mudra_model_unavailable", str(exc)) from None
        except RuntimeError as exc:
            raise AppError(503, "mudra_model_unavailable", str(exc)) from None
        total_ms = (time.perf_counter() - t_start) * 1000

        # Enrich predictions with catalog metadata
        enriched_preds = []
        for p in inf.predictions:
            rec = MUDRA_BY_LABEL.get(p["model_label"], {})
            enriched_preds.append({
                **p,
                "slug": rec.get("slug", ""),
                "display_name": rec.get("display_name", p["model_label"]),
                "gesture_type": rec.get("gesture_type", "unknown"),
                "traditional_meaning": rec.get("traditional_meaning", ""),
            })

        assessment = build_assessment(
            inf,
            intended_gesture=intended_label,
            input_mode=effective_mode,
            localization=loc_res,
            gesture_lookup=MUDRA_BY_LABEL,
        )

        # Save ONLY the relevant EXIF-stripped analysis crop (not uncropped full-body originals when cropped)
        owner, user_id = _owner_info(request, response)
        assert owner is not None
        crop_id, crop_name = await run_in_threadpool(save_upload, analysis_im, _crop_dir(request))
        attempt_id = uuid.uuid4().hex

        with request.app.state.db.connect() as conn:
            conn.execute(
                """INSERT INTO mudra_practice_attempts (
                     id, owner, user_id, tradition, mode, target_gesture, predicted_gesture,
                     predictions_json, input_mode, hands_detected, quality_status, assessment_status,
                     matched_target, abstained, calibration_verified, model_version, crop_box_json, crop_image_file
                   ) VALUES (?, ?, ?, 'bharatanatyam', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    attempt_id, owner, user_id, practice_mode, intended_label, inf.predicted_gesture,
                    json.dumps(enriched_preds), effective_mode, loc_res.hands_detected, loc_res.quality_status,
                    assessment["status"], int(assessment["matched_target"]), int(assessment["abstained"]),
                    int(assessment["calibration_verified"]), inf.model_version,
                    json.dumps(selected_box.to_dict()) if selected_box else None, crop_name,
                ),
            )
            # Mark target or predicted gesture as studied
            studied_slug = intended_record["slug"] if intended_record else (MUDRA_BY_LABEL.get(inf.predicted_gesture, {}).get("slug"))
            if studied_slug:
                conn.execute(
                    """INSERT INTO dance_saved_mudras (owner, user_id, gesture_slug, saved, studied)
                       VALUES (?, ?, ?, 0, 1)
                       ON CONFLICT(owner, gesture_slug) DO UPDATE SET
                         user_id = COALESCE(excluded.user_id, dance_saved_mudras.user_id),
                         studied = 1,
                         updated_at = datetime('now')""",
                    (owner, user_id, studied_slug),
                )

        pred_record = MUDRA_BY_LABEL.get(inf.predicted_gesture, {})
        response.headers.update(PRIVATE_HEADERS)
        return {
            "id": attempt_id,
            "domain": "dance",
            "tradition": "bharatanatyam",
            "model_version": inf.model_version,
            "practice_mode": practice_mode,
            "intended_gesture": intended_label,
            "intended_slug": intended_record["slug"] if intended_record else None,
            "predicted_gesture": inf.predicted_gesture,
            "predicted_slug": pred_record.get("slug"),
            "predicted_display_name": pred_record.get("display_name", inf.predicted_gesture),
            "predictions": enriched_preds,
            "crop_preview_url": f"/api/mudra/crops/{crop_name}",
            "crop_box": selected_box.to_dict() if selected_box else None,
            "input": {
                "mode": effective_mode,
                "framing": loc_res.framing,
                "hands_detected": loc_res.hands_detected,
                "people_detected": loc_res.people_detected,
                "multi_person_ambiguous": loc_res.multi_person_ambiguous,
                "quality_status": loc_res.quality_status,
                "blur_score": round(loc_res.blur_score, 2),
                "brightness": round(loc_res.brightness, 1),
                "warnings": loc_res.warnings,
                "guidance": loc_res.guidance,
                "detector_available": loc_res.detector_available,
                "hands": [h.to_dict() for h in loc_res.hands],
                "analysis_width": analysis_im.size[0],
                "analysis_height": analysis_im.size[1],
            },
            "assessment": {
                "status": assessment["status"],
                "summary": assessment["summary"],
                "matched_target": assessment["matched_target"],
                "abstained": assessment["abstained"],
                "calibration_verified": assessment["calibration_verified"],
                "models_agree": assessment["models_agree"],
                "convnext_top1": assessment["convnext_top1"],
                "efficientnet_top1": assessment["efficientnet_top1"],
                "raw_top_score": assessment["raw_top_score"],
                "provisional_temperature_score": assessment["provisional_temperature_score"],
                "provisional_threshold": assessment["provisional_threshold"],
                "fusion_method": assessment["fusion_method"],
            },
            "educational_guidance": assessment["educational_guidance"],
            "source_ids": assessment["source_ids"],
            "limitations": assessment["limitations"],
            "timings_ms": {
                **inf.timings_ms,
                "localization_ms": round(loc_res.localization_ms, 1),
                "total_request_ms": round(total_ms, 1),
            },
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }

    @router.get("/api/mudra/crops/{file_name}")
    def get_mudra_crop(file_name: str, request: Request):
        if not CROP_NAME_RE.fullmatch(file_name):
            raise AppError(404, "image_not_found", "This crop preview is unavailable.")
        owner, _ = _owner_info(request)
        if not owner:
            raise AppError(404, "image_not_found", "This crop preview is unavailable.")
        with request.app.state.db.connect() as conn:
            row = conn.execute(
                "SELECT 1 FROM mudra_practice_attempts WHERE owner=? AND crop_image_file=?",
                (owner, file_name),
            ).fetchone()
        if not row:
            raise AppError(404, "image_not_found", "This crop preview is unavailable.")
        path = _crop_dir(request) / file_name
        if not path.is_file():
            raise AppError(404, "image_not_found", "This crop preview is unavailable.")
        return FileResponse(path, media_type="image/jpeg", headers=PRIVATE_HEADERS)

    @router.post("/api/mudra/practice")
    def save_practice_record(body: SavePracticeRequest, request: Request, response: Response):
        auth._check_origin(request)
        owner, user_id = _owner_info(request, response)
        assert owner is not None
        with request.app.state.db.connect() as conn:
            if body.attempt_id:
                row = conn.execute(
                    "SELECT id FROM mudra_practice_attempts WHERE id=? AND owner=?",
                    (body.attempt_id, owner),
                ).fetchone()
                if not row:
                    raise AppError(404, "attempt_not_found", "Practice attempt not found.")
                conn.execute(
                    "UPDATE mudra_practice_attempts SET reflection=? WHERE id=? AND owner=?",
                    (body.reflection.strip(), body.attempt_id, owner),
                )
                response.headers.update(PRIVATE_HEADERS)
                return {"ok": True, "id": body.attempt_id}

            event_id = uuid.uuid4().hex
            slug = None
            if body.gesture_slug:
                m = resolve_mudra(body.gesture_slug)
                slug = m["slug"] if m else None
            conn.execute(
                """INSERT INTO dance_activity_events (id, owner, user_id, activity_type, gesture_slug, lesson_id, score, total, metadata_json)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (event_id, owner, user_id, body.activity_type, slug, body.lesson_id, body.score, body.total,
                 json.dumps({"reflection": body.reflection.strip()})),
            )
            if slug:
                conn.execute(
                    """INSERT INTO dance_saved_mudras (owner, user_id, gesture_slug, saved, studied)
                       VALUES (?, ?, ?, 0, 1)
                       ON CONFLICT(owner, gesture_slug) DO UPDATE SET
                         user_id = COALESCE(excluded.user_id, dance_saved_mudras.user_id),
                         studied = 1,
                         updated_at = datetime('now')""",
                    (owner, user_id, slug),
                )
        response.headers.update(PRIVATE_HEADERS)
        return {"ok": True, "id": event_id}

    @router.get("/api/mudra/practice/history")
    def practice_history(request: Request, response: Response, limit: int = Query(default=30, ge=1, le=100)):
        owner, _ = _owner_info(request)
        if not owner:
            response.headers.update(PRIVATE_HEADERS)
            return {"attempts": []}
        with request.app.state.db.connect() as conn:
            rows = conn.execute(
                """SELECT id, mode, target_gesture, predicted_gesture, predictions_json, input_mode,
                          hands_detected, quality_status, assessment_status, matched_target, abstained,
                          calibration_verified, model_version, crop_image_file, reflection, created_at
                   FROM mudra_practice_attempts
                   WHERE owner=? ORDER BY created_at DESC LIMIT ?""",
                (owner, limit),
            ).fetchall()
        attempts = []
        for r in rows:
            attempts.append({
                "id": r["id"],
                "mode": r["mode"],
                "target_gesture": r["target_gesture"],
                "predicted_gesture": r["predicted_gesture"],
                "predictions": json.loads(r["predictions_json"] or "[]"),
                "input_mode": r["input_mode"],
                "hands_detected": r["hands_detected"],
                "quality_status": r["quality_status"],
                "assessment_status": r["assessment_status"],
                "matched_target": bool(r["matched_target"]),
                "abstained": bool(r["abstained"]),
                "calibration_verified": bool(r["calibration_verified"]),
                "model_version": r["model_version"],
                "crop_preview_url": f"/api/mudra/crops/{r['crop_image_file']}" if r["crop_image_file"] else None,
                "reflection": r["reflection"],
                "created_at": r["created_at"],
            })
        response.headers.update(PRIVATE_HEADERS)
        return {"attempts": attempts}

    @router.delete("/api/mudra/practice/{attempt_id}", status_code=204)
    def delete_practice_attempt(attempt_id: str, request: Request):
        auth._check_origin(request)
        owner, _ = _owner_info(request)
        if not owner:
            raise AppError(404, "attempt_not_found", "Practice attempt not found.")
        with request.app.state.db.connect() as conn:
            row = conn.execute(
                "SELECT crop_image_file FROM mudra_practice_attempts WHERE id=? AND owner=?",
                (attempt_id, owner),
            ).fetchone()
            if not row:
                raise AppError(404, "attempt_not_found", "Practice attempt not found.")
            crop_file = row["crop_image_file"]
            conn.execute("DELETE FROM mudra_practice_attempts WHERE id=? AND owner=?", (attempt_id, owner))
        if crop_file and CROP_NAME_RE.fullmatch(crop_file):
            (_crop_dir(request) / crop_file).unlink(missing_ok=True)
        return Response(status_code=204, headers=PRIVATE_HEADERS)

    @router.get("/api/mudra/hasta-studio/overview")
    def hasta_studio_overview(request: Request, response: Response):
        owner, _ = _owner_info(request)
        progress_map: dict[str, dict] = {}
        recent_gestures: list[dict] = []
        if owner:
            with request.app.state.db.connect() as conn:
                rows = conn.execute(
                    """SELECT gesture_slug, last_step_index, completed_steps_json, demo_completed,
                              follow_along_completed, opened_count, last_opened_at, updated_at
                       FROM hasta_studio_progress WHERE owner=? ORDER BY updated_at DESC""",
                    (owner,),
                ).fetchall()
                for r in rows:
                    slug = r["gesture_slug"]
                    entry = {
                        "gesture_slug": slug,
                        "last_step_index": int(r["last_step_index"]),
                        "completed_steps": json.loads(r["completed_steps_json"] or "[]"),
                        "demo_completed": bool(r["demo_completed"]),
                        "follow_along_completed": bool(r["follow_along_completed"]),
                        "opened_count": int(r["opened_count"]),
                        "last_opened_at": r["last_opened_at"],
                        "updated_at": r["updated_at"],
                    }
                    progress_map[slug] = entry
                    if slug in MUDRA_BY_SLUG:
                        m = MUDRA_BY_SLUG[slug]
                        recent_gestures.append({
                            **entry,
                            "display_name": m["display_name"],
                            "model_label": m["model_label"],
                            "gesture_type": m["gesture_type"],
                        })
        completed_demos = [s for s, p in progress_map.items() if p["demo_completed"]]
        recommended_next = next((s for s in ANIMATED_GESTURE_SLUGS if s not in set(completed_demos)), ANIMATED_GESTURE_SLUGS[0])
        response.headers.update(PRIVATE_HEADERS)
        return {
            "animated_slugs": list(ANIMATED_GESTURE_SLUGS),
            "animated_total": len(ANIMATED_GESTURE_SLUGS),
            "catalog_total": len(MUDRA_CATALOG),
            "pathways": HASTA_PATHWAYS,
            "progress": progress_map,
            "recent": recent_gestures[:8],
            "completed_demos": completed_demos,
            "recommended_next": recommended_next,
        }

    @router.post("/api/mudra/hasta-studio/progress")
    def update_hasta_progress(body: HastaProgressRequest, request: Request, response: Response):
        auth._check_origin(request)
        m = resolve_mudra(body.gesture_slug)
        if not m:
            raise AppError(404, "gesture_not_found", "Gesture not found.")
        slug = m["slug"]
        owner, user_id = _owner_info(request, response)
        assert owner is not None
        with request.app.state.db.connect() as conn:
            existing = conn.execute(
                """SELECT last_step_index, completed_steps_json, demo_completed, follow_along_completed, opened_count
                   FROM hasta_studio_progress WHERE owner=? AND gesture_slug=?""",
                (owner, slug),
            ).fetchone()
            completed_steps = set(json.loads(existing["completed_steps_json"] or "[]")) if existing else set()
            if body.completed_step_index is not None:
                completed_steps.add(int(body.completed_step_index))
            completed_list = sorted(completed_steps)
            demo_done = int(body.demo_completed) if body.demo_completed is not None else (int(existing["demo_completed"]) if existing else 0)
            follow_done = int(body.follow_along_completed) if body.follow_along_completed is not None else (int(existing["follow_along_completed"]) if existing else 0)
            opened_count = (int(existing["opened_count"]) if existing else 0) + (1 if body.opened else 0)
            if opened_count == 0:
                opened_count = 1
            conn.execute(
                """INSERT INTO hasta_studio_progress (
                     owner, user_id, gesture_slug, last_step_index, completed_steps_json,
                     demo_completed, follow_along_completed, opened_count, last_opened_at, updated_at
                   ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
                   ON CONFLICT(owner, gesture_slug) DO UPDATE SET
                     user_id = COALESCE(excluded.user_id, hasta_studio_progress.user_id),
                     last_step_index = excluded.last_step_index,
                     completed_steps_json = excluded.completed_steps_json,
                     demo_completed = excluded.demo_completed,
                     follow_along_completed = excluded.follow_along_completed,
                     opened_count = excluded.opened_count,
                     last_opened_at = CASE WHEN ? THEN datetime('now') ELSE hasta_studio_progress.last_opened_at END,
                     updated_at = datetime('now')""",
                (
                    owner, user_id, slug, body.step_index, json.dumps(completed_list),
                    demo_done, follow_done, opened_count, int(body.opened),
                ),
            )
            if demo_done or follow_done:
                conn.execute(
                    """INSERT INTO dance_saved_mudras (owner, user_id, gesture_slug, saved, studied)
                       VALUES (?, ?, ?, 0, 1)
                       ON CONFLICT(owner, gesture_slug) DO UPDATE SET
                         user_id = COALESCE(excluded.user_id, dance_saved_mudras.user_id),
                         studied = 1,
                         updated_at = datetime('now')""",
                    (owner, user_id, slug),
                )
            if body.demo_completed:
                conn.execute(
                    """INSERT INTO dance_activity_events (id, owner, user_id, activity_type, gesture_slug, metadata_json)
                       VALUES (?, ?, ?, 'hasta_demo', ?, ?)""",
                    (uuid.uuid4().hex, owner, user_id, slug, json.dumps({"steps_completed": len(completed_list)})),
                )
            if body.follow_along_completed:
                conn.execute(
                    """INSERT INTO dance_activity_events (id, owner, user_id, activity_type, gesture_slug, metadata_json)
                       VALUES (?, ?, ?, 'hasta_follow_along', ?, ?)""",
                    (uuid.uuid4().hex, owner, user_id, slug, json.dumps({"steps_completed": len(completed_list)})),
                )
        response.headers.update(PRIVATE_HEADERS)
        return {
            "gesture_slug": slug,
            "last_step_index": body.step_index,
            "completed_steps": completed_list,
            "demo_completed": bool(demo_done),
            "follow_along_completed": bool(follow_done),
            "animated": slug in ANIMATED_GESTURE_SET,
        }

    @router.get("/api/mudra/progress")
    def dance_progress(request: Request, response: Response):
        owner, _ = _owner_info(request)
        if not owner:
            response.headers.update(PRIVATE_HEADERS)
            return {
                "lessons_completed": 0,
                "lessons_total": len(DANCE_LESSONS),
                "gestures_studied": 0,
                "gestures_total": len(MUDRA_CATALOG),
                "saved_mudras": [],
                "practice_attempts": 0,
                "recognition_matches": 0,
                "quizzes_completed": 0,
                "recent_attempts": [],
                "completed_lesson_ids": [],
                "next_lesson": DANCE_LESSONS[0],
                "hasta_studio": {
                    "demos_completed": 0,
                    "animated_total": len(ANIMATED_GESTURE_SLUGS),
                    "recent_gestures": [],
                    "recommended_next": ANIMATED_GESTURE_SLUGS[0],
                },
            }
        with request.app.state.db.connect() as conn:
            lesson_rows = conn.execute(
                "SELECT lesson_id, completed, practised, quiz_correct, quiz_total FROM dance_lesson_progress WHERE owner=?",
                (owner,),
            ).fetchall()
            saved_rows = conn.execute(
                "SELECT gesture_slug, saved, studied FROM dance_saved_mudras WHERE owner=?",
                (owner,),
            ).fetchall()
            attempt_stats = conn.execute(
                "SELECT COUNT(*) total, COALESCE(SUM(matched_target), 0) matches FROM mudra_practice_attempts WHERE owner=?",
                (owner,),
            ).fetchone()
            recent_rows = conn.execute(
                """SELECT id, mode, target_gesture, predicted_gesture, assessment_status, matched_target, abstained, created_at
                   FROM mudra_practice_attempts WHERE owner=? ORDER BY created_at DESC LIMIT 8""",
                (owner,),
            ).fetchall()
            quiz_count = conn.execute(
                "SELECT COUNT(*) FROM dance_activity_events WHERE owner=? AND activity_type IN ('lesson_quiz', 'identify_quiz', 'knowledge_quiz')",
                (owner,),
            ).fetchone()[0]
            hasta_rows = conn.execute(
                """SELECT gesture_slug, last_step_index, completed_steps_json, demo_completed, follow_along_completed, updated_at
                   FROM hasta_studio_progress WHERE owner=? ORDER BY updated_at DESC""",
                (owner,),
            ).fetchall()

        completed_ids = [r["lesson_id"] for r in lesson_rows if r["completed"]]
        studied_slugs = [r["gesture_slug"] for r in saved_rows if r["studied"]]
        saved_mudras = [
            {
                "slug": r["gesture_slug"],
                "display_name": MUDRA_BY_SLUG[r["gesture_slug"]]["display_name"],
                "model_label": MUDRA_BY_SLUG[r["gesture_slug"]]["model_label"],
                "gesture_type": MUDRA_BY_SLUG[r["gesture_slug"]]["gesture_type"],
            }
            for r in saved_rows
            if r["saved"] and r["gesture_slug"] in MUDRA_BY_SLUG
        ]
        hasta_completed = [r["gesture_slug"] for r in hasta_rows if r["demo_completed"]]
        hasta_recent = [
            {
                "slug": r["gesture_slug"],
                "display_name": MUDRA_BY_SLUG[r["gesture_slug"]]["display_name"],
                "model_label": MUDRA_BY_SLUG[r["gesture_slug"]]["model_label"],
                "last_step_index": int(r["last_step_index"]),
                "completed_steps_count": len(json.loads(r["completed_steps_json"] or "[]")),
                "demo_completed": bool(r["demo_completed"]),
                "follow_along_completed": bool(r["follow_along_completed"]),
                "updated_at": r["updated_at"],
            }
            for r in hasta_rows[:6]
            if r["gesture_slug"] in MUDRA_BY_SLUG
        ]
        recommended_hasta = next((s for s in ANIMATED_GESTURE_SLUGS if s not in set(hasta_completed)), ANIMATED_GESTURE_SLUGS[0])
        next_lesson = next((lsn for lsn in DANCE_LESSONS if lsn["id"] not in set(completed_ids)), DANCE_LESSONS[-1])
        response.headers.update(PRIVATE_HEADERS)
        return {
            "lessons_completed": len(completed_ids),
            "lessons_total": len(DANCE_LESSONS),
            "gestures_studied": len(studied_slugs),
            "gestures_total": len(MUDRA_CATALOG),
            "saved_mudras": saved_mudras,
            "studied_slugs": studied_slugs,
            "practice_attempts": int(attempt_stats["total"]),
            "recognition_matches": int(attempt_stats["matches"]),
            "quizzes_completed": int(quiz_count),
            "completed_lesson_ids": completed_ids,
            "recent_attempts": [dict(r) | {"matched_target": bool(r["matched_target"]), "abstained": bool(r["abstained"])} for r in recent_rows],
            "next_lesson": {"id": next_lesson["id"], "title": next_lesson["title"], "module_title": next_lesson["module_title"]},
            "hasta_studio": {
                "demos_completed": len(hasta_completed),
                "animated_total": len(ANIMATED_GESTURE_SLUGS),
                "recent_gestures": hasta_recent,
                "recommended_next": recommended_hasta,
            },
        }

    @router.get("/api/mudra/coach/history")
    def mudra_coach_history(request: Request, response: Response, limit: int = Query(default=20, ge=1, le=50)):
        owner, _ = _owner_info(request)
        response.headers.update(PRIVATE_HEADERS)
        if not owner:
            return {"turns": []}
        with request.app.state.db.connect() as conn:
            rows = conn.execute(
                """SELECT id, gesture_slug, lesson_id, attempt_id, question, reply_json, created_at
                   FROM dance_coach_turns WHERE owner=? ORDER BY created_at DESC LIMIT ?""",
                (owner, limit),
            ).fetchall()
        turns = [
            {
                "id": r["id"],
                "gesture_slug": r["gesture_slug"],
                "lesson_id": r["lesson_id"],
                "attempt_id": r["attempt_id"],
                "question": r["question"],
                "reply": json.loads(r["reply_json"]),
                "created_at": r["created_at"],
            }
            for r in reversed(rows)
        ]
        return {"turns": turns}

    @router.delete("/api/mudra/coach/history", status_code=204)
    def clear_mudra_coach_history(request: Request):
        auth._check_origin(request)
        owner, _ = _owner_info(request)
        if owner:
            with request.app.state.db.connect() as conn:
                conn.execute("DELETE FROM dance_coach_turns WHERE owner=?", (owner,))
        return Response(status_code=204, headers=PRIVATE_HEADERS)

    @router.post("/api/mudra/coach")
    def mudra_coach(body: DanceCoachRequest, request: Request, response: Response, _rl: None = Depends(_rate_limit)):
        auth._check_origin(request)
        owner, user_id = _owner_info(request, response)
        attempt_record = None
        studied_slugs: list[str] = []
        if owner:
            with request.app.state.db.connect() as conn:
                if body.attempt_id:
                    row = conn.execute(
                        """SELECT target_gesture, predicted_gesture, predictions_json, input_mode,
                                  hands_detected, quality_status, assessment_status, abstained
                           FROM mudra_practice_attempts WHERE id=? AND owner=?""",
                        (body.attempt_id, owner),
                    ).fetchone()
                    if row:
                        attempt_record = dict(row) | {"predictions": json.loads(row["predictions_json"] or "[]")}
                studied_slugs = [
                    r["gesture_slug"]
                    for r in conn.execute("SELECT gesture_slug FROM dance_saved_mudras WHERE owner=? AND studied=1", (owner,)).fetchall()
                ]

        reply = answer_dance_coach(
            body.message,
            settings=request.app.state.settings,
            gateway=request.app.state.coach_gateway,
            gesture_slug=body.gesture_slug,
            lesson_id=body.lesson_id,
            attempt=attempt_record,
            studied_slugs=studied_slugs,
            index=get_dance_index(),
            allow_external=body.allow_external,
            feature=body.feature,
            current_step_index=body.current_step_index,
            current_step_id=body.current_step_id,
            current_step_title=body.current_step_title,
            current_instruction=body.current_instruction,
            highlighted_fingers=body.highlighted_fingers,
            landmark_observations=body.landmark_observations,
        )
        if owner:
            turn_id = uuid.uuid4().hex
            with request.app.state.db.connect() as conn:
                conn.execute(
                    """INSERT INTO dance_coach_turns (id, owner, user_id, gesture_slug, lesson_id, attempt_id, question, reply_json)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (turn_id, owner, user_id, body.gesture_slug, body.lesson_id, body.attempt_id, body.message.strip(), json.dumps(reply)),
                )
        response.headers.update(PRIVATE_HEADERS)
        return reply

    return router
