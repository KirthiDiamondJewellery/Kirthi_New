"""How far do two pictures of the same size differ? In steps of 255: the mean, the 99th percentile and the largest, over the dark part of the page.
usage: python3 -I test/differ.py <a.png> <b.png> [<a> <b> ...]"""
import sys
from PIL import Image, ImageChops
import numpy as np
for a, b in zip(sys.argv[1::2], sys.argv[2::2]):
    x, y = Image.open(a).convert('RGB'), Image.open(b).convert('RGB'); w, h = x.size
    d = np.asarray(ImageChops.difference(x, y)).max(2)[int(h * .2):int(h * .78)]; s = np.asarray(x).max(2)[int(h * .2):int(h * .78)]
    lit = d[s > 60]      # where there is something to see
    print(f'{a}  mean {d.mean():.2f}, 99 percent below {np.percentile(d, 99):.0f}, largest {d.max()}; on the stones and lines: mean {lit.mean():.2f}, 99 percent below {np.percentile(lit, 99):.0f}')
