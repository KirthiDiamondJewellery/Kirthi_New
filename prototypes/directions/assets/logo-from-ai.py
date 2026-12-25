"""Makes a transparent logo.png from the owner's Illustrator file without redrawing it.

The file has two artboards carrying the same logo on two slightly different ground
tints. Rendered at the same size, the logo's own pixels are identical on both and the
ground's are not, so the difference between the two renders separates logo from ground
exactly. The logo's soft drop shadow belongs to the ground and is left out, except for a faint,
ragged rest at the right of the K's stem.

Usage:
  pdftoppm -r 300 -png KIRTHI_Logo.ai hi        # writes hi-1.png and hi-2.png
  python3 logo-from-ai.py hi-1.png hi-2.png <output-dir>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

one, two, out = sys.argv[1], sys.argv[2], Path(sys.argv[3])
a = np.asarray(Image.open(one).convert("RGB")).astype(np.int16)
b = np.asarray(Image.open(two).convert("RGB")).astype(np.int16)
h, w, _ = a.shape

# Work only around the logo: toward the page corners the two grounds converge.
y0, y1, x0, x1 = int(h * 0.22), int(h * 0.76), int(w * 0.34), int(w * 0.68)
a, b = a[y0:y1, x0:x1], b[y0:y1, x0:x1]
diff = np.abs(a - b).sum(axis=2).astype(np.float32)

alpha = np.clip((5.0 - diff) / 3.0, 0, 1)  # 0 on the ground and its shadow, 1 on the logo
rgba = np.dstack([a.astype(np.uint8), (alpha * 255).astype(np.uint8)])
logo = Image.fromarray(rgba, "RGBA")

ys, xs = np.where(alpha > 0.5)
pad = 16
logo = logo.crop((max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad, logo.width), min(ys.max() + pad, logo.height)))
out.mkdir(parents=True, exist_ok=True)
logo.save(out / "logo-full.png")
small = logo.copy()
small.thumbnail((520, 640), Image.LANCZOS)
small.save(out / "logo.png")
print("logo", logo.size, "->", small.size)

# Palette, sampled from the logo itself.
arr = np.asarray(logo).reshape(-1, 4).astype(np.int32)
solid = arr[arr[:, 3] > 250][:, :3]
gold = solid[(solid[:, 0] > solid[:, 2] + 40)]
ice = solid[(solid[:, 2] >= solid[:, 0] - 4) & (solid.sum(axis=1) < 720)]
for name, px in (("gold", gold), ("ice", ice)):
    lum = px.sum(axis=1)
    order = np.argsort(lum)
    picks = [px[order[int(len(px) * q)]] for q in (0.08, 0.3, 0.5, 0.7, 0.92)]
    print(name, " ".join("#%02x%02x%02x" % tuple(p) for p in picks))
