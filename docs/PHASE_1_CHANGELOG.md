# Phase 1 changes

- Redesigned the homepage around an editorial art collection, a practice studio and clear community entry points. Updated paper, forest and terracotta tokens, mobile navigation and keyboard dropdown operation.
- Replaced lesson outlines with 15 illustrated lessons across all six art forms. Added lesson detail, independent study, drawing and PNG export, practice completion, saved lessons and resume. Added account-scoped SQLite progress and browser-local guest progress.
- Updated upload validation, previews, camera capture affordance, progress, cancellation, selection and recovery. Added licensed artwork references and reworked results around comparison, feature limits and clear next actions.
- Added lesson and authorised review context, copy, retry, history, question starters, local answers with source links, basic Hindi and Hinglish matching, speech input and response playback. Added per-question consent and tested fallback for the optional provider.
- Made uploaded artwork and report access ownership-scoped. Sharing publishes only the chosen artwork and title to the community route. Fixed per-visitor post labels and made likes idempotent. Added explicit production configuration safeguards and bounded actual inference concurrency after client timeout.
- Added asset credits and reviewed display imagery. Kept the older Gond illustration as a historical regression fixture. Updated the demo startup, review walkthrough, verification evidence and known limitations.
