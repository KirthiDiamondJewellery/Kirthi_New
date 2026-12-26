/* Version 3, "The stroke": the opening titles of a good film.
   The long stroke of the logo's K leaves the part that was touched, turns over at the margin and writes the heading. Under the heading it comes to rest, like the
   line under a signature. The camera goes near, what lies far off passes into the dark: every page at rest is one close view of the necklace. */
import { states, hand, span, light, apart, about, worn, nearer, mix, CENTRE, CLASP } from '../states.js';
import { together } from '../layer.js';

const { hypot, abs, max, min, cos, sin, PI, ceil } = Math, RAD = PI / 180;

/* ---- The close views ---- */
const lamp = (x, y, a, b) => (p) => 1 - hand(span(hypot(p.x - x, p.y - y), a, b));
const dim = (q, share, t) => { const u = hand(span(t, 0, 190 + 220 * share)); light(q, share, u); if (share < 0.02) q.there *= 1 - u; };
const angle = (p) => abs(p.angle), isLine = (p) => p.kind === 'arc' || p.kind === 'construction', isSketch = (p) => p.kind === 'sketch' || p.kind === 'sheet';
const gone = (q, t) => { q.there *= 1 - hand(span(t, 0, 170)); };
const SHEET = [1081.2, 416.7], TURN = 23.88 * RAD, SMALLER = 0.9667;      // the engine's: laying the loose sketch on the necklace is a turn about this point
const off = (p, q, c) => isSketch(p) && (about(q, ...SHEET, -4 * RAD * hand(span(c.t, 0, 200)), 1), gone(q, c.t), true);      // on six of the pages it goes: the camera is on its way to something else

const front = lamp(437, 846, 105, 212);
const boutique = {
  held: 'f06', takes: 0, until: 440, begin: () => 0, over: states.boutique.over,
  move(p, t, q, c) {
    if (off(p, q, c)) return;
    if (p.kind === 'construction') return gone(q, c.t);
    const u = hand(span(c.t, 50, 440)), l = front(p);
    if (p.flower && p.flower !== 'f01') { apart(q, p, 440, 600, 0.11 * u, 1, 0); q.under = 0.45 * u * l; }
    if (p.kind === 'arc') { q.drawn = u; q.there *= mix(1, 0.4, u); }
    dim(q, l, c.t);
  },
};

const STRAY = 'k04 k05 k11 k-round-01 k-round-03 k-round-14 k-far k-arrow'.split(' ');
const TRACED = new Set('f01 f02 f03 f04 f05 f06 f07 f33 s31 s34 s35 s36 s37 s38 s40 s41 s42 s43 s44 s45 s46 s47 s48 s49 s50 s51 s52 s53 s54 s55 s56 s57 s60 b30 b31 b32 b33 b34 b35 b36 b37 b38 b39 b40 b41 b42 b43 b44 b45 b46 b47'.split(' '));
const corner = lamp(575, 770, 170, 350);
const custom = {
  held: 'k01', takes: 140, until: 480,
  begin: (p) => 90 + 0.3 * min(420, hypot(p.hx - 567, p.hy - 735)) + 12 * p.chance[0],      // the stones go first: the sketch comes to lie on their drawing. Both bright one upon the other could not be read
  move(p, t, q, c) {
    if (p.kind === 'sheet') { q.there = 1 - hand(span(c.t, 20, 200)); return; }
    if (p.kind === 'sketch') {
      const w = 0.97 * hand(span(c.t, 30, 410)) + 0.03 * hand(span(c.t, 390, 480));
      light(q, 1.25, w); about(q, ...SHEET, TURN * w, mix(1, SMALLER, w));
      if (STRAY.includes(p.id)) q.there = 1 - hand(p.id === 'k-arrow' ? span(c.t, 0, 150) : span(c.t, 200, 420));
      return;
    }
    if (p.kind === 'construction') return gone(q, c.t);
    if (TRACED.has(p.id)) { q.there = 1 - hand(t / 140); q.under = 0.35 * hand(t / 140); }
    dim(q, 0.86 * corner(p), c.t);
  },
};

// As it is worn: the front hangs a little longer, the sides go up towards the neck, and what lies behind it is dark
const brides = {
  spot: [440, 452], ring: 286, takes: 0, until: 460, begin: () => 0, press: states.brides.press,
  move(p, t, q, c) {
    if (off(p, q, c)) return;
    if (p.kind === 'construction') return gone(q, c.t);
    worn(q, p, 0.8 * hand(span(c.t, 60, 460))); dim(q, 1 - hand(span(angle(p), 60, 128)), c.t);
  },
};

// One finished flower. Round it, from far to near, the stones give way to their drawing
const loupe = lamp(778, 385, 50, 236);
const methodology = {
  held: 'f29', takes: 150, until: 420,
  begin: (p) => 110 + 200 * (1 - span(hypot(p.x - 776, p.y - 365), 50, 260)) + 10 * p.chance[0],
  move(p, t, q, c) {
    if (p === c.held) { light(q, 1.3, hand(span(c.t, 60, 300))); return; }
    if (off(p, q, c)) return;
    if (p.kind === 'construction') return gone(q, c.t);
    const s = loupe(p), u = hand(t / 150);
    if (p.kind === 'arc') { q.drawn = hand(span(c.t, 60, 300)); q.there = mix(1, 0.55 * s, hand(span(c.t, 0, 190 + 220 * s))); return; }
    q.there = 1 - u; q.under = s * hand(span(c.t, 60, 260)); dim(q, s, c.t);
  },
};

const heritage = {
  held: 'f14', takes: 110, until: 420,
  begin: (p) => (p.kind === 'brilliant' ? 90 + 0.4 * min(560, hypot(p.x - 140, p.y - 460)) : 0),
  move(p, t, q, c) {
    if (off(p, q, c)) return;
    if (isLine(p)) return gone(q, c.t);
    const row = p.kind === 'brilliant', far = 1 - hand(span(abs(p.angle + 46), 18, 70)), low = 1 - hand(span(p.y, 800, 890)), w = hand(span(c.t, 0, 260));
    if (p === c.held) { light(q, 0.95, w); return; }
    dim(q, 0.2 * far * low, c.t);
    if (row) light(q, 1.2 * far, hand(t / 110));
  },
};

// The two sides go round their own circle and meet at the clasp
const maison = {
  spot: CLASP, ring: 45, takes: 0, until: 560, begin: () => 0, press: states.maison.press,
  move(p, t, q, c) {
    if (off(p, q, c)) return;
    if (isLine(p)) return gone(q, c.t);
    const by = p.side < 0 ? 52.2 : -54.4, up = 180 - angle(p) - abs(by);      // up: how far from the clasp it comes to stand, in degrees
    about(q, ...CENTRE, by * RAD * hand(span(c.t, 60, 560)));
    if (p.side < 0 ? up < -1.5 : up < (p.kind === 'brilliant' ? 0 : 5)) q.there *= 1 - hand(span(c.t, 40, 260));
    dim(q, 1 - hand(span(up, 95, 128)), c.t);
  },
};

// The raised flower alone, brought to the eye with the three small stones that sit in front of its petals
const alone = lamp(567, 731, 30, 175);
const journal = {
  held: 'f01', takes: 0, until: 520, begin: () => 0, over: (p) => (p.flower === 'f01' && p.kind === 'stone' ? 10 : 0),
  move(p, t, q, c) {
    if (off(p, q, c)) return;
    if (p.kind === 'construction') return gone(q, c.t);
    if (p.flower !== 'f01') return dim(q, 0.75 * alone(p), c.t);
    const u = hand(span(c.t, 160, 520)); light(q, 1, hand(span(c.t, 60, 300))); nearer(q, 567, 730.5, 1.4, -14, -20, u); q.under = 0.3 * u;
  },
};

// The part a finger has chosen. On the page of another part it may lie in the dark, or be only drawn: it is lit at once, whatever that page makes of it, and goes dark again if the finger is taken away
const lights = new Map(), clock = () => document.timeline.currentTime ?? 0, shine = (l) => mix(l.from, l.to, hand(span(clock() - l.at, 0, l.ms)));
const choose = (state, ms) => {
  const id = pages[state]?.held, at = clock();
  if (id && !lights.has(id)) lights.set(id, { from: 0, to: 0, at, ms: 0 });
  for (const [i, l] of lights) { const to = i === id ? 1 : 0; if (l.to !== to) Object.assign(l, { from: ms ? shine(l) : to, to, at, ms }); }
};
const pages = Object.fromEntries(Object.entries({ boutique, custom, brides, methodology, heritage, maison, journal }).map(([name, s]) => [name, {
  ...s,
  move(p, t, q, c) {
    s.move(p, t, q, c);
    const l = p.id !== s.held && p.flower !== s.held && (lights.get(p.id) ?? lights.get(p.flower));
    if (l) { const u = shine(l); q.tone = mix(q.tone, 1, u); q.there = mix(q.there, 1, u); q.under *= 1 - u; }
  },
}]));

/* ---- The stroke. It is one line, a spiral that opens clockwise: a curl round the part, out beneath it, a belly low on the left, up to the margin, over, and along beneath the heading ---- */
// The curl: its middle, its radius at the beginning and at the end, px of the picture; from where to where, in degrees: 0 right, 90 below, clockwise
const CURL = {
  boutique: [437, 886, 88, 108, -200, 84], custom: [722, 930, 92, 116, -200, 92], brides: [440, 452, 266, 266, -14, 154],
  methodology: [776, 365, 84, 104, -200, 92], heritage: [100, 537, 84, 104, -200, 92], maison: [450, 114, 72, 92, -200, 92], journal: [567, 731, 92, 116, -200, 92],
};
const curl = (state) => { const [x, y, r, R, a, b] = CURL[state], n = ceil(abs(b - a) / 9); return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, t = mix(a, b, u) * RAD, d = mix(r, R, u); return [x + d * cos(t), y + d * sin(t)]; }); };
const GOLD = 'rgba(16,10,5,.45)';      // the dark rim that sets it off from the white stones

// What is written, line by line, and whether a place of the page lies within d px of it
const rows = (el) => { const q = document.createRange(); q.selectNodeContents(el); return [...q.getClientRects()].filter((r) => r.width > 1); };
const near = (all, [x, y], d) => all.some((r) => hypot(max(r.left + scrollX - x, 0, x - scrollX - r.right), max(r.top + scrollY - y, 0, y - scrollY - r.bottom)) < d);
// The heading: X0 to X1 all of it, x0 to x1 its last line, low its lower edge. CSS px of the page
const words = (title) => {
  const all = rows(title), last = all.filter((r) => r.bottom > all.at(-1).bottom - 9), left = (l) => min(...l.map((r) => r.left)) + scrollX, right = (l) => max(...l.map((r) => r.right)) + scrollX;
  return { X0: left(all), X1: right(all), x0: left(last), x1: right(last), low: title.getBoundingClientRect().bottom + scrollY };
};
// Beneath it: from the margin, where the stroke turns over, in one bend that opens more and more, and on to a little past the last letter.
// Down there the sentence begins: the bend is over before the first of its letters, see .sub in stroke.css
const under = ({ x0, x1, low }, wide) => {
  const m = max(5.5, x0 - (wide ? 44 : 15)), y = low + (wide ? 14 : 8), X = x1 + (wide ? 10 : 5), A = min(wide ? 150 : 86, 0.6 * (X - m)), B = wide ? 58 : 42, pts = [];
  for (let i = 0; i <= 9; i++) { const t = (i / 9) * 90 * RAD; pts.push([m + A * (1 - cos(t)), y + B * (1 - sin(t))]); }
  const k = max(2, ceil((X - m - A) / 16));
  for (let i = 1; i <= k; i++) { const u = i / k; pts.push([mix(m + A, X, u), y - (wide ? 7 : 4) * u ** 2.2]); }
  return { pts, m, top: y + B, turn: 2, rest: 3, flat: 9 };
};

// All of it that is out. If another part is chosen, the stroke that lies under the old heading goes with that heading, where it is: its head stops, its tail runs up to it, and it is gone.
// The way back round its own part would lead it across the new page, round a place where nothing is left. That way is only taken on the way home
const out = new Set(), mine = (t) => { out.add(t); t.away = () => out.delete(t); return t; };
const leave = (t, ms = 130) => {
  if (t.gone) return; t.gone = true;
  const from = t.u || 1, [a, b] = t.stretch(); t.stretch = () => [mix(a, b, (1 - t.u / from) ** 2), b];
  t.move = (u, v, goal, dt) => { const x = u - (from * dt) / ms; return x > 0 ? [x, -1] : [0, 0]; };
  const { draw } = t; t.draw = (p, x, layer) => { x.save(); x.beginPath(); x.rect(0, 0, 1e5, p.edge); x.clip(); draw(p, x, layer); x.restore(); };      // the necklace may push it down as it goes: nothing of it on the light page
  t.run(0);
};

// What a list of [place, value] says at a place
const read = (list, at) => { let i = 1; while (i < list.length - 1 && list[i][0] < at) i++; const [a, v] = list[i - 1], [b, w] = list[i]; return mix(v, w, min(1, max(0, (at - a) / (b - a)))); };
// The whole stroke for a page: where it runs, how broad it is, and what the words ask of it
function trace(c, ms) {
  const { gold, state, box, title, wide } = c; let n, over, u, share, x1, places, path, broad;
  const line = gold.way({
    box, reach: 0,
    places(h) {
      const w = words(title); x1 = w.x1; u = under(w, wide);
      const way = curl(state).map(([x, y]) => [h.x + x * h.s, h.y + y * h.s]); n = way.length - 1;
      const [ex, ey] = way[n], [fx, fy] = way[n - 1], l = hypot(ex - fx, ey - fy), tx = (ex - fx) / l, ty = (ey - fy) / l, { m, top } = u, far = hypot(ex - m, ey - top), many = ceil(far / 12);
      const P = [ex + tx * far * 0.42, ey + ty * far * 0.42];
      // The way out to the margin. In a low window it would pass the last letters of the heading: then its belly hangs lower, by as much as they need
      const belly = (deep) => Array.from({ length: many - 1 }, (_, i) => { const t = (i + 1) / many, v = 1 - t; return [v ** 3 * ex + 3 * v * v * t * P[0] + (3 * v * t * t + t ** 3) * m, v ** 3 * ey + 3 * v * v * t * P[1] + 3 * v * t * t * (top + deep) + t ** 3 * top]; });
      const letters = rows(title); let deep = wide ? 90 : 52, flight = belly(deep); for (let i = 0; i < 10 && flight.some((p) => near(letters, p, wide ? 14 : 10)); i++) flight = belly((deep += 24));
      way.push(...flight); over = way.length; way.push(...u.pts); path = way;
      return way.map(([x, y], i) => [x, y, i >= over ? 1 : i <= n ? 0 : hand((i - n) / (over - n)), 0, 1]);
    },
    shape(K) {
      places = K; const C = (share = K[n]), M = K[over], F = K[over + u.flat], z = wide ? 1.6 : 1;
      const swell = [[0, 0.12], [C * 0.6, 0.27], [C, 0.4], [mix(C, M, 0.42), 1], [mix(C, M, 0.8), 0.66], [M, 0.4], [F, 0.27], [mix(F, 1, 0.6), 0.32], [1, 0.14]];
      const still = [[0, 0.12], [M, 0.1], [mix(M, F, 0.6), 0.14], [mix(F, 1, 0.45), 0.27], [mix(F, 1, 0.75), 0.3], [1, 0.1]]; broad = (at) => 12.5 * z * mix(read(swell, at), read(still, at), 0.44);      // as broad as it is when the heading is written
      return { ms, lets: 0.32 * ms, follow: 1.05 * ms, rest: K[over + u.rest], width: 12.5 * z, turns: [[K[over + u.turn], 1]], shade: GOLD, swell, still };
    },
  });
  // When the head comes by beneath a place of the heading. Not the engine's passes(): in a low window the way out from the necklace may lie nearer to the last letters than the line beneath them
  const beneath = (x) => line.when(read(u.pts.map((p, i) => [p[0], places[over + i]]), x));
  // When the tail has gone by the sentence. In a low window the way to the margin leads across the place where that will stand; elsewhere it comes near no letter of it: 0
  const free = (sub) => {
    const letters = sub ? rows(sub) : []; let i = over; while (i >= 0 && !near(letters, path[i], 2.5 + broad(places[i]) / 2)) i--;
    return i < 0 ? 0 : (0.32 + (1.05 * line.when(places[min(over, i + 1)])) / line.when(places[over + u.rest])) * ms;
  };
  return mine(Object.assign(line, { curl: () => share, beneath, free, fits: () => abs(words(title).x1 - x1) < 1, anew: () => trace(c, ms) }));
}
// The typefaces may come when the stroke lies there already: the heading is set anew, broader or narrower, and the stroke with it. The gold by itself heeds only the necklace's frame
const refit = () => {
  const old = line; if (!out.has(old) || old.gone || old.fits()) return;
  if (old.u < 1) { setTimeout(refit, 200); return; }
  line = old.anew(); line.show(1); old.clear();
};
// The curl alone, while the finger is down
const coil = ({ gold, state, box, wide }) => gold.way({
  box, reach: 0, places: (h) => curl(state).map(([x, y]) => [h.x + x * h.s, h.y + y * h.s, 0, 0, 1]),
  shape: () => ({ ms: 170, lets: 0, follow: 1, rest: 0, width: wide ? 14 : 12.5, shade: GOLD, swell: [[0, 0.12], [0.6, 0.27], [1, 0.4]] }),
});

// Our words lie over the engine's own fades and begin with them, and those begin with the edge. They are not taken off: the engine waits for the first movement of a change that has begun, and one
// that was cancelled counts as begun. What is left of ours from before goes
const say = (el, frames, delay, duration) => {
  const all = el.getAnimations(), theirs = all.find((a) => a.id === 'words'); for (const a of all) if (a.id === 'said') a.cancel();
  const a = el.animate(frames, { id: 'said', delay: max(0, delay), duration, fill: 'backwards' }); if (theirs) together([theirs, a]); return a;
};
const come = (el, from, ms) => el && say(el, [{ opacity: 0 }, { opacity: 1 }], from, ms);

/* ---- The heading, uncovered by the head of the stroke: a soft edge one letter wide ---- */
const uncover = (title, line, late, edge = 26) => {
  const r = title.getBoundingClientRect(), { X0, X1, x0, x1 } = words(title), n = 12, w = r.width, W = 2 * w + edge, h = edge / 2, times = [];
  for (let i = 0; i <= n; i++) times.push(max(0, late + line.beneath(mix(x0 - h, x1 + h, i / n))));
  const from = times[0], all = max(1, times[n] - from), image = `linear-gradient(90deg, #000 ${w}px, transparent ${w + edge}px)`, size = `${W}px 100%`;
  const letters = say(title, times.map((t, i) => {
    const position = `${mix(X0 - h, X1 + h, i / n) - scrollX - r.left - w - h}px 0`;
    return { offset: min(1, max(0, (t - from) / all)), opacity: i ? 1 : 0, maskImage: image, maskSize: size, maskRepeat: 'no-repeat', maskPosition: position, WebkitMaskImage: image, WebkitMaskSize: size, WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: position };
  }), from, all);
  // One clock for both. The gold's own begins with the first frame after the lift, that of the heading only when the browser has this frame on the screen: on a slow phone the stroke would be far
  // ahead of its letters. So it goes by theirs, one frame ahead
  const { step } = line; let was = -16;
  line.step = (dt) => { if (letters.playState === 'running') { dt = letters.currentTime - was; was += dt; } return step(dt); };
  return from + all;
};

/* ---- The seven small rings on home. The ribbon leaves them on the first visit ---- */
const PLACES = { heritage: [102, 535], boutique: [438, 885], custom: [727, 932], journal: [567, 735], methodology: [775, 357], maison: [450, 112], brides: [440, 720] };
let marks = null;
const rings = () => {
  if (marks) return marks;
  marks = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); marks.setAttribute('class', 'marks'); marks.setAttribute('viewBox', '0 0 900 1206'); marks.style.opacity = 0;
  // A ring as the logo draws one: heavy in front, fine behind. The mask is the pen that goes round it
  const ring = 'M0-17A17 17 0 1 1 0 17A17 17 0 1 1 0-17ZM-1-16A14.4 14.4 0 1 0-1 12.8A14.4 14.4 0 1 0-1-16Z';
  marks.innerHTML = '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset=".15" stop-color="#e7b864"/><stop offset=".5" stop-color="#b98238"/><stop offset=".8" stop-color="#eec57a"/></linearGradient>'
    + Object.entries(PLACES).map(([s, [x, y]]) => `<g data-s="${s}" transform="translate(${x} ${y})"><mask id="m-${s}" maskUnits="userSpaceOnUse" x="-24" y="-24" width="48" height="48"><circle r="15" transform="rotate(-120)" fill="none" stroke="#fff" stroke-width="17" pathLength="1" stroke-dasharray="1.02 2"/></mask><path mask="url(#m-${s})" d="${ring}" fill="url(#g)" fill-rule="evenodd" stroke="#1a120b" stroke-width="5" paint-order="stroke"/></g>`).join('');
  document.querySelector('.ground > .picture').append(marks); document.fonts.addEventListener('loadingdone', refit);
  return marks;
};
const ringOf = (state) => rings().querySelector(`[data-s="${state}"]`);
// To an opacity from wherever it is
const dimmed = (el, to, ms = 0, delay = 0) => { const from = getComputedStyle(el).opacity; el.getAnimations({ subtree: true }).forEach((a) => a.cancel()); el.style.opacity = to; if (ms && from != to) el.animate([{ opacity: from }, { opacity: to }], { duration: ms, delay, fill: 'backwards' }); };

// The first visit. The ribbon goes on where the upright of the K ends, down the margin beside the title, once round the necklace outside, and closes at the clasp
const tour = ({ gold, box, wide }) => gold.way({
  box, reach: wide ? 60 : 34,
  places(h) {
    const k = document.querySelector('.wordmark .mark').getBoundingClientRect(), x = k.left + scrollX, m = max(8, x - (wide ? 44 : 14)), at = (r, deg) => [h.x + (440 + r * cos(deg * RAD)) * h.s, h.y + (452 + r * sin(deg * RAD)) * h.s];
    const [cx, low] = at(532, 90), [, cy] = at(0, 0), K = [x + 0.024 * k.width, k.top + scrollY + 0.985 * k.height], way = [K, [K[0] - 0.05 * k.height, K[1] + 0.26 * k.height], [mix(K[0], m, 0.75), K[1] + 0.9 * k.height], [m, K[1] + 2.2 * k.height], [m, mix(K[1] + 2.2 * k.height, cy, 0.6)]];
    for (let i = 0; i < 10; i++) { const t = (i / 10) * 90 * RAD; way.push([cx - (cx - m) * cos(t), cy + (low - cy) * sin(t)]); }
    for (const [r, deg] of [[532, 90], [530, 75], [522, 60], [508, 45], [488, 30], [464, 15], [441, 0], [421, -15], [405, -30], [392, -45], [378, -60], [362, -74], [342, -88]]) way.push(at(r, deg));
    return way.map(([x, y]) => [x, y, 1]);
  },
  shape: (k) => ({ ms: 1400, lets: 600, follow: 860, width: wide ? 8 : 6, shade: GOLD, turns: [[k[4]], [k.at(-7)]], swell: [[0, 0.1], [k[3], 0.5], [k[4], 0.3], [k[13], 0.95], [k[17], 1], [k[21], 0.35], [k.at(-4), 0.6], [1, 0.2]] }),
});

// The close views need a larger canvas than home's. The engine makes it larger in the frame in which the finger lifts, and smaller again at the next touch on home: that was the dearest
// thing in both. On a screen with two points or more per px it is made once, in an idle moment, and stays. It has as many points as the photograph is wide, 900: with the engine's most,
// 1152, the close views looked the same and there was half as much again to paint. When the still picture takes over again at home nothing is seen of it at 2.6 and at 3 points per px;
// at exactly 2 the necklace becomes a touch sharper in that frame
let large = false;
const keep = (stones) => {
  if (large || devicePixelRatio < 2) return;
  const { size } = stones; large = true; stones.size = (wide, home) => size(450, home);
  (window.requestIdleCallback ?? setTimeout)(() => { if (!document.querySelector('.ground > .picture').hasAttribute('data-pieces')) stones.size(); });
};

let line = null, ring = null, lets = null;      // the stroke of the page that shows, the curl under the finger, and see first()
export default {
  name: 'stroke', states: { open: null, ...pages }, paper: 'uncovers',
  first(c) {
    keep(c.stones); const all = rings(), seen = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, now = performance.now();
    if (now > 4000) return dimmed(all, 1, 150);                  // it came late: somebody may be reading already
    all.style.opacity = 1;
    const t = mine(tour(c)), after = max(80, seen + 500 - now), last = after + 1400, bar = document.querySelector('.bar.top');
    lets = scrollY ? null : bar.animate([{ backgroundColor: 'transparent' }, { backgroundColor: 'transparent' }], { duration: after + 1000 }); addEventListener('scroll', () => lets?.cancel(), { once: true });
    for (const [s, place] of Object.entries(PLACES)) ringOf(s).querySelector('circle').animate([{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }], { delay: s === 'brides' ? last : min(last, after + t.passes(place)), duration: 170, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' });
    return t.run(1, { after });
  },
  // how 'cut': the keyboard, or less motion is asked for. Then nothing moves. For the keyboard (at: null) the browser's own ring goes round the part: a curl so near it would only blur it
  press(c) {
    const { state, how, at } = c, still = how === 'cut';
    if (state === 'whole') { ring?.run(0); ring = null; return; }      // the necklace of a page is picked up by the engine. The stroke lies still: for the smallest movement of it the gold needs two canvases as large as the screen, and the finger would wait for them
    choose(state, still ? 0 : 110);
    for (const t of out) if (t !== line) still ? t.clear() : leave(t);
    ring = still && !at ? null : mine(Object.assign(coil(c), { of: state })); if (still) ring?.show(1); else ring.show(0.35).run(1);
    for (const g of rings().children) if (g.dataset.s) {
      const to = g.dataset.s === state ? 0 : 1; if (g.style.opacity !== `${to}`) dimmed(g, to, still ? 0 : 110);
      if (!to && !still) g.lastChild.animate([{ transform: 'none' }, { transform: 'scale(2.6)' }], { duration: 110, easing: 'cubic-bezier(.3,.1,.4,1)' });      // the small ring opens under the finger
    }
  },
  release({ how }) {
    const still = how === 'cut'; choose('', still ? 0 : 280); if (still) ring?.clear(); else ring?.run(0); ring = null;
    for (const g of rings().children) if (g.style.opacity === '0') dimmed(g, 1, still ? 0 : 150, 90);
  },
  go(c) {
    const { state, title, sub, wide } = c, begun = ring?.of === state ? ring : null, drawn = begun ? begun.stretch()[1] : 0, all = rings();
    for (const t of out) if (t !== begun) t === line && state === 'whole' && !t.gone ? t.run(0) : leave(t);
    ring = line = null; choose(state, 110);
    if (state === 'whole') { begun?.clear(); for (const g of all.children) if (g.style.opacity === '0') dimmed(g, 1); dimmed(all, 1, 160, 390); come(title, 130, 80); return; }
    dimmed(all, 0, 80);
    line = trace(c, ((wide ? 385 : 350) - (drawn ? 28 : 0)) / (1 - 0.3 * drawn));
    const first = drawn && line.when(drawn * line.curl());
    line.run(1);
    if (drawn) { line.step(first); begun.clear(); }      // it goes on where the curl under the finger ends. Not show(), and clear() only now: either would draw at once, and this frame has enough to do
    const end = uncover(title, line, -first);
    come(sub, max(end - 10, line.free(sub) - first), 100);
  },
  cut(c) {
    const { gold, stones, state, calm } = c, home = state === 'whole'; gold.clear(); choose('', 0); ring = null; lets?.cancel(); keep(stones);
    dimmed(rings(), home ? 1 : 0); for (const g of marks.children) dimmed(g, 1);
    line = home ? null : trace(c, 420).show(1, calm ? 150 : 0);
    if (!home) stones.size(document.querySelector('.ground > .picture').getBoundingClientRect().width);      // the engine has asked for more points before the necklace was in its place, so they lie a fraction beside those of the screen after a press
  },
};
