"""Phase 11 Hasta Studio backend tests: progress persistence, step-aware RAG, Dance Coach, and instructor integration."""
from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from backend.main import create_app
from backend.mudra.catalog import MUDRA_BY_SLUG
from backend.mudra.hasta_studio import ANIMATED_GESTURE_SLUGS, HASTA_PATHWAYS, HASTA_STEP_SUMMARIES
from backend.mudra.knowledge import DanceKnowledgeIndex, build_default_corpus


def test_hasta_studio_metadata_and_overview_api(client: TestClient):
    assert len(ANIMATED_GESTURE_SLUGS) >= 12
    single = [s for s in ANIMATED_GESTURE_SLUGS if MUDRA_BY_SLUG[s]["gesture_type"] == "single_hand"]
    double = [s for s in ANIMATED_GESTURE_SLUGS if MUDRA_BY_SLUG[s]["gesture_type"] == "double_hand"]
    assert len(single) >= 8
    assert len(double) >= 4
    assert len(HASTA_PATHWAYS) == 5
    for slug in ANIMATED_GESTURE_SLUGS:
        assert slug in MUDRA_BY_SLUG
        assert len(HASTA_STEP_SUMMARIES[slug]) >= 3

    res = client.get("/api/mudra/hasta-studio/overview")
    assert res.status_code == 200
    body = res.json()
    assert body["animated_total"] == len(ANIMATED_GESTURE_SLUGS)
    assert body["catalog_total"] == 50
    assert "mayura" in body["animated_slugs"]
    assert "anjali" in body["animated_slugs"]
    assert "shivalinga" in body["animated_slugs"]
    assert len(body["pathways"]) == 5


def test_hasta_progress_persistence_and_owner_isolation(settings, service):
    app = create_app(settings, service=service)
    with TestClient(app) as c1, TestClient(app) as c2:
        # Guest 1 records step progress and completes Mayura demo
        r1 = c1.post(
            "/api/mudra/hasta-studio/progress",
            json={"gesture_slug": "mayura", "step_index": 2, "completed_step_index": 2, "opened": True},
        )
        assert r1.status_code == 200
        assert r1.json()["last_step_index"] == 2
        assert 2 in r1.json()["completed_steps"]

        r2 = c1.post(
            "/api/mudra/hasta-studio/progress",
            json={"gesture_slug": "mayura", "step_index": 4, "completed_step_index": 4, "demo_completed": True},
        )
        assert r2.status_code == 200
        assert r2.json()["demo_completed"] is True

        # Guest 1 overview & unified dance progress reflect Mayura progress
        ov1 = c1.get("/api/mudra/hasta-studio/overview").json()
        assert "mayura" in ov1["completed_demos"]
        assert ov1["progress"]["mayura"]["last_step_index"] == 4
        assert ov1["progress"]["mayura"]["completed_steps"] == [2, 4]

        prog1 = c1.get("/api/mudra/progress").json()
        assert prog1["hasta_studio"]["demos_completed"] == 1
        assert prog1["hasta_studio"]["recent_gestures"][0]["slug"] == "mayura"

        # Guest 2 MUST NOT see Guest 1's private Hasta Studio progress
        ov2 = c2.get("/api/mudra/hasta-studio/overview").json()
        assert ov2["completed_demos"] == []
        assert ov2["progress"] == {}

        # Invalid gesture slug returns 404
        bad = c1.post("/api/mudra/hasta-studio/progress", json={"gesture_slug": "not-a-real-mudra"})
        assert bad.status_code == 404


def test_step_aware_rag_retrieval_and_domain_isolation():
    chunks = build_default_corpus()
    idx = DanceKnowledgeIndex(chunks)

    # Step-specific search prioritizes the exact active step chunk
    hits_step = idx.search(
        "Which finger should I move now?",
        gesture_slugs=["mayura"],
        step_id="mayura-step-3",
        limit=4,
    )
    assert hits_step
    assert hits_step[0].chunk["id"] == "hasta-mayura-step-3"
    assert "ring" in hits_step[0].chunk["text"].lower()
    assert "thumb" in hits_step[0].chunk["text"].lower()

    # General overview query still anchors on canonical encyclopedia chunk
    hits_general = idx.search("What is Pathaka?", limit=3)
    assert hits_general[0].chunk["id"] == "mudra-pathaka"

    # Visual arts knowledge base remains completely untouched
    painting_kb = json.loads(Path("backend/knowledge_base.json").read_text(encoding="utf-8"))
    assert "madhubani" in painting_kb
    assert "mayura" not in painting_kb


def test_step_aware_dance_coach_api(client: TestClient):
    res = client.post(
        "/api/mudra/coach",
        json={
            "message": "Which finger should I move now?",
            "gesture_slug": "mayura",
            "feature": "hasta_studio",
            "current_step_index": 2,
            "current_step_id": "mayura-step-3",
            "current_step_title": "Join Ring Fingertip and Thumb Tip",
            "current_instruction": "Bring the tip of the thumb across to meet the tip of the ring finger gently.",
            "highlighted_fingers": ["ring", "thumb"],
            "allow_external": False,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["domain"] == "dance"
    assert "ring" in body["response"].lower()
    assert "thumb" in body["response"].lower()
    assert "hasta-mayura-step-3" in body["source_ids"]

    # Next-gesture recommendation question
    res2 = client.post(
        "/api/mudra/coach",
        json={
            "message": "What should I practise after Mayura?",
            "gesture_slug": "mayura",
            "feature": "hasta_studio",
            "current_step_index": 4,
            "current_step_id": "mayura-step-5",
            "allow_external": False,
        },
    )
    assert res2.status_code == 200
    assert "mayura" in res2.json()["response"].lower()


def test_instructor_can_attach_hasta_studio_demo_to_bharatanatyam_course(settings, service):
    app = create_app(settings, service=service)
    with TestClient(app) as client:
        # Sign up as craftsperson / dance instructor
        su = client.post(
            "/api/auth/signup",
            json={
                "username": "guru-hasta@example.com",
                "password": "StrongPassword123!",
                "display_name": "Guru Meenakshi",
                "role": "craftsperson",
                "art_form": "bharatanatyam",
            },
        )
        assert su.status_code in (200, 201)

        course = client.post(
            "/api/courses",
            json={
                "title": "Foundations of Bharatanatyam Hastas",
                "summary": "Step-by-step introduction to Asamyuta and Samyuta mudras.",
                "description": "Guided study of classical Bharatanatyam hand gestures with 3D demonstrations.",
                "art_form": "bharatanatyam",
                "level": "beginner",
                "language": "en",
                "objectives": "Form Pataka, Mayura, and Anjali accurately.",
                "minutes": 45,
                "price_minor": 0,
                "rights_confirmed": True,
            },
        )
        assert course.status_code == 201
        cid = course.json()["id"]

        # Valid Hasta Studio demonstration attaches cleanly
        ok_lesson = client.post(
            f"/api/courses/{cid}/lessons",
            json={
                "module": "Module 1",
                "position": 1,
                "title": "Constructing Mayura Step by Step",
                "instructions": "Watch the interactive 3D demonstration and practise joining ring finger and thumb.",
                "steps": "Open hand\nBring ring finger forward\nTouch thumb tip",
                "preview": True,
                "project_id": "hasta:mayura",
                "assignment": "Complete all 5 steps in Hasta Studio and submit your reflection.",
            },
        )
        assert ok_lesson.status_code == 201

        # Invalid Hasta Studio slug is rejected cleanly
        bad_lesson = client.post(
            f"/api/courses/{cid}/lessons",
            json={
                "module": "Module 1",
                "position": 2,
                "title": "Invalid Mudra Test",
                "instructions": "Attempt attaching nonexistent gesture.",
                "project_id": "hasta:nonexistent-mudra-xyz",
            },
        )
        assert bad_lesson.status_code == 400
