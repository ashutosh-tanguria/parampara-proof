"""Legacy production plus a read-only, allowlisted review head sharing the same CLIP encoder."""
import hashlib
import hmac
import json
import logging
from pathlib import Path

import numpy as np

from backend.config import ROOT, Settings
from backend.model_service import EXPECTED_CLASSES, ModelService

from .references import ReferenceIndex

log = logging.getLogger("parampara.vision")
CANDIDATE_ID = "clip-logistic-pilot-v1"
CANDIDATE_PATH = ROOT / "ml/phase2b/candidates" / CANDIDATE_ID


class Candidate:
    def __init__(self, path: Path = CANDIDATE_PATH):
        manifest = json.loads((path / "manifest.json").read_text(encoding="utf-8"))
        raw = (path / "head.json").read_bytes()
        if (len(raw) > 128_000 or manifest["id"] != CANDIDATE_ID or manifest["version"] != "1.0.0"
                or manifest["format"] != "linear-softmax-json-v1"
                or manifest["preprocessing"] != "pillow-exif-rgb-native-hf-v1"
                or manifest["classes"] != EXPECTED_CLASSES
                or hashlib.sha256(raw).hexdigest() != manifest["sha256"]):
            raise ValueError("Research head integrity check failed")
        head = json.loads(raw)
        self.coefficients = np.asarray(head["coefficients"], dtype=np.float64)
        self.intercepts = np.asarray(head["intercepts"], dtype=np.float64)
        if (head["classes"] != EXPECTED_CLASSES or self.coefficients.shape != (4, 512)
                or self.intercepts.shape != (4,) or not np.isfinite(self.coefficients).all()
                or not np.isfinite(self.intercepts).all() or np.abs(self.coefficients).max() > 1000
                or np.abs(self.intercepts).max() > 1000):
            raise ValueError("Research head failed shape and values validation")
        self.encoder = manifest["encoder"]
        self.version = manifest["version"]

    def predict(self, vector: np.ndarray) -> dict[str, float]:
        scores = self.coefficients @ vector + self.intercepts
        values = np.exp(scores - scores.max())
        return dict(zip(EXPECTED_CLASSES, map(float, values / values.sum())))


class VisionRegistry:
    def __init__(self, settings: Settings):
        self.advanced = settings.vision_advanced_feedback
        self.review_enabled = (not settings.production and len(settings.vision_review_token) >= 24
                               and (settings.vision_model_mode == "review" or settings.vision_shadow))
        self.shadow = settings.vision_shadow and self.review_enabled
        self._token = settings.vision_review_token
        self.references = None
        self.candidate = None
        if self.advanced:
            try:
                self.references = ReferenceIndex()
            except (OSError, ValueError, TypeError, KeyError):
                log.warning("Reference index unavailable")
        if self.review_enabled:
            try:
                self.candidate = Candidate()
            except (OSError, ValueError, TypeError, KeyError):
                log.warning("Research candidate unavailable")

    def authorized(self, authorization: str) -> bool:
        expected = ("Bearer " + self._token).encode("utf-8")
        return self.review_enabled and hmac.compare_digest(authorization.encode("utf-8"), expected)

    @staticmethod
    def compatible(service: ModelService | None, identity: dict) -> bool:
        return bool(service and service.ready and service.embedding_identity() == identity)

    def status(self, service: ModelService | None, *, reviewer=False) -> dict:
        legacy = {"id": "legacy", "version": service.model_version if service else None,
                  "ready": bool(service and service.ready), "classes": EXPECTED_CLASSES,
                  "validation": "historical cross-validation", "artifact_integrity": "checked" if service and service.ready else "unavailable",
                  "runtime": "Shared CPU CLIP", "limitations": ["Four classes; estimates can be wrong for unfamiliar artwork."]}
        result = {"active": "legacy", "models": [legacy],
                  "advanced_feedback": self.advanced,
                  "reference_retrieval": bool(self.references and self.compatible(service, self.references.encoder))}
        if reviewer:
            result["mode"] = "shadow" if self.shadow else "review"
            result["models"].append({
                "id": CANDIDATE_ID, "version": self.candidate.version if self.candidate else None,
                "ready": bool(self.candidate and self.compatible(service, self.candidate.encoder)),
                "classes": EXPECTED_CLASSES, "validation": "experimental pilot",
                "artifact_integrity": "checked" if self.candidate else "unavailable",
                "runtime": "One shared, pinned CPU CLIP embedding and a JSON linear head",
                "limitations": ["No validated calibration, OOD threshold or beginner performance."],
            })
        return result
