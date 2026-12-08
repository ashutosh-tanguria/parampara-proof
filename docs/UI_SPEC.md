# Interface specification · Phase 1

Parampara Proof uses a warm paper ground, forest ink, a madder action colour and ochre dividing lines. Playfair Display gives headings an editorial rhythm. Plus Jakarta Sans is used for navigation, controls and body copy. The palette, borders and focus states live in Tailwind and `frontend/src/index.css`. Buttons, cards, notices, skeletons, tabs and menus reuse the existing UI components.

- Home leads with two clear actions, a credited or labelled artwork figure, the collection, practice, feedback and artisan entry points.
- Explore and detail use the art catalogue, regional context, credited galleries and a first-lesson action. Guidance-only forms link to learning instead of promoting a classifier.
- Learn offers six paths and 15 lessons with material lists, diagrams, downloadable practice drawings, a specific assignment and source links. Portfolio shows saved and viewed lessons and practice completion.
- Analysis accepts the existing three file formats and limits. It shows the chosen image, file size and zoomable preview. Upload progress is measured; inference is indeterminate. Results place the learner's artwork alongside a reference and show model signals, self-checks and actionable next steps.
- Coach has sessions, retry, copy, practice suggestions, art and lesson context, optional voice controls and visible provider provenance.
- Mobile bottom navigation exposes Explore, Learn, Analyse, Art Coach and Portfolio. The header menu links community, artisans, marketplace, profile functions and language.
- Reduced motion, visible focus, labels, status text and a skip link support keyboard use. Hindi currently covers selected controls. Lesson prose is English.
- Artisan, learning-video, marketplace and message permissions continue to use the existing account roles and REST endpoints.
