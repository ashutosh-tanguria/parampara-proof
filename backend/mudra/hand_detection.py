"""Independent hand and wrist-region localization for close-up, upper-body, and full-body photos.

Uses MediaPipe Hand Landmarker (Apache-2.0) when available, with an optional Pose Landmarker
wrist-region fallback strictly to assist hand localization in distant full-body images.
Never modifies the trained mudra models and never blocks manual cropping or direct hand analysis.
"""
from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image

from .preprocessing import CropBox

log = logging.getLogger("parampara.mudra.hand_detection")

HAND_MARGIN_RATIO = 0.30
MIN_HAND_PX = 48
MIN_CROP_PX = 64
BLUR_WARN_THRESHOLD = 45.0
BRIGHTNESS_MIN = 32.0
BRIGHTNESS_MAX = 238.0


@dataclass
class DetectedHand:
    index: int
    handedness: str
    score: float
    box: CropBox
    pixel_width: int
    pixel_height: int
    clipped_edges: list[str] = field(default_factory=list)
    landmarks: list[dict[str, float]] = field(default_factory=list)
    source: str = "hand_landmarker"

    def to_dict(self) -> dict:
        return {
            "index": self.index,
            "handedness": self.handedness,
            "score": round(self.score, 4),
            "box": self.box.to_dict(),
            "pixel_width": self.pixel_width,
            "pixel_height": self.pixel_height,
            "clipped_edges": self.clipped_edges,
            "landmarks": self.landmarks,
            "source": self.source,
        }


@dataclass
class LocalizationResult:
    detector_available: bool
    detector_source: str
    image_width: int
    image_height: int
    framing: str  # close_up_hand | upper_body | full_body | unknown
    hands_detected: int
    people_detected: int
    multi_person_ambiguous: bool
    hands: list[DetectedHand]
    combined_box: CropBox | None
    recommended_box: CropBox | None
    recommended_mode: str  # original_hand_image | automatic_hand_crop | manual_hand_crop
    quality_status: str  # suitable | low_detail | needs_manual_crop | ambiguous_hands | no_hand_detected | detector_unavailable
    blur_score: float
    brightness: float
    warnings: list[str]
    guidance: list[str]
    localization_ms: float

    def to_dict(self) -> dict:
        return {
            "detector_available": self.detector_available,
            "detector_source": self.detector_source,
            "image_width": self.image_width,
            "image_height": self.image_height,
            "framing": self.framing,
            "hands_detected": self.hands_detected,
            "people_detected": self.people_detected,
            "multi_person_ambiguous": self.multi_person_ambiguous,
            "hands": [h.to_dict() for h in self.hands],
            "combined_box": self.combined_box.to_dict() if self.combined_box else None,
            "recommended_box": self.recommended_box.to_dict() if self.recommended_box else None,
            "recommended_mode": self.recommended_mode,
            "quality_status": self.quality_status,
            "blur_score": round(self.blur_score, 2),
            "brightness": round(self.brightness, 1),
            "warnings": self.warnings,
            "guidance": self.guidance,
            "localization_ms": round(self.localization_ms, 1),
        }


def image_sharpness_and_brightness(image: Image.Image) -> tuple[float, float]:
    """Compute lightweight Laplacian-style sharpness and mean luminance using NumPy."""
    gray = np.asarray(image.convert("L"), dtype=np.float32)
    brightness = float(gray.mean()) if gray.size else 0.0
    if gray.shape[0] < 3 or gray.shape[1] < 3:
        return 0.0, brightness
    # Downscale large images for consistent, fast sharpness estimation
    if max(gray.shape) > 512:
        step = max(1, max(gray.shape) // 512)
        gray = gray[::step, ::step]
    lap = (
        -4.0 * gray[1:-1, 1:-1]
        + gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
    )
    return float(lap.var()), brightness


def _expand_box_with_margin(
    x_min: float, y_min: float, x_max: float, y_max: float,
    img_w: int, img_h: int, margin_ratio: float = HAND_MARGIN_RATIO,
) -> CropBox:
    bw = max(0.01, x_max - x_min)
    bh = max(0.01, y_max - y_min)
    # Keep a slightly square-friendly contextual margin without stretching the image
    pad_x = max(bw * margin_ratio, (bh * img_h / max(1, img_w)) * (margin_ratio * 0.6))
    pad_y = max(bh * margin_ratio, (bw * img_w / max(1, img_h)) * (margin_ratio * 0.6))
    nx1 = max(0.0, x_min - pad_x)
    ny1 = max(0.0, y_min - pad_y)
    nx2 = min(1.0, x_max + pad_x)
    ny2 = min(1.0, y_max + pad_y)
    return CropBox(x=nx1, y=ny1, w=max(0.02, nx2 - nx1), h=max(0.02, ny2 - ny1)).clamp()


def _union_boxes(boxes: list[CropBox], pad: float = 0.04) -> CropBox:
    x1 = max(0.0, min(b.x for b in boxes) - pad)
    y1 = max(0.0, min(b.y for b in boxes) - pad)
    x2 = min(1.0, max(b.x + b.w for b in boxes) + pad)
    y2 = min(1.0, max(b.y + b.h for b in boxes) + pad)
    return CropBox(x=x1, y=y1, w=max(0.02, x2 - x1), h=max(0.02, y2 - y1)).clamp()


class HandLocalizer:
    """Thread-safe lazy MediaPipe hand + optional pose-wrist localizer."""

    def __init__(self, models_dir: Path):
        self.models_dir = models_dir
        self._lock = threading.Lock()
        self._hand_landmarker = None
        self._pose_landmarker = None
        self._init_attempted = False
        self._available = False
        self._source = "unavailable"
        self._error: str | None = None

    def _ensure_loaded(self) -> None:
        if self._init_attempted:
            return
        with self._lock:
            if self._init_attempted:
                return
            self._init_attempted = True
            hand_task = self.models_dir / "hand_landmarker.task"
            pose_task = self.models_dir / "pose_landmarker_lite.task"
            if not hand_task.is_file():
                self._error = "MediaPipe hand_landmarker.task model file is not present."
                self._available = False
                return
            try:
                from mediapipe.tasks import python as mp_python
                from mediapipe.tasks.python import vision

                h_opts = vision.HandLandmarkerOptions(
                    base_options=mp_python.BaseOptions(model_asset_path=str(hand_task)),
                    num_hands=4,
                    min_hand_detection_confidence=0.35,
                    min_hand_presence_confidence=0.35,
                )
                self._hand_landmarker = vision.HandLandmarker.create_from_options(h_opts)
                self._available = True
                self._source = "mediapipe_hand_landmarker"
                if pose_task.is_file():
                    try:
                        p_opts = vision.PoseLandmarkerOptions(
                            base_options=mp_python.BaseOptions(model_asset_path=str(pose_task)),
                            num_poses=2,
                            min_pose_detection_confidence=0.45,
                        )
                        self._pose_landmarker = vision.PoseLandmarker.create_from_options(p_opts)
                        self._source = "mediapipe_hand_and_pose_assist"
                    except Exception as pe:
                        log.warning("Optional PoseLandmarker unavailable: %s", pe)
            except Exception as e:
                log.warning("HandLandmarker could not initialize: %s", e)
                self._error = str(e)
                self._available = False

    @property
    def available(self) -> bool:
        self._ensure_loaded()
        return self._available

    @property
    def status(self) -> dict:
        self._ensure_loaded()
        return {
            "available": self._available,
            "source": self._source,
            "error": self._error,
            "pose_assist_available": self._pose_landmarker is not None,
        }

    def localize(
        self,
        image: Image.Image,
        *,
        expected_gesture_type: str = "any",
    ) -> LocalizationResult:
        """Detect hands, assess framing and quality, and recommend a crop region."""
        t0 = time.perf_counter()
        rgb = image.convert("RGB")
        w, h = rgb.size
        blur_score, brightness = image_sharpness_and_brightness(rgb)

        warnings: list[str] = []
        guidance: list[str] = []
        if brightness < BRIGHTNESS_MIN:
            warnings.append("The photograph looks quite dark.")
            guidance.append("Move toward brighter, even lighting so finger edges are clear.")
        elif brightness > BRIGHTNESS_MAX:
            warnings.append("The photograph is very bright or washed out.")
            guidance.append("Reduce direct glare so the palm and fingers stay distinct from the background.")
        if blur_score < BLUR_WARN_THRESHOLD:
            warnings.append("The photograph appears soft or motion-blurred.")
            guidance.append("Hold the mudra steady for a moment before capturing.")

        self._ensure_loaded()
        if not self._available or self._hand_landmarker is None:
            guidance.append("Automatic hand localization is unavailable right now. Use the full close-up image or draw a manual crop around your hand(s).")
            return LocalizationResult(
                detector_available=False,
                detector_source="unavailable",
                image_width=w,
                image_height=h,
                framing="unknown",
                hands_detected=0,
                people_detected=0,
                multi_person_ambiguous=False,
                hands=[],
                combined_box=None,
                recommended_box=None,
                recommended_mode="original_hand_image",
                quality_status="detector_unavailable",
                blur_score=blur_score,
                brightness=brightness,
                warnings=warnings,
                guidance=guidance,
                localization_ms=(time.perf_counter() - t0) * 1000,
            )

        import mediapipe as mp

        np_rgb = np.ascontiguousarray(np.asarray(rgb, dtype=np.uint8))
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np_rgb)

        with self._lock:
            hand_res = self._hand_landmarker.detect(mp_image)
            pose_res = self._pose_landmarker.detect(mp_image) if self._pose_landmarker is not None else None

        detected_hands: list[DetectedHand] = []
        for idx, lm_list in enumerate(hand_res.hand_landmarks or []):
            xs = [lm.x for lm in lm_list]
            ys = [lm.y for lm in lm_list]
            x_min, x_max = max(0.0, min(xs)), min(1.0, max(xs))
            y_min, y_max = max(0.0, min(ys)), min(1.0, max(ys))
            clipped: list[str] = []
            if x_min < 0.015:
                clipped.append("left")
            if x_max > 0.985:
                clipped.append("right")
            if y_min < 0.015:
                clipped.append("top")
            if y_max > 0.985:
                clipped.append("bottom")
            box = _expand_box_with_margin(x_min, y_min, x_max, y_max, w, h)
            px_w = max(1, int(round((x_max - x_min) * w)))
            px_h = max(1, int(round((y_max - y_min) * h)))
            handed_label = "Unknown"
            score = 0.0
            if hand_res.handedness and idx < len(hand_res.handedness) and hand_res.handedness[idx]:
                cat = hand_res.handedness[idx][0]
                handed_label = cat.category_name or "Unknown"
                score = float(cat.score or 0.0)
            landmarks = [{"x": round(lm.x, 4), "y": round(lm.y, 4)} for lm in lm_list]
            detected_hands.append(
                DetectedHand(
                    index=idx,
                    handedness=handed_label,
                    score=score,
                    box=box,
                    pixel_width=px_w,
                    pixel_height=px_h,
                    clipped_edges=clipped,
                    landmarks=landmarks,
                    source="hand_landmarker",
                )
            )

        people_detected = len(pose_res.pose_landmarks) if pose_res and pose_res.pose_landmarks else 0
        pose_full_body = False
        if pose_res and pose_res.pose_landmarks:
            first_pose = pose_res.pose_landmarks[0]
            # Landmarks 25/26 are knees, 27/28 are ankles
            lower_vis = [first_pose[i].visibility for i in (25, 26, 27, 28) if i < len(first_pose) and first_pose[i].visibility is not None]
            if any(v > 0.5 for v in lower_vis):
                pose_full_body = True

            # Optional wrist-region fallback ONLY if HandLandmarker found 0 hands in a full/upper-body photo
            if not detected_hands and people_detected == 1:
                # Left wrist=15, pinky=17, index=19, thumb=21; Right wrist=16, pinky=18, index=20, thumb=22
                for side_idx, (side_name, pts) in enumerate([("Left", (15, 17, 19, 21)), ("Right", (16, 18, 20, 22))]):
                    visible_pts = [
                        first_pose[p]
                        for p in pts
                        if p < len(first_pose) and (first_pose[p].visibility or 0.0) > 0.45
                        and 0.0 <= first_pose[p].x <= 1.0 and 0.0 <= first_pose[p].y <= 1.0
                    ]
                    if len(visible_pts) >= 2:
                        xs = [p.x for p in visible_pts]
                        ys = [p.y for p in visible_pts]
                        cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
                        span = max(0.08, max(max(xs) - min(xs), max(ys) - min(ys)) * 2.2)
                        box = _expand_box_with_margin(
                            max(0.0, cx - span * 0.5),
                            max(0.0, cy - span * 0.5),
                            min(1.0, cx + span * 0.5),
                            min(1.0, cy + span * 0.5),
                            w, h, margin_ratio=0.35,
                        )
                        px_w = max(1, int(round(box.w * w)))
                        px_h = max(1, int(round(box.h * h)))
                        detected_hands.append(
                            DetectedHand(
                                index=side_idx,
                                handedness=side_name,
                                score=0.4,
                                box=box,
                                pixel_width=px_w,
                                pixel_height=px_h,
                                clipped_edges=[],
                                landmarks=[],
                                source="pose_wrist_assist",
                            )
                        )

        multi_person_ambiguous = len(detected_hands) > 2 or people_detected > 1
        combined_box = _union_boxes([dh.box for dh in detected_hands]) if len(detected_hands) >= 2 else (detected_hands[0].box if detected_hands else None)

        # Assess framing based on largest hand area + pose visibility
        max_hand_area = max((dh.box.w * dh.box.h for dh in detected_hands), default=0.0)
        if pose_full_body or (detected_hands and max_hand_area < 0.08):
            framing = "full_body"
        elif detected_hands and max_hand_area >= 0.28:
            framing = "close_up_hand"
        elif detected_hands:
            framing = "upper_body"
        else:
            framing = "unknown"

        # Determine recommended box & quality status
        recommended_box: CropBox | None = None
        recommended_mode = "original_hand_image"
        quality_status = "suitable"

        if not detected_hands:
            quality_status = "no_hand_detected"
            recommended_mode = "original_hand_image"
            warnings.append("No hand landmarks were automatically detected.")
            guidance.append(
                "If this is already a close-up hand photo, you can analyze the original image directly, "
                "or draw a manual crop around your hand(s)."
            )
        elif multi_person_ambiguous:
            quality_status = "ambiguous_hands"
            recommended_box = combined_box
            recommended_mode = "manual_hand_crop"
            warnings.append("Multiple people or more than two hands were detected.")
            guidance.append("Select the exact hand region you want to analyze using manual crop so the wrong hand is not evaluated.")
        else:
            # Choose best region based on expected gesture type
            if expected_gesture_type == "double_hand":
                if len(detected_hands) >= 2 and combined_box is not None:
                    recommended_box = combined_box
                else:
                    recommended_box = detected_hands[0].box
                    warnings.append("Only one hand was detected for a double-hand gesture.")
                    guidance.append("Include both hands clearly in one frame, or expand the manual crop to cover both hands.")
            elif expected_gesture_type == "single_hand" and len(detected_hands) == 2:
                # Pick the larger/more prominent hand as default, but inform user they can switch
                best = max(detected_hands, key=lambda dh: dh.pixel_width * dh.pixel_height)
                recommended_box = best.box
                guidance.append("Two hands are visible for a single-hand gesture. Confirm which hand to analyze or switch hands below.")
            else:
                recommended_box = combined_box if len(detected_hands) == 2 else detected_hands[0].box

            # Check if close-up already fills the frame well (avoid unnecessary cropping)
            if framing == "close_up_hand" and recommended_box and (recommended_box.w * recommended_box.h) >= 0.55:
                recommended_mode = "original_hand_image"
            else:
                recommended_mode = "automatic_hand_crop"

            # Check hand pixel detail and edge clipping
            min_hand_dim = min(min(dh.pixel_width, dh.pixel_height) for dh in detected_hands)
            if min_hand_dim < MIN_HAND_PX:
                quality_status = "low_detail"
                warnings.append(f"Detected hand is very small ({min_hand_dim}px). Cropping a distant full-body photo cannot recover missing finger detail.")
                guidance.append("Capture a closer photo of your hand(s) for more reliable gesture recognition.")
            elif any(dh.clipped_edges for dh in detected_hands):
                warnings.append("Part of the hand is very close to the image edge and fingers may be clipped.")
                guidance.append("Step back slightly or adjust framing so all fingertips and the palm stay inside the frame.")

            if framing == "full_body":
                guidance.append("Full-body framing detected. Review the cropped hand region before analyzing, as benchmark metrics come from hand-focused images.")

        return LocalizationResult(
            detector_available=True,
            detector_source=self._source,
            image_width=w,
            image_height=h,
            framing=framing,
            hands_detected=len(detected_hands),
            people_detected=people_detected,
            multi_person_ambiguous=multi_person_ambiguous,
            hands=detected_hands,
            combined_box=combined_box,
            recommended_box=recommended_box,
            recommended_mode=recommended_mode,
            quality_status=quality_status,
            blur_score=blur_score,
            brightness=brightness,
            warnings=warnings,
            guidance=guidance,
            localization_ms=(time.perf_counter() - t0) * 1000,
        )
