# Phase 2B recommendation

**Choose Option E for the application. Use Option A as the reference experiment and DINOv2 as a challenger.** The 82-photo pilot and 16-photo test support a baseline workflow, but lack artist diversity, learner artwork and independent sources. Head choice changed validation and test order. A lighter checkpoint missed both test Gond images. Neither higher test accuracy for a frozen overlapping model nor a better validation score establishes an upgrade. Evaluate hybrid observations and feedback as a separate research path toward Option D.

1. **Establish rights and representation.** Partner with practitioners and permitted archives, add curricula-aligned practice images with consent, document names for artists who provide them, keep Odisha/Bengal traditions distinct and source further independent groups for Gond and Madhubani. Use the source register, data dictionary and withdrawal ledger.
2. **Freeze independent cohorts.** Pre-register allowed overlaps and compare classifiers on identical group-aware data. Reserve source-disjoint or creator-disjoint finished artwork and learner cohorts and adjudicate possible cross-site mirror copies. Collect independent OOD and difficult-input sets.
3. **Compare feasible models.** Begin with CLIP logistic and DINOv2-S frozen transfer, plus compact MobileNet or ResNet and, if compute permits, SigLIP 2 on free Colab. Use repeated grouped CV only on development data, with the same selection discipline. Record size, peak RAM and observed CPU latency. Investigate DINOv2 palette and capture dependence before larger models.
4. **Validate separate gates.** Fit calibration and any rejection thresholds on a group-separated validation set. Use worst-class F1, macro F1, risk at fixed coverage, beginner recall and false acceptance of unsupported and non-artwork inputs with confidence intervals and support. Set operating points with educators and independent negatives. Investigate similarity prototypes before a second full model.
5. **Validate learning, then request approval.** Annotate applicability and localized features with practitioners. Compare prompts, colour/shape cues and annotated regions. Score independent learner improvement and correctness using the preregistered rubric. Show curated guidance when observation evidence is missing.

## Proposed promotion gates to agree before training

- Every retained image has traceable source and permissions. All known artists, works and linked captures are partition-exclusive. Current classes have independent and adequately supported test groups, including actual consenting learner work.
- The candidate shows no meaningful loss on the weakest-class and beginner safety metrics against the baseline, under preregistered margins and a separate test cohort. Verify calibration, supported-style coverage and false acceptance targets with agreed costs.
- The target laptop has measured inference latency and RAM within agreed budgets. Retain a rollback bundle and regression checks for routes, analysis and local coaching.
- Feature claims meet practitioner-agreed precision/coverage and learner-usefulness targets. Document failures and disagreement. Get explicit user approval before changing the production classifier or exposing experimental observations.

Key risks are researcher screening bias, weak author metadata, possible rights limits, optimized but brittle confidence thresholds, and flattening living traditions into fixed visual conventions.
