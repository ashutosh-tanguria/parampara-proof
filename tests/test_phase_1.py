"""Regression coverage for Phase 1 privacy, progress and optional provider handling."""
import json
from urllib.error import HTTPError

from fastapi.testclient import TestClient

from backend import coach_provider
from backend.main import create_app

from .conftest import image_bytes, post_image


def test_guidance_and_private_artwork_without_clip(client_no_model):
    owner = client_no_model
    response = post_image(owner, image_bytes(), art_form="kalamkari", user_note="Private goal")
    assert response.status_code == 200
    report = response.json()
    assert not report["automated_supported"] and report["probabilities"] == {}
    assert "HttpOnly" in response.headers["set-cookie"]
    assert owner.get(report["image_url"]).status_code == 200
    cookies = dict(owner.cookies)
    owner.cookies.clear()
    assert owner.get("/api/analysis/" + report["id"]).status_code == 404
    assert owner.get(report["image_url"]).status_code == 404
    assert owner.post("/api/artworks", json={"title": "Other person's work", "art_form": "kalamkari", "analysis_id": report["id"]}).status_code == 400
    review = owner.post("/api/chat", json={"message": "Why is the model uncertain?", "analysis_id": report["id"], "art_form": "kalamkari"}).json()
    assert review["context_notice"] and "Private goal" not in str(review)
    owner.cookies.update(cookies)
    post = owner.post("/api/artworks", json={"title": "Textile exercise", "art_form": "kalamkari", "analysis_id": report["id"]}).json()
    assert post["is_mine"] and post["image_url"].startswith("/media/community/")
    owner.cookies.clear()
    assert owner.get(post["image_url"]).status_code == 200
    assert owner.get(report["image_url"]).status_code == 404
    assert not any(p["is_mine"] for p in owner.get("/api/community").json()["artworks"])
    assert "Private goal" not in str(owner.get("/api/community").json())


def test_lesson_progress_is_signed_in_and_patch_updates_are_atomic(client_no_model):
    client = client_no_model
    assert client.get("/api/learning-progress").status_code == 401
    signup = {"username": "one@example.com", "password": "example-pass-1", "display_name": "One", "role": "learner"}
    assert client.post("/api/auth/signup", json=signup).status_code == 201
    for data in ({"viewed": True}, {"saved": True}, {"completed": True}, {"practised": True}, {"saved": False}):
        assert client.post("/api/learning-progress/l-3", json=data).status_code == 200
    saved = client.get("/api/learning-progress").json()["l-3"]
    assert saved["completed"] and saved["practised"] and saved["viewed_at"] and not saved["saved"]
    assert client.post("/api/auth/logout").status_code == 200
    assert client.post("/api/auth/signup", json={**signup, "username": "two@example.com"}).status_code == 201
    assert client.get("/api/learning-progress").json() == {}


def test_contextual_local_and_external_coach(settings, monkeypatch):
    settings.coach_provider = "openai-compatible"
    settings.coach_base_url = "https://provider.example/v1"
    settings.coach_allowed_hosts = ("provider.example",)
    settings.coach_model = "demo-model"
    settings.coach_api_key = "test-key"
    calls = []

    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def read(self, limit):
            answer = {"answer": "Practise a continuous white line on scrap paper first."}
            return json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(answer)}}]}).encode()

    class Opener:
        def open(self, request, timeout):
            calls.append(json.loads(request.data))
            if len(calls) > 1:
                raise HTTPError(request.full_url, 429, "rate limited", None, None)
            return Reply()

    monkeypatch.setattr(coach_provider, "build_opener", lambda *_: Opener())
    with TestClient(create_app(settings, load_model=False)) as client:
        assert client.get("/api/coach/status").json() == {"external": "available"}
        local = client.post("/api/chat", json={"message": "वारली अभ्यास", "lesson_id": "l-3"}).json()
        assert local["provider"] == "local" and local["lesson"]["id"] == "l-3" and local["sources"]
        assert not calls
        data = {"message": "What materials does Warli use?", "allow_external": True}
        private = client.post("/api/chat", json={**data, "analysis_id": "0" * 32}).json()
        assert private["provider"] == "local" and not calls
        assert client.post("/api/chat", json=data).json()["provider"] == "external"
        assert "curated_notes" in calls[0]["messages"][1]["content"] and "test-key" not in str(calls)
        fallback = client.post("/api/chat", json=data).json()
        assert fallback["provider"] == "local_fallback" and "Materials" in fallback["response"]
