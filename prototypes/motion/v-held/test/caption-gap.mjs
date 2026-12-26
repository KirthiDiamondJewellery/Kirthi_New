// How near the loose sketch comes to home's caption, and the necklace to the heading, on wide windows. usage: node test/caption-gap.mjs <url> [--sizes 1440x900,...]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire('/home/user/kirthi_new/')('playwright'), args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000).unref();
const HERE = path.dirname(new URL(import.meta.url).pathname), data = JSON.parse(fs.readFileSync(path.join(HERE, '../standins/private/pieces.json'))), L = data.levels.stones;
const part = new Uint16Array(Uint8Array.from(Buffer.from(L.part, 'base64')).buffer), pos = new Uint16Array(Uint8Array.from(Buffer.from(L.position, 'base64')).buffer), pts = [[], []];
const max = Math.max(...pos), many = part.length; for (let v = 0; v < many; v++) { const k = L.kinds[L.kind[part[v]]], x = (pos[2 * v] * 900) / 65535, y = (pos[2 * v + 1] * 1206) / 65535; if (k === 'sketch') pts[0].push([x, y]); else if (k !== 'construction' && k !== 'sheet') pts[1].push([x, y]); }
const b = await chromium.launch(), p = await b.newPage();
for (const s of opt('sizes', '900x600,900x700,960x600,1024x768,1180x820,1280x720,1366x768,1440x900,1536x864,1920x1080').split(',')) {
  const [w, h] = s.split('x').map(Number); await p.setViewportSize({ width: w, height: h }); await p.goto(args[0]); await p.waitForFunction(() => window.__stones !== undefined); await p.waitForTimeout(250);
  const tries = args.flatMap((x, i) => (x === '--css' ? [args[i + 1]] : [])); if (!tries.length) tries.push('');
  for (const css of tries) { await p.evaluate((c) => { document.querySelector('#try')?.remove(); const s = document.createElement('style'); s.id = 'try'; s.textContent = c; document.body.append(s); }, css); await p.waitForTimeout(60);
  const r = await p.evaluate((q) => {
    const box = document.querySelector('[data-page="home"] .frame').getBoundingClientRect(), k = box.width / 900, S = q.k, at = (l) => l.map(([x, y]) => [box.left + x * S * k, box.top + y * S * k]);
    const rects = (sel) => [...document.querySelectorAll(sel)].flatMap((el) => { const g = document.createRange(); g.selectNodeContents(el); return [...g.getClientRects()]; }), cap = document.querySelector('.pn-cap').getBoundingClientRect(), css = getComputedStyle(document.querySelector('.pn-cap'));
    const far = (l, rs) => Math.min(...l.map(([x, y]) => Math.min(...rs.map((r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))))));
    const words = rects('.pn-cap h2, .pn-cap p, .pn-cap .note'), rule = parseFloat(css.borderTopWidth) ? [{ left: cap.left, right: cap.right, top: cap.top, bottom: cap.top + 1 }] : [];
    return { frame: [box.left, box.top, box.width, box.height].map(Math.round), cap: [cap.left, cap.top, cap.width, cap.height].map(Math.round), toRule: rule.length ? +far(at(q.sketch), rule).toFixed(1) : null, toWords: +far(at(q.sketch), words).toFixed(1), stonesToWords: +far(at(q.stones), words).toFixed(1), heading: +far(at(q.stones), rects('[data-page="home"] h1')).toFixed(1), below: Math.round(cap.bottom - innerHeight) };
  }, { sketch: pts[0].filter((_, i) => i % 2 === 0), stones: pts[1].filter((_, i) => i % 3 === 0), k: +opt('k', 1) });
  console.log(s.padEnd(10), String(tries.indexOf(css)), 'necklace', r.frame.join(' ').padEnd(16), 'caption', r.cap.join(' ').padEnd(16), 'sketch to rule', String(r.toRule).padStart(5), 'to words', String(r.toWords).padStart(5), '| heading', String(r.heading).padStart(5)); }
}
await b.close(); process.exit(0);
