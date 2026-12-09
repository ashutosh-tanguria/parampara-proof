"""Hasta Studio metadata, sourced step-level instructional records, and curriculum-linked pathways.

Provides backend awareness of the 14 initially animated Bharatanatyam mudras (10 single-hand
Asamyuta Hastas and 4 double-hand Samyuta Hastas) so step-aware RAG, AI Dance Coach,
learning progress, and instructor course assignments share one authoritative source of truth.
"""
from __future__ import annotations

from .catalog import MUDRA_BY_SLUG, SHARED_REFERENCES

ANIMATED_GESTURE_SLUGS: tuple[str, ...] = (
    # 10 Single-hand (Asamyuta Hasta)
    "pathaka",
    "tripathaka",
    "ardhapathaka",
    "mayura",
    "mushti",
    "sikharam",
    "suchi",
    "alapadmam",
    "hamsasyam",
    "ardhachandran",
    # 4 Double-hand (Samyuta Hasta)
    "anjali",
    "kapotham",
    "karkatta",
    "shivalinga",
)

ANIMATED_GESTURE_SET: frozenset[str] = frozenset(ANIMATED_GESTURE_SLUGS)

# Structured step-level summaries synchronized with the frontend 3D Hasta Studio definitions
# so RAG retrieval and Dance Coach can answer step-specific learner questions accurately.
HASTA_STEP_SUMMARIES: dict[str, list[dict]] = {
    "pathaka": [
        {
            "id": "pathaka-step-1",
            "title": "Start from a Relaxed Open Hand",
            "instruction": "Hold your right hand upright with the palm facing forward and all five fingers relaxed and visible.",
            "highlighted_fingers": ["palm", "wrist"],
            "self_checks": ["Keep the wrist neutral without straining the forearm."],
        },
        {
            "id": "pathaka-step-2",
            "title": "Extend & Join the Four Fingers",
            "instruction": "Straighten the index, middle, ring, and little fingers completely and press them smoothly together so no light gaps appear between them.",
            "highlighted_fingers": ["index", "middle", "ring", "little"],
            "self_checks": ["Check that all four fingers touch evenly along their sides."],
        },
        {
            "id": "pathaka-step-3",
            "title": "Tuck the Thumb Against the Palm",
            "instruction": "Bend the thumb gently inward so its inner edge rests neatly beside the base of the index finger.",
            "highlighted_fingers": ["thumb", "index"],
            "self_checks": ["Ensure the thumb is tucked inward rather than stretched out (which forms Ardhachandra)."],
        },
        {
            "id": "pathaka-step-4",
            "title": "Hold Complete Pataka (Flag)",
            "instruction": "Keep the flat flag silhouette poised and steady with supple wrist alignment.",
            "highlighted_fingers": ["palm", "thumb", "index", "middle", "ring", "little"],
            "self_checks": ["Palm is flat and open, four fingers joined, thumb resting neatly beside the index base."],
        },
    ],
    "tripathaka": [
        {
            "id": "tripathaka-step-1",
            "title": "Begin in Clean Pataka",
            "instruction": "Establish a crisp Pataka hand with all four fingers straight and joined and the thumb tucked beside the palm.",
            "highlighted_fingers": ["index", "middle", "ring", "little", "thumb"],
            "self_checks": ["Verify your starting Pataka has no gaps between fingers."],
        },
        {
            "id": "tripathaka-step-2",
            "title": "Isolate the Ring Finger",
            "instruction": "Prepare to move only the ring finger from its base knuckle while keeping the index, middle, and little fingers steady.",
            "highlighted_fingers": ["ring"],
            "self_checks": ["Keep the little finger lifted—avoid letting it droop along with the ring finger."],
        },
        {
            "id": "tripathaka-step-3",
            "title": "Bend Only the Ring Finger Downward",
            "instruction": "Fold the ring finger cleanly downward toward the palm from the base knuckle while the other three fingers remain straight.",
            "highlighted_fingers": ["ring", "little"],
            "self_checks": ["Only the ring finger is bent; index, middle, and little fingers stay straight and upright."],
        },
        {
            "id": "tripathaka-step-4",
            "title": "Hold Complete Tripataka",
            "instruction": "Hold the three-part flag silhouette cleanly and compare with Pataka and Ardhapataka.",
            "highlighted_fingers": ["ring", "index", "middle", "little"],
            "self_checks": ["Little finger stays upright (bending it too would shift into Ardhapataka)."],
        },
    ],
    "ardhapathaka": [
        {
            "id": "ardhapathaka-step-1",
            "title": "Start from Pataka",
            "instruction": "Begin with an upright, joined Pataka hand with the thumb resting along the index base.",
            "highlighted_fingers": ["palm", "index", "middle", "ring", "little"],
            "self_checks": ["Palm faces clearly forward with aligned wrist."],
        },
        {
            "id": "ardhapathaka-step-2",
            "title": "Bend the Ring Finger (Tripataka Transition)",
            "instruction": "Fold the ring finger neatly downward from the knuckle just as in Tripataka.",
            "highlighted_fingers": ["ring"],
            "self_checks": ["Index and middle fingers remain straight and pressed together."],
        },
        {
            "id": "ardhapathaka-step-3",
            "title": "Bend the Little Finger Alongside the Ring Finger",
            "instruction": "Fold the little finger downward next to the bent ring finger while keeping index and middle fingers tightly joined.",
            "highlighted_fingers": ["little", "ring"],
            "self_checks": ["Both ring and little fingers are bent; index and middle fingers stay joined (not V-shaped like Kartarimukha)."],
        },
        {
            "id": "ardhapathaka-step-4",
            "title": "Hold Complete Ardhapataka (Half Flag)",
            "instruction": "Maintain the upright pair of joined index and middle fingers with the thumb resting cleanly against the palm.",
            "highlighted_fingers": ["index", "middle", "ring", "little"],
            "self_checks": ["Distinguished from Tripataka by the bent little finger, and from Kartarimukha by joined index and middle fingers."],
        },
    ],
    "mayura": [
        {
            "id": "mayura-step-1",
            "title": "Open Hand Starting Position",
            "instruction": "Begin with a relaxed upright hand, palm facing forward and all fingers clearly extended.",
            "highlighted_fingers": ["palm"],
            "self_checks": ["Keep the wrist lifted and relaxed."],
        },
        {
            "id": "mayura-step-2",
            "title": "Bring the Ring Finger Forward",
            "instruction": "Curve the ring finger smoothly forward toward the center of the palm while keeping the index, middle, and little fingers lifted.",
            "highlighted_fingers": ["ring"],
            "self_checks": ["Only the ring finger moves inward toward the thumb."],
        },
        {
            "id": "mayura-step-3",
            "title": "Join Ring Fingertip and Thumb Tip",
            "instruction": "Bring the tip of the thumb across to meet the tip of the ring finger gently, forming the graceful beak of a peacock.",
            "highlighted_fingers": ["ring", "thumb"],
            "self_checks": ["Confirm the thumb touches the ring finger—not the index (Hamsasya) or middle finger (Bhramara)."],
        },
        {
            "id": "mayura-step-4",
            "title": "Lift the Peacock Crest Fingers",
            "instruction": "Extend the index, middle, and little fingers straight upward with light poise and slight natural separation.",
            "highlighted_fingers": ["index", "middle", "little"],
            "self_checks": ["Extended crest fingers stay straight rather than drooping forward."],
        },
        {
            "id": "mayura-step-5",
            "title": "Hold Complete Mayura (Peacock)",
            "instruction": "Poise the completed gesture cleanly, rotate the 3D view to inspect the thumb-ring contact, and compare with reference cues.",
            "highlighted_fingers": ["ring", "thumb", "index", "middle", "little"],
            "self_checks": ["Clear ring-to-thumb contact with index, middle, and little fingers lifted like a peacock crest."],
        },
    ],
    "mushti": [
        {
            "id": "mushti-step-1",
            "title": "Begin with an Open Palm",
            "instruction": "Start with the hand open, fingers straight and relaxed, wrist neutral.",
            "highlighted_fingers": ["palm"],
            "self_checks": ["Relax the shoulders before closing the hand."],
        },
        {
            "id": "mushti-step-2",
            "title": "Curl All Four Fingers Inward",
            "instruction": "Fold the index, middle, ring, and little fingers evenly into the center of the palm.",
            "highlighted_fingers": ["index", "middle", "ring", "little"],
            "self_checks": ["All four fingers fold together neatly with no gaps."],
        },
        {
            "id": "mushti-step-3",
            "title": "Wrap the Thumb Across the Fingers",
            "instruction": "Bring the thumb horizontally across the front of the curled middle and index fingers to secure the fist.",
            "highlighted_fingers": ["thumb"],
            "self_checks": ["Thumb wraps across the fingers rather than pointing up (which forms Shikhara)."],
        },
        {
            "id": "mushti-step-4",
            "title": "Hold Complete Mushti (Fist)",
            "instruction": "Hold the compact, steady closed fist with an aligned wrist.",
            "highlighted_fingers": ["thumb", "index", "middle", "ring", "little"],
            "self_checks": ["Compact closed silhouette with thumb resting firmly over the folded fingers."],
        },
    ],
    "sikharam": [
        {
            "id": "sikharam-step-1",
            "title": "Begin in Mushti (Closed Fist)",
            "instruction": "Fold the index, middle, ring, and little fingers neatly into the palm.",
            "highlighted_fingers": ["index", "middle", "ring", "little"],
            "self_checks": ["All four fingers are closed evenly into the palm."],
        },
        {
            "id": "sikharam-step-2",
            "title": "Release the Thumb from the Fingers",
            "instruction": "Unwrap the thumb away from the front of the folded fingers while keeping the four fingers firmly curled.",
            "highlighted_fingers": ["thumb"],
            "self_checks": ["Keep the index finger tucked down rather than lifting it."],
        },
        {
            "id": "sikharam-step-3",
            "title": "Raise the Thumb Straight Upward",
            "instruction": "Extend the thumb straight upward like a temple spire or mountain peak beside the closed fist.",
            "highlighted_fingers": ["thumb"],
            "self_checks": ["Thumb points cleanly upward; index stays closed (unlike Kapittha where index arches over the thumb)."],
        },
        {
            "id": "sikharam-step-4",
            "title": "Hold Complete Shikhara (Peak)",
            "instruction": "Maintain steady vertical alignment from wrist through the upright thumb.",
            "highlighted_fingers": ["thumb", "wrist"],
            "self_checks": ["Upright thumb spire clearly separated above the four folded fingers."],
        },
    ],
    "suchi": [
        {
            "id": "suchi-step-1",
            "title": "Begin with an Open Upright Hand",
            "instruction": "Start with all fingers open and visible, palm facing forward.",
            "highlighted_fingers": ["palm"],
            "self_checks": ["Keep the wrist straight and relaxed."],
        },
        {
            "id": "suchi-step-2",
            "title": "Fold Middle, Ring & Little Fingers",
            "instruction": "Curl the middle, ring, and little fingers cleanly into the palm while keeping the index finger straight.",
            "highlighted_fingers": ["middle", "ring", "little"],
            "self_checks": ["Keep the index finger completely upright."],
        },
        {
            "id": "suchi-step-3",
            "title": "Secure Folded Fingers with the Thumb",
            "instruction": "Bring the thumb across to rest over the folded middle finger, holding the three lower fingers closed.",
            "highlighted_fingers": ["thumb", "middle"],
            "self_checks": ["Thumb stays tucked over the middle finger—stretching it outward would form Chandrakala."],
        },
        {
            "id": "suchi-step-4",
            "title": "Extend Index Finger Straight Up (Needle)",
            "instruction": "Point the index finger cleanly upward without curving its upper joints.",
            "highlighted_fingers": ["index"],
            "self_checks": ["Straight vertical index finger (curving it into a hook forms Tamrachuda)."],
        },
    ],
    "alapadmam": [
        {
            "id": "alapadmam-step-1",
            "title": "Start from a Relaxed Open Palm",
            "instruction": "Hold the hand open with the palm facing slightly upward and forward.",
            "highlighted_fingers": ["palm"],
            "self_checks": ["Keep the palm soft rather than stiffly locked."],
        },
        {
            "id": "alapadmam-step-2",
            "title": "Fan & Spread All Five Fingers",
            "instruction": "Open all five fingers evenly apart into a wide radial fan without straining the joints.",
            "highlighted_fingers": ["thumb", "index", "middle", "ring", "little"],
            "self_checks": ["Every finger is clearly separated from its neighbors."],
        },
        {
            "id": "alapadmam-step-3",
            "title": "Create the Graded Lotus Curve",
            "instruction": "Curl the little finger slightly inward first, followed by a gentle progressive curve across the ring, middle, and index fingers, cupping the palm softly.",
            "highlighted_fingers": ["little", "ring", "middle", "index"],
            "self_checks": ["Notice the graceful stepped petal curve from little finger toward thumb."],
        },
        {
            "id": "alapadmam-step-4",
            "title": "Hold Complete Alapadma (Blooming Lotus)",
            "instruction": "Poise the wrist gently so the fanned, subtly cupped hand evokes a full-bloomed lotus.",
            "highlighted_fingers": ["palm", "thumb", "index", "middle", "ring", "little"],
            "self_checks": ["Fingers remain spread and curved rather than pinched together as in Mukula."],
        },
    ],
    "hamsasyam": [
        {
            "id": "hamsasyam-step-1",
            "title": "Start from a Relaxed Open Hand",
            "instruction": "Hold the hand upright with fingers extended and wrist poised.",
            "highlighted_fingers": ["palm"],
            "self_checks": ["Keep fingers supple."],
        },
        {
            "id": "hamsasyam-step-2",
            "title": "Curve Index & Thumb Toward Each Other",
            "instruction": "Bring the tip of the index finger and the tip of the thumb gently toward each other to form a soft rounded ring.",
            "highlighted_fingers": ["index", "thumb"],
            "self_checks": ["Keep the touch delicate and open rather than pinched flat."],
        },
        {
            "id": "hamsasyam-step-3",
            "title": "Fan Middle, Ring & Little Fingers",
            "instruction": "Extend the middle, ring, and little fingers upward with a graceful, slight fan.",
            "highlighted_fingers": ["middle", "ring", "little"],
            "self_checks": ["Ensure index and thumb touch clearly (leaving them apart resembles Arala)."],
        },
        {
            "id": "hamsasyam-step-4",
            "title": "Hold Complete Hamsasya (Swan Beak)",
            "instruction": "Hold the poised swan-beak shape cleanly and compare against Mayura and Arala.",
            "highlighted_fingers": ["index", "thumb", "middle", "ring", "little"],
            "self_checks": ["Thumb touches index tip (not ring tip as in Mayura), and remaining three fingers stay extended."],
        },
    ],
    "ardhachandran": [
        {
            "id": "ardhachandran-step-1",
            "title": "Begin in Clean Pataka",
            "instruction": "Hold the index, middle, ring, and little fingers completely straight and joined together.",
            "highlighted_fingers": ["index", "middle", "ring", "little"],
            "self_checks": ["All four fingers are pressed evenly together."],
        },
        {
            "id": "ardhachandran-step-2",
            "title": "Release the Thumb Outward",
            "instruction": "Move the thumb cleanly away from the side of the index finger so it stretches straight out at an open angle.",
            "highlighted_fingers": ["thumb"],
            "self_checks": ["Do not let the four joined fingers splay apart when moving the thumb."],
        },
        {
            "id": "ardhachandran-step-3",
            "title": "Hold Complete Ardhachandra (Half Moon)",
            "instruction": "Frame the crisp crescent angle between the outstretched thumb and the four tightly joined upright fingers.",
            "highlighted_fingers": ["thumb", "index", "middle", "ring", "little"],
            "self_checks": ["Clear open thumb angle distinguishes Ardhachandra from tucked-thumb Pataka."],
        },
    ],
    # Double-hand (Samyuta Hasta)
    "anjali": [
        {
            "id": "anjali-step-1",
            "title": "Form Pataka in Both Hands",
            "instruction": "Hold both left and right hands in crisp Pataka—four fingers straight and joined, thumbs tucked softly beside each index base.",
            "highlighted_fingers": ["index", "middle", "ring", "little", "thumb"],
            "self_checks": ["Both hands are symmetrical with relaxed wrists."],
        },
        {
            "id": "anjali-step-2",
            "title": "Turn Palms Toward Each Other",
            "instruction": "Rotate both forearms smoothly inward so the two flat palms face each other across the centerline.",
            "highlighted_fingers": ["palm", "wrist"],
            "self_checks": ["Keep fingertips pointing straight upward at the same height."],
        },
        {
            "id": "anjali-step-3",
            "title": "Bring Both Flat Palms Together",
            "instruction": "Draw both hands smoothly inward until the palms and joined fingers rest flat against one another.",
            "highlighted_fingers": ["palm", "index", "middle", "ring", "little"],
            "self_checks": ["Palms sit flat together—unlike Kapota where the palm centers hollow apart."],
        },
        {
            "id": "anjali-step-4",
            "title": "Hold Complete Anjali (Salutation)",
            "instruction": "Hold both hands evenly aligned at the centerline with poised reverence and inspect from side and front views.",
            "highlighted_fingers": ["palm", "wrist", "thumb"],
            "self_checks": ["Both palms meet evenly from base to fingertips."],
        },
    ],
    "kapotham": [
        {
            "id": "kapotham-step-1",
            "title": "Start from Joined Anjali Hands",
            "instruction": "Bring both hands together at the centerline with palms facing each other and fingertips aligned.",
            "highlighted_fingers": ["palm", "wrist"],
            "self_checks": ["Fingertips and heel edges of both hands align evenly."],
        },
        {
            "id": "kapotham-step-2",
            "title": "Cup & Arch Both Palm Centers",
            "instruction": "Gently curve both palms outward from their centers while keeping the outer borders, wrists, and fingertips touching.",
            "highlighted_fingers": ["palm", "index", "middle", "ring", "little"],
            "self_checks": ["Notice the rounded hollow opening between the centers of the two palms."],
        },
        {
            "id": "kapotham-step-3",
            "title": "Align Fingertips & Soften the Arch",
            "instruction": "Keep the fingertips and outer thumb/little-finger borders meeting softly around the hollow space like a dove's body.",
            "highlighted_fingers": ["thumb", "little", "palm"],
            "self_checks": ["Rotate to the front/top view to verify the distinct hollow chamber compared to flat Anjali."],
        },
        {
            "id": "kapotham-step-4",
            "title": "Hold Complete Kapota (Dove)",
            "instruction": "Maintain calm symmetry and balanced curvature in both hands.",
            "highlighted_fingers": ["palm", "wrist"],
            "self_checks": ["Edges and tips meet cleanly while the palm centers remain visibly hollowed."],
        },
    ],
    "karkatta": [
        {
            "id": "karkatta-step-1",
            "title": "Open & Spread Both Hands",
            "instruction": "Hold both hands facing each other with all fingers gently spread apart so spaces open between them.",
            "highlighted_fingers": ["index", "middle", "ring", "little", "thumb"],
            "self_checks": ["Fingers are spaced evenly on both hands."],
        },
        {
            "id": "karkatta-step-2",
            "title": "Align & Approach for Interlocking",
            "instruction": "Bring both hands closer with the fingers offset slightly so each finger aligns with the gap between the opposite hand's fingers.",
            "highlighted_fingers": ["index", "middle", "ring", "little"],
            "self_checks": ["Offset finger alignment prevents colliding tips."],
        },
        {
            "id": "karkatta-step-3",
            "title": "Interlock Fingers Between Both Hands",
            "instruction": "Weave the fingers of both hands smoothly between one another and gently curve the tips around the opposite backs of the hands.",
            "highlighted_fingers": ["index", "middle", "ring", "little", "thumb"],
            "self_checks": ["Fingers are visibly interwoven across both hands."],
        },
        {
            "id": "karkatta-step-4",
            "title": "Hold Complete Karkata (Crab)",
            "instruction": "Settle both joined palms steadily and inspect from front and angled views to observe the woven silhouette.",
            "highlighted_fingers": ["palm", "index", "middle", "ring", "little"],
            "self_checks": ["Keep both interwoven hands inside a single frame when practising with camera."],
        },
    ],
    "shivalinga": [
        {
            "id": "shivalinga-step-1",
            "title": "Form Left Hand in Open Ardhachandra",
            "instruction": "Hold the left hand horizontally with the palm facing upward—four fingers straight and joined, thumb extended cleanly to the side as the pedestal.",
            "highlighted_fingers": ["palm", "thumb", "index", "middle", "ring", "little"],
            "self_checks": ["Left palm faces steadily upward and flat."],
        },
        {
            "id": "shivalinga-step-2",
            "title": "Form Right Hand in Shikhara",
            "instruction": "Close the four fingers of the right hand into a neat fist and raise the right thumb straight upward.",
            "highlighted_fingers": ["thumb", "index", "middle", "ring", "little"],
            "self_checks": ["Right thumb points vertically up; four fingers stay neatly closed."],
        },
        {
            "id": "shivalinga-step-3",
            "title": "Rest Right Shikhara Upon Left Palm",
            "instruction": "Lower the base of the right Shikhara hand gently onto the center of the upward-facing left Ardhachandra palm.",
            "highlighted_fingers": ["wrist", "palm", "thumb"],
            "self_checks": ["Right hand rests centered on the left palm without collapsing the left hand."],
        },
        {
            "id": "shivalinga-step-4",
            "title": "Hold Complete Shivalinga",
            "instruction": "Keep the left pedestal level and the right thumb upright, inspecting both hands from multiple camera angles.",
            "highlighted_fingers": ["thumb", "palm", "wrist"],
            "self_checks": ["Distinct two-hand composition: horizontal left Ardhachandra supporting vertical right Shikhara."],
        },
    ],
}

HASTA_PATHWAYS: list[dict] = [
    {
        "id": "hand-foundations",
        "title": "Hand Movement Foundations",
        "subtitle": "Master finger joining, isolation, palm alignment, and thumb positioning.",
        "module_id": "mod-2",
        "difficulty": "beginner",
        "gestures": ["pathaka", "ardhachandran", "mushti", "sikharam"],
    },
    {
        "id": "single-hand-essentials",
        "title": "Single-Hand Essentials",
        "subtitle": "Build core Asamyuta Hasta silhouettes step by step with animated guidance.",
        "module_id": "mod-2",
        "difficulty": "beginner",
        "gestures": ["pathaka", "tripathaka", "ardhapathaka", "mayura", "suchi", "alapadmam", "hamsasyam"],
    },
    {
        "id": "double-hand-coordination",
        "title": "Double-Hand Coordination",
        "subtitle": "Coordinate relative hand positioning, hollowing, interlocking, and vertical balance.",
        "module_id": "mod-4",
        "difficulty": "beginner",
        "gestures": ["anjali", "kapotham", "karkatta", "shivalinga"],
    },
    {
        "id": "similar-gesture-study",
        "title": "Similar Gesture Study",
        "subtitle": "Compare subtle single-finger differences that distinguish classical mudras.",
        "module_id": "mod-5",
        "difficulty": "intermediate",
        "gestures": ["pathaka", "tripathaka", "ardhapathaka", "mayura", "hamsasyam", "anjali", "kapotham"],
    },
    {
        "id": "gesture-recall",
        "title": "Gesture Recall Practice",
        "subtitle": "Test yourself from gesture name alone before revealing the 3D demonstration.",
        "module_id": "mod-5",
        "difficulty": "intermediate",
        "gestures": ["pathaka", "mayura", "sikharam", "suchi", "alapadmam", "anjali", "shivalinga"],
    },
]


def get_hasta_step(gesture_slug: str | None, step_index: int | None = None, step_id: str | None = None) -> dict | None:
    if not gesture_slug:
        return None
    steps = HASTA_STEP_SUMMARIES.get(gesture_slug)
    if not steps:
        return None
    if step_id:
        for idx, s in enumerate(steps):
            if s["id"] == step_id:
                return {**s, "step_index": idx, "total_steps": len(steps)}
    if step_index is not None and 0 <= step_index < len(steps):
        return {**steps[step_index], "step_index": step_index, "total_steps": len(steps)}
    return None


def build_hasta_rag_chunks() -> list[dict]:
    """Generate sourced Hasta Studio RAG chunks for step-aware Dance Coach retrieval."""
    chunks: list[dict] = [
        {
            "id": "hasta-studio-guide",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": list(ANIMATED_GESTURE_SLUGS),
            "lesson_ids": ["bn-1-intro", "bn-2-pataka", "bn-4-samyuta-intro"],
            "step_id": None,
            "source_id": "abhinaya-darpana",
            "title": "Hasta Studio — Step-by-Step 3D Mudra Construction Guide",
            "text": (
                "Hasta Studio teaches how to construct Bharatanatyam mudras one finger movement at a time using an "
                "interactive procedural 3D articulated hand visualization. Learners can rotate and zoom the hand, "
                "step through construction poses with gold finger highlights, switch between Learn, Follow Along "
                "(side-by-side camera), and Test Yourself modes, and verify the completed gesture with the existing "
                "ConvNeXt-Tiny + EfficientNetV2-S recognition ensemble. Note: The 3D procedural hand is an educational "
                "visualization pending formal practitioner review, and the V2 classifier evaluates completed static "
                "gestures rather than intermediate construction steps."
            ),
            "source_url": "/dance/bharatanatyam/hasta-studio",
            "attribution": "Parampara Proof Hasta Studio Guide & Abhinaya Darpana references",
            "review_status": "team_curated_pending_practitioner_review",
        },
        {
            "id": "hasta-studio-articulation-limitations",
            "domain": "dance",
            "tradition": "bharatanatyam",
            "gesture_ids": list(ANIMATED_GESTURE_SLUGS),
            "lesson_ids": ["bn-1-framing", "bn-5-recall"],
            "step_id": None,
            "source_id": "parampara-hasta-limitations",
            "title": "Hasta Studio Camera Framing, Landmark Self-Checks & Recognition Scope",
            "text": (
                "During Follow Along and Test Yourself practice in Hasta Studio, optional MediaPipe landmark checks "
                "report simple measurable geometric observations such as whether hands are detected, whether fingertips "
                "are clipped at frame edges, and approximate normalized fingertip proximity. These observations are "
                "camera-angle dependent and are never a finger-correctness score or mastery grade. Final gesture "
                "verification uses the existing 50-class V2 recognition ensemble on the completed gesture."
            ),
            "source_url": "/dance/bharatanatyam/hasta-studio",
            "attribution": "Parampara Proof V2 Model Card & Hasta Studio Self-Check Scope",
            "review_status": "team-curated",
        },
    ]

    for slug, steps in HASTA_STEP_SUMMARIES.items():
        mudra = MUDRA_BY_SLUG.get(slug)
        if not mudra:
            continue
        for idx, step in enumerate(steps, 1):
            fingers = ", ".join(step["highlighted_fingers"])
            checks = " ".join(step["self_checks"])
            chunks.append({
                "id": f"hasta-{step['id']}",
                "domain": "dance",
                "tradition": "bharatanatyam",
                "gesture_ids": [slug],
                "lesson_ids": [],
                "step_id": step["id"],
                "source_id": "abhinaya-darpana",
                "title": f"{mudra['display_name']} · Step {idx}/{len(steps)}: {step['title']}",
                "text": (
                    f"In Hasta Studio for {mudra['display_name']} ({mudra['model_label']}, meaning '{mudra['traditional_meaning']}'), "
                    f"Step {idx} of {len(steps)} is '{step['title']}'. "
                    f"Instruction: {step['instruction']} "
                    f"Focus fingers: {fingers}. "
                    f"Self-check: {checks}"
                ),
                "source_url": f"/dance/bharatanatyam/hasta-studio/{slug}",
                "attribution": SHARED_REFERENCES[0]["attribution"],
                "review_status": "team_curated_pending_practitioner_review",
            })

    return chunks
