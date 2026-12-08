import json
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend import coach_provider, coach_threads
from backend.coach_knowledge import Document, KnowledgeIndex, documents
from backend.coach_workflow import Preferences, answer, topic_for
from backend.lessons import LESSON_BY_ID
from backend.main import create_app
from tests.coach_eval_cases import RETRIEVAL, WORKFLOW
from tests.conftest import post_image, sample_bytes

ENDPOINT = "/api/coach/threads"


@pytest.fixture(scope="module")
def knowledge():
    kb = json.loads((Path(__file__).parents[1] / "backend/knowledge_base.json").read_text())
    return kb, KnowledgeIndex(documents(kb))


def new(client, **context):
    identifier = uuid4().hex
    reply = client.post(ENDPOINT, json={"id": identifier, **context})
    assert reply.status_code == 201, reply.text
    return identifier


def send(client, identifier, question, **fields):
    return client.post("/api/chat", json={"thread_id": identifier, "request_id": uuid4().hex, "message": question, **fields})


def test_index_validation_and_updates(knowledge):
    _, index = knowledge
    doc = index.docs["warli-history"]
    baseline = doc.model_dump()
    for changes in [{"document_id": ""}, {"source_url": "", "sources": []}, {"lesson_ids": ["gond-bird"]},
                    {"art_form": "unlisted"}, {"content": " "}]:
        with pytest.raises(ValidationError):
            Document.model_validate(baseline | changes)
    with pytest.raises(ValueError, match="Duplicate"):
        KnowledgeIndex([doc, doc])
    own = KnowledgeIndex([doc])
    own.upsert(doc.model_copy(update={"content": "Testable glossary term, chiaroscuro."}))
    assert own.search("chiaroscuro")
    assert not own.search("chiaroscuro", topic="materials")
    assert not own.search("chiaroscuro", art="gond")
    assert not own.search("chiaroscuro", language="hi")
    assert not own.search("chiaroscuro", difficulty="intermediate")
    assert len(own.docs) == 1


def test_search_filters_fusion_and_unavailable_semantics(knowledge):
    _, index = knowledge
    expected = index.search("triangles and figures", art="warli")
    assert expected == index.search("triangles and figures", art="warli")
    assert any(hit.document.document_id == "lesson-l-3" for hit in expected)
    assert not index.search("quasar quillion")

    def adapter(_question, _ids):
        return ["lesson-l-3", "gond-bird", "illegal-id"]

    hybrid = KnowledgeIndex(index.docs.values(), adapter)
    hit = hybrid.search("triangles figures", art="warli", public_semantic=True)[0]
    assert hit.document.document_id == "lesson-l-3" and "semantic" in hit.retrieval_method

    def unavailable(*_args):
        raise OSError("cache is unavailable")

    assert KnowledgeIndex(index.docs.values(), unavailable).search(
        "triangles and figures", art="warli", public_semantic=True) == expected


def retrieval_results(index):
    rankings = []
    for art, examples in RETRIEVAL.items():
        for question, expected in examples:
            from backend.coach_knowledge import normalize

            hits = index.search(question, art=art, topic=topic_for(normalize(question)))
            rankings.append(next((hit.rank for hit in hits if hit.document.document_id == expected), 0))
            assert all(hit.document.art_form == art for hit in hits)
    return rankings


def test_retrieval_evaluation(knowledge):
    _, index = knowledge
    ranks = retrieval_results(index)
    assert sum(1 for rank in ranks if 0 < rank <= 4) >= 43
    assert sum(1 / r for r in ranks if r) / len(ranks) >= .75


@pytest.mark.parametrize(("question", "hint", "intent"), WORKFLOW)
def test_response_evaluation(knowledge, question, hint, intent):
    kb, index = knowledge
    result = answer(index, kb, question, art_hint=hint)
    assert result.intent == intent
    assert not result.observations_used
    assert all(ref["document_id"] in index.docs for ref in result.evidence)
    assert all(entry["id"] in LESSON_BY_ID for entry in result.recommended_lessons)


def test_thread_lifecycle_resume_switch_and_idempotency(client_no_model):
    c = client_no_model
    thread = new(c, art_form="warli", lesson_id="l-3")
    turn_id = uuid4().hex
    first = send(c, thread, "Warli figures", request_id=turn_id).json()
    assert first["lesson"]["id"] == "l-3"
    assert send(c, thread, "Warli figures", request_id=turn_id).json() == first
    assert send(c, thread, "Warli materials", request_id=turn_id).status_code == 409
    assert "Human Figures" in send(c, thread, "How do I do that?").json()["response"]
    patch = c.patch(f"{ENDPOINT}/{thread}", json={"title": "Figure studies", "preferences": {"language": "hi", "goal": "line control"}})
    assert patch.json()["title"] == "Figure studies"
    switched = send(c, thread, "Gond dots and dashes").json()
    assert switched["art_form"] == "gond" and switched["language"] == "hi"
    history = c.get(f"{ENDPOINT}/{thread}")
    assert history.headers["cache-control"] == "private, no-store"
    assert history.json()["lesson_id"] is None and len(history.json()["turns"]) == 3
    assert c.get(ENDPOINT).json() == [{"id": thread, "title": "Figure studies"}]
    assert c.delete(f"{ENDPOINT}/{thread}").status_code == 204
    assert c.get(f"{ENDPOINT}/{thread}").status_code == 404
    assert send(c, thread, "Tell me more").status_code == 404


def test_guest_retention_bounded_history_and_chunked_validation(client_no_model):
    c = client_no_model
    thread = new(c, account_id=0)
    for n in range(coach_threads.MAX_TURNS + 2):
        assert send(c, thread, f"Warli materials {n}").status_code == 200
    turns = c.get(f"{ENDPOINT}/{thread}").json()["turns"]
    assert len(turns) == coach_threads.MAX_TURNS and turns[0]["question"].endswith(" 2")
    assert c.post("/api/chat", content=iter([b"x" * 8192] * 4), headers={"Content-Type": "application/json"}).status_code == 413
    with c.app.state.db.connect() as db:
        db.execute("UPDATE coach_threads SET updated=? WHERE id=?", (time.time() - coach_threads.GUEST_TTL - 1, thread))
    assert c.get(ENDPOINT).json() == [] and c.get(f"{ENDPOINT}/{thread}").status_code == 404
    coach_threads.purge(c.app.state.db)
    with c.app.state.db.connect() as db:
        assert db.execute("SELECT count(*) FROM coach_turns").fetchone()[0] == 0


def signup(client, name):
    response = client.post("/api/auth/signup", json={"username": f"{name}@example.com", "display_name": name,
                                                    "password": "Local-Test-2026", "role": "learner"})
    assert response.status_code == 201, response.text


def test_account_isolation_guest_isolation_and_progress(settings):
    app = create_app(settings, load_model=False)
    with TestClient(app) as first, TestClient(app) as second:
        guest = new(first)
        assert second.get(f"{ENDPOINT}/{guest}").status_code == 404
        signup(first, "Learner One".replace(" ", ""))
        signup(second, "LearnerTwo")
        tid = new(first, art_form="warli", lesson_id="l-1")
        assert first.get(f"{ENDPOINT}/{guest}").status_code == 404
        assert second.get(f"{ENDPOINT}/{tid}").status_code == 404
        assert second.patch(f"{ENDPOINT}/{tid}", json={"title": "Unavailable"}).status_code == 404
        assert second.delete(f"{ENDPOINT}/{tid}").status_code == 404
        assert send(second, tid, "What next?").status_code == 404
        assert first.post("/api/learning-progress/l-1", json={"completed": True}).status_code == 200
        assert first.post("/api/learning-progress/l-2", json={"practised": True}).status_code == 200
        next_step = send(first, tid, "What should I practise next?").json()
        assert next_step["lesson"]["id"] == "l-3"
        plan = send(first, tid, "Make a seven-day Warli plan", guest_done=["l-3"]).json()
        assert len(plan["practice_exercises"]) == 7 and plan["practice_exercises"][0]["lesson_id"] == "l-3"
    with TestClient(create_app(settings, load_model=False)) as restarted:
        assert restarted.post("/api/auth/login", json={"username": "LearnerOne@example.com", "password": "Local-Test-2026"}).status_code == 200
        assert len(restarted.get(f"{ENDPOINT}/{tid}").json()["turns"]) == 2


def test_analysis_access_and_deletion_redact_coach_turns(settings):
    settings.vision_advanced_feedback = True
    app = create_app(settings, load_model=False)
    with TestClient(app) as first, TestClient(app) as second:
        report = post_image(first, sample_bytes("sample-warli.jpg")).json()
        identity = report["id"]
        assert second.post(ENDPOINT, json={"id": uuid4().hex, "analysis_id": identity}).status_code == 404
        assert first.post(ENDPOINT, json={"id": uuid4().hex, "analysis_id": "a" * 32}).status_code == 404
        tid = new(first, analysis_id=identity)
        palette = send(first, tid, "What does the palette show?").json()
        assert palette["observations_used"][0]["id"] == "dominant_palette"
        assert report["advanced_analysis"]["palette"][0]["hex"] in palette["response"]
        uncertain = send(first, tid, "Explain the border observation").json()
        assert uncertain["observations_used"][0]["status"] == "unable_to_assess"
        assert "cannot assess" in uncertain["response"]
        assert first.delete(f"/api/analysis/{identity}").status_code == 204
        history = first.get(f"{ENDPOINT}/{tid}").json()
        assert history["review"] is None and history["turns"] == []
        assert first.get(report["image_url"]).status_code == 404
        missing = first.post("/api/chat", json={"analysis_id": identity, "message": "Explain my result"}).json()
        assert missing["context_notice"] and not missing["observations_used"]


def test_preliminary_signal_and_guidance_only(knowledge):
    kb, index = knowledge
    review = {"target_art_form": "warli", "feature_checks": [
        {"id": "geometric_figures", "title": "Geometric Figures", "status": "weak", "tip": "Try joining two triangles."}],
        "confidence_note": "Style is uncertain."}
    weak = answer(index, kb, "Why is my geometric figure observation weak?", analysis=review)
    assert weak.observations_used[0].status == "preliminary" and weak.lesson["id"] == "l-3"
    assert any("photo-level" in note for note in weak.uncertainty)
    clay = answer(index, kb, "Can the model assess pottery?")
    assert clay.intent == "explain" and "guidance pages only" in clay.response
    goal = answer(index, kb, "Plan a short practice", art_hint="gond",
                  preferences=Preferences(goal="patterns", minutes=10))
    assert "patterns" in goal.response and len(goal.practice_exercises) == 1 and goal.uncertainty


@pytest.mark.parametrize("provider_case", ["disabled", "missing", "invalid_key", "timeout", "rate_limit", "malformed", "citation", "visual_claim", "valid"])
def test_provider_fallback_and_consent(settings, monkeypatch, provider_case):
    requests = []
    settings.coach_provider = "local" if provider_case == "disabled" else "openai-compatible"
    settings.coach_model = "controlled"
    settings.coach_api_key = "" if provider_case == "missing" else "test-secret"
    settings.coach_base_url = "https://provider.example/v1"
    settings.coach_allowed_hosts = ("provider.example",)

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def read(self, _):
            if provider_case == "malformed":
                return b"bad JSON"
            text = "The notes describe rice paste and painting on an earthen wall."
            output = {"answer": text, "source_ids": ["warli-materials"]}
            if provider_case == "citation":
                output["source_ids"] = ["unknown"]
            if provider_case == "visual_claim":
                output["answer"] = "Your photo contains a damaged triangle."
            return json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(output)}}]}).encode()

    class Opener:
        def open(self, request, timeout):
            requests.append(json.loads(request.data))
            if provider_case in {"invalid_key", "rate_limit"}:
                raise HTTPError(request.full_url, 401 if provider_case == "invalid_key" else 429, "controlled", None, None)
            if provider_case == "timeout":
                raise URLError(TimeoutError())
            return FakeResponse()

    monkeypatch.setattr(coach_provider, "build_opener", lambda *_: Opener())
    with TestClient(create_app(settings, load_model=False)) as c:
        thread = new(c, art_form="warli")
        send(c, thread, "What materials are used in Warli?")
        send(c, thread, "What should I practise next?", allow_external=True)
        assert not requests
        reply = send(c, thread, "What materials are used in Warli?", allow_external=True).json()
        expected = {"valid": "external", "disabled": "local"}.get(provider_case, "local_fallback")
        assert reply["provider"] == expected
        assert len(requests) == (0 if provider_case in {"disabled", "missing"} else 1)
        assert thread not in str(requests) and "test-secret" not in str(requests)
        assert "What should I practise next?" not in str(requests)
