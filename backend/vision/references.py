"""Reference catalogue drawn from the previously published and credited display assets."""
import json
from pathlib import Path

import numpy as np

from .evidence import Reference

REFERENCE_INDEX = Path(__file__).with_name("reference_index.json")
CATALOGUE = {
    "warli": ("reference-warli.jpg", "Warli painting on a wall", None, "Sahakol41",
              "Warli_art_form.jpg", "CC0 1.0", "l-3",
              "Compare how the light silhouettes stay readable against the wall."),
    "madhubani": ("reference-madhubani.jpg", "Modern Madhubani painting", None, "Aaronwarnerella",
                  "Madhubani_folk_art.jpg", "CC BY 4.0", "madhubani-border",
                  "Look at how the outlines and neighbouring colours divide the image."),
    "gond": ("reference-gond.jpg", "Flowering tree with birds and figures", "Durgabai Vyam",
             "Durgabai Vyam © Sarmaya Arts Foundation", "2015.2.24_Durga_Bai_Gond.jpg", "CC BY 4.0", "gond-patterns",
             "Follow the repeated marks inside a single leaf or bird shape."),
    "pattachitra": ("reference-pattachitra.jpg", "Odisha Pattachitra of Lord Jagannath", None, "Aaronwarnerella",
                    "Pattachitra_art.jpg", "CC BY 4.0", "pattachitra-lines",
                    "Compare how changes in line weight divide the main forms and the border."),
}


class ReferenceIndex:
    def __init__(self, path: Path = REFERENCE_INDEX):
        data = json.loads(path.read_text(encoding="utf-8"))
        if data["version"] != 1:
            raise ValueError("Unsupported reference index version")
        self.encoder = data["encoder"]
        self.rows = [Reference.model_validate(row["reference"]) for row in data["rows"]]
        self.vectors = np.asarray([row["vector"] for row in data["rows"]], dtype=np.float32)
        if (self.vectors.shape != (len(self.rows), 512) or not np.isfinite(self.vectors).all()
                or not np.allclose(np.linalg.norm(self.vectors, axis=1), 1, atol=1e-5)
                or len({r.id for r in self.rows}) != len(self.rows)):
            raise ValueError("Invalid reference index")

    def matches(self, embedding: np.ndarray, art: str, limit: int = 3) -> list[Reference]:
        order = np.argsort(-(self.vectors @ embedding), kind="stable")
        references, seen = [], []
        for i in order:
            r, v = self.rows[i], self.vectors[i]
            if r.art_form == art and all(r.source_url != other.source_url and float(v @ vector) < .985
                                        for other, vector in seen):
                references.append(r)
                seen.append((r, v))
        return references[:limit]
