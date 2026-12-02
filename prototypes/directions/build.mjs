// Builds the direction pages and the picker harness into self-contained HTML files.
// Usage: FONT_DIR=<node_modules that holds the @fontsource packages> node build.mjs
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const FONTS = process.env.FONT_DIR;
const src = (f) => fs.readFileSync(path.join(here, 'src', f), 'utf8');
const face = (family, file, weight, style = 'normal') => {
  const b64 = fs.readFileSync(path.join(FONTS, file)).toString('base64');
  return `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${b64}) format("woff2");font-weight:${weight};font-style:${style};font-display:swap}`;
};
const V = '@fontsource-variable';
const S = '@fontsource';
const fonts = {
  a: () => [
    face('Source Serif 4', `${V}/source-serif-4/files/source-serif-4-latin-opsz-normal.woff2`, '200 900'),
    face('IBM Plex Mono', `${S}/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2`, 400),
    face('IBM Plex Mono', `${S}/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2`, 500),
  ],
  b: () => [
    face('Bricolage Grotesque', `${V}/bricolage-grotesque/files/bricolage-grotesque-latin-opsz-normal.woff2`, '200 800'),
    face('DM Mono', `${S}/dm-mono/files/dm-mono-latin-400-normal.woff2`, 400),
  ],
  c: () => [
    face('Newsreader', `${V}/newsreader/files/newsreader-latin-opsz-normal.woff2`, '200 800'),
    face('Newsreader', `${V}/newsreader/files/newsreader-latin-opsz-italic.woff2`, '200 800', 'italic'),
    face('Instrument Sans', `${V}/instrument-sans/files/instrument-sans-latin-wght-normal.woff2`, '400 700'),
  ],
  d: () => [
    face('Instrument Sans', `${V}/instrument-sans/files/instrument-sans-latin-wght-normal.woff2`, '400 700'),
    face('Newsreader', `${V}/newsreader/files/newsreader-latin-wght-italic.woff2`, '200 800', 'italic'),
  ],
};
const partials = src('partials.html');
const part = (n) => partials.split(`<!--${n}-->`)[1].split(`<!--/${n}-->`)[0];
const names = { a: 'The archive', b: 'The atelier', c: 'Redrawn', d: 'The plate' };
const short = { a: 'Archive', b: 'Atelier', c: 'Redrawn', d: 'Plate' };
const built = [];

for (const k of Object.keys(names)) {
  if (!fs.existsSync(path.join(here, 'src', `${k}.html`))) continue;
  const body = src(`${k}.html`)
    .replace('{{menu}}', part('menu'))
    .replace('{{sheet}}', part('sheet'))
    .replace('{{viewer}}', part('viewer'));
  const html =
    `<!doctype html><html lang="en-IN" data-dir="${k}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` +
    `<meta name="robots" content="noindex"><title>Kirthi Diamond Jewellery. Direction ${k.toUpperCase()}: ${names[k]}</title>` +
    `<style>${fonts[k]().join('')}${src('base.css')}</style></head><body>${body}<script>${src('kit.js')}</script></body></html>`;
  fs.writeFileSync(path.join(here, `${k}.html`), html);
  built.push(k);
}

const items = built
  .map((k, i) => `<button class="proto-picker-item"${i === 0 ? ' data-active aria-current="true"' : ''}>${short[k]}</button>`)
  .join('\n  ');
fs.writeFileSync(
  path.join(here, 'index.html'),
  src('harness.html').replace('{{items}}', items).replace('{{files}}', JSON.stringify(built.map((k) => `${k}.html`))),
);
console.log('built', built.join(' '), built.map((k) => Math.round(fs.statSync(path.join(here, `${k}.html`)).size / 1024) + 'KB').join(' '));
