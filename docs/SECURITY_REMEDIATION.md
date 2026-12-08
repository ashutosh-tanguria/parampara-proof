# Phase 9 security remediation

| Component | Baseline and change |
| --- | --- |
| Transformers | 4.57.6 returned nine reports covering six unique CVEs in pip-audit. These included CVE-2025-14929, CVE-2026-1839, CVE-2026-4372, CVE-2026-5241, CVE-2026-9856 and CVE-2026-80047. Upgrade to 5.24.1. The application uses the fixed cached CLIP revision and explicitly selects PIL preprocessing. Uploads are image inputs and never model sources. The application does not invoke Trainer, custom generation, remote model code or a user-specified repository. |
| PyTorch | The PyPI audit skipped the installed 2.8.0+cpu version string. Auditing its base version found nine advisory records. Replaced it with the tested 2.13.0 CPU build. The installed-environment scan used the corresponding base version for advisory matching. |
| Web and image stack | Raised the FastAPI floor to 0.163.2 for the upstream request-parameter fix. Set floors at the verified Pillow 13.0 and python-multipart 0.0.34. The tested runtime used FastAPI 0.165.2 and Starlette 1.10.0. Preserved scikit-learn 1.6.1 for classifier serialization compatibility. |
| App boundaries | Protected account-specific Studio, courses, classroom and activity responses with private no-store headers. Reused cookie and origin checks for writes, entitlement checks for paid bodies and retrieval, and verified webhook state transitions. Added trusted hosts, secure-cookie and explicit HTTPS origin checks for staging and production. Tightened YouTube URL parsing and added request correlation to product audit actions. |
| Remaining assurance | Python and npm scans reported zero known advisories in the tested environment. Repeat dependency and base-image scans on the deployment image. Complete independent security testing and production operational review before launch. |

[Transformers v5.24.1](https://github.com/huggingface/transformers/releases/tag/v5.24.1) · [PyTorch v2.13.0](https://github.com/pytorch/pytorch/releases/tag/v2.13.0) · [PyTorch security advisories](https://github.com/pytorch/pytorch/security/advisories) · [FastAPI security advisories](https://github.com/fastapi/fastapi/security/advisories)
