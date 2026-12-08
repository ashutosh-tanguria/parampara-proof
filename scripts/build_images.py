"""Build optimised web images from the originals in design-source/pictures/.

    python scripts/build_images.py

Writes frontend/public/assets/<group>/<slug>-<width>.{webp,jpg} (widths 480/960/1600, never upscaled),
frontend/src/assets/imageManifest.ts, and the sample images in sample_data/ (plus junk examples).
Cropping is done in CSS only (object-position from the focal point), never here.
"""
import argparse
import json
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "design-source" / "pictures"
OUT = ROOT / "frontend" / "public" / "assets"
MANIFEST = ROOT / "frontend" / "src" / "assets" / "imageManifest.ts"
SAMPLES = ROOT / "sample_data"
WIDTHS = (480, 960, 1600)
AI_CREDIT = "AI-generated illustration (team-supplied)"


def wa(suffix: str) -> str:
    return "WhatsApp Image 2026-10-26 at 10.23.%s.jpeg" % suffix


# slug -> (group, source file, alt text, focal point "x% y%")
IMAGES = {
    "studio-hero": ("hero", "phase-1/studio-hero.png", "An intricate ochre painting of lotus flowers, fish and birds with repeated patterns.", "50% 50%"),
    "pattachitra": ("art-forms", "phase-1/pattachitra.jpg", "Odisha Pattachitra depicting Lord Jagannath within detailed painted borders.", "50% 48%"),
    "warli-reference": ("gallery", "phase-1/warli.jpg", "A photographed example of Warli painting.", "50% 50%"),
    "madhubani-reference": ("gallery", "phase-1/madhubani.jpg", "A photographed example of colourful Madhubani painting in acrylic.", "50% 50%"),
    "home-hero": ("hero", wa("15 AM3"), "A hand painting a blue and orange bird in the Madhubani style on cream paper, with bowls of pigment beside it.", "62% 55%"),
    "madhubani": ("art-forms", wa("10 AM"), "A Madhubani-style painting of a peacock, fish and lotus flowers inside a patterned border.", "55% 45%"),
    "warli": ("art-forms", wa("10 AM (1)"), "A Warli-style painting in white on red-brown earth: dancers in a line, a hut, a sun, trees and a deer.", "55% 50%"),
    "gond": ("art-forms", "phase-1/gond.jpg", "Durgabai Vyam’s painting of a flowering tree with birds and two people underneath.", "50% 50%"),
    "kalamkari": ("art-forms", wa("11 AM"), "A cream textile with a peacock, an elephant and floral borders in the Kalamkari style, beside bowls of dye.", "50% 50%"),
    "pottery": ("art-forms", wa("11 AM1"), "Hands decorating a terracotta pot with painted leaf and triangle patterns, surrounded by other pots.", "68% 45%"),
    "warli-brushes": ("gallery", wa("14 AM11"), "A Warli-style painting with a row of dancers, a hut, a horse and a palm tree, with two brushes resting on it.", "45% 50%"),
    "warli-village": ("gallery", wa("18 AM7"), "A wide Warli-style village scene with a dance circle, a tree, a hut and a cow.", "50% 50%"),
    "warli-dance": ("gallery", wa("19 AM8"), "A wide Warli-style scene of dancers in a ring around a drummer.", "50% 50%"),
    "madhubani-woman-peacock": ("gallery", wa("18 AM6"), "A Madhubani-style painting of a woman holding a lotus beside a peacock, inside a red patterned border.", "45% 50%"),
    "painting-together": ("community", wa("15 AM1111111111"), "Two women painting a Warli-style artwork together at a table.", "58% 42%"),
}

# Credit data for locally published references; these files never feed the model build.
CREDITS = {
    "studio-hero": ("AI-generated editorial illustration for Parampara Proof", "", "", ""),
    "pattachitra": ("Aaronwarnerella", "https://commons.wikimedia.org/wiki/File:Pattachitra_art.jpg", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
    "gond": ("Durgabai Vyam © Sarmaya Arts Foundation", "https://commons.wikimedia.org/wiki/File:2015.2.24_Durga_Bai_Gond.jpg", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
    "warli-reference": ("Sahakol41", "https://commons.wikimedia.org/wiki/File:Warli_art_form.jpg", "CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/"),
    "madhubani-reference": ("Aaronwarnerella", "https://commons.wikimedia.org/wiki/File:Madhubani_folk_art.jpg", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
}

# slug -> (source file, art form) used as sample images for the Analyse flow and for tests
SAMPLE_SOURCES = {
    "warli": wa("14 AM11"),
    "madhubani": wa("10 AM"),
    "gond": "gond-tree-of-life.jpg",
    "kalamkari": wa("11 AM"),
    "pottery": wa("11 AM1"),
}


def load(name: str) -> Image.Image:
    im = ImageOps.exif_transpose(Image.open(SRC / name))
    return im.convert("RGB")


def save_variants(im: Image.Image, group: str, slug: str) -> list[int]:
    out_dir = OUT / group
    out_dir.mkdir(parents=True, exist_ok=True)
    widths = [w for w in WIDTHS if w < im.width] + [im.width if im.width <= WIDTHS[-1] else WIDTHS[-1]]
    widths = sorted(set(widths))
    if slug == "studio-hero":
        widths = [480, 768, 1152, im.width]
    quality = {"studio-hero": 62, "pattachitra": 70}.get(slug, 80)
    for w in widths:
        h = round(im.height * w / im.width)
        r = im if w == im.width else im.resize((w, h), Image.LANCZOS)
        r.save(out_dir / ("%s-%d.webp" % (slug, w)), "WEBP", quality=quality, method=6)  # no metadata is written
        r.save(out_dir / ("%s-%d.jpg" % (slug, w)), "JPEG", quality=quality, optimize=True, progressive=True)
    return widths


def average_colour(im: Image.Image) -> str:
    r, g, b = im.resize((1, 1), Image.BOX).getpixel((0, 0))
    return "#%02x%02x%02x" % (r, g, b)


def make_junk() -> None:
    blank = Image.new("RGB", (960, 640), (255, 255, 255))
    blank.save(SAMPLES / "junk-blank.jpg", quality=90)
    doc = Image.new("RGB", (960, 640), (255, 255, 255))
    d = ImageDraw.Draw(doc)
    font = ImageFont.load_default()
    for i in range(28):
        d.text((40, 30 + i * 20), "Invoice 2026-%03d    item description    qty 1    amount 1,250.00" % i, fill=(20, 20, 20), font=font)
    doc.save(SAMPLES / "junk-text-document.png")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh-legacy-samples", action="store_true", help="Re-render the original regression fixtures from their historical sources")
    args = parser.parse_args()
    SAMPLES.mkdir(exist_ok=True)
    entries, total = [], 0
    for slug, (group, src, alt, focal) in IMAGES.items():
        im = load(src)
        widths = save_variants(im, group, slug)
        credit, source_url, license_name, license_url = CREDITS.get(slug, (AI_CREDIT, "", "", ""))
        entries.append({
            "slug": slug, "group": group, "widths": widths, "width": im.width, "height": im.height,
            "alt": alt, "focal": focal, "color": average_colour(im), "credit": credit, "aiGenerated": not source_url,
            "sourceUrl": source_url, "license": license_name, "licenseUrl": license_url,
        })
    if args.refresh_legacy_samples:
        for art, src in SAMPLE_SOURCES.items():
            im = load(src)
            small = im.resize((960, round(im.height * 960 / im.width)), Image.LANCZOS)
            small.save(SAMPLES / ("sample-%s.jpg" % art), quality=88, optimize=True)
        make_junk()
    pub = OUT / "samples"
    pub.mkdir(parents=True, exist_ok=True)
    for f in SAMPLES.glob("sample-*.jpg"):
        if f.name != "sample-gond.jpg":  # preserve the historical fixture under sample_data only
            shutil.copy(f, pub / f.name)
    for art, slug in {"pattachitra": "pattachitra", "gond": "gond", "warli": "warli-reference", "madhubani": "madhubani-reference"}.items():
        im = load(IMAGES[slug][1])
        im.thumbnail((1000, 1250), Image.LANCZOS)
        im.save(pub / f"reference-{art}.jpg", quality=88, optimize=True)
    for f in OUT.rglob("*"):
        if f.is_file():
            total += f.stat().st_size

    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps({e["slug"]: {k: v for k, v in e.items() if k != "slug"} for e in entries}, indent=2)
    MANIFEST.write_text(
        "// Generated by scripts/build_images.py. Do not edit by hand.\n"
        "export interface ImageMeta {\n"
        "  group: string;\n  widths: number[];\n  width: number;\n  height: number;\n  alt: string;\n"
        "  focal: string;\n  color: string;\n  credit: string;\n  aiGenerated: boolean;\n  sourceUrl: string;\n  license: string;\n  licenseUrl: string;\n}\n\n"
        "export const imageManifest = %s as const satisfies Record<string, ImageMeta>;\n\n"
        "export type ImageSlug = keyof typeof imageManifest;\n" % body,
        encoding="utf-8", newline="\n",
    )
    print("built %d images, %.1f MB total in %s" % (len(entries), total / 1e6, OUT))


if __name__ == "__main__":
    main()
