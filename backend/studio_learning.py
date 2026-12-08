"""Public studio curriculum and private practice progress."""
import re

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field

from . import auth
from .errors import AppError
from .research import store as research
from .studio_projects import PROJECT_BY_ID, PROJECTS

router = APIRouter(prefix="/api/guided-projects", tags=["guided projects"])


def find_project(project_id):
    item = PROJECT_BY_ID.get(project_id)
    if item is None:
        raise AppError(404, "project_not_found", "This guided project is unavailable.")
    return item


def find_step(item, step_id):
    for index, step in enumerate(item["steps"]):
        if step["id"] == step_id:
            return index, step
    raise AppError(404, "step_not_found", "This project step is unavailable.")


@router.get("")
def catalogue():
    return {"projects": PROJECTS}


@router.get("/{project_id}/progress")
def progress(project_id: str, request: Request, user=Depends(auth.require_user)):
    item = find_project(project_id)
    with request.app.state.db.connect() as conn:
        rows = conn.execute("""SELECT step_id,done,note FROM guided_project_steps
                            WHERE user_id=? AND project_id=? AND project_version=?""",
                            (user["id"], project_id, item["version"]))
        return {row["step_id"]: {"done": bool(row["done"]), "note": row["note"]} for row in rows}


class StepUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    done: bool | None = None
    note: str | None = Field(default=None, max_length=1000)


@router.patch("/{project_id}/progress/{step_id}")
def update_step(project_id: str, step_id: str, update: StepUpdate, request: Request,
                user=Depends(auth.require_user)):
    item = find_project(project_id)
    find_step(item, step_id)
    if update.done is None and update.note is None:
        raise AppError(400, "empty_update", "Supply a note or change this step's completion.")
    note = auth.clean(update.note, 1000) if update.note is not None else None
    with request.app.state.db.connect() as conn:
        row = conn.execute("""INSERT INTO guided_project_steps
             (user_id,project_id,project_version,step_id,done,note)
             VALUES (?,?,?,?,COALESCE(?,0),COALESCE(?,'')) ON CONFLICT
             (user_id,project_id,project_version,step_id) DO UPDATE SET
             done=COALESCE(?,done), note=COALESCE(?,note), updated_at=datetime('now')
             RETURNING done,note""",
            (user["id"], project_id, item["version"], step_id, update.done, note, update.done, note)).fetchone()
        return {"done": bool(row["done"]), "note": row["note"]}


@router.delete("/{project_id}/progress", status_code=204)
def clear_progress(project_id: str, request: Request, user=Depends(auth.require_user)):
    find_project(project_id)
    with request.app.state.db.connect() as conn:
        conn.execute("DELETE FROM guided_project_steps WHERE user_id=? AND project_id=?", (user["id"], project_id))


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=1, max_length=300)


@router.post("/{project_id}/steps/{step_id}/coach")
def step_coach(project_id: str, step_id: str, req: Question, request: Request):
    auth._check_origin(request)
    research.require_ai_access(request)
    request.app.state.coach_rate_limit(request)
    item = find_project(project_id)
    index, step = find_step(item, step_id)
    words = set(re.findall(r"[^\W_]+", req.question.casefold()))
    language = "hi" if re.search(r"[\u0900-\u097f]", req.question) else "en"
    next_step = item["steps"][index + 1] if index + 1 < len(item["steps"]) else None
    if words & {"materials", "tools", "supplies", "colours", "colors", "colour", "color", "सामग्री", "रंग"}:
        intent_label = "recommended materials and colours"
        reply = ", ".join(item["materials"]) + ". " + step["instruction"]
    elif words & {"next", "after", "अगला"}:
        intent_label = "what to draw next"
        reply = (next_step["instruction"] if next_step
                 else step["check"] + " Add a reflection about one change you would try.")
    elif words & {"why", "context", "tradition", "culture", "meaning", "pattern", "क्यों"}:
        intent_label = "cultural context and why this pattern is used"
        reply = item["context"] + " " + step["instruction"]
    elif words & {"easier", "simpler", "simple", "beginner", "practice", "improve", "आसान", "अभ्यास"}:
        intent_label = "an easier beginner practice variation and step-by-step guidance"
        reply = step["instruction"] + " " + step["pitfall"] + " Self-check — " + step["check"]
    elif words & {"explain", "help", "difficulty", "check", "part", "fill", "draw", "अनुभव", "समझाएँ", "कैसे"}:
        intent_label = "step-by-step drawing guidance"
        reply = step["instruction"] + " " + step["pitfall"] + " Self-check — " + step["check"]
    else:
        intent_label = "step-by-step exercise guidance"
        reply = "I can guide you through this exercise using the published steps. " + step["instruction"]
    source = "local"
    if request.app.state.settings.coach_provider != "local":
        step_notes = [
            f"Art tradition: {item['art_form'].capitalize()}. Project: {item['title']} (Step {index + 1} of {len(item['steps'])}: {step['title']}).",
            f"Materials: {', '.join(item['materials'])}.",
            f"Step guidance: {reply}",
            f"Common pitfall: {step['pitfall']}",
            f"Self-check: {step['check']}",
        ]
        if next_step:
            step_notes.append(f"Next step ({next_step['title']}): {next_step['instruction']}")
        allowed = {f"{project_id}-{step_id}"}
        kb_index = research.refresh_knowledge(request.app)
        for hit in kb_index.search(f"{item['title']} {step['title']}", art=item["art_form"], limit=1):
            step_notes.append(f"Background note ({hit.document.title}): {hit.document.content[:350]}")
            allowed.add(hit.document.document_id)
        rewritten = request.app.state.coach_gateway.rewrite(
            f"Help a beginner with {intent_label} for the public exercise {item['title']}, step {step['title']}.",
            "\n".join(step_notes), allowed, consent=True, language=language,
        )
        source = "external" if rewritten else "local_fallback"
        reply = rewritten or reply
    return {"text": reply, "source": source, "step_title": step["title"], "references": item["sources"]}


@router.get("/offline-assets")
def offline_assets(request: Request):
    import json

    manifest_path = request.app.state.settings.dist_dir / ".vite/manifest.json"
    if not manifest_path.is_file():
        raise AppError(404, "offline_unavailable", "Build the frontend to make the public studio available offline.")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    files = {"/favicon.svg"}
    pending = ["index.html", "src/pages/InteractiveStudioPage.tsx"]
    seen = set()
    while pending:
        key = pending.pop()
        if key in seen:
            continue
        seen.add(key)
        item = manifest.get(key)
        if not item:
            raise AppError(404, "offline_unavailable", "The public studio build manifest is incomplete.")
        files.update("/" + path for path in [item["file"], *item.get("css", [])])
        pending.extend(item.get("imports", []))
    return {"assets": sorted(files)}
