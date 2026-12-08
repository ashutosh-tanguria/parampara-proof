"""Structured educational assessment and honest uncertainty formatting for mudra inference."""
from __future__ import annotations

from .hand_detection import LocalizationResult
from .model_service import InferenceOutput


def build_assessment(
    inference: InferenceOutput,
    *,
    intended_gesture: str | None,
    input_mode: str,
    localization: LocalizationResult | None,
    gesture_lookup: dict[str, dict],
) -> dict:
    """Translate raw ensemble inference + framing/quality into honest educational feedback.

    Never presents classifier confidence as a dance correctness score and never fabricates
    finger-level errors from classification probabilities.
    """
    predicted = inference.predicted_gesture
    top_preds = inference.predictions
    quality_status = localization.quality_status if localization else "suitable"
    framing = localization.framing if localization else "unknown"

    limitations = [
        "Static gesture recognition across 50 closed-set dataset labels only; does not evaluate choreography, rhythm, or full-body dance.",
        "Provisional research ensemble fusion (equal logit average); exported temperature calibration parity is unverified due to checkpoint hash discrepancy.",
        "Model scores reflect visual similarity to the 50 supported classes, not an instructor dance correctness grade.",
        "No validated finger-level mistake detector or unknown-gesture detector is installed.",
    ]
    if input_mode != "original_hand_image" or framing == "full_body":
        limitations.append(
            "Hand cropping from upper-body or full-body photos is an additional input-domain step outside the original hand-focused benchmark."
        )

    guidance: list[str] = []
    source_ids: list[str] = ["bharatanatyam-model-limitations"]

    # Determine honest user-facing status & summary
    if quality_status == "low_detail":
        status = "low_hand_detail"
        summary = "The hand appears too small or lacking detail in this image. Please capture a closer image or adjust the crop."
        guidance.append("Move closer so your hand fills more of the frame, with all fingers clearly visible against a plain background.")
    elif inference.abstained:
        status = "uncertain"
        names = ", ".join(p["model_label"] for p in top_preds[:3])
        summary = f"The model is uncertain between several supported gestures ({names})."
        guidance.append("Compare your hand position with the reference description, check lighting and framing, or adjust the crop.")
        if not inference.models_agree:
            guidance.append(
                f"The two ensemble networks leaned toward different labels (ConvNeXt-Tiny: {inference.convnext_top1}; "
                f"EfficientNetV2-S: {inference.efficientnet_top1}), which increases uncertainty."
            )
    elif intended_gesture:
        if predicted == intended_gesture:
            status = "target_matches_prediction"
            summary = f"The prediction matches your selected gesture ({intended_gesture})."
            guidance.append("Still verify your palm orientation, thumb placement, and finger tension against the written steps and a qualified teacher.")
        else:
            status = "different_gesture_predicted"
            summary = f"A different supported gesture was predicted ({predicted}) instead of {intended_gesture}."
            target_info = gesture_lookup.get(intended_gesture)
            pred_info = gesture_lookup.get(predicted)
            if target_info and target_info.get("construction_steps"):
                guidance.append(f"For {target_info['display_name']}: {target_info['construction_steps'][0]}")
            if pred_info and pred_info.get("construction_steps"):
                guidance.append(f"By comparison, {pred_info['display_name']} is typically formed as: {pred_info['construction_steps'][0]}")
            guidance.append("Use Reference Comparison or ask the Dance Coach to review general distinctions between these two gestures.")
    else:
        status = "free_recognition_match"
        summary = f"Closest supported gesture label: {predicted}."
        pred_info = gesture_lookup.get(predicted)
        if pred_info and pred_info.get("description"):
            guidance.append(pred_info["description"])

    if intended_gesture and intended_gesture in gesture_lookup:
        source_ids.append(f"mudra-{gesture_lookup[intended_gesture]['slug']}")
    if predicted in gesture_lookup:
        sid = f"mudra-{gesture_lookup[predicted]['slug']}"
        if sid not in source_ids:
            source_ids.append(sid)

    return {
        "status": status,
        "summary": summary,
        "matched_target": bool(intended_gesture and predicted == intended_gesture and not inference.abstained),
        "abstained": inference.abstained,
        "calibration_verified": inference.calibration_verified,
        "models_agree": inference.models_agree,
        "convnext_top1": inference.convnext_top1,
        "efficientnet_top1": inference.efficientnet_top1,
        "raw_top_score": inference.top_raw_probability,
        "provisional_temperature_score": inference.top_provisional_temperature_probability,
        "provisional_threshold": inference.provisional_threshold,
        "fusion_method": inference.fusion_method,
        "educational_guidance": guidance,
        "source_ids": source_ids,
        "limitations": limitations,
    }
