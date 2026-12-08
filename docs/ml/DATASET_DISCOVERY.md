# Dataset discovery

The starting inventory is the 179-row checked-in Commons credit list. The notebook's visible deletions serve as conservative exclusions. Additional named file candidates come from Commons categories and item pages. The collector obtains current imageinfo metadata and stable item links, then saves source SHA-1 and the fetched bytes' own SHA-256. The resulting pilot is a new version. A legacy training-source match is enough to make frozen production evaluation overlap-prone.

| Source | Access and decision |
|---|---|
| Wikimedia Commons | Item-level metadata and downloads available for many files. Used after rights screening. Search hits include signs, photographs of exhibitions, people, unrelated names and captures of the same work. [Imageinfo API](https://www.mediawiki.org/wiki/API:Imageinfo) |
| FolkTalent | Paper and institutional poster available. Images, annotations, trained weights, code and dataset rights could not be verified as public. Excluded. [Paper](https://arxiv.org/abs/2405.08776), [IIIT poster](https://cdn.iiit.ac.in/cdn/rndshowcase.iiit.ac.in/tto2024/TTO_website_data/PDF/50.pdf) |
| TIAPD | Retrieval paper describes a Pinterest-source dataset. No redistributable per-image records established. Excluded. [Data availability](https://www.nature.com/articles/s40494-025-01918-1#data-availability) |
| Indian Painting Dataset, anjalig117 | Public folder tree visibly includes Gond, Madhubani and Warli. Per-item provenance and rights were not established. Excluded. [Repository](https://github.com/anjalig117/indian_painting_dataset) |
| Met Open Access | CC0 applies to marked object images. Candidate for independent historical artwork and negatives. No suitable balanced four-style set found in this pass. [Open Access](https://www.metmuseum.org/hubs/open-access) |
| Cleveland Museum of Art | Artwork API and object IDs enable front/back grouping. Check the relevant individual rightsholder and CC0 flag before ingestion. Future acquisition. [Open Access](https://www.clevelandart.org/open-access) |
| Smithsonian Open Access | Search for marked CC0 assets and retain Smithsonian object IDs. Partner or restricted works require exclusion. No pilot bytes ingested. [Open Access](https://www.si.edu/openaccess) |
| Indian Office of Development Commissioner (Handicrafts) | Primary taxonomy and technique context. No blanket image reuse clearance established. [Official craft categories](https://www.handicrafts.nic.in/CmsUpload/06522024115205Approved%20Handicrafts%20Craft%20category.pdf) |
| Artists and learners | Proposed permission-based collection with compensation, community review and separate usage choices. No data acquired. [Collection protocol](BEGINNER_DOMAIN_SHIFT.md) |

Mithila includes multiple painting and drawing practices, including line-led and colour-led forms. Warli wall works, paper works and contemporary public commissions carry differing contexts. Separate contemporary Gond paper work from wall-derived references where possible, and capture named artists and geographical lineage where documented. Keep Bengal Patua narrative scroll traditions distinct from Odisha Pattachitra in the pilot. Ambiguous regions, printed reproductions, ritual restrictions and uncertain mixed styles belong in the review queue. Use Kalamkari, Phad, Pichwai, Pithora, Saura, Cheriyal, Kalighat and Tanjore as separately sourced candidate domains. Pottery needs its own craft taxonomy and assessability criteria.

The aspirational 150–300 images per class is a collection target. Distinct artists, works, source contexts and rights take priority over image count.
