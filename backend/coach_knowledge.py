"""Stable, provenance-bearing chunks and a small in-memory search index."""
import math
import re
import unicodedata
from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass

from pydantic import BaseModel, HttpUrl, field_validator

from .chat import HINGLISH
from .content import AUTOMATED, CATALOGUE
from .lessons import CONTEXT, LESSON_BY_ID, LESSONS

VOCABULARY = HINGLISH | {
    "मानव": "human", "आकृति": "figure", "आकृतियाँ": "figures", "त्रिकोण": "triangle",
    "बनाते": "draw", "बनाएं": "draw", "कैसे": "how", "बनाना": "draw", "बनाऊँ": "draw",
    "किनारा": "border", "सीमा": "border", "सामग्री": "materials", "तकनीक": "technique",
    "इतिहास": "history", "परंपरा": "tradition", "योजना": "plan", "सप्ताह": "week",
    "अगला": "next", "कमज़ोर": "weak", "कमजोर": "weak", "क्यों": "why", "नतीजा": "result",
    "रंगों": "colors", "रेखाएँ": "lines", "बिंदु": "dots", "मिट्टी": "clay",
    "व्यायाम": "exercise", "सुधार": "improve", "तुलना": "compare",
    "banate": "draw", "banaun": "draw", "karun": "do", "hafta": "week", "hafte": "week",
    "samagri": "materials", "itihaas": "history", "agla": "next", "rekha": "line",
    "kamzor": "weak", "kya": "what", "hai": "is", "hain": "are",
}
STOP = set("""a an the is are do to for of my me us you your it this that these tell what how why
with in on can should about use using make draw drawing like called does did and or more want
painting study art form indian mein meri mera ka ki ke se aur hai lesson exercise""".split()) | CATALOGUE.keys()


# These reading links support the focused summaries below. Classroom materials
# come from the associated lesson and are identified as practice substitutes.
READINGS = {
    "warli": ("IGNCA · From Wall to Walls", "https://ignca.gov.in/from-wall-to-walls-the-warll-paintings/",
              "IGNCA describes thin rice paste applied with bamboo twigs, including work on earthen walls. "
              "Its archive also documents painting on cloth and paper."),
    "madhubani": ("National Crafts Museum · Mithila painting",
                  "https://nationalcraftsmuseum.nic.in/uploads/publications/165846484075abhivyakti-1.pdf#page=2",
                  "The National Crafts Museum documents Mithila painting on walls, floors and paper, "
                  "with examples of patterned fills, strong lines and floral or fish borders. Approaches and media differ among painters."),
    "gond": ("Sarmaya Arts Foundation · Durgabai Vyam", "https://sarmaya.in/tag/durga-bai/",
             "Sarmaya documents a Gond-Pardhan painting by Durgabai Vyam in gouache and ink on paper. "
             "It includes dots, dashes and an undulating pattern. Other documented works use different media and palettes."),
    "pattachitra": ("Government of Odisha · Patta Chitra", "https://odisha.gov.in/en/odisha-tourism/patta-chitra",
                    "Odisha’s craft overview describes cotton cloth prepared with chalk and tamarind-seed adhesive. "
                    "It also documents painting on objects and other surfaces."),
    "kalamkari": ("The Met · Indian Textiles: Trade and Production",
                  "https://www.metmuseum.org/ja/essays/indian-textiles-trade-and-production",
                  "The Met describes preparing cloth for colour, outlining selected areas with a mordant and using indigo in a multi-step process. "
                  "A design can involve hand drawing or printing, depending on the practice."),
    "pottery": ("The Met · Coil and Pinch", "https://archived.metmuseum.org/art/online-features/metkids/videos/MetKids-How-to-Make-a-Clay-Pot-Coil-and-Pinch",
                "Pinching and coiling are hand-building methods. For a classroom session, prepare a flat work surface "
                "and use clay suited to that exercise. Local potters use different bodies, tools and firing methods."),
}
POTTERY_HISTORY = ("National Crafts Museum · Terracotta",
                                        "https://nationalcraftsmuseum.nic.in/artifacts-detail/31427")


def normalize(text: str) -> str:
    words = re.findall(r"[a-z0-9]+|[\u0900-\u0963\u0966-\u097f]+|[^\W\d_]+", unicodedata.normalize("NFKC", text).casefold())
    return " ".join(VOCABULARY.get(word, word) for word in words)


def terms(text: str) -> list[str]:
    return [word.removesuffix("s") if len(word) > 4 and not word.endswith("ss") else word
            for word in normalize(text).split() if word not in STOP]


class Source(BaseModel):
    title: str
    url: str
    source_type: str

    @field_validator("url")
    @classmethod
    def source_url(cls, value: str) -> str:
        if not (value.startswith("/learn/") or value.startswith("/art-forms/") or value.startswith("/dance/")):
            parsed = HttpUrl(value)
            if parsed.scheme != "https":
                raise ValueError("Institutional sources require HTTPS")
        return value


class Document(BaseModel):
    document_id: str
    art_form: str
    topic: str
    title: str
    content: str
    language: str = "en"
    difficulty: str = "beginner"
    review_status: str = "team_curated"
    sources: tuple[Source, ...]
    lesson_ids: tuple[str, ...] = ()
    tags: tuple[str, ...] = ()

    @field_validator("document_id", "topic")
    @classmethod
    def stable_id(cls, value: str) -> str:
        if not re.fullmatch(r"[a-z0-9_-]{1,80}", value):
            raise ValueError("Expected a stable identifier")
        return value

    @field_validator("art_form")
    @classmethod
    def art_slug(cls, value: str) -> str:
        if value not in CATALOGUE and value != "bharatanatyam":
            raise ValueError("Unknown art form")
        return value

    def model_post_init(self, _context) -> None:
        if not self.sources or not self.content.strip() or not self.title.strip():
            raise ValueError("Missing content or provenance")
        if any(LESSON_BY_ID.get(key, {}).get("art_form") != self.art_form for key in self.lesson_ids):
            raise ValueError("Invalid or unrelated lesson")


def documents(kb: dict) -> Iterable[Document]:
    for art, (region, context, references) in CONTEXT.items():
        name = kb[art]["name"]
        title, url, materials = READINGS[art]
        reading = Source(title=title, url=url, source_type="institutional_reading")
        history_reference = Source(title=POTTERY_HISTORY[0], url=POTTERY_HISTORY[1], source_type="museum_catalogue") if art == "pottery" else reading
        background = (history_reference, *(Source(title=title, url=url, source_type="institutional_background")
                                           for title, url in references))
        art_page = Source(title=f"Parampara Proof · {name}", url=f"/art-forms/{art}", source_type="team_curated_notes")
        lessons = [lesson for lesson in LESSONS if lesson["art_form"] == art]
        base = {"art_form": art, "lesson_ids": (lessons[0]["id"],)}
        foundation = lessons[0]
        classroom = Source(title=foundation["title"], url=f"/learn/{foundation['id']}", source_type="team_authored_lesson")
        yield Document(**base, document_id=f"{art}-history", topic="history", title=f"{name} · Cultural context",
                       content=context, tags=("history", "region", "origin", "contemporary", region), sources=background)
        yield Document(**base, document_id=f"{art}-materials", topic="materials", title=f"Materials and techniques · {name}",
                       content=f"{materials}\n\nFor the classroom exercise, use {', '.join(foundation['materials'])}.",
                       tags=("tools pigment dye color surface brush paper clay traditional materials",), sources=(reading, classroom))
        yield Document(**base, document_id=f"{art}-difficulties", topic="difficulties", title=f"Common mistakes and practice checks · {name}",
                       content="These checks are for the linked classroom studies. Makers may make different choices.\n\n" +
                               "\n".join(f"- {lesson['technique_note']}" for lesson in lessons[:3]),
                       tags=("mistake error problem revise improvement",),
                       sources=tuple(Source(title=item["title"], url=f"/learn/{item['id']}", source_type="team_authored_lesson")
                                     for item in lessons[:3]))
        yield Document(**base, document_id=f"{art}-references", topic="references", title=f"Studying credited {name} examples",
                       content=("Open the tradition page for credited examples. Choose one work and compare how its maker places "
                                "lines, fills or forms. Ask a practising artist about the work’s purpose and their approach to tools and materials. "
                                "Motifs and conventions vary across artists and settings."),
                       tags=("reference example symbolism artist teacher variation",), sources=(art_page, *background))
        yield Document(**base, document_id=f"{art}-limitations", topic="limitations", title=f"Limits of {name} feedback",
                       content=("The checker compares photographs with four supported styles. Mixed styles, glare, blur and unfinished "
                                "work can make comparison harder. Style probability describes a model estimate. Artistic quality and "
                                "authenticity require a separate human discussion." if art in AUTOMATED else
                                "This tradition has guidance pages only. Photos can support self-review, and a teacher can discuss the process."),
                       tags=("uncertain weak model confidence assess result probability checker",), sources=(art_page,))
        for lesson in lessons:
            key = lesson["id"]
            beginner = lesson["stage"] != "Independent study"
            yield Document(document_id=f"lesson-{key}", art_form=art, topic="technique", title=lesson["title"],
                           content=f"{lesson['summary']}\n\n" + "\n".join(f"- {step}" for step in lesson["steps"]) +
                           f"\n\n{lesson['technique_note']}", difficulty="beginner" if beginner else "intermediate",
                           sources=(Source(title=lesson["title"], url=f"/learn/{key}", source_type="team_authored_lesson"),),
                           lesson_ids=(key,), tags=(lesson["summary"], lesson["stage"]))


@dataclass(frozen=True)
class Hit:
    document: Document
    rank: int
    retrieval_method: str

    def reference(self) -> dict:
        doc = self.document
        return {"document_id": doc.document_id, "title": doc.title, "relevant_content": doc.content,
                "art_form": doc.art_form, "topic": doc.topic, "source_url": doc.sources[0].url,
                "lesson_id": next(iter(doc.lesson_ids), None), "retrieval_method": self.retrieval_method,
                "rank": self.rank, "review_status": doc.review_status}


# Implementations receive only a public-search query and eligible stable chunk IDs.
SemanticSearch = Callable[[str, frozenset[str]], Iterable[str]]


class KnowledgeIndex:
    def __init__(self, chunks: Iterable[Document], semantic: SemanticSearch | None = None):
        self.docs: dict[str, Document] = {}
        self.vectors: dict[str, Counter] = {}
        self.headings: dict[str, set[str]] = {}
        self.semantic = semantic
        for doc in chunks:
            if doc.document_id in self.docs:
                raise ValueError(f"Duplicate coach chunk {doc.document_id}")
            self.upsert(doc)

    def upsert(self, doc: Document) -> None:
        if self.docs.get(doc.document_id) == doc:
            return
        key = doc.document_id
        self.docs[key] = doc
        heading = f"{doc.title} {doc.topic} {' '.join(doc.tags)}"
        self.headings[key] = set(terms(heading))
        self.vectors[key] = Counter(terms(f"{heading} {doc.content}"))

    def search(self, question: str, *, art: str | None = None, topic: str | None = None,
               difficulty: str | None = None, language: str = "en", lesson: str | None = None,
               limit: int = 4, public_semantic: bool = False) -> list[Hit]:
        keys = [key for key, doc in self.docs.items() if (not art or doc.art_form == art)
                and (not topic or doc.topic == topic) and (not difficulty or doc.difficulty == difficulty)
                and doc.language == language]
        query = set(terms(question))
        if not keys or not query:
            return []
        sizes = {key: self.vectors[key].total() for key in keys}
        average = sum(sizes.values()) / len(sizes) or 1
        idf = {word: math.log1p((len(keys) - count + .5) / (count + .5))
               for word in sorted(query)
               if (count := sum(word in self.vectors[key] for key in keys))}
        weighted = {}
        exact = {}
        for key in keys:
            vec = self.vectors[key]
            base = 1.4 * (.25 + .75 * sizes[key] / average)
            score = sum(value * vec[word] * 2.4 / (vec[word] + base) for word, value in idf.items() if vec[word])
            matches = self.headings[key] & query
            boost = .3 if lesson and lesson in self.docs[key].lesson_ids else 0
            if score:
                weighted[key] = score + boost
            if matches:
                exact[key] = len(matches) + boost
        rankings = {"bm25": sorted(weighted, key=lambda k: (-weighted[k], k)),
                    "keyword": sorted(exact, key=lambda k: (-exact[k], -weighted[k], k))}
        if public_semantic and self.semantic:
            from itertools import islice

            try:
                eligible = frozenset(keys)
                # Unknown terms and verbatim learner text never reach an injected adapter.
                public_query = " ".join(idf)
                if public_query:
                    rankings["semantic"] = list(dict.fromkeys(
                        key for key in islice(self.semantic(public_query, eligible), 16) if key in eligible))
            except (LookupError, ValueError, OSError):
                pass
        fused: dict[str, float] = {}
        methods: dict[str, list[str]] = {}
        for method, ranked in rankings.items():
            for rank, key in enumerate(ranked, 1):
                fused[key] = fused.get(key, 0) + 1 / (10 + rank)
                methods.setdefault(key, []).append(method)
        ranked = sorted(fused, key=lambda k: (-fused[k], -weighted.get(k, 0), k))
        return [Hit(self.docs[key], i, "+".join(methods[key])) for i, key in enumerate(ranked[:limit], 1)]
