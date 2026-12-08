"""Acquire a bounded museum diagnostic cohort without modifying the frozen Commons pilot."""
import argparse
import json
from collections import Counter
from urllib.parse import urlencode

from ml.phase2a.commons import download, fetch
from ml.phase2a.dataset import ROOT, ManifestRow, dump, inspect_image, make_groups, near_pairs, read

ML = ROOT / "ml"
RAW = ML / "datasets/raw/cma-v1"
MANIFESTS = ML / "datasets/manifests"
SPLIT = ML / "datasets/splits/cma-source-diagnostic-v1.json"
CMA_API = "https://openaccess-api.clevelandart.org/api/artworks/"
CMA_MEDIA = {"openaccess-cdn.clevelandart.org"}
MITHILA = [f"2005.{n}" for n in range(77, 88)]
MUGHAL_PAINTINGS = ["2013.325", "2013.298", "2013.319", "1971.91", "1971.88", "2013.310",
                    "2013.301", "2003.38", "2013.304", "2013.320", "1920.1969"]
MUGHAL_OBJECTS = ["1969.287", "1961.44", "1936.443", "1985.119", "1985.119.a"]


def discover():
    rows = []
    for culture, limit in (("Mithila", 30), ("Mughal", 16)):
        url = CMA_API + "?" + urlencode({"culture": culture, "has_image": 1, "cc0": 1, "limit": limit})
        payload = fetch(url, json.load, {"openaccess-api.clevelandart.org"})
        for r in payload["data"]:
            accession = r["accession_number"]
            if accession in MITHILA and r["type"] == "Painting":
                label, domain, series = "madhubani", "finished_artwork", "cma-ward-mithila"
            elif accession in MUGHAL_PAINTINGS and r["type"] == "Painting":
                label, domain, series = "unsupported", "unsupported_artwork", "cma-mughal-paintings"
            elif accession in MUGHAL_OBJECTS and r["type"] in {"Glass", "Arms and Armor", "Garment"}:
                label, domain, series = "non_artwork", "non_artwork", "cma-mughal-object-photos"
            else:
                continue
            web = (r.get("images") or {}).get("web") or {}
            if not web.get("url") or r["share_license_status"] != "CC0":
                continue
            creators = [c["description"] for c in r["creators"] if c.get("description")]
            rows.append({
                "image_id": f"cma-{accession}", "artwork_id": f"cma-{accession}",
                "series_id": series, "artist": " / ".join(creators) or None,
                "title": r["title"].strip(), "art_form": label, "domain": domain,
                "culture": r["culture"], "catalogue_type": r["type"], "creditline": r["creditline"],
                "source_url": r["url"], "source_collection": "Cleveland Museum of Art",
                "attribution": "The Cleveland Museum of Art", "original_file_url": web["url"],
                "download_url": web["url"], "licence": "cc0",
                "licence_url": "https://creativecommons.org/publicdomain/zero/1.0/",
                "legacy_deleted": False, "collection_status": "eligible",
                "label_confidence": "institutional_catalogue", "is_ai_generated": False,
            })
    return sorted(rows, key=lambda r: r["image_id"])


def audit(records):
    pilot = read(MANIFESTS / "pilot-cleaned-v1.json")["rows"]
    fixtures = []
    for folder in (ROOT / "sample_data", ROOT / "frontend/public/assets/samples"):
        for p in sorted(folder.glob("*")):
            if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
                fixtures.append(inspect_image(p) | {"image_id": f"{folder.name}/{p.name}"})
    downloaded = [r for r in records if r["download_status"] == "downloaded"]
    for r in downloaded:
        ManifestRow.model_validate(r)
        facts = inspect_image(RAW / r["file"])
        if any(r[key] != value for key, value in facts.items()):
            raise ValueError(f"Frozen image facts changed for {r['image_id']}")
    pilot = [r for r in pilot if r.get("perceptual_hash")] + fixtures
    ids = {r["image_id"] for r in downloaded}
    previous = {r["image_id"] for r in pilot}
    if len(ids) != len(downloaded) or ids & previous:
        raise ValueError("Duplicate manifest identifiers")
    pairs = list(near_pairs(pilot + downloaded))
    groups = make_groups(pilot + downloaded, pairs)
    old_groups = {groups[i] for i in previous}
    prior_hashes = {r["sha256"] for r in pilot}
    rows, exclusions = [], {}
    hashes = set()
    for r in downloaded:
        ident, sha = r["image_id"], r["sha256"]
        overlaps = [p for p in pairs if ident in p[:2] and any(i in previous for i in p[:2])]
        if sha in prior_hashes or sha in hashes or overlaps or groups[ident] in old_groups:
            exclusions[ident] = {"reason": "possible linked identity or exact duplicate", "pairs": overlaps}
            continue
        hashes.add(sha)
        rows.append(r | {"split": "cma-diagnostic", "group_id": groups[ident]})
    return {
        "dataset_version": "cleveland-museum-cc0-v1", "split_version": "source-diagnostic-v1",
        "historical_132_complete_image_hashes_available": False,
        "counts": {"downloaded": len(downloaded), "retained": len(rows),
                   "download_status": dict(Counter(r["download_status"] for r in records)),
                   "retained_by_class": dict(Counter(r["art_form"] for r in rows))},
        "rows": rows, "exclusions": exclusions,
        "within_cohort_near_pairs": [p for p in pairs if set(p[:2]) <= ids],
        "status": "source-separated diagnostic; one supported class and unknown historical overlap",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("discover", "restore", "audit", "check"))
    args = parser.parse_args()
    path = MANIFESTS / "cma-acquisition-v1.json"
    if args.action == "discover":
        if path.exists():
            parser.error("Frozen acquisition already exists; use restore or create a new cohort version.")
        download(discover(), path, RAW, 32, media_hosts=CMA_MEDIA)
    elif args.action == "restore":
        status = ML / "reports/local/cma-restore-status.json"
        download(read(path), status, RAW, 32, restore=True, media_hosts=CMA_MEDIA)
        if any(row["download_status"] != "downloaded" for row in read(status)):
            raise SystemExit("Incomplete restoration. Inspect the local restore status.")
    else:
        result = audit(read(path))
        if SPLIT.exists():
            if result != read(SPLIT):
                raise ValueError("Changes require a new frozen dataset version.")
        elif args.action == "audit":
            dump(SPLIT, result)
        else:
            raise FileNotFoundError("Missing frozen split.")
        print(result["counts"])


if __name__ == "__main__":
    main()
