"""Application-facing vision contracts used by adapters and test fixtures."""
from typing import Protocol

import numpy as np
from PIL import Image


class VisionProvider(Protocol):
    """Production and fixtures return the same educational report contract."""

    ready: bool
    model_version: str

    def analyze_image(self, image: Image.Image, art: str, note: str | None) -> dict: ...

    def embed(self, image: Image.Image) -> np.ndarray: ...

    def embedding_identity(self) -> dict: ...

    def artwork_probability(self, embedding: np.ndarray) -> float: ...

    def analyze_embedding(self, embedding: np.ndarray, art: str, artwork_probability: float,
                          note: str | None) -> dict: ...


def analyze_with_evidence(provider: VisionProvider, image: Image.Image, art: str, note: str | None, *, v4_head=None):
    """Reuse the original embedding and guard in the opt-in visual evidence path."""
    embedding = provider.embed(image)
    if v4_head is not None:
        return provider.analyze_embedding(embedding, art, provider.artwork_probability(embedding), note, v4_head=v4_head), embedding
    return provider.analyze_embedding(embedding, art, provider.artwork_probability(embedding), note), embedding
