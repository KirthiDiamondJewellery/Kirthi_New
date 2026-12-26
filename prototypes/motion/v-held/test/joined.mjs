// Builds joined.html (joined-<version>.html for any other than plain): my pages with the other engineers' present files, read from their copies. For looking only; the joiner does the real thing.
// usage: node test/joined.mjs [version]        versions: src/motion/versions and test/versions
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const me = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), all = path.resolve(me, '..'), out = path.join(me, 'test/joined'), v = process.argv[2] ?? 'plain';
fs.cpSync(path.join(me, 'src'), path.join(out, 'src'), { recursive: true }); fs.copyFileSync(path.join(me, 'build.mjs'), path.join(out, 'build.mjs'));
for (const f of fs.readdirSync(path.join(me, 'test/versions'))) fs.copyFileSync(path.join(me, 'test/versions', f), path.join(out, 'src/motion/versions', f));      // trial versions
const take = (who, f) => { const from = path.join(all, who, 'src', f); if (fs.existsSync(from)) fs.copyFileSync(from, path.join(out, 'src', f)); };
for (const f of ['stones.js', 'states.js', 'draw-parts.js']) take('eng-stones', 'motion/' + f);
for (const f of ['gold.js', 'ribbon.js']) take('eng-gold', 'motion/' + f);
for (const f of ['motion/sheets.js', 'motion/sheets.css', 'motion/viewer.js', 'motion/rest.js', 'partials.html', 'base.css']) take('eng-sheets', f);
for (const f of ['pieces.json', 'necklace.web.webp', 'necklace-lines.web.webp']) { const from = path.join(all, 'eng-stones/standins/private', f); if (fs.existsSync(from)) fs.copyFileSync(from, path.join(me, 'standins/private', f)); }
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); return [i, j + b.length]; };
let mine = fs.readFileSync(path.join(out, 'src/c.html'), 'utf8'); const theirs = fs.readFileSync(path.join(all, 'eng-sheets/src/c.html'), 'utf8');
const [a, b] = cut(mine, '<section class="stages"', '</section>'), [c, d] = cut(theirs, '<section class="wrap making"', '</section>');
if (a > 0 && c > 0) mine = mine.slice(0, a) + theirs.slice(c, d) + mine.slice(b);
mine = mine.replaceAll('private/necklace.webp', 'private/necklace.web.webp').replaceAll('private/necklace-lines.webp', 'private/necklace-lines.web.webp').replace('private/triangles.json', 'private/pieces.json');
fs.writeFileSync(path.join(out, 'src/c.html'), mine);
console.log(execFileSync('node', ['build.mjs', v], { cwd: out }).toString().trim());
fs.renameSync(path.join(out, v + '.html'), path.join(me, v === 'plain' ? 'joined.html' : `joined-${v}.html`));
