from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from backend.main import create_app
from tests.test_product import account, artist


def test_guided_project_private_progress_and_coach(settings):
    with TestClient(create_app(settings, load_model=False)) as learner:
        api = "/api/guided-projects"
        catalogue = learner.get(api).json()["projects"]
        assert len(catalogue) == 12
        assert {row["mode"] for row in catalogue} == {"physical", "drawing"}
        assert len({row["art_form"] for row in catalogue}) == 6
        project = api + "/warli-standing"
        progress = project + "/progress"
        step = progress + "/step-1"
        assert learner.get(progress).status_code == 401
        account(learner, "Phase9-Learner")
        assert learner.patch(step, json={"done": True}, headers={"Origin": "https://example.invalid"}).status_code == 403
        assert learner.patch(step, json={"done": True}).json() == {"done": True, "note": ""}
        assert learner.patch(step, json={"note": "My private reflection"}).json()["done"]
        assert learner.patch(progress + "/step-99", json={"done": True}).status_code == 404
        assert learner.get(progress).headers["Cache-Control"] == "private, no-store"
        reply = learner.post(project + "/steps/step-1/coach", json={"question": "Explain this step"}).json()
        assert reply["step_title"] == "Join the triangles"
        assert "private reflection" not in reply["text"] and reply["references"]
        assert learner.get("/api/auth/export").json()["guided_project_progress"][0]["note"] == "My private reflection"
        assert learner.delete(progress).status_code == 204
        assert learner.get(progress).json() == {}


COURSE = {"title": "Geometric line course", "summary": "Practise two geometric figures.",
          "description": "Learn by following repeated construction steps.", "art_form": "warli",
          "level": "beginner", "language": "en", "objectives": "Join the triangle tips.", "minutes": 30,
          "price_minor": 9900, "rights_confirmed": True}


def test_paid_course_entitlement_assignments_and_ledger(settings):
    settings.payment_mode = "local_test"
    app = create_app(settings, load_model=False)
    with TestClient(app) as creator, TestClient(app) as learner, TestClient(app) as other:
        owner = account(creator, "Phase9-Creator", True)
        learner_id = account(learner, "Phase9-Buyer")
        account(other, "Phase9-Other", True)
        created = creator.post("/api/courses", json=COURSE)
        assert created.status_code == 201, created.text
        path = "/api/courses/" + created.json()["id"]
        fields = {"module": "Foundations", "position": 1, "title": "Join the triangles",
                  "instructions": "Draw an upright triangle before the second triangle.",
                  "steps": "Mark the waist.\nJoin the tips.", "project_id": "warli-standing",
                  "assignment": "Compare your two figures.", "youtube_url": "https://youtu.be/dQw4w9WgXcQ",
                  "video_credit": "Synthetic resource metadata", "video_start": 3, "video_end": 30}
        assert creator.post(path + "/lessons", json=fields | {"youtube_url": "https://example.invalid/video"}).status_code == 400
        saved = creator.post(path + "/lessons", json=fields)
        assert saved.status_code == 201, saved.text
        lesson = path + "/lessons/" + saved.json()["id"]
        assert learner.get(path).status_code == 404
        assert creator.post(path + "/state/publish").status_code == 403
        artist(creator, app.state.db, owner)
        assert creator.post(path + "/state/publish").status_code == 200
        assert len(learner.get("/api/courses?q=Geometric&price=paid").json()["courses"]) == 1
        assert creator.put(path, json=COURSE).status_code == 409
        assert other.put(path, json=COURSE).status_code == 404
        assert learner.get(lesson).status_code == 404
        coach = lesson + "/coach"
        assert learner.post(coach, json={"question": "triangle"}).status_code == 404
        assert learner.post(path + "/enroll").status_code == 403
        sale = {"idempotency_key": "phase9-course-checkout"}
        assert learner.post(path + "/checkout", json=sale | {"subtotal": 1}).status_code == 400
        created = learner.post(path + "/checkout", json=sale)
        assert created.status_code == 201, created.text
        assert learner.post(path + "/checkout", json=sale).json() == created.json()
        order = "/api/shop/orders/" + created.json()["id"]
        assert other.post(order + "/local-pay").status_code == 404
        paid = learner.post(order + "/local-pay")
        assert paid.status_code == 200, paid.text
        assert paid.json()["subtotal"] == 9900
        assert learner.get(lesson).json()["lesson"]["video_end"] == 30
        assert "upright triangle" in learner.post(coach, json={"question": "triangle"}).json()["excerpt"]
        assert learner.post(lesson + "/complete").status_code == 409
        assert learner.put(lesson + "/submission", json={"reflection": "I changed how I drew the waist."}).status_code == 200
        review = lesson + f"/submissions/{learner_id}"
        assert other.put(review, json={"feedback": "Try smaller marks."}).status_code == 404
        assert creator.put(review, json={"feedback": "Compare the width of each base."}).status_code == 200
        done = learner.post(lesson + "/complete").json()
        assert done["completed"] == 1 and done["record"]["id"]
        assert learner.post(lesson + "/complete").json() == done
        assert creator.get("/api/courses/creator").json()["totals"]["net"] == 9900
        assert learner.get("/api/courses/creator").status_code == 403
        assert learner.post(order + "/refund").status_code == 200
        assert learner.post(order + "/refund").status_code == 409
        assert learner.get(lesson).status_code == 404
        assert learner.post(coach, json={"question": "triangle"}).status_code == 404
        assert creator.get("/api/courses/creator").json()["totals"]["net"] == 0


def test_paid_session_reserves_one_seat_and_unlocks_meeting_only_after_payment(settings):
    settings.payment_mode = "local_test"
    app = create_app(settings, load_model=False)
    with TestClient(app) as host, TestClient(app) as learner, TestClient(app) as other:
        uid = account(host, "Phase9-Host", True)
        account(learner, "Phase9-Attendee")
        account(other, "Phase9-Waitlist")
        artist(host, app.state.db, uid)
        made = host.post("/api/studio/workshops", json={
            "kind": "mentorship", "title": "Test line practice", "art_form": "warli", "description": "Work on joined angles.",
            "skill": "beginner", "language": "en", "format": "online", "starts_at": (datetime.now(UTC) + timedelta(hours=3)).isoformat(),
            "minutes": 30, "capacity": 1, "price_minor": 4500, "materials": "Paper", "outcomes": "Practise curves",
            "cancellation_policy": "Cancel before the start", "meeting_url": "https://meet.example.invalid/fixture", "publish": True,
        })
        assert made.status_code == 201, made.text
        book = f"/api/studio/workshops/{made.json()['id']}/bookings"
        pending = learner.post(book)
        assert pending.status_code == 201, pending.text
        assert learner.get("/api/studio/bookings").json()["bookings"] == []
        assert learner.post(book).json() == pending.json()
        assert other.post(book).status_code == 409
        path = "/api/shop/orders/" + pending.json()["order_id"]
        assert learner.post(path + "/local-pay").status_code == 200
        booking = learner.get("/api/studio/bookings").json()["bookings"][0]
        assert booking["meeting_url"] == "https://meet.example.invalid/fixture"
        assert other.get("/api/studio/bookings").json()["bookings"] == []
        assert learner.patch(f"/api/studio/bookings/{booking['id']}", json={"action": "cancel"}).status_code == 409
        assert learner.post(path + "/refund").status_code == 200
        assert not learner.get("/api/studio/bookings").json()["bookings"][0]["meeting_url"]
        assert other.post(book).status_code == 201


def test_institutional_scope_and_progress_sharing(settings):
    app = create_app(settings, load_model=False)
    with TestClient(app) as coordinator, TestClient(app) as instructor, TestClient(app) as learner, TestClient(app) as outside:
        account(coordinator, "Phase9-Coordinator")
        teacher = account(instructor, "Phase9-Classroom-Instructor", True)
        account(learner, "Phase9-Classroom-Learner")
        account(outside, "Phase9-Classroom-Outside")
        artist(instructor, app.state.db, teacher)
        created = instructor.post("/api/courses", json=COURSE | {"price_minor": 0})
        assert created.status_code == 201, created.text
        course = created.json()["id"]
        course_path = "/api/courses/" + course
        lesson = instructor.post(course_path + "/lessons", json={"module": "Basics", "position": 1,
                                 "title": "Starting marks", "instructions": "Try two shorter lines."}).json()["id"]
        assert instructor.post(course_path + "/state/publish").status_code == 200
        root = "/api/classrooms"
        org = coordinator.post(root + "/organizations", json={"name": "Adult learning test organization"}).json()["id"]
        group = coordinator.post(f"{root}/organizations/{org}/groups", json={"name": "Saturday class"}).json()["id"]
        route = f"{root}/groups/{group}"
        assert outside.get(route).status_code == 404
        invitation = coordinator.post(route + "/invitations", json={"username": "phase9-classroom-learner@test.example"})
        assert invitation.status_code == 201, invitation.text
        consent = {"code": invitation.json()["code"], "adult_and_agree": True}
        assert outside.post(root + "/join", json=consent).status_code == 404
        assert learner.post(root + "/join", json=consent | {"adult_and_agree": False}).status_code == 400
        assert learner.post(root + "/join", json=consent).status_code == 201
        assert learner.post(root + "/join", json=consent).status_code == 404
        assert coordinator.put(route + "/assignments", json={"course_id": course}).status_code == 200
        lesson_path = course_path + "/lessons/" + lesson
        assert len(learner.get("/api/courses/mine").json()["courses"]) == 1
        assert learner.get(lesson_path).status_code == 200
        assert outside.get(lesson_path).status_code == 404
        assert learner.post(lesson_path + "/complete").status_code == 200
        progress = coordinator.get(route).json()["progress"]
        assert progress[0]["completed"] == 1 and "reflection" not in progress[0]
        notification = learner.get("/api/activity").json()["notifications"][0]
        assert notification["message"] == "Your learning group has a new course assignment."
        read = f"/api/activity/{notification['id']}/read"
        assert outside.patch(read).status_code == 404
        assert learner.patch(read).status_code == 204
        assert learner.get("/api/activity").json()["unread"] == 0
        assert learner.delete(route + "/membership").status_code == 204
        assert coordinator.get(route).json()["progress"] == []
        assert learner.get(lesson_path).status_code == 404


def test_deletion_request_can_be_withdrawn(settings):
    with TestClient(create_app(settings, load_model=False)) as learner:
        account(learner, "Phase9-Privacy")
        path = "/api/activity/deletion"
        assert learner.get(path).json()["requested_at"] is None
        assert learner.post(path, json={"confirm": "delete"}).status_code == 400
        assert learner.post(path, json={"confirm": "REQUEST DELETION"}).status_code == 201
        original = learner.get(path).json()["requested_at"]
        assert original
        assert learner.post(path, json={"confirm": "REQUEST DELETION"}).status_code == 201
        assert learner.get(path).json()["requested_at"] == original
        assert learner.delete(path).status_code == 204
        assert learner.get(path).json()["requested_at"] is None


def test_staging_configuration_and_trusted_hosts(settings, monkeypatch):
    import pytest

    from backend.config import load_settings

    monkeypatch.setenv("APP_ENV", "staging")
    monkeypatch.setenv("ALLOWED_ORIGINS", "http://staging.example.invalid")
    monkeypatch.setenv("COOKIE_SECURE", "1")
    monkeypatch.setenv("SESSION_SECRET", "isolated-staging-fixture-secret-00000")
    with pytest.raises(RuntimeError, match="explicit HTTPS"):
        load_settings()
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://staging.example.invalid")
    monkeypatch.setenv("AI_COACH_ALLOW_LOOPBACK", "1")
    staging = load_settings()
    assert staging.strict_model_check and not staging.coach_allow_loopback
    settings.trusted_hosts = staging.trusted_hosts
    with TestClient(create_app(settings, load_model=False), base_url="https://staging.example.invalid") as client:
        assert client.get("/api/health").status_code == 200
        assert client.get("/api/health", headers={"host": "outside.example.invalid"}).status_code == 400


def test_studio_coach_uses_configured_ai_without_sharing_raw_question(settings, monkeypatch):
    from backend.coach_provider import Gateway

    settings.coach_provider = "openai-compatible"
    calls = []

    def rewrite(_gateway, prompt, notes, sources, **kwargs):
        calls.append((prompt, notes, sources, kwargs))
        return "Practise joining the triangle tips, then compare both widths."

    monkeypatch.setattr(Gateway, "rewrite", rewrite)
    with TestClient(create_app(settings, load_model=False)) as learner:
        response = learner.post("/api/guided-projects/warli-standing/steps/step-1/coach",
                                json={"question": "Explain this step. My private marker Q77."})
        assert response.status_code == 200
        assert response.json()["source"] == "external"
        assert "compare both widths" in response.json()["text"]
        assert len(calls) == 1 and "Q77" not in str(calls)
        assert "Join the triangles" in calls[0][0]
