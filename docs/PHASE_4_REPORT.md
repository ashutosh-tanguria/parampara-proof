# Phase 4 engineering handoff · 8 December 2026

Phase 4 adds optional research consent, specialist review of artwork and Art Coach replies, versioned cultural corrections, feature annotations, adult educational pilots, descriptive outcomes and controlled dataset exports to the existing app. The research schema is additive. Learners can continue regular account, lesson, drawing, analysis, portfolio and Coach functionality without research consent.

## Practitioner and learner workflows

- Existing learner and craftsperson accounts can apply. Coordinators verify experience independently, approve individual traditions and suspend access. Assignments require a current approved specialization. Learners receive submitted human feedback and next-practice suggestions.
- Independent artwork assessment hides AI evidence until the reviewer submits and opens the separate audit. Drafts and submissions have version history. Additional specialists can assess the same image independently. Text observations and normalized rectangles support the four Phase 2A priority traditions. Coordinators record disagreement dispositions without overwriting the individual observations.
- Coach review shares an opted-in saved reply and its citations. The review form records usefulness, accuracy, attribution and categorized errors. Knowledge suggestions require separate moderation before keyword retrieval is refreshed. Publications preserve stable IDs and original citations. Semantic search is marked stale and disabled when configured against an older index.
- Adult pilots reuse existing lessons. Coordinators freeze the protocol and configure fixed or seeded randomized groups, with optional experience strata. Backend checks and UI gates enforce tutorial-only mode for the enrolled account. Learners upload baseline and follow-up artwork, record practice and can consent separately to a questionnaire and independent assessment.

## Evidence and data governance

- Real research database at handoff has zero enrolled participants and zero approved practitioners. In the software, the sourced knowledge and feature taxonomy start as team-curated. Actual practitioner review, pilot completion and evidence sufficiency have separate states. All test data was created in temporary test databases or the labelled local demo environment.
- Staff see completion counts, missing outcomes and paired ordinal medians by criterion and group. Perceived usefulness is reported separately. Feature QA shows observed status counts, explicit two-reviewer denominators, disagreement and kappa where defined. AI comparison is limited to the declared Warli geometric-figure mapping and eligible binary observations.
- Authorization is enforced by the API for each scoped item. Withdrawal and deletion block later access and eligible exports, with affected-item records for prior archives. Exports require current rights attestation, appropriate consent and submitted annotations. Archives omit contact info, private conversations, review free text and account identifiers. A privacy check for potentially identifying image pixels remains a human step.
- Research artwork and permissions expire after up to 180 days. Export and consent ledgers support accountability. Existing downloaded copies remain subject to the team's withdrawal and recall procedure.

## Engineering verification

See the [Phase 4 test record](TEST_REPORT.md#phase-4-engineering-verification) for runs and exclusions. Local in-process API medians across 15 requests each were 5.37 ms for the reviewer queue, 6.25 ms for draft saves, 7.26 ms for the overview dashboard and 7.70 ms for a one-image archive. These timings used isolated SQLite, one synthetic image and no model inference. They do not measure real mobile connections or larger cohorts.

The [model checksum manifest](PHASE_4_MODEL_SHA256.txt) records the same starting and final SHA-256 values for all eight protected files. The existing cached production classifier ran in regression tests. No model training, fitting, fine-tuning, embedding extraction, experimental classifier activation or model downloads took place.

## Screenshots and starting the app

- [Desktop and mobile evidence](evidence/phase-04/README.md)
- [Startup commands, coordinator provisioning, study setup and Colab export](RESEARCH_DATA_GOVERNANCE.md)
- [Practitioner and learner handbooks](PRACTITIONER_REVIEW_GUIDE.md)
- [Pilot protocol and invitation templates](EDUCATIONAL_PILOT_PROTOCOL.md)
- [Accessibility and physical validation checklist](ACCESSIBILITY_VALIDATION_CHECKLIST.md)

## Remaining validation

Institutional review, recruitment, practitioner calibration, consented beginner artwork and real annotations remain pending. Establish approved translations before enrolling participants who cannot comfortably read the current English research consent. Physical Android, tablet and assistive-technology checks remain open. Deployment and public sharing were outside this phase.

The next proposed phase is Phase 5, Multilingual Expansion, Regional Language Support, Inclusive Accessibility and Low-Bandwidth Educational Delivery. It has not started.
