# Error analysis

The test set includes 2 Gond, 4 Madhubani, 4 Odisha Pattachitra and 6 Warli images. View [confusion matrices](../../ml/reports/figures/confusion.png) and the [local error gallery](../../ml/reports/local/pilot-errors.html), which includes image source, reference label, predicted labels and probabilities. The gallery is regenerated from authorized raw files.

- Reconstructed CLIP logistic regression called the yellow `gond-050` peacock Madhubani (0.541). The DINOv2 head called it Warli (0.725). Under CLIP the other test Gond example, `gond-052`, was correct. DINOv2 called the latter Madhubani (0.631).
- Both Gond test examples have yellow-dominant backgrounds and share a photographer group. Palette, artist variation and source capture are possible explanations. The controlled transforms change some predictions but do not isolate their causes.
- Frozen production classified `commons-156711893`, an elephant Mithila reference, as Gond (0.497). The frozen style head also assigns high-confidence Gond to a historical fish plate, a bridge image and a map from its legacy credit index. This supports an overlap or labelling investigation. The historical training images are insufficient to prove membership.
- The shortlisted fixed CLIP zero-shot variants defaulted to Warli for `gond-050` and Gond for the elephant Mithila reference. The synthetic fixture `sample-gond.jpg` is predicted Madhubani, and the Madhubani demo fixture is predicted Pattachitra. Those fixtures are AI-generated illustrations and carry their intended demo labels only.
- Mixed material contexts, prints, workshops and uncertain author/style attributions were put outside the pilot. The measured scores therefore cannot estimate classification performance on these cases. Add independent data with contrasting backgrounds, close photograph duplicates, traditional and contemporary support media and actual beginner works.

Do not revise the test labels because of these predictions. Collect new validation examples for diagnosis and reserve a fresh group holdout for promotion.
