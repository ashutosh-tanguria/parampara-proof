"""Run the isolated Phase 2A collection and evaluation workflow."""
import argparse
from collections import Counter
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field, field_validator

from . import dataset as d

HOME = d.ROOT / "ml"
MANIFESTS = HOME / "datasets/manifests"
CONFIG = HOME / "configs/pilot.json"


class EncoderConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model: str
    revision: str = Field(pattern=r"^[a-f0-9]{40}$")
    dimensions: int = Field(gt=0)


class Config(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dataset_version: str = Field(min_length=1)
    split_version: str = Field(min_length=1)
    seed: int = Field(ge=0, lt=2**32 - 32)
    folds: int = Field(ge=3, le=10)
    threads: int = Field(ge=1, le=8)
    batch_size: int = Field(ge=1, le=16)
    encoders: dict[str, EncoderConfig]
    prompts: dict[str, list[str]]

    @field_validator("prompts")
    @classmethod
    def check_prompts(cls, value):
        if set(value) != set(d.CLASSES) or any(len(v) < 2 or any(not p.strip() for p in v) for v in value.values()):
            raise ValueError("Provide a class-name and descriptive prompt for every class")
        return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("step", choices=("discover", "download", "restore", "clean", "gallery", "split", "check",
                                         "neighbors", "benchmark", "diagnostics"))
    parser.add_argument("--config", type=Path, default=CONFIG)
    parser.add_argument("--discovery", type=Path, default=MANIFESTS / "commons-discovery-v1.json")
    parser.add_argument("--acquisition", type=Path, default=MANIFESTS / "commons-acquisition-v1.json")
    parser.add_argument("--raw", type=Path, default=HOME / "datasets/raw/commons-v1")
    parser.add_argument("--review", type=Path, default=HOME / "datasets/annotations/pilot-review-v1.csv")
    parser.add_argument("--cleaned", type=Path, default=MANIFESTS / "pilot-cleaned-v1.json")
    parser.add_argument("--split", type=Path, default=HOME / "datasets/splits/pilot-grouped-v1.json")
    parser.add_argument("--encoder", choices=("clip", "dinov2", "siglip2"), default="clip")
    parser.add_argument("--encoder-dir", type=Path)
    parser.add_argument("--device", choices=("cpu", "cuda"), default="cpu")
    parser.add_argument("--network-weights", action="store_true")
    parser.add_argument("--limit", type=int, default=160)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    config = Config.model_validate(d.read(args.config)).model_dump()
    output = args.output
    if args.step == "discover":
        from .commons import discover
        records = discover(args.discovery)
        print(Counter(r["collection_status"] for r in records))
    elif args.step in {"download", "restore"}:
        from .commons import download
        if args.limit < 1:
            parser.error("--limit must be positive")
        if args.step == "restore":
            if output is None or output.resolve() == args.acquisition.resolve():
                parser.error("restore requires --output pointing to a separate status manifest")
            download(d.read(args.acquisition), output, args.raw, args.limit, restore=True)
            status = Counter(r["download_status"] for r in d.read(output))
            print(status)
            if status["failed"] or status["queued"]:
                raise SystemExit(1)
        else:
            download(d.read(args.discovery), args.acquisition, args.raw, args.limit)
            print(Counter(r["download_status"] for r in d.read(args.acquisition)))
    elif args.step == "clean":
        rows, rejected, pairs = d.clean(d.read(args.acquisition), args.raw, args.review)
        d.dump(args.cleaned, {"dataset_version": config["dataset_version"], "rows": rows,
                              "rejected": rejected, "near_pairs": pairs})
        print(Counter(r["review_status"] for r in rows), len(rejected), "invalid", len(pairs), "near pairs")
    else:
        clean = d.read(args.cleaned)
        if clean["dataset_version"] != config["dataset_version"]:
            raise ValueError("Cleaned dataset version differs from configuration")
        rows, pairs = clean["rows"], clean["near_pairs"]
        if args.step == "gallery":
            d.gallery(rows, pairs, args.raw, output or HOME / "reports/local/review.html")
        elif args.step == "split":
            split = d.make_split(rows, pairs, config)
            if args.split.exists() and d.read(args.split) != split:
                raise ValueError("Existing frozen split differs. Create a new split version and path.")
            d.dump(args.split, split)
            print(Counter((r["split"], r["art_form"]) for r in split["rows"]))
        elif args.step == "neighbors":
            from .experiment import neighbors
            destination = output or HOME / "reports/local/embedding-neighbors.json"
            neighbors(rows, args, config, destination)
        else:
            split = d.read(args.split)
            if (split["dataset_version"], split["split_version"]) != (config["dataset_version"], config["split_version"]):
                raise ValueError("Split version differs from configuration")
            d.check_split(split, rows, pairs)
            if args.step == "benchmark":
                from .experiment import benchmark
                benchmark(args, config, split, output or HOME / f"experiments/pilot-{args.encoder}")
            elif args.step == "diagnostics":
                from .experiment import diagnostics
                diagnostics(args, config, split, rows, output or HOME / "reports/pilot-diagnostics.json")
            else:
                print("Split verified", len(split["rows"]))


if __name__ == "__main__":
    main()
