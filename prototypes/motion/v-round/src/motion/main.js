/* The glue between the pages, the necklace, the gold and the version. What moves in a page change is decided here, and only here:

   carried     the necklace is on the screen before and after: it is carried to its new place, the light page comes with its edge, the words change where they stand
   grows       the link at the foot of a page: its small picture grows into home, if no dark is on the screen and the whole necklace is to be seen there
   sheet       home from deep inside a page otherwise: the dark comes down from under the header with home already on it
   goes up     to a page that has no dark there, an entry or a page that was left further down: up and away over the top, with the necklace on it
   photograph  a list and the page of one of its entries: the photograph that was touched goes along, everything else is there at once
   at once     everything else, and always for the keyboard, for a link in the menu and for a browser that has shown its own way back
   People who ask for less motion get the finished page: the necklace and the words are there at once, dim, and clear after 150 ms.

   A VERSION is called with c = { stones, gold, state, was, at, back, how, calm, wide, head, title, sub, box, layer }: see ENGINE.md
     first(c)    the stones begin to be put down, once in a visit. If it gives back a promise, the opening lasts until that is kept: a touch before then ends it, and calls cut(c)
     press(c), release(c)   a finger or a resting mouse is on a part, or on the necklace of a page (state 'whole')
     go(c)       the new page is in place and everything has just been sent on its way, in the same frame. What it gives back is handed to the stones as `after`
     cut(c)      the page is there, finished: also the first one, when somebody comes by a direct link or loads it again
     It is not called before the stones and the gold are there, nor where there is no WebGL: the page has to stand without it.

   WHAT COMES LATER. The first paint needs neither stones nor gold: they lie in a file of their own, with the viewer and the version itself (later.js). */
import { layer, flight } from './layer.js';
import { start, now } from './router.js';
import { touch, inPicture } from './touch.js';
import * as tools from './sheets.js';
import './rest.js';

const $ = (q, r = document) => r?.querySelector(q) ?? null, $$ = (q, r = document) => [...(r?.querySelectorAll(q) ?? [])], html = document.documentElement;
const main = $('main'), foot = $('.end', main), bar = $('.bar.top'), dock = $('.dock'), picture = $('.ground > .picture'), plain = $('.plain', picture), lines = $('.lines', picture);
const calm = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 900px)');
const page = () => $('[data-page]:not([hidden])'), frame = () => $('.frame', page()), fits = () => { tools.fits($('.words h1', page())); tools.fits($('.years', page()), $$('.years li', page())); };
const place = () => { const box = frame(); return box && { picture: box, ground: box.closest('.head') }; };
const low = () => innerHeight - (wide.matches ? 0 : dock.offsetHeight);      // the bar at the foot of a phone's screen covers the rest
const shows = (r) => !!r && Math.min(low(), r.top + r.height) - Math.max(bar.offsetHeight, r.top) > 0.2 * r.height;     // at least a fifth of it is on the screen
const slides = html.dataset.paper !== 'uncovers', LATER = `./${html.dataset.version}.later.js`;      // both are written into <html> by build.mjs

const l = (window.__layer = layer($('.ground'), picture)), photo = flight();
let stones = null, gold = null, acts = {}, state = 'whole', opened = -1e4, drawn = 0, turn = null;      // acts: what the version does. opened: when the last page was opened by movement. drawn: see full(). turn: the last change
const about = (to, at, back, how = 'travel') => {
  const box = frame(), head = box?.closest('.head') ?? null;
  return { stones, gold, state: to, was: state, at, back, how, calm: calm.matches, wide: wide.matches, head, title: $('h1', head), sub: $('.sub', head), box, layer: l };
};
const stand = (to, o) => { state = picture.dataset.state = to; stones?.want(to, o); stones?.press(null); gold?.wake?.(); };      // the gold looks where the stones are

// ---- Words. They change where they stand: the old ones are out before the new ones begin
const words = (p) => $$('.words > *, .pn-cap', p);
let since = null;                                       // in a change that takes over from another they go by the same clock as the edge (layer.js, play): on a slow phone it would run into them otherwise
const fade = (el, from, to, duration, delay = 0) => { const a = el.animate([{ opacity: from }, { opacity: to }], { id: 'words', duration, delay, fill: 'both' }); if (since != null) a.startTime = since; return a; };
const come = (el, from, ms, wait) => { const a = fade(el, from, 1, ms, wait); a.finished.then(() => a.cancel(), () => {}); };
const settle = (p) => words(p).forEach((w) => w.getAnimations().forEach((a) => a.id === 'words' && a.cancel()));

// Home's caption says what the part is called that is held. The words are those of its page.
const cap = [$('[data-pn-title]'), $('[data-pn-text]')], said = cap.map((n) => n.textContent);
const call = (part) => { const head = part && $(`[data-page="${part}"] .head`); [$('h1', head), $('.sub', head)].forEach((n, i) => (cap[i].textContent = n?.textContent ?? said[i])); };

// ---- The page that was just left. What can still be seen of it lies where it was: its words until they are out, or all of its light part
let leaf = null;
const forget = () => { if (!leaf) return; delete leaf.dataset.leaf; leaf.inert = false; leaf.style.top = ''; $('.end', leaf)?.remove(); settle(leaf); leaf = null; };
const keep = (p, top, what) => {
  if (what === 'page') ($('.paper', p) ?? p).append(foot.cloneNode(true));
  leaf = p; p.dataset.leaf = what; p.inert = true; p.style.top = top + 'px';
};
const small = (img) => { const r = img.getBoundingClientRect(), h = r.height - 8, w = (h * 900) / 1206; return { left: r.left, top: r.top, width: r.width, height: r.height, picture: { left: r.left + (r.width - w) / 2, top: r.top + 4, width: w, height: h } }; };

function change(swap, { to, y, link, back, how, at }) {
  // As it is now. Everything is asked before anything is written: so the browser lays the page out once and not four times
  const mine = (turn = {}), quiet = how === 'cut' || calm.matches, old = page(), top = old.getBoundingClientRect().top, seen = l.seen(), there = shows(seen), under = bar.offsetHeight;
  const first = top + ($('.paper', old)?.offsetTop ?? 0), unseen = first >= low();              // where the light part of the old page begins. Below the screen, as on home: then nothing of it may turn up now
  const strong = (w) => { const { bottom } = w.getBoundingClientRect(); return bottom < under || (seen && bottom > seen.edge + 4) ? 0 : getComputedStyle(w).opacity; };      // of words: out of sight they count as not there
  const lit = new Map([old, leaf].flatMap(words).map((w) => [w, strong(w)])), touched = at && link?.closest('.frame') ? inPicture(picture, ...at).at : null;
  const from = !quiet && to === 'home' && link?.matches('.back-home') && $('img', link), seed = from && shows(from.getBoundingClientRect()) ? small(from) : null, shot = quiet || !link ? null : photo.sees($(back ? '[data-shared]' : '.slot', back ? old : link));
  const grown = $('.ground > .plate')?.getAnimations()[0]?.currentTime;          // home is still growing out of its small picture, for so long
  since = quiet ? null : seen?.at ?? null;
  held.drop(); hurry(); l.halt(); photo.stop(); forget(); settle(old);
  // As it is to be. What can still be seen of the old page stays where it lay: all of it if the dark grows over it, otherwise its words
  swap();
  tools.gone(); fits();
  const p = place(), light = $('.paper', page()), next = p?.picture.dataset.necklace ?? state, pace = back ? 0.8 : 1, c = about(next, touched, back, quiet ? 'cut' : 'travel');
  const height = y ? top - main.getBoundingClientRect().top : top, stay = (what) => leaf?.dataset.leaf !== what && keep(old, height, what), shown = () => stand(next, { how: 'cut' });
  if (!quiet && p && (there || to === 'home')) stay(to === 'home' ? 'page' : 'words');
  if (to === 'home') call(null);
  const end = p?.ground.getBoundingClientRect().bottom, large = p ? full() : 0;
  opened = -1e4;
  if (large > drawn) finer(large);
  if (quiet) {
    l.put(p); shown();
    if (calm.matches) { if (p) picture.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 150, fill: 'backwards' }); words(page()).forEach((w) => come(w, 0.3, 150, 0)); }      // dim, but there at once: nothing blinks
  } else if (p && there && end > under) {
    const grows = end > seen.edge + 1 && !unseen, tied = first > under, over = grows && !tied && to === 'home', [title, second] = words(page()), below = second.getBoundingClientRect().top;
    const late = Math.max(grown == null ? 0 : 290 - grown - 70 * pace, !wide.matches && seen.top < title.getBoundingClientRect().bottom ? 80 : 0);      // home was scrolled: the necklace still lies where the heading is to stand. Or the dark has not reached that place
    stay(grows && (tied || over) ? 'page' : 'words');      // tied: the light part of the old page begins at the edge. over: it was deep down, lies still, and the dark comes down over it
    l.carry(p, seen, { ms: (wide.matches ? 435 : 420) * pace, head: p.ground, paper: slides && !over && light, old: grows && tied && (slides || end < low()) && ($('.paper', old) ?? old), low: low(), end: forget });      // if some of the new light page will show, the old one makes room for it in any case.
    for (const w of words(old)) fade(w, lit.get(w), 0, seen.v || seen.edge - end > 300 ? 30 : 60);      // sooner where the edge is quick, or it would run over them
    come(title, lit.get(title) ?? 0, 80, 70 * pace + late);
    // On a phone home's caption lies below the necklace and is uncovered by the edge. On a wide screen, and where home was scrolled, the necklace has to leave its place first
    if (to !== 'home') come(second, lit.get(second) ?? 0, 100, 130 + late); else if (wide.matches || below < seen.edge) come(second, lit.get(second) ?? 0, 100, 190);
    if (to !== 'home') opened = performance.now();
    if (to !== 'home' && !unseen) for (const e of light?.children ?? []) come(e, 0, 120, 50);      // the light page's words come with the heading, not before it
    stand(next, { how: 'travel', from: touched, after: acts.go?.(c) });
    return;
  } else if (seed && !(seen?.edge > under) && end > under && p.picture.getBoundingClientRect().top > 0) {      // where some dark is still on the screen it comes down from there. So too if home was left scrolled: the necklace would run out of the top of its dark square
    since = null; l.grow(p, seed, { end: forget }); words(page()).forEach((w) => come(w, 0, 100, wide.matches ? 310 : 280)); shown();      // the dark has reached them by then
  } else if (to === 'home' && end > under) {
    for (const w of words(old)) if (!+lit.get(w)) fade(w, 0, 0, 1);      // the dark was still on its way down over that page: pale words it had not reached may not turn up on the light one
    l.sheet(p, Math.max(under, seen?.edge ?? 0), { head: p.ground, end: forget }); shown();
  } else {
    const up = seen?.edge > under && !(end > under);
    if (up && p && there) { stay('words'); for (const w of words(old)) fade(w, lit.get(w), 0, seen.v ? 0 : 30); } else forget();      // turned round on its way down it is quick from the first frame: it would run over the caption
    if (up) l.lift(null, seen, { then: p, end: () => { forget(); if (p && turn === mine) { shown(); acts.cut?.(c); } } });
    else if (p && end > under && (!seen || seen.at != null)) l.lift(p, seen?.edge > under ? seen : null, { top: Math.max(under, seen?.edge ?? 0), head: p.ground, ms: 240 });      // from under the header, or from where it still is on its way up
    else l.put(p);
    const slot = shot && $(back ? '.slot' : '[data-shared]', back ? link : page());
    if (slot) photo.go(shot, slot, { ms: back ? 300 : 360 });
    if (up) { stones?.press(null); gold?.clear(); return; }      // what is on the dark goes with it, as it is. The stones lie as this page wants them when they are out of sight
    shown();
  }
  if (p) acts.cut?.(c); else gold?.clear();
}

// ---- A finger, a mouse, the keyboard on the necklace
const held = touch(main, picture, {
  here: () => now.page, since: (t) => t - opened,
  press(part, at, how = calm.matches ? 'cut' : 'travel') {
    hurry();
    if (part === 'home') { if (how !== 'cut') l.raise(1.03); } else {
      if (now.page === 'home') finer(full());
      stones?.press(part, at, how); gold?.wake?.();
      if (!stones) call(part);
      $$(`[data-page="${part}"] .paper img`).slice(0, 3).forEach((i) => (i.loading = 'eager'));      // the time of the tap itself is used
    }
    acts.press?.(about(part === 'home' ? 'whole' : part, at, part === 'home', how));
  },
  name: (part) => part !== 'home' && call(part),
  release(how = calm.matches ? 'cut' : 'travel') {
    stones?.press(null, null, how); gold?.wake?.(); call(null); if (now.page !== 'home') l.raise(1);
    acts.release?.(about(state, null, false, how));
  },
  // The part's own link is clicked, so that everybody hears of it in the usual way: the router, and whatever else listens for clicks
  open: (part, x, y) => $(part === 'home' ? '[data-page]:not([hidden]) .homeward' : `.pn-dot[data-s="${part}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y })),
});

// ---- The first load. The drawing stands in the first paint; when the stones have come they are put down on it, once in a visit. A touch ends that at once
let fresh = false, opening = false;
const finish = () => delete picture.dataset.drawing;
const hurry = () => {
  if (opening) { opening = false; stones.hurry(); acts.cut?.(about('whole', null, false, 'cut')); } else if (fresh && plain.complete) finish();
  fresh = false;
};
// As a bitmap a picture is unpacked beside the page's own work, and costs no frame when the stones take it over
const unpacked = (img) => fetch(img.src, { cache: 'force-cache' }).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' })).catch(() => img.decode().then(() => img));
async function wake() {
  const loads = Promise.all([unpacked(plain), unpacked(lines), fetch(picture.dataset.parts).then((r) => r.json())]).catch(() => null);
  const code = import(LATER).then((m) => { m.viewer(tools); return m; }).catch(() => null);
  await plain.decode().catch(() => {});
  if (state === 'whole' && !fresh) finish();                                   // on a page of its own the drawing waits for the stones: they lie otherwise there
  const got = await loads, { necklace, goldOn, states, version } = (await code) ?? {};
  stones = window.__stones = (got && necklace?.(picture, { image: got[0], lines: got[1], data: got[2], states: { ...states, ...version.states }, width: (drawn = full()) })) ?? null;
  if (stones) {
    acts = version;
    if (acts.first || acts.press || acts.go || acts.cut) gold = window.__gold = goldOn(picture);
  } else { html.dataset.plain = ''; again(); }                                  // no pieces, only the plain picture: a version that brings the necklace nearer takes that back here (html[data-plain] in its styles)
  if (stones && fresh) {
    fresh = false; opening = true;
    Promise.all([stones.open().then(finish), acts.first?.(about('whole', null, false))]).then(() => (opening = false));
  } else {
    const soft = stones && state !== 'whole' && 'drawing' in picture.dataset;      // this page was open before the stones had come: its drawing turns into the necklace, and not from one frame to the next
    stones?.want(state, { how: calm.matches || 'drawing' in picture.dataset ? 'cut' : 'travel' });
    if (frame()) acts.cut?.(about(state, null, false, 'cut'));
    requestAnimationFrame(() => {                                                // after the stones and the gold have drawn themselves in this same frame
      finish();
      if (soft) { for (const c of $$('canvas')) c.animate({ opacity: [0, 1] }, 350); lines.animate([{ visibility: 'visible' }, { visibility: 'visible', opacity: 0 }], 350); }
    });
  }
}

// How wide the necklace is where it is largest, in CSS px: as many points are drawn, and no more. That is home, unless a version brings it nearer on a page (--size over 1):
// then it is drawn finer from that moment on, and on home as before from the next touch on
const finer = (w) => { if (stones && Math.abs(w / drawn - 1) > 0.02) stones.size((drawn = w)); };
const full = () => { const box = frame(); return box ? box.getBoundingClientRect().width / Math.min(1, getComputedStyle(box).getPropertyValue('--size')) : 320; };
const again = () => { fits(); l.again(place(), { head: place()?.ground, paper: slides && $('.paper', page()) }); };

start(change);
state = picture.dataset.state = frame()?.dataset.necklace ?? 'whole';
l.put(place());
if (state === 'whole' && 'stands' in html.dataset) finish();                   // a version without an opening (states.open: null, see build.mjs): the necklace stands from the first paint on
html.dataset.layer = '';
try { fresh = now.page === 'home' && !calm.matches && !sessionStorage.visit; sessionStorage.visit = 1; } catch { /* no storage: no first load either */ }
new ResizeObserver(again).observe(document.body);
addEventListener('resize', () => { again(); if (frame()) stones?.size((drawn = full())); });
addEventListener('pointerdown', hurry);
requestAnimationFrame(() => setTimeout(wake));      // after the first paint
