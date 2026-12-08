# Production readiness

Development and test work on loopback. Staging and production require explicit HTTPS origins, trusted hosts derived from those origins, secure cookies, a unique session secret and successful loading of the approved cached CLIP revision. Production keeps commerce disabled. The application provides health and readiness endpoints, structured request logs and correlated audit events. Operations surfaces database-derived learning counts, provider attempts and sandbox reconciliation indicators.

Use the [deployment guide](DEPLOYMENT_GUIDE.md) for Compose, proxy and backup commands. A non-destructive SQLite backup and restore verified integrity, foreign keys and unchanged row counts across 15 account and research tables. Keep migrations transactional and back up the database before upgrading. Pair a consistent database backup with an access-controlled snapshot of the approved private-upload directory when retention requires those files.

Docker, real domain and TLS, proxy load testing, deployment-image auditing, host-level storage and backup alerting, production incident drills and physical assistive technology testing remain release gates. The local browser checks used Chromium desktop and an emulated mobile viewport.

## Editable operational policy drafts

Replace bracketed fields and send these sections for jurisdiction-specific legal and institutional review before use.

| Policy | Draft text to adapt |
| --- | --- |
| Terms, support and complaints | Parampara Proof is operated by [operator]. Use the platform for lawful learning and commerce. Contact [support channel] or [complaints channel] for account, order or content concerns. Publish expected response times and escalation responsibilities. |
| Privacy and retention | Explain [operator and contact], the data used for account, teaching, orders and support and the purpose of each collection. Separate optional AI and research consent. Set [retention schedule] for private practice, logs, research and backups. Explain how to export data, request deletion, withdraw consent and raise a concern. Preserve records required under [approved policy]. |
| Community and safeguarding | Respect consent, ownership and cultural context. Use reporting for harassment or unsafe content. Publish [moderation and appeals contact]. Adult groups invite named members. Membership shares display name and assigned lesson completion counts with the coordinator. |
| Creator and seller terms | Creators declare the rights to publish their content and attribute licensed material. Define payment, platform fees, settlement, taxes, publication, correction and termination in [commercial terms]. Learners retain their artwork rights. Specify any requested permission separately. |
| Copyright complaints | Ask the complainant for identity, contact details, the work, the resource location and claimed authority. Route to [rights contact]. Record decisions, notify as appropriate and support review under [approved procedure]. |
| Cancellation, delivery and refund | Publish item or service price, responsible seller, delivery scope, and the cancellation, return and refund terms before checkout. Handle refunds through [merchant process] and record reconciliation. |
| Hosted AI disclosure | Describe the optional provider, what information that request sends, purpose, privacy terms and local alternative. Do not automatically forward learner artwork, private classroom context or research records. |
| Research consent | Use the approved research protocol, scoped permissions and user-controlled withdrawal. Describe eligible adults, purpose, reviewed data, access, retention and contact for questions. Ordinary learning participation confers no research or training rights. |

[Digital Personal Data Protection Rules, 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf) · [Consumer Protection (E-Commerce) Rules, 2020](https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf)
