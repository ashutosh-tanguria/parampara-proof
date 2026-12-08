# Phase 1 baseline

Application version 1.1.0, React/Vite and FastAPI/SQLite. The supplied directory has no Git metadata, branch or commit identifier. A source checkpoint was saved before changes at [phase1-source.tar.gz](/home/ashutosh-tanguria/Downloads/parampara-phase1-checkpoint.j7StOc/phase1-source.tar.gz). Its SHA-256 is `4ca47b35d56480731dce87227fa38c36e5c56b7de7ed88b0d85d5e47702b69b7`. The archive excludes runtime SQLite data, uploads, local environment files, build outputs and dependency trees. Existing runtime data stayed in place. Browser verification used disposable directories and a separate port.

Python 3.12.14, Node.js 22.22.1, torch 2.8.0+cpu, Transformers 4.57.6, scikit-learn 1.6.1, NumPy 2.5.5, Pillow 13.0.0. Production loads `openai/clip-vit-base-patch32` without a revision argument. The offline cache resolved the main reference to `3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268`. A second cached revision contained only a safetensors file. The model's historical training revision remains unknown.

Intel i3-1115G4, 2 cores and 4 logical threads, 7.0 GiB RAM with 2.8–3.3 GiB observed available at inspection, and 164 GiB available disk. Intel UHD integrated graphics, a CPU PyTorch build and no CUDA. The CLIP cache occupied about 1.2 GB. Wikimedia and Hugging Face metadata endpoints were reachable. The workstation bounded inference to two CPU threads and batch size four.

## Verification

- Six historical checksums and the seven-file application manifest passed before ML experimentation. The [before and after checksum register](PRODUCTION_MODEL_CHECKSUMS.json) also records the manifest itself and the two hashed supporting inputs.
- Existing Python suite yielded 96 passes and the known Gond expected failure. Frontend typecheck, ESLint, 30 unit checks and production build passed.
- The live JSON health response reported `status=ok`, `model_loaded=true`, `model_state=ready`, all four classes and local CLIP with the frozen head.
- Twelve focused Chromium cases passed across desktop and a simulated mobile viewport. Coverage included the credited Pattachitra reference, wrong-style confidence, junk rejection, private report sharing, local chat and persisted guided lesson progress.
- Docker and Podman executables were absent. No native Windows, physical mobile, screen-reader, practitioner or live external paid-provider session was performed. Historical Chromium and Lighthouse figures retain their historical scope.

Standard startup from the repository root is `npm --prefix frontend run build` followed by `.venv/bin/python -m uvicorn backend.main:app --port 8000`. With the local cache already populated, set `HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1` for an offline run. Verify at `/api/health`. Keep the local coach configuration for the review demonstration.
