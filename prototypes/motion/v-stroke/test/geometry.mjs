// Where everything in the heads stands, at many sizes of window, as numbers: to compare before and after a change of the styles.
//   node test/geometry.mjs <file.json> [plain near ...]      Then: node test/geometry.mjs --compare a.json b.json
import fs from 'node:fs'; import { chromium } from './lib.mjs';
const args = process.argv.slice(2);
if (args[0] === '--compare') {
  const [a, b] = args.slice(1).map((f) => JSON.parse(fs.readFileSync(f))); let n = 0, far = 0;
  for (const k of Object.keys(a)) for (const e of Object.keys(a[k])) a[k][e].forEach((v, i) => { n++; const d = Math.abs(v - (b[k]?.[e]?.[i] ?? 1e6)); if (d > 0.05) { far++; if (far < 25) console.log(`${k}  ${e}  ${'left top width height'.split(' ')[i]}: ${v} -> ${b[k]?.[e]?.[i]}`); } });
  console.log(`${n} numbers, ${far} of them moved by more than 0.05 px`); process.exit(far ? 1 : 0);
}
const [file, ...names] = args, out = {}, b = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
for (const v of names.length ? names : ['plain']) for (const [w, h] of [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [640, 360], [720, 450], [768, 1024], [844, 390], [899, 1200], [1024, 768], [1440, 900]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900, reducedMotion: 'reduce' }), p = await c.newPage(); await p.addInitScript(() => { sessionStorage.visit = 1; });
  await p.goto(`http://localhost:4300/${v}.html`); await p.waitForFunction(() => window.__layer); await p.evaluate(() => document.fonts.ready);
  for (const s of 'home boutique custom brides methodology heritage maison journal piece article'.split(' ')) {
    out[`${v} ${w}x${h} ${s}`] = await p.evaluate(async (s) => {
      location.hash = '#/' + s; await new Promise((ok) => setTimeout(ok, 40)); scrollTo(0, 0); const r = {}, box = (n, e) => { if (e) { const q = e.getBoundingClientRect(); r[n] = [q.left, q.top + scrollY, q.width, q.height].map((x) => +x.toFixed(2)); } }, g = document.querySelector('[data-page]:not([hidden])');
      box('h1', g.querySelector('h1')); box('sub', g.querySelector('.words .sub')); box('frame', g.querySelector('.frame')); box('head', g.querySelector('.head')); box('cap', g.querySelector('.pn-cap')); box('paper', g.querySelector('.paper')); box('mark', document.querySelector('.wordmark')); box('menu', document.querySelector('.menu-btn')); box('dock', document.querySelector('.dock')); box('page', g); return r;
    }, s);
  }
  await c.close();
}
fs.writeFileSync(file, JSON.stringify(out)); console.log(file, Object.keys(out).length, 'pages'); await b.close(); process.exit(0);
