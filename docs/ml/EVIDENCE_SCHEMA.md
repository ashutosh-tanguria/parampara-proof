# Educational evidence contract

The [feature schema](../../ml/datasets/annotations/feature_schema.json) and [evidence schema](../../ml/datasets/annotations/evidence_schema.json) are generated from the research Pydantic models. Python validation also enforces style–feature membership, consistent applicability and status, valid normalized coordinates and an authenticated reviewer identifier for practitioner assessments. Record artwork ID, versioned method, producer type, calibration status, known limitations and optional guidance ID. The region is a normalized box over EXIF-corrected image pixels. A region must come from a practitioner assessment or a separately validated model.

An unvalidated model may log an uncertain observation with a null score, no region and an explanation. Store technique guidance and self-assessment separately from image observations and practitioner judgments. Link guidance to its source and stable ID. Separate artifact linkage and learner identity with scoped access and deletion. Display practitioner evidence using actual review attribution and permission.

The research evidence structure describes only the proposed pipeline. The running application has no dependency on it.
