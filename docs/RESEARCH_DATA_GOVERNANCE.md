# Research data governance and coordinator guide

## Local setup

From the checkout root, build the existing frontend, then start the app with cached production weights. The offline variables prohibit model downloads.

```bash
npm --prefix frontend ci
npm --prefix frontend run build
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1
export SESSION_SECRET="$(openssl rand -hex 32)"
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Use an already installed Python environment containing `requirements.txt` (replace `.venv/bin/python` with its interpreter if needed). Use the same data directory for the app and CLI. Store a stable, unique secret in the deployment's secret storage. Production uses HTTPS and secure cookies. Open `http://127.0.0.1:8000/research` locally. See `/docs` for authenticated API operations under the research tags.

## Coordinator handbook

1. Have the coordinator create their own existing learner or craftsperson account. From the server console run `.venv/bin/python -m scripts.research_staff grant <existing-login>`. Use `revoke` to remove access. Ordinary accounts cannot grant access. The existing craftsperson role confers no research privileges.
2. In **Coordinator workspace → Practitioners**, review real supporting evidence, choose the approved subset of traditions and record an internal decision. A coordinator cannot approve their own application. Suspend or remove access when appropriate.
3. In **Studies**, create a study using the approved protocol version, lesson, primary criterion, rubric and allocation method. Use one line per rubric criterion such as `technique=Connect the geometric shapes in the assigned figure`. Confirm the frozen design, then open enrollment. The adult learner enrolls and grants pilot consent personally. Assign the eligible consenting account from the study's participant list.
4. In **Reviews**, choose the scoped request and an approved specialist. For a second opinion choose an independent reviewer. Examine differences and record a disposition with rationale. Request a further review through assignment when needed. Keep variation and disagreements in the source record. Moderate submitted knowledge corrections separately from reviewer authorship. A publication refreshes keyword retrieval and disables semantic search for the modified library. Frozen source files remain intact.
5. Review status counts and denominators. Survey ratings and rubric outcomes answer different questions. Zero available observations is insufficient evidence. Record recruitment and deviations in the approved restricted study log. Use actual human validation claims only where you hold the supporting evidence.
6. Use **Exports** to choose the purpose, inspect eligible artwork for identifying content and download a bounded archive. Use **Audit** and export history for verification, assignments, moderation and withdrawal follow-up.

## Access, retention and withdrawal

| Scope | Who can access and what it permits |
| --- | --- |
| Pilot | Learner and authorized staff can access milestones and assessments under the pilot scope. Dashboard displays de-identified counts, and staff see participant codes for assignment. |
| Artwork review | The assigned approved specialist for that tradition can see only the selected artwork and exercise. Feedback returns to its owner. Opening AI audit follows independent submission. |
| Coach review | An assigned approved specialist sees only the selected reply and its source evidence. The private thread stays under the original account. Deleting the thread blocks access and clears associated review responses. |
| Usability | The optional questionnaire is collected with separate permission. Withdrawal removes its responses, including optional comments, from current research reporting. |
| Dataset and model development | Each archive is purpose-scoped. Model development requires both dataset and model-development permission, active artwork-review authorization, rights attestation, provenance and eligible submitted annotations. |
| Public display | Records a future-use permission for the specified item. No publishing workflow is enabled under this consent. |

Consent is versioned and scoped to an explicit study, artwork or saved answer. Research records are pseudonymous, with random codes. SQLite still links records to the account internally. The policy retains available research artwork and consent grants for up to 180 days. Periodic cleanup removes expired copies, associated private review payloads and expired pilot submissions. Private analysis keeps its existing expiry behavior. Deleting the original analysis removes any research copy created from it.

Withdrawal immediately denies new assigned access and blocks subsequent eligible exports. It also removes private review payloads within the scope being withdrawn. Export history retains version, checksum, item codes and withdrawal timestamps for recall follow-up. Already downloaded copies cannot be remotely removed. Consent and lifecycle events remain for accountability. Operate the database and backups under the approved institutional retention schedule and access controls. A backup restore must preserve or replay later withdrawals before resuming research. Free-text internal verification notes should avoid unrelated personal information.

## Archive and Colab handoff

- Archives contain metadata, image and annotation manifests, taxonomy, JPEG images, dataset card and SHA-256 file hashes. Up to 30 selected images and 16 MiB of JPEG input are accepted per request. The response archive is held in memory for that bounded request, with no server-side downloadable file.
- Before use, unzip to a private location, verify `SHA256SUMS` with `sha256sum -c SHA256SUMS`, and check the latest affected-item list with the coordinator. Honor the dataset card's purpose and redistribution restrictions.
- Images are re-encoded to remove capture metadata. Always inspect image pixels for identifying material. Review notes, private conversations, account IDs, names and contact information are omitted. Preserve `participant_group` and `original_group` when splitting. Learners can link repeat photographs when adding a copy and identical encoded images are grouped automatically.
- Preserve annotation versions and disagreement. Treat uncertain, not applicable, partially present and not visible as distinct states. Do not automatically convert these states to binary negatives.
- No eligible items produces an empty candidate list and a schema-only export. The isolated demo marks both its UI and archives as synthetic. Do not combine a synthetic archive with a research cohort.

## Demo isolation

Use a fresh database and uploads directory on a local staging server. Set `PP_RESEARCH_DEMO=1` only for that process. Use test accounts and authorized bundled sample artwork. The test suite supplies no real participant evidence. API tests use temporary databases even when exercising the actual-mode eligibility rules. The browser demo requires `PP_RESEARCH_E2E_DATA` to identify its separate database directory.
