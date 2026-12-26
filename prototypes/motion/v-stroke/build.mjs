// Builds one page per version: node build.mjs [plain held round stroke]      (none named: every file in src/motion/versions; a path works too: node build.mjs test/versions/example.js)
//   <version>.html       with everything in it that the first paint needs: the styles, the pages, and the script from src/motion/main.js
//   assets/fonts/        the two typefaces. Written into the page they were nine tenths of it, and on a slow line nothing was to be seen before they had come (review/weight.mjs)
//   <version>.later.js   the stones, the gold, the picture viewer and what the version does (src/motion/later.js): fetched as soon as the page stands
// Pictures and piece data stay files, so a page has to be opened over http (serve.mjs).      READABLE=1 leaves the scripts as they were written, to look for a fault
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
const here = path.dirname(new URL(import.meta.url).pathname), src = (f) => fs.readFileSync(path.join(here, 'src', f), 'utf8');
const { buildSync } = createRequire('/home/user/kirthi_new/node_modules/.pnpm/esbuild@0.25.12/node_modules/esbuild/')('esbuild');
const FONTS = process.env.FONT_DIR || '/tmp/claude-0/-home-user/6ca8fd6d-6bbf-52b6-b2fc-cbf09c20d022/scratchpad/fonts/node_modules';
const faces = [['Newsreader', 'newsreader/files/newsreader-latin-opsz-normal.woff2', '200 800'], ['Instrument Sans', 'instrument-sans/files/instrument-sans-latin-wght-normal.woff2', '400 700']].map(([family, file, weight]) => {
  const at = 'assets/fonts/' + path.basename(file); fs.mkdirSync(path.join(here, 'assets/fonts'), { recursive: true }); fs.copyFileSync(path.join(FONTS, '@fontsource-variable', file), path.join(here, at));
  return { css: `@font-face{font-family:"${family}";src:url(${at}) format("woff2");font-weight:${weight};font-style:normal;font-display:swap}`, link: `<link rel="preload" as="font" type="font/woff2" href="${at}" crossorigin>` };
}), fonts = faces.map((f) => f.css).join('');
const partials = src('partials.html'), part = (n) => partials.split(`<!--${n}-->`)[1].split(`<!--/${n}-->`)[0];
const kb = (n) => (n / 1024).toFixed(1), zipped = (s) => kb(zlib.gzipSync(s, { level: 9 }).length);

const VERSIONS = 'src/motion/versions', named = process.argv.slice(2);
for (const v of named.length ? named : fs.readdirSync(path.join(here, VERSIONS)).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3))) {
  const file = v.endsWith('.js') ? path.resolve(here, v) : path.join(here, VERSIONS, v + '.js'), name = path.basename(file, '.js'), look = file.replace(/\.js$/, '.css');
  const bundle = (entry, format) => buildSync({ entryPoints: [entry], bundle: true, write: false, format, target: 'es2022', legalComments: 'none', minify: !process.env.READABLE, loader: { '.json': 'json' }, alias: { version: file } }).outputFiles[0].text;
  const first = bundle(path.join(here, 'src/motion/main.js'), 'iife'), later = bundle(path.join(here, 'src/motion/later.js'), 'esm');
  // How the light page comes, and whether there is an opening, has to be known before the version itself has arrived. So it is asked here, and written into the page
  const { default: says } = await import('data:text/javascript;base64,' + Buffer.from(bundle(file, 'esm')).toString('base64')).catch((e) => { throw new Error(`${name}.js could not be read by itself: outside its functions a version may not touch the document (${e.message})`); });
  // The styles stand before the first element: nothing is laid out twice. The version's own come last, so they win
  const stands = says.states?.open === null, css = src('motion/pages.css') + src('motion/sheets.css') + (fs.existsSync(look) ? fs.readFileSync(look, 'utf8') : '');
  const body = src('c.html').replace('fetchpriority="high"></div></div>', (high) => (stands ? 'fetchpriority="high" decoding="sync"></div></div>' : high)).replace('</style>', () => `</style>\n<style>${css}</style>`).replace('{{menu}}', part('menu')).replace('{{sheet}}', part('sheet')).replace('{{viewer}}', part('viewer'))
    .replace('<!--motion-->', () => `<script>${first.replaceAll('</script', '<\\/script')}</script>`);
  const page = `<!doctype html><html lang="en-IN" data-version="${name}" data-paper="${says.paper ?? 'slides'}"${stands ? ' data-stands' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><title>Kirthi Diamond Jewellery</title>`
    + `${faces.map((f) => f.link).join('')}<link rel="preload" as="image" href="standins/private/necklace${stands ? '' : '-lines'}.web.webp" fetchpriority="high"><style>${fonts}${src('base.css')}</style></head><body>${body}</body></html>`;
  fs.writeFileSync(path.join(here, name + '.html'), page);
  fs.writeFileSync(path.join(here, name + '.later.js'), later);
  console.log(`${name}.html ${Math.round(page.length / 1024)} KB. Script in it: ${kb(first.length)} KB, ${zipped(first)} zipped. ${name}.later.js: ${kb(later.length)} KB, ${zipped(later)} zipped`);
}
