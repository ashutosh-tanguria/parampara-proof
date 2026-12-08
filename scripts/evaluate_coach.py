"""Report local retrieval quality and warm request timings with synthetic learners."""
import json
import statistics
import tempfile
from pathlib import Path
from time import perf_counter
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.coach_knowledge import KnowledgeIndex, documents, normalize
from backend.coach_workflow import topic_for
from backend.config import Settings
from backend.main import create_app
from backend.supplemental_knowledge import PRACTICE, supplement
from tests.coach_eval_cases import RETRIEVAL


def main():
    kb = json.loads(Path("backend/knowledge_base.json").read_text())
    index = KnowledgeIndex((*documents(kb), *supplement()))
    rows = [(art, question, expected) for art, cases in RETRIEVAL.items() for question, expected in cases]
    rows.extend((document.art_form, PRACTICE[lesson][0], document.document_id)
                for document in supplement() for lesson in document.lesson_ids)
    stats = {"documents": len(index.docs), "questions": len(rows)}
    durations, ranks = [], []
    wrong_form, coverage, missed = 0, set(), []
    for art, question, expected in rows:
        query = normalize(question)
        start = perf_counter()
        hits = index.search(query, art=art, topic=topic_for(query))
        durations.append((perf_counter() - start) * 1000)
        ranked = {hit.document.document_id: hit.rank for hit in hits}
        ranks.append(ranked.get(expected, 0))
        wrong_form += sum(hit.document.art_form != art for hit in hits)
        if expected in ranked:
            coverage.add(expected)
        else:
            missed.append(expected)
    stats.update({
        "hits_at_1": ranks.count(1), "hits_at_4": len(ranks) - ranks.count(0),
        "mrr_at_4": round(sum(1 / rank for rank in ranks if rank) / len(ranks), 4),
        "expected_chunk_coverage_at_4": [len(coverage), len({expected for _, _, expected in rows})],
        "incorrect_art_form_hits": wrong_form, "missed_chunks": missed,
        "retrieval_median_ms": round(statistics.median(durations), 3),
        "retrieval_p95_ms": round(statistics.quantiles(durations, n=20)[18], 3),
    })
    with tempfile.TemporaryDirectory(prefix="parampara-coach-eval-") as directory:
        tmp = Path(directory)
        settings = Settings(data_dir=tmp / "data", upload_dir=tmp / "uploads", log_level="ERROR", rate_limit_per_min=0)
        with TestClient(create_app(settings, load_model=False)) as client:
            identifier = uuid4().hex
            client.post("/api/coach/threads", json={"id": identifier, "art_form": "warli"}).raise_for_status()
            # Use one real SQLite conversation. Warm up both read and write paths first.
            samples, loads, sizes, contexts = [], [], [], []
            for i in range(41):
                start = perf_counter()
                response = client.post("/api/chat", json={"thread_id": identifier, "request_id": uuid4().hex,
                                                           "message": "How do I draw Warli human figures?"})
                coach_time = (perf_counter() - start) * 1000
                response.raise_for_status()
                start = perf_counter()
                history = client.get(f"/api/coach/threads/{identifier}")
                resume_time = (perf_counter() - start) * 1000
                history.raise_for_status()
                if i:
                    samples.append(coach_time)
                    loads.append(resume_time)
                    sizes.append(len(response.json()["response"]))
                    contexts.append(sum(len(item["relevant_content"]) for item in response.json()["evidence"]))
    stats.update({"warm_requests": len(samples), "coach_median_ms": round(statistics.median(samples), 3),
                  "coach_p95_ms": round(statistics.quantiles(samples, n=20)[18], 3),
                  "resume_median_ms": round(statistics.median(loads), 3),
                  "mean_answer_chars": round(statistics.mean(sizes)),
                  "mean_used_chunk_chars": round(statistics.mean(contexts)), "external_calls": 0})
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
