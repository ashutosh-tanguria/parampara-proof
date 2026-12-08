"""Original exercises and glossary entries for the reviewed public course corpus."""
from .coach_knowledge import Document, Source
from .lessons import LESSON_BY_ID

PRACTICE = {
    "l-3": ("Warli group scene spacing", "Try three small studies in which the spacing between figures changes. "
            "Repeat a pose first, then vary the direction or angle to make an action readable. Compare rhythm and legibility.",
            ("समूह", "अंतर", "figure spacing")),
    "madhubani-border": ("Mithila border rhythm", "Make a strip of repeating marks before surrounding the whole drawing. "
                         "Check how the rhythm changes at a corner and leave room to turn the pattern deliberately.",
                         ("दोहराव", "किनारा", "corner pattern")),
    "gond-patterns": ("Gond contour and texture study", "Try three fill samples in identical outlines. "
                     "Keep one variable the same, such as the interval between dots, and vary direction or scale.",
                     ("बिंदु", "बनावट", "texture spacing")),
    "pattachitra-lines": ("Pattachitra line-weight study", "Repeat a small outline and vary the line weight on paper. "
                          "Compare how the outer contour reads before trying finer marks inside it.",
                          ("रेखा", "बाहरी", "line weight")),
    "kalamkari-pattern": ("Kalamkari motif as a repeat unit", "Draw a motif on paper and use it as a repeat unit. "
                          "Check the outer edge of each repeat to see where adjacent marks meet or leave a gap.",
                          ("छपाई", "दोहराव", "repeat unit")),
    "pottery-pinch": ("Pinch pot wall consistency", "Rotate the form while making small pinches. "
                     "Compare the rim and neighboring wall by touch while the clay is workable. "
                     "Use your clay supplier's drying and firing guidance for the material you actually use.",
                     ("मिट्टी", "मोटाई", "wall thickness")),
}


def supplement():
    for lesson_id, (title, content, terms) in PRACTICE.items():
        lesson = LESSON_BY_ID[lesson_id]
        yield Document(document_id=f"studio-{lesson_id}", art_form=lesson["art_form"], topic="practice",
                       title=title, content=content, difficulty="intermediate", lesson_ids=(lesson_id,), tags=terms,
                       sources=(Source(title=lesson["title"], url=f"/learn/{lesson_id}", source_type="team_authored_lesson"),))
