# Baseline reproduction report

The original notebook and printed outputs were recovered in the existing repository. The exact 132 image inputs and the historical membership lists are incomplete. Recovered 79% five-fold accuracy and 78% holdout accuracy remain historical. See the [forensic audit](EXISTING_MODEL_AUDIT.md).

We evaluated the trusted frozen production head using the cached CLIP revision on the new grouped test split. It classified 15/16 as expected (macro F1 .914). Legacy sources overlap the acquisition list, and this result is overlap-prone. The new CLIP plus C=10 balanced logistic head trained on 48 inputs also classified 15/16 as expected (macro F1 .889). It made a different error. The two heads do not share the same known training set.

Fixed CLIP prompts classified 14/16 for the class-name, descriptive and ensemble variants, each achieving .820 test macro F1. These variants produced the same test labels. They differed on validation, with macro F1 .778, .689 and .719, respectively. The prompt texts used Odisha scope and generic style descriptions. This evaluates a fixed prompt baseline on the pilot rather than identifying which language will transfer.

The [CLIP results](../../ml/experiments/pilot-clip-v1/results.json) include train, validation and test metrics, probabilities, confusion matrices, head parameters and encoder file identities. Existing fixture regressions reproduce the wrong Gond prediction, wrong Madhubani top-1 on its synthetic illustration, Warli success and blank/text rejection. Those fixture outcomes exercise production behavior under known constraints.
