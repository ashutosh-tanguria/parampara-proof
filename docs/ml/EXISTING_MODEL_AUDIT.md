# Existing model audit

The checked-in [historical notebook](../../ml/ParamparaProof.ipynb) contains training, cleaning and export code plus rendered outputs. The original image bytes, hashes of the 132 retained versions, model revision and durable holdout membership are missing. The notebook's visible delete lists and legacy CSV help reconstruct candidates, but the printed cleaned counts exceed the retained candidates inferred from those lists for some classes. The pinned CSV contains initial search credits. Its labels include obvious mismatches and cannot stand in for training ground truth.

## Verified inference

1. FastAPI reads the uploaded bytes, enforces byte/pixel caps and validates the image before analysis. The upload module decodes, applies EXIF rotation and converts to RGB.
2. The Transformers CLIP processor resizes the shortest edge to 224 with bicubic interpolation and center-crops to 224 square. It rescales and normalizes with CLIP channel mean `[.48145466,.4578275,.40821073]` and SD `[.26862954,.26130258,.27577711]`.
3. The ViT-B/32 projection produces a 512-float vector. The runtime L2-normalizes it and compares it to six art and eleven other text embeddings. A softmax of 100 times cosine similarity supplies an art prompt mass. A value of 0.5 is the operational threshold. The code computes the logistic probabilities before the branch, then suppresses them when the guard rejects the input.
4. The verified scikit-learn 1.6.1 joblib has coefficients 4×512, 28 solver iterations, fit intercept, L2, C=10, balanced class weights, lbfgs, tolerance 0.0001 and max_iter 3000. In order, classes are Gond, Madhubani, Pattachitra and Warli. The multinomial linear probabilities are rounded to four decimals for the API. The 0.5 style warning affects messaging and is neither a calibrated confidence nor a supported-style rejection decision.
5. Feature text vectors and statistics are frozen JSON. The historical criterion is own-group vs other-group mean similarity gap greater than 0.5 own SD. A qualifying feature below z = −0.5 against its own-class similarity distribution is reported as weak. Of the 20 features, three Warli features and Pattachitra big eyes qualify. This uses style labels as proxies, which cannot establish visual feature presence or teachability.
6. The selected lesson style drives feature checks and curated guidance. The coach can use the report and local notes. Kalamkari and pottery use guidance mode, so the four-class head remains limited to the original painting classes.

## Historical results and uncertainty

| Notebook stage | Data | Saved result |
|---|---:|---|
| Collection | 179 searches/downloads | 46 Madhubani, 52 Warli, 44 Gond, 37 Pattachitra |
| After cleaning | 132 | 30 Madhubani, 41 Warli, 33 Gond, 28 Pattachitra |
| Holdout | 27 | Accuracy 0.78, macro F1 0.77 |
| Five-fold CV | 132 | Accuracy 0.79 and class F1 Gond 0.90, Madhubani 0.49, Pattachitra 0.85, Warli 0.85 |
| Export | 132 | Head and feature statistics refit using all retained data |

The notebook uses shuffled row-stratified folds and a stratified 80/20 split with seed 42. There is no logged nested selection or calibration. Its same-data error-review instruction can introduce feedback into reported validation if followed before rerunning scores. The simple perceptual hash was exact-match and per folder. Artist leakage, source capture bias, related item photos, label errors and overlap with Phase 2A are plausible. Listing credits include photographer/uploader identities, which cannot all be used as artist labels. The shipped head was verified and reevaluated, but historical scores were recovered from saved outputs without independent reproduction. No historical joblib outside the trusted package was loaded.

See the [baseline reproduction report](BASELINE_REPRODUCTION_REPORT.md) for the new experiment and [all feature prompts reviewed](FEATURE_TAXONOMY.md).
