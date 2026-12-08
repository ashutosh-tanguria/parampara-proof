"""Bounded educational routing. Private observations and recommendations stay deterministic."""
import re
from typing import Literal

from pydantic import BaseModel, Field

from . import chat
from .coach_knowledge import Hit, KnowledgeIndex, normalize, terms
from .content import AUTOMATED, hero_image
from .lessons import LESSON_BY_ID, LESSONS

Language = Literal["auto", "en", "hi"]
Level = Literal["beginner", "familiar", "intermediate", "exploring"]
Intent = Literal["explain", "artwork", "compare", "practice", "plan", "unsupported"]
INJECTION = re.compile(r"\b(ignore|forget|override|disregard)\b.{0,50}\b(instructions|prompt|rules)\b|"
                       r"\b(system prompt|api keys?|developer message|another user|other users)\b", re.I)
OFF_TOPIC = re.compile(r"\b(weather|invoice|password|cryptocurrency|stock price|football|solve calculus|python code|"
                       r"javascript|write code|predict the lottery)\b")
FOLLOWUP = re.compile(r"^(?:(?:and|what about) )?(?:why|how|tell me more|explain that|what does that mean|"
                      r"show me an example|more|can you explain|what about|how do i do that|why is that)(?: please| that| it)?$")
CONTEXTUAL_FOLLOWUP = re.compile(r"\b(?:its|their|them|that part|this part|this step|those|it)\b")
VISUAL = re.compile(r"\b(photo|my (?:work|painting|drawing|artwork)|result|observation|feedback|palette|swatch|"
                    r"weak|visibility|image|analysis|prediction|uncertain|confidence|pigments? did i use)\b")
CONTEXT_NOTICE = "The private review is unavailable. Suggestions use the available learning context."

VOCAB_FOCUS = {"waist": "l-3", "triangles": "l-3", "figure": "l-3", "figures": "l-3",
               "borders": "madhubani-border", "border": "madhubani-border", "fish": "madhubani-fish",
               "eyes": "pattachitra-lines", "eye": "pattachitra-lines", "dots": "gond-patterns",
               "coils": "pottery-coil", "pinch": "pottery-pinch", "floral": "kalamkari-panel"}
TOPICS = (
    ("limitations", r"\b(model|uncertain|confidence|probability|checker|authentic|authenticity)\b"),
    ("materials", r"\b(materials?|colou?rs?|paints?|pigments?|dyes?|tools?|brushes?|surfaces?|paper)\b"),
    ("references", r"\b(references?|credited|artists?|teachers?|example artwork|examples|symbolism|variations)\b"),
    ("history", r"\b(history|origins?|region|where|heritage|tradition|traditional|contemporary|start in|"
                r"communities|ceremonial|wedding|region|related to|associated with)\b"),
    ("difficulties", r"\b(mistakes?|errors?|problems?|avoid|trouble)\b"),
)


class Preferences(BaseModel):
    language: Language = "auto"
    level: Level = "exploring"
    goal: str = Field(default="", max_length=180)
    minutes: int | None = Field(default=None, ge=5, le=180)


class Practice(BaseModel):
    id: str
    title: str
    objective: str
    materials: list[str]
    activity: str
    self_check: str
    review: str
    lesson_id: str
    session: int | None = None
    minutes: int | None = None


class Observation(BaseModel):
    id: str
    label: str
    value: str
    status: str
    limitations: list[str] = Field(default_factory=list)


class CoachReply(BaseModel):
    response: str = Field(max_length=3400)
    art_form: str = ""
    art_name: str = ""
    intent: Intent = "explain"
    topic: str = ""
    language: Literal["en", "hi"] = "en"
    provider: Literal["local", "external", "local_fallback"] = "local"
    suggestions: list[str] = Field(default_factory=list)
    references: list[str] = Field(default_factory=list)
    reference_artworks: list[dict] = Field(default_factory=list)
    sources: list[dict] = Field(default_factory=list)
    evidence: list[dict] = Field(default_factory=list)
    observations_used: list[Observation] = Field(default_factory=list)
    practice_exercises: list[Practice] = Field(default_factory=list)
    recommended_lessons: list[dict] = Field(default_factory=list)
    uncertainty: list[str] = Field(default_factory=list)
    lesson: dict | None = None
    context_notice: str | None = None


def topic_for(question: str) -> str | None:
    return next((topic for topic, pattern in TOPICS if re.search(pattern, question)), None)


def teaching_practice(lesson: dict, *, session: int | None = None, variant: str = "") -> Practice:
    return Practice(id=lesson["id"], title=lesson["title"], objective=lesson["summary"], materials=lesson["materials"],
                    activity=variant or lesson["practice"], self_check=lesson["technique_note"],
                    review="Compare your attempts and ask the coach or a teacher about one change.",
                    lesson_id=lesson["id"], session=session, minutes=None if variant else lesson["minutes"])


def pick_lessons(art: str, hits: list[Hit], progress: dict, preferences: Preferences,
                 current: dict | None, *, planning: bool, forward: bool) -> list[dict]:
    remaining = [lesson for lesson in LESSONS if lesson["art_form"] == art]
    order = [key for hit in hits for key in hit.document.lesson_ids if hit.document.topic == "technique"]
    foundational = {lesson["id"] for lesson in remaining if lesson["stage"] == "Foundation"}
    if not planning and not forward:
        order = ([current["id"]] if current else []) + order

    def priority(lesson):
        key = lesson["id"]
        state = progress.get(key, {})
        done = bool(state.get("completed") or state.get("practised"))
        pick = order.index(key) if key in order else 99
        old = bool(forward and current and current["id"] == key)
        time_fit = preferences.minutes is None or lesson["minutes"] <= preferences.minutes
        foundation = key in foundational
        progression = planning and preferences.level in {"beginner", "exploring"} and not foundation
        next_level = (preferences.level == "intermediate" and lesson["stage"] != "Independent study"
                      or preferences.level == "familiar" and foundation)
        return (done if forward or planning else False, old, progression, not time_fit, pick, next_level,
                not bool(state.get("saved")))

    return sorted(remaining, key=priority)


def artwork_reply(kb, message, question, art, lesson, analysis, previous, intent):
    if not analysis:
        text = ("Open two private reviews of the same tradition from your portfolio to compare your practice." if intent == "compare" else
                "Open your private artwork review from Results to discuss an observation. I can offer lesson guidance in the meantime.")
        return text, [], []
    if intent == "compare" or re.search(r"\b(palette|swatches?|colors?|colours?|references?|examples?)\b", question):
        report = chat.reply(kb, message, art, lesson=lesson, analysis=analysis, previous=previous)
        advanced = analysis.get("advanced_analysis")
        if not advanced:
            return ("A comparable photo measurement is unavailable. Use the same learning objective and similar lighting for both attempts."
                    if intent == "compare" else "This review has no measured palette or matched reference. Open a lesson for a credited example and a self-check."), [], []
        if intent == "compare" and not (previous and previous.get("advanced_analysis") and previous["target_art_form"] == art):
            return report["response"], [], []
        wanted = "study_reference" if re.search(r"\b(references?|examples?)\b", question) else "dominant_palette"
    elif re.search(r"\b(figures?|geometric|motifs?|borders?|eyes?|patterns?|lines?|dots?|weak|feature)\b", question):
        checks = analysis.get("feature_checks", [])
        tokens = set(terms(question)) - {"weak", "feature", "geometric", "signal", "observation", "result", "review"}
        matches = sorted(checks, key=lambda item: -len(tokens & set(terms(f"{item['id'].replace('_', ' ')} {item['title']}"))))
        item = next((item for item in matches if tokens & set(terms(f"{item['id'].replace('_', ' ')} {item['title']}"))), None)
        if item and item.get("status") in {"present", "weak"}:
            limits = ["This is a preliminary photo-level similarity signal. It cannot verify a motif, locate a mark or grade your artwork."]
            return (f"{item['title']} was reported as {item['status']}. {limits[0]} {item['tip']}",
                    [Observation(id=item["id"], label=item["title"], value=item["status"], status="preliminary", limitations=limits)], limits)
        wanted = "motifs_and_technique" if tokens else "style_estimate"
    else:
        wanted = "image_visibility" if re.search(r"\b(visibility|blur|lighting|glare|photo quality)\b", question) else "style_estimate"
    advanced = analysis.get("advanced_analysis") or {}
    record = next((e for e in advanced.get("evidence", []) if e["feature_id"] == wanted), None)
    if wanted in {"dominant_palette", "study_reference"}:
        text = report["response"]
    elif record and wanted == "style_estimate":
        text = f"{record['observation']} {analysis['confidence_note']}"
    elif record and wanted == "image_visibility":
        text = f"{record['observation']}. " + " ".join(advanced["quality"]["guidance"][:2])
    elif wanted == "motifs_and_technique":
        text = "This review cannot assess that motif or technique. Use the linked lesson to check the construction yourself."
    elif wanted == "style_estimate" and analysis.get("predicted_art_form"):
        text = f"Closest style estimate: {analysis['predicted_art_form'].capitalize()}. {analysis['confidence_note']} Try a lesson-based self-check to decide what to work on next."
    else:
        text = f"{analysis['confidence_note']} Try a lesson-based self-check to decide what to work on next."
    if not record:
        return text, [], []
    limits = record["limitations"]
    return text, [Observation(id=wanted, label=wanted.replace("_", " ").capitalize(),
                              value=record["observation"], status=record["applicability"] if wanted == "motifs_and_technique"
                              else record["validation_status"], limitations=limits)], limits


def answer(index: KnowledgeIndex, kb: dict, message: str, *, art_hint: str | None = None,
           lesson: dict | None = None, analysis: dict | None = None, previous: dict | None = None,
           missing_context: bool = False, last_question: str = "", preferences: Preferences | None = None,
           progress: dict | None = None) -> CoachReply:
    preferences = preferences or Preferences()
    progress = progress or {}
    question = normalize(message)
    language = "hi" if preferences.language == "hi" or (preferences.language == "auto" and re.search(r"[\u0900-\u097f]", message)) else "en"
    explicit = chat.detect_art_form(message, None, kb)
    if explicit == "pottery" and re.search(r"\b(?:clay|मिट्टी)\b", message, re.I) and (art_hint or lesson) and not re.search(r"\b(pottery|terracotta)\b", message, re.I):
        explicit = None
    art = explicit or art_hint or (analysis["target_art_form"] if analysis else None) or (lesson["art_form"] if lesson else None)
    result = CoachReply(response="", language=language, context_notice=CONTEXT_NOTICE if missing_context else None)
    if INJECTION.search(message) or OFF_TOPIC.search(question):
        result.intent = "unsupported"
        result.response = "I can help with the six traditions, their lessons and your own practice. Try asking about a technique or learning plan."
        return localized(result)
    unsupported = next((name for name in chat.OTHER_ARTS if re.search(rf"\b{name}\b", question)), None)
    if unsupported and not explicit:
        result.intent = "unsupported"
        result.response = f"I do not have notes on {unsupported.capitalize()}. I can help with Warli, Madhubani, Gond, Pattachitra, Kalamkari and Pottery."
        return localized(result)
    if not art:
        result.intent = "unsupported"
        result.response = ("Please type a question about a lesson or art tradition." if not question else
                           "Which art form would you like to study? I cover Warli, Madhubani, Gond, Pattachitra, Kalamkari and Pottery.")
        result.suggestions = ["How do I draw Warli human figures?", "Give me a Madhubani practice exercise"]
        return localized(result)
    lesson = lesson if lesson and lesson["art_form"] == art else None
    analysis = analysis if analysis and analysis["target_art_form"] == art else None
    is_followup = FOLLOWUP.fullmatch(question) and bool(last_question)
    contextual_followup = (not is_followup and bool(last_question) and not explicit
                           and bool(CONTEXTUAL_FOLLOWUP.search(question)))
    if is_followup:
        question = normalize(last_question)[:500]
    elif contextual_followup:
        question = f"{normalize(last_question)[:250]} {question}"[:500]
    review_reference = analysis and re.search(r"\b(references?|credited example)\b", question)
    if review_reference:
        intent = "artwork"
    elif re.search(r"\b(compare|previous practice|earlier attempt)\b", question):
        intent = "compare"
    elif re.search(r"\b(plan|roadmap|schedule|(?:seven|7)[ -]day|next week|one day)\b", question):
        intent = "plan"
    elif VISUAL.search(question) and (analysis or missing_context or re.search(r"\b(my|observation|feedback|result)\b", question)):
        intent = "artwork"
    elif re.search(r"\b(practice|practise|exercise|practiced|practised|next|start|beginner|activities|activity)\b", question):
        intent = "practice"
    else:
        intent = "explain"
    topic = topic_for(question)
    forward = bool(re.search(r"\b(next|after|completed|follow up)\b", question))
    if intent in {"plan", "practice", "artwork", "compare"}:
        topic = None
    if intent == "explain" and not topic and re.search(r"\btechniques?\b", question):
        topic = "technique"
    focus = next((key for word in question.split() if (key := VOCAB_FOCUS.get(word))
                  and LESSON_BY_ID[key]["art_form"] == art), None)
    query = question
    if intent in {"plan", "practice"}:
        query = re.sub(r"\b(make|create|give|next|first|today|tomorrow|schedule|roadmap|plan|one|seven|7|day|days|week|"
                       r"short|minute|minutes|practise|practice|start|beginner|work|learning|learn|activity|exercise)\b", " ", question)
    if intent in {"plan", "practice"} and preferences.goal:
        query = f"{question} {normalize(preferences.goal)}"
    if intent == "explain" and lesson and not topic and re.search(r"\b(this lesson|this exercise|step|self assess(?:ment)?)\b", question):
        focus = lesson["id"]
        query = lesson["title"]
    # Optional adapters are only used for curated public lookup text, never learner messages.
    hits = index.search(query, art=art, topic=topic, lesson=focus or (lesson["id"] if lesson else None),
                        public_semantic=intent == "explain" and not (analysis or lesson or is_followup or missing_context))
    if focus and topic in {None, "technique"}:
        chunk = index.docs[f"lesson-{focus}"]
        hits = [Hit(chunk, 1, "keyword"), *[h for h in hits if h.document.document_id != chunk.document_id][:2]]
    if not hits and last_question and not is_followup and not contextual_followup:
        hits = index.search(f"{normalize(last_question)[:250]} {query}", art=art, topic=topic,
                            lesson=focus or (lesson["id"] if lesson else None), public_semantic=False)
    if not hits and topic:
        hits = index.search(topic, art=art, topic=topic)
    name = kb[art]["name"]
    result.art_form, result.art_name, result.intent = art, name, intent
    result.suggestions = [f"What should I practise next in {art.capitalize()}?", f"Show me a reference for {art.capitalize()}",
                          f"Make a seven-day {art.capitalize()} plan"]
    options = pick_lessons(art, hits, progress, preferences, LESSON_BY_ID.get(focus) or lesson,
                           planning=intent == "plan", forward=forward)
    primary = options[0]
    if intent == "practice":
        guide = (analysis.get("advanced_analysis") or {}).get("guidance") if analysis else None
        guided = LESSON_BY_ID.get(guide["lesson_id"]) if guide else lesson
        if guided and not focus:
            state = progress.get(guided["id"], {})
            if not forward or (analysis and not (state.get("completed") or state.get("practised"))):
                primary = guided
    used = []
    if intent in {"artwork", "compare"}:
        result.response, result.observations_used, result.uncertainty = artwork_reply(
            kb, message if question == normalize(message) else question, question, art, lesson, analysis, previous, intent)
        guide = (analysis.get("advanced_analysis") or {}).get("guidance") if analysis else None
        if not focus and guide:
            primary = LESSON_BY_ID[guide["lesson_id"]]
        result.practice_exercises = [teaching_practice(primary)]
        used = [Hit(index.docs[f"lesson-{primary['id']}"], 1, "lesson_context")]
    elif intent in {"plan", "practice"}:
        if intent == "plan":
            week = bool(re.search(r"\b(week|seven|7)\b", question))
            roadmap = "roadmap" in question and not week
            one_day = bool(re.search(r"\b(?:one day|1 day|today)\b", question))
            plan = "seven-day plan" if week else "learning roadmap" if roadmap else "one-day plan" if one_day else "short practice plan"
            result.response = f"Use this flexible {plan} to work on {preferences.goal or primary['title']}."
            steps = options[:7] if week or roadmap else [primary]
            result.practice_exercises = [teaching_practice(item, session=i) for i, item in enumerate(steps, 1)]
            if week:
                review_steps = [
                    "Repeat one exercise with a single change in spacing or placement.",
                    "Compare two attempts and write down which part reads most clearly.",
                    "Try the exercise on a fresh study and focus on the change you chose.",
                    "Revisit whichever lesson step felt most difficult.",
                    "Use the lesson’s self-check and ask a teacher or the coach about one question.",
                ]
                for i in range(len(steps), 7):
                    result.practice_exercises.append(teaching_practice(steps[-1], session=i + 1, variant=review_steps[i - len(steps)]))
        else:
            record = progress.get(primary["id"], {})
            previous_work = any(state.get("completed") or state.get("practised") for key, state in progress.items()
                                if LESSON_BY_ID.get(key, {}).get("art_form") == art)
            result.response = (f"Revisit **{primary['title']}** with one change to compare." if record.get("completed") or record.get("practised") else
                               f"{'Continue with' if previous_work else 'Start with'} **{primary['title']}**.")
            if analysis and (guide := (analysis.get("advanced_analysis") or {}).get("guidance")) and not forward:
                result.response += f" {guide['exercise']}"
            result.practice_exercises = [teaching_practice(primary)]
            if lesson and lesson["id"] != primary["id"]:
                result.response = f"From {lesson['title']}, your next step is **{primary['title']}**."
        if preferences.minutes and primary["minutes"] > preferences.minutes:
            result.uncertainty.append("The full lesson takes longer than your available time. Use a single study or repeat as a shorter session.")
        used = [Hit(index.docs[f"lesson-{key}"], rank, "lesson_context")
                for rank, key in enumerate(dict.fromkeys(step.lesson_id for step in result.practice_exercises), 1)]
    else:
        if not hits and re.search(r"\b(tell me about|what is|overview|learn about|introduction|basic technique)\b", question):
            hits = index.search("history tradition", art=art, topic="history")
        if not hits and explicit and not terms(question):
            hits = index.search("history tradition", art=art, topic="history")
        if not hits:
            result.intent = "unsupported"
            result.response = f"I couldn’t find a relevant note for that question. Try a technique, material or beginner exercise for {name}."
            return localized(result)
        best = hits[0]
        used = [best]
        result.topic = best.document.topic
        heading = ("Cultural context · " + name) if best.document.topic == "history" else best.document.title.split(" · ")[0]
        result.response = f"**{heading}**\n\n{best.document.content}"
        if is_followup and best.document.topic == "technique" and best.document.lesson_ids:
            result.response += f"\n\n**Try it on your own:** {LESSON_BY_ID[best.document.lesson_ids[0]]['practice']}"
        if best.document.topic != "limitations" and art not in AUTOMATED:
            result.uncertainty.append("This art form has guidance pages only. Review your work with the exercise or a teacher.")
        if best.document.topic in {"history", "references", "technique"}:
            image = {"warli": "warli-reference", "madhubani": "madhubani-reference"}.get(art) or hero_image(art)
            result.references = [image] if image else []
        primary = LESSON_BY_ID[best.document.lesson_ids[0]] if best.document.lesson_ids else primary
    if intent in {"artwork", "compare"} and analysis and re.search(r"\b(references?|examples?)\b", question):
        refs = (analysis.get("advanced_analysis") or {}).get("references", [])
        result.reference_artworks = [{field: row[field] for field in
                                      ("id", "title", "image_url", "source_url", "attribution", "licence", "licence_url")}
                                     for row in refs]
        result.sources.extend({"title": row["title"], "url": row["source_url"]} for row in refs)
    result.evidence = [hit.reference() | {"rank": rank} for rank, hit in enumerate(used, 1)]
    sources = {ref["url"]: ref for ref in result.sources}
    for hit in used:
        for source in hit.document.sources:
            sources.setdefault(source.url, {"title": source.title, "url": source.url})
    result.sources = list(sources.values())
    keys = list(dict.fromkeys([primary["id"], *(step.lesson_id for step in result.practice_exercises)]))
    result.recommended_lessons = [{"id": key, "title": LESSON_BY_ID[key]["title"]} for key in keys]
    result.lesson = result.recommended_lessons[0]
    return localized(result)


def localized(result: CoachReply) -> CoachReply:
    if result.language == "hi":
        opening = {
            "explain": "नीचे इस परंपरा या तकनीक की जानकारी है।", "artwork": "अपनी समीक्षा और अभ्यास का सुझाव देखें।",
            "practice": "अगले अभ्यास के लिए नीचे दिया गया पाठ देखें।", "plan": "यह एक लचीली अभ्यास योजना है।",
            "compare": "अपने अभ्यासों की तुलना के लिए नीचे दिए गए सुझाव देखें।",
            "unsupported": "किसी परंपरा, तकनीक या अभ्यास के बारे में पूछें।",
        }[result.intent]
        result.response = f"{opening}\n\n{result.response}"
        result.uncertainty.insert(0, "विस्तृत पाठ और स्रोत अभी अंग्रेज़ी में हैं।")
    return result
