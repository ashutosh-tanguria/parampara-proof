"""Typed Pydantic request/response schemas for Bharatanatyam dance and mudra APIs."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class SaveMudraRequest(BaseModel):
    saved: bool | None = None
    studied: bool | None = None


class DanceLessonProgressRequest(BaseModel):
    saved: bool | None = None
    completed: bool | None = None
    practised: bool | None = None
    viewed: bool = False
    quiz_correct: int | None = Field(default=None, ge=0, le=50)
    quiz_total: int | None = Field(default=None, ge=0, le=50)


class SavePracticeRequest(BaseModel):
    attempt_id: str | None = Field(default=None, max_length=64)
    reflection: str = Field(default="", max_length=1500)
    activity_type: Literal["reflection", "flashcard", "identify_quiz", "recall", "compare", "knowledge_quiz"] = "reflection"
    gesture_slug: str | None = Field(default=None, max_length=64)
    lesson_id: str | None = Field(default=None, max_length=64)
    score: int | None = Field(default=None, ge=0, le=100)
    total: int | None = Field(default=None, ge=0, le=100)


class DanceCoachRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    gesture_slug: str | None = Field(default=None, max_length=64)
    lesson_id: str | None = Field(default=None, max_length=64)
    attempt_id: str | None = Field(default=None, max_length=64)
    allow_external: bool = True
