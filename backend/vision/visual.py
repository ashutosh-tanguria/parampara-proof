"""Bounded image measurements and curriculum-aligned educational feedback."""
from collections import Counter
from collections.abc import Sequence

import numpy as np
from PIL import Image

from backend.lessons import LESSON_BY_ID
from backend.model_service import LOW_CONFIDENCE

from .evidence import AdvancedReport, Evidence, Guidance, ImageQuality, Reference, Swatch

FOUNDATIONS = {
    "warli": "l-3", "madhubani": "madhubani-border", "gond": "gond-patterns",
    "pattachitra": "pattachitra-lines", "kalamkari": "kalamkari-pattern", "pottery": "pottery-pinch",
}
COLOUR_EXERCISES = {
    "warli": "Try the same mark on two supports. Compare how readily it reads. One classroom example uses a light mark on an earth-coloured surface.",
    "madhubani": "Make two small swatches with the same outline. Try alternating two colours in one and leaving areas unfilled in the other.",
    "gond": "Fill two outline studies with the same repeat pattern. Change one colour and compare whether the direction of the marks still reads.",
    "pattachitra": "Test two colour combinations on a small framed study. Compare where the outline separates neighbouring colour areas.",
}


def _bounded_sample(image: Image.Image, side: int, resample=Image.Resampling.BOX) -> Image.Image:
    sample = image.convert("RGB") if image.mode != "RGB" else image.copy()
    sample.thumbnail((side, side), resample)
    return sample


def palette(image: Image.Image) -> tuple[list[Swatch], float]:
    """Report four RGB clusters and coverage over a bounded sample of the full photo."""
    indexed = _bounded_sample(image, 224).quantize(colors=8, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    rgb = indexed.getpalette()
    counts = Counter()
    for count, index in indexed.getcolors():
        hex_color = "#" + "".join(f"{value:02x}" for value in rgb[index*3:index*3+3])
        counts[hex_color] += count
    total = indexed.width * indexed.height
    swatches = [Swatch(hex=color, proportion=round(count / total, 3))
                for color, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:4]]
    return swatches, round(max(0, 1 - sum(s.proportion for s in swatches)), 3)


def assess_image(image: Image.Image, original_size: tuple[int, int]) -> ImageQuality:
    gray = np.asarray(_bounded_sample(image, 256).convert("L"), dtype=np.float32) / 255
    brightness = float(gray.mean())
    contrast = float(np.quantile(gray, .95) - np.quantile(gray, .05))
    dark, light = float((gray <= .025).mean()), float((gray >= .975).mean())
    sharpness = float(np.mean(np.diff(gray, n=2, axis=0) ** 2) + np.mean(np.diff(gray, n=2, axis=1) ** 2)) if min(gray.shape) >= 3 else 0
    guidance = []
    if min(original_size) < 160:
        guidance.append("Take a closer photograph so the shortest side is at least 160 pixels.")
    # A few dark lines on white paper can be perfectly visible. Use a more conservative
    # clipping check for suppressing display, and reserve low contrast for optional advice.
    clipped = (gray.size > 0 and (float(gray.max()) <= .025 or float(gray.min()) >= .975))
    if clipped:
        guidance.append("Almost no detail is visible. Fill the frame with the artwork and retake it in even light without flash.")
    elif brightness < .16:
        guidance.append("If the shadows hide marks, try brighter, even lighting.")
    elif contrast < .08 and dark < .97 and light < .97:
        guidance.append("If fine marks are hard to see, bring the camera closer and check the focus.")
    return ImageQuality(width=original_size[0], height=original_size[1], mean_luminance=brightness,
                        contrast=contrast, dark_fraction=dark, light_fraction=light, sharpness=sharpness,
                        guidance=guidance, limited_visibility=clipped)


def research_line_texture(image: Image.Image) -> dict:
    """Pixel-gradient diagnostics for controlled review. No motif or artistic inference."""
    g = np.asarray(_bounded_sample(image, 224).convert("L"), dtype=np.float32) / 255
    crop = g[:g.shape[0]-1, :g.shape[1]-1]
    dx, dy = g[:-1, 1:] - crop, g[1:, :-1] - crop
    active = np.hypot(dx, dy) >= .12
    angles = (np.rad2deg(np.arctan2(dy[active], dx[active])) + 90) % 180
    counts, _ = np.histogram(angles, bins=6, range=(0, 180))
    block = g[:g.shape[0]//4*4, :g.shape[1]//4*4]
    return {"method": "luminance-gradient-v1", "validation_status": "experimental",
            "edge_pixel_fraction": float(active.sum() / max(1, active.size)), "orientations_0_to_180": counts.tolist(),
            "mean_local_texture_sd": float(block.reshape(block.shape[0]//4, 4, block.shape[1]//4, 4)
                                           .std(axis=(1, 3)).mean()) if block.size else 0.0}


def make_report(image: Image.Image, quality: ImageQuality, legacy: dict, references: Sequence[Reference],
                *, model_unavailable: bool = False) -> AdvancedReport:
    art = legacy["target_art_form"]
    is_v4 = legacy.get("experimental_model") == "v4"
    lesson = LESSON_BY_ID[FOUNDATIONS[art]]
    if quality.limited_visibility:
        state = "insufficient_visibility"
    elif model_unavailable:
        state = "assessment_unavailable"
    elif not legacy["automated_supported"]:
        state = "guided_review"
    elif not legacy["looks_like_artwork"]:
        state = "artwork_unconfirmed"
    elif (legacy["predicted_art_form"] != art
          or legacy.get("uncertain_prediction")
          or (not is_v4 and max(legacy["probabilities"].values(), default=0) < LOW_CONFIDENCE)):
        state = "uncertain_style"
    else:
        state = "style_estimate"

    swatches, remaining = ([], 0.0)
    if state not in {"insufficient_visibility", "artwork_unconfirmed"}:
        swatches, remaining = palette(image)
    evidence = [Evidence(feature_id="image_visibility", category="image_quality", observation=f"{quality.width} × {quality.height} pixels",
                         method="bounded-luminance-v1", evidence_type="computed_image_property",
                         validation_status="technically_tested", limitations=["Lighting and framing can affect the visible marks."])]
    if swatches:
        evidence.append(Evidence(feature_id="dominant_palette", category="colour",
                                 observation="Main colours sampled across the whole photo.", method="median-cut-rgb-v1",
                                 evidence_type="computed_image_property", validation_status="technically_tested",
                                 limitations=["Lighting, surface and background affect the palette. Pigments are unknown."],
                                 related_lesson_ids=[lesson["id"]]))
    if state in {"style_estimate", "uncertain_style"}:
        style_limits = (
            ["Experimental V4 model: probabilities are uncalibrated; calibration, rights verification, and OOD validation remain pending.",
             "Mixed, unfamiliar and unfinished work can resemble any of the four classes."]
            if is_v4 else
            ["Mixed, unfamiliar and unfinished work can resemble any of the four classes."]
        )
        evidence.append(Evidence(feature_id="style_estimate", category="style",
                                 observation=(f"Closest of four styles: {legacy['predicted_art_form'].capitalize()}."
                                              if legacy["predicted_art_form"] else "The style is uncertain."),
                                 method=legacy["model_version"], evidence_type="classification_prediction",
                                 validation_status="preliminary", limitations=style_limits))
    evidence.append(Evidence(feature_id="motifs_and_technique", category="feature",
                             observation="Review motifs, tools and technique with the lesson or an art teacher.",
                             method="evidence-policy-v1", evidence_type="curated_educational_guidance",
                             validation_status="curated", applicability="unable_to_assess",
                             limitations=["This analysis has no practitioner-validated feature detector."],
                             related_lesson_ids=[lesson["id"]]))
    if references and swatches:
        evidence.append(Evidence(feature_id="study_reference", category="reference",
                                 observation="Credited example from your selected art form.", method="clip-cosine-v1",
                                 evidence_type="reference_similarity", validation_status="technically_tested",
                                 limitations=["The available collection is small. Use the example for your chosen exercise."],
                                 source_references=[r.source_url for r in references], related_lesson_ids=[lesson["id"]]))
    if state in {"insufficient_visibility", "artwork_unconfirmed"}:
        exercise = quality.guidance[0] if quality.guidance else "Upload a clear, close photograph of the area you want to discuss."
        self_check = "Check that the artwork fills the frame and the main marks are easy to see."
        based_on = ["image_visibility"]
    elif art in COLOUR_EXERCISES and swatches and swatches[0].proportion >= .55:
        exercise = COLOUR_EXERCISES[art]
        self_check = "Use the largest swatch to locate the largest colour area in the photograph, including any visible background."
        based_on = ["dominant_palette"]
    else:
        exercise, self_check = lesson["practice"], lesson["technique_note"]
        based_on = ["curriculum"]
    evidence.append(Evidence(feature_id="next_practice", category="practice", observation=exercise,
                             method="lesson-selection-v1", evidence_type="curated_educational_guidance",
                             validation_status="curated", related_lesson_ids=[lesson["id"]],
                             source_references=[s["url"] for s in lesson["sources"]],
                             limitations=["This is a classroom practice suggestion."]))
    guidance = Guidance(exercise=exercise, self_check=self_check, lesson_id=lesson["id"], lesson_title=lesson["title"], based_on=based_on)
    return AdvancedReport(state=state, quality=quality, palette=swatches, palette_unlisted_proportion=remaining,
                          evidence=evidence, references=list(references) if swatches else [], guidance=guidance)
