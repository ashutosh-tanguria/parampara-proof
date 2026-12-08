"""Exact letterbox and per-model tensor preprocessing for the V2 mudra ensemble.

Preserves aspect ratio with grey (127, 127, 127) letterbox padding to 256x256 and applies
separate per-architecture normalization as specified in manifest.json:
- ConvNeXt-Tiny: mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]
- EfficientNetV2-S: mean=[0.5, 0.5, 0.5], std=[0.5, 0.5, 0.5]
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import torch
from PIL import Image

INPUT_SIZE = 256
LETTERBOX_GRAY = 127

CONVNEXT_MEAN = (0.485, 0.456, 0.406)
CONVNEXT_STD = (0.229, 0.224, 0.225)
EFFNET_MEAN = (0.5, 0.5, 0.5)
EFFNET_STD = (0.5, 0.5, 0.5)


@dataclass(frozen=True)
class CropBox:
    """Normalized [0.0, 1.0] crop coordinates."""
    x: float
    y: float
    w: float
    h: float

    def clamp(self) -> CropBox:
        x = max(0.0, min(0.98, float(self.x)))
        y = max(0.0, min(0.98, float(self.y)))
        w = max(0.02, min(1.0 - x, float(self.w)))
        h = max(0.02, min(1.0 - y, float(self.h)))
        return CropBox(x=round(x, 4), y=round(y, 4), w=round(w, 4), h=round(h, 4))

    def to_pixels(self, width: int, height: int) -> tuple[int, int, int, int]:
        c = self.clamp()
        x1 = max(0, min(width - 1, int(round(c.x * width))))
        y1 = max(0, min(height - 1, int(round(c.y * height))))
        x2 = max(x1 + 1, min(width, int(round((c.x + c.w) * width))))
        y2 = max(y1 + 1, min(height, int(round((c.y + c.h) * height))))
        return x1, y1, x2, y2

    def to_dict(self) -> dict[str, float]:
        c = self.clamp()
        return {"x": c.x, "y": c.y, "w": c.w, "h": c.h}


def apply_crop(image: Image.Image, box: CropBox) -> Image.Image:
    """Crop an RGB image using normalized coordinates without stretching or mirroring."""
    rgb = image.convert("RGB")
    x1, y1, x2, y2 = box.to_pixels(*rgb.size)
    return rgb.crop((x1, y1, x2, y2))


def letterbox_rgb(
    image: Image.Image,
    target_size: int = INPUT_SIZE,
    gray: int = LETTERBOX_GRAY,
) -> Image.Image:
    """Resize preserving aspect ratio and pad to target_size x target_size with grey (127)."""
    rgb = image.convert("RGB")
    w, h = rgb.size
    if w <= 0 or h <= 0:
        raise ValueError("Image has invalid dimensions.")
    scale = min(target_size / w, target_size / h)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    resized = rgb.resize((new_w, new_h), Image.Resampling.BILINEAR)
    canvas = Image.new("RGB", (target_size, target_size), (gray, gray, gray))
    offset_x = (target_size - new_w) // 2
    offset_y = (target_size - new_h) // 2
    canvas.paste(resized, (offset_x, offset_y))
    return canvas


def image_to_normalized_tensor(
    letterboxed: Image.Image,
    mean: tuple[float, float, float],
    std: tuple[float, float, float],
) -> torch.Tensor:
    """Convert a 256x256 RGB PIL image into a (1, 3, 256, 256) float32 tensor with model-specific normalization."""
    arr = np.asarray(letterboxed, dtype=np.float32) / 255.0  # H x W x 3 in [0, 1]
    mean_arr = np.asarray(mean, dtype=np.float32).reshape(1, 1, 3)
    std_arr = np.asarray(std, dtype=np.float32).reshape(1, 1, 3)
    norm = (arr - mean_arr) / std_arr
    chw = np.transpose(norm, (2, 0, 1))
    return torch.from_numpy(np.ascontiguousarray(chw)).unsqueeze(0)


def prepare_ensemble_inputs(image: Image.Image) -> tuple[torch.Tensor, torch.Tensor, Image.Image]:
    """Produce separate normalized tensors for ConvNeXt-Tiny and EfficientNetV2-S from the exact letterbox."""
    lb = letterbox_rgb(image, target_size=INPUT_SIZE, gray=LETTERBOX_GRAY)
    convnext_tensor = image_to_normalized_tensor(lb, CONVNEXT_MEAN, CONVNEXT_STD)
    effnet_tensor = image_to_normalized_tensor(lb, EFFNET_MEAN, EFFNET_STD)
    return convnext_tensor, effnet_tensor, lb
