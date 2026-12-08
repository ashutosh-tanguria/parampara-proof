"""Complete 50-class Bharatanatyam mudra catalog derived directly from classes.json.

Preserves the exact 50 exported model labels and class indices (0..49).
All 29 single-hand (Asamyuta Hasta) and 21 double-hand (Samyuta Hasta) labels match the
dataset taxonomy and classical Abhinaya Darpana terminology.
Educational notes are team-curated from authoritative published references and marked
for future practitioner review. Visual references are marked pending licensed photography
rather than using AI-generated hands.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

METADATA_DIR = Path(__file__).resolve().parent / "metadata"

SHARED_REFERENCES: list[dict[str, str]] = [
    {
        "title": "Nandikeshvara · Abhinaya Darpana (trans. Coomaraswamy & Duggirala, 1917)",
        "url": "https://archive.org/details/mirrorofgestureb00nandrich",
        "attribution": "Public-domain classical treatise translation on Internet Archive",
    },
    {
        "title": "CCRT India · Bharatanatyam Classical Dance",
        "url": "https://ccrtindia.gov.in/bharatanatyam/",
        "attribution": "Centre for Cultural Resources and Training, Ministry of Culture, Government of India",
    },
    {
        "title": "Sangeet Natak Akademi · Classical Dance Traditions",
        "url": "https://www.sangeetnatak.gov.in/",
        "attribution": "Sangeet Natak Akademi, National Academy of Music, Dance and Drama, India",
    },
]

# Authoritative educational entries keyed by EXACT exported classes.json model label.
# Fields: (display_name, alt_names, gesture_type, sanskrit, meaning, difficulty,
#          description, construction_steps, self_check, cultural_uses, related_labels)
_MUDRA_SPECS: dict[str, dict] = {
    "Alapadmam": {
        "display_name": "Alapadma",
        "alt": ["Alapadmam", "Alapallava", "Blooming Lotus"],
        "type": "single_hand",
        "sanskrit": "अलपद्म (Alapadma)",
        "meaning": "Full-bloomed lotus",
        "difficulty": "beginner",
        "desc": "An open, gently fanned single-hand gesture evoking a blooming lotus, with fingers spread and subtly curved from the little finger toward the thumb.",
        "steps": [
            "Open the palm fully and spread all five fingers evenly without straining.",
            "Curve the little finger slightly inward first, followed by a gentle graded curve across the ring, middle, and index fingers.",
            "Hold the wrist supple so the palm reads as a cupped lotus blossom rather than a flat outstretched hand.",
        ],
        "check": [
            "Are all five fingers separated rather than pressed together?",
            "Does the hand show a gentle blossom curve instead of rigid straightness?",
        ],
        "uses": ["Full-bloomed lotus and flowers", "Full moon and circular beauty", "Joy, praise, and beauty", "Offering or questioning"],
        "related": ["Padmakosha", "Pathaka", "Chandrakala"],
    },
    "Anjali": {
        "display_name": "Anjali",
        "alt": ["Namaskara", "Namaste Hasta"],
        "type": "double_hand",
        "sanskrit": "अञ्जलि (Anjali)",
        "meaning": "Salutation and reverence",
        "difficulty": "beginner",
        "desc": "Two Pathaka palms brought softly together at the palms and fingers—the foundational double-hand gesture of salutation in Bharatanatyam.",
        "steps": [
            "Form Pathaka with both hands, keeping all fingers straight and joined.",
            "Bring both palms neatly together so fingertips align evenly.",
            "Hold in front of the chest, forehead, or above the head depending on the traditional salutation context.",
        ],
        "check": [
            "Are both palms flat against each other rather than cupped hollow as in Kapotham?",
            "Are both hands visible in the same frame with fingertips aligned?",
        ],
        "uses": ["Salutation to deities (held overhead)", "Respect to teachers (held before the face)", "Greeting the audience (held at the chest)"],
        "related": ["Kapotham", "Pathaka", "Pushpaputa"],
    },
    "Aralam": {
        "display_name": "Arala",
        "alt": ["Aralam", "Bent Index"],
        "type": "single_hand",
        "sanskrit": "अराल (Arala)",
        "meaning": "Bent or curved",
        "difficulty": "intermediate",
        "desc": "Derived from Pathaka by bending the index finger downward toward the palm while keeping the remaining three fingers extended and joined.",
        "steps": [
            "Start from a clear Pathaka hand with fingers extended and joined.",
            "Curve the index finger distinctly downward from its base and middle joint without curling the middle finger.",
            "Keep the thumb bent slightly inward beside the palm.",
        ],
        "check": [
            "Is only the index finger bent while middle, ring, and little fingers stay upright?",
            "Avoid letting the thumb touch the index fingertip, which moves toward Hamsasyam.",
        ],
        "uses": ["Drinking nectar or poison", "Gusts of strong wind", "Blessing or wiping away"],
        "related": ["Pathaka", "Hamsasyam", "Tripathaka"],
    },
    "Ardhachandran": {
        "display_name": "Ardhachandra",
        "alt": ["Ardhachandran", "Half Moon"],
        "type": "single_hand",
        "sanskrit": "अर्धचन्द्र (Ardhachandra)",
        "meaning": "Half moon",
        "difficulty": "beginner",
        "desc": "Formed from Pathaka by extending the thumb straight outward away from the joined four fingers, creating a clean crescent-like angle.",
        "steps": [
            "Begin in Pathaka with the four fingers straight and pressed smoothly together.",
            "Stretch the thumb straight outward away from the side of the palm at an open angle.",
            "Keep the four fingers together without splaying them apart.",
        ],
        "check": [
            "Is the thumb clearly stretched away from the index finger, unlike Pathaka where the thumb tucks inward?",
            "Are the four remaining fingers held tightly together?",
        ],
        "uses": ["Crescent or half moon", "Holding a plate, platter, or waist", "Prayer and meditation", "Origin or spear"],
        "related": ["Pathaka", "Chandrakala", "Sarpasirsha"],
    },
    "Ardhapathaka": {
        "display_name": "Ardhapataka",
        "alt": ["Ardhapathaka", "Half Flag"],
        "type": "single_hand",
        "sanskrit": "अर्धपताक (Ardhapataka)",
        "meaning": "Half flag",
        "difficulty": "beginner",
        "desc": "Formed from Tripathaka by bending both the ring finger and little finger downward while keeping the index and middle fingers straight and joined.",
        "steps": [
            "Start from Tripathaka (ring finger bent).",
            "Bend the little finger down alongside the bent ring finger.",
            "Keep the index and middle fingers upright and close together, with the thumb bent against the palm.",
        ],
        "check": [
            "Are both the ring and little fingers clearly bent (distinguishing it from Tripathaka where only the ring finger bends)?",
            "Are the index and middle fingers held together rather than separated in a V-shape?",
        ],
        "uses": ["Leaves and tender shoots", "Writing board or tablet", "Riverbank, knife, or temple tower (gopuram)", "The number two"],
        "related": ["Tripathaka", "Pathaka", "Katrimukha"],
    },
    "Berunda": {
        "display_name": "Bherunda",
        "alt": ["Berunda", "Two-Headed Bird"],
        "type": "double_hand",
        "sanskrit": "भेरुण्ड (Bherunda)",
        "meaning": "Mythical two-headed bird",
        "difficulty": "intermediate",
        "desc": "A double-hand gesture where two Kapith (Kapittha) hands are crossed and joined at the wrists.",
        "steps": [
            "Form Kapith (index finger curved over the raised thumb tip, other fingers folded) in both hands.",
            "Cross the forearms and touch the wrists together firmly while both hands face outward or upward.",
            "Keep both hands clearly within the frame so the crossed-wrist relationship is visible.",
        ],
        "check": [
            "Are both hands forming Kapith and meeting at the wrists?",
            "Do both hands remain clearly visible inside the crop?",
        ],
        "uses": ["Bherunda bird (mythical twin-headed bird)", "A pair of birds", "Strength or paired symbolism"],
        "related": ["Kapith", "Swastikam", "Garuda"],
    },
    "Bramaram": {
        "display_name": "Bhramara",
        "alt": ["Bramaram", "Bhramaram", "Bee"],
        "type": "single_hand",
        "sanskrit": "भ्रमर (Bhramara)",
        "meaning": "Humming bee",
        "difficulty": "intermediate",
        "desc": "A delicate single-hand gesture where the middle finger and thumb meet while the index finger curls inward and the ring and little fingers extend.",
        "steps": [
            "Bring the tip of the middle finger to meet the tip of the thumb.",
            "Curl the index finger tightly inward toward the base of the thumb.",
            "Extend the ring and little fingers upward with slight separation.",
        ],
        "check": [
            "Is the thumb touching the middle finger (not the ring finger as in Mayura)?",
            "Is the index finger curled inward clearly?",
        ],
        "uses": ["Honeybee hovering over a flower", "Parrot or bird wings", "Plucking flowers by the stem", "Union or ear ornament"],
        "related": ["Hamsasyam", "Mayura", "Katakamukha_1"],
    },
    "Chakra": {
        "display_name": "Chakra",
        "alt": ["Chakram", "Discus"],
        "type": "double_hand",
        "sanskrit": "चक्र (Chakra)",
        "meaning": "Discus or wheel",
        "difficulty": "intermediate",
        "desc": "Two Ardhachandra hands placed palm-to-palm diagonally across each other to suggest a rotating discus or wheel.",
        "steps": [
            "Form Ardhachandra in both hands (four fingers joined, thumb extended out).",
            "Place the palms against each other at an oblique crossed angle.",
            "Keep the thumbs extended clearly outward on opposite sides.",
        ],
        "check": [
            "Are both palms touching in an angled cross rather than flat straight Anjali?",
            "Are both thumbs extended cleanly outward?",
        ],
        "uses": ["Sudarshana Chakra (discus of Vishnu)", "Chariot wheel", "Circular cosmic motion"],
        "related": ["Ardhachandran", "Shanka", "Garuda"],
    },
    "Chandrakala": {
        "display_name": "Chandrakala",
        "alt": ["Crescent Moon", "Digit of the Moon"],
        "type": "single_hand",
        "sanskrit": "चन्द्रकला (Chandrakala)",
        "meaning": "Digit of the crescent moon",
        "difficulty": "beginner",
        "desc": "Formed from Suchi by releasing the thumb outward at roughly a right angle from the raised index finger while the remaining three fingers stay folded.",
        "steps": [
            "Curl the middle, ring, and little fingers neatly into the palm.",
            "Extend the index finger straight upward.",
            "Stretch the thumb straight out to the side, forming an L-like crescent frame.",
        ],
        "check": [
            "Is the thumb fully extended outward rather than tucked across the curled fingers (which forms Suchi)?",
            "Are the middle, ring, and little fingers firmly closed into the palm?",
        ],
        "uses": ["Crescent moon on Lord Shiva's crest", "Face or forehead mark (tilaka)", "Span of thumb and index finger", "Crown or club"],
        "related": ["Suchi", "Ardhachandran", "Padmakosha"],
    },
    "Chaturam": {
        "display_name": "Chatura",
        "alt": ["Chaturam", "Clever / Four"],
        "type": "single_hand",
        "sanskrit": "चतुर (Chatura)",
        "meaning": "Clever or square-flat",
        "difficulty": "intermediate",
        "desc": "The thumb rests at the base of the ring finger while the index, middle, and ring fingers stay straight and joined, and the little finger lifts distinctly upright.",
        "steps": [
            "Hold the index, middle, and ring fingers straight and close together.",
            "Bring the thumb across the palm so its tip rests near the base of the ring finger.",
            "Extend the little finger upright and slightly separated from the ring finger.",
        ],
        "check": [
            "Is the thumb positioned against the lower part of the ring finger?",
            "Is the little finger lifted upright away from the other three fingers?",
        ],
        "uses": ["Musk, gold, or a small quantity", "Cleverness or aesthetic enjoyment", "Eyes, cheek, or slow pace", "Sorrow or gentle speech"],
        "related": ["Hamsapaksha", "Mrigasirsha", "Kangulam"],
    },
    "Garuda": {
        "display_name": "Garuda",
        "alt": ["Garudam", "Divine Eagle"],
        "type": "double_hand",
        "sanskrit": "गरुड (Garuda)",
        "meaning": "Mythical eagle",
        "difficulty": "beginner",
        "desc": "Two Ardhachandra hands placed transversely with the palms facing the dancer and the thumbs interlocked like the spread wings of Garuda.",
        "steps": [
            "Form Ardhachandra with both hands, fingers straight and joined.",
            "Turn the palms toward your chest with fingers pointing outward left and right.",
            "Hook the two thumbs firmly together at the center while keeping the wing-like fingers extended.",
        ],
        "check": [
            "Are the thumbs interlocked at the center with fingers pointing outward like wings?",
            "Are both spread hands fully visible in the capture crop?",
        ],
        "uses": ["Garuda (vehicle of Vishnu)", "Large soaring birds", "Spread wings in flight"],
        "related": ["Ardhachandran", "Matsya", "Berunda"],
    },
    "Hamsapaksha": {
        "display_name": "Hamsapaksha",
        "alt": ["Hamsapaksham", "Swan Wing"],
        "type": "single_hand",
        "sanskrit": "हंसपक्ष (Hamsapaksha)",
        "meaning": "Wing of a swan",
        "difficulty": "intermediate",
        "desc": "Formed from Sarpasirsha by raising the little finger straight up while the index, middle, and ring fingers curve gently forward and the thumb rests beside the palm.",
        "steps": [
            "Keep the index, middle, and ring fingers together with a gentle downward curve at the tips.",
            "Lift the little finger upward distinctly from the ring finger.",
            "Extend or rest the thumb lightly beside the palm according to your school's bani.",
        ],
        "check": [
            "Is the little finger raised cleanly while the middle three fingers stay grouped?",
            "Check palm angle so the camera clearly shows the little finger separation.",
        ],
        "uses": ["The number six", "Constructing a bridge", "Making nail marks or covering", "Swan wings and graceful arrangement"],
        "related": ["Sarpasirsha", "Mrigasirsha", "Chaturam"],
    },
    "Hamsasyam": {
        "display_name": "Hamsasya",
        "alt": ["Hamsasyam", "Swan Beak"],
        "type": "single_hand",
        "sanskrit": "हंसास्य (Hamsasya)",
        "meaning": "Beak of a swan",
        "difficulty": "beginner",
        "desc": "The tips of the thumb and index finger meet delicately while the middle, ring, and little fingers extend gracefully upward and slightly fanned.",
        "steps": [
            "Bring the tip of the index finger to touch the tip of the thumb gently, forming a soft circle.",
            "Extend the middle, ring, and little fingers straight and lightly fanned.",
            "Keep the touch light and poised rather than pinched tightly.",
        ],
        "check": [
            "Are the thumb and index fingertips clearly touching (unlike Aralam where they stay apart)?",
            "Are the other three fingers open and extended upward?",
        ],
        "uses": ["Tying a sacred wedding thread (mangalsutra)", "Delicate pearl, drop of water, or painting", "Instruction, certainty, and horripilation", "Holding a garland or lamp wick"],
        "related": ["Aralam", "Katakamukha_1", "Mayura"],
    },
    "Kangulam": {
        "display_name": "Kangula",
        "alt": ["Kangulam", "Bell / Little Fruit"],
        "type": "single_hand",
        "sanskrit": "काङ्गुल (Kangula)",
        "meaning": "Small bell or fruit",
        "difficulty": "intermediate",
        "desc": "Similar to Padmakosha, with the ring finger bent distinctly inward toward the palm while the thumb, index, middle, and little fingers stay gently curved and separated.",
        "steps": [
            "Begin from a relaxed open hand or Padmakosha.",
            "Bend the ring finger distinctly inward toward the center of the palm.",
            "Keep the thumb, index, middle, and little fingers gently curved and spaced apart.",
        ],
        "check": [
            "Is the ring finger clearly bent deeper into the palm than the other fingers (distinguishing it from Padmakosha)?",
            "Are the remaining fingers spaced apart rather than pressed together?",
        ],
        "uses": ["Small temple bells (ghungroo)", "Small round fruits like lakucha or coconut", "Chakora bird and betel nut", "Little children or delicate objects"],
        "related": ["Padmakosha", "Alapadmam", "Chaturam"],
    },
    "Kapith": {
        "display_name": "Kapittha",
        "alt": ["Kapith", "Kapittham", "Wood Apple"],
        "type": "single_hand",
        "sanskrit": "कपित्थ (Kapittha)",
        "meaning": "Wood apple (feronia elephantum)",
        "difficulty": "beginner",
        "desc": "Formed from Shikhara by curving the index finger snugly over the tip of the upright thumb while the middle, ring, and little fingers stay folded into the palm.",
        "steps": [
            "Begin in Shikhara (closed fist with the thumb pointing straight up).",
            "Lift the index finger and bend it neatly over the top of the thumb tip.",
            "Keep the middle, ring, and little fingers folded tightly into the palm.",
        ],
        "check": [
            "Is the index finger resting cleanly over the top of the raised thumb?",
            "Are the other three fingers folded neatly rather than sticking out?",
        ],
        "uses": ["Goddess Lakshmi and Saraswati", "Holding cymbals (tala) or offering incense and flowers", "Milking a cow or holding the edge of a garment", "Pulling a bowstring"],
        "related": ["Sikharam", "Mushti", "Berunda"],
    },
    "Kapotham": {
        "display_name": "Kapota",
        "alt": ["Kapotham", "Kapota Hasta", "Pigeon / Dove"],
        "type": "double_hand",
        "sanskrit": "कपोत (Kapota)",
        "meaning": "Dove or respectful bowing",
        "difficulty": "beginner",
        "desc": "A double-hand gesture where the sides, bases, and fingertips of both palms meet while the centers of the palms stay gently hollowed like a dove's body.",
        "steps": [
            "Bring both hands together as in Anjali.",
            "Gently arch the centers of both palms apart while keeping the outer edges, wrists, and fingertips touching.",
            "Hold softly at chest level with calm, respectful posture.",
        ],
        "check": [
            "Is there a visible rounded hollow between the two palms (distinguishing Kapotham from flat Anjali)?",
            "Are the edges and fingertips of both hands still touching?",
        ],
        "uses": ["Respectful salutation and humility", "Addressing a teacher or elder", "Obedience and quiet acceptance", "A dove or pigeon"],
        "related": ["Anjali", "Pushpaputa", "Samputa"],
    },
    "Karkatta": {
        "display_name": "Karkata",
        "alt": ["Karkatta", "Crab"],
        "type": "double_hand",
        "sanskrit": "कर्कट (Karkata)",
        "meaning": "Crab",
        "difficulty": "intermediate",
        "desc": "The fingers of both hands are interlocked and turned inward or outward depending on the expressive movement.",
        "steps": [
            "Spread the fingers of both hands slightly.",
            "Interlock the fingers of the right and left hands smoothly between one another.",
            "Turn the joined palms either inward toward the chest or outward away from the body.",
        ],
        "check": [
            "Are the fingers clearly interwoven between both hands?",
            "Ensure both hands and interlocked fingers sit fully inside the analysis crop.",
        ],
        "uses": ["Arrival of a crowd", "Showing the belly or stretching limbs", "Blowing a conch or pulling down a branch", "A crab"],
        "related": ["Kurma", "Shanka", "Samputa"],
    },
    "Kartariswastika": {
        "display_name": "Kartariswastika",
        "alt": ["Kartariswastika Hasta", "Crossed Scissors"],
        "type": "double_hand",
        "sanskrit": "कर्तरीस्वस्तिक (Kartariswastika)",
        "meaning": "Crossed scissors",
        "difficulty": "intermediate",
        "desc": "Two Katrimukha (Kartarimukha) hands crossed at the wrists, creating a symmetrical branching silhouette.",
        "steps": [
            "Form Katrimukha in both hands (index and middle fingers extended in a V, ring and little fingers held down by the thumb).",
            "Cross the two hands at the wrists so the extended V-fingers angle symmetrically outward.",
            "Keep both hands visible in one combined frame.",
        ],
        "check": [
            "Are both hands forming Katrimukha (not open Pathaka as in Swastikam)?",
            "Are the wrists clearly crossed?",
        ],
        "uses": ["Branches of trees", "Hilltops and mountain peaks", "Trees and spreading foliage"],
        "related": ["Katrimukha", "Swastikam", "Katakavardhana"],
    },
    "Katakamukha_1": {
        "display_name": "Katakamukha (Variant 1)",
        "alt": ["Katakamukha", "Katakamukha 1", "Opening in a Bracelet"],
        "type": "single_hand",
        "sanskrit": "कटकमुख (Katakamukha)",
        "meaning": "Opening in a bracelet — dataset variant 1",
        "difficulty": "intermediate",
        "desc": "One of three Katakamukha hand-position variants tracked independently in this model. In classical Bharatanatyam, Katakamukha joins the index and middle fingertips with the thumb while the ring and little fingers extend gently.",
        "steps": [
            "Bring the tips of the index finger and middle finger together to meet the tip of the thumb.",
            "Lift and gently separate the ring and little fingers outward.",
            "Note: This dataset tracks three visual variants (Katakamukha_1, _2, _3) separately by school/angle; consult your teacher for your lineage's form.",
        ],
        "check": [
            "Are the thumb, index, and middle fingertips joined cleanly?",
            "Are the ring and little fingers raised and separated?",
        ],
        "uses": ["Plucking flowers and holding a garland", "Drawing a bowstring", "Offering betel leaves and preparing sandalwood paste", "Glancing or speaking"],
        "related": ["Katakamukha_2", "Katakamukha_3", "Hamsasyam"],
    },
    "Katakamukha_2": {
        "display_name": "Katakamukha (Variant 2)",
        "alt": ["Katakamukha 2", "Katakamukha Variant 2"],
        "type": "single_hand",
        "sanskrit": "कटकमुख (Katakamukha)",
        "meaning": "Opening in a bracelet — dataset variant 2",
        "difficulty": "intermediate",
        "desc": "The second independently labelled Katakamukha variant in the trained 50-class dataset, preserving distinct finger/wrist framing seen across Bharatanatyam banis (styles) and viewpoints.",
        "steps": [
            "Join the thumb with the index and middle fingertips in a poised circle.",
            "Keep the ring and little fingers extended with natural grace.",
            "Compare with Katakamukha_1 and Katakamukha_3 to observe how wrist orientation and finger curvature vary across schools.",
        ],
        "check": [
            "Keep all five fingers unobstructed against a clean background.",
            "Compare your lineage's Katakamukha variation with a qualified Bharatanatyam teacher.",
        ],
        "uses": ["Holding a flower garland or pearl necklace", "Drawing a bow", "Offering fragrance or sandal paste"],
        "related": ["Katakamukha_1", "Katakamukha_3", "Katakavardhana"],
    },
    "Katakamukha_3": {
        "display_name": "Katakamukha (Variant 3)",
        "alt": ["Katakamukha 3", "Katakamukha Variant 3"],
        "type": "single_hand",
        "sanskrit": "कटकमुख (Katakamukha)",
        "meaning": "Opening in a bracelet — dataset variant 3",
        "difficulty": "intermediate",
        "desc": "The third independently labelled Katakamukha variant preserved directly from the 50-class dataset so no class merging alters the trained model outputs.",
        "steps": [
            "Form Katakamukha with the thumb meeting the index and middle fingers.",
            "Extend the ring and little fingers upward with slight separation.",
            "Keep wrist rotation steady when testing recognition.",
        ],
        "check": [
            "Verify the thumb-index-middle pinch is clearly visible in the photo.",
            "Remember that Katakamukha_1, _2, and _3 are dataset-specific variants of the same classical hasta.",
        ],
        "uses": ["Plucking blossoms", "Holding a pearl necklace or bowstring", "Graceful nritta (pure dance) transitions"],
        "related": ["Katakamukha_1", "Katakamukha_2", "Bramaram"],
    },
    "Katakavardhana": {
        "display_name": "Katakavardhana",
        "alt": ["Katakavardhana Hasta", "Link of Increase"],
        "type": "double_hand",
        "sanskrit": "कटकवर्धन (Katakavardhana)",
        "meaning": "Link of increase / coronation",
        "difficulty": "intermediate",
        "desc": "Two Katakamukha hands crossed gracefully at the wrists.",
        "steps": [
            "Form Katakamukha in both hands.",
            "Cross the two hands cleanly at the wrists in front of the chest or overhead.",
            "Keep both palms and extended ring/little fingers visible in a single combined crop.",
        ],
        "check": [
            "Are both hands clearly in Katakamukha and crossed at the wrists?",
            "Keep enough framing margin around both hands so fingertips are not cropped.",
        ],
        "uses": ["Coronation ceremony", "Worship and ritual offering", "Marriage celebrations"],
        "related": ["Katakamukha_1", "Swastikam", "Kartariswastika"],
    },
    "Katrimukha": {
        "display_name": "Kartarimukha",
        "alt": ["Katrimukha", "Kartarimukham", "Scissors Face"],
        "type": "single_hand",
        "sanskrit": "कर्तरीमुख (Kartarimukha)",
        "meaning": "Blades of scissors",
        "difficulty": "beginner",
        "desc": "The index and middle fingers extend straight and spread apart like scissor blades while the thumb holds down the bent ring and little fingers.",
        "steps": [
            "Bend the ring and little fingers down into the palm.",
            "Place the thumb across the bent ring and little fingers to hold them securely.",
            "Extend the index and middle fingers straight upward and open them into a clean V-shape.",
        ],
        "check": [
            "Are the index and middle fingers separated in a clear V (unlike Ardhapathaka where they stay together)?",
            "Is the thumb securing the ring and little fingers neatly?",
        ],
        "uses": ["Separation of lovers", "Lightning or corner of the eye", "Creeper, opposition, or falling", "Death or disagreement"],
        "related": ["Ardhapathaka", "Kartariswastika", "Tripathaka"],
    },
    "Khatva": {
        "display_name": "Khatva",
        "alt": ["Khatwa", "Cot / Bed"],
        "type": "double_hand",
        "sanskrit": "खट्वा (Khatva)",
        "meaning": "Cot or palanquin",
        "difficulty": "intermediate",
        "desc": "Two Chatura hands placed one upon the other with thumbs and little fingers released downward like the four legs of a cot.",
        "steps": [
            "Form Chatura with both hands.",
            "Place one hand gently over the other while releasing the thumbs and little fingers downward.",
            "Frame both hands clearly together from a slightly angled view.",
        ],
        "check": [
            "Are both hands stacked cleanly with the four downward points visible?",
            "Keep both hands centered inside a single crop.",
        ],
        "uses": ["A bed or cot", "Palanquin or litter"],
        "related": ["Chaturam", "Samputa", "Kurma"],
    },
    "Kilaka": {
        "display_name": "Kilaka",
        "alt": ["Keelaka", "Bond / Link"],
        "type": "double_hand",
        "sanskrit": "कीलक (Kilaka)",
        "meaning": "Bond or affectionate link",
        "difficulty": "beginner",
        "desc": "Two Mrigasirsha hands with their extended little fingers gently hooked together, symbolizing affection and friendly conversation.",
        "steps": [
            "Form Mrigasirsha in both hands (middle and ring fingers bent down to meet the thumb; index and little fingers raised).",
            "Bring both hands together and hook the two raised little fingers together.",
            "Keep both hands symmetrical and clearly visible in the frame.",
        ],
        "check": [
            "Are the little fingers clearly interlocked while the index fingers stay raised?",
            "Do both hands fit comfortably inside one crop?",
        ],
        "uses": ["Affection and friendship", "Intimate conversation of lovers"],
        "related": ["Mrigasirsha", "Pasha", "Nagabandha"],
    },
    "Kurma": {
        "display_name": "Kurma",
        "alt": ["Koorma", "Tortoise"],
        "type": "double_hand",
        "sanskrit": "कूर्म (Kurma)",
        "meaning": "Tortoise",
        "difficulty": "intermediate",
        "desc": "Formed from Chakra by bending the ends of the fingers gently inward except for the thumbs and little fingers, suggesting the domed shell of a tortoise.",
        "steps": [
            "Start from crossed palms as in Chakra.",
            "Curve the index, middle, and ring fingers gently inward over the back of the opposite hand like a shell.",
            "Leave the thumbs and little fingers gently extended.",
        ],
        "check": [
            "Are the central fingers arched into a rounded shell shape?",
            "Note: In dataset evaluation, Kurma can visually resemble Samputa, Karkatta, or Varaha from certain camera angles.",
        ],
        "uses": ["Tortoise (Kurma Avatar of Vishnu)", "Steadfastness and withdrawal"],
        "related": ["Matsya", "Varaha", "Samputa"],
    },
    "Matsya": {
        "display_name": "Matsya",
        "alt": ["Matsyam", "Fish"],
        "type": "double_hand",
        "sanskrit": "मत्स्य (Matsya)",
        "meaning": "Fish",
        "difficulty": "beginner",
        "desc": "One hand rests palm-down directly over the back of the other palm-down hand, with both thumbs extended outward to the sides like pectoral fins.",
        "steps": [
            "Hold one hand flat, palm facing downward, fingers straight and joined.",
            "Place the other hand flat palm-down directly on top of the back of the lower hand.",
            "Extend both thumbs outward to the sides like swimming fins.",
        ],
        "check": [
            "Are both hands stacked palm-down with both thumbs visibly extended to the sides?",
            "Note: In dataset testing, Varaha was frequently confused with Matsya, so check the thumb position carefully.",
        ],
        "uses": ["Fish swimming in water", "Matsya Avatar of Vishnu", "Water and aquatic creatures"],
        "related": ["Varaha", "Kurma", "Garuda"],
    },
    "Mayura": {
        "display_name": "Mayura",
        "alt": ["Mayuram", "Peacock"],
        "type": "single_hand",
        "sanskrit": "मयूर (Mayura)",
        "meaning": "Peacock",
        "difficulty": "beginner",
        "desc": "The tip of the ring finger joins the tip of the thumb while the index, middle, and little fingers extend straight and slightly separated like a peacock's crest.",
        "steps": [
            "Touch the tip of the ring finger cleanly to the tip of the thumb.",
            "Extend the index, middle, and little fingers straight upward with light poise.",
            "Keep the wrist lifted so the silhouette reads as a graceful bird's beak and crest.",
        ],
        "check": [
            "Is the thumb touching the ring finger (not the index finger as in Hamsasyam or middle finger as in Bramaram)?",
            "Are the index, middle, and little fingers extended upward?",
        ],
        "uses": ["Peacock and its neck", "Applying tilaka on the forehead", "Wiping away tears or scattering river water", "Famous or renowned things"],
        "related": ["Tripathaka", "Hamsasyam", "Bramaram"],
    },
    "Mrigasirsha": {
        "display_name": "Mrigashirsha",
        "alt": ["Mrigasirsha", "Mrigashirsham", "Deer Head"],
        "type": "single_hand",
        "sanskrit": "मृगशीर्ष (Mrigashirsha)",
        "meaning": "Head of a deer",
        "difficulty": "beginner",
        "desc": "The middle and ring fingers bend forward to meet the tip of the thumb while the index and little fingers extend upward like a deer's ears.",
        "steps": [
            "Extend all five fingers, then bend the middle and ring fingers together forward toward the palm.",
            "Bring the tip of the thumb to meet the tips of the bent middle and ring fingers.",
            "Keep the index finger and little finger lifted straight up.",
        ],
        "check": [
            "Are both the index and little fingers clearly upright while middle and ring fingers meet the thumb?",
            "Keep the central fingers aligned rather than separated (which shifts toward Simhamukham).",
        ],
        "uses": ["Deer's head", "Cheeks, women, or calling someone", "Costume, forest, or lute", "Drawing a tripundra mark on the forehead"],
        "related": ["Simhamukham", "Kilaka", "Hamsapaksha"],
    },
    "Mukulam": {
        "display_name": "Mukula",
        "alt": ["Mukulam", "Flower Bud"],
        "type": "single_hand",
        "sanskrit": "मुकुल (Mukula)",
        "meaning": "Closed flower bud",
        "difficulty": "beginner",
        "desc": "All five fingertips are gathered smoothly together into a single pointed bud.",
        "steps": [
            "Bring the tips of the index, middle, ring, and little fingers together to meet the tip of the thumb.",
            "Keep the fingers gently lengthened rather than clenched into a fist.",
            "Point the gathered fingertips cleanly upward or forward.",
        ],
        "check": [
            "Do all five fingertips touch at one point (unlike Padmakosha where they stay open in a hollow cup)?",
            "Are the fingers lengthened cleanly rather than curled inward like a fist?",
        ],
        "uses": ["Water-lily or lotus bud", "Eating food", "Manmatha (deity of love)", "Holding a seal, navel, or small offering"],
        "related": ["Padmakosha", "Alapadmam", "Samputa"],
    },
    "Mushti": {
        "display_name": "Mushti",
        "alt": ["Mushthi", "Fist"],
        "type": "single_hand",
        "sanskrit": "मुष्टि (Mushti)",
        "meaning": "Closed fist",
        "difficulty": "beginner",
        "desc": "All four fingers fold tightly into the palm with the thumb wrapped firmly across the middle of the folded fingers.",
        "steps": [
            "Curl the index, middle, ring, and little fingers neatly and firmly into the palm.",
            "Fold the thumb horizontally across the front of the folded index and middle fingers.",
            "Keep the wrist aligned and steady.",
        ],
        "check": [
            "Is the thumb folded across the fingers (unlike Sikharam where the thumb points straight upward)?",
            "Are all four fingers closed evenly?",
        ],
        "uses": ["Steadfastness and resolve", "Grasping hair or holding objects firmly", "Wrestling or strength"],
        "related": ["Sikharam", "Kapith", "Shivalinga"],
    },
    "Nagabandha": {
        "display_name": "Nagabandha",
        "alt": ["Nagabandham", "Serpent Tie"],
        "type": "double_hand",
        "sanskrit": "नागबन्ध (Nagabandha)",
        "meaning": "Intertwined serpents",
        "difficulty": "intermediate",
        "desc": "Two Sarpasirsha hands crossed at the wrists like a pair of intertwined cobras.",
        "steps": [
            "Form Sarpasirsha with both hands (palms slightly hollowed, joined fingertips bent gently forward like a cobra hood).",
            "Cross the forearms at the wrists so the two curved hands face outward symmetrically.",
            "Keep both hands visible inside the capture crop.",
        ],
        "check": [
            "Are both hands curved into Sarpasirsha (hollowed palms, bent fingertips)?",
            "Are the wrists crossed clearly in frame?",
        ],
        "uses": ["Pair of serpents", "Magical spells or bowers (atharvana / creepers)", "Sacred serpent motifs"],
        "related": ["Sarpasirsha", "Swastikam", "Kilaka"],
    },
    "Padmakosha": {
        "display_name": "Padmakosha",
        "alt": ["Padmakosham", "Lotus Bud Cup"],
        "type": "single_hand",
        "sanskrit": "पद्मकोश (Padmakosha)",
        "meaning": "Hollow lotus bud",
        "difficulty": "beginner",
        "desc": "All five fingers are separated and evenly curved inward around a hollow center, like a half-opened lotus bud or round fruit.",
        "steps": [
            "Spread all five fingers evenly.",
            "Curve every finger gently inward toward a central hollow space without letting the fingertips touch.",
            "Hold the palm cupped upward as if cradling a small round fruit.",
        ],
        "check": [
            "Are the fingertips separated around a hollow center (unlike Mukulam where all five tips touch)?",
            "Are all five fingers curved evenly (unlike Kangulam where the ring finger bends deeper)?",
        ],
        "uses": ["Fruits such as bilva, wood apple, or mango", "Lotus bud and bell-shaped flowers", "Circular offering bowl or food", "Cluster of flowers"],
        "related": ["Mukulam", "Alapadmam", "Kangulam"],
    },
    "Pasha": {
        "display_name": "Pasha",
        "alt": ["Pasham", "Noose / Cord"],
        "type": "double_hand",
        "sanskrit": "पाश (Pasha)",
        "meaning": "Noose or cord",
        "difficulty": "beginner",
        "desc": "Two Suchi hands with their raised index fingers bent and interlocked together like a chain link.",
        "steps": [
            "Form Suchi in both hands (index finger raised, other fingers closed under the thumb).",
            "Hook the two index fingers gently together at the center.",
            "Keep both hands evenly framed so the linked index fingers stand out clearly.",
        ],
        "check": [
            "Are the index fingers hooked together (unlike Kilaka which links the little fingers)?",
            "Are the other fingers closed neatly?",
        ],
        "uses": ["Quarrel or dispute", "A noose, rope, or chain", "Binding or connection"],
        "related": ["Suchi", "Kilaka", "Karkatta"],
    },
    "Pathaka": {
        "display_name": "Pataka",
        "alt": ["Pathaka", "Patakam", "Flag"],
        "type": "single_hand",
        "sanskrit": "पताक (Pataka)",
        "meaning": "Flag",
        "difficulty": "beginner",
        "desc": "The primary foundational single-hand gesture of Bharatanatyam: all four fingers are held straight and closely joined, with the thumb bent snugly against the side of the palm.",
        "steps": [
            "Extend the index, middle, ring, and little fingers completely straight and press them smoothly together with no gaps.",
            "Bend the thumb gently inward so it rests along the base of the index finger.",
            "Keep the palm flat and poised without stiffening the shoulder or wrist.",
        ],
        "check": [
            "Are the four fingers pressed together with no light gaps between them?",
            "Is the thumb bent neatly inward rather than stretched straight out (which forms Ardhachandran)?",
        ],
        "uses": ["Beginning a dance, clouds, and forest", "Forbidding or blessing", "River, wind, moonlight, and sunlight", "Opening a door, waves, and equality"],
        "related": ["Tripathaka", "Ardhachandran", "Sarpasirsha"],
    },
    "Pushpaputa": {
        "display_name": "Pushpaputa",
        "alt": ["Pushpaputam", "Handful of Flowers"],
        "type": "double_hand",
        "sanskrit": "पुष्पपुट (Pushpaputa)",
        "meaning": "Casket of flowers",
        "difficulty": "beginner",
        "desc": "Two Sarpasirsha hands placed side-by-side with their little-finger edges touching, palms facing upward like a cupped bowl holding flowers.",
        "steps": [
            "Form Sarpasirsha in both hands with palms slightly cupped upward.",
            "Bring the outer little-finger edges of both hands neatly together side by side.",
            "Keep the wrists level so both cupped palms form one wide receptacle.",
        ],
        "check": [
            "Are both palms facing upward side-by-side with little-finger edges touching?",
            "Ensure both hands fit comfortably inside one crop.",
        ],
        "uses": ["Offering flowers (pushpanjali) at the start of a performance", "Offering lamps (arati) or water", "Receiving fruit, blessings, or evening worship"],
        "related": ["Sarpasirsha", "Anjali", "Kapotham"],
    },
    "Sakata": {
        "display_name": "Shakata",
        "alt": ["Sakata", "Sakatam", "Cart / Chariot"],
        "type": "double_hand",
        "sanskrit": "शकट (Shakata)",
        "meaning": "Cart or demon stance",
        "difficulty": "intermediate",
        "desc": "A double-hand gesture built from Bhramara/Katakamukha variations with thumbs and middle fingers extended according to the classical treatise.",
        "steps": [
            "Position both hands symmetrically with the classical Shakata finger configuration taught in your lineage.",
            "Keep both hands clearly visible in the same frame so their double-hand symmetry is preserved.",
        ],
        "check": [
            "Ensure both hands are fully included in a single combined crop.",
            "Note: Classical treatises and Bharatanatyam schools vary in how Shakata is demonstrated; consult a teacher.",
        ],
        "uses": ["Rakshasas (demons) in narrative storytelling", "Heavy cart or dramatic force"],
        "related": ["Bramaram", "Katakavardhana", "Kurma"],
    },
    "Samputa": {
        "display_name": "Samputa",
        "alt": ["Samputam", "Casket / Covered Box"],
        "type": "double_hand",
        "sanskrit": "सम्पुट (Samputa)",
        "meaning": "Closed casket",
        "difficulty": "intermediate",
        "desc": "Two cupped Chakra/Sarpasirsha palms folded neatly one over the other to form a closed hollow vessel or jewel box.",
        "steps": [
            "Cup both palms gently as if holding a hidden gem inside.",
            "Place one cupped palm upside down directly over the other cupped palm so the fingertips meet around the rim.",
            "Keep the closed rounded shape steady in the frame.",
        ],
        "check": [
            "Do the two cupped hands meet to form a closed vessel?",
            "Note: Samputa and Kurma can look similar from certain angles; verify finger curvature.",
        ],
        "uses": ["Concealing precious objects", "A jewel casket or closed box"],
        "related": ["Kurma", "Kapotham", "Pushpaputa"],
    },
    "Sarpasirsha": {
        "display_name": "Sarpashirsha",
        "alt": ["Sarpasirsha", "Sarpashirsham", "Serpent Hood"],
        "type": "single_hand",
        "sanskrit": "सर्पशीर्ष (Sarpashirsha)",
        "meaning": "Cobra hood",
        "difficulty": "beginner",
        "desc": "Formed from Pathaka by gently hollowing the palm and bending the tips of all four joined fingers forward like the raised hood of a serpent.",
        "steps": [
            "Begin with Pathaka (all four fingers joined, thumb tucked beside the palm).",
            "Gently cup the center of the palm and curve the top joints of the four joined fingers forward.",
            "Keep the four fingers pressed together without gaps.",
        ],
        "check": [
            "Are the four fingers still tightly joined while curving forward into a hood?",
            "A slight three-quarter angle helps show the cupped palm compared to flat Pathaka.",
        ],
        "uses": ["Cobra or serpent", "Offering water or sandalwood paste", "Sprinkling, nourishing, or elephant's forehead", "Gentle caress"],
        "related": ["Pathaka", "Nagabandha", "Pushpaputa"],
    },
    "Shanka": {
        "display_name": "Shankha",
        "alt": ["Shanka", "Shankham", "Conch Shell"],
        "type": "double_hand",
        "sanskrit": "शङ्ख (Shankha)",
        "meaning": "Sacred conch shell",
        "difficulty": "beginner",
        "desc": "The fingers of one hand wrap around the thumb of the other hand while the other thumb touches the extended fingertip, forming the sacred conch shell of Vishnu.",
        "steps": [
            "Hold the left thumb upright and wrap the four fingers of the right hand snugly around it.",
            "Bring the right thumb to touch the tip of the extended left index/middle fingers.",
            "Hold both hands cleanly together at chest level.",
        ],
        "check": [
            "Is one thumb clearly enclosed by the opposite hand's fingers while the other thumb meets the fingertips?",
            "Frame both hands closely together without cropping the wrists.",
        ],
        "uses": ["Sacred conch shell (Panchajanya of Vishnu)", "Temple ritual and auspicious announcement"],
        "related": ["Chakra", "Shivalinga", "Karkatta"],
    },
    "Shivalinga": {
        "display_name": "Shivalinga",
        "alt": ["Shivalingam", "Lingam"],
        "type": "double_hand",
        "sanskrit": "शिवलिङ्ग (Shivalinga)",
        "meaning": "Sacred emblem of Shiva",
        "difficulty": "beginner",
        "desc": "The left hand forms an upward-facing Ardhachandra palm (the pedestal) while the right hand rests on it in Shikhara with the thumb pointing upright.",
        "steps": [
            "Hold the left hand palm-up in Ardhachandra (four fingers together, thumb extended).",
            "Form Shikhara in the right hand (closed fist with the thumb pointing straight up).",
            "Rest the base of the right Shikhara hand steadily upon the center of the left palm.",
        ],
        "check": [
            "Is the left palm open and upward-facing beneath the right Shikhara fist?",
            "Is the right thumb pointing cleanly straight up?",
        ],
        "uses": ["Lord Shiva and the sacred Shivalinga", "Devotional temple imagery"],
        "related": ["Sikharam", "Ardhachandran", "Shanka"],
    },
    "Shukatundam": {
        "display_name": "Shukatunda",
        "alt": ["Shukatundam", "Parrot Beak"],
        "type": "single_hand",
        "sanskrit": "शुकतुण्ड (Shukatunda)",
        "meaning": "Beak of a parrot",
        "difficulty": "intermediate",
        "desc": "Formed from Tripathaka by additionally bending the index finger downward, leaving the middle and little fingers upright while the index and ring fingers bend.",
        "steps": [
            "Begin in Tripathaka (ring finger bent, other fingers straight).",
            "Curve the index finger downward as well, keeping the middle and little fingers upright.",
            "Keep the thumb bent against the palm.",
        ],
        "check": [
            "Are both the index and ring fingers bent while the middle and little fingers stay extended?",
            "Avoid letting the fingertips touch the thumb.",
        ],
        "uses": ["Shooting an arrow or throwing a spear", "Recalling past memories", "Violent emotion or dramatic emphasis", "Parrot beak"],
        "related": ["Tripathaka", "Aralam", "Ardhapathaka"],
    },
    "Sikharam": {
        "display_name": "Shikhara",
        "alt": ["Sikharam", "Shikharam", "Peak / Spire"],
        "type": "single_hand",
        "sanskrit": "शिखर (Shikhara)",
        "meaning": "Peak or summit",
        "difficulty": "beginner",
        "desc": "Formed from Mushti by raising the thumb straight upward while the four fingers remain firmly closed into the palm.",
        "steps": [
            "Curl the index, middle, ring, and little fingers neatly into a tight fist.",
            "Extend the thumb straight upward from the side of the closed fingers.",
            "Hold the wrist upright and steady.",
        ],
        "check": [
            "Is the thumb pointing straight up (unlike Mushti where it folds across the fingers)?",
            "Is the index finger folded inside the fist (unlike Kapith where it arches over the thumb)?",
        ],
        "uses": ["Holding a bow or pillar", "Heroism, certainty, and silence", "Temple spire, tooth, or questioning", "Embrace or ringing a bell"],
        "related": ["Mushti", "Kapith", "Shivalinga"],
    },
    "Simhamukham": {
        "display_name": "Simhamukha",
        "alt": ["Simhamukham", "Lion Face"],
        "type": "single_hand",
        "sanskrit": "सिंहमुख (Simhamukha)",
        "meaning": "Face of a lion",
        "difficulty": "intermediate",
        "desc": "The tips of the middle and ring fingers touch the tip of the thumb with a slightly wider arched opening while the index and little fingers stand upright like a lion's ears.",
        "steps": [
            "Bring the tips of the middle and ring fingers down to meet the tip of the thumb cleanly.",
            "Extend the index and little fingers straight upward.",
            "Keep the fingers poised and open rather than flattened, suggesting a lion's face.",
        ],
        "check": [
            "Do the middle and ring fingertips meet the thumb tip cleanly while index and little fingers point upward?",
            "Notice the subtle contour difference from Mrigasirsha and check with a teacher.",
        ],
        "uses": ["Lion, elephant, or hare", "Coral, pearl, or lotus garland", "Sacred fire offering (homa) and fragrance", "Rectitude and nobility"],
        "related": ["Mrigasirsha", "Katakamukha_1", "Hamsasyam"],
    },
    "Suchi": {
        "display_name": "Suchi",
        "alt": ["Soochi", "Needle"],
        "type": "single_hand",
        "sanskrit": "सूचि (Suchi)",
        "meaning": "Needle",
        "difficulty": "beginner",
        "desc": "The index finger points straight upward while the middle, ring, and little fingers fold into the palm and are held down by the thumb.",
        "steps": [
            "Curl the middle, ring, and little fingers neatly into the palm.",
            "Fold the thumb over the middle finger to hold the curled fingers closed.",
            "Extend the index finger completely straight upward.",
        ],
        "check": [
            "Is the thumb tucked over the folded fingers (unlike Chandrakala where the thumb stretches outward)?",
            "Is the index finger straight and unbent?",
        ],
        "uses": ["The number one and the Supreme Being (Parabrahman)", "City, world, sun, or saying 'that' / 'which'", "Lightning, threatening, or slimness", "Umbrella handle or drumstick"],
        "related": ["Chandrakala", "Pasha", "Tamarachudam"],
    },
    "Swastikam": {
        "display_name": "Swastika",
        "alt": ["Swastikam", "Auspicious Cross"],
        "type": "double_hand",
        "sanskrit": "स्वस्तिक (Swastika)",
        "meaning": "Auspicious crossed palms",
        "difficulty": "beginner",
        "desc": "Two Pathaka hands crossed smoothly at the wrists, palms facing outward or inward as required by the choreography.",
        "steps": [
            "Form crisp Pathaka in both hands with all four fingers joined and thumbs tucked.",
            "Cross the forearms at the wrists so the two open palms form a symmetrical V-like cross.",
            "Keep both hands fully inside the frame.",
        ],
        "check": [
            "Are both hands flat Pathaka crossed at the wrists (rather than Katrimukha as in Kartariswastika)?",
            "Are both sets of fingers completely visible without edge clipping?",
        ],
        "uses": ["Crocodile", "Timid speech or dispute", "Praising or auspicious symmetry"],
        "related": ["Pathaka", "Kartariswastika", "Katakavardhana"],
    },
    "Tamarachudam": {
        "display_name": "Tamrachuda",
        "alt": ["Tamarachudam", "Tamrachudam", "Rooster Crest"],
        "type": "single_hand",
        "sanskrit": "ताम्रचूड (Tamrachuda)",
        "meaning": "Rooster / cock",
        "difficulty": "intermediate",
        "desc": "Formed from Suchi by curving the raised index finger downward into a hook like a rooster's crest while the other fingers stay closed under the thumb.",
        "steps": [
            "Begin in Suchi (index finger upright, middle/ring/little fingers closed under the thumb).",
            "Bend the upper joints of the index finger firmly into a curved hook.",
            "Keep the other fingers neatly folded.",
        ],
        "check": [
            "Is the index finger distinctly curved like a hook (unlike straight Suchi)?",
            "Are the other three fingers securely folded?",
        ],
        "uses": ["Rooster (cock)", "Crane, crow, camel, or calf", "A writing pen"],
        "related": ["Suchi", "Chandrakala", "Aralam"],
    },
    "Tripathaka": {
        "display_name": "Tripataka",
        "alt": ["Tripathaka", "Tripatakam", "Three Parts of a Flag"],
        "type": "single_hand",
        "sanskrit": "त्रिपताक (Tripataka)",
        "meaning": "Three parts of a flag",
        "difficulty": "beginner",
        "desc": "Formed directly from Pathaka by bending only the ring finger downward while the index, middle, and little fingers stay straight and upright.",
        "steps": [
            "Start with a crisp Pathaka hand (all four fingers straight, thumb bent inward).",
            "Bend only the ring finger cleanly downward from the knuckle joint.",
            "Keep the index, middle, and little fingers extended straight without curling the little finger down.",
        ],
        "check": [
            "Is the little finger still standing upright (if the little finger also bends, it becomes Ardhapathaka)?",
            "Keep the ring finger clearly bent so it differs visibly from Pathaka.",
        ],
        "uses": ["Crown and tree", "Vajra (thunderbolt) and Indra", "Ketaki flower, lamp flame, and pigeon", "Drawing a decorative line on the face or arrow"],
        "related": ["Pathaka", "Ardhapathaka", "Mayura"],
    },
    "Trishulam": {
        "display_name": "Trishula",
        "alt": ["Trishulam", "Trident"],
        "type": "single_hand",
        "sanskrit": "त्रिशूल (Trishula)",
        "meaning": "Trident",
        "difficulty": "beginner",
        "desc": "The thumb folds across to hold down the little finger while the index, middle, and ring fingers extend straight upward like the three prongs of a trident.",
        "steps": [
            "Bend the little finger down into the palm and place the thumb over it to hold it down.",
            "Extend the index, middle, and ring fingers straight upward, slightly separated or close depending on your school.",
            "Hold the wrist steady so the three raised fingers read clearly.",
        ],
        "check": [
            "Are the three central fingers (index, middle, ring) clearly upright?",
            "Is the thumb securely holding down the little finger?",
        ],
        "uses": ["Trident of Lord Shiva", "Bilva leaf (three-lobed sacred leaf)", "The number three and sacred triads"],
        "related": ["Pathaka", "Tripathaka", "Shivalinga"],
    },
    "Varaha": {
        "display_name": "Varaha",
        "alt": ["Varaham", "Boar Avatar"],
        "type": "double_hand",
        "sanskrit": "वराह (Varaha)",
        "meaning": "Boar (Varaha Avatar)",
        "difficulty": "intermediate",
        "desc": "Two Mrigasirsha hands placed one upon the other (back to palm or side-aligned according to treatise) to depict the Varaha Avatar of Vishnu.",
        "steps": [
            "Form Mrigasirsha in both hands.",
            "Place one hand over the other with the raised index and little fingers aligned cleanly.",
            "Keep both hands well lit and clearly visible in a single combined crop.",
        ],
        "check": [
            "Note: In the V2 archive's historical test report, Varaha had low recall (18.8%) and was frequently confused with Matsya (223 times) and Kurma (26 times).",
            "Because of this known model limitation, verify Varaha carefully with written instructions and a teacher rather than relying on the classifier alone.",
        ],
        "uses": ["Varaha Avatar (boar incarnation of Vishnu)", "Mythological narratives of rescuing the earth"],
        "related": ["Matsya", "Kurma", "Mrigasirsha"],
    },
}


def slugify_label(label: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")


def _load_class_order() -> list[str]:
    return json.loads((METADATA_DIR / "classes.json").read_text(encoding="utf-8"))


def _build_catalog() -> list[dict]:
    classes = _load_class_order()
    assert len(classes) == 50, f"Expected 50 mudra classes, got {len(classes)}"
    assert set(classes) == set(_MUDRA_SPECS.keys()), (
        f"Catalog mismatch with classes.json: {set(classes) ^ set(_MUDRA_SPECS.keys())}"
    )

    records: list[dict] = []
    for idx, model_label in enumerate(classes):
        spec = _MUDRA_SPECS[model_label]
        slug = slugify_label(model_label)
        records.append({
            "id": f"mudra-{idx:02d}-{slug}",
            "class_index": idx,
            "slug": slug,
            "model_label": model_label,
            "display_name": spec["display_name"],
            "alternative_names": spec["alt"],
            "gesture_type": spec["type"],
            "sanskrit_term": spec["sanskrit"],
            "traditional_meaning": spec["meaning"],
            "description": spec["desc"],
            "construction_steps": spec["steps"],
            "self_check_guidance": spec["check"],
            "cultural_uses": spec["uses"],
            "difficulty": spec["difficulty"],
            "related_slugs": [slugify_label(lbl) for lbl in spec["related"] if lbl in _MUDRA_SPECS],
            "references": SHARED_REFERENCES,
            "recognition_supported": True,
            "reference_image_url": None,
            "reference_image_status": "pending_licensed_reference",
            "reference_image_note": (
                "Licensed instructional hand photography is pending rights clearance. "
                "AI-generated hands are intentionally excluded from mudra teaching references to preserve anatomical and cultural accuracy."
            ),
            "review_status": "team_curated_pending_practitioner_review",
        })
    return records


MUDRA_CATALOG: list[dict] = _build_catalog()
MUDRA_BY_SLUG: dict[str, dict] = {m["slug"]: m for m in MUDRA_CATALOG}
MUDRA_BY_LABEL: dict[str, dict] = {m["model_label"]: m for m in MUDRA_CATALOG}

# Build fast lookup for alternative names & case-insensitive spellings
_ALIAS_INDEX: dict[str, dict] = {}
for _m in MUDRA_CATALOG:
    _ALIAS_INDEX[_m["slug"]] = _m
    _ALIAS_INDEX[_m["model_label"].lower()] = _m
    _ALIAS_INDEX[_m["display_name"].lower()] = _m
    for _alt in _m["alternative_names"]:
        _ALIAS_INDEX[_alt.lower()] = _m


def resolve_mudra(query: str | None) -> dict | None:
    """Resolve a model label, slug, display name, or alternative spelling to its MudraRecord."""
    if not query:
        return None
    q = query.strip().lower()
    if q in _ALIAS_INDEX:
        return _ALIAS_INDEX[q]
    slug = slugify_label(q)
    return MUDRA_BY_SLUG.get(slug)


def search_mudras(
    *,
    q: str = "",
    gesture_type: str | None = None,
    difficulty: str | None = None,
) -> list[dict]:
    query = q.strip().lower()
    results = []
    for m in MUDRA_CATALOG:
        if gesture_type and gesture_type != "all" and m["gesture_type"] != gesture_type:
            continue
        if difficulty and difficulty != "all" and m["difficulty"] != difficulty:
            continue
        if query:
            haystack = " ".join([
                m["model_label"],
                m["display_name"],
                " ".join(m["alternative_names"]),
                m["traditional_meaning"],
                m["description"],
                " ".join(m["cultural_uses"]),
            ]).lower()
            if query not in haystack:
                continue
        results.append(m)
    return results
