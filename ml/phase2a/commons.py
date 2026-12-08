"""Bounded Wikimedia Commons collection with item-level provenance."""
import csv
import hashlib
import html
import json
import os
import re
import time
from datetime import datetime, timezone
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen

from .dataset import ROOT, digest, dump, inspect_image, read

COMMONS = "https://commons.wikimedia.org/w/api.php"
MEDIA = {"upload.wikimedia.org", "thumb.wikimedia.org"}
MAX_BYTES = 12 * 1024 * 1024
LAST_REQUEST = 0.0
LICENSES = {"cc0", "pd", "pdm", *(f"cc-{kind}-{version}"
             for kind in ("by", "by-sa") for version in ("1.0", "2.0", "2.5", "3.0", "4.0"))}


def fetch(url, consume, hosts):
    global LAST_REQUEST
    headers = {"User-Agent": os.environ.get("PARAMPARA_WIKIMEDIA_AGENT",
               "ParamparaProofResearch/2.0 (IIT Kharagpur, Team Nirmaan 51; low-rate research pilot)")}
    for attempt in range(3):
        try:
            time.sleep(max(0, 0.65 - (time.monotonic() - LAST_REQUEST)))
            LAST_REQUEST = time.monotonic()
            if urlsplit(url).scheme != "https" or urlsplit(url).hostname not in hosts:
                raise ValueError("Unexpected origin")
            with urlopen(Request(url, headers=headers), timeout=14) as response:
                if urlsplit(response.url).scheme != "https" or urlsplit(response.url).hostname not in hosts:
                    raise ValueError("Unexpected redirect origin")
                return consume(response)
        except (URLError, TimeoutError) as error:
            if attempt == 2 or isinstance(error, HTTPError) and error.code not in {429, 500, 502, 503, 504}:
                raise
            retry = error.headers.get("Retry-After", "") if isinstance(error, HTTPError) else ""
            if isinstance(error, HTTPError) and error.code == 429 and not retry.isdigit():
                raise
            if retry.isdigit() and int(retry) > 60:
                raise
            time.sleep(max(2 ** (attempt + 1), int(retry) if retry.isdigit() else 0))


def query(params):
    payload = fetch(COMMONS + "?" + urlencode({
        "action": "query", "format": "json", "formatversion": 2, "maxlag": 5, **params
    }), json.load, {"commons.wikimedia.org"})
    if "error" in payload:
        raise ValueError(payload["error"])
    return payload["query"]


def plain(value):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", value)).split())


def media_url(url):
    parts = urlsplit(url)
    return urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


def discover(output):
    with (ROOT / "backend/image_credits.csv").open() as f:
        legacy = list(csv.DictReader(f))
    notebook = json.loads((ROOT / "ml/ParamparaProof.ipynb").read_text())
    deletes = set(re.findall(r'data/[a-z]+/\d+\.jpg', "\n".join(
        "".join(c["source"]) for c in notebook["cells"][4:11])))
    requests = [(r["title"], r["art"], r["file"], r["file"] in deletes) for r in legacy]
    # Additional named candidates are opt-in and use the same item metadata checks.
    extra = ROOT / "ml/configs/commons_extra.csv"
    if extra.exists():
        with extra.open() as f:
            requests.extend((r["title"], r["art_form"], None, False) for r in csv.DictReader(f))
    prior = {r["image_id"]: r for r in read(output)} if output.exists() else {}
    results = dict(prior)
    for start in range(0, len(requests), 30):
        batch = requests[start:start + 30]
        data = query({"titles": "|".join(t for t, _, _, _ in batch), "redirects": 1, "prop": "imageinfo",
                      "iiprop": "url|extmetadata|sha1|size|mime|user|timestamp", "iiurlwidth": 500})
        pages = {p["title"]: p for p in data["pages"]}
        aliases = {x["from"]: x["to"] for k in ("normalized", "redirects") for x in data.get(k, [])}
        for title, label, legacy_path, legacy_deleted in batch:
            page = pages.get(aliases.get(aliases.get(title, title), aliases.get(title, title)), {})
            info = next(iter(page.get("imageinfo", [])), {})
            meta = {k: v["value"] for k, v in info.get("extmetadata", {}).items()}
            ident = (legacy_path.removeprefix("data/").replace("/", "-").removesuffix(".jpg")
                     if legacy_path else "commons-" + str(page.get("pageid") or hashlib.sha256(title.encode()).hexdigest()[:12]))
            code = meta.get("License", "").lower()
            licence_url = meta.get("LicenseUrl") or ({
                "pd": "https://commons.wikimedia.org/wiki/Commons:Licensing#Public_domain",
                "pdm": "https://creativecommons.org/publicdomain/mark/1.0/",
                "cc0": "https://creativecommons.org/publicdomain/zero/1.0/",
            }.get(code))
            preferred = info.get("thumburl") or info.get("url")
            ok = bool(preferred and code in LICENSES and licence_url
                      and info.get("mime") in {"image/jpeg", "image/png", "image/webp"})
            results[ident] = {
                "image_id": ident, "art_form": label, "title": title, "substyle": None, "artist": None,
                "source_url": info.get("descriptionurl"), "original_file_url": media_url(info.get("url", "")) or None,
                "download_url": media_url(preferred or "") or None, "licence": code or None,
                "licence_url": licence_url, "attribution": plain(meta.get("Artist", "")) or info.get("user"),
                "source_collection": "commons", "uploader": info.get("user"), "commons_sha1": info.get("sha1"),
                "commons_page_id": page.get("pageid"), "source_file_timestamp": info.get("timestamp"),
                "description": plain(meta.get("ImageDescription", ""))[:1200],
                "label_confidence": "unreviewed", "review_status": "pending", "is_ai_generated": None,
                "domain": "unreviewed", "legacy_path": legacy_path, "legacy_deleted": legacy_deleted,
                "collection_status": "eligible" if ok else "metadata_or_licence_blocked",
            }
        dump(output, list(results.values()))
    return list(results.values())


def download(records, output, raw, limit, *, restore=False, media_hosts=MEDIA):
    existing = {r["image_id"]: r for r in read(output)} if output.exists() else {}
    raw.mkdir(parents=True, exist_ok=True)
    attempted = 0
    for row in records:
        ident = row["image_id"]
        if restore and row.get("download_status") != "downloaded":
            continue
        if row["collection_status"] != "eligible" or row["legacy_deleted"]:
            existing.setdefault(ident, row | {"download_status": "excluded"})
            continue
        old = row if restore else existing.get(ident, {})
        if old.get("download_status") == "downloaded":
            path = raw / old["file"]
            if path.is_file() and digest(path) == old.get("sha256"):
                existing[ident] = old
                continue
        if attempted >= limit:
            existing.setdefault(ident, row if not restore else row | {"download_status": "queued"})
            continue
        attempted += 1
        with NamedTemporaryFile(prefix=".download-", dir=raw, delete=False) as temporary:
            temp = raw / temporary.name
        try:
            def stream(response):
                if response.headers.get_content_type() not in {"image/jpeg", "image/png", "image/webp"}:
                    raise ValueError("Unexpected MIME type")
                size = 0
                with temp.open("wb") as f:
                    while chunk := response.read(65536):
                        size += len(chunk)
                        if size > MAX_BYTES:
                            raise ValueError("Image exceeds download limit")
                        f.write(chunk)
            fetch(row["download_url"], stream, media_hosts)
            facts = inspect_image(temp, check_extension=False)
            name = f"{ident}.{facts['extension']}"
            if restore and (name != row["file"] or facts["sha256"] != row["sha256"]):
                raise ValueError("Remote rendition differs from the frozen research snapshot")
            temp.replace(raw / name)
            existing[ident] = row if restore else row | facts | {
                "file": name, "download_status": "downloaded",
                "downloaded_at": datetime.now(timezone.utc).isoformat(),
            }
        except (ValueError, OSError) as error:
            existing[ident] = row | {"download_status": "failed", "download_error": str(error)}
        finally:
            temp.unlink(missing_ok=True)
        dump(output, list(existing.values()))
    dump(output, list(existing.values()))
