"""Consent-gated descriptive reporting and bounded, metadata-stripped dataset exports."""
import csv
import hashlib
import io
import json
import statistics
from collections import Counter, defaultdict
from typing import Literal
from zipfile import ZIP_DEFLATED, ZipFile

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response
from pydantic import Field

from . import forms as f
from . import store as s
from .participation import public_study
from .reviews import consented, latest

router = APIRouter(prefix="/api/research/staff", tags=["Research reporting"])
SCORES = {"not_yet_demonstrated": 0, "developing": 1, "demonstrated": 2}
ARMS = ("tutorial_only", "ai_assisted")
# These legacy signals and taxonomy labels share an observable criterion. Weak and unsure are excluded.
AI_FEATURE_MAP = {
    "warli": {"geometric_figures": "geometric_figure_construction"},
}


def summarize(values):
    if not values:
        return {"n": 0, "median": None, "distribution": {}}
    return {"n": len(values), "median": statistics.median(values), "distribution": dict(Counter(values))}


@router.get("/studies")
def studies(request: Request, page: int = Query(1, ge=1, le=10000), _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        return [public_study(item) for item in db.execute("""SELECT * FROM research_studies WHERE synthetic=?
                                                          ORDER BY created_at DESC,id LIMIT 30 OFFSET ?""",
                                                       (int(s.demo_mode(request)), (page - 1) * 30))]


@router.get("/studies/{study}/participants")
def participants(study: f.Key, request: Request, page: int = Query(1, ge=1, le=10000), _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        s.must(db, "SELECT id FROM research_studies WHERE id=? AND synthetic=?", (study, int(s.demo_mode(request))))
        items = db.execute("""SELECT p.code,e.experience,e.stage,e.arm,e.method,e.assigned_at,
                              EXISTS(SELECT 1 FROM research_consent WHERE learner=e.learner AND scope=e.study
                              AND purpose='pilot' AND withdrawn_at IS NULL AND expires_at>datetime('now')) AS consented
                              FROM research_enrollment e JOIN research_people p ON p.user_id=e.learner
                              WHERE e.study=? ORDER BY p.code LIMIT 30 OFFSET ?""", (study, (page - 1) * 30))
        return [dict(item) for item in items]


def review_results(db, art_id, learner):
    if not art_id or not s.has_consent(db, learner, "artwork_review", art_id):
        return []
    return [json.loads(item["response"]) | {"review_version": item["version"]} for item in db.execute(
        """SELECT v.response,v.version FROM research_reviews r JOIN research_revisions v ON v.review=r.id
           WHERE r.kind='artwork' AND r.target=? AND r.status='completed' AND v.submitted=1 AND v.mode='independent'
           AND v.version=(SELECT max(version) FROM research_revisions WHERE review=r.id AND mode='independent' AND submitted=1)""",
        (art_id,))]


@router.get("/studies/{study}/analytics")
def analytics(study: f.Key, request: Request, _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        item = s.must(db, "SELECT * FROM research_studies WHERE id=? AND synthetic=?", (study, int(s.demo_mode(request))))
        protocol = json.loads(item["protocol"])
        result = Counter(enrolled=0, consented=0, assigned=0, baseline=0, followup=0, completed=0, withdrawn=0)
        cohort = {arm: {key: defaultdict(list) for key in protocol["rubric"]} for arm in ARMS}
        counts = Counter()
        survey = defaultdict(Counter)
        for person in db.execute("SELECT * FROM research_enrollment WHERE study=?", (study,)):
            uid, arm = person["learner"], person["arm"]
            result["enrolled"] += 1
            result["assigned"] += bool(arm)
            if person["stage"] == "withdrawn":
                result["withdrawn"] += 1
                continue
            if not s.has_consent(db, uid, "pilot", study):
                continue
            result["consented"] += 1
            result["completed"] += person["stage"] == "completed"
            phases = {a["phase"]: a for a in db.execute("SELECT * FROM research_assessments WHERE study=? AND learner=?", (study, uid))}
            if arm not in cohort:
                continue
            counts[arm] += 1
            ratings = {}
            for phase in ("baseline", "followup"):
                assessment = phases.get(phase)
                if not assessment:
                    continue
                result[phase] += bool(assessment["art_id"])
                if phase == "followup" and s.has_consent(db, uid, "usability", study):
                    for key, value in json.loads(assessment["response"])["survey"].items():
                        survey[key][value] += 1
                reviews = review_results(db, assessment["art_id"], uid)
                for criterion in protocol["rubric"]:
                    scores = [SCORES.get(review["rubric"].get(criterion)) for review in reviews]
                    scores = [value for value in scores if value is not None]
                    if scores:
                        score = statistics.median(scores)
                        ratings[(phase, criterion)] = score
                        cohort[arm][criterion][phase].append(score)
            for criterion in protocol["rubric"]:
                a, b = ratings.get(("baseline", criterion)), ratings.get(("followup", criterion))
                if a is not None and b is not None:
                    cohort[arm][criterion]["change"].append(b - a)
        groups = {arm: {"n": counts[arm], "criteria": {
            key: {phase: summarize(data[phase]) | {"missing": counts[arm] - len(data[phase])}
                  for phase in ("baseline", "followup", "change")} for key, data in criteria.items()}}
            for arm, criteria in cohort.items()}
        pending = 0
        for item_review in db.execute("""SELECT r.* FROM research_reviews r JOIN research_assessments a ON a.art_id=r.target
                                         WHERE a.study=? AND r.kind='artwork' AND r.status NOT IN ('completed','cancelled','withdrawn')""", (study,)):
            pending += consented(db, item_review)
        return {"study": study, "primary": protocol["primary"], "synthetic": bool(item["synthetic"]),
                "progress": dict(result), "pending_reviews": pending, "groups": groups, "questionnaire": survey,
                "missing_assessments": {key: result["consented"] - result[key] for key in ("baseline", "followup")},
                "evidence": "synthetic_demonstration" if item["synthetic"] else
                            ("pilot_completed" if item["status"] == "closed" and result["completed"] else "pilot_pending"),
                "limitation": "Ordinal rubric medians use available independent ratings. Changes require both phases. Missing and non-assessable values are excluded."}


def agreement(pairs):
    n = len(pairs)
    if not n:
        return {"n": 0, "agreement": None, "kappa": None}
    left, right = Counter(a for a, _ in pairs), Counter(b for _, b in pairs)
    expected = sum(left[key] * right[key] for key in left) / (n * n)
    observed = sum(a == b for a, b in pairs) / n
    return {"n": n, "agreement": observed, "kappa": (observed - expected) / (1 - expected) if expected < 1 else None}


@router.get("/analytics")
def overview(request: Request, _=Depends(s.staff)):
    synthetic = int(s.demo_mode(request))
    with request.app.state.db.connect() as db:
        people = s.row(db, """SELECT count(DISTINCT learner) n FROM research_enrollment e
                             JOIN research_studies st ON st.id=e.study WHERE st.synthetic=?""", (synthetic,))["n"]
        practitioners = s.row(db, "SELECT count(*) n FROM research_practitioners WHERE status='approved' AND synthetic=?", (synthetic,))["n"]
        coach = Counter(submitted=0, reviewed=0, unsupported_visual_claim=0, incorrect_citation=0)
        errors = Counter()
        usefulness = Counter()
        for item in db.execute("SELECT * FROM research_reviews WHERE kind='coach' AND synthetic=? ORDER BY id LIMIT 5001", (synthetic,)):
            if not consented(db, item):
                continue
            coach["submitted"] += 1
            submitted = latest(db, item["id"], "independent", 1)
            if submitted:
                coach["reviewed"] += 1
                data = json.loads(submitted["response"])
                errors.update(set(data["errors"]))
                usefulness[data["coach"].get("educational_usefulness", "not_assessable")] += 1
        for key in ("unsupported_visual_claim", "incorrect_citation"):
            coach[key] = errors[key]
        features, pairs, disagreements, comparisons = defaultdict(Counter), defaultdict(list), Counter(), defaultdict(Counter)
        capped = False
        for i, art in enumerate(db.execute("""SELECT id,learner,art,evidence FROM research_art
                                             WHERE synthetic=? AND expires_at>datetime('now') ORDER BY id LIMIT 501""", (synthetic,))):
            if i == 500:
                capped = True
                break
            marks = defaultdict(list)
            for review in review_results(db, art["id"], art["learner"]):
                for a in review["annotations"]:
                    key = f'{art["art"]}/{a["feature"]}'
                    features[key][a["status"]] += 1
                    if a["status"] in {"present", "absent"} and a["applicability"] in {"applicable", "optional"}:
                        marks[key].append(a["status"])
            for key, labels in marks.items():
                if len(labels) == 2:
                    pairs[key].append(tuple(labels))
                if len(set(labels)) > 1:
                    disagreements[key] += 1
            if art["evidence"]:
                legacy = json.loads(art["evidence"])
                mapping = AI_FEATURE_MAP.get(art["art"], {})
                for observation in legacy.get("feature_checks", []):
                    feature = mapping.get(observation.get("id"))
                    key = f'{art["art"]}/{feature}'
                    ai = observation.get("status")
                    humans = marks.get(key, [])
                    if ai in {"present", "absent"} and humans and len(set(humans)) == 1:
                        human = humans[0]
                        bucket = ("true_" if ai == human else "false_") + ("positive" if ai == "present" else "negative")
                        comparisons[key][bucket] += 1
        proposals = s.row(db, "SELECT count(*) n FROM research_reviews WHERE kind='knowledge' AND status='submitted' AND synthetic=?",
                          (synthetic,))["n"]
    return {"synthetic": bool(synthetic), "learners": people, "approved_practitioners": practitioners, "coach": dict(coach),
            "coach_errors": errors, "coach_usefulness": usefulness, "awaiting_moderation": proposals,
            "features": {name: {"statuses": values, **agreement(pairs[name]), "disagreements": disagreements[name],
                                "ai_binary": comparisons[name]} for name, values in features.items()},
            "feature_window_capped": capped, "coach_window_capped": coach["submitted"] >= 5001,
            "limitation": "Kappa uses exactly two eligible binary ratings per item. AI comparisons currently map the Warli geometric-figure signal and require an explicit binary status from both sides. Weak and unsure signals are excluded."}


class Export(f.Input):
    purpose: Literal["dataset", "model_development"]
    artworks: list[f.Key] = Field(default_factory=list, max_length=30)
    privacy_checked: bool = False


def eligible(db, artwork, purpose):
    uid, key = artwork["learner"], artwork["id"]
    return (artwork["rights"] and s.has_consent(db, uid, "dataset", key)
            and (purpose == "dataset" or s.has_consent(db, uid, "model_development", key))
            and any(rev["annotations"] for rev in review_results(db, key, uid)))


@router.get("/exports/eligible")
def candidates(request: Request, purpose: Literal["dataset", "model_development"] = "dataset",
               page: int = Query(1, ge=1, le=10000), _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        items = db.execute("""SELECT id,learner,lesson,art,domain,rights FROM research_art a
                             WHERE rights=1 AND synthetic=? AND expires_at>datetime('now')
                             AND EXISTS(SELECT 1 FROM research_consent WHERE learner=a.learner AND scope=a.id AND purpose='dataset'
                                        AND withdrawn_at IS NULL AND expires_at>datetime('now'))
                             ORDER BY id LIMIT 30 OFFSET ?""", (int(s.demo_mode(request)), (page - 1) * 30))
        return [{k: art[k] for k in ("id", "lesson", "art", "domain")} for art in items if eligible(db, art, purpose)]


@router.get("/exports/eligible/{artwork}/image")
def export_preview(artwork: f.Key, request: Request, _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        art = s.must(db, """SELECT * FROM research_art WHERE id=? AND synthetic=? AND expires_at>datetime('now')""",
                     (artwork, int(s.demo_mode(request))))
        if not eligible(db, art, "dataset"):
            raise s.missing()
    return Response(art["image"], media_type="image/jpeg")


def csv_bytes(rows, fields):
    out = io.StringIO(newline="")
    writer = csv.DictWriter(out, fieldnames=fields)
    writer.writeheader()
    writer.writerows(rows)
    return out.getvalue().encode()


def json_lines(rows):
    return "".join(s.encode(item) + "\n" for item in rows).encode()


def package(db, artworks, version, purpose, synthetic):
    images, provenance, annotation_manifest, features, reviews = [], [], [], [], []
    files = {}
    for a in artworks:
        key = a["id"]
        path = f"images/{key}.jpg"
        files[path] = a["image"]
        images.append({"image": key, "path": path, "sha256": a["checksum"], "art": a["art"], "lesson": a["lesson"]})
        person = s.must(db, "SELECT code FROM research_people WHERE user_id=?", (a["learner"],))
        provenance.append({"image": key, "domain": a["domain"], "participant_group": person["code"],
                           "original_group": a["original_group"], "usage": purpose, "review_specialization": a["art"]})
        for pos, review in enumerate(review_results(db, key, a["learner"]), 1):
            review_code = f"{key}-r{pos}"
            reviews.append({"image": key, "review": review_code, "assessability": review["assessability"],
                            "rubric": review["rubric"], "specialization": a["art"], "review_version": review["review_version"]})
            for ann in review["annotations"]:
                annotation_manifest.append({"image": key, "review": review_code, "feature": ann["feature"],
                                            "taxonomy_version": f.VERSION, "review_version": review["review_version"]})
                features.append({k: ann[k] for k in ("feature", "status", "applicability", "regions", "confidence")}
                                | {"image": key, "review": review_code, "taxonomy_version": f.VERSION})
    files.update({
        "README.md": b"Verify SHA256SUMS before processing. Group by participant_group and original_group before splitting. Follow dataset_card.md.",
        "dataset_card.md": (f"# Parampara Proof research dataset\n\nPurpose: {purpose}. Synthetic: {bool(synthetic)}. "
                            f"Images: {len(images)}. Feature annotations: {len(features)}. "
                            "Images are re-encoded and free text is omitted. Labels are unadjudicated educational observations. "
                            "No public redistribution. Check with the coordinator for withdrawn items before reuse.").encode(),
        "manifests/images.csv": csv_bytes(images, ("image", "path", "sha256", "art", "lesson")),
        "manifests/provenance.csv": csv_bytes(provenance, ("image", "domain", "participant_group", "original_group", "usage", "review_specialization")),
        "manifests/annotation_manifest.csv": csv_bytes(annotation_manifest, ("image", "review", "feature", "taxonomy_version", "review_version")),
        "annotations/artwork_features.jsonl": json_lines(features),
        "annotations/practitioner_reviews.jsonl": json_lines(reviews),
        "taxonomy/feature_taxonomy.json": s.encode({"version": f.VERSION, "traditions": f.TAXONOMY}).encode(),
        "metadata/dataset_version.json": s.encode({"id": version, "schema_version": f.VERSION, "purpose": purpose,
                                                  "synthetic": bool(synthetic), "schema_only": not images}).encode(),
    })
    files["SHA256SUMS"] = "".join(f"{hashlib.sha256(data).hexdigest()}  {path}\n" for path, data in sorted(files.items())).encode()
    out = io.BytesIO()
    with ZipFile(out, "w", ZIP_DEFLATED, compresslevel=3) as archive:
        for path, value in sorted(files.items()):
            archive.writestr(path, value)
    return out.getvalue(), len(features)


@router.post("/exports")
def export(body: Export, request: Request, user=Depends(s.staff)):
    if body.artworks and not body.privacy_checked:
        raise s.invalid("Inspect the selected images and confirm that identifying content has been checked.")
    synthetic = int(s.demo_mode(request))
    version = s.identifier("dataset")
    with request.app.state.db.connect() as db:
        s.write(db)
        if not s.is_staff(db, user["id"]):
            raise s.denied()
        arts = []
        for key in sorted(set(body.artworks)):
            a = s.must(db, "SELECT * FROM research_art WHERE id=? AND synthetic=? AND expires_at>datetime('now')", (key, synthetic))
            if not eligible(db, a, body.purpose):
                raise s.denied("A selected image lacks current permission, rights, or submitted feature annotations.")
            arts.append(a)
        if sum(len(art["image"]) for art in arts) > 16 * 1024 * 1024:
            raise s.invalid("Select fewer images. The export limit is 16 MiB of image data.")
        archive, n = package(db, arts, version, body.purpose, synthetic)
        checksum = hashlib.sha256(archive).hexdigest()
        db.execute("INSERT INTO research_exports(id,actor,purpose,images,annotations,checksum,synthetic) VALUES (?,?,?,?,?,?,?)",
                   (version, user["id"], body.purpose, len(arts), n, checksum, synthetic))
        db.executemany("INSERT INTO research_export_items(export,artwork) VALUES (?,?)", [(version, a["id"]) for a in arts])
        s.audit(db, user["id"], "dataset_exported", version, purpose=body.purpose, images=len(arts))
    return Response(archive, media_type="application/zip", headers={"Content-Disposition": f'attachment; filename="{version}.zip"'})


@router.get("/exports")
def exports(request: Request, page: int = Query(1, ge=1, le=10000), _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        items = db.execute("""SELECT r.id,r.at,r.purpose,r.images,r.annotations,r.checksum,r.revoked_at,p.code AS coordinator
                             FROM research_exports r LEFT JOIN research_people p ON p.user_id=r.actor
                             WHERE synthetic=? ORDER BY r.at DESC,r.id LIMIT 30 OFFSET ?""",
                           (int(s.demo_mode(request)), (page - 1) * 30))
        return [dict(a) for a in items]


@router.get("/exports/{version}/withdrawals")
def affected(version: f.Key, request: Request, _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        export_record = s.must(db, "SELECT * FROM research_exports WHERE id=? AND synthetic=?", (version, int(s.demo_mode(request))))
        required = ("dataset", "model_development") if export_record["purpose"] == "model_development" else ("dataset",)
        items = db.execute("""SELECT e.artwork,e.withdrawn_at,a.learner,a.expires_at FROM research_export_items e
                             LEFT JOIN research_art a ON a.id=e.artwork WHERE e.export=?""", (version,))
        return {"affected_artworks": [item["artwork"] for item in items if item["withdrawn_at"] or not item["learner"] or
                not all(s.has_consent(db, item["learner"], purpose, item["artwork"]) for purpose in (*required, "artwork_review"))]}


@router.get("/audit")
def audit_history(request: Request, page: int = Query(1, ge=1, le=10000), _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        rows = db.execute("""SELECT e.id,e.at,e.kind,e.subject,e.details,p.code AS coordinator
                            FROM research_events e LEFT JOIN research_people p ON p.user_id=e.actor
                            ORDER BY e.id DESC LIMIT 30 OFFSET ?""", ((page - 1) * 30,))
        return [dict(e) | {"details": json.loads(e["details"])} for e in rows]


@router.get("/reviews/{review}/agreement")
def disagreement(review: f.Key, request: Request, _=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        item = s.must(db, """SELECT * FROM research_reviews WHERE id=? AND kind='artwork' AND synthetic=?""",
                      (review, int(s.demo_mode(request))))
        if not consented(db, item):
            raise s.missing()
        reviews = review_results(db, item["target"], item["learner"])
        ratings = defaultdict(Counter)
        for result in reviews:
            for feature in result["annotations"]:
                if feature["status"] != "not_reviewed":
                    ratings[feature["feature"]][feature["status"]] += 1
        history = [json.loads(entry["details"]) | {"at": entry["at"]} for entry in db.execute(
            """SELECT at,details FROM research_events WHERE subject=? AND kind='annotation_resolution'
               ORDER BY id DESC LIMIT 30""", (item["target"],))]
        return {"reviews": len(reviews), "ratings": ratings, "history": history}


class Resolution(f.Input):
    feature: f.Key
    disposition: Literal["unresolved", "additional_review_requested", "variation_retained", "adjudicated"]
    notes: f.Notes = Field(min_length=1)


@router.post("/reviews/{review}/agreement")
def resolve(review: f.Key, body: Resolution, request: Request, user=Depends(s.staff)):
    with request.app.state.db.connect() as db:
        s.write(db)
        item = s.must(db, """SELECT * FROM research_reviews WHERE id=? AND kind='artwork' AND synthetic=?""",
                      (review, int(s.demo_mode(request))))
        if not consented(db, item):
            raise s.missing()
        labels = {feature["status"] for result in review_results(db, item["target"], item["learner"])
                  for feature in result["annotations"] if feature["feature"] == body.feature
                  and feature["status"] != "not_reviewed"}
        if len(labels) < 2:
            raise s.conflict("A resolution requires at least two different submitted observations.")
        s.audit(db, user["id"], "annotation_resolution", item["target"], **body.model_dump())
    return {"recorded": True}
