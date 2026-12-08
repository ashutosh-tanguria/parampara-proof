# Image inventory · Phase 1

`frontend/src/assets/imageManifest.ts` stores sizes, focal points, descriptive alternatives and published credits. `scripts/build_images.py` builds responsive WebP and JPEG variants from `design-source/pictures/`. It preserves historical test fixtures by default.

| Group | Used in | Notes |
| --- | --- | --- |
| Hero | Home | `studio-hero` is an explicitly labelled generated Mithila-inspired study. Source and compact output widths are recorded in the manifest. The previous team hero is retained for the historical design. |
| Art forms | Home, Explore, detail, analysis selection | Four legacy illustrations and two licensed examples for Gond and Pattachitra. Important edges are retained in reference views. |
| Gallery | Art-form detail, lesson references, analysis and community | Local licensed Warli and Madhubani examples, plus labelled team illustrations. |
| Samples | Upload | Classroom demo illustrations for four forms, four licensed artwork trial files and a legacy Gond regression fixture under `sample_data/`. |
| Lessons | Lesson detail and practice | Six original sectional diagrams with textual alternatives. |
| Community and portfolio | Local demo | Sample assets and explicit user sharing. Private images fail closed and show a useful fallback if expired. |
| Artisan and marketplace | Demo pages | Seeded illustrative listing images, optional profile submissions and labelled empty-video states. |
| Mockups | Design-source only | Several supplied images have UI fragments, invented marks or play buttons baked in. They remain reference material only. |
| Verification | `docs/screenshots/` | Phase 1 baseline and current evidence are in separately dated folders. Root screenshots are from the earlier prototype. |

See [Asset credits](ASSET_CREDITS.md) for sources and licensing, and [Asset gaps](ASSET_GAPS.md) for unresolved work.
