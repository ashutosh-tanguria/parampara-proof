"""Build the application reference index from already published, credited assets."""
import argparse
from pathlib import Path

from backend.vision.evidence import Reference
from backend.vision.references import CATALOGUE, REFERENCE_INDEX
from backend.vision.visual import palette
from ml.phase2a.dataset import ROOT, digest, dump, read
from ml.phase2a.experiment import Encoder, open_rgb
from ml.phase2b.experiment import CONFIG

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=REFERENCE_INDEX)
    parser.add_argument("--network-weights", action="store_true")
    args = parser.parse_args()
    args.encoder, args.encoder_dir, args.device = "clip", None, "cpu"
    encoder = Encoder(args, read(CONFIG))
    rows = []
    for art, (name, title, artist, credit, source, licence, lesson, note) in CATALOGUE.items():
        path = ROOT / "frontend/public/assets/samples" / name
        image = open_rgb(path)
        reference = Reference(
            id=path.stem, art_form=art, title=title, artist=artist, attribution=credit, licence=licence,
            licence_url=("https://creativecommons.org/publicdomain/zero/1.0/" if licence == "CC0 1.0"
                         else "https://creativecommons.org/licenses/by/4.0/"),
            source_url=f"https://commons.wikimedia.org/wiki/File:{source}", image_url=f"/assets/samples/{name}",
            note=note, related_lesson_id=lesson, palette=palette(image)[0],
        )
        rows.append({"reference": reference.model_dump(), "source_asset_sha256": digest(path),
                     "vector": encoder.images([image])[0].tolist()})
    dump(args.output, {"version": 1, "encoder": encoder.spec, "rows": rows})
    print(args.output)
