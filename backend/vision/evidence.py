"""Typed, versioned evidence for private educational reports."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

State = Literal["style_estimate", "uncertain_style", "artwork_unconfirmed", "insufficient_visibility",
                "guided_review", "assessment_unavailable"]
Kind = Literal["computed_image_property", "classification_prediction", "preliminary_feature_signal",
               "reference_similarity", "curated_educational_guidance", "experimental_observation",
               "learner_self_assessment", "practitioner_assessment", "validated_feature_observation"]


class Evidence(BaseModel):
    model_config = ConfigDict(extra="forbid")
    feature_id: str
    category: Literal["image_quality", "colour", "style", "feature", "reference", "practice"]
    observation: str
    method: str
    evidence_type: Kind
    validation_status: Literal["technically_tested", "preliminary", "experimental", "curated",
                               "self_reported", "practitioner_validated"]
    applicability: Literal["applicable", "unable_to_assess"] = "applicable"
    limitations: list[str] = Field(min_length=1)
    source_references: list[str] = Field(default_factory=list)
    related_lesson_ids: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def valid_status(self):
        allowed = {
            "computed_image_property": "technically_tested", "classification_prediction": "preliminary",
            "preliminary_feature_signal": "preliminary", "reference_similarity": "technically_tested",
            "curated_educational_guidance": "curated", "experimental_observation": "experimental",
            "learner_self_assessment": "self_reported", "validated_feature_observation": "practitioner_validated",
            "practitioner_assessment": "practitioner_validated",
        }
        if self.validation_status != allowed[self.evidence_type]:
            raise ValueError("Evidence type and validation status disagree")
        return self


class Swatch(BaseModel):
    hex: str = Field(pattern=r"^#[0-9a-f]{6}$")
    proportion: float = Field(ge=0, le=1)


class ImageQuality(BaseModel):
    width: int = Field(gt=0)
    height: int = Field(gt=0)
    mean_luminance: float = Field(ge=0, le=1)
    contrast: float = Field(ge=0, le=1)
    dark_fraction: float = Field(ge=0, le=1)
    light_fraction: float = Field(ge=0, le=1)
    sharpness: float = Field(ge=0)
    guidance: list[str]
    limited_visibility: bool


class Reference(BaseModel):
    id: str
    art_form: str
    title: str
    artist: str | None
    attribution: str
    licence: str
    licence_url: str
    source_url: str
    image_url: str
    note: str
    generated: Literal[False] = False
    related_lesson_id: str
    palette: list[Swatch]


class Guidance(BaseModel):
    exercise: str
    self_check: str
    lesson_id: str
    lesson_title: str
    based_on: list[str]


class AdvancedReport(BaseModel):
    schema_version: Literal["1.0"] = "1.0"
    policy_version: Literal["educational-1.0"] = "educational-1.0"
    state: State
    quality: ImageQuality
    palette: list[Swatch]
    palette_unlisted_proportion: float = Field(ge=0, le=1)
    evidence: list[Evidence]
    references: list[Reference]
    guidance: Guidance

    @model_validator(mode="after")
    def learner_policy(self):
        if any(item.evidence_type in {"experimental_observation", "validated_feature_observation",
                                     "practitioner_assessment", "preliminary_feature_signal"} for item in self.evidence):
            raise ValueError("The current learner report cannot publish feature-detection claims")
        if abs(sum(s.proportion for s in self.palette) + self.palette_unlisted_proportion - 1) > .004 and self.palette:
            raise ValueError("Palette proportions do not cover the displayed image")
        return self
