"""Local artwork evidence and grounded provider explanations."""
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .coach_knowledge import KnowledgeIndex
from .coach_workflow import Practice, teaching_practice
from .lessons import LESSON_BY_ID, LESSONS
from .vision.evidence import Swatch

ENHANCEMENT_DISALLOWED = re.compile(
    r"https?://|www\.|<\s*/?\w|\b(?:certif\w*|authenticity|verified artist)\b|\[[^\]]+\]"
    r"|\b(?:bounding box|artistic grade|system prompt|api key|artistically incorrect)\b",
    re.I,
)
PUBLIC_ONLY_DISALLOWED = re.compile(r"\b(?:detected|your (?:image|photo|drawing|painting|artwork))\b", re.I)


class ArtworkEvidence(BaseModel):
    intended_art_form: str
    predicted_art_form: str | None
    class_probabilities: dict[str, float]
    model_version: str | None
    assessment_status: str
    confidence_warning: str | None
    limitations: list[str]
    reference_ids: list[str]
    capture_guidance: list[str]
    measured_palette: list[Swatch]


class Exercise(Practice):
    difficulty: str


class HybridReport(BaseModel):
    evidence: ArtworkEvidence
    teaching: list[dict]
    practice: list[Exercise]
    next_upload: str
    external_available: bool
    enhancement: dict | None = None


def local_report(report: dict, index: KnowledgeIndex, external: bool, progress: dict | None = None) -> HybridReport:
    art = report["target_art_form"]
    advanced = report.get("advanced_analysis") or {}
    measured = report.get("photo_observations") or advanced
    probabilities = report.get("probabilities") or {}
    warning = report.get("confidence_note") or None
    state = advanced.get("state")
    if state is None:
        if probabilities:
            state = "uncertain_style" if warning else "style_estimate"
        else:
            state = "guided_review" if not report.get("automated_supported") else "artwork_unconfirmed"
    lesson = advanced.get("guidance", {}).get("lesson_id")
    hits = index.search("history context materials technique practice", art=art, lesson=lesson, limit=3)
    candidates = sorted(
        (item for item in LESSONS if item["art_form"] == art),
        key=lambda item: (bool((progress or {}).get(item["id"], {}).get("completed")),
                          item["id"] != lesson, item["stage"] != "Foundation"),
    )
    practice = []
    for item in candidates[:3]:
        practice.append(Exercise(**teaching_practice(item).model_dump(), difficulty=item["stage"]))
    if len(practice) < 3 and candidates:
        item = candidates[-1]
        review = teaching_practice(item)
        practice.append(Exercise(**(review.model_dump() | {
            "id": review.id + "-compare", "title": "Repeat and compare", "minutes": 10,
            "activity": "Repeat a small section, changing only one technique. Compare the two studies side by side.",
        }), difficulty=item["stage"]))
    limitations = ["The result cannot establish artistic quality, provenance, materials or maker identity."]
    if report.get("experimental_model") == "v4":
        limitations.append("Experimental V4 style probabilities are uncalibrated; independent test, rights verification, and OOD validation remain pending.")
    return HybridReport(
        evidence=ArtworkEvidence(
            intended_art_form=art, predicted_art_form=report.get("predicted_art_form"),
            class_probabilities=probabilities, model_version=report.get("model_version") if probabilities else None,
            assessment_status=state, confidence_warning=warning,
            limitations=limitations,
            reference_ids=[item["id"] for item in advanced.get("references", ())],
            capture_guidance=measured.get("quality", {}).get("guidance", []),
            measured_palette=measured.get("palette", []),
        ),
        teaching=[{
            "id": hit.document.document_id, "title": hit.document.title, "text": hit.document.content,
            "sources": [source.model_dump() for source in hit.document.sources],
        } for hit in hits],
        practice=practice, next_upload="Photograph your next study straight on in even, indirect light.",
        external_available=external,
    )


class EnhancementRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    share_artwork_evidence: Literal[True]


class ExplanationSelection(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    focus: Literal["capture", "style", "practice"]
    source_id: str = Field(min_length=1, max_length=80)
    lesson_id: str = Field(min_length=1, max_length=60)
    explanation: str | None = Field(default=None, min_length=25, max_length=1200)
    next_steps: list[str] = Field(default_factory=list, max_length=5)


def _valid_text(text: str, *, include_observations: bool) -> bool:
    cleaned = text.strip()
    if not cleaned or ENHANCEMENT_DISALLOWED.search(cleaned):
        return False
    if not include_observations and PUBLIC_ONLY_DISALLOWED.search(cleaned):
        return False
    return True


def enhance(report: HybridReport, gateway, *, include_observations: bool = True) -> dict:
    evidence = report.evidence
    lessons = {item.lesson_id: item for item in report.practice}
    sources = {item["id"]: item for item in report.teaching}
    explanations = {
        "capture": report.next_upload,
        "style": ("Use the style estimate to choose examples for comparison." if evidence.class_probabilities
                  else "Use the selected tradition’s lesson and compare your study with credited examples."),
        "practice": "Try a short exercise and use the lesson’s self-check before photographing your next study.",
    }
    if not report.external_available or not sources or not lessons:
        return {"status": "local_fallback"}
    payload = {
        "tradition": evidence.intended_art_form,
        "focus_options": {"capture": "retake photo", "style": "compare style", "practice": "beginner exercise"},
        "lessons": {key: LESSON_BY_ID[key]["title"] for key in lessons},
        "public_excerpts": {key: value["text"][:140] for key, value in sources.items()},
    }
    instruction = "Pick focus=practice from public notes; do not claim to see an image."
    if include_observations:
        payload.update(
            predicted_art_form=evidence.predicted_art_form,
            model_probabilities={k: round(float(v), 2) for k, v in evidence.class_probabilities.items()},
            assessment=evidence.assessment_status,
            style_estimate_available=bool(evidence.class_probabilities),
            has_warning=bool(evidence.confidence_warning),
            confidence_warning=evidence.confidence_warning,
            capture_guidance=evidence.capture_guidance[:1],
            measured_palette=[{"hex": s.hex, "proportion": round(float(s.proportion), 2)}
                              for s in evidence.measured_palette[:2]],
            limitations=evidence.limitations[:1],
        )
        instruction = (
            "Choose capture if visibility is low, practice if guidance-only, else style. "
            "Mention uncertainty may come from style overlap or photo lighting; never call the art incorrect."
        )
    default_focus = ("capture" if evidence.assessment_status == "artwork_unconfirmed"
                     else "practice" if not evidence.class_probabilities else "style")
    default_source = next(iter(sources))
    default_lesson = next(iter(lessons))
    output = gateway.generate("artwork", (
        "Respond directly and briefly. Return ONLY valid JSON with keys focus, source_id, lesson_id, and a 2-sentence explanation. "
        f"Recommended keys: focus=\"{default_focus}\", source_id=\"{default_source}\", lesson_id=\"{default_lesson}\". "
        "No links, grades, or authenticity claims. "
        f"{instruction}"
    ), payload, consent=True)
    try:
        chosen = ExplanationSelection.model_validate(output)
        source = sources[chosen.source_id]
        exercise = lessons[chosen.lesson_id]
    except (ValidationError, KeyError):
        return {"status": "local_fallback"}
    explanation = explanations[chosen.focus]
    if chosen.explanation is not None:
        if not _valid_text(chosen.explanation, include_observations=include_observations):
            return {"status": "local_fallback"}
        explanation = chosen.explanation.strip()
    next_steps: list[str] = []
    for step in chosen.next_steps:
        if not isinstance(step, str) or not 4 <= len(step.strip()) <= 240 or not _valid_text(step, include_observations=include_observations):
            return {"status": "local_fallback"}
        next_steps.append(step.strip())
    return {
        "status": "ai_assisted",
        "explanation": explanation,
        "next_steps": next_steps,
        "teaching": source,
        "exercise": exercise.model_dump(),
        "includes_observations": include_observations,
    }
