"""Original beginner exercises with institutional reading references."""
from .content import AUTOMATED

CRAFTS = ("Office of the Development Commissioner (Handicrafts), Folk Painting",
          "https://www.handicrafts.nic.in/CmsUpload/2039201602393132craftprocess.pdf#page=68")
NCERT = ("NCERT, Living Art Traditions of India", "https://ncert.nic.in/textbook/pdf/lhfa108.pdf")
WARLI = ("IGNCA, Ethnographic Collection", "https://ignca.gov.in/divisionss/kalanidhi/cultural-archive/ethnographic-collection/")
GOND = ("IGNCA, The Gond or Koiture Cultural Roots", "https://ignca.gov.in/divisionss/janapada-sampada/tribal-art-culture/adivasi-art-culture/the-gond-or-koiture-cultural-roots/")

CONTEXT = {
    "warli": ("Western India", "Warli communities in western India have painted on walls as part of ceremonial and social life. The IGNCA archive includes examples on cloth and paper. The exercises here use a few everyday subjects and a simple geometric vocabulary.", (WARLI, NCERT)),
    "madhubani": ("Mithila, Bihar", "Mithila painting has strong links to women's wall and floor painting for occasions such as weddings. Its practice also extends to paper, cloth and many contemporary subjects. Line, colour and the use of open space vary between makers and approaches.", (NCERT, CRAFTS)),
    "gond": ("Central India", "The term Gond covers diverse communities and forms of expression. IGNCA discusses Pardhan artist Jangarh Singh Shyam and the painting practice known as Jangarh Kalam. The patterns in these lessons are classroom studies in repetition and variation.", (GOND, NCERT)),
    "pattachitra": ("Odisha", "These lessons focus on Odisha's cloth painting practice. Narrative panels and work associated with Jagannath are examples within this tradition. Compare two documented works before drawing conclusions about a particular motif. Bengal's related term refers to distinct regional practices.", (CRAFTS, NCERT)),
    "kalamkari": ("Andhra Pradesh", "Kalamkari textile work includes hand-drawn work associated with Srikalahasti and block-printed work associated with Machilipatnam. In these lessons, paper or cotton stands in for the more involved professional cloth preparation and dyeing process.", (CRAFTS,)),
    "pottery": ("Across India", "Pottery spans many regional practices, from hand-built and wheel-thrown vessels to fired terracotta figures. Local clays, tools, forms and uses vary. The exercises focus on studio hand-building, with air-dry clay as a simple classroom option.", (NCERT,)),
}


def lesson(id_, art, stage, title, minutes, materials, goal, steps, note, practice):
    return {
        "id": id_, "title": title, "art_form": art, "stage": stage, "summary": goal,
        "minutes": minutes, "materials": materials, "steps": steps, "technique_note": note,
        "practice": practice, "status": "available", "automated_supported": art in AUTOMATED,
        "sources": sources(art),
    }


def sources(art):
    return [{"title": name, "url": url} for name, url in CONTEXT[art][2]]


LESSONS = [
    lesson("l-1", "warli", "Foundation", "Getting Started with Warli", 15, ["Brown card", "White gel pen or opaque white paint", "Scrap paper"],
           "Practise a steady white line and build a small repeating border.",
           ["Test the white mark on scrap. If paint pools, lift some paint from the brush before the next stroke.", "Draw two guide lines with a little space between them, then repeat a row of open triangles between them.", "Make a second border with one dot between every two triangles. View both strips at arm's length."],
           "Keep guides light and let a wet mark dry before touching it. White on earth is a starting point for this exercise.",
           "Draw one five-repeat border freehand. Circle the gap you would adjust in a second attempt."),
    lesson("l-2", "warli", "Technique", "Basic Shapes and Motifs", 18, ["Brown paper", "White pen", "Pencil"],
           "Use circles, triangles and lines to sketch a small scene.",
           ["Draw three thumbnail frames about a thumb long.", "Use a circle for the sun, a triangle roof over a low wall, and branching lines for a tree.", "Move the tree and hut in your next frame. Compare how the same symbols read in a new layout."],
           "If shapes merge into one white patch, leave a small ground-coloured gap at the join.",
           "Choose a thumbnail and redraw it twice as large, keeping one deliberate open area."),
    lesson("l-3", "warli", "Technique", "Human Figures", 20, ["Brown card", "Pencil", "White gel pen or white paint"],
           "Build a figure from two joined triangles and make the pose readable.",
           ["Place a small round head. Below it, draw a top triangle pointing down and a bottom triangle pointing up so the tips touch.", "Add two arms near the shoulders and two legs below the lower triangle. Angle the elbows and knees to suggest walking.", "Repeat with a standing figure and a dancing figure. Keep their overall size similar and change the angles of the limbs."],
           "Check that the waist join reads in silhouette and that arms stay distinct from the torso. Vary proportions to see which poses read clearly.",
           "Draw three figures across a narrow strip. Ask someone to identify each action before reading your labels."),
    lesson("l-4", "warli", "Guided practice", "Nature and Daily Life Themes", 22, ["Brown card", "White pen", "Scrap paper"],
           "Tell a small everyday story using a tree, a shelter and a moving figure.",
           ["Choose an action you observed today. Sketch where it takes place with only two shapes.", "Add one figure doing the action and one feature that situates it, such as a branching tree.", "Add a thin ground line or a sequence of short marks. Try one version with the figure closer to the centre."],
           "Change position before adding detail when the actor and action are hard to pick out.",
           "Make a postcard-sized scene and write one sentence describing the action it shows."),
    lesson("l-5", "warli", "Independent study", "Putting a Composition Together", 30, ["Brown card", "White paint or pen", "Pencil"],
           "Compose a complete scene and revise its spacing after looking at a reference.",
           ["Plan a title and three thumbnail compositions.", "Choose one plan and mark the main group first. Leave space around it before adding secondary figures and trees.", "Finish a narrow border, then photograph the whole sheet in even light. Compare spacing with a reference."],
           "Busy places may benefit from a pause. Compare the balance of large shapes before adjusting small details.",
           "Make a second version with a different focal area and record which composition reads more clearly."),
    lesson("madhubani-border", "madhubani", "Foundation", "Draw a Double-Line Border", 20, ["Paper", "Pencil", "Fine black pen"],
           "Draw two parallel outlines and space an alternating motif.",
           ["Trace a hand-sized rectangle with a light pencil. Draw a second rectangle just inside it.", "Mark the centres of five motif repeats on one side before inking them. Alternate a leaf and a short hatch pair.", "Continue around a corner by planning one corner motif first, then redistribute the repeats."],
           "Watch the gap between lines. A slow continuous stroke often reads more clearly than several short corrections.",
           "Make a second strip with the same motifs and a wider gutter. Choose which spacing suits a small composition."),
    lesson("madhubani-fish", "madhubani", "Independent study", "Compose a Fish and Leaf Study", 30, ["Paper", "Black pen", "Two coloured pencils"],
           "Organise a fish, leaves and a narrow border around a visual focus.",
           ["Sketch a fish with an oval body and a fan-shaped tail. Draw a second line just inside the body.", "Place three leaves and fill each section with a short parallel-line pattern. Leave a few spaces open until the overall rhythm reads.", "Choose two colours for alternating areas and draw the frame last. Compare your spacing with a credited Mithila work."],
           "A motif can carry different meanings across works. For this exercise, focus on the effect of placement and line rhythm.",
           "Make two small variations with a denser and a lighter fill. Photograph the one you want to discuss."),
    lesson("gond-patterns", "gond", "Foundation", "Build a Pattern Vocabulary", 20, ["Paper", "Fine pen", "Two coloured pencils"],
           "Practise three repeat patterns that follow the shape of a form.",
           ["Draw three curved bands the width of a thumb.", "Fill one with dots, one with short dashes and one with paired lines. Curve their rows along the edge rather than placing them in a straight grid.", "Vary the space in one row and compare how the pattern changes as the band gets narrower."],
           "Try connecting your eyes along one row. If it jumps, increase the gap between rows.",
           "Fill a leaf-like shape with two patterns and keep their meeting line easy to see."),
    lesson("gond-bird", "gond", "Independent study", "Fill a Bird with Rhythm", 30, ["Paper", "Pen", "Coloured pencils"],
           "Use repeating marks to follow the direction of a simple bird outline.",
           ["Draw a bird silhouette and split it into wing, body and tail.", "Select one directional pattern per area. Work from a boundary inward and stop after each row to check its curve.", "Add one contrasting colour and compare the continuity of your pattern with a documented Gond painting."],
           "Use the reference to see how another maker arranges marks. Design your own repeats for this classroom study.",
           "Redraw the wing at half size and simplify the fill while keeping the same direction."),
    lesson("pattachitra-lines", "pattachitra", "Foundation", "Practise Line and Eye Construction", 22, ["Smooth paper", "Pencil", "Fine brush or pen"],
           "Draw one decisive profile line and a short series of stylised eyes.",
           ["Test a thin curve on scrap. Move slowly through the curve with a relaxed wrist.", "Place the corners of an eye first. Connect them with two curves and add a pupil slightly to one side.", "Draw a simple profile study. Place the eye and one eyebrow with pencil before committing to ink."],
           "Eye treatment varies with the subject and painter. Keep this study focused on stable, clear lines.",
           "Draw three eye variations over the same guide width. Compare the shapes of the outer corners."),
    lesson("pattachitra-panel", "pattachitra", "Independent study", "Frame a Narrative Panel", 30, ["Paper", "Fine brush or pen", "Red and yellow pencils"],
           "Frame one small scene and use line weight to organise its details.",
           ["Plan a small scene with two subjects and a clear shared action.", "Reserve a border before you work. Ink the main outlines, then add finer lines to indicate folds or details.", "Add flat areas of colour and review how the border leads the eye back to the subjects."],
           "Look at a credited Odisha work for a way to frame a scene. Use an everyday subject for this classroom exercise.",
           "Draft a second panel with the same border and a different arrangement of subjects."),
    lesson("kalamkari-pattern", "kalamkari", "Foundation", "Plan a Textile Repeat", 20, ["Paper or a cotton scrap", "Pencil", "Water-based fabric marker if using cloth"],
           "Test repeated leaf outlines and observe how the surface changes the mark.",
           ["Draw a row of pencil guide points. Sketch one leaf on scrap before outlining your first motif.", "Repeat the leaf along the guides, changing every second leaf's direction.", "If using cotton, check a mark on the back for bleed-through and let the material dry flat."],
           "A cloth study with markers is a classroom exercise. It uses a simpler process than preparing, mordanting and dyeing cloth.",
           "Make a two-row repeat. Match the gap between rows to the gap between your leaves."),
    lesson("kalamkari-panel", "kalamkari", "Independent study", "Draw a Flowing Floral Panel", 30, ["Paper", "Pencil", "Two pens or coloured pencils"],
           "Arrange a curved stem and repeated leaves in a narrow textile study.",
           ["Sketch a gentle S-shape as the stem. Place leaves at intervals on alternate sides.", "Outline the leaves with fine lines and fill from the stem outward, leaving a little space at each tip.", "Draw a second version as a repeat on paper. See whether the stem joins cleanly at the edges."],
           "Work on paper to practise layout before committing to cloth and a slower process.",
           "Join two panels edge to edge and revise one seam to make the repeat continuous."),
    lesson("pottery-pinch", "pottery", "Foundation", "Shape a Small Pinch Pot", 25, ["Soft air-dry clay", "Washable board", "Small bowl of water", "Towel"],
           "Make a small open vessel with an even wall and a rounded rim.",
           ["Roll a plum-sized ball and press a thumb into the middle, keeping a base under it.", "Turn the ball a little at a time while gently pinching between thumb and fingers. Compare the wall thickness as you work.", "Smooth the rim lightly and put the piece on a flat board to dry according to the clay instructions."],
           "If the rim splits while shaping, ease the pressure and smooth it gently. Keep classroom air-dry clay pieces decorative.",
           "Make two test pots of the same width and compare which rim stays round during drying."),
    lesson("pottery-coil", "pottery", "Independent study", "Join Coils into a Low Vessel", 35, ["Soft air-dry clay", "Washable board", "Blunt scoring tool", "Towel"],
           "Join even coils and look for weak points before drying.",
           ["Flatten a clay disc for a base. Roll two even ropes with your palms on the board.", "Follow your clay maker's joining instructions. Attach the first coil and blend both sides of the seam with your fingers.", "Stack the second coil, placing its join away from the first. Smooth the rim and leave it to dry as directed."],
           "Work with damp clay and wipe the work surface. Avoid sanding dry clay in this beginner exercise.",
           "Shape a second short vessel and compare where the two walls are thinnest."),
]
LESSON_BY_ID = {item["id"]: item for item in LESSONS}
