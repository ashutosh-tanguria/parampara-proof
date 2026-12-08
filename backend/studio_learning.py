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
    item = find_project(project_id)
    index, step = find_step(item, step_id)
    words = set(re.findall(r"[^\W_]+", req.question.casefold()))
    if words & {"materials", "tools", "supplies", "सामग्री"}:
        reply = ", ".join(item["materials"]) + ". " + step["instruction"]
    elif words & {"next", "after", "अगला"}:
        reply = (item["steps"][index + 1]["instruction"] if index + 1 < len(item["steps"])
                 else step["check"] + " Add a reflection about one change you would try.")
    elif words & {"why", "context", "tradition", "culture", "क्यों"}:
        reply = item["context"]
    elif words & {"explain", "simpler", "help", "difficulty", "check", "अनुभव", "समझाएँ", "कैसे"}:
        reply = step["instruction"] + " " + step["pitfall"] + " Self-check — " + step["check"]
    else:
        reply = "I can guide you through this exercise using the published steps. " + step["instruction"]
    return {"text": reply, "source": "local", "step_title": step["title"], "references": item["sources"]}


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
