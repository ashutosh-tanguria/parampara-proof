# Phase 1 known limitations

- The frozen classifier was trained on 132 cleaned images. The reported evaluations are historical. The legacy Gond illustration is still an expected failure and Madhubani remains weak. Real reference trials can also produce a different class. See [Model card](MODEL_CARD.md).
- Lessons are original introductory studies with institutional references. Practitioner review and independent learner validation remain open. The catalogue has illustrated written lessons and no commissioned videos. Seeded artisan tutorial records are visibly labelled as previews.
- The Hindi option translates key navigation, upload, results and learning controls. Lesson prose, most supporting status text, and local coach answers are English. Hindi speech recognition depends on the browser and device. Actual microphone permission, Hindi recognition quality and voice playback require device testing.
- Analyses and community posts are bounded, in-memory records suited to a single-process demo. The default upload lifetime is 24 hours, and restart or eviction can shorten report availability. Artwork history is local to the browser. Signed-in lesson progress is stored in SQLite. Guest history does not transfer to another account or device.
- Drawing supports simple strokes, undo, redo, clearing, PNG download and the study upload handoff. It needs a pointing device. The parallel paper workflow supports keyboard-operated upload. The uploader includes preview zoom and pan through scroll; crop and artistic transformations are outside Phase 1.
- Optional provider tests use a mock. This phase did not validate provider billing, moderation, multi-worker hosting, physical phones, screen readers, real learning outcomes, or public deployment. Docker and PowerShell coverage is listed in the test report.
- The reference photos are educational examples. The historical full split of training and holdout files is unavailable. Some newly shipped display references are in the collection credits and cannot be treated as an independent evaluation set.


## Phase 3 coach

The cultural summaries and relevance judgments are team-curated. Practitioner review and representative beginner artwork are still pending. Hindi and Hinglish support covers common questions. Detailed lessons and source material remain primarily English. Live provider use, physical-device voice input and full screen-reader review still need validation. See [Phase 3 verification](PHASE_3_PROGRESS.md).
