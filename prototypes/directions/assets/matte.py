"""Gives a photograph taken on black a transparent background.

Brightness becomes opacity: black is fully transparent, lit metal and stone are opaque.
The picture itself is not redrawn. Usage: python3 matte.py <in.jpg> <out.webp> [gain]
"""
import sys
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
gain = float(sys.argv[3]) if len(sys.argv) > 3 else 2.2
rgb = np.asarray(Image.open(src).convert("RGB")).astype(np.float32) / 255
peak = rgb.max(axis=2)
alpha = np.clip((peak - 0.035) * gain, 0, 1)
colour = np.where(alpha[..., None] > 0, np.clip(rgb / np.maximum(alpha[..., None], 1e-3), 0, 1), 0)
rgba = np.dstack([colour, alpha])
Image.fromarray((rgba * 255).astype(np.uint8), "RGBA").save(out, "WEBP", quality=86, method=6)
print(out, "written")
