// Pictures of pages at rest: node look.mjs <url-without-hash> <out.png> <hash,hash,...> [--w 390] [--h 844] [--dpr 1] [--scroll y] [--cols n] [--js 'code']
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/home/user/kirthi_new/')('playwright');
const [url, out, list, ...rest] = process.argv.slice(2);
const opt = (n, d) => { const i = rest.indexOf('--' + n); return i < 0 ? d : (rest[i + 1] ?? true); };
const w = +opt('w', 390), h = +opt('h', 844), dpr = +opt('dpr', 1), cols = +opt('cols', 8), scale = +opt('scale', 1), touch = w < 900;
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 55000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch(), dir = fs.mkdtempSync(path.join(path.dirname(path.resolve(out)), 'look-')), files = [];
const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: dpr });
for (const hash of list.split(',')) {
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERROR', hash, String(e)));
  await p.goto(url + (hash ? '#/' + hash : '')); await p.waitForTimeout(+opt('wait', 1500));
  if (opt('js', '')) { console.log(hash, JSON.stringify(await p.evaluate(opt('js')))); await p.waitForTimeout(200); }
  if (+opt('scroll', 0)) { await p.evaluate((y) => scrollTo(0, y), +opt('scroll')); await p.waitForTimeout(300); }
  const f = path.join(dir, hash.replace(/\W/g, '_') + files.length + '.png'); await p.screenshot({ path: f }); files.push(f); await p.close();
}
await b.close();
execFileSync('python3', ['-c', `
import sys
from PIL import Image
fs=sys.argv[4:]; cols=int(sys.argv[2]); s=float(sys.argv[3])
ims=[Image.open(f).convert('RGB') for f in fs]; ims=[i.resize((int(i.width*s),int(i.height*s)),Image.LANCZOS) for i in ims] if s!=1 else ims
w,h=ims[0].size; n=len(ims); cols=min(cols,n); rows=-(-n//cols)
S=Image.new('RGB',(cols*(w+6)+6,rows*(h+6)+6),(90,90,90))
for k,i in enumerate(ims): S.paste(i,(6+(k%cols)*(w+6),6+(k//cols)*(h+6)))
S.save(sys.argv[1])`, out, String(cols), String(scale), ...files]);
fs.rmSync(dir, { recursive: true }); console.log(out);
