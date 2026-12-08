# Future vision candidate intake

The production classifier remains the repository’s existing four-class Logistic Regression head on OpenAI CLIP ViT-B/32. Its SHA-256 baseline is in [PRODUCT_MODEL_SHA256.txt](PRODUCT_MODEL_SHA256.txt). Kalamkari and pottery use written guidance. Keep evaluation of alternative candidates isolated from deployment.

`backend/vision/provider.py` defines the application inference interface used by the existing vision route. `ArtworkEvidence` in `backend/hybrid.py` is the application report boundary. The current registry keeps the historical experimental JSON review head behind an opt-in development credential. Future candidates receive a separate staging location and a manifest with model and encoder versions, revision, preprocessing, class order, supported traditions, checksum, calibration or OOD metadata if available, and explicit known limitations.

Approve a candidate in order. Verify provenance and checksums, verify preprocessing and label ordering, complete independent evaluation, run compatibility and privacy checks in staging, obtain owner approval and plan controlled rollout and rollback. Public users cannot upload executable model artifacts.

New licensed data, labelling, balancing, grouping, duplicate control, hard negatives, augmentation, representation extraction, fitting, calibration and independent beginner evaluation remain future research. Existing known domain shift and uncertainty are documented in [the model audit](ml/EXISTING_MODEL_AUDIT.md) and [error analysis](ml/ERROR_ANALYSIS.md).
