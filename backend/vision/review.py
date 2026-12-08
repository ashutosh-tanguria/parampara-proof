"""Controlled fixtures only. Reviews never use the learner upload route or its storage."""
from time import perf_counter

from backend.config import ROOT
from backend.uploads import decode_image, downscale

from .visual import assess_image, research_line_texture

FIXTURES = {
    "warli": ("sample-warli.jpg", "warli"), "gond": ("sample-gond.jpg", "gond"),
    "madhubani": ("sample-madhubani.jpg", "madhubani"), "unsupported": ("sample-kalamkari.jpg", "warli"),
    "blank": ("junk-blank.jpg", "warli"), "document": ("junk-text-document.png", "warli"),
}


def compare_fixture(name, service, registry, settings):
    start = perf_counter()
    file, art = FIXTURES[name]
    im = decode_image((ROOT / "sample_data" / file).read_bytes(), settings.max_upload_bytes, settings.max_pixels)
    size = im.size
    im = downscale(im)
    emb = service.embed(im)
    guard = service.artwork_probability(emb)
    legacy = service.analyze_embedding(emb, art, guard)
    candidate = registry.candidate if registry.candidate and registry.compatible(service, registry.candidate.encoder) else None
    scores = candidate.predict(emb) if candidate else None
    v4_scores = registry.v4.predict(emb) if registry.v4_compatible(service) else None
    v4_pred = max(v4_scores, key=v4_scores.get) if v4_scores else None
    if registry.shadow:
        return {"mode": "shadow", "fixture": name, "legacy_prediction": legacy["predicted_art_form"],
                "comparison": {
                    "candidate_ran": scores is not None,
                    "agreement": max(scores, key=scores.get) == legacy["predicted_art_form"] if scores else None,
                    "v4_ran": v4_scores is not None,
                    "v4_prediction": v4_pred,
                    "v4_agreement": v4_pred == legacy["predicted_art_form"] if v4_pred else None,
                }}
    prompts = {}
    for feature in service.knowledge.clip_kb.get(art, {}).get("features", []):
        feature_id = feature["id"]
        vector = service.text_feats.get(f"{art}/{feature_id}")
        if vector is not None:
            prompts[feature_id] = round(float(emb @ vector), 5)
    return {
        "mode": "review", "fixture": name, "legacy": {"probabilities": legacy["probabilities"],
                                                     "prediction": legacy["predicted_art_form"], "artwork_prompt": guard},
        "candidate": {"state": "research_only", "probabilities": scores, "prediction": max(scores, key=scores.get)}
        if scores else {"state": "unavailable", "probabilities": None, "prediction": None},
        "v4": {"state": "experimental", "calibration_validated": False, "probabilities": v4_scores, "prediction": v4_pred}
        if v4_scores else {"state": "unavailable", "probabilities": None, "prediction": None},
        "quality": assess_image(im, size).model_dump(),
        "experimental": {"line_texture": research_line_texture(im), "prompt_similarities": prompts},
        "timing_ms": round((perf_counter() - start) * 1000, 2),
    }
