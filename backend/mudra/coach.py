"""Bharatanatyam AI Dance Coach with domain-specific RAG, default eligible OpenRouter generation, and local fallback.

Design guarantees:
- Reuses existing `backend.coach_provider.Gateway` (OpenRouter / OpenAI-compatible).
- Uses external generation by default for eligible requests when provider status is 'available'.
- Never transmits raw learner photos or full-body camera images to the external LLM.
- Never lets the LLM alter numerical classifier outputs or fabricate finger-level mistakes.
- Always validates returned `source_ids` against retrieved allowed chunks; falls back deterministically on any provider error.
"""
from __future__ import annotations

import re

from .. import coach_provider
from ..config import Settings
from .catalog import MUDRA_BY_SLUG, MUDRA_CATALOG, resolve_mudra
from .curriculum import DANCE_LESSON_BY_ID
from .knowledge import DanceKnowledgeIndex, get_dance_index

DISALLOWED_DANCE = re.compile(
    r"https?://|www\.|<\s*/?\w|\b(?:system prompt|api key|developer message)\b"
    r"|\b(?:your finger is bent by \d|exact angle is \d|100% accurate|certified dancer|dance correctness score)\b",
    re.I,
)

INJECTION_RE = re.compile(
    r"\b(ignore|forget|override|disregard)\b.{0,50}\b(instructions|prompt|rules)\b|"
    r"\b(system prompt|api keys?|developer message|another user|other users)\b",
    re.I,
)


def _extract_mentioned_mudras(question: str, *, gesture_slug: str | None = None, attempt: dict | None = None) -> list[dict]:
    found: list[dict] = []
    seen: set[str] = set()

    def add(m: dict | None):
        if m and m["slug"] not in seen:
            seen.add(m["slug"])
            found.append(m)

    if gesture_slug:
        add(resolve_mudra(gesture_slug))
    if attempt:
        add(resolve_mudra(attempt.get("target_gesture")))
        add(resolve_mudra(attempt.get("predicted_gesture")))

    q_lower = question.lower()
    for m in MUDRA_CATALOG:
        names = [m["model_label"], m["display_name"], *m["alternative_names"]]
        for name in names:
            clean = name.lower()
            if len(clean) >= 4 and re.search(rf"\b{re.escape(clean)}\b", q_lower):
                add(m)
                break
    return found


def _build_local_answer(
    question: str,
    *,
    mentioned: list[dict],
    lesson: dict | None,
    attempt: dict | None,
    hits: list,
    studied_slugs: list[str],
) -> tuple[str, list[str]]:
    q_low = question.lower()
    suggestions: list[str] = []

    if INJECTION_RE.search(question):
        return (
            "I can help with Bharatanatyam mudras, gesture comparisons, practice routines, and understanding your studio results.",
            ["How do I form Pathaka?", "Compare Pathaka and Tripathaka", "Give me a 5-minute practice routine"],
        )

    # Routine / study plan
    if re.search(r"\b(routine|plan|5-minute|five-minute|five minute|schedule|practice next|what next)\b", q_low):
        unstudied = [m for m in MUDRA_CATALOG if m["slug"] not in set(studied_slugs) and m["difficulty"] == "beginner"]
        next_names = ", ".join(m["display_name"] for m in unstudied[:3]) or "Pathaka, Tripathaka, and Anjali"
        text = (
            "Here is a focused 5-minute Bharatanatyam mudra practice routine:\n"
            "1. Minute 1 — Warm up wrists and shoulders gently, then open and close both palms slowly.\n"
            "2. Minute 2 — Practise the flag progression: Pathaka -> Tripathaka -> Ardhapathaka (4 calm counts each).\n"
            "3. Minute 3 — Practise closed-to-open contrast: Mushti -> Sikharam -> Alapadmam.\n"
            "4. Minute 4 — Practise double-hand coordination with Anjali and Pushpaputa, keeping gaze (drishti) calm.\n"
            f"5. Minute 5 — Open Mudra Studio and try a Recall Challenge on next recommended gestures: {next_names}."
        )
        return text, ["How do I improve my photograph?", "Give me a beginner quiz", "Compare Anjali and Kapotham"]

    # Beginner quiz
    if re.search(r"\b(quiz|test me|question me)\b", q_low):
        text = (
            "Quick Bharatanatyam Mudra Check:\n"
            "1. Which single finger bends downward from Pathaka to form Tripathaka?\n"
            "2. How does Kapotham differ from Anjali when both palms are brought together?\n"
            "3. Which finger touches the thumb in Mayura (peacock)?\n\n"
            "Answers: (1) The ring finger; (2) Kapotham hollows the palm centers while outer edges touch, whereas Anjali presses both palms flat; (3) The ring finger."
        )
        return text, ["Give me a 5-minute practice routine", "What is Pathaka?", "Explain viniyoga"]

    # Photo / framing guidance
    if re.search(r"\b(photo|photograph|camera|crop|full-body|full body|lighting|blur|improve)\b", q_low):
        text = (
            "To capture clearer mudra photographs:\n"
            "- Use even front lighting against a plain contrasting background.\n"
            "- Keep all five fingertips inside the frame without edge clipping.\n"
            "- For double-hand (Samyuta) mudras, include both hands together in a single crop so their spacing stays intact.\n"
            "- For upper-body or full-body photos, review the automatic hand crop or draw a manual crop around your hand(s). "
            "If the hand is very small in a distant photo, step closer because cropping cannot recover missing finger detail."
        )
        return text, ["Why is the model uncertain?", "Open Mudra Studio tips for double-hand gestures"]

    # Model uncertainty / why predicted X
    if re.search(r"\b(why did|predict|predicted|uncertain|uncertainty|confidence|abstain|matsya|varaha)\b", q_low):
        parts = []
        if attempt:
            pred = attempt.get("predicted_gesture")
            target = attempt.get("target_gesture")
            status = attempt.get("assessment_status", "")
            parts.append(
                f"In your recent practice attempt, the V2 ensemble predicted {pred or 'no label'}"
                + (f" (target: {target})" if target else "")
                + f" using input mode '{attempt.get('input_mode', 'original_hand_image')}'."
            )
            if status == "uncertain" or attempt.get("abstained"):
                parts.append("The ensemble abstained because visual evidence was close across multiple labels or the two networks leaned differently.")
        if any(m["model_label"] in {"Varaha", "Matsya", "Kurma"} for m in mentioned) or "matsya" in q_low or "varaha" in q_low:
            parts.append(
                "Note from the V2 evaluation record: Varaha and Matsya share stacked palm silhouettes, and Varaha was frequently "
                "predicted as Matsya (223 test confusions). Always cross-check thumb placement and written instructions."
            )
        parts.append(
            "Remember: the V2 model performs closed-set static recognition across 50 dataset labels (not finger-angle grading or choreography evaluation). "
            "Compare your hand silhouette with the written reference steps, verify your crop preview, and retake with clear lighting if needed."
        )
        return " ".join(parts), ["How can I improve the photograph?", "Compare similar gestures", "Which gesture should I practise next?"]

    # Comparison between two mudras
    if len(mentioned) >= 2 and re.search(r"\b(difference|differ|compare|vs|versus|between)\b", q_low):
        a, b = mentioned[0], mentioned[1]
        text = (
            f"Comparing {a['display_name']} ({a['model_label']}) and {b['display_name']} ({b['model_label']}):\n"
            f"- {a['display_name']} ({'single-hand' if a['gesture_type'] == 'single_hand' else 'double-hand'}, meaning '{a['traditional_meaning']}'): "
            f"{a['description']} Key cue: {a['construction_steps'][0]}\n"
            f"- {b['display_name']} ({'single-hand' if b['gesture_type'] == 'single_hand' else 'double-hand'}, meaning '{b['traditional_meaning']}'): "
            f"{b['description']} Key cue: {b['construction_steps'][0]}\n"
            f"Self-check tip: {a['self_check_guidance'][0]}"
        )
        return text, [f"How do I perform {a['display_name']}?", f"What does {b['display_name']} represent?", "Give me a 5-minute practice routine"]

    # Single mudra explanation / meaning / how to perform
    if mentioned:
        m = mentioned[0]
        g_type = "single-hand (Asamyuta Hasta)" if m["gesture_type"] == "single_hand" else "double-hand (Samyuta Hasta)"
        steps_md = "\n".join(f"{i}. {s}" for i, s in enumerate(m["construction_steps"], 1))
        uses = ", ".join(m["cultural_uses"])
        text = (
            f"{m['display_name']} ({m['sanskrit_term']}, model label: {m['model_label']}) is a {g_type} gesture meaning '{m['traditional_meaning']}'.\n\n"
            f"How to form it:\n{steps_md}\n\n"
            f"Self-check: {m['self_check_guidance'][0]}\n"
            f"Traditional uses (viniyoga): {uses}."
        )
        rel = [MUDRA_BY_SLUG[s]["display_name"] for s in m["related_slugs"][:2] if s in MUDRA_BY_SLUG]
        if rel:
            suggestions.append(f"What is the difference between {m['display_name']} and {rel[0]}?")
        suggestions.extend([f"What does {m['display_name']} traditionally represent?", "Give me a 5-minute practice routine"])
        return text, suggestions[:3]

    # Simpler lesson explanation
    if lesson:
        text = (
            f"Lesson focus — {lesson['title']}:\n"
            f"{lesson['summary']}\n\n"
            f"Try this practice step: {lesson['practice_exercise']['instructions']}\n"
            f"Self-check: {lesson['practice_exercise']['self_check']}"
        )
        return text, ["Give me a beginner quiz", "Which gesture should I practise next?", "How can I improve the photograph?"]

    # General grounded synthesis from top RAG hits
    if hits:
        top = hits[0].chunk
        text = f"{top['title']}:\n{top['text']}"
        return text, ["What is Pathaka?", "Compare Pathaka and Tripathaka", "Give me a 5-minute practice routine"]

    return (
        "Ask me about any of the 50 Bharatanatyam mudras, comparisons between similar gestures, traditional meanings (viniyoga), "
        "how to capture a clearer photograph, or a short daily practice routine.",
        ["What is Pathaka?", "Compare Pathaka and Tripathaka", "Give me a 5-minute practice routine"],
    )


def answer_dance_coach(
    question: str,
    *,
    settings: Settings,
    gateway: coach_provider.Gateway | None,
    gesture_slug: str | None = None,
    lesson_id: str | None = None,
    attempt: dict | None = None,
    studied_slugs: list[str] | None = None,
    index: DanceKnowledgeIndex | None = None,
    allow_external: bool = True,
) -> dict:
    """Answer a Bharatanatyam coaching question using domain RAG + default eligible OpenRouter generation + local fallback."""
    clean_q = " ".join((question or "").split())[:1000]
    idx = index or get_dance_index()
    studied = studied_slugs or []
    lesson = DANCE_LESSON_BY_ID.get(lesson_id or "")
    mentioned = _extract_mentioned_mudras(clean_q, gesture_slug=gesture_slug, attempt=attempt)
    search_slugs = [m["slug"] for m in mentioned]
    hits = idx.search(clean_q, gesture_slugs=search_slugs, lesson_id=lesson_id, limit=4)

    # Always ensure model-limitations chunk is available when discussing an attempt or uncertainty
    if (attempt or re.search(r"\b(predict|model|uncertain|score|confidence)\b", clean_q, re.I)) and "bharatanatyam-model-limitations" in idx.chunks:
        if not any(h.chunk["id"] == "bharatanatyam-model-limitations" for h in hits):
            from .knowledge import DanceHit
            hits = [*hits[:3], DanceHit(idx.chunks["bharatanatyam-model-limitations"], len(hits) + 1, "context")]

    local_text, suggestions = _build_local_answer(
        clean_q,
        mentioned=mentioned,
        lesson=lesson,
        attempt=attempt,
        hits=hits,
        studied_slugs=studied,
    )

    evidence = [h.to_evidence() for h in hits]
    allowed_source_ids = [e["id"] for e in evidence]
    cited_ids = list(allowed_source_ids)
    final_response = local_text
    provider_used = "local"

    # Default eligible OpenRouter generation when provider is configured & available (no raw photos ever sent!)
    if (
        allow_external
        and gateway is not None
        and not INJECTION_RE.search(clean_q)
        and coach_provider.status(settings) == "available"
        and evidence
    ):
        structured_evidence = {
            "domain": "dance",
            "tradition": "bharatanatyam",
            "question": clean_q,
            "target_gesture": (attempt.get("target_gesture") if attempt else None) or (mentioned[0]["model_label"] if mentioned else None),
            "predicted_gesture": attempt.get("predicted_gesture") if attempt else None,
            "predictions": [
                {"model_label": p.get("model_label"), "raw_score": p.get("raw_score")}
                for p in (attempt.get("predictions", [])[:3] if attempt else [])
            ],
            "input_mode": attempt.get("input_mode") if attempt else None,
            "image_quality": attempt.get("quality_status") if attempt else None,
            "current_lesson": lesson["id"] if lesson else None,
            "available_landmark_observations": (
                [f"{attempt.get('hands_detected', 0)} hand(s) localized"] if attempt else []
            ),
            "retrieved_knowledge": [
                {"id": e["id"], "title": e["title"], "text": e["text"][:550]} for e in evidence
            ],
            "allowed_source_ids": allowed_source_ids,
            "limitations": [
                "Static gesture recognition across 50 dataset labels only",
                "No validated finger-level mistake detection or angle scoring",
                "Classifier probabilities must not be modified or called a dance correctness grade",
            ],
        }
        instructions = (
            "You are the Parampara Proof Bharatanatyam Dance Coach. Answer the learner concisely, warmly, and accurately "
            "using ONLY the supplied retrieved_knowledge and structured evidence. "
            "Do NOT invent finger-level errors, do NOT alter or invent numerical classifier probabilities, do NOT include URLs or HTML, "
            "and never claim this model evaluates full-body choreography or grades dance correctness. "
            "Return ONLY valid JSON: {\"answer\": \"...\", \"source_ids\": [\"...\"], \"suggestions\": [\"...\"]} "
            "where every source_id is in allowed_source_ids."
        )
        payload = gateway.generate("coach", instructions, structured_evidence, consent=True)
        if payload and isinstance(payload.get("answer"), str):
            cand = payload["answer"].strip()
            raw_ids = payload.get("source_ids", [])
            valid_ids = (
                isinstance(raw_ids, list)
                and len(raw_ids) >= 1
                and all(isinstance(s, str) and s in allowed_source_ids for s in raw_ids)
            )
            if valid_ids and 30 <= len(cand) <= 2800 and not DISALLOWED_DANCE.search(cand):
                final_response = cand
                cited_ids = list(dict.fromkeys(raw_ids))
                if isinstance(payload.get("suggestions"), list):
                    clean_sugs = [str(s).strip()[:100] for s in payload["suggestions"] if isinstance(s, str) and s.strip()][:3]
                    if clean_sugs:
                        suggestions = clean_sugs
                provider_used = "external"
            else:
                provider_used = "local_fallback"
        else:
            provider_used = "local_fallback"

    sources_out = [
        {
            "id": e["id"],
            "title": e["title"],
            "url": e["source_url"],
            "attribution": e["attribution"],
            "review_status": e["review_status"],
        }
        for e in evidence
        if e["id"] in cited_ids
    ]

    return {
        "domain": "dance",
        "tradition": "bharatanatyam",
        "response": final_response,
        "provider": provider_used,
        "suggestions": suggestions,
        "source_ids": cited_ids,
        "sources": sources_out,
        "evidence": evidence,
        "mentioned_mudras": [
            {"slug": m["slug"], "model_label": m["model_label"], "display_name": m["display_name"]}
            for m in mentioned
        ],
        "lesson": {"id": lesson["id"], "title": lesson["title"]} if lesson else None,
        "limitations": [
            "Static gesture recognition across 50 dataset labels only.",
            "No validated finger-level mistake detection.",
            "Raw photographs are never transmitted to the external LLM.",
        ],
    }
