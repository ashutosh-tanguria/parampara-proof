"""Experimental V4 linear head loaded strictly from exported NumPy weights (allow_pickle=False)."""
import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from backend.model_service import EXPECTED_CLASSES

V4_MODEL_ID = "clip-lr-C10-v4"
V4_ENCODER_ID = "openai/clip-vit-base-patch32"
V4_ENCODER_REVISION = "c237dc49a33fc61debc9276459120b7eac67e7ef"
# Safetensors PR snapshot c237dc49... and legacy pytorch_model.bin snapshot 3d74acf9...
# have verified bit-identical weights and identical CLIPImageProcessor parameters.
COMPATIBLE_CLIP_REVISIONS = frozenset({
    "3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268",
    V4_ENCODER_REVISION,
})
V4_DIMENSIONS = 512
EXPECTED_MEAN = (0.48145466, 0.4578275, 0.40821073)
EXPECTED_STD = (0.26862954, 0.26130258, 0.27577711)


class V4ArtifactError(ValueError):
    """Raised when V4 artifacts fail integrity, schema, or compatibility checks."""


def sha256_file(path: Path) -> str:
    """Compute streaming SHA-256 hex digest for a file."""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def stable_softmax(logits: np.ndarray) -> np.ndarray:
    """Numerically stable softmax over the last axis."""
    arr = np.asarray(logits, dtype=np.float64)
    shifted = arr - np.max(arr, axis=-1, keepdims=True)
    exp_vals = np.exp(shifted)
    return exp_vals / np.sum(exp_vals, axis=-1, keepdims=True)


def _check_preprocessing(prep: dict) -> None:
    if not isinstance(prep, dict):
        raise V4ArtifactError("V4 model_meta.json missing preprocessing object")
    if prep.get("crop_size") != {"height": 224, "width": 224}:
        raise V4ArtifactError(f"Unexpected V4 crop_size: {prep.get('crop_size')}")
    if prep.get("size") != {"shortest_edge": 224}:
        raise V4ArtifactError(f"Unexpected V4 resize shortest_edge: {prep.get('size')}")
    if not (prep.get("do_center_crop") and prep.get("do_normalize") and prep.get("do_resize")
            and prep.get("do_convert_rgb") and prep.get("do_rescale")):
        raise V4ArtifactError("Unexpected V4 preprocessing flags")
    if prep.get("resample") != 3:
        raise V4ArtifactError(f"Unexpected V4 resample mode: {prep.get('resample')}")
    mean = prep.get("image_mean") or []
    std = prep.get("image_std") or []
    if len(mean) != 3 or len(std) != 3:
        raise V4ArtifactError("Invalid V4 image_mean or image_std length")
    if not np.allclose(mean, EXPECTED_MEAN, atol=1e-6) or not np.allclose(std, EXPECTED_STD, atol=1e-6):
        raise V4ArtifactError("V4 normalization constants do not match CLIP ViT-B/32")


@dataclass(frozen=True)
class V4Metadata:
    encoder_id: str
    revision: str
    dimensions: int
    dataset_sha256: str
    status: str
    independent_test: bool
    rights_verified: bool
    production_approved: bool
    validation_n: int | None
    validation_accuracy: float | None
    macro_f1: float | None
    weakest_f1: float | None


class V4Head:
    """Experimental V4 multinomial logistic regression head over L2-normalized CLIP ViT-B/32 embeddings."""

    def __init__(self, artifact_dir: Path, *, verify_manifest_checksum: bool = True):
        self.artifact_dir = Path(artifact_dir)
        meta_path = self.artifact_dir / "model_meta.json"
        status_path = self.artifact_dir / "research_status.json"
        weights_path = self.artifact_dir / "classifier_weights.npz"
        manifest_path = self.artifact_dir / "split_manifest.csv"
        report_path = self.artifact_dir / "validation_report.json"

        for required in (meta_path, status_path, weights_path):
            if not required.is_file():
                raise V4ArtifactError(f"Missing V4 artifact: {required.name}")

        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            status = json.loads(status_path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise V4ArtifactError(f"Unreadable V4 metadata: {exc}") from exc

        if meta.get("kind") != "clip" or meta.get("encoder_id") != V4_ENCODER_ID:
            raise V4ArtifactError(f"Unsupported V4 encoder: {meta.get('encoder_id')}")
        if meta.get("revision") != V4_ENCODER_REVISION:
            raise V4ArtifactError(f"Unexpected V4 encoder revision: {meta.get('revision')}")
        if meta.get("dimension") != V4_DIMENSIONS:
            raise V4ArtifactError(f"Unexpected V4 dimension: {meta.get('dimension')}")
        if not meta.get("l2_normalized") or not meta.get("rgb_exif_transpose"):
            raise V4ArtifactError("V4 requires l2_normalized and rgb_exif_transpose embeddings")
        _check_preprocessing(meta.get("preprocessing"))

        dataset_sha = str(status.get("dataset_sha256", "")).strip()
        if len(dataset_sha) != 64:
            raise V4ArtifactError("Invalid dataset_sha256 in research_status.json")
        if verify_manifest_checksum and manifest_path.is_file():
            actual_sha = sha256_file(manifest_path)
            if actual_sha != dataset_sha:
                raise V4ArtifactError(
                    f"split_manifest.csv SHA-256 mismatch: expected {dataset_sha}, got {actual_sha}"
                )

        report = {}
        if report_path.is_file():
            try:
                report = json.loads(report_path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                report = {}

        if weights_path.stat().st_size > 256_000:
            raise V4ArtifactError("V4 classifier_weights.npz exceeds expected size")

        try:
            with np.load(weights_path, allow_pickle=False) as npz:
                if not {"W", "b", "classes"}.issubset(npz.files):
                    raise V4ArtifactError(f"Missing keys in classifier_weights.npz: {npz.files}")
                weights = np.asarray(npz["W"], dtype=np.float64)
                bias = np.asarray(npz["b"], dtype=np.float64)
                classes = [str(c) for c in npz["classes"]]
        except V4ArtifactError:
            raise
        except Exception as exc:
            raise V4ArtifactError(f"Failed loading classifier_weights.npz: {exc}") from exc

        if classes != EXPECTED_CLASSES:
            raise V4ArtifactError(f"Unexpected V4 classes {classes}; expected {EXPECTED_CLASSES}")
        if weights.shape != (len(EXPECTED_CLASSES), V4_DIMENSIONS) or bias.shape != (len(EXPECTED_CLASSES),):
            raise V4ArtifactError(f"Unexpected V4 weight shapes: W={weights.shape}, b={bias.shape}")
        if not (np.isfinite(weights).all() and np.isfinite(bias).all()):
            raise V4ArtifactError("Non-finite values in V4 weights")
        if np.abs(weights).max() > 1000 or np.abs(bias).max() > 1000:
            raise V4ArtifactError("V4 weight magnitudes exceed safety bound")

        self.W = weights
        self.b = bias
        self.classes = list(classes)
        self.meta = V4Metadata(
            encoder_id=meta["encoder_id"],
            revision=meta["revision"],
            dimensions=int(meta["dimension"]),
            dataset_sha256=dataset_sha,
            status=str(status.get("status", "experimental")),
            independent_test=bool(status.get("independent_test", False)),
            rights_verified=bool(status.get("rights_verified", False)),
            production_approved=bool(status.get("production_approved", False)),
            validation_n=report.get("n"),
            validation_accuracy=report.get("accuracy"),
            macro_f1=report.get("macro_f1"),
            weakest_f1=report.get("weakest_f1"),
        )
        self.encoder = {"model": self.meta.encoder_id, "revision": self.meta.revision, "dimensions": self.meta.dimensions}
        self.version = f"CLIP {self.meta.encoder_id} + LogisticRegression V4 (experimental)"
        self.model_version = f"{self.version} [uncalibrated]"

    def compatible_with(self, identity: dict | None) -> bool:
        """Check whether an active CLIP encoder identity matches V4 requirements."""
        if not identity:
            return False
        return (
            identity.get("model") == self.meta.encoder_id
            and identity.get("dimensions") == self.meta.dimensions
            and identity.get("revision") in COMPATIBLE_CLIP_REVISIONS
        )

    def predict_proba(self, embedding: np.ndarray) -> np.ndarray:
        """Compute class probabilities from a 512-d L2-normalized embedding via stable softmax."""
        vec = np.asarray(embedding, dtype=np.float64)
        if vec.shape != (V4_DIMENSIONS,) or not np.isfinite(vec).all():
            raise ValueError(f"Expected finite ({V4_DIMENSIONS},) embedding, got shape={vec.shape}")
        logits = vec @ self.W.T + self.b
        return stable_softmax(logits)

    def predict(self, embedding: np.ndarray) -> dict[str, float]:
        """Return rounded class probability mapping matching V1's 4-decimal dictionary format."""
        probs = self.predict_proba(embedding)
        return {cls: round(float(p), 4) for cls, p in zip(self.classes, probs)}
