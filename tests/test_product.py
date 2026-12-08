import hashlib
import hmac
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from backend import coach_provider
from backend.config import Settings
from backend.db import SCHEMA, Database
from backend.main import create_app
from scripts.database_maintenance import copy
from tests.conftest import image_bytes


def account(client, name, artisan=False):
    role = "craftsperson" if artisan else "learner"
    response = client.post("/api/auth/signup", json={
        "username": f"{name}@test.example", "display_name": name, "password": "sample-test-password",
        "role": role, "art_form": "warli" if artisan else None,
    })
    assert response.status_code == 201, response.text
    return response.json()["user"]["id"]


def artist(client, db, artisan_id):
    profile = {"language": "hi", "specialties": ["warli"], "background": "Synthetic classroom artist",
               "teaching": "Synthetic classroom exercises", "publication": True}
    assert client.put("/api/studio/profile", json=profile).status_code == 200
    for scope in ("artisan", "seller"):
        response = client.post(f"/api/studio/applications/{scope}", json={"evidence": "Synthetic evidence for private fixture."})
        assert response.status_code == 201, response.text
        with db.connect() as conn:
            conn.execute("UPDATE product_reviews SET status='approved' WHERE id=? AND user_id=? AND scope=?",
                         (response.json()["id"], artisan_id, scope))


def listing(client, stock):
    result = client.post("/api/listings", json={"title": "Test practice kit", "art_form": "warli", "price_inr": 345})
    assert result.status_code == 201, result.text
    lid = result.json()["id"]
    assert client.put(f"/api/shop/listings/{lid}/stock", json={"available": stock}).status_code == 200
    return lid


def test_legacy_upgrade_and_restore(tmp_path):
    import sqlite3

    path = tmp_path / "app.db"
    with sqlite3.connect(path) as conn:
        conn.executescript(SCHEMA)
        conn.execute("INSERT INTO users(username,display_name,role,password_hash) VALUES ('old@test.example','Legacy','learner','fixture')")
        conn.execute("INSERT INTO lesson_progress(user_id,lesson_id,completed) VALUES (1,'l-1',1)")
    database = Database(path)
    database.migrate()
    backup = tmp_path / "backup.db"
    restored = tmp_path / "restored.db"
    copy(path, backup)
    copy(backup, restored)
    with Database(restored).connect() as conn:
        assert conn.execute("SELECT completed FROM lesson_progress").fetchone()[0] == 1
        assert len(conn.execute("SELECT version FROM product_migrations").fetchall()) >= 7


def test_artwork_auto_enhancement_and_legacy_evidence_consent(settings, monkeypatch):
    settings.analysis_enhancement = True
    settings.coach_provider = "openai-compatible"
    settings.coach_base_url = "https://api.groq.com/openai/v1"
    settings.coach_model = "openai/gpt-oss-20b"
    settings.coach_api_key = "fixture"
    calls = []
    mode = {"valid": False}

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def read(self, _):
            choices = calls[-1]
            result = {"focus": "practice", "source_id": next(iter(choices["public_excerpts"])),
                      "lesson_id": next(iter(choices["lessons"]))}
            if not mode["valid"]:
                result["prediction"] = "fake"
            return json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(result)}}]}).encode()

    class Opener:
        def open(self, request, timeout):
            calls.append(json.loads(json.loads(request.data)["messages"][1]["content"]))
            return Response()

    monkeypatch.setattr(coach_provider, "build_opener", lambda *_: Opener())
    app = create_app(settings, load_model=False)
    with TestClient(app) as owner, TestClient(app) as outsider:
        result = owner.post("/api/analyze", files={"image": ("sample.jpg", image_bytes(), "image/jpeg")},
                            data={"art_form": "pottery", "user_note": "PRIVATE-TEST-NOTE"})
        assert result.status_code == 200, result.text
        report = result.json()
        url = f"/api/analysis/{report['id']}/explanation"
        assert len(report["hybrid_report"]["practice"]) == 3
        assert not report["hybrid_report"]["evidence"]["class_probabilities"]
        assert report["hybrid_report"]["enhancement"] == {"status": "local_fallback"}
        assert len(calls) == 1
        assert set(calls[0]) == {"tradition", "focus_options", "lessons", "public_excerpts"}
        assert "PRIVATE-TEST-NOTE" not in str(calls[0]) and report["id"] not in str(calls[0])
        assert outsider.post(url, json={"share_artwork_evidence": True}).status_code == 404
        assert owner.post(url, json={"share_artwork_evidence": False}).status_code == 400
        assert len(calls) == 1
        assert owner.post(url, json={"share_artwork_evidence": True}).json()["status"] == "local_fallback"
        mode["valid"] = True
        response = owner.post(url, json={"share_artwork_evidence": True})
        assert response.json()["status"] == "ai_assisted"
        assert response.json()["includes_observations"] is True
        assert {"tradition", "predicted_art_form", "model_probabilities", "assessment",
                "style_estimate_available", "has_warning", "confidence_warning",
                "capture_guidance", "measured_palette", "limitations",
                "focus_options", "lessons", "public_excerpts"} <= set(calls[-1])
        assert "PRIVATE-TEST-NOTE" not in str(calls) and report["id"] not in str(calls)
        assert owner.get(f"/api/analysis/{report['id']}").json() == report
        next_artwork = owner.post("/api/analyze", files={"image": ("sample.jpg", image_bytes(), "image/jpeg")},
                                  data={"art_form": "pottery"}).json()
        assert next_artwork["hybrid_report"]["enhancement"]["status"] == "ai_assisted"
        assert next_artwork["hybrid_report"]["enhancement"]["includes_observations"] is False
        opted_in = owner.post("/api/analyze", files={"image": ("sample.jpg", image_bytes(), "image/jpeg")},
                              data={"art_form": "pottery", "share_artwork_evidence": "true",
                                    "user_note": "PRIVATE-TEST-NOTE"}).json()
        assert opted_in["hybrid_report"]["enhancement"]["status"] == "ai_assisted"
        assert opted_in["hybrid_report"]["enhancement"]["includes_observations"] is True
        assert "PRIVATE-TEST-NOTE" not in str(calls)
        count = len(calls)
        assert owner.get(f"/api/analysis/{next_artwork['id']}").json() == next_artwork
        assert len(calls) == count


def test_provider_configuration():
    settings = Settings(coach_provider="openai-compatible", coach_api_key="fixture", coach_model="fixture")
    for unsafe in ("http://api.groq.com", "https://api.groq.com:444", "https://127.0.0.1", "https://user@api.groq.com/v1",
                   "https://api.groq.com/v1?private=1", "https://attacker.invalid/v1"):
        settings.coach_base_url = unsafe
        assert coach_provider.status(settings) == "unavailable"
    settings.coach_base_url = "http://127.0.0.1:4000/v1"
    settings.coach_allow_loopback = True
    assert coach_provider.status(settings) == "available"
    settings.production = True
    assert coach_provider.status(settings) == "unavailable"


def test_artisan_staff_and_booking_race(settings):
    app = create_app(settings, load_model=False)
    with TestClient(app) as host, TestClient(app) as learner, TestClient(app) as other, TestClient(app) as admin:
        uid = account(host, "Host", True)
        account(learner, "Learner")
        account(other, "Other")
        aid = account(admin, "Admin")
        with app.state.db.connect() as conn:
            conn.execute("INSERT INTO product_roles VALUES (?,'administrator')", (aid,))
        profile = {"language": "hi", "specialties": ["warli"], "background": "Synthetic classroom artist", "publication": True}
        assert host.put("/api/studio/profile", json=profile).status_code == 200
        request = host.post("/api/studio/applications/artisan", json={"evidence": "Synthetic educator fixture."})
        key = request.json()["id"]
        decision = {"status": "approved", "reason": "Controlled test fixture"}
        assert learner.patch(f"/api/trust/operations/reviews/{key}", json=decision).status_code == 403
        assert admin.patch(f"/api/trust/operations/reviews/{key}", json=decision).status_code == 200
        assert "evidence" not in host.get("/api/studio/me").text
        assert admin.get("/api/trust/operations").json()["reviews"][0]["status"] == "approved"
        assert admin.get("/api/research/dashboard/overview").status_code in {403, 404}
        assert host.get(f"/api/studio/artisans/{uid}").json()["status"] == "platform_approved"
        body = {"kind": "mentorship", "title": "One-to-one Warli", "art_form": "warli", "description": "Complete a basic practice.",
                "skill": "beginner", "language": "hi", "format": "online", "starts_at": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
                "minutes": 45, "capacity": 1, "materials": "Paper", "outcomes": "Practise", "cancellation_policy": "Cancel before start",
                "meeting_url": "https://example.org/test-call", "publish": True}
        created = host.post("/api/studio/workshops", json=body)
        assert created.status_code == 201, created.text
        wid = created.json()["id"]
        assert "meeting_url" not in learner.get("/api/studio/workshops").text
        with ThreadPoolExecutor(2) as pool:
            outcomes = list(pool.map(lambda c: c.post(f"/api/studio/workshops/{wid}/bookings"), (learner, other)))
        assert sorted(response.status_code for response in outcomes) == [201, 409]
        winner, loser = (learner, other) if outcomes[0].status_code == 201 else (other, learner)
        booking = winner.get("/api/studio/bookings").json()["bookings"][0]
        assert booking["meeting_url"].startswith("https://")
        assert loser.patch(f"/api/studio/bookings/{booking['id']}", json={"action": "cancel"}).status_code == 404
        assert winner.patch(f"/api/studio/bookings/{booking['id']}", json={"action": "cancel"}).status_code == 200
        assert loser.post(f"/api/studio/workshops/{wid}/bookings").status_code == 201


def test_stock_checkout_replay_refund_and_session_revocation(settings):
    settings.payment_mode = "local_test"
    app = create_app(settings, load_model=False)
    with TestClient(app) as host, TestClient(app) as buyer, TestClient(app) as other:
        aid = account(host, "Artist", True)
        account(buyer, "Buyer")
        account(other, "Other")
        artist(host, app.state.db, aid)
        lid = listing(host, 1)
        for c in (buyer, other):
            assert c.put(f"/api/shop/cart/{lid}", json={"quantity": 1}).status_code == 200
        body = {"idempotency_key": "request-00000000000001"}
        with ThreadPoolExecutor(2) as pool:
            outcomes = list(pool.map(lambda c: c.post("/api/shop/orders", json=body), (buyer, other)))
        assert sorted(r.status_code for r in outcomes) == [201, 409]
        winner, loser = (buyer, other) if outcomes[0].status_code == 201 else (other, buyer)
        order = winner.post("/api/shop/orders", json=body).json()
        assert order["subtotal"] == 34500 and order["state"] == "pending"
        key = order["id"]
        assert loser.post(f"/api/shop/orders/{key}/local-pay").status_code == 404
        assert winner.post(f"/api/shop/orders/{key}/local-pay").json()["state"] == "sandbox_paid"
        assert host.post(f"/api/shop/orders/{key}/items/{lid}/complete").status_code == 200
        assert winner.put(f"/api/shop/orders/{key}/feedback/{lid}", json={"rating": 5, "comment": "Test"}).status_code == 200
        assert winner.post(f"/api/shop/orders/{key}/refund").json()["state"] == "sandbox_refunded"
        assert host.get(f"/api/shop/listings/{lid}").json()["available"] == 1
        session = winner.cookies.get("pp_session")
        assert winner.post("/api/auth/logout").status_code == 200
        winner.cookies.set("pp_session", session)
        assert winner.get("/api/shop/orders").status_code == 401


def test_razorpay_signed_payment_event_and_duplicate(settings, monkeypatch):
    from backend import payments

    settings.payment_mode = "razorpay_test"
    settings.payment_key_id = "rzp_test_fixture"
    settings.payment_key_secret = "fixture-key"
    settings.payment_webhook_secret = "fixture-webhook"
    monkeypatch.setattr(payments, "publish_link", lambda *_: ("plink_synthetic", "https://rzp.io/i/test"))
    app = create_app(settings, load_model=False)
    with TestClient(app) as host, TestClient(app) as buyer:
        aid = account(host, "Seller", True)
        account(buyer, "Buyer")
        artist(host, app.state.db, aid)
        lid = listing(host, 3)
        assert buyer.put(f"/api/shop/cart/{lid}", json={"quantity": 2}).status_code == 200
        order = buyer.post("/api/shop/orders", json={"idempotency_key": "fixture-order-0000001"}).json()
        assert buyer.post(f"/api/shop/orders/{order['id']}/gateway-link").json()["gateway_url"]
        body = {"event": "payment_link.paid", "payload": {
            "payment_link": {"entity": {"id": "plink_synthetic", "reference_id": order["id"], "amount_paid": 69000}},
            "payment": {"entity": {"amount": 69000, "id": "pay_synthetic", "status": "captured", "currency": "INR"}},
        }}
        raw = json.dumps(body).encode()
        signature = hmac.new(settings.payment_webhook_secret.encode(), raw, hashlib.sha256).hexdigest()
        url = "/api/shop/webhooks/razorpay"
        webhook_headers = {"X-Razorpay-Event-Id": "fixture-payment", "X-Razorpay-Signature": signature}
        assert buyer.post(url, content=raw, headers=webhook_headers | {"X-Razorpay-Signature": "bad"}).status_code == 403
        assert buyer.post(url, content=raw, headers=webhook_headers).status_code == 200
        assert buyer.post(url, content=raw, headers=webhook_headers).status_code == 200
        assert buyer.get("/api/shop/orders").json()["orders"][0]["state"] == "sandbox_paid"
        with app.state.db.connect() as conn:
            assert conn.execute("SELECT count(*) FROM payment_events").fetchone()[0] == 1


def test_verification_privacy_and_moderation(settings):
    app = create_app(settings, load_model=False)
    with TestClient(app) as host, TestClient(app) as learner, TestClient(app) as moderator:
        account(host, "Owner", True)
        account(learner, "Learner")
        mid = account(moderator, "Moderator")
        with app.state.db.connect() as conn:
            conn.execute("INSERT INTO product_roles VALUES (?,'moderator')", (mid,))
        maker = host.post("/api/trust/declarations", json={"title": "Private test record", "art_form": "warli",
                                                          "materials": "fixture-private", "rights": "My sample artwork"}).json()["id"]
        assert learner.get(f"/api/trust/verify/{maker}").status_code == 404
        assert learner.patch(f"/api/trust/records/{maker}/publish").status_code == 404
        assert host.patch(f"/api/trust/records/{maker}/publish").status_code == 200
        public = learner.get(f"/api/trust/verify/{maker}").json()
        assert public["kind"] == "maker_declaration" and "fixture-private" not in str(public)
        post = host.post("/api/artworks", json={"title": "Sample fixture artwork", "art_form": "warli"}).json()["id"]
        assert learner.post(f"/api/community/{post}/comments", json={"body": "A test comment"}).status_code == 201
        rid = learner.post("/api/trust/reports", json={"resource_type": "community", "resource_id": post,
                                                      "category": "spam", "detail": "Synthetic report"}).json()["id"]
        assert moderator.patch(f"/api/trust/operations/reports/{rid}", json={"status": "hidden", "reason": "Synthetic moderation"}).status_code == 200
        assert post not in learner.get("/api/community").text
        assert learner.get(f"/api/community/{post}/comments").status_code == 404


def test_administrator_account_suspension_revokes_existing_sessions(settings):
    app = create_app(settings, load_model=False)
    with TestClient(app) as admin, TestClient(app) as learner:
        admin_id = account(admin, "Operator")
        learner_id = account(learner, "Learner")
        with app.state.db.connect() as conn:
            conn.execute("INSERT INTO product_roles VALUES (?,'administrator')", (admin_id,))
        url = f"/api/trust/operations/users/{learner_id}"
        status = {"status": "suspended", "reason": "Synthetic account access test"}
        assert learner.patch(url, json=status).status_code == 403
        assert admin.get("/api/trust/operations/users?q=learner").json()["users"][0]["id"] == learner_id
        assert admin.patch(url, json=status).status_code == 200
        assert learner.get("/api/auth/me").json()["user"] is None
        login = {"username": "learner@test.example", "password": "sample-test-password"}
        assert learner.post("/api/auth/login", json=login).status_code == 401
        assert admin.patch(url, json=status | {"status": "active"}).status_code == 200
        assert learner.post("/api/auth/login", json=login).status_code == 200
