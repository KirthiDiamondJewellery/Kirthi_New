"""Crops the supplied logo to its artwork. It does not alter the artwork.

The supplied file is a raster with a transparent page and a patch of opaque white left
around the diamond. That white is the same colour as the diamond's top facet, so it
cannot be removed without damaging the mark. Until a vector file arrives, the prototype
shows the logo on a white disc, where the patch is invisible.

Usage: python3 cut-logo.py <supplied-logo> <output-dir>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])
logo = Image.open(src).convert("RGBA")
alpha = np.asarray(logo)[:, :, 3]
ys, xs = np.where(alpha > 40)
pad = 10
box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad, logo.width), min(ys.max() + pad, logo.height))
logo = logo.crop(box)
out.mkdir(parents=True, exist_ok=True)
logo.save(out / "logo.png")
print("cropped to", logo.size)
