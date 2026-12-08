"""Razorpay Test Mode boundary. Hosted links keep payment form data with the provider."""
import base64
import hashlib
import hmac
import json
import re
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import ProxyHandler, Request, build_opener

from .coach_provider import _NoRedirect

RAZORPAY = "https://api.razorpay.com/v1/"
LINK_ID = re.compile(r"^plink_[a-zA-Z0-9]+$")
PAYMENT_ID = re.compile(r"^pay_[a-zA-Z0-9]+$")


def enabled(settings):
    if settings.production:
        return "disabled"
    if settings.payment_mode == "local_test":
        return "local_test"
    if (settings.payment_mode == "razorpay_test" and settings.payment_key_id.startswith("rzp_test_")
            and settings.payment_key_secret and settings.payment_webhook_secret):
        return "razorpay_test"
    return "disabled"


def verify(raw: bytes, signature: str, secret: str) -> bool:
    if not secret or not re.fullmatch(r"[a-f0-9]{64}", signature):
        return False
    return hmac.compare_digest(hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest(), signature)


def request(settings, path: str, data: dict | None = None) -> dict | None:
    credential = base64.b64encode(f"{settings.payment_key_id}:{settings.payment_key_secret}".encode()).decode()
    req = Request(RAZORPAY + path, data=json.dumps(data).encode() if data is not None else None,
                  headers={"Authorization": "Basic " + credential, "Content-Type": "application/json"})
    try:
        with build_opener(ProxyHandler({}), _NoRedirect).open(req, timeout=6) as response:
            raw = response.read(65537)
        return json.loads(raw) if len(raw) <= 65536 else None
    except (OSError, URLError, ValueError):
        return None


def publish_link(settings, order) -> tuple[str, str] | None:
    payload = request(settings, "payment_links", {
        "amount": order["subtotal"] + order["tax"] + order["fees"], "currency": "INR",
        "accept_partial": False, "reference_id": order["id"], "description": "Parampara Proof sandbox order",
        "expire_by": order["expires_at"],
    }) or {}
    try:
        link_id, url = payload["id"], payload["short_url"]
        parsed = urlsplit(url)
        if (LINK_ID.fullmatch(link_id) and parsed.scheme == "https" and parsed.netloc == "rzp.io"
                and not parsed.username and payload.get("reference_id") == order["id"]):
            return link_id, url
    except (KeyError, TypeError, ValueError):
        pass
    return None
