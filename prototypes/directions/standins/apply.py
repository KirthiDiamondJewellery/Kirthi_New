"""Puts the stand-in photographs into the Atelier prototype's media slots.

Each slot keeps its label, prefixed with "Stand-in", so nobody mistakes one for a
Kirthi photograph. Run once from prototypes/directions: python3 standins/apply.py
"""
import re
from pathlib import Path

src = Path(__file__).resolve().parent.parent / "src" / "b.html"
html = src.read_text()

# label fragment -> stand-in file
MAP = [
    ("Film. A muted loop from the workshop bench", "hand-filing-a-ring-at-olerti"),
    ("Photograph. Stones laid out beside their reports", "a-jeweller-s-loupe"),
    ("Drawing. The design, dimensioned to the stone", "olertis-custom-jewelry-ring-"),
    ("Film. Building the structure at the bench", "handmade-gold-necklace"),
    ("Film. Setting under the loupe", "diamond-cutter-amsterdam"),
    ("Photograph. The finished piece beside its drawing", "diamond-ring-by-ernst-vikne"),
    ("Photograph. The finished piece. 4:5", "diamond-ring-by-stephend9"),
    ("Drawing. The designer's sketch. 4:5", "carving-a-jewel"),
    ("Photograph. Two reports side by side", "a-jeweller-s-loupe"),
    ("Photograph. To accompany the article", "cutting-silver"),
    ("Film still. Hand hammering", "handmade-gold-necklace"),
    ("Photograph. Hero, the piece alone", "diamond-ring-by-stephend9"),
    ("Photograph. On the body, for scale", "diamond-ring-by-ernst-vikne"),
    ("Film. The piece turning", "diamond-ring-by-stephend9"),
    ("Photograph. Macro detail of the setting", "diamond-ring-by-ernst-vikne"),
    ("Photograph. This piece, finished", "diamond-ring-by-stephend9"),
    ("Drawing. The sketch for this piece", "olertis-custom-jewelry-ring-"),
    ("Photograph. A GIA report beside an IGI report", "a-jeweller-s-loupe"),
]

count = 0
for label, file in MAP:
    pattern = re.compile(r'<div class="slot"([^>]*?)data-label="' + re.escape(label) + r'([^"]*)"([^>]*)>')

    def put(m, file=file, label=label):
        attrs = m.group(1) + m.group(3)
        if "data-standin" in attrs:
            return m.group(0)
        return (
            f'<div class="slot" data-standin{m.group(1)}data-label="Stand-in. {label}{m.group(2)}"{m.group(3)}>'
            f'<img src="standins/{file}.jpg" alt="" loading="lazy" decoding="async">'
        )

    html, n = pattern.subn(put, html)
    count += n

src.write_text(html)
print("slots filled:", count)
