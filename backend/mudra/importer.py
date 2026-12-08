"""Safe import, integrity verification, and provenance tracking for Mudra_Candidate_v2.zip."""
from __future__ import annotations

import hashlib
import json
import logging
import stat
import zipfile
from datetime import UTC, datetime
from pathlib import Path

log = logging.getLogger("parampara.mudra.importer")

ALLOWED_ARCHIVE_FILES: frozenset[str] = frozenset({
    "convnext_tiny.pt",
    "efficientnetv2_s.pt",
    "manifest.json",
    "classes.json",
    "calibration.json",
    "final_test.json",
    "split_info.json",
    "SHA256SUMS",
})

EXPECTED_WEIGHT_HASHES: dict[str, str] = {
    "convnext_tiny.pt": "5b37ac96de6d60cefd094498887959c56416e0f07a7f02ec98a5601ebeacf722",
    "efficientnetv2_s.pt": "12d355cfac976f937313c97221df165f3376b14f24b2a7f20787a9fc297aabb0",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_sha256sums(text: str) -> dict[str, str]:
    sums: dict[str, str] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) != 2:
            raise ValueError(f"Malformed SHA256SUMS entry: {line!r}")
        digest, name = parts
        sums[name] = digest.lower()
    return sums


def safe_extract_mudra_archive(archive_path: Path, target_dir: Path, *, force: bool = False) -> dict:
    """Safely extract Mudra_Candidate_v2.zip after validating filenames, safety, and SHA256SUMS.

    Prevents ZIP path traversal, symlinks, unexpected files, and overwriting unrelated paths.
    Never alters original metadata files; creates a separate deployment_verification.json record.
    """
    archive_path = archive_path.resolve()
    target_dir = target_dir.resolve()
    if not archive_path.is_file():
        raise FileNotFoundError(f"Mudra model archive not found: {archive_path}")

    target_dir.mkdir(parents=True, exist_ok=True)

    # Check if already extracted and verified
    verification_file = target_dir / "deployment_verification.json"
    if not force and verification_file.is_file():
        all_present = all((target_dir / name).is_file() for name in ALLOWED_ARCHIVE_FILES)
        if all_present:
            manifest = json.loads((target_dir / "manifest.json").read_text(encoding="utf-8"))
            if all(sha256_file(target_dir / f) == h for f, h in EXPECTED_WEIGHT_HASHES.items()):
                return json.loads(verification_file.read_text(encoding="utf-8"))

    with zipfile.ZipFile(archive_path, "r") as zf:
        infos = zf.infolist()
        names = [info.filename for info in infos]
        if set(names) != ALLOWED_ARCHIVE_FILES:
            unexpected = sorted(set(names) - ALLOWED_ARCHIVE_FILES)
            missing = sorted(ALLOWED_ARCHIVE_FILES - set(names))
            raise ValueError(f"Archive contents mismatch. Unexpected={unexpected}, Missing={missing}")

        for info in infos:
            # Block directories, symlinks, absolute paths, and path traversal
            if info.is_dir():
                raise ValueError(f"Unexpected directory entry in archive: {info.filename}")
            if "/" in info.filename or "\\" in info.filename or info.filename.startswith("."):
                raise ValueError(f"Unsafe archive entry path: {info.filename}")
            unix_mode = info.external_attr >> 16
            if stat.S_ISLNK(unix_mode):
                raise ValueError(f"Symlink disallowed in archive: {info.filename}")
            if unix_mode and (unix_mode & 0o111):
                raise ValueError(f"Executable file disallowed in archive: {info.filename}")

        expected_sums = parse_sha256sums(zf.read("SHA256SUMS").decode("utf-8"))
        if set(expected_sums.keys()) != (ALLOWED_ARCHIVE_FILES - {"SHA256SUMS"}):
            raise ValueError("SHA256SUMS does not cover the exact expected archive files.")

        verified_hashes: dict[str, str] = {}
        for info in infos:
            dest = (target_dir / info.filename).resolve()
            dest.relative_to(target_dir)  # belt-and-suspenders traversal guard
            data = zf.read(info.filename)
            if info.filename != "SHA256SUMS":
                actual = hashlib.sha256(data).hexdigest()
                if actual != expected_sums[info.filename]:
                    raise ValueError(
                        f"Checksum mismatch for {info.filename}: expected {expected_sums[info.filename]}, got {actual}"
                    )
                verified_hashes[info.filename] = actual
            tmp = dest.with_suffix(dest.suffix + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(dest)

    # Analyze provenance discrepancy without modifying original metadata files
    manifest = json.loads((target_dir / "manifest.json").read_text(encoding="utf-8"))
    calibration = json.loads((target_dir / "calibration.json").read_text(encoding="utf-8"))
    final_test = json.loads((target_dir / "final_test.json").read_text(encoding="utf-8"))
    classes = json.loads((target_dir / "classes.json").read_text(encoding="utf-8"))

    manifest_hashes = {m["arch"]: m["sha256"] for m in manifest.get("models", [])}
    cal_hashes = calibration.get("weights_sha256", {})
    test_hashes = final_test.get("weights_sha256", {})

    hash_parity = (
        manifest_hashes.get("convnext_tiny") == cal_hashes.get("convnext_tiny") == test_hashes.get("convnext_tiny")
        and manifest_hashes.get("efficientnetv2_s") == cal_hashes.get("efficientnetv2_s") == test_hashes.get("efficientnetv2_s")
    )

    verification = {
        "verified_at_utc": datetime.now(UTC).isoformat(),
        "archive_name": archive_path.name,
        "archive_size_bytes": archive_path.stat().st_size,
        "archive_sha256": sha256_file(archive_path),
        "sha256sums_verified": True,
        "file_hashes": verified_hashes,
        "num_classes": len(classes),
        "class_order_matches_manifest": classes == manifest.get("class_order"),
        "manifest_weight_hashes": manifest_hashes,
        "calibration_weight_hashes": cal_hashes,
        "final_test_weight_hashes": test_hashes,
        "weight_hash_parity_verified": hash_parity,
        "original_training_inference_code_found": False,
        "calibration_verified": False,
        "fusion_rule_provenance": "provisional_research_equal_logit_average",
        "deployment_status": "experimental_candidate_local_demo",
        "production_promotion_blockers": [
            "Exported weight file SHA256 hashes in manifest.json differ from weights_sha256 recorded in calibration.json and final_test.json (possible checkpoint repackaging; unverified because pre-export checkpoints are unavailable).",
            "Original training notebook/inference script was not included in the repository or archive, so ensemble fusion order (logit vs probability averaging) and exact interpolation cannot be proven identical to the historical evaluation.",
            "Historical evaluation used volunteer-proxy appearance clusters (k=10, subject_independent=false), not verified participant-independent splits.",
            "Dataset license ambiguity between original CC BY-SA 4.0 and Hugging Face mirror MIT requires rights review prior to commercial deployment.",
        ],
    }
    verification_file.write_text(json.dumps(verification, indent=2), encoding="utf-8")
    return verification
