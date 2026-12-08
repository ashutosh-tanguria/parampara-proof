"""Thread-safe lazy CPU inference service for the V2 Bharatanatyam mudra ensemble.

Loads the two exact trained networks from Mudra_Candidate_v2.zip:
- Model A: convnext_tiny.fb_in22k_ft_in1k (convnext_tiny.pt)
- Model B: tf_efficientnetv2_s.in21k_ft_in1k (efficientnetv2_s.pt)

Preserves original FP32 weights, original 50-class order from classes.json, and exact
per-model normalization. Explicitly labels fusion as provisional research inference
until calibration weight-hash provenance is verified.
"""
from __future__ import annotations

import json
import logging
import os
import threading
import time
from dataclasses import dataclass
from pathlib import Path

import torch
from PIL import Image

from .importer import EXPECTED_WEIGHT_HASHES, safe_extract_mudra_archive, sha256_file
from .preprocessing import prepare_ensemble_inputs

log = logging.getLogger("parampara.mudra.model_service")

METADATA_DIR = Path(__file__).resolve().parent / "metadata"
CONVNEXT_ARCH = "convnext_tiny.fb_in22k_ft_in1k"
EFFNET_ARCH = "tf_efficientnetv2_s.in21k_ft_in1k"
EXPORTED_TEMPERATURE = 0.7777745361605828
EXPORTED_THRESHOLD = 0.62


@dataclass
class InferenceOutput:
    model_version: str
    fusion_method: str
    calibration_verified: bool
    predictions: list[dict]
    predicted_gesture: str
    top_raw_probability: float
    top_provisional_temperature_probability: float
    provisional_threshold: float
    abstained: bool
    models_agree: bool
    convnext_top1: str
    efficientnet_top1: str
    timings_ms: dict[str, float]


def load_static_metadata() -> dict:
    """Read version-controlled metadata snapshots (manifest, classes, calibration, split_info, verification)."""
    manifest = json.loads((METADATA_DIR / "manifest.json").read_text(encoding="utf-8"))
    classes = json.loads((METADATA_DIR / "classes.json").read_text(encoding="utf-8"))
    calibration = json.loads((METADATA_DIR / "calibration.json").read_text(encoding="utf-8"))
    split_info = json.loads((METADATA_DIR / "split_info.json").read_text(encoding="utf-8"))
    verification = json.loads((METADATA_DIR / "deployment_verification.json").read_text(encoding="utf-8"))
    mediapipe_prov = (
        json.loads((METADATA_DIR / "mediapipe_provenance.json").read_text(encoding="utf-8"))
        if (METADATA_DIR / "mediapipe_provenance.json").is_file()
        else {}
    )
    return {
        "manifest": manifest,
        "classes": classes,
        "calibration": calibration,
        "split_info": split_info,
        "verification": verification,
        "mediapipe_provenance": mediapipe_prov,
    }


class MudraModelService:
    """Lazy, thread-safe singleton service for V2 ConvNeXt-Tiny + EfficientNetV2-S mudra inference."""

    def __init__(self, archive_path: Path, runtime_dir: Path, *, enabled: bool = True):
        self.archive_path = archive_path
        self.runtime_dir = runtime_dir
        self.enabled = enabled
        self._lock = threading.Lock()
        self._state = "unloaded" if enabled else "unavailable"
        self._error: str | None = None if enabled else "Mudra model loading is disabled."
        self._convnext = None
        self._effnet = None
        self._classes: list[str] = []
        self._manifest: dict = {}
        self._verification: dict = {}
        self._init_ms: float | None = None
        self._load_metadata()

    def _load_metadata(self) -> None:
        meta = load_static_metadata()
        self._manifest = meta["manifest"]
        self._classes = list(meta["classes"])
        self._verification = meta["verification"]

    @property
    def state(self) -> str:
        return self._state

    @property
    def ready(self) -> bool:
        return self._state == "ready" and self._convnext is not None and self._effnet is not None

    @property
    def error(self) -> str | None:
        return self._error

    @property
    def classes(self) -> list[str]:
        return list(self._classes)

    def health(self) -> dict:
        weights_present = all((self.runtime_dir / f).is_file() for f in EXPECTED_WEIGHT_HASHES)
        archive_present = self.archive_path.is_file()
        return {
            "status": "ready" if self.ready else ("available_lazy" if self.enabled and (weights_present or archive_present) and self._state == "unloaded" else self._state),
            "model_state": self._state,
            "model_loaded": self.ready,
            "model_version": "mudra_v2",
            "architectures": [CONVNEXT_ARCH, EFFNET_ARCH],
            "num_classes": len(self._classes),
            "archive_present": archive_present,
            "weights_extracted": weights_present,
            "calibration_verified": bool(self._verification.get("calibration_verified", False)),
            "deployment_status": self._verification.get("deployment_status", "experimental_candidate_local_demo"),
            "init_ms": round(self._init_ms, 1) if self._init_ms is not None else None,
            "error": self._error,
        }

    def ensure_loaded(self) -> None:
        """Lazily extract (if needed), verify, and load both neural networks once."""
        if self.ready:
            return
        if not self.enabled:
            raise RuntimeError(self._error or "Mudra model is unavailable.")
        with self._lock:
            if self.ready:
                return
            self._state = "loading"
            self._error = None
            t0 = time.perf_counter()
            try:
                import timm

                # Ensure extracted weights exist and match SHA256
                weights_missing = not all((self.runtime_dir / f).is_file() for f in EXPECTED_WEIGHT_HASHES)
                if weights_missing:
                    if not self.archive_path.is_file():
                        raise FileNotFoundError(
                            "Mudra model weights are unavailable in this environment."
                        )
                    self._verification = safe_extract_mudra_archive(self.archive_path, self.runtime_dir)
                else:
                    for fname, expected_hash in EXPECTED_WEIGHT_HASHES.items():
                        actual = sha256_file(self.runtime_dir / fname)
                        if actual != expected_hash:
                            raise ValueError(f"Weight integrity check failed for {fname}.")

                classes_path = self.runtime_dir / "classes.json"
                if classes_path.is_file():
                    self._classes = json.loads(classes_path.read_text(encoding="utf-8"))
                if len(self._classes) != 50:
                    raise ValueError(f"Expected 50 mudra classes, got {len(self._classes)}.")

                threads = min(4, os.cpu_count() or 2)
                torch.set_num_threads(threads)

                convnext_sd = torch.load(
                    self.runtime_dir / "convnext_tiny.pt",
                    map_location="cpu",
                    weights_only=True,
                )
                effnet_sd = torch.load(
                    self.runtime_dir / "efficientnetv2_s.pt",
                    map_location="cpu",
                    weights_only=True,
                )

                for name, sd in (("convnext_tiny", convnext_sd), ("efficientnetv2_s", effnet_sd)):
                    if not isinstance(sd, dict):
                        raise ValueError(f"Unexpected state_dict format for {name}.")
                    for k, tensor in sd.items():
                        if isinstance(tensor, torch.Tensor) and tensor.is_floating_point() and not torch.isfinite(tensor).all():
                            raise ValueError(f"Non-finite parameter found in {name}: {k}")

                convnext = timm.create_model(CONVNEXT_ARCH, pretrained=False, num_classes=len(self._classes))
                convnext.load_state_dict(convnext_sd, strict=True)
                convnext.eval()

                effnet = timm.create_model(EFFNET_ARCH, pretrained=False, num_classes=len(self._classes))
                effnet.load_state_dict(effnet_sd, strict=True)
                effnet.eval()

                self._convnext = convnext
                self._effnet = effnet
                self._init_ms = (time.perf_counter() - t0) * 1000
                self._state = "ready"
                log.info("Mudra V2 ensemble ready in %.1f ms (threads=%d)", self._init_ms, threads)
            except Exception as exc:
                self._convnext = None
                self._effnet = None
                self._state = "unavailable"
                self._error = f"Mudra recognition model could not be loaded: {exc}"
                log.error("Mudra V2 load failed: %s", exc, exc_info=True)
                raise

    def predict(self, image: Image.Image, *, top_k: int = 3) -> InferenceOutput:
        """Run bounded CPU inference using both trained networks with separate normalization."""
        self.ensure_loaded()
        assert self._convnext is not None and self._effnet is not None

        t_prep = time.perf_counter()
        convnext_x, effnet_x, _ = prepare_ensemble_inputs(image)
        prep_ms = (time.perf_counter() - t_prep) * 1000

        with torch.inference_mode():
            t_c = time.perf_counter()
            logits_c = self._convnext(convnext_x).squeeze(0)
            convnext_ms = (time.perf_counter() - t_c) * 1000

            t_e = time.perf_counter()
            logits_e = self._effnet(effnet_x).squeeze(0)
            effnet_ms = (time.perf_counter() - t_e) * 1000

            if not (torch.isfinite(logits_c).all() and torch.isfinite(logits_e).all()):
                raise RuntimeError("Model produced non-finite logits.")

            # Provisional research fusion: equal-weight logit averaging
            fused_logits = 0.5 * (logits_c + logits_e)
            raw_probs = torch.softmax(fused_logits, dim=-1)
            # Exported temperature applied strictly as a provisional reference score (calibration_verified=False)
            prov_temp_probs = torch.softmax(fused_logits / EXPORTED_TEMPERATURE, dim=-1)

            c_probs = torch.softmax(logits_c, dim=-1)
            e_probs = torch.softmax(logits_e, dim=-1)

        c_top1 = self._classes[int(torch.argmax(c_probs).item())]
        e_top1 = self._classes[int(torch.argmax(e_probs).item())]

        k = max(1, min(top_k, len(self._classes)))
        top_vals, top_idxs = torch.topk(raw_probs, k=k)
        predictions = []
        for rank, (prob, idx_t) in enumerate(zip(top_vals.tolist(), top_idxs.tolist()), start=1):
            label = self._classes[idx_t]
            predictions.append({
                "rank": rank,
                "class_index": idx_t,
                "model_label": label,
                "raw_score": round(float(prob), 4),
                "provisional_temperature_score": round(float(prov_temp_probs[idx_t].item()), 4),
                "convnext_score": round(float(c_probs[idx_t].item()), 4),
                "efficientnet_score": round(float(e_probs[idx_t].item()), 4),
            })

        top_pred = predictions[0]
        # Honest abstention rule: abstain if raw top score is below exported threshold OR models disagree with low score
        abstained = (top_pred["raw_score"] < EXPORTED_THRESHOLD) or (c_top1 != e_top1 and top_pred["raw_score"] < 0.72)

        return InferenceOutput(
            model_version="mudra_v2",
            fusion_method="provisional_equal_logit_average",
            calibration_verified=False,
            predictions=predictions,
            predicted_gesture=top_pred["model_label"],
            top_raw_probability=top_pred["raw_score"],
            top_provisional_temperature_probability=top_pred["provisional_temperature_score"],
            provisional_threshold=EXPORTED_THRESHOLD,
            abstained=abstained,
            models_agree=(c_top1 == e_top1),
            convnext_top1=c_top1,
            efficientnet_top1=e_top1,
            timings_ms={
                "preprocess_ms": round(prep_ms, 1),
                "convnext_ms": round(convnext_ms, 1),
                "efficientnet_ms": round(effnet_ms, 1),
                "ensemble_ms": round(convnext_ms + effnet_ms, 1),
            },
        )
