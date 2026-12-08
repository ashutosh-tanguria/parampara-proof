"""Bounded Chat Completions transport for scoped teaching requests."""
import json
import re
import time
from datetime import UTC, datetime
from threading import BoundedSemaphore
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from .config import Settings
from .db import Database

DISALLOWED = re.compile(
    r"https?://|www\.|<\s*/?\w|\b(?:certif\w*|authenticity|verified artist)\b|\b\d+\s*%|\[[^\]]+\]"
    r"|\b(?:detected|bounding box|artistic grade|system prompt|api key)\b|\byour (?:image|photo|drawing|painting|artwork)\b",
    re.I,
)


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _extract_json(text: object) -> dict | None:
    if not isinstance(text, str):
        return None
    cleaned = text.strip()
    if not cleaned:
        return None
    fenced = re.fullmatch(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned, re.I)
    if fenced:
        cleaned = fenced.group(1).strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except ValueError:
        start, end = cleaned.find("{"), cleaned.rfind("}")
        if start == -1 or end <= start:
            return None
        try:
            parsed = json.loads(cleaned[start:end + 1])
            return parsed if isinstance(parsed, dict) else None
        except ValueError:
            return None


def status(settings: Settings) -> str:
    if settings.coach_provider == "local":
        return "local"
    if settings.coach_provider != "openai-compatible":
        return "unavailable"
    try:
        value = settings.coach_base_url
        url = urlsplit(value)
        host = url.hostname
        local = (not settings.production and settings.coach_allow_loopback
                 and host in {"127.0.0.1", "::1"})
        hosted = (url.scheme == "https" and host in settings.coach_allowed_hosts
                  and url.port in (None, 443) and host not in {"localhost", "127.0.0.1", "::1"}
                  and host and re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)+", host)
                  and re.search(r"[a-z]", host))
        valid = ((local and url.scheme in {"http", "https"}) or hosted) and not (
            url.username or url.password or url.query or url.fragment
            or not re.fullmatch(r"(?:/[A-Za-z0-9_-]+)*/?", url.path)
            or url.path.rstrip("/").endswith("/completions") or re.search(r"[\\\s]", value)
        )
        if valid and settings.coach_model and settings.coach_daily_limit and settings.coach_monthly_tokens:
            if local or settings.coach_api_key:
                return "available"
    except ValueError:
        pass
    return "unavailable"


class Gateway:
    def __init__(self, settings: Settings, db: Database):
        self.settings = settings
        self.db = db
        self.slots = BoundedSemaphore(settings.coach_concurrency)

    def reserve(self, purpose: str, tokens: int) -> int | None:
        now = datetime.now(UTC)
        day = now.strftime("%Y-%m-%d")
        s = self.settings
        with self.db.connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            count = conn.execute("SELECT count(*) FROM ai_requests WHERE day=?", (day,)).fetchone()[0]
            usage = conn.execute(
                "SELECT coalesce(sum(token_estimate),0) FROM ai_requests WHERE day>=?", (day[:7] + "-01",)
            ).fetchone()[0]
            if count >= s.coach_daily_limit or usage + tokens > s.coach_monthly_tokens:
                return None
            return conn.execute(
                "INSERT INTO ai_requests(day,purpose,token_estimate,outcome) VALUES (?,?,?,'reserved')", (day, purpose, tokens)
            ).lastrowid

    def generate(self, purpose: str, instructions: str, content: dict, *, consent: bool) -> dict | None:
        s = self.settings
        if not consent or status(s) != "available" or not self.slots.acquire(blocking=False):
            return None
        try:
            serialized = json.dumps(content, ensure_ascii=False)
            messages = [{"role": "system", "content": instructions}, {"role": "user", "content": serialized}]
            host = urlsplit(s.coach_base_url).hostname
            is_openrouter = host == "openrouter.ai"
            is_free_router = is_openrouter and s.coach_model == "openrouter/free"
            data = {
                "model": s.coach_model, "messages": messages, "response_format": {"type": "json_object"},
                "temperature": 0.2, "max_completion_tokens": s.coach_max_output_tokens,
            }
            if is_openrouter:
                data["provider"] = {"allow_fallbacks": is_free_router, "data_collection": "deny"}
                if s.coach_reasoning_effort in {"minimal", "low", "medium", "high"}:
                    data["reasoning"] = {"effort": s.coach_reasoning_effort}
                elif is_free_router:
                    data["reasoning"] = {"effort": "minimal"}
            elif s.coach_reasoning_effort in {"low", "medium", "high"}:
                data["reasoning_effort"] = s.coach_reasoning_effort
            # UTF-8 bytes give a conservative reservation. Include framing and output budget.
            estimate = len((instructions + serialized).encode()) + 128 + s.coach_max_output_tokens
            headers = {"Content-Type": "application/json"}
            if s.coach_api_key:
                headers["Authorization"] = f"Bearer {s.coach_api_key}"
            request = Request(f"{s.coach_base_url.rstrip('/')}/chat/completions",
                              data=json.dumps(data).encode(), method="POST", headers=headers)
            opener = build_opener(ProxyHandler({}), _NoRedirect)
            for attempt_idx in range(s.coach_max_retries + 1):
                attempt = self.reserve(purpose, estimate)
                if attempt is None:
                    break
                outcome = "unavailable"
                retryable = False
                try:
                    with opener.open(request, timeout=s.coach_timeout_s) as response:
                        raw = response.read(65537)
                    if len(raw) > 65536:
                        outcome = "response_too_large"
                        return None
                    choice = json.loads(raw)["choices"][0]
                    if choice.get("finish_reason") != "stop":
                        outcome = f"finish_{choice.get('finish_reason') or 'unknown'}"
                        return None
                    payload = _extract_json(choice.get("message", {}).get("content"))
                    if isinstance(payload, dict):
                        outcome = "response_received"
                        return payload
                    outcome = "response_invalid"
                    return None
                except HTTPError as error:
                    outcome = f"http_{error.code}"
                    retryable = error.code in ({429, 502, 503, 504} if is_free_router else {502, 503, 504})
                    error.close()
                    if not retryable:
                        return None
                except (URLError, OSError):
                    outcome = "connection_error"
                    return None
                except (ValueError, KeyError, IndexError, TypeError):
                    outcome = "response_invalid"
                    return None
                finally:
                    with self.db.connect() as conn:
                        conn.execute("UPDATE ai_requests SET outcome=? WHERE id=?", (outcome, attempt))
                if retryable and attempt_idx < s.coach_max_retries:
                    time.sleep(min(1.5, 0.4 * (2 ** attempt_idx)))
        finally:
            self.slots.release()
        return None

    def rewrite(self, question: str, grounded_answer: str, allowed_sources: set[str], *, consent: bool,
                language: str = "en") -> str | None:
        output_language = "Hindi" if language == "hi" else "English"
        payload = self.generate(
            "coach", f"Write a brief, actionable answer in {output_language} using only the supplied notes. "
            "No links, grades, image claims, or authenticity claims. "
            "Return ONLY valid JSON: {\"answer\": \"...\", \"source_ids\": [...]}.",
            {"question": question, "curated_notes": grounded_answer[:550], "source_ids": sorted(allowed_sources)}, consent=consent,
        )
        if not payload or payload.keys() - {"answer", "source_ids"}:
            return None
        answer = payload.get("answer")
        citation_ids = payload.get("source_ids", [])
        if not isinstance(citation_ids, list) or not all(isinstance(key, str) and key in allowed_sources for key in citation_ids):
            return None
        if not isinstance(answer, str) or not 25 <= len(answer.strip()) <= 3000 or DISALLOWED.search(answer):
            return None
        return answer.strip()
