"""Multi-domain cultural learning registry.

Supports the two active primary domains:
- visual_arts: traditional Indian painting, folk art, textile art, and pottery
- dance: Indian classical dance, starting with Bharatanatyam

Structured so future domains (e.g., classical music, textiles, Kathak) can register
cleanly without modifying core application architecture.
"""
from __future__ import annotations

from dataclasses import dataclass

from .content import CATALOGUE


@dataclass(frozen=True)
class TraditionSpec:
    slug: str
    name: str
    domain: str
    subtitle: str
    region: str
    ai_supported: bool
    ai_scope: str
    route: str


@dataclass(frozen=True)
class DomainSpec:
    id: str
    name: str
    tagline: str
    description: str
    route: str
    traditions: tuple[str, ...]
    active: bool = True


VISUAL_ARTS_TRADITIONS: tuple[str, ...] = tuple(CATALOGUE.keys())
DANCE_TRADITIONS: tuple[str, ...] = ("bharatanatyam",)
ALL_TRADITIONS: tuple[str, ...] = VISUAL_ARTS_TRADITIONS + DANCE_TRADITIONS

DOMAINS: dict[str, DomainSpec] = {
    "visual_arts": DomainSpec(
        id="visual_arts",
        name="Traditional Visual Arts",
        tagline="Folk painting, tribal art, textiles, and pottery",
        description=(
            "Study living visual traditions across India with written lessons, an interactive "
            "drawing and colouring studio, CLIP-assisted style similarity checks, and an AI Art Coach."
        ),
        route="/art-forms",
        traditions=VISUAL_ARTS_TRADITIONS,
        active=True,
    ),
    "dance": DomainSpec(
        id="dance",
        name="Classical Dance",
        tagline="Bharatanatyam mudras, cultural storytelling, and interactive gesture practice",
        description=(
            "Learn Bharatanatyam hand gestures (hastas and mudras) through structured lessons, "
            "a 50-class mudra encyclopedia, hand-localized camera and photo practice, and a grounded AI Dance Coach."
        ),
        route="/dance/bharatanatyam",
        traditions=DANCE_TRADITIONS,
        active=True,
    ),
}

TRADITIONS: dict[str, TraditionSpec] = {
    "madhubani": TraditionSpec("madhubani", "Madhubani", "visual_arts", "Vibrant stories from Bihar", "Mithila, Bihar", True, "Static painting style similarity (4 classes)", "/art-forms/madhubani"),
    "warli": TraditionSpec("warli", "Warli", "visual_arts", "Minimalist tribal art from Maharashtra", "Maharashtra & Gujarat", True, "Static painting style similarity (4 classes)", "/art-forms/warli"),
    "gond": TraditionSpec("gond", "Gond", "visual_arts", "Nature-inspired tribal art from Madhya Pradesh", "Central India", True, "Static painting style similarity (4 classes)", "/art-forms/gond"),
    "pattachitra": TraditionSpec("pattachitra", "Pattachitra", "visual_arts", "Classical narrative scroll art from Odisha", "Odisha", True, "Static painting style similarity (4 classes)", "/art-forms/pattachitra"),
    "kalamkari": TraditionSpec("kalamkari", "Kalamkari", "visual_arts", "Hand-painted textile art from Andhra Pradesh", "Andhra Pradesh & Telangana", False, "Written guidance and self-review", "/art-forms/kalamkari"),
    "pottery": TraditionSpec("pottery", "Pottery", "visual_arts", "Timeless clay craftsmanship across India", "Across India", False, "Written guidance and self-review", "/art-forms/pottery"),
    "bharatanatyam": TraditionSpec(
        "bharatanatyam",
        "Bharatanatyam",
        "dance",
        "Classical South Indian dance and codified hand-gesture vocabulary",
        "Tamil Nadu & South India",
        True,
        "Static hand gesture (mudra) recognition across 50 dataset labels; does not evaluate choreography or full-body dance",
        "/dance/bharatanatyam",
    ),
}


def domain_for_tradition(tradition: str | None) -> str:
    slug = (tradition or "").lower().strip()
    spec = TRADITIONS.get(slug)
    return spec.domain if spec else "visual_arts"


def serialize_domains() -> list[dict]:
    out = []
    for dom in DOMAINS.values():
        out.append({
            "id": dom.id,
            "name": dom.name,
            "tagline": dom.tagline,
            "description": dom.description,
            "route": dom.route,
            "active": dom.active,
            "traditions": [
                {
                    "slug": t.slug,
                    "name": t.name,
                    "domain": t.domain,
                    "subtitle": t.subtitle,
                    "region": t.region,
                    "ai_supported": t.ai_supported,
                    "ai_scope": t.ai_scope,
                    "route": t.route,
                }
                for key in dom.traditions
                if (t := TRADITIONS.get(key)) is not None
            ],
        })
    return out
