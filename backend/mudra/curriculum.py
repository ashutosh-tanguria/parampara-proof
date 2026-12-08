"""Structured 6-module Bharatanatyam beginner learning curriculum.

Each lesson includes learning objectives, structured explanation, credited references,
practical exercise, knowledge check quiz questions, related mudras, and next lesson flow.
"""
from __future__ import annotations

from .catalog import SHARED_REFERENCES

DANCE_MODULES: list[dict] = [
    {
        "id": "mod-1",
        "number": 1,
        "title": "Foundations of Bharatanatyam",
        "summary": "Cultural roots, the role of hastas (hand gestures), abhinaya (expression), and how to study gestures mindfully.",
    },
    {
        "id": "mod-2",
        "number": 2,
        "title": "Single-Hand Foundations (Asamyuta Hastas)",
        "summary": "Core beginner single-hand mudras, finger alignment, palm orientation, and reference study.",
    },
    {
        "id": "mod-3",
        "number": 3,
        "title": "Expanding Single-Hand Vocabulary",
        "summary": "Distinguishing closely related single-hand gestures through recall and guided comparison.",
    },
    {
        "id": "mod-4",
        "number": 4,
        "title": "Double-Hand Gestures (Samyuta Hastas)",
        "summary": "Coordinating both hands, preserving relative hand orientation, and framing two-hand captures.",
    },
    {
        "id": "mod-5",
        "number": 5,
        "title": "Recognition, Recall & Comparison",
        "summary": "Active recall drills, visual distinctions between easily confused mudras, and studio self-checks.",
    },
    {
        "id": "mod-6",
        "number": 6,
        "title": "Cultural Expression & Next Steps",
        "summary": "Traditional viniyoga (contextual meanings), storytelling phrases, and studying with classical instructors.",
    },
]

DANCE_LESSONS: list[dict] = [
    {
        "id": "bn-1-intro",
        "module_id": "mod-1",
        "module_number": 1,
        "module_title": "Foundations of Bharatanatyam",
        "order": 1,
        "title": "What Bharatanatyam Is & How Gestures Tell Stories",
        "stage": "Foundation",
        "difficulty": "beginner",
        "minutes": 10,
        "summary": "Understand the lineage of Bharatanatyam, its three pillars (nritta, nritya, natya), and why hand gestures anchor classical storytelling.",
        "objectives": [
            "Explain the roles of nritta (pure rhythm), nritya (expressive movement), and natya (dramatic narrative).",
            "Distinguish Asamyuta Hastas (single-hand gestures) from Samyuta Hastas (double-hand gestures).",
            "Understand what static mudra AI can and cannot evaluate.",
        ],
        "sections": [
            {
                "heading": "Living Classical Tradition of South India",
                "body": (
                    "Bharatanatyam is one of India's major classical dance traditions, rooted in Tamil Nadu and "
                    "shaped by temple traditions, court repertoire, and twentieth-century revivalists. Classical "
                    "treatises such as Bharata's Natyasastra and Nandikeshvara's Abhinaya Darpana codify posture, "
                    "eye movement, neck articulation, and hand gestures (hastas or mudras)."
                ),
            },
            {
                "heading": "The Role of Hastas (Mudras)",
                "body": (
                    "In Bharatanatyam, hands act as a visual language. Single-hand gestures (Asamyuta Hastas) "
                    "and double-hand gestures (Samyuta Hastas) carry both decorative clarity in pure dance (nritta) "
                    "and rich contextual meanings (viniyoga) in expressive dance (abhinaya). The same gesture can "
                    "depict clouds, a forest, or a blessing depending on gaze, posture, and context."
                ),
            },
            {
                "heading": "Honest Scope of AI Practice Support",
                "body": (
                    "Parampara Proof's mudra recognizer analyzes static photographs of 50 dataset gesture labels. "
                    "It helps you practise hand shapes and recall names, but it does not assess full-body posture, "
                    "footwork (adavus), musical rhythm (tala), or facial expression. Authentic mastery grows with a qualified teacher."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Mindful Hand Warm-Up & Observation",
            "instructions": "Sit upright, relax your shoulders, and slowly open and close both palms five times. Notice how finger tension and wrist angle change the visual silhouette of your hand.",
            "self_check": "Keep shoulders relaxed and fingers clearly articulated without locking your elbows.",
            "target_mudras": ["pathaka", "anjali"],
        },
        "quiz": [
            {
                "id": "q-bn1-1",
                "question": "What are single-hand gestures traditionally called in Abhinaya Darpana?",
                "options": ["Asamyuta Hastas", "Samyuta Hastas", "Adavus", "Talas"],
                "correct_index": 0,
                "explanation": "Asamyuta Hastas are single-hand gestures, whereas Samyuta Hastas are combined double-hand gestures.",
            },
            {
                "id": "q-bn1-2",
                "question": "What does Parampara Proof's current Bharatanatyam AI model evaluate?",
                "options": [
                    "Complete stage choreography and footwork",
                    "Static hand gestures across 50 dataset labels",
                    "Vocal Carnatic rhythm synchronization",
                    "Costume authenticity",
                ],
                "correct_index": 1,
                "explanation": "The V2 ensemble is trained strictly on static hand-gesture photographs across 50 labels.",
            },
        ],
        "related_mudras": ["pathaka", "anjali", "alapadmam"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-1-framing",
    },
    {
        "id": "bn-1-framing",
        "module_id": "mod-1",
        "module_number": 1,
        "module_title": "Foundations of Bharatanatyam",
        "order": 2,
        "title": "Preparing for Practice: Posture, Gaze & Clear Framing",
        "stage": "Foundation",
        "difficulty": "beginner",
        "minutes": 8,
        "summary": "Connect hand gestures with eye gaze (drishti) and learn how to capture clear hand or full-body practice photographs.",
        "objectives": [
            "Apply the classical principle that the eyes follow the hand (Yato Hasta Tato Drishti).",
            "Capture clean close-up or properly cropped upper/full-body photos for Mudra Studio.",
        ],
        "sections": [
            {
                "heading": "Yato Hasta Tato Drishti",
                "body": (
                    "A celebrated verse in Abhinaya Darpana states: where the hand goes, the eyes follow; where the eyes "
                    "go, the mind follows; where the mind goes, feeling (bhava) arises; where feeling arises, aesthetic "
                    "experience (rasa) is born. Even when practising a single static mudra, keep your attention present."
                ),
            },
            {
                "heading": "Photographing Your Mudra Clearly",
                "body": (
                    "For best recognition results in Mudra Studio, use even lighting, a plain contrasting background, "
                    "and keep all fingertips visible. If you upload an upper-body or full-body photo, Mudra Studio can "
                    "detect and crop the hand region—or let you adjust the crop manually—before sending it to the ensemble."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Test Your Framing in Mudra Studio",
            "instructions": "Hold Pathaka against a plain wall with even light. Practice looking calmly toward your hand, then test a capture or upload in Mudra Studio.",
            "self_check": "Confirm no fingertips are clipped at the image edge and the hand is large enough to show finger separation.",
            "target_mudras": ["pathaka"],
        },
        "quiz": [
            {
                "id": "q-bn1f-1",
                "question": "Why should you capture a closer image if you upload a distant full-body photo?",
                "options": [
                    "Cropping a tiny distant hand cannot recover missing finger detail",
                    "The model only accepts portrait photos",
                    "Full-body photos are banned from upload",
                    "Close-ups automatically guarantee 100% accuracy",
                ],
                "correct_index": 0,
                "explanation": "Hand localization crops the hand region, but if the hand spans too few pixels, fine finger detail is already lost.",
            },
        ],
        "related_mudras": ["pathaka", "ardhachandran"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-2-pataka",
    },
    {
        "id": "bn-2-pataka",
        "module_id": "mod-2",
        "module_number": 2,
        "module_title": "Single-Hand Foundations (Asamyuta Hastas)",
        "order": 3,
        "title": "Pathaka, Tripathaka & Ardhapathaka",
        "stage": "Foundation",
        "difficulty": "beginner",
        "minutes": 14,
        "summary": "Master the three foundational flag gestures that build upon one another finger by finger.",
        "objectives": [
            "Form Pathaka cleanly with joined straight fingers and tucked thumb.",
            "Transition smoothly from Pathaka to Tripathaka (ring finger bent) and Ardhapathaka (ring and little fingers bent).",
            "Distinguish Tripathaka from Ardhapathaka in self-check practice.",
        ],
        "sections": [
            {
                "heading": "Pathaka — The Flag",
                "body": (
                    "Pathaka is the starting point for many Bharatanatyam gestures. Hold all four fingers straight and "
                    "firmly together with no gaps, while bending the thumb inward beside the index knuckle."
                ),
            },
            {
                "heading": "Tripathaka — Three Parts of a Flag",
                "body": (
                    "From Pathaka, bend only the ring finger neatly downward from its base knuckle. Beginners often "
                    "let the little finger droop along with the ring finger; keep the little finger straight and lifted."
                ),
            },
            {
                "heading": "Ardhapathaka — Half Flag",
                "body": (
                    "From Tripathaka, bend the little finger down beside the bent ring finger while keeping the index "
                    "and middle fingers upright and pressed together. Notice how small finger differences separate these two mudras."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Three-Step Flag Progression",
            "instructions": "Cycle slowly: Pathaka (4 counts) -> Tripathaka (4 counts) -> Ardhapathaka (4 counts). Test each in Mudra Studio's Guided Practice mode.",
            "self_check": "In Tripathaka, verify the little finger stays upright; in Ardhapathaka, verify both ring and little fingers bend clearly.",
            "target_mudras": ["pathaka", "tripathaka", "ardhapathaka"],
        },
        "quiz": [
            {
                "id": "q-bn2p-1",
                "question": "Which finger bends downward to transform Pathaka into Tripathaka?",
                "options": ["Index finger", "Middle finger", "Ring finger", "Little finger"],
                "correct_index": 2,
                "explanation": "Bending only the ring finger from Pathaka forms Tripathaka.",
            },
            {
                "id": "q-bn2p-2",
                "question": "What changes when moving from Tripathaka to Ardhapathaka?",
                "options": [
                    "The little finger also bends down alongside the ring finger",
                    "The thumb stretches outward",
                    "All five fingers open wide",
                    "The hand closes into a fist",
                ],
                "correct_index": 0,
                "explanation": "Ardhapathaka bends both the ring and little fingers while keeping index and middle straight and joined.",
            },
        ],
        "related_mudras": ["pathaka", "tripathaka", "ardhapathaka"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-2-fist-lotus",
    },
    {
        "id": "bn-2-fist-lotus",
        "module_id": "mod-2",
        "module_number": 2,
        "module_title": "Single-Hand Foundations (Asamyuta Hastas)",
        "order": 4,
        "title": "Mushti, Sikharam, Kapith & Alapadmam",
        "stage": "Foundation",
        "difficulty": "beginner",
        "minutes": 14,
        "summary": "Learn the closed-hand family (Mushti, Sikharam, Kapith) contrasted with the open blooming Alapadmam.",
        "objectives": [
            "Differentiate thumb and index placement across Mushti, Sikharam, and Kapith.",
            "Articulate the open fanned blossom shape of Alapadmam.",
        ],
        "sections": [
            {
                "heading": "The Closed-Hand Progression",
                "body": (
                    "Start with Mushti: four fingers curled tightly into the palm with the thumb wrapped across the front. "
                    "Lift the thumb straight upward to form Sikharam (Shikhara, peak). Then raise the index finger and "
                    "arch it snugly over the top of the upright thumb to create Kapith (Kapittha)."
                ),
            },
            {
                "heading": "Opening into Alapadmam",
                "body": (
                    "Contrast the closed strength of Mushti with Alapadmam: open and spread all five fingers with a "
                    "graceful graded curve from the little finger to the thumb, evoking a full-bloomed lotus."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Closed-to-Open Contrast Drill",
            "instructions": "Practice Mushti -> Sikharam -> Kapith -> Alapadmam smoothly on both right and left hands, then test Sikharam and Alapadmam in Mudra Studio.",
            "self_check": "In Kapith, ensure the index finger wraps over the thumb tip rather than sticking straight up.",
            "target_mudras": ["mushti", "sikharam", "kapith", "alapadmam"],
        },
        "quiz": [
            {
                "id": "q-bn2f-1",
                "question": "How is Kapith (Kapittha) formed from Sikharam?",
                "options": [
                    "By arching the index finger over the tip of the raised thumb",
                    "By extending all five fingers outward",
                    "By touching the ring finger to the thumb",
                    "By folding the thumb across the fist",
                ],
                "correct_index": 0,
                "explanation": "Kapith builds on Sikharam by bending the index finger snugly over the upright thumb tip.",
            },
        ],
        "related_mudras": ["mushti", "sikharam", "kapith", "alapadmam"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-3-thumb-touches",
    },
    {
        "id": "bn-3-thumb-touches",
        "module_id": "mod-3",
        "module_number": 3,
        "module_title": "Expanding Single-Hand Vocabulary",
        "order": 5,
        "title": "Precision Thumb-Contact Mudras: Hamsasyam, Mayura & Katakamukha",
        "stage": "Guided Practice",
        "difficulty": "intermediate",
        "minutes": 15,
        "summary": "Build fine finger control by comparing gestures where different fingers meet the thumb.",
        "objectives": [
            "Form Hamsasyam (index + thumb), Mayura (ring + thumb), and Katakamukha (index + middle + thumb).",
            "Understand why Katakamukha has three independent labels in the V2 recognition dataset.",
        ],
        "sections": [
            {
                "heading": "Which Finger Meets the Thumb?",
                "body": (
                    "Several iconic Bharatanatyam mudras differ primarily by which finger touches the thumb: "
                    "Hamsasyam joins the index fingertip and thumb; Mayura joins the ring fingertip and thumb; "
                    "Bramaram joins the middle fingertip and thumb with the index curled inward; and Katakamukha "
                    "brings both index and middle fingertips to the thumb while raising the ring and little fingers."
                ),
            },
            {
                "heading": "Three Katakamukha Variants in the Dataset",
                "body": (
                    "Bharatanatyam lineages (banis) show subtle variation in Katakamukha hand framing. "
                    "The trained model preserves Katakamukha_1, Katakamukha_2, and Katakamukha_3 as separate classes "
                    "so predictions remain faithful to the original trained weights."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Thumb-Contact Switch Exercise",
            "instructions": "Alternate between Hamsasyam, Mayura, and Katakamukha slowly while watching your fingertips in a mirror or camera preview.",
            "self_check": "Check that extended fingers stay lifted and relaxed rather than drooping.",
            "target_mudras": ["hamsasyam", "mayura", "katakamukha-1"],
        },
        "quiz": [
            {
                "id": "q-bn3t-1",
                "question": "Which finger meets the thumb in Mayura (peacock)?",
                "options": ["Index finger", "Ring finger", "Little finger", "All four fingers"],
                "correct_index": 1,
                "explanation": "Mayura joins the tip of the ring finger to the tip of the thumb while extending the other three fingers.",
            },
        ],
        "related_mudras": ["hamsasyam", "mayura", "bramaram", "katakamukha-1"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-3-similar-single",
    },
    {
        "id": "bn-3-similar-single",
        "module_id": "mod-3",
        "module_number": 3,
        "module_title": "Expanding Single-Hand Vocabulary",
        "order": 6,
        "title": "Comparing Similar Single-Hand Gestures",
        "stage": "Guided Practice",
        "difficulty": "intermediate",
        "minutes": 15,
        "summary": "Sharpen observation on closely related shapes: Suchi vs Chandrakala, Padmakosha vs Mukulam, and Mrigasirsha vs Simhamukham.",
        "objectives": [
            "Spot the single-finger difference between Suchi and Chandrakala.",
            "Contrast hollow-cupped Padmakosha with closed-tip Mukulam.",
            "Distinguish Katrimukha (V-shaped scissors) from Ardhapathaka (joined fingers).",
        ],
        "sections": [
            {
                "heading": "Suchi vs. Chandrakala",
                "body": (
                    "Both raise the index finger while closing the middle, ring, and little fingers. In Suchi, "
                    "the thumb stays folded across the closed fingers; in Chandrakala, the thumb stretches straight out "
                    "to form a clear right-angle crescent."
                ),
            },
            {
                "heading": "Padmakosha vs. Mukulam vs. Kangulam",
                "body": (
                    "In Mukulam, all five fingertips touch at one point like a closed bud. Open the fingertips apart "
                    "around a hollow cup to form Padmakosha. Bend the ring finger deeper inward from Padmakosha to "
                    "arrive at Kangulam."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Side-by-Side Distinction Practice",
            "instructions": "Pick two similar mudras (for example Suchi and Chandrakala), practice switching cleanly, and test both in Mudra Studio.",
            "self_check": "Confirm your camera angle clearly shows the distinguishing finger (such as the extended thumb in Chandrakala).",
            "target_mudras": ["suchi", "chandrakala", "padmakosha", "mukulam"],
        },
        "quiz": [
            {
                "id": "q-bn3s-1",
                "question": "What visually distinguishes Chandrakala from Suchi?",
                "options": [
                    "The thumb extends straight outward away from the raised index finger",
                    "The ring finger is raised",
                    "All five fingers touch together",
                    "Two hands are used",
                ],
                "correct_index": 0,
                "explanation": "Chandrakala releases the thumb straight outward from Suchi to form a crescent angle.",
            },
        ],
        "related_mudras": ["suchi", "chandrakala", "padmakosha", "mukulam", "mrigasirsha", "simhamukham"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-4-samyuta-intro",
    },
    {
        "id": "bn-4-samyuta-intro",
        "module_id": "mod-4",
        "module_number": 4,
        "module_title": "Double-Hand Gestures (Samyuta Hastas)",
        "order": 7,
        "title": "Core Double-Hand Gestures: Anjali, Kapotham & Pushpaputa",
        "stage": "Double-Hand Practice",
        "difficulty": "beginner",
        "minutes": 15,
        "summary": "Coordinate both hands symmetrically in three devotional and salutation Samyuta Hastas.",
        "objectives": [
            "Keep both hands coordinated and balanced in Anjali, Kapotham, and Pushpaputa.",
            "Understand why double-hand gestures must be analyzed in one combined two-hand crop.",
        ],
        "sections": [
            {
                "heading": "Flat Salutation vs. Hollowed Reverence",
                "body": (
                    "Anjali joins two flat Pathaka palms smoothly together. Gently hollowing the centers of the palms "
                    "while keeping the outer borders and fingertips touching transforms Anjali into Kapotham (dove / "
                    "humble greeting). Opening both cupped Sarpasirsha palms upward side-by-side forms Pushpaputa, "
                    "the offering of flowers."
                ),
            },
            {
                "heading": "Why Both Hands Stay in One Crop",
                "body": (
                    "A Samyuta Hasta is defined by the relationship between two hands—how they touch, cross, or align. "
                    "Mudra Studio combines detected hand boxes into one unified crop for double-hand gestures rather "
                    "than cropping each hand separately."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Devotional Trio Sequence",
            "instructions": "Move from Anjali (flat palms) -> Kapotham (hollowed palms) -> Pushpaputa (open cupped bowl). Test one in Mudra Studio and verify both hands fit inside the crop preview.",
            "self_check": "Confirm neither wrist nor fingertip is cut off by the crop boundary.",
            "target_mudras": ["anjali", "kapotham", "pushpaputa"],
        },
        "quiz": [
            {
                "id": "q-bn4i-1",
                "question": "Why should Mudra Studio use one combined crop for double-hand gestures?",
                "options": [
                    "Because the relative spacing and contact between both hands define the gesture",
                    "Because single-hand crops are slower",
                    "Because only one hand is needed",
                    "To stretch the photo into a square",
                ],
                "correct_index": 0,
                "explanation": "Samyuta Hastas depend on how the two hands meet or align together.",
            },
        ],
        "related_mudras": ["anjali", "kapotham", "pushpaputa", "swastikam"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-4-symbolic-pairs",
    },
    {
        "id": "bn-4-symbolic-pairs",
        "module_id": "mod-4",
        "module_number": 4,
        "module_title": "Double-Hand Gestures (Samyuta Hastas)",
        "order": 8,
        "title": "Symbolic Double-Hand Gestures: Garuda, Matsya, Shivalinga & Shanka",
        "stage": "Double-Hand Practice",
        "difficulty": "intermediate",
        "minutes": 16,
        "summary": "Explore narrative Samyuta Hastas used for deities, nature, and mythological imagery.",
        "objectives": [
            "Form Garuda (interlocked thumbs), Matsya (stacked palms with fin thumbs), Shivalinga, and Shanka.",
            "Recognize known visual similarities such as Matsya vs. Varaha in the dataset.",
        ],
        "sections": [
            {
                "heading": "Nature & Mythology in Two Hands",
                "body": (
                    "Garuda interlocks two Ardhachandra thumbs so the fingers spread outward like eagle wings. "
                    "Matsya stacks one flat palm over the back of the other with thumbs extended sideways like fish fins. "
                    "Shivalinga rests a right-hand Shikhara upon an open left Ardhachandra palm, while Shanka wraps one "
                    "hand around the opposite thumb to form a sacred conch."
                ),
            },
            {
                "heading": "Transparent Note on Varaha & Matsya",
                "body": (
                    "The model's evaluation report notes that Varaha was frequently predicted as Matsya on the test split. "
                    "When practising stacked double-hand gestures, rely on written descriptions and instructor review alongside AI feedback."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Mythological Samyuta Practice",
            "instructions": "Practice Garuda, Matsya, and Shivalinga in front of a clear background. Try uploading an upper-body photo in Mudra Studio to test automatic two-hand localization.",
            "self_check": "Verify that both thumbs in Garuda and Matsya are clearly visible to the camera.",
            "target_mudras": ["garuda", "matsya", "shivalinga", "shanka"],
        },
        "quiz": [
            {
                "id": "q-bn4s-1",
                "question": "Which two single-hand shapes combine to form Shivalinga?",
                "options": [
                    "Left Ardhachandra palm beneath right Shikhara",
                    "Two Mushti fists side by side",
                    "Two Katrimukha hands crossed",
                    "Two Padmakosha cups",
                ],
                "correct_index": 0,
                "explanation": "Shivalinga places the right hand in Shikhara upright upon the open left Ardhachandra palm.",
            },
        ],
        "related_mudras": ["garuda", "matsya", "shivalinga", "shanka", "chakra", "varaha"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-5-recall",
    },
    {
        "id": "bn-5-recall",
        "module_id": "mod-5",
        "module_number": 5,
        "module_title": "Recognition, Recall & Comparison",
        "order": 9,
        "title": "Active Recall: From Gesture Name to Hand Shape",
        "stage": "Recall & Practice",
        "difficulty": "intermediate",
        "minutes": 12,
        "summary": "Build real memory by performing mudras from name alone before checking the written reference.",
        "objectives": [
            "Practice retrieving hand shapes without looking at hints first.",
            "Use Mudra Studio's Recall Challenge mode and review honest uncertainty outputs.",
        ],
        "sections": [
            {
                "heading": "Why Active Recall Works",
                "body": (
                    "Reading mudra names passively feels familiar, but performing a mudra promptly when its Sanskrit "
                    "name is called builds genuine stage readiness. Use the Recall Challenge mode to attempt a mudra "
                    "first, then reveal its construction steps and compare."
                ),
            },
            {
                "heading": "Interpreting Uncertain Predictions",
                "body": (
                    "If the ensemble abstains or lists two close candidates, treat it as a prompt to check lighting, "
                    "hand crop, and key distinguishing fingers—never as a failing grade."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Five-Mudra Recall Sprint",
            "instructions": "Open Practice Challenges or Mudra Studio Recall Mode and complete at least three name-to-gesture attempts before revealing the reference.",
            "self_check": "Note which mudra names felt automatic and save any tricky ones to your Saved Mudras list.",
            "target_mudras": ["pathaka", "tripathaka", "sikharam", "hamsasyam", "anjali"],
        },
        "quiz": [
            {
                "id": "q-bn5r-1",
                "question": "If the mudra classifier reports uncertainty between two gestures, what does that mean?",
                "options": [
                    "The visual evidence in the photo is close between multiple supported labels and warrants review",
                    "Your gesture is culturally invalid",
                    "The camera is permanently broken",
                    "The model guarantees an unknown mudra was detected",
                ],
                "correct_index": 0,
                "explanation": "Uncertainty indicates overlapping visual similarity across supported labels or unclear framing, not a dance grade.",
            },
        ],
        "related_mudras": ["tripathaka", "ardhapathaka", "anjali", "kapotham"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-5-confusions",
    },
    {
        "id": "bn-5-confusions",
        "module_id": "mod-5",
        "module_number": 5,
        "module_title": "Recognition, Recall & Comparison",
        "order": 10,
        "title": "Mastering Commonly Confused Mudra Pairs",
        "stage": "Recall & Practice",
        "difficulty": "intermediate",
        "minutes": 14,
        "summary": "Study real confusion pairs from the V2 evaluation report and learn the exact structural cues that separate them.",
        "objectives": [
            "Compare Ardhapathaka vs. Tripathaka, Anjali vs. Kapotham, Aralam vs. Hamsasyam, and Padmakosha vs. Kangulam.",
            "Use the Dance Coach to review documented differences between any two gestures.",
        ],
        "sections": [
            {
                "heading": "Pairs That Look Alike to Eyes and Cameras",
                "body": (
                    "Both beginners and neural networks commonly mix up pairs that share a silhouette: "
                    "Ardhapathaka vs. Tripathaka (little finger bent vs. upright), Anjali vs. Kapotham (flat palms vs. "
                    "hollowed palms), Aralam vs. Hamsasyam (bent index open vs. touching thumb), and Padmakosha vs. "
                    "Kangulam (even cup vs. deeper bent ring finger)."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Compare Two Similar Gestures",
            "instructions": "Visit the Practice Challenges page, open 'Compare Similar Gestures', and ask the AI Dance Coach to contrast Pathaka vs. Tripathaka or Anjali vs. Kapotham.",
            "self_check": "Can you name the one structural difference for each pair from memory?",
            "target_mudras": ["ardhapathaka", "tripathaka", "aralam", "hamsasyam"],
        },
        "quiz": [
            {
                "id": "q-bn5c-1",
                "question": "How does Kapotham differ structurally from Anjali?",
                "options": [
                    "The centers of the palms curve gently apart into a hollow while edges and fingertips stay touching",
                    "The wrists are crossed in an X",
                    "Only one hand is used",
                    "The thumbs are hooked together",
                ],
                "correct_index": 0,
                "explanation": "Anjali presses both palms flat together; Kapotham creates a soft hollow space between the palms.",
            },
        ],
        "related_mudras": ["ardhapathaka", "tripathaka", "anjali", "kapotham", "aralam", "hamsasyam"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-6-viniyoga",
    },
    {
        "id": "bn-6-viniyoga",
        "module_id": "mod-6",
        "module_number": 6,
        "module_title": "Cultural Expression & Next Steps",
        "order": 11,
        "title": "Viniyoga: Traditional Meanings & Storytelling Context",
        "stage": "Cultural Expression",
        "difficulty": "intermediate",
        "minutes": 15,
        "summary": "Learn how classical treatises assign multiple contextual meanings (viniyoga) to a single hasta.",
        "objectives": [
            "Understand what viniyoga means in Abhinaya Darpana.",
            "Connect beginner mudras to short visual storytelling phrases (a lotus pond, a forest, a salutation).",
        ],
        "sections": [
            {
                "heading": "One Shape, Many Meanings",
                "body": (
                    "In Bharatanatyam, mudras are rarely one-to-one dictionary words. Abhinaya Darpana lists poetic "
                    "viniyogas (usages) for each hasta. Alapadmam can evoke a blooming lotus, a full moon, beauty, or "
                    "a question; Pathaka can evoke clouds, a forest, waves, or blessing. Meaning comes alive through "
                    "movement path, rhythm, and facial expression."
                ),
            },
            {
                "heading": "Educational Storytelling Example: A Morning Lotus Pond",
                "body": (
                    "Try linking three familiar mudras quietly in sequence: Pushpaputa (offering water or flowers at dawn), "
                    "Mukulam opening gradually into Alapadmam (a closed lotus bud blooming in sunlight), and Matsya "
                    "(fish gliding gently through the water)."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Three-Gesture Storytelling Sequence",
            "instructions": "Practice transitioning calmly from Mukulam -> Alapadmam -> Matsya, letting your eyes follow each hand shape.",
            "self_check": "Pause clearly on each gesture before transitioning so each shape remains legible.",
            "target_mudras": ["mukulam", "alapadmam", "matsya"],
        },
        "quiz": [
            {
                "id": "q-bn6v-1",
                "question": "In Bharatanatyam treatises, what does 'viniyoga' refer to?",
                "options": [
                    "The traditional contextual uses and meanings of a hand gesture",
                    "The tempo of ankle bells",
                    "The stage lighting layout",
                    "The camera crop margin",
                ],
                "correct_index": 0,
                "explanation": "Viniyoga lists the traditional narrative and poetic uses associated with each hasta.",
            },
        ],
        "related_mudras": ["mukulam", "alapadmam", "matsya", "pushpaputa", "mayura"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": "bn-6-teachers",
    },
    {
        "id": "bn-6-teachers",
        "module_id": "mod-6",
        "module_number": 6,
        "module_title": "Cultural Expression & Next Steps",
        "order": 12,
        "title": "Continuing with Classical Dance Instructors & Courses",
        "stage": "Cultural Expression",
        "difficulty": "beginner",
        "minutes": 8,
        "summary": "Bridge self-guided mudra study with live teachers, structured Bharatanatyam courses, and workshops.",
        "objectives": [
            "Recognize the complementary roles of self-practice tools and guru-shishya instruction.",
            "Explore Bharatanatyam courses, workshops, and practitioner mentorship on Parampara Proof.",
        ],
        "sections": [
            {
                "heading": "From Digital Practice to Living Lineage",
                "body": (
                    "Bharatanatyam has been preserved across generations by teachers (gurus), musicians, and dancers. "
                    "Digital tools make introductory mudra vocabulary accessible anywhere, but posture (aramandi), "
                    "rhythm, musicality, and regional bani nuance belong in dialogue with trained instructors."
                ),
            },
            {
                "heading": "Next Steps on Parampara Proof",
                "body": (
                    "Browse Bharatanatyam courses created by dance instructors, enquire about workshops or one-to-one "
                    "mentorship, and keep tracking your studied mudras and practice attempts in My Learning."
                ),
            },
        ],
        "practice_exercise": {
            "title": "Plan Your Next Week of Dance Practice",
            "instructions": "Ask the AI Dance Coach for a five-minute daily mudra routine tailored to the gestures you have studied so far, and browse Dance Courses.",
            "self_check": "Pick two single-hand and one double-hand mudra to revisit over the next week.",
            "target_mudras": ["anjali", "pathaka", "alapadmam"],
        },
        "quiz": [
            {
                "id": "q-bn6t-1",
                "question": "Which aspect of Bharatanatyam requires guidance from a qualified teacher rather than static mudra AI?",
                "options": [
                    "Aramandi stance, rhythmic footwork, musicality, and abhinaya nuance",
                    "Displaying the 50 dataset class labels",
                    "Cropping a photograph before upload",
                    "Filtering single-hand vs. double-hand gestures",
                ],
                "correct_index": 0,
                "explanation": "Full-body technique, rhythm, and expressive nuance require human instruction from trained practitioners.",
            },
        ],
        "related_mudras": ["anjali", "pathaka", "tripathaka", "alapadmam"],
        "sources": SHARED_REFERENCES,
        "next_lesson_id": None,
    },
]

DANCE_LESSON_BY_ID: dict[str, dict] = {lesson["id"]: lesson for lesson in DANCE_LESSONS}
