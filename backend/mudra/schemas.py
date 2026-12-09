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
    activity_type: Literal[
        "reflection",
        "flashcard",
        "identify_quiz",
        "recall",
        "compare",
        "knowledge_quiz",
        "hasta_demo",
        "hasta_follow_along",
        "hasta_test",
    ] = "reflection"
    gesture_slug: str | None = Field(default=None, max_length=64)
    lesson_id: str | None = Field(default=None, max_length=64)
    score: int | None = Field(default=None, ge=0, le=100)
    total: int | None = Field(default=None, ge=0, le=100)


class HastaProgressRequest(BaseModel):
    gesture_slug: str = Field(min_length=1, max_length=64)
    step_index: int = Field(default=0, ge=0, le=30)
    completed_step_index: int | None = Field(default=None, ge=0, le=30)
    demo_completed: bool | None = None
    follow_along_completed: bool | None = None
    opened: bool = False


class DanceCoachRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    gesture_slug: str | None = Field(default=None, max_length=64)
    lesson_id: str | None = Field(default=None, max_length=64)
    attempt_id: str | None = Field(default=None, max_length=64)
    allow_external: bool = True
    feature: str | None = Field(default=None, max_length=40)
    current_step_index: int | None = Field(default=None, ge=0, le=30)
    current_step_id: str | None = Field(default=None, max_length=80)
    current_step_title: str | None = Field(default=None, max_length=160)
    current_instruction: str | None = Field(default=None, max_length=600)
    highlighted_fingers: list[str] = Field(default_factory=list, max_length=12)
    landmark_observations: list[str] = Field(default_factory=list, max_length=12)
