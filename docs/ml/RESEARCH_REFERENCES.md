# Research references

| Primary work | Evaluation and use |
|---|---|
| Hada, Singh and Vemuri (2024), [FolkTalent](https://arxiv.org/abs/2405.08776) | Twelve-class CNN ensemble and multi-label tagging. See literature review for splits, metrics and availability. Dataset licence unverified. |
| Garg et al., [TIAPD image retrieval study](https://doi.org/10.1038/s40494-025-01918-1), 2025 | Fused visual features with retrieval similarity on TIAPD. Pinterest origin limits use. See publisher author credits and code-on-request statement. |
| García and Vogiatzis (2018), [How to Read Paintings](https://arxiv.org/abs/1810.09617) | Image-text retrieval on SemArt curator descriptions. Ranking metrics motivate retrieval tests. Its museum setting differs from unfinished learner practice. |
| Radford et al. (2021), [CLIP](https://arxiv.org/abs/2103.00020) | Contrastive image-text training and zero-shot transfer across 30+ vision datasets. Published ViT-B/32 model, [OpenAI repository](https://github.com/openai/CLIP) and [checkpoint card](https://huggingface.co/openai/clip-vit-base-patch32). |
| Ilharco et al. (2021 onward), [OpenCLIP](https://github.com/mlfoundations/open_clip) | Public reproducibility code and training-specific checkpoints. Check the individual checkpoint card and dataset conditions before selection. |
| Zhai et al. (2023), [SigLIP](https://arxiv.org/abs/2303.15343) | Pairwise sigmoid objective, zero-shot evaluation under a range of batch sizes. [Base card](https://huggingface.co/google/siglip-base-patch16-224). |
| Tschannen et al. (2025), [SigLIP 2](https://arxiv.org/abs/2502.14786) | Multilingual retrieval, zero-shot transfer, region and dense tasks. [Apache-2.0 base checkpoint](https://huggingface.co/google/siglip2-base-patch16-224). |
| Oquab et al. (2023), [DINOv2](https://arxiv.org/abs/2304.07193) | Self-supervised frozen classifications and dense transfer. [Apache-2.0 ViT-S/14 checkpoint](https://huggingface.co/facebook/dinov2-small). |
| Siméoni et al. (2025), [DINOv3](https://arxiv.org/abs/2508.10104) | Image and dense evaluations across multiple backbone sizes. Inspect custom [code and weights terms](https://github.com/facebookresearch/dinov3) before access or redistribution. |
| Guo et al. (2017), [On Calibration](https://arxiv.org/abs/1706.04599) | Temperature scaling and reliability from confidence bins. Calibration transfers poorly across uncontrolled domain shifts. |
| Hendrycks and Gimpel (2017), [OOD baseline](https://arxiv.org/abs/1610.02136) | Maximum softmax probability as a baseline on diverse prediction tasks. Ranking alone yields no operating threshold. |
| Liu et al. (2020), [Energy OOD](https://arxiv.org/abs/2010.03759) | ID/OOD separation using raw logit energy. Use a comparable trained head and independent negatives. |
| Minderer et al. (2022), [OWL-ViT](https://arxiv.org/abs/2205.06230), and Liu et al. (2024), [Grounding DINO](https://arxiv.org/abs/2303.05499) | Open-vocabulary box detection on standard benchmarks. Require folk-art motif region labels and OOD abstention. |
| Kirillov et al. (2023), [Segment Anything](https://arxiv.org/abs/2304.02643) | Interactive and zero-shot masks. Mask correctness and semantic correctness require separate evaluation. |
| Gebru et al. (2021), [Datasheets for Datasets](https://arxiv.org/abs/1803.09010) | Document motivation, collection, composition, use, distribution and maintenance. Adapt consent and cultural governance with practitioners. |

Paper text, model weights, annotation files and individual images can have separate terms. Reported model paper results refer to each paper's task and data.
