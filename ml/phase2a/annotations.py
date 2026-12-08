"""Validation of research annotations and auditable educational evidence."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .dataset import ROOT, read

TAXONOMY = read(ROOT / "ml/datasets/annotations/feature_taxonomy.json")
Status = Literal["present", "absent", "weak", "not_applicable", "not_visible", "uncertain",
                 "requires_expert_review", "not_reviewed"]
Applicability = Literal["applicable", "optional", "not_applicable", "uncertain"]


class Region(BaseModel):
    model_config = ConfigDict(extra="forbid")
    x_min: float = Field(ge=0, le=1)
    y_min: float = Field(ge=0, le=1)
    x_max: float = Field(ge=0, le=1)
    y_max: float = Field(ge=0, le=1)

    @model_validator(mode="after")
    def ordered(self):
        if self.x_min >= self.x_max or self.y_min >= self.y_max:
            raise ValueError("Region must have positive width and height")
        return self


class FeatureObservation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    art_form: Literal["gond", "madhubani", "pattachitra", "warli"]
    feature_id: str
    status: Status = "not_reviewed"
    applicability: Applicability = "uncertain"
    regions: list[Region] = Field(default_factory=list)
    comment: str = ""

    @model_validator(mode="after")
    def valid_status(self):
        if self.feature_id not in TAXONOMY[self.art_form]:
            raise ValueError("Unknown feature for the selected style")
        if (self.applicability == "not_applicable") != (self.status == "not_applicable"):
            raise ValueError("Applicability and status disagree")
        if self.status in {"present", "absent", "weak"} and self.applicability not in {"applicable", "optional"}:
            raise ValueError("Visible observations require an applicability decision")
        if self.status not in {"present", "weak"} and self.regions:
            raise ValueError("Region evidence requires a localized observed feature")
        return self


class Evidence(FeatureObservation):
    artwork_id: str = Field(min_length=1)
    producer_type: Literal["model_observation", "practitioner_assessment"]
    method: str = Field(min_length=1)
    method_version: str = Field(min_length=1)
    calibration_status: Literal["not_validated", "validation_only", "validated", "not_applicable"]
    score: float | None = Field(default=None, ge=0, le=1)
    educational_guidance_id: str | None = None
    limitations: list[str] = Field(min_length=1)
    reviewer_id: str | None = None

    @model_validator(mode="after")
    def valid_evidence(self):
        if self.score is not None and (self.producer_type != "model_observation"
                                       or self.calibration_status not in {"validation_only", "validated"}
                                       or self.status not in {"present", "absent", "weak"}):
            raise ValueError("Observation does not support a quantitative score")
        if self.producer_type == "practitioner_assessment" and not self.reviewer_id:
            raise ValueError("Practitioner evidence requires a reviewer ID")
        if self.producer_type == "model_observation" and self.regions and self.calibration_status != "validated":
            raise ValueError("Experimental region claims require independent validation")
        return self
