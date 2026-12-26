# Puts pictures under one another, each with a title: python3 -I test/stack.py <out.png> <title>=<picture.png> ...
import sys
from PIL import Image, ImageDraw, ImageFont
out, items = sys.argv[1], [a.split('=', 1) for a in sys.argv[2:]]
ims = [(t, Image.open(f).convert('RGB')) for t, f in items]; w = max(i.width for _, i in ims); font = ImageFont.load_default(size=16)
sheet = Image.new('RGB', (w, sum(i.height + 24 for _, i in ims)), (60, 60, 60)); d = ImageDraw.Draw(sheet); y = 0
for t, i in ims: d.text((8, y + 3), t, fill=(255, 255, 255), font=font); sheet.paste(i, (0, y + 24)); y += i.height + 24
sheet.save(out); print(out, sheet.size)
