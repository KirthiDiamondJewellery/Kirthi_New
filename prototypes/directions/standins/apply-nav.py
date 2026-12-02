"""Replaces the Atelier's opening section with the piece-as-navigation component.
Run once from prototypes/directions: python3 standins/apply-nav.py
"""
from pathlib import Path

here = Path(__file__).resolve().parent
src = here.parent / "src" / "b.html"
html = src.read_text()
nav = (here / "piece-nav.html").read_text()

if "data-pn" in html:
    start = html.index("<!-- The piece as navigation.")
    end = html.index("</script>", start) + len("</script>")
else:
    start = html.index('<section class="hero"')
    end = html.index("</section>", start) + len("</section>")
html = html[:start] + nav.strip() + html[end:]

# Give the five-stage sequence an anchor the navigation can scroll to.
html = html.replace('<section class="stages" data-progress', '<section class="stages" id="making" data-progress') if 'id="making"' not in html else html
src.write_text(html)
print("piece navigation placed")
