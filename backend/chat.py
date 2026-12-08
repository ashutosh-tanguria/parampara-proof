"""Local coach built from curated notes, lesson exercises and optional authorized context."""
import re

from .content import AUTOMATED, CATALOGUE, hero_image
from .lessons import LESSONS, sources

MAX_MESSAGE_CHARS = 500
ALIASES = {
    "mithila": "madhubani", "madubani": "madhubani", "मधुबनी": "madhubani",
    "warlee": "warli", "varli": "warli", "वारली": "warli", "वरली": "warli", "tarpa": "warli",
    "gaond": "gond", "गोंड": "gond", "patachitra": "pattachitra", "patta chitra": "pattachitra",
    "पटचित्र": "pattachitra", "kalam kari": "kalamkari", "कलमकारी": "kalamkari",
    "terracotta": "pottery", "clay": "pottery", "मिट्टी": "pottery",
}
HINGLISH = {
    "kaise": "how", "banaye": "draw", "banao": "draw", "गलती": "mistake",
    "galti": "mistake", "rang": "paint", "रंग": "paint", "samaan": "materials",
    "abhyas": "exercise", "अभ्यास": "exercise", "आँख": "eye", "रेखा": "line",
    "seekhu": "learn", "sudhar": "improve", "kyun": "why",
}
UNCERTAINTY = re.compile(r"\b(uncertain|uncertainty|confidence|score|probability|assess|weak signal|blurry|lighting|mixed|model|checker)\b")
OTHER_ARTS = ("tanjore", "phad", "pichwai", "kantha", "ikat", "bidri", "chikankari", "kathak", "bharatanatyam", "sanjhi", "miniature")

INTENTS = [
    ("mistakes", re.compile(r"\b(mistake|mistakes|wrong|error|errors|avoid|common problem)\b")),
    ("materials", re.compile(r"\b(material|materials|colou?rs?|pigment|paint|paints|brush|brushes|paper|tool|tools|technique|techniques|dye|dyes)\b")),
    ("history", re.compile(r"\b(history|origin|origins|region|where|tradition|traditional|heritage|from)\b")),
    ("exercise", re.compile(r"\b(exercise|practice|practise|improve|next|learn|start|begin|beginner)\b")),
    ("features", re.compile(r"\b(figure|figures|human|people|body|face|faces|eye|eyes|border|borders|frame|line|lines|outline|pattern|patterns|motif|motifs|dot|dots|fill|tree|peacock|fish|symbol|draw|drawing|style|feature|features)\b")),
]
STOP = {"draw", "drawing", "style", "feature", "features", "what", "about", "with", "that", "this", "how", "does", "make", "show", "tell", "have", "from", "your"}


def short_name(name: str) -> str:
    return re.split(r"[ /]", name)[0] if name else "this art form"


def detect_art_form(message: str, hint: str | None, kb: dict) -> str | None:
    msg = message.lower()
    for slug in kb:
        if re.search(rf"\b{re.escape(slug)}\b", msg):
            return slug
    for alias, slug in ALIASES.items():
        if re.search(rf"(?<![a-z]){re.escape(alias)}(?![a-z])", msg) and slug in kb:
            return slug
    hint = (hint or "").lower().strip()
    return hint if hint in kb else None


def _bullets(items: list[str]) -> str:
    return "\n".join(f"- {i}" for i in items)


def reply(kb: dict, message: str, art_form: str | None = None, *, lesson=None, analysis=None, previous=None) -> dict:
    msg = " ".join((message or "").split())[:MAX_MESSAGE_CHARS]

    def out(text: str, slug: str | None = None, suggestions: list[str] | None = None) -> dict:
        ref = {"warli": "warli-reference", "madhubani": "madhubani-reference"}.get(slug) or (hero_image(slug) if slug else None)
        related = [item for item in LESSONS if item["art_form"] == slug]
        recommendation = lesson if lesson and lesson["art_form"] == slug else next(
            (item for item in related if slug == "warli" and re.search(r"\b(figure|figures|pose|triangle|triangles)\b", msg.lower()) and item["id"] == "l-3"),
            related[0] if related else None,
        )
        return {
            "response": text, "art_form": slug or "", "art_name": kb.get(slug, {}).get("name", "") if slug else "",
            "suggestions": suggestions or [], "references": [ref] if ref else [],
            "sources": sources(slug) if slug else [],
            "lesson": {key: recommendation[key] for key in ("id", "title")} if recommendation else None,
            "provider": "local",
        }

    default_suggestions = ["Tell me about Warli", "What materials does Madhubani use?", "Common Gond mistakes"]
    if not msg:
        return out("Please type a question, for example about the materials, features or common mistakes of an art form.", suggestions=default_suggestions)

    letters = [c for c in msg if c.isalpha()]
    if letters and sum(ord(c) > 127 for c in letters) / len(letters) > 0.5 and not detect_art_form(msg, None, kb) and not any(word in msg for word in HINGLISH if not word.isascii()):
        return out("Sorry, I can only answer in English for now. Please try your question in English.", suggestions=default_suggestions)

    lower = msg.lower()
    for word, replacement in HINGLISH.items():
        lower = re.sub(rf"(?<!\w){word}(?!\w)", replacement, lower)
    contextual_art = analysis["target_art_form"] if analysis else lesson["art_form"] if lesson else None
    slug = detect_art_form(msg, art_form or contextual_art, kb)
    if slug is None:
        other = next((o for o in OTHER_ARTS if o in lower), None)
        names = ", ".join(short_name(kb[s]["name"]) for s in CATALOGUE if s in kb)
        lead = f"I do not have notes on {other.capitalize()} yet. " if other else "Which art form do you mean? "
        return out(f"{lead}I can answer questions about: {names}.", suggestions=default_suggestions)

    info = kb[slug]
    name = info.get("name", slug.capitalize())
    short = short_name(name)
    chars = info.get("key_characteristics", [])
    suggestions = [f"What are common {short} mistakes?", f"What materials are used in {short}?", f"Give me a {short} practice exercise"]

    intent = next((i for i, rx in INTENTS if rx.search(lower)), None)
    advanced = analysis.get("advanced_analysis") if analysis and analysis["target_art_form"] == slug else None
    if advanced and re.search(r"\b(reference|example)\b", lower) and advanced["references"]:
        ref = advanced["references"][0]
        text = f"Try {ref['title']}. {ref['note']} {advanced['guidance']['self_check']}"
    elif advanced and re.search(r"\b(previous|earlier|progress|compare|different|change)\b", lower):
        older = previous.get("advanced_analysis") if previous and previous["target_art_form"] == slug else None
        if older and older["palette"] and advanced["palette"]:
            before, after = older["palette"][0], advanced["palette"][0]
            text = (f"The largest sampled colour area in the previous photo was {before['hex']} ({before['proportion']:.0%}); "
                    f"in this photo it is {after['hex']} ({after['proportion']:.0%}). Lighting and framing affect the readings. "
                    f"Use your chosen practice objective to compare the two attempts. {advanced['guidance']['self_check']}")
        else:
            text = "Open a previous review of the same art form to compare your practice objectives and what is visible in both photos."
    elif advanced and re.search(r"\b(palette|colours?|colors?|swatches?)\b", lower):
        colours = ", ".join(f"{s['hex']} ({s['proportion']:.0%})" for s in advanced["palette"])
        text = (f"The main sampled colours were {colours}. Lighting, paper and surrounding areas can affect them. "
                "Pigments are unknown.") if colours else "A palette was unavailable for this photograph."
        text += f" {advanced['guidance']['exercise']}"
    elif advanced and (UNCERTAINTY.search(lower) or re.search(r"\b(prediction|similarity|why did)\b", lower)):
        state = advanced["state"]
        if state in {"insufficient_visibility", "artwork_unconfirmed", "assessment_unavailable", "guided_review"}:
            text = advanced["guidance"]["exercise"]
        else:
            style = next((e["observation"] for e in advanced["evidence"] if e["feature_id"] == "style_estimate"), "")
            text = f"{style} The checker only compares four styles. Mixed and unfamiliar artwork can produce an uncertain estimate."
    elif advanced and intent == "exercise":
        text = f"{advanced['guidance']['exercise']}\n\n{advanced['guidance']['self_check']}"
    elif UNCERTAINTY.search(lower):
        text = "The checker compares photographs of studies with a small set of reference styles. Mixed styles, glare, blur and unfinished shapes can make comparison harder. A low probability or an unassessable feature is a reason to look again using the reference."
        if analysis and analysis["target_art_form"] == slug:
            text += f"\n\nFor your review: {analysis['confidence_note']}"
    elif intent == "exercise" and (analysis or lesson):
        aim = next((item for item in analysis["feature_checks"] if item["status"] == "weak"), None) if analysis and analysis["target_art_form"] == slug else None
        if aim:
            text = f"One practice step for {name}:\n\n**{aim['title']}** had a weak signal in this review. {aim['tip']}"
        elif lesson and lesson["art_form"] == slug:
            text = f"From {lesson['title']}:\n\n{lesson['practice']}"
        else:
            text = info.get("next_exercise", "Choose one characteristic to compare with the reference.")
    elif intent == "mistakes" and info.get("common_mistakes"):
        text = f"Common mistakes in {name}:\n\n{_bullets(info['common_mistakes'])}"
    elif intent == "materials" and info.get("materials_and_techniques"):
        text = f"Materials and techniques for {name}:\n\n{_bullets(info['materials_and_techniques'])}"
    elif intent == "history" and info.get("origin"):
        text = f"About the origin of {name}:\n\n{info['origin']}"
    elif intent == "exercise" and info.get("next_exercise"):
        text = f"A practice exercise for {name}:\n\n{info['next_exercise']}"
    elif intent == "features" and chars:
        words = {w for w in re.findall(r"[a-z]+", lower) if len(w) > 3 and w not in STOP}
        picked = [c for c in chars if any(w.rstrip("s") in (c.get("id", "") + " " + c.get("title", "") + " " + c.get("description", "")).lower() for w in words)] or chars
        text = f"Key features of {name}:\n\n" + "\n".join(f"- **{c['title']}**: {c['description']} Tip: {c['tip']}" for c in picked[:4])
    elif lesson and lesson["art_form"] == slug:
        text = f"From {lesson['title']}:\n\n{lesson['technique_note']}\n\n**Try this:** {lesson['practice']}"
    else:
        parts = [info.get("overview", "")]
        if info.get("next_exercise"):
            parts.append(f"**Suggested practice:** {info['next_exercise']}")
        text = "\n\n".join(p for p in parts if p) or f"I have limited notes on {name} so far."
    if slug not in AUTOMATED:
        text += f"\n\nNote: {short} has guidance pages only; there is no automated image analysis for it."
    result = out(text, slug, suggestions)
    if advanced and not lesson:
        guide = advanced["guidance"]
        result["lesson"] = {"id": guide["lesson_id"], "title": guide["lesson_title"]}
    return result
