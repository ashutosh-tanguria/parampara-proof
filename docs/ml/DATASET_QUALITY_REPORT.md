# Dataset quality report

Dataset `commons-reconstructed-pilot-v1` was collected from Wikimedia Commons with item-level source tracking. It combines legacy inventory matches and 27 additional named candidates. The data are for an isolated pilot, with provisional visual/metadata review by the implementing assistant. No practitioner or rights-holder assessment occurred.

| Step | Images |
|---|---:|
| Candidates | 206 |
| Metadata or file-licence blocked | 7 |
| Total excluded before fetch, including blocked | 48 |
| Fetch or initial validation failures | 4 |
| Downloaded and decoded | 154 |
| Accepted for four-class benchmark | 82 |
| Additional accepted unsupported paintings | 3 |
| Rejected after image screen | 42 |
| Incorrect legacy label and retained as negative diagnostics | 13 |
| Requires practitioner review | 10 |
| Manually marked duplicate or related view | 4 |

The four fetch/validation failures comprise two HTTP 429s and two renditions under the 160 px minimum short side. Original requests were retried using the service-recommended standard thumbnail endpoints. The per-item acquired URL records which bytes succeeded. No further retries were made for the remaining blocked thumbnails. Decode checks found zero additional invalid files. The available bytes occupied 26 MB. The downloaded short side ranged from 194 to 3,096 px. One file had transparency and one had a short side under 224 px. The full quality flags are in the frozen cleaned manifest.

Of 154 downloaded files, 106 carried a Commons CC BY-SA label, 25 a CC BY label, 11 CC0 and 12 public-domain labels when counted by exact category below. File declarations require rights review before publishing assets or weights.

| Commons licence code | Count |
|---|---:|
| CC BY-SA 4.0 / 3.0 / 2.5 / 2.0 | 91 / 12 / 1 / 2 |
| CC BY 4.0 / 3.0 / 2.0 | 5 / 2 / 18 |
| CC0 / public domain | 11 / 12 |

The 82 accepted images include 18 Gond, 20 Madhubani, 17 Odisha Pattachitra and 27 Warli. Fifty-two artist/work/capture groups were used. Out of 85 accepted including the three diagnostic paintings, 80 have no artist assigned in this pilot. Unknown authorship limits artist-disjoint claims. Commons is the only collection platform. Museum catalogues, park murals, uploader sessions and gallery photos provide differing source contexts, and each explicit session stays intact as one group. Source platform holdout requires more providers.

Exact SHA-256 found zero byte-identical pairs. A 64-bit difference hash with Hamming distance ≤5 and frozen normalized CLIP cosine ≥0.96 surfaced zero candidate pairs. Human review found four known or suspected repeat views. For example, Gond `gond-043` looks like a crop of `gond-046`, and `warli-033` resembles `warli-032`. The thresholds missed these observed examples, so zero detections provides little assurance about crop-level leakage. The manual grouping additionally keeps related photo sessions together. For larger data, test pHash and crop-aware patch retrieval against a labelled duplicate challenge set.

The [annotation ledger](../../ml/datasets/annotations/pilot-review-v1.csv) records decisions. The [cleaned manifest](../../ml/datasets/manifests/pilot-cleaned-v1.json) includes dimensional checks, orientation, licence metadata and review status. The [local contact sheet](../../ml/reports/local/review.html) is generated with `python -m ml.phase2a gallery` from authorized raw bytes. Use the review CSV to record decisions by image ID. Preserve uncertain cases for practitioners and regenerate a new dataset version when any training decisions change.
