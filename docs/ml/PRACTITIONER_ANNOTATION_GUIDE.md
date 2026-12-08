# Practitioner annotation guide

Recruit and compensate practitioners with relevant lived practice and educators with experience teaching the exercise. Explain the intended use and how they can flag access, sensitivity and cultural issues. Each reviewer receives a randomly ordered, versioned batch with lesson scope and image capture context. Hide model predictions, treatment and other reviewers' assessments until initial annotation is complete.

1. Confirm consent scope and the work ID. Record attempted art form, reviewed art form, substyle and whether the image is assessable.
2. Decide applicability before presence. An optional technique can be observed or absent without implying a mistake. Use not-applicable, not-visible, uncertain and requires-expert-review when warranted. Use weak only where an exercise specifies an observable criterion.
3. Mark a visible region only when relevant. Record technique observations and difficulty severity with concrete examples. Flag cultural limitations and identify an actionable next exercise.
4. Record independent judgments in the [CSV template](../../ml/datasets/annotations/practitioner_template.csv). Use one row per reviewer–artwork–feature with blank cells for missing values. Normalized boxes align to the orientation-corrected image.
5. Preserve each response alongside structured adjudication notes. Correct factual recording errors and retain divergent valid traditions. Report per-feature raw agreement, category support and an agreement statistic such as Krippendorff's alpha with paired uncertainty where sample size supports it. Document low prevalence and abstentions.

Pilot calibration uses independent annotations on a small consented set before the main study. Exclude calibration examples from blinded outcome scoring. [Taxonomy](FEATURE_TAXONOMY.md), [feature schema](../../ml/datasets/annotations/feature_schema.json).
