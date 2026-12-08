"""Download the bundled model's CLIP dependency into the configured Hugging Face cache."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


def main() -> None:
    from backend.config import load_settings
    from backend.model_service import CLIP_REVISION

    settings = load_settings()
    # The Hugging Face cache settings are read when these libraries are imported.
    from transformers import CLIPModel, CLIPProcessor

    name = json.loads((settings.model_dir / "model_meta.json").read_text(encoding="utf-8"))["clip_model"]
    print("Downloading", name, flush=True)
    CLIPModel.from_pretrained(name, revision=CLIP_REVISION)
    CLIPProcessor.from_pretrained(name, revision=CLIP_REVISION, backend="pil")
    print("Done. Set HF_HUB_OFFLINE=1 to run without network access.")


if __name__ == "__main__":
    main()
