"""Bharatanatyam domain-specific RAG corpus and lexical BM25 + keyword + RRF retriever.

Maintains strict domain isolation from the protected visual arts knowledge base
(`backend/knowledge_base.json`) while reusing the same BM25 + keyword + Reciprocal Rank Fusion
design used by `backend/coach_knowledge.py`.
"""
from __future__ import annotations

import json
import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

from .catalog import MUDRA_CATALOG, SHARED_REFERENCES
from .curriculum import DANCE_LESSONS
from .hasta_studio import build_hasta_rag_chunks

CORPUS_PATH = Path(__file__).resolve().parent.parent / "data" / "knowledge" / "dance" / "bharatanatyam" / "corpus.json"

STOP_WORDS = frozenset({
    "a", "an", "the", "is", "are", "was", "were", "be", "to", "for", "of", "my", "me", "us",
    "you", "your", "it", "this", "that", "these", "those", "tell", "what", "how", "why",
    "with", "in", "on", "at", "can", "could", "should", "would", "about", "use", "using",
    "make", "do", "does", "did", "and", "or", "more", "want", "please", "give", "show",
    "explain", "mudra", "mudras", "hasta", "hastas", "gesture", "gestures", "dance",
    "bharatanatyam", "hand", "hands",
})

SYNONYMS = {
    "pataka": "pathaka",
    "tripataka": "tripathaka",
    "ardhapataka": "ardhapathaka",
    "kartarimukha": "katrimukha",
    "shikhara": "sikharam",
    "kapittha": "kapith",
    "kapota": "kapotham",
    "bhramara": "bramaram",
    "mrigashirsha": "mrigasirsha",
    "hamsasya": "hamsasyam",
    "alapadma": "alapadmam",
    "arala": "aralam",
    "ardhachandra": "ardhachandran",
    "chatura": "chaturam",
    "kangula": "kangulam",
    "mukula": "mukulam",
    "sarpashirsha": "sarpasirsha",
    "shukatunda": "shukatundam",
    "simhamukha": "simhamukham",
    "tamrachuda": "tamarachudam",
    "trishula": "trishulam",
    "swastika": "swastikam",
    "bherunda": "berunda",
    "karkata": "karkatta",
    "shakata": "sakata",
    "shankha": "shanka",
    "namaste": "anjali",
    "namaskara": "anjali",
    "asamyuta": "single",
    "samyuta": "double",
    "photo": "photograph",
    "camera": "photograph",
    "picture": "photograph",
    "blurry": "blur",
    "uncertain": "uncertainty",
    "confidence": "uncertainty",
    "score": "uncertainty",
}


def normalize_dance_text(text: str) -> str:
    words = re.findall(r"[a-z0-9_]+|[\u0900-\u097f]+", unicodedata.normalize("NFKC", text).casefold())
    return " ".join(SYNONYMS.get(w, w) for w in words)


def dance_terms(text: str) -> list[str]:
    out = []
    for w in normalize_dance_text(text).split():
        if w in STOP_WORDS:
            continue
        if len(w) > 4 and w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        out.append(w)
    return out


def build_default_corpus() -> list[dict]:
    """Generate the sourced Bharatanatyam RAG corpus covering all 50 mudras, lessons, comparisons, and model guidance."""
    chunks: list[dict] = [
        {
            "id": "bharatanatyam-foundations",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": [],
            "lesson_ids": ["bn-1-intro"],
            "title": "Bharatanatyam Foundations and Pillars",
            "text": (
                "Bharatanatyam is a major Indian classical dance tradition from Tamil Nadu. Classical texts such as "
                "Bharata's Natyasastra and Nandikeshvara's Abhinaya Darpana describe three aspects: nritta (pure rhythmic "
                "movement), nritya (expressive dance combining rhythm with storytelling), and natya (dramatic theatre). "
                "Hand gestures—called hastas or mudras—are grouped into Asamyuta Hastas (single-hand gestures) and "
                "Samyuta Hastas (double-hand gestures)."
            ),
            "source_url": SHARED_REFERENCES[1]["url"],
            "attribution": SHARED_REFERENCES[1]["attribution"],
            "review_status": "team-curated",
        },
        {
            "id": "bharatanatyam-single-vs-double",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": [],
            "lesson_ids": ["bn-1-intro", "bn-4-samyuta-intro"],
            "title": "Asamyuta (Single-Hand) vs. Samyuta (Double-Hand) Gestures",
            "text": (
                "Asamyuta Hastas are formed with one hand (29 supported labels in Parampara Proof's V2 model, including "
                "three Katakamukha variants). Samyuta Hastas require both hands held in a specific spatial relationship "
                "(21 supported labels in the V2 model, such as Anjali, Kapotham, Garuda, Matsya, Pushpaputa, and Shivalinga). "
                "When practising double-hand gestures in Mudra Studio, keep both hands inside a single combined crop."
            ),
            "source_url": SHARED_REFERENCES[0]["url"],
            "attribution": SHARED_REFERENCES[0]["attribution"],
            "review_status": "team-curated",
        },
        {
            "id": "bharatanatyam-capture-guidance",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": [],
            "lesson_ids": ["bn-1-framing"],
            "title": "Photographing Mudras Clearly (Close-Up and Full-Body)",
            "text": (
                "For reliable mudra recognition, use even front lighting, a plain contrasting background, and keep all "
                "fingertips unobstructed inside the frame. For double-hand mudras, frame both hands together. If you "
                "upload an upper-body or full-body photo, Mudra Studio detects and crops the hand region—or lets you "
                "adjust a manual crop—before running inference. If the hand is very small in a distant full-body shot, "
                "cropping cannot recover missing finger detail, so move closer and capture again."
            ),
            "source_url": "/dance/bharatanatyam/studio",
            "attribution": "Parampara Proof Mudra Studio Capture Guide",
            "review_status": "team-curated",
        },
        {
            "id": "bharatanatyam-model-limitations",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": [],
            "lesson_ids": ["bn-1-intro", "bn-5-recall"],
            "title": "Interpreting Mudra Model Predictions and Uncertainty",
            "text": (
                "The Bharatanatyam V2 model is a closed-set ensemble of ConvNeXt-Tiny and EfficientNetV2-S trained on "
                "50 static mudra labels (28,431 publisher-reported images; 5,691 test images). It does not evaluate "
                "choreography, footwork, musicality, or finger-level anatomical error angles. High scores on a closed-set "
                "classifier are not a dance correctness grade, and uncertainty between close candidates is normal when "
                "lighting, camera angle, or hand silhouettes overlap. Reported archive metrics (94.34% overall accuracy, "
                "95.74% accepted-prediction accuracy, 98.21% top-3 accuracy) used volunteer-proxy clusters and remain "
                "experimental candidate results pending calibration provenance verification."
            ),
            "source_url": "/about",
            "attribution": "Parampara Proof V2 Model Card & Deployment Verification Record",
            "review_status": "team-curated",
        },
        {
            "id": "bharatanatyam-similar-comparisons",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": ["pathaka", "tripathaka", "ardhapathaka", "anjali", "kapotham", "aralam", "hamsasyam", "matsya", "varaha", "kurma", "suchi", "chandrakala"],
            "lesson_ids": ["bn-3-similar-single", "bn-5-confusions"],
            "title": "Commonly Confused Bharatanatyam Mudra Pairs",
            "text": (
                "Key structural distinctions between visually similar mudras: "
                "1) Pathaka vs Tripathaka: Pathaka keeps all four fingers straight; Tripathaka bends only the ring finger. "
                "2) Tripathaka vs Ardhapathaka: Tripathaka keeps the little finger straight; Ardhapathaka bends both ring and little fingers. "
                "3) Anjali vs Kapotham: Anjali presses both palms flat together; Kapotham hollows the palm centers while outer edges touch. "
                "4) Aralam vs Hamsasyam: Aralam bends the index finger without touching the thumb; Hamsasyam joins index fingertip and thumb tip. "
                "5) Suchi vs Chandrakala: Suchi folds the thumb over closed fingers; Chandrakala extends the thumb straight out at an angle. "
                "6) Matsya vs Varaha vs Kurma: In the V2 archive test report, Varaha was frequently predicted as Matsya (223 times) or Kurma (26 times); "
                "verify stacked double-hand gestures carefully using written instructions and teacher feedback."
            ),
            "source_url": SHARED_REFERENCES[0]["url"],
            "attribution": SHARED_REFERENCES[0]["attribution"],
            "review_status": "team-curated",
        },
        {
            "id": "bharatanatyam-practice-routines",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": ["pathaka", "tripathaka", "ardhapathaka", "mushti", "sikharam", "alapadmam", "anjali", "pushpaputa"],
            "lesson_ids": ["bn-2-pataka", "bn-5-recall", "bn-6-teachers"],
            "title": "Beginner Five-Minute Daily Mudra Practice Routine",
            "text": (
                "A balanced 5-minute beginner routine: "
                "Minute 1: Relax shoulders and warm up wrists and fingers gently. "
                "Minute 2: Hold foundational flag progression—Pathaka, Tripathaka, Ardhapathaka—for 4 slow counts each on both hands. "
                "Minute 3: Practice closed-to-open contrast—Mushti, Sikharam, Kapith, Alapadmam. "
                "Minute 4: Practice two double-hand mudras—Anjali and Pushpaputa—checking symmetry and calm eye gaze (drishti). "
                "Minute 5: Run one Recall Challenge attempt in Mudra Studio and compare with the reference description."
            ),
            "source_url": "/dance/bharatanatyam/learn",
            "attribution": "Parampara Proof Bharatanatyam Beginner Curriculum",
            "review_status": "team-curated",
        },
    ]

    # One chunk per supported mudra (all 50 classes!)
    for m in MUDRA_CATALOG:
        alt_str = ", ".join(m["alternative_names"])
        g_type = "single-hand (Asamyuta Hasta)" if m["gesture_type"] == "single_hand" else "double-hand (Samyuta Hasta)"
        steps_str = " ".join(f"Step {i}: {s}" for i, s in enumerate(m["construction_steps"], 1))
        uses_str = "; ".join(m["cultural_uses"])
        check_str = " ".join(m["self_check_guidance"])
        chunks.append({
            "id": f"mudra-{m['slug']}",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": [m["slug"]],
            "lesson_ids": [
                lsn["id"] for lsn in DANCE_LESSONS if m["slug"] in lsn.get("related_mudras", [])
            ],
            "title": f"{m['display_name']} ({m['model_label']}) — {m['traditional_meaning']}",
            "text": (
                f"{m['display_name']} (model label: {m['model_label']}; alternative names: {alt_str}; Sanskrit: {m['sanskrit_term']}) "
                f"is a {g_type} mudra in Bharatanatyam meaning '{m['traditional_meaning']}'. {m['description']} "
                f"How to form it: {steps_str} "
                f"Self-check cues: {check_str} "
                f"Traditional cultural uses (viniyoga): {uses_str}."
            ),
            "source_url": f"/dance/bharatanatyam/mudras/{m['slug']}",
            "attribution": "Abhinaya Darpana (trans. Coomaraswamy & Duggirala) & Parampara Proof team-curated notes",
            "review_status": "team-curated",
        })

    # One chunk per structured curriculum lesson
    for lesson in DANCE_LESSONS:
        body = " ".join(f"{s['heading']}: {s['body']}" for s in lesson["sections"])
        chunks.append({
            "id": f"dance-lesson-{lesson['id']}",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": lesson["related_mudras"],
            "lesson_ids": [lesson["id"]],
            "title": f"Lesson: {lesson['title']}",
            "text": f"{lesson['summary']} {body} Practice: {lesson['practice_exercise']['instructions']}",
            "source_url": f"/dance/bharatanatyam/learn?lesson={lesson['id']}",
            "attribution": "Parampara Proof Bharatanatyam Curriculum",
            "review_status": "team-curated",
        })

    # Hasta Studio step-aware instructional chunks
    chunks.extend(build_hasta_rag_chunks())

    return chunks


def ensure_corpus_file() -> list[dict]:
    """Ensure backend/data/knowledge/dance/bharatanatyam/corpus.json exists and includes Hasta Studio chunks."""
    if CORPUS_PATH.is_file():
        existing = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
        if any(c.get("id") == "hasta-studio-guide" for c in existing):
            return existing
    chunks = build_default_corpus()
    CORPUS_PATH.parent.mkdir(parents=True, exist_ok=True)
    CORPUS_PATH.write_text(json.dumps(chunks, indent=2, ensure_ascii=False), encoding="utf-8")
    return chunks


@dataclass(frozen=True)
class DanceHit:
    chunk: dict
    rank: int
    retrieval_method: str

    def to_evidence(self) -> dict:
        c = self.chunk
        return {
            "id": c["id"],
            "title": c["title"],
            "text": c["text"],
            "domain": c["domain"],
            "tradition": c["tradition"],
            "source_url": c["source_url"],
            "attribution": c["attribution"],
            "review_status": c["review_status"],
            "rank": self.rank,
            "retrieval_method": self.retrieval_method,
        }


class DanceKnowledgeIndex:
    """BM25 + keyword + Reciprocal Rank Fusion retriever isolated to the dance domain."""

    def __init__(self, chunks: list[dict] | None = None):
        self.chunks: dict[str, dict] = {}
        self.vectors: dict[str, Counter] = {}
        self.headings: dict[str, set[str]] = {}
        for c in (chunks if chunks is not None else ensure_corpus_file()):
            cid = c["id"]
            self.chunks[cid] = c
            heading = f"{c['title']} {' '.join(c.get('gesture_ids', []))} {' '.join(c.get('lesson_ids', []))}"
            self.headings[cid] = set(dance_terms(heading))
            self.vectors[cid] = Counter(dance_terms(f"{heading} {c['text']}"))

    def search(
        self,
        question: str,
        *,
        gesture_slugs: list[str] | None = None,
        lesson_id: str | None = None,
        step_id: str | None = None,
        limit: int = 4,
    ) -> list[DanceHit]:
        keys = list(self.chunks.keys())
        query = set(dance_terms(question))
        gesture_set = set(gesture_slugs or [])
        if gesture_set:
            for slug in gesture_set:
                query.update(dance_terms(slug.replace("-", " ")))
        if not keys or not query:
            # Return foundational chunks if question is empty
            fallback_ids = ["bharatanatyam-foundations", "bharatanatyam-single-vs-double", "bharatanatyam-practice-routines"]
            return [DanceHit(self.chunks[k], i, "default") for i, k in enumerate(fallback_ids[:limit], 1) if k in self.chunks]

        sizes = {k: self.vectors[k].total() for k in keys}
        avg_len = sum(sizes.values()) / max(1, len(sizes))
        idf = {
            w: math.log1p((len(keys) - count + 0.5) / (count + 0.5))
            for w in sorted(query)
            if (count := sum(w in self.vectors[k] for k in keys))
        }
        bm25_scores: dict[str, float] = {}
        keyword_scores: dict[str, float] = {}
        for k in keys:
            vec = self.vectors[k]
            chunk = self.chunks[k]
            norm_base = 1.4 * (0.25 + 0.75 * sizes[k] / max(1.0, avg_len))
            score = sum(val * vec[w] * 2.4 / (vec[w] + norm_base) for w, val in idf.items() if vec[w])
            boost = 0.0
            is_step_chunk = bool(chunk.get("step_id"))
            if step_id and chunk.get("step_id") == step_id:
                boost += 8.0
            elif is_step_chunk and not step_id:
                # Keep general mudra overview queries anchored on canonical mudra-* entries
                # unless the user is inside a specific Hasta Studio step or asking about a step/finger
                if not (query & {"step", "finger", "thumb", "ring", "index", "middle", "little", "bend", "curl", "hasta"}):
                    score *= 0.55
            if gesture_set and gesture_set.intersection(chunk.get("gesture_ids", [])):
                if k.startswith("mudra-"):
                    boost += 1.4
                elif is_step_chunk and step_id:
                    boost += 0.9
                elif k.startswith("hasta-") and not is_step_chunk:
                    boost += 0.5
                else:
                    boost += 0.35
            elif k.startswith("mudra-") and (self.headings[k] & query):
                boost += 0.55
            if lesson_id and lesson_id in chunk.get("lesson_ids", []):
                boost += 0.65
            heading_hits = self.headings[k] & query
            if score > 0 or boost > 0:
                bm25_scores[k] = score + boost
            if heading_hits or boost > 0:
                keyword_scores[k] = len(heading_hits) + boost

        bm25_ranked = sorted(bm25_scores, key=lambda k: (-bm25_scores[k], k))
        kw_ranked = sorted(keyword_scores, key=lambda k: (-keyword_scores[k], -bm25_scores.get(k, 0.0), k))

        fused: dict[str, float] = {}
        methods: dict[str, list[str]] = {}
        for method, ranked in (("bm25", bm25_ranked), ("keyword", kw_ranked)):
            for rank, k in enumerate(ranked, 1):
                fused[k] = fused.get(k, 0.0) + 1.0 / (10 + rank)
                methods.setdefault(k, []).append(method)

        final_keys = sorted(fused, key=lambda k: (-fused[k], -bm25_scores.get(k, 0.0), k))
        return [DanceHit(self.chunks[k], i, "+".join(methods[k])) for i, k in enumerate(final_keys[:limit], 1)]


_DANCE_INDEX: DanceKnowledgeIndex | None = None


def get_dance_index() -> DanceKnowledgeIndex:
    global _DANCE_INDEX
    if _DANCE_INDEX is None:
        _DANCE_INDEX = DanceKnowledgeIndex()
    return _DANCE_INDEX
