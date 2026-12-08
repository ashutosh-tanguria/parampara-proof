# Feature research

There are zero practitioner-annotated presence or region labels in this phase. The legacy four-of-twenty count came from style separation. Feature precision, recall, localization and feedback validity remain unmeasured.

| Method | First falsifiable experiment |
|---|---|
| Positive and negative CLIP prompts | Compare full-image and frozen annotated crops against paired, one-attribute descriptions. Tune thresholds on only applicable validation labels. |
| Image descriptors | Estimate visible palette contrast, line orientation and repetition inside labelled regions. Control resolution, foreground crops, exposure and surface texture. Report description accuracy and abstention. |
| Lightweight multi-label head | Use independently annotated present/absent examples. Mask visibility and applicability gaps from the loss. Report per-feature metrics and weak observations separately. |
| Open-vocabulary grounding | Compare Grounding DINO and OWLv2 against blinded region annotations on figures and borders. Report detection AP/recall and missed regions by resolution and style. |
| Region-classification and retrieval | Compare full photos and crops. Use source-filtered references with verified techniques. Independent practitioners judge top-k technique relevance and reject unsafe or culturally mismatched suggestions. |

For each feature report precision, recall, F1, average precision, coverage overall and on assessable images, false positives/negatives by style and domain, and agreement. Keep annotations from different practitioners visible and document unresolved variation. Visual similarity, edge density and attention may help construct hypotheses about the image. Claims of technique and correctness require practitioner-anchored evidence. [Feature audit](FEATURE_TAXONOMY.md), [evidence contract](EVIDENCE_SCHEMA.md).
