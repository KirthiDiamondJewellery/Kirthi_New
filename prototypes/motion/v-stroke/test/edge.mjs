// Holds every animation at an exact time and reads the picture: does the light page lie exactly on the dark edge in every frame? Is there a hairline, a gap, a jump?
// usage: node test/edge.mjs <from> <to> [--w --h --dpr --step 16.667] [--out film/x.png --every 3]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { chromium, phone, opt } from './lib.mjs';
const [from, to] = process.argv.slice(2), w = +opt('w', 390), h = +opt('h', 844), dpr = +opt('dpr', 2), step = +opt('step', 16.667), out = opt('out', ''), every = +opt('every', 3);
setTimeout(() => process.exit(2), 55000).unref();
const b = await chromium.launch(), t = await phone(b, { w, h, dpr, wide: w > 900, start: '#/' + from });
await t.page.evaluate(() => { const a = Element.prototype.animate; window.__held = []; Element.prototype.animate = function (...x) { const r = a.apply(this, x); r.pause(); r.currentTime = 0; window.__held.push(r); return r; }; });
if (from === 'home') await t.page.evaluate((s) => document.querySelector(`.pn-dot[data-s="${s}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })), to);
else await t.page.evaluate(() => document.querySelector('.wordmark').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
const dir = fs.mkdtempSync('film/held-'), shots = [];
for (let ms = 0; ms <= 560; ms += step) {
  const more = await t.page.evaluate((ms) => { for (const a of window.__held) if (a.playState !== 'idle') { const d = a.effect.getTiming(); a.currentTime = Math.min(ms, d.duration + d.delay - 0.01); } return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok({ edge: window.__layer.seen()?.edge, paper: document.querySelector('[data-page]:not([hidden]) .paper').getBoundingClientRect().top })))); }, ms);
  const f = `${dir}/${String(shots.length).padStart(3, '0')}.png`; fs.writeFileSync(f, await t.page.screenshot()); shots.push([f, ms, more]);
}
await b.close();
const py = `
import sys, json
from PIL import Image, ImageDraw
shots=json.loads(sys.argv[1]); dpr=float(sys.argv[2]); out=sys.argv[3]; every=int(sys.argv[4]); wide=sys.argv[5]=='1'
dark=(0x1b,0x13,0x0f); light=None
bad=0
for f,ms,m in shots:
    im=Image.open(f).convert('RGB'); W,H=im.size
    x=int(3*dpr); col=[im.getpixel((x,y)) for y in range(int(80*dpr), H if wide else int(H-74*dpr))]
    d=col[0]; runs=[]; 
    for c in col:
        if not runs or runs[-1][0]!=c: runs.append([c,1])
        else: runs[-1][1]+=1
    odd=[r for r in runs if r[1]<=3*dpr and r[0] not in (runs[0][0],)]
    print(round(ms), 'edge', None if m['edge'] is None else round(m['edge'],2), 'paper', round(m['paper'],2), 'column', [('#%02x%02x%02x'%tuple(r[0]),r[1]/dpr) for r in runs][:6])
if out:
    ims=[(ms,Image.open(f).convert('RGB')) for i,(f,ms,m) in enumerate(shots) if i%every==0]
    s=.5/dpr*(1 if not wide else .8); tw,th=int(ims[0][1].width*s),int(ims[0][1].height*s); cols=8 if not wide else 4; rows=-(-len(ims)//cols)
    sheet=Image.new('RGB',(cols*(tw+6)+6,rows*(th+24)+6),(90,90,90)); d=ImageDraw.Draw(sheet)
    for i,(ms,im) in enumerate(ims):
        X,Y=6+(i%cols)*(tw+6),6+(i//cols)*(th+24); d.text((X,Y),f'{round(ms)} ms',fill=(255,255,255)); sheet.paste(im.resize((tw,th),Image.LANCZOS),(X,Y+16))
    sheet.save(out)
`;
console.log(execFileSync('python3', ['-c', py, JSON.stringify(shots), String(dpr), out || '', String(every), w > 900 ? '1' : '0']).toString());
fs.rmSync(dir, { recursive: true });
if (t.errors.length) console.log('ERRORS', t.errors);
