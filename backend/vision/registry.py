"""Legacy production plus optional experimental V4 and token-gated review heads sharing one CLIP encoder."""
import hashlib
import hmac
import json
import logging
from pathlib import Path

import numpy as np

from backend.config import ROOT, Settings
from backend.model_service import EXPECTED_CLASSES, ModelService

from .references import ReferenceIndex
from .v4 import V4_MODEL_ID, V4ArtifactError, V4Head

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
        self.production = settings.production
        self.mode = "legacy" if settings.production else settings.vision_model_mode
        self.advanced = settings.vision_advanced_feedback
        self.review_enabled = (not settings.production and len(settings.vision_review_token) >= 24
                               and (self.mode in {"auto", "review", "v4_experimental", "v4_compare"} or settings.vision_shadow))
        self.shadow = settings.vision_shadow and self.review_enabled
        self._token = settings.vision_review_token
        self.references = None
        self.candidate = None
        self.v4: V4Head | None = None
        self.v4_error: str | None = None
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
        if not self.production and (self.mode in {"auto", "v4_experimental", "v4_compare", "review"} or settings.vision_shadow):
            try:
                self.v4 = V4Head(settings.v4_artifact_dir)
            except (OSError, ValueError, TypeError, KeyError, V4ArtifactError) as exc:
                self.v4_error = str(exc)
                log.warning("V4 experimental head unavailable (%s); falling back to legacy", exc)

    def authorized(self, authorization: str) -> bool:
        expected = ("Bearer " + self._token).encode("utf-8")
        return self.review_enabled and hmac.compare_digest(authorization.encode("utf-8"), expected)

    @staticmethod
    def compatible(service: ModelService | None, identity: dict) -> bool:
        return bool(service and service.ready and service.embedding_identity() == identity)

    def v4_compatible(self, service: ModelService | None) -> bool:
        return bool(service and service.ready and self.v4 and self.v4.compatible_with(service.embedding_identity()))

    def v4_experimental_active(self, service: ModelService | None) -> bool:
        return not self.production and self.mode in {"auto", "v4_experimental"} and self.v4_compatible(service)

    def v4_compare_active(self) -> bool:
        return not self.production and self.mode == "v4_compare"

    def active_v4(self, service: ModelService | None) -> V4Head | None:
        return self.v4 if self.v4_experimental_active(service) else None

    def active_model_id(self, service: ModelService | None) -> str:
        return "v4_experimental" if self.v4_experimental_active(service) else "legacy"

    def compare_embedding(self, embedding: np.ndarray, target: str, legacy_report: dict,
                          art_prob: float, service: ModelService | None) -> dict:
        """Compare V1 (legacy) and V4 predictions on one shared embedding without loading a second encoder."""
        legacy_block = {
            "model_id": "legacy",
            "model_version": legacy_report["model_version"],
            "predicted_art_form": legacy_report["predicted_art_form"],
            "probabilities": legacy_report["probabilities"],
            "style_match_score": legacy_report["style_match_score"],
        }
        if not self.v4 or not self.v4_compatible(service):
            reason = self.v4_error or ("Shared CLIP encoder unavailable or incompatible" if service else "Model not loaded")
            v4_block: dict = {"available": False, "model_id": V4_MODEL_ID, "reason": reason}
            agreement = None
        elif not legacy_report.get("looks_like_artwork", True):
            v4_block = {
                "available": True,
                "model_id": V4_MODEL_ID,
                "status": self.v4.meta.status,
                "calibration_validated": False,
                "predicted_art_form": None,
                "probabilities": {},
                "style_match_score": 0.0,
                "dataset_sha256": self.v4.meta.dataset_sha256,
                "limitations": ["Artwork guard blocked style output for non-artwork image."],
            }
            agreement = None
        else:
            v4_probs = self.v4.predict(embedding)
            v4_top = max(v4_probs, key=v4_probs.get)
            v4_block = {
                "available": True,
                "model_id": V4_MODEL_ID,
                "model_version": self.v4.model_version,
                "status": self.v4.meta.status,
                "calibration_validated": False,
                "independent_test": self.v4.meta.independent_test,
                "rights_verified": self.v4.meta.rights_verified,
                "production_approved": self.v4.meta.production_approved,
                "predicted_art_form": v4_top,
                "probabilities": v4_probs,
                "style_match_score": round(v4_probs.get(target, 0.0), 4),
                "dataset_sha256": self.v4.meta.dataset_sha256,
                "limitations": [
                    "Internal 101-image validation split only; not an independent test.",
                    "Calibration, rights verification, and out-of-distribution validation remain pending.",
                ],
            }
            agreement = v4_top == legacy_report["predicted_art_form"]
        return {
            "mode": "v4_compare",
            "looks_like_artwork": bool(legacy_report.get("looks_like_artwork", True)),
            "artwork_probability": round(float(art_prob), 4),
            "agreement": agreement,
            "legacy": legacy_block,
            "v4": v4_block,
        }

    def status(self, service: ModelService | None, *, reviewer=False) -> dict:
        legacy = {"id": "legacy", "version": service.model_version if service else None,
                  "ready": bool(service and service.ready), "classes": EXPECTED_CLASSES,
                  "validation": "historical cross-validation", "artifact_integrity": "checked" if service and service.ready else "unavailable",
                  "runtime": "Shared CPU CLIP", "limitations": ["Four classes; estimates can be wrong for unfamiliar artwork."]}
        active = self.active_model_id(service)
        result: dict = {
            "active": active,
            "models": [legacy],
            "advanced_feedback": self.advanced,
            "reference_retrieval": bool(self.references and self.compatible(service, self.references.encoder)),
        }
        include_v4 = reviewer or (not self.production and self.mode in {"auto", "v4_experimental", "v4_compare"} and self.v4 is not None)
        if include_v4:
            v4_ready = self.v4_compatible(service)
            result["models"].append({
                "id": V4_MODEL_ID,
                "version": self.v4.model_version if self.v4 else None,
                "ready": v4_ready,
                "classes": EXPECTED_CLASSES,
                "status": self.v4.meta.status if self.v4 else "unavailable",
                "validation": "internal 101-image validation split (not an independent test)",
                "independent_test": self.v4.meta.independent_test if self.v4 else False,
                "rights_verified": self.v4.meta.rights_verified if self.v4 else False,
                "production_approved": self.v4.meta.production_approved if self.v4 else False,
                "dataset_sha256": self.v4.meta.dataset_sha256 if self.v4 else None,
                "artifact_integrity": "checked" if self.v4 else "unavailable",
                "runtime": "Shared CPU CLIP + NumPy LogisticRegression (allow_pickle=False)",
                "limitations": [
                    "Calibration, artwork rights verification, and out-of-distribution validation remain pending.",
                    "Not approved for production promotion without independent evaluation and owner approval.",
                ],
                **({"error": self.v4_error} if self.v4_error and not self.v4 else {}),
            })
        if reviewer:
            result["mode"] = "shadow" if self.shadow else self.mode
            result["models"].append({
                "id": CANDIDATE_ID, "version": self.candidate.version if self.candidate else None,
                "ready": bool(self.candidate and self.compatible(service, self.candidate.encoder)),
                "classes": EXPECTED_CLASSES, "validation": "experimental pilot",
                "artifact_integrity": "checked" if self.candidate else "unavailable",
                "runtime": "One shared, pinned CPU CLIP embedding and a JSON linear head",
                "limitations": ["No validated calibration, OOD threshold or beginner performance."],
            })
        return result
