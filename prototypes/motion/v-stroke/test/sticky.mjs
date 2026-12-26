// Our Methodology scrolled from top to bottom and back: a row of pictures. usage: URL=http://localhost:4300/sticky.html node test/sticky.mjs <out.png> [--w --h]
import { chromium, phone, opt } from './lib.mjs'; import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const out = process.argv[2], b = await chromium.launch(), t = await phone(b, { w: +opt('w', 390), h: +opt('h', 844) }), shots = [], dir = out + '-frames'; fs.mkdirSync(dir, { recursive: true });
await t.finger.tap(...(await t.at('methodology'))); await t.wait(1300);
const shot = async (name) => { const f = `${dir}/${shots.length}.png`; await t.page.screenshot({ path: f }); shots.push([name, f]); };
const see = () => t.page.evaluate(() => { const p = document.querySelector('.ground > .picture').getBoundingClientRect(), g = document.querySelector('.ground').getBoundingClientRect(); return `y ${Math.round(scrollY)} · necklace ${p.top.toFixed(0)} to ${p.bottom.toFixed(0)}, ${p.width.toFixed(0)} wide · edge ${g.bottom.toFixed(0)}`; });
for (const y of (opt('at', '0,130,260,420,700,1050,1400,1750,2100,2400,9999')).split(',').map(Number)) { await t.page.evaluate((y) => scrollTo(0, y), y); await t.wait(250); console.log(await see()); await shot('' + y); }
await t.page.evaluate((y) => scrollTo(0, y), +opt('from', 1050)); await t.wait(250);
if (opt('go', '')) { await t.page.evaluate((s) => document.querySelector(s).click(), opt('go')); } else { const r = await t.page.evaluate(() => { const p = document.querySelector('.ground > .picture').getBoundingClientRect(); return [p.left + p.width / 2, p.top + p.height / 2]; }); console.log('touched at', r.map(Math.round).join(), await t.page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.className || e.localName; }, r)); await t.finger.tap(...r); }
await t.wait(1200); console.log(await t.view(), await see()); await shot('home again'); console.log(t.errors); await b.close();
execFileSync('python3', ['-I', '-c', `
import sys, json
from PIL import Image, ImageDraw
s = json.loads(sys.argv[1]); a = [(n, Image.open(f).convert('RGB')) for n, f in s]; k = 0.42; w, h = int(a[0][1].width * k), int(a[0][1].height * k); o = Image.new('RGB', (len(a) * (w + 6) + 6, h + 26), (90, 90, 90)); d = ImageDraw.Draw(o)
for i, (n, im) in enumerate(a): d.text((8 + i * (w + 6), 5), n, fill=(255, 255, 255)); o.paste(im.resize((w, h), Image.LANCZOS), (6 + i * (w + 6), 20))
o.save(sys.argv[2])`, JSON.stringify(shots), out]); fs.rmSync(dir, { recursive: true });
