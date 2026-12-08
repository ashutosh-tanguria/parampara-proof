"""Bounded inputs and versioned educational instruments."""
import json
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, StringConstraints, model_validator

from ..content import CATALOGUE

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]
Notes = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1800)]
Key = Annotated[str, StringConstraints(pattern=r"^[a-z0-9_-]{1,80}$")]
Art = Literal["warli", "madhubani", "gond", "pattachitra", "kalamkari", "pottery"]
Purpose = Literal["pilot", "artwork_review", "coach_review", "usability", "dataset", "model_development", "public_display"]
Level = Literal["not_assessable", "not_applicable", "not_yet_demonstrated", "developing", "demonstrated"]
Scale = Literal["strongly_disagree", "disagree", "neutral", "agree", "strongly_agree", "not_applicable"]
Mode = Literal["independent", "audit"]
FeatureState = Literal["present", "absent", "partially_present", "not_applicable", "not_visible", "uncertain", "not_reviewed"]
KnowledgeStatus = Literal["reviewed_accurate", "reviewed_with_corrections", "requires_additional_context", "disputed", "deprecated"]
ErrorTag = Literal["factual_error", "cultural_oversimplification", "incorrect_art_form", "incorrect_technique",
                   "unsupported_visual_claim", "misleading_confidence", "incorrect_citation", "irrelevant_reference",
                   "poor_translation", "unhelpful_practice_recommendation", "missing_context", "other"]
VERSION = "1.0"
POLICY = "research-1.0"
SCALE_ANCHORS = {
    "not_assessable": "The available evidence cannot support an observation.",
    "not_applicable": "This criterion does not apply to this submission.",
    "not_yet_demonstrated": "The learner has yet to show the taught technique in this exercise.",
    "developing": "Parts of the taught technique are visible, with specific gaps or inconsistent execution.",
    "demonstrated": "The learner shows the taught technique clearly enough for this exercise objective.",
}
SURVEY = {
    "understanding": "The explanation was understandable.",
    "achievable": "The exercise was achievable.",
    "feedback": "AI feedback was useful.",
    "confusion": "The AI feedback contained confusing claims.",
    "references": "The reference artwork helped.",
    "next_practice": "I knew what to practise next.",
    "usability": "The workspace was difficult to use.",
}
COACH_DIMENSIONS = ("factual_accuracy", "cultural_accuracy", "relevance", "clarity", "educational_usefulness",
                    "uncertainty", "attribution", "visual_evidence", "practice", "language")
PURPOSES = {
    "pilot": "Study staff can view your assessments and activity milestones for this pilot.",
    "artwork_review": "Assigned, approved practitioners can view this artwork and exercise. Written feedback returns to you.",
    "coach_review": "An assigned practitioner can read just this saved reply and its sources. Avoid sharing replies containing personal details.",
    "usability": "Study staff can use your optional questionnaire responses in de-identified reporting.",
    "dataset": "Authorized staff can export this artwork and structured annotations for educational research when usage rights permit.",
    "model_development": "Authorized staff can export this artwork for future model development only when dataset consent and usage rights also apply.",
    "public_display": "Records your preference for possible public educational display. This workspace does not publish the artwork.",
}
FEATURES = {
    "pattern_fill_marks": "Repeated small marks used as fill within a visible shape.",
    "flowing_line_repetition": "Repeated curves or flowing lines that follow a visible contour or rhythm.",
    "animal_plant_motif": "An identifiable animal or plant shape relevant to the exercise.",
    "palette_relationship": "A visible contrast or relationship within the learner’s selected colours.",
    "parallel_border_lines": "Two or more roughly parallel lines used to define a border.",
    "regional_pattern_fill": "Repeated marks inside a section. Describe the pattern without inferring location.",
    "motif_identity": "A recognizable visual motif. Use the learner’s stated context when naming it.",
    "line_and_palette_relationship": "How outlines and adjacent colour areas interact.",
    "figure_eye_shape": "The visible construction of the eye in a figure, when drawn at sufficient scale.",
    "defined_outline_segments": "Visible contour segments defining a figure or motif.",
    "decorative_border": "Motifs or repeated marks within a deliberately outlined border.",
    "narrative_panels": "Visually distinguished sections that appear to organize the depicted scene.",
    "visible_palette": "Colours visible in the submitted image, allowing for lighting and capture variation.",
    "geometric_figure_construction": "A human figure assembled from geometric components as taught in the exercise.",
    "linework": "Visible lines connecting or outlining the forms relevant to the exercise.",
    "group_arrangement": "Multiple figures positioned as a group within the exercise.",
    "circular_arrangement": "Elements positioned along an approximately circular path.",
    "foreground_background_contrast": "Visible tonal or colour separation between the figure and its immediate background.",
}
PHASE2A = json.loads(Path(__file__).with_name("phase2a_features.json").read_text())
assert set(FEATURES) == {key for keys in PHASE2A.values() for key in keys}
TAXONOMY = {
    art: {key: {
        "definition": FEATURES[key],
        "applicability": "Use when the assigned exercise calls for this feature and the relevant area is visible.",
        "instruction": "Record what you can observe and use optional normalized image rectangles. Mark ambiguity explicitly.",
        "limitations": "Regional, community and individual styles vary. This observation cannot certify authenticity.",
        "review_status": "team_curated",
    } for key in keys} for art, keys in PHASE2A.items()
}
ART_CRITERIA = {
    "warli": "Construct the geometric forms used in the assigned exercise and connect them into the planned figure or scene.",
    "madhubani": "Apply the outline, fill or border pattern selected in the assigned exercise.",
    "gond": "Use the repeated marks or flowing contour selected in the assigned exercise.",
    "pattachitra": "Build the defined outline, border or panel arrangement chosen in the assigned exercise.",
    "kalamkari": "Practise the outline or motif sequence taught in the assigned exercise.",
    "pottery": "Show the clay form or surface technique selected in the assigned exercise, as documented in the photograph.",
}
assert set(ART_CRITERIA) == set(CATALOGUE)


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Consent(Input):
    purpose: Purpose
    scope: Key
    version: Literal["1.0"] = VERSION
    granted: bool


class Practitioner(Input):
    name: Short
    traditions: list[Art] = Field(min_length=1, max_length=6)
    experience: Notes = Field(min_length=1)
    biography: Notes
    languages: list[Short] = Field(min_length=1, max_length=8)
    portfolio: HttpUrl | None = None
    availability: Short
    agreed: Literal[True]


class Verification(Input):
    status: Literal["under_review", "approved", "rejected", "suspended"]
    traditions: list[Art] = Field(default_factory=list, max_length=6)
    notes: Notes = Field(min_length=1)


class Artwork(Input):
    agreed: Literal[True]
    analysis_id: Key
    lesson: Key
    objective: Short
    rights: bool = False
    domain: Literal["beginner_practice", "finished_artwork"] = "beginner_practice"
    original_group: Key | None = None


class ReviewRequest(Input):
    artwork: Key


class CoachShare(Input):
    thread: Key
    turn: Key
    art: Art
    agreed: Literal[True]


class Assign(Input):
    practitioner: Key
    priority: int = Field(default=0, ge=0, le=2)


class Region(Input):
    x_min: float = Field(ge=0, le=1)
    y_min: float = Field(ge=0, le=1)
    x_max: float = Field(ge=0, le=1)
    y_max: float = Field(ge=0, le=1)

    @model_validator(mode="after")
    def ordered(self):
        if self.x_min >= self.x_max or self.y_min >= self.y_max:
            raise ValueError("Region must have positive area")
        return self


class Annotation(Input):
    feature: Key
    status: FeatureState
    applicability: Literal["applicable", "optional", "not_applicable", "uncertain"]
    regions: list[Region] = Field(default_factory=list, max_length=5)
    confidence: Literal["low", "medium", "high"] | None = None
    notes: Notes = ""

    @model_validator(mode="after")
    def coherent(self):
        if (self.applicability == "not_applicable") != (self.status == "not_applicable"):
            raise ValueError("Applicability and status disagree")
        if self.status in {"present", "absent", "partially_present"} and self.applicability not in {"applicable", "optional"}:
            raise ValueError("Visible observations require an applicability decision")
        if self.regions and self.status not in {"present", "partially_present"}:
            raise ValueError("A rectangle must identify an observed feature")
        return self


class Review(Input):
    mode: Mode = "independent"
    action: Literal["draft", "submit", "request_context", "decline"]
    expected_version: int = Field(ge=0)
    assessability: Literal["assessable", "unable_to_assess", "additional_context_required"] = "assessable"
    strengths: Notes = ""
    improvements: Notes = ""
    cultural_notes: Notes = ""
    next_practice: Notes = ""
    agreement: Notes = ""
    disagreement: Notes = ""
    ai_unassessable: Notes = ""
    rubric: dict[Key, Level] = Field(default_factory=dict, max_length=12)
    taxonomy_version: Literal["1.0"] = VERSION
    annotations: list[Annotation] = Field(default_factory=list, max_length=20)
    knowledge_status: KnowledgeStatus | None = None
    correction: Notes = ""
    reference: HttpUrl | None = None
    coach: dict[Key, Literal["sound", "needs_correction", "not_assessable"]] = Field(default_factory=dict, max_length=10)
    errors: list[ErrorTag] = Field(default_factory=list, max_length=12)
    notes: Notes = ""


class Study(Input):
    title: Short
    lesson: Key
    protocol_version: Short
    objective: Short
    primary: Key
    rubric: dict[Key, Notes] = Field(min_length=1, max_length=12)
    survey: dict[Key, Short] = Field(default_factory=lambda: SURVEY.copy(), max_length=12)
    assignment: Literal["randomized", "manual"] = "randomized"
    stratify: bool = False
    synthetic: bool = False

    @model_validator(mode="after")
    def primary_in_rubric(self):
        if self.primary not in self.rubric or not all(self.rubric.values()):
            raise ValueError("The primary criterion needs an anchored rubric")
        return self


class Enrollment(Input):
    adult: Literal[True]
    experience: Literal["none", "some", "regular"]
    consent: Literal[True]


class Allocation(Input):
    arm: Literal["tutorial_only", "ai_assisted"] | None = None


class Assessment(Input):
    artwork: Key
    self_assessment: Notes = Field(min_length=1)
    difficulties: Notes = ""
    survey: dict[Key, Scale] = Field(default_factory=dict, max_length=12)
    comments: Notes = ""
