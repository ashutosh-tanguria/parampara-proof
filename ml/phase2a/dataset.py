"""Image validation, reversible cleaning, review, and frozen grouped splits."""
import csv
import hashlib
import html
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Literal

from PIL import Image, ImageOps, ImageStat
from pydantic import BaseModel, ConfigDict, HttpUrl, field_validator

ROOT = Path(__file__).resolve().parents[2]
CLASSES = ("gond", "madhubani", "pattachitra", "warli")
FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}
DECISIONS = {"accepted", "rejected", "uncertain", "duplicate", "incorrect_label", "requires_practitioner_review"}
DOSSIER_FIELDS = ("image_id", "decision", "series_id", "artist", "artwork_id", "substyle", "domain", "notes")


def read(path):
    return json.loads(Path(path).read_text())


def digest(path):
    with Path(path).open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def dump(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        try:
            json.dump(obj, f, indent=2, ensure_ascii=False, allow_nan=False)
            f.write("\n")
            f.flush()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


class ManifestRow(BaseModel):
    model_config = ConfigDict(extra="allow")
    image_id: str
    art_form: Literal["gond", "madhubani", "pattachitra", "warli", "unsupported", "non_artwork"]
    domain: Literal["finished_artwork", "beginner", "unsupported_artwork", "non_artwork", "difficult_input", "unreviewed"]
    source_url: HttpUrl
    original_file_url: HttpUrl
    licence: str
    licence_url: HttpUrl
    attribution: str
    source_collection: str
    file: str
    sha256: str
    downloaded_at: str
    width: int
    height: int

    @field_validator("image_id", "file")
    @classmethod
    def safe_name(cls, value):
        if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]*", value):
            raise ValueError("Expected a simple filename or identifier")
        return value

    @field_validator("licence", "attribution", "source_collection", "downloaded_at")
    @classmethod
    def nonempty(cls, value):
        if not value.strip():
            raise ValueError("Missing provenance")
        return value

    @field_validator("sha256")
    @classmethod
    def validate_hash(cls, value):
        if not re.fullmatch(r"[0-9a-f]{64}", value):
            raise ValueError("Expected SHA-256")
        return value


def inspect_image(path, *, check_extension=True):
    try:
        with Image.open(path, formats=list(FORMATS)) as original:
            width, height = original.size
            if min(width, height) < 160 or width * height > 24_000_000:
                raise ValueError(f"invalid dimensions {width}x{height}")
            ext = FORMATS[original.format]
            if check_extension and path.suffix.lower() not in ({".jpg", ".jpeg"} if ext == "jpg" else {"." + ext}):
                raise ValueError("file extension mismatch")
            if getattr(original, "n_frames", 1) != 1:
                raise ValueError("animated image")
            original.verify()
        with Image.open(path, formats=list(FORMATS)) as f:
            im = ImageOps.exif_transpose(f)
            im.load()
            has_alpha = "A" in im.getbands() or "transparency" in im.info
            gray = im.convert("L")
            small = gray.resize((9, 8), Image.Resampling.LANCZOS)
            pixels = list(small.getdata())
            h = 0
            for y in range(8):
                for x in range(8):
                    h = (h << 1) | (pixels[y * 9 + x] > pixels[y * 9 + x + 1])
            gray.thumbnail((128, 128), Image.Resampling.LANCZOS)
            from PIL import ImageFilter
            contrast = ImageStat.Stat(gray).stddev[0]
            edge_sd = ImageStat.Stat(gray.filter(ImageFilter.FIND_EDGES).crop((1, 1, gray.width - 1, gray.height - 1))).stddev[0]
            flags = [name for name, flag in (("transparency", has_alpha), ("low_contrast", contrast < 8),
                     ("low_edge_variation", edge_sd < 4), ("low_resolution", min(im.size) < 224),
                     ("skewed_aspect", max(im.size) / min(im.size) > 4)) if flag]
            return {"sha256": digest(path), "perceptual_hash": f"{h:016x}", "width": im.width, "height": im.height,
                    "extension": ext, "quality_flags": flags, "orientation_corrected": im.size != (width, height)
                    or f.getexif().get(274, 1) != 1}
    except (Image.DecompressionBombError, OSError) as error:
        raise ValueError(f"unreadable image: {error}") from error


def near_pairs(rows, threshold=5):
    for i, a in enumerate(rows):
        for b in rows[:i]:
            if a["sha256"] == b["sha256"]:
                continue
            distance = (int(a["perceptual_hash"], 16) ^ int(b["perceptual_hash"], 16)).bit_count()
            if distance <= threshold:
                yield sorted((a["image_id"], b["image_id"])) + [distance]


def clean(records, raw, review):
    decisions = {}
    if review and review.exists():
        with review.open() as f:
            for row in csv.DictReader(f):
                ident = row["image_id"]
                if not row["decision"]:
                    continue
                if ident in decisions or row["decision"] not in DECISIONS:
                    raise ValueError(f"Invalid or repeated review decision: {ident}")
                decisions[ident] = row
    if set(decisions) - {row["image_id"] for row in records}:
        raise ValueError("Review references an unknown image")
    decoded, rejected = [], []
    for row in sorted(records, key=lambda r: r["image_id"]):
        if row.get("download_status") != "downloaded":
            continue
        try:
            ManifestRow.model_validate(row)
            facts = inspect_image(raw / row["file"])
            if facts["sha256"] != row["sha256"]:
                raise ValueError("File checksum changed")
            decoded.append(row | facts)
        except ValueError as error:
            rejected.append({"image_id": row["image_id"], "reason": str(error)})
    exact = defaultdict(list)
    for row in decoded:
        exact[row["sha256"]].append(row)
    candidates = list(near_pairs(decoded))
    result = []
    for group in exact.values():
        group.sort(key=lambda r: (decisions.get(r["image_id"], {}).get("decision") != "accepted", r["image_id"]))
        for i, row in enumerate(group):
            d = decisions.get(row["image_id"], {})
            status = d.get("decision", "pending")
            if len({r["art_form"] for r in group}) > 1:
                status = "requires_practitioner_review"
            elif i:
                status = "duplicate"
            if status == "accepted" and (not d.get("series_id") or not d.get("domain")):
                raise ValueError(f"Accepted row lacks series or domain: {row['image_id']}")
            for field in ("artist", "artwork_id", "substyle", "domain"):
                if d.get(field):
                    row[field] = d[field]
            ManifestRow.model_validate(row)
            result.append(row | {"review_status": status, "review_notes": d.get("notes", ""),
                          "series_id": d.get("series_id") or None, "diagnostic_domain": d.get("diagnostic_domain") or None, "duplicate_of": group[0]["image_id"] if i else None,
                          "label_confidence": "provisional_screen" if status == "accepted" else "unreviewed"})
    return sorted(result, key=lambda r: r["image_id"]), rejected, candidates


def make_groups(rows, pairs):
    parent = {r["image_id"]: r["image_id"] for r in rows}

    def root(x):
        while x != parent[x]:
            x = parent[x]
        return x

    def join(a, b):
        a, b = sorted((root(a), root(b)))
        parent[b] = a

    keys = {}
    for r in rows:
        ident = r["image_id"]
        for field in ("sha256", "artist", "artwork_id", "series_id"):
            if r.get(field):
                key = (field, r[field].strip().casefold())
                join(ident, keys.setdefault(key, ident))
    for a, b, _ in pairs:
        if a in parent and b in parent:
            join(a, b)
    return {ident: root(ident) for ident in parent}


def make_split(rows, pairs, config):
    import numpy as np
    from sklearn.model_selection import StratifiedGroupKFold

    eligible = sorted((r for r in rows if r["review_status"] == "accepted"
                       and r["domain"] == "finished_artwork" and r["art_form"] in CLASSES),
                      key=lambda r: r["image_id"])
    groups = make_groups(eligible, pairs)
    labels = np.asarray([r["art_form"] for r in eligible])
    ids = np.asarray([groups[r["image_id"]] for r in eligible])
    seed, folds = config["seed"], config["folds"]
    if any(len(set(ids[labels == art])) < folds for art in CLASSES):
        raise ValueError(f"Need at least {folds} different groups for every class")
    options = []
    # Fixed search budget based exclusively on split balance, never predictions.
    for offset in range(32):
        splitter = StratifiedGroupKFold(n_splits=folds, shuffle=True, random_state=seed + offset)
        chunks = [test for _, test in splitter.split(labels, labels, ids)]
        if all(set(labels[c]) == set(CLASSES) for c in chunks):
            loss = sum(sum((Counter(labels[c])[art] - sum(labels == art) / folds) ** 2
                           for art in CLASSES) for c in chunks)
            options.append((loss, offset, chunks))
    if not options:
        raise ValueError("No class-complete grouped partition found")
    _, offset, chunks = min(options, key=lambda item: item[:2])
    split_rows = []
    for i, chunk in enumerate(chunks):
        for j in chunk:
            r = eligible[j]
            split_rows.append({k: r[k] for k in ("image_id", "sha256", "art_form", "file")}
                              | {"group_id": str(ids[j]), "split": ("test", "validation")[i] if i < 2 else "train"})
    result = {"dataset_version": config["dataset_version"], "split_version": config["split_version"],
              "seed": seed, "partition_seed": seed + offset, "folds": folds,
              "rows": sorted(split_rows, key=lambda r: r["image_id"])}
    check_split(result, rows, pairs)
    return result


def check_split(split, rows, pairs):
    eligible = {r["image_id"]: r for r in rows if r["review_status"] == "accepted"
                and r["domain"] == "finished_artwork" and r["art_form"] in CLASSES}
    expected_groups = make_groups(list(eligible.values()), pairs)
    seen, identity, labels = set(), {}, defaultdict(set)
    for row in split["rows"]:
        ident, part = row["image_id"], row["split"]
        if ident in seen or ident not in eligible or part not in {"train", "validation", "test"}:
            raise ValueError(f"Invalid split assignment: {ident}")
        source = eligible[ident]
        if any(row[field] != source[field] for field in ("art_form", "sha256", "file")):
            raise ValueError(f"Split row changed: {ident}")
        if row["group_id"] != expected_groups[ident]:
            raise ValueError(f"Incorrect group: {ident}")
        for field in ("sha256", "group_id"):
            if identity.setdefault((field, row[field]), part) != part:
                raise ValueError(f"Cross-split leakage: {field}={row[field]}")
        seen.add(ident)
        labels[part].add(row["art_form"])
    if seen != set(eligible) or len(labels) != 3 or any(v != set(CLASSES) for v in labels.values()):
        raise ValueError("Split is incomplete")


def gallery(rows, pairs, raw, output, predictions=None):
    import base64
    from io import BytesIO

    linked = defaultdict(list)
    for a, b, distance in pairs:
        linked[a].append(f"{b} ({distance})")
        linked[b].append(f"{a} ({distance})")
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w") as f:
        f.write('<!doctype html><meta charset=utf-8><title>Artwork review</title>'
                '<style>body{font:1rem system-ui;margin:2rem}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:1rem}article{border:1px solid #777;padding:.75rem}img{width:100%;height:180px;object-fit:contain;background:#ddd}p{overflow-wrap:anywhere}</style>'
                '<h1>Artwork review</h1><p>Record decisions in the review CSV by image ID. Verify work, credit, series and usage rights at source. Model predictions are for disagreement review.</p><main>')
        for r in rows:
            with Image.open(raw / r["file"], formats=list(FORMATS)) as original:
                im = ImageOps.exif_transpose(original).convert("RGB")
                im.thumbnail((256, 256))
                buffer = BytesIO()
                im.save(buffer, "JPEG", quality=82)
            encoded = base64.b64encode(buffer.getvalue()).decode()
            esc = html.escape
            fields = [r["title"], r["art_form"], r["review_status"], r["licence"], r.get("attribution") or "unknown",
                      r.get("artist") or "artist unknown", ", ".join(r["quality_flags"]),
                      ", ".join(linked[r["image_id"]]), r.get("description") or "", r.get("review_notes") or ""]
            if predictions and r["image_id"] in predictions:
                fields.append(json.dumps(predictions[r["image_id"]]))
            f.write(f'<article><h2>{esc(r["image_id"])}</h2><img alt="{esc(r["title"])}" src="data:image/jpeg;base64,{encoded}">'
                    f'<p><a href="{esc(r["source_url"])}">Source and credit</a></p>'
                    + "".join(f"<p>{esc(t)}</p>" for t in fields if t) + "</article>")
        f.write("</main>")
