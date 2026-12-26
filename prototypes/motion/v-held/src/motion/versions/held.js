/* Version 1, "Held": the gold closes round what you touch and does not let go.

   A narrow strip of sheet gold lies round each of the seven parts: these can be touched. Under the finger it springs up and open, a loop as wide as a fingertip. When the finger has gone it
   is drawn in, takes on the outline of the part, its ends meet, and it stays round the part for as long as its page is open. Going home it opens once more and lies down round its stone.
   The strip is bent to the part's own outline, stands on its edge and is seen a little from the front: so its near side shows the outer face and lies before the stones, its far side the
   inner face, and lies behind the petals.

   The engine's gold.hold() gives the clock, the springs and the place; the drawing is this file's own. */
import { GOLD } from '../ribbon.js';
import { together } from '../layer.js';
import { states, hand, span, giveWay, about, shift, light, alongRing, CENTRE, ROW } from '../states.js';

const { sin, cos, min, max, abs, hypot, round, ceil, exp, sqrt, atan2, PI } = Math, RAD = PI / 180;
const clamp = (x) => min(1, max(0, x)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ORDER = ['boutique', 'journal', 'custom', 'heritage', 'methodology', 'brides', 'maison'];      // the seven, as the gold comes under them at the first load: from the front up to the clasp
const HUSH = 0.05, LIES = 0.15, OPEN = 0.5, SHUT = 1;                                                  // shares of a strip's story. HUSH: it lies there, dimmed like the stones, while the finger is on another part

// ---- The light. The colours are those of the logo file in their order; which of them a piece of the strip shows depends on the way it looks, as on real bent sheet
const RAMP = GOLD.reduce((all, v, i) => (i % 2 ? all.at(-1).push(...[1, 3, 5].map((k) => parseInt(v.slice(k, k + 2), 16))) : all.push([v]), all), []);
const tint = (t) => { let i = 1; while (i < RAMP.length - 1 && RAMP[i][0] < t) i++; const a = RAMP[i - 1], b = RAMP[i], u = clamp((t - a[0]) / (b[0] - a[0])); return [1, 2, 3].map((k) => mix(a[k], b[k], u)); };
const css = (c, k = 1) => `rgb(${c.map((v) => round(min(255, v * k))).join()})`, over = (a, b, u) => a.map((v, i) => mix(v, b[i], u));
// x: how far a face looks to the right, -1..1. Deep at the left, a flash in the middle, bright to the right: the light on the hoop round the logo's diamond
const face = (x) => tint(x < -0.42 ? 0.045 * (1 + x) : x < 0.12 ? mix(0.026, 0.7, (x + 0.42) / 0.54) : mix(0.7, 0.9, ease(0.12, 0.6, x)));

// ---- The outline of a part as metal follows it: its hull, pressed in between the petals, its corners as round as sheet can be bent. How far it reaches, every two degrees
const N = 180, STEP = PI / 90;
function outline(points, dip = 0.25, soft = 8) {
  const far = (poly) => { const r = Array(N).fill(0); poly.forEach(([ax, ay], i) => { const [bx, by] = poly[(i + 1) % poly.length], d = ax * by - ay * bx, a = atan2(ay, ax) / STEP, b = a + atan2(d, ax * bx + ay * by) / STEP; for (let k = ceil(min(a, b) - 1e-6); k <= max(a, b) + 1e-6; k++) { const j = (k + 2 * N) % N; r[j] = max(r[j], d / (cos(k * STEP) * (by - ay) - sin(k * STEP) * (bx - ax))); } }); return r; };      // each side is asked only in the directions it covers
  const s = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) <= (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0])) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = far([...half(s), ...half(s.reverse())]), own = far(points), w = (soft / 360) * N, m = ceil(3 * w), bell = Array.from({ length: 2 * m + 1 }, (_, k) => exp(-((k - m) ** 2) / (2 * w * w))), all = bell.reduce((a, b) => a + b);
  return hull.map((_, i) => bell.reduce((sum, g, k) => { const j = (i + k - m + N) % N; return sum + g * mix(hull[j], own[j], dip); }, 0) / all);
}
const reach = (r, deg) => { const x = (((deg / 360) % 1) + 1) % 1 * N, i = x | 0, f = x - i, a = r[(i + N - 1) % N], b = r[i % N], c = r[(i + 1) % N], d = r[(i + 2) % N]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };

// ---- The strip. Degrees run clockwise on the screen: 0 right, 90 the near side, 270 the far side. Lengths in CSS px, places round the part in px of the picture
const STRIP = {
  mid: 112, lies: [30, 390], open: [47, 371], shut: [24, 462],      // where its two ends are at each share of its story, and the place that comes up first and is pressed home first
  under: 1.04,                                                      // how far out it lies while nothing is touched: just clear of the petals, its near side before the stones beside it, its far side under them
  off: [0.02, 0.13],                                                // open it stands off: in the middle, at its ends. How wide the loop is altogether: see foot() and for()
  high: [2.6, 0.062], back: 0.5, thick: [0.6, 0.0075], lean: -7,    // how high it stands: so much, and so much for every px across; its far side against that; the thickness of the sheet
  low: 0.6,                                                         // how high it stands there, against that: lower it is a hair, and nobody sees which seven parts can be touched
  taper: 24, tail: 2.6, takes: [0.18, 0.3, 0.28],                   // over how many px its free end thins out, how far that end stands off, and s for coming up, closing, letting go
};
const OWN = {
  // a band sprung into the neckline, broad at the front, narrow at the sides and in the dark behind the neck, where its ends cross: never an even ring. It passes under the raised flower, from 40 to 84 degrees
  brides: { circle: 286, mid: 90, lies: [64, 116], open: [-58, 238], shut: [-98, 278], high: [7.5, 0], back: 0.2, thick: [1, 0], low: 0.38, taper: 46, takes: [0.2, 0.3, 0.28] },
  // the ring at the clasp; closed it goes round once more in front and rises as the hook from which the necklace hangs, on a nail
  maison: { circle: 40, shut: [24, 720], under: 0.6, low: 0.5, high: [1.5, 0.058], thick: [1.5, 0.0075], taper: 5, takes: [0.18, 0.3, 0.28] },
};
// The middle of each part as stones.where() gives it while the necklace is whole, px of the picture
const MIDDLE = { boutique: [436.9, 890.6], custom: [722.5, 932.7], methodology: [775.9, 364.6], heritage: [98.3, 537], journal: [567, 730.5], brides: [440, 452], maison: [450, 112] };

// Its foot at share u of its story, [[x, y, layer, height, in the air, up], ...]. turn: of the part, radians. gap: how far the necklace is open behind the neck, 0..1. tip: how wide the loop is at least
// in the air: 0 where it follows the outline of the part, 1 where it is a loop, round and seen a little from above. up: it has left its place under the neighbours
function foot(state, r, o, s, u, turn, gap, tip) {
  const R = (r.reduce((a, b) => a + b) / N) * s, big = o.circle ? 1 : max(R, 78 * s, tip) / R, thick = o.thick[0] + 2 * R * o.thick[1];
  const ajar = [12, -20].map((v) => v * clamp(big - 1)), up = clamp((u - LIES) / (OPEN - LIES)), home = clamp((u - OPEN) / (SHUT - OPEN)), [a, b] = [0, 1].map((i) => (u < LIES ? mix(o.mid, o.lies[i], state === 'brides' ? u / LIES : 1) : u < OPEN ? mix(o.lies[i], o.open[i] + ajar[i], up) : mix(o.open[i] + ajar[i], o.shut[i], home)));
  const L = o.shut[1] - o.shut[0] - 360, far = max(o.mid - o.open[0], o.open[1] - o.mid), M = max(24, ceil(((b - a) * RAD * R * big) / (R > 60 ? 3 : 1.5)));
  return Array.from({ length: M + 1 }, (_, i) => {
    const d = mix(a, b, i / M), k = min(1, abs(d - o.mid) / far), late = (x) => { const t = clamp(1.6 * x - 0.6 * k); return t * t * (3 - 2 * t); }, y = late(up), high = mix(o.low * clamp(u / LIES), 1, u < OPEN ? y : 1);
    if (state === 'brides') return [...neck(d, gap, 4.5 * up * (ease(30, 0, d - a) - ease(30, 0, b - d))).map((v) => v * s), d > 40 && d < 84 ? 0 : 1, high];      // its ends pass one another: one springs out a little, the other in
    if (d > 540) { const h = (d - 540) / 180, [x, y] = hook(h); return [x * s + (41 * s - (40 * s * mix(1 + o.off[0] + o.off[1], 1, late(home)) + thick + 0.8)) * (1 - ease(0, 0.5, h)), y * s, 1, high]; }
    // It is drawn in all round, takes on the outline as it comes to the stone, and its two ends are pressed home last. A wide loop is wound a little, and stands open at the right
    const off = o.off[0] + o.off[1] * k * k, past = d - a - 360, wind = 1 + (0.13 * (2 * (d - a) / (b - a) - 1)) * clamp(big - 1), out = u < OPEN ? mix(mix(0.8, 1, clamp(u / LIES)) * o.under, (1 + off) * big * wind, y) : (1 + off * (1 - late(home))) * mix(big * wind, 1, ease(0, 1, 1.2 * home - 0.2 * k));
    const air = ease(1.1, 1.6, out), q = mix(reach(r, d - turn / RAD) * s, R, air) * out + (past > -26 ? (thick + 0.3) * ease(-26, 6, past) + (state === 'maison' ? 0 : o.tail * ease(14, L, past)) : 0) + 0.5;
    return [q * cos(d * RAD), q * sin(d * RAD) * (1 - 0.1 * air), 1, high, air, u >= OPEN || y > 0.03];
  });
}
// In the neckline: while the necklace opens at the clasp the band opens with it, bent round its front as the row of stones is, see opened() in states.js
const neck = (d, gap, off) => { const [cx, cy] = CENTRE, a = (90 - d) * RAD * (1 - gap), more = ROW / (1 - gap) - ROW, q = OWN.brides.circle + more + off; return [cx - MIDDLE.brides[0] + q * sin(a), cy - MIDDLE.brides[1] - more + q * cos(a)]; };
// From the left of the ring at the clasp up to its middle line and over: share h of the way
const hook = (h) => {
  const t = min(1, h / 0.68), q = 1 - t; if (h <= 0.68) return [q ** 3 * -41 + 3 * q * q * t * -41 + 3 * q * t * t * -7 + t ** 3 * -7, q ** 3 * 0 + 3 * q * q * t * -42 + 3 * q * t * t * -58 + t ** 3 * -100];
  const w = (180 + 215 * (h - 0.68) / 0.32) * RAD; return [6 + 13 * cos(w), -100 + 13 * sin(w)];
};

// A strip that stands on its foot: where its upper edge is, which way it looks, how much of it is left towards its free end
function strip(state, r, s, u, turn, gap, tip) {
  const o = { ...STRIP, ...OWN[state] }, P = foot(state, r, o, s, u, turn, gap, tip), D = (2 * s * r.reduce((a, b) => a + b)) / N, H = o.high[0] + o.high[1] * D, thick = o.thick[0] + o.thick[1] * D, lean = o.lean * RAD;
  const home = (u - OPEN) / (SHUT - OPEN), head = state === 'maison' ? ease(0, 0.3, home) : 0, nail = head && { x: 6 * s, y: -103.5 * s, tx: 6 * s, ty: -103.5 * s, r: (1.4 + 4 * s) * head, layer: 1 };      // the nail in the wall, in the bend of the hook
  const M = P.length - 1, L = [0]; for (let i = 1; i <= M; i++) L[i] = L[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  return { H, thick, nail, pts: P.map(([x, y, layer, high, air = 0, up], i) => {
    const p = P[max(0, i - 1)], q = P[min(M, i + 1)], vx = q[0] - p[0], vy = q[1] - p[1], l = hypot(vx, vy) || 1, nx = vy / l, ny = -vx / l, end = state === 'brides' ? min(L[i], L[M] - L[i]) : L[M] - L[i];
    const w = sqrt(clamp((end + 0.05 * o.taper) / o.taper)), e = mix(H * mix(o.back, 0.85, air), H, clamp(0.5 + 0.9 * ny)) * w * high * (1 + 0.3 * air), side = nx * sin(lean) - ny * cos(lean);      // under 0: we see its outer face, over 0: its inner one
    return { x, y, nx, ny, w: w * mix(0.7, 1, high), tx: x + e * sin(lean), ty: y - e * cos(lean), front: side < 0, layer: side < 0 || (!o.circle && up) ? layer : 0, dim: state === 'brides' ? 1 - 0.85 * ease(0.7, 1, home) * ease(0, 0.9, -ny) : 1 };      // closed behind the neck it lies in the dark there, as the stones do
  }) };
}

// layer 0: what lies under the stones, 1: what lies over them. There its far side comes first, and the petals are cut out of it: [[x, y], ...], CSS px
function draw(c, g, layer, petals) {
  paint(c, g, layer, false);
  if (layer && g.pts.some((p) => p.layer && !p.front)) { c.globalCompositeOperation = 'destination-out'; c.beginPath(); for (const [x, y] of petals) c.lineTo(x, y); c.fill(); c.globalCompositeOperation = 'source-over'; }
  paint(c, g, layer, true);
  if (!layer || !g.nail) return;
  const { x, y, r } = g.nail, dome = c.createRadialGradient(x - 0.35 * r, y - 0.4 * r, 0, x, y, r); [[0, 0.95], [0.4, 0.6], [1, 0.03]].forEach(([at, t]) => dome.addColorStop(at, css(tint(t))));
  for (const [dx, dy, far, fill] of [[0.3, 0.7, r + 0.6, 'rgba(8,5,2,.6)'], [0, 0, r, dome]]) { c.beginPath(); c.arc(x + dx, y + dy, far, 0, 2 * PI); c.fillStyle = fill; c.fill(); }
}
function paint(c, { pts, thick, H }, layer, side) {
  const line = (list) => { c.beginPath(); for (const [x, y] of list) c.lineTo(x, y); }, n = pts.length;
  for (let from = 0, i = 1; i <= n; i++) {
    const was = pts[from], is = pts[i];
    if (is && is.layer === was.layer && is.front === was.front && (i - from < 2 || (is.x - pts[i - 1].x) * (pts[i - 1].x - pts[i - 2].x) >= 0)) continue;      // it is painted in pieces that run one way, left or right: along each the light is one gradient
    const p = pts.slice(max(0, from - 1), i + 1), front = was.front; from = i;
    if (was.layer !== layer || front !== side || p.length < 2) continue;
    const back = [...p].reverse(), rim = (q) => [q.tx - q.nx * thick * q.w, q.ty - q.ny * thick * q.w], X = p.map((q) => q.x), x0 = min(...X), x1 = max(...X) + 1e-3;
    const wall = c.createLinearGradient(x0, 0, x1, 0), edge = c.createLinearGradient(x0, 0, x1, 0); let last = -1;
    for (const q of p[0].x < p.at(-1).x ? p : back) {
      const at = clamp((q.x - x0) / (x1 - x0)); if (last >= 0 && (at - last) * (x1 - x0) < 1.6) continue; last = at;
      wall.addColorStop(at, css(face(front ? q.nx : -q.nx), front ? 1 : 0.8 * q.dim));
      // Its upper edge, the thickness of the sheet, polished: it catches the light where it looks to the upper left, and once more at the right
      edge.addColorStop(at, css(over(tint(0.62), [255, 232, 180], 0.25 + 0.62 * max(0, -0.62 * q.nx - 0.78 * q.ny) ** 2 + 0.6 * max(0, 0.8 * q.nx + 0.6 * q.ny) ** 3), q.dim));
    }
    c.lineJoin = 'round';
    if (front) {
      line(p.map((q) => [q.x + 0.12 * H, q.y + 0.3 * H])); c.strokeStyle = 'rgba(8,5,2,.4)'; c.lineWidth = 0.5 * H; c.stroke();      // its shadow on what lies beneath
      line(p.map(rim)); c.strokeStyle = 'rgba(12,8,4,.75)'; c.lineWidth = 1.1; c.stroke();                                              // and the dark gap between it and the stones it stands before
    }
    line([...p.map((q) => [q.x, q.y]), ...back.map((q) => [q.tx, q.ty])]); c.closePath(); c.fillStyle = wall; c.fill();
    if (front) { line(p.map((q) => [q.x, q.y - 0.3])); c.strokeStyle = 'rgba(64,34,10,.55)'; c.lineWidth = 0.6; c.stroke(); }
    line([...p.map((q) => [q.tx, q.ty]), ...back.map(rim)]); c.closePath(); c.fillStyle = edge; c.fill();
  }
}

// ---- The strip on the page: the engine's, with this drawing in it
const shapes = {};      // the outline of each part, worked out once
let quiet = false;      // while all seven are laid down at once: they are drawn together, with the last one
const shape = (stones, state) => (shapes[state] ??= (() => { const [mx, my] = MIDDLE[state], petals = stones.outline(state).map(([x, y]) => [x - mx, y - my]), { circle } = OWN[state] ?? {}; return [petals, circle ? Array(N).fill(circle) : outline(petals)]; })());
function held(gold, stones, state) {
  const t = gold.hold(state, Object.create(stones, { outline: { value: () => [MIDDLE[state]] } }), { circle: 0 }); if (t.held) return t;      // the engine need not work out an outline of its own
  const o = { ...STRIP, ...OWN[state] }, [petals, r] = shape(stones, state);
  let sheets = [null, null], was = '', shift = [0, 0];      // how it looked when it was drawn last, and by what part of a point it was drawn aside then
  let tip = 0;                                              // how wide it stands open at least, CSS px: round a fingertip, or nobody would see it close
  let wire = 0;                                             // six wires at once are too much to draw in every frame of a page change: they are drawn once, at this share of their story, and come and go by their strength
  const sheet = (picture, i) => { const c = document.createElement('canvas'); c.style.cssText = `position:absolute;left:0;top:0;width:auto;height:auto;margin:0;transform-origin:0 0;pointer-events:none;z-index:${i || -1}`; picture.append(c); return c.getContext('2d'); };      // under the stones, over them
  return Object.assign(t, {
    held: true,
    // A spring that never swings past its goal, and answers in the first frame. Let go it aims a little past nothing, so that its last bit does not linger.
    // A wire goes quickly, and so does the strip round the sketch: where another page opens the sketch is gone before it
    move(u, v, goal, dt) {
      if (goal < LIES && u > goal && u <= LIES) { wire ||= u; return [max(goal, u - (wire * dt) / 100), 0]; }
      if ((t.soft || wire) && goal === LIES && u < LIES) { wire = LIES; return [min(LIES, u + (LIES * dt) / 160), 0]; }
      wire = 0;
      const k = 0.0039 / (goal === SHUT ? o.takes[1] : goal > u ? o.takes[0] : u < LIES + 0.01 || (!goal && state === 'custom') ? 0.12 : o.takes[2]), to = goal || -0.05, p = u - to; v ||= -0.5 * k * p;
      const q = v + k * p, e = exp(-k * dt), x = (p + q * dt) * e; v = (v - k * q * dt) * e;
      return (goal ? abs(x) < 0.002 && abs(v) < 2e-5 : to + x <= 0) ? [goal, 0] : [to + x, v];
    },
    for(tapped) { if (t.u <= LIES || t.u >= SHUT) tip = tapped ? 46 : 0; return t; },      // only while the loop is not to be seen
    halt: () => OPEN,      // t.stop() makes it stand open until it is sent on
    sheets: () => sheets,
    away() { sheets.forEach((x) => x?.canvas.remove()); sheets = [null, null]; was = ''; wire = 0; },
    draw(p, still) {
      if (quiet) return;
      if (t.u > wire) wire = 0;
      const u = wire && t.u ? wire : t.u, much = wire && t.u ? t.u / wire : 1, picture = document.querySelector('.ground > .picture'), w = stones.where(state), s = p.s * w.size, q = min(2, devicePixelRatio || 1);
      const k = p.s / ((p.wide ??= picture.offsetWidth) / 900), X = p.x + w.x * p.s, Y = p.y + w.y * p.s, gap = state === 'brides' ? (stones.where('right').turn - stones.where('left').turn) / (320.9 * RAD) : 0;
      if (still) shift = [X, Y].map((v) => v - round(v * q) / q);      // once it stands still its pixels are laid exactly on those of the screen
      const looks = [u, w.turn, gap, s, q, shift].join(), [dx, dy] = shift;
      if (looks !== was) {      // it looks otherwise than before: it is drawn. Where it only goes with its stone the canvas is moved
        was = looks;
        const g = u && strip(state, r, s, u, w.turn, gap, tip), [m, l] = [cos(w.turn) * s, sin(w.turn) * s], cut = petals.map(([x, y]) => [x * m - y * l, x * l + y * m]);
        for (const i of [0, 1]) {
          const on = g ? [...g.pts, g.nail].filter((p) => p && p.layer === i) : []; if (!on.length) { sheets[i]?.canvas.remove(); sheets[i] = null; continue; }      // nothing of it lies there any more
          // Its canvas is as large as what lies there, with room for the shadow, and it only grows, by 16 points at a time: as long as its size stays there is nothing for the browser to lay out
          const x = (sheets[i] ||= sheet(picture, i)), c = x.canvas, edge = 0.6 * g.H + 6, side = (f, a, b) => f(...on.map((p) => f(p[a], p[b]))), to = (v) => ceil((v * q) / 16) * 16;
          const now = [-to(edge - side(min, 'x', 'tx')), -to(edge - side(min, 'y', 'ty')), to(side(max, 'x', 'tx') + edge), to(side(max, 'y', 'ty') + edge)];
          const [L, U, R, D] = (x.box = x.box ? now.map((v, j) => (j < 2 ? min : max)(v, x.box[j])) : now);
          if (c.width !== R - L || c.height !== D - U) [c.width, c.height] = [R - L, D - U]; else { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); }
          x.setTransform(q, 0, 0, q, dx * q - L, dy * q - U);
          draw(x, g, i, cut);
        }
      }
      for (const x of sheets) if (x) {
        const { style } = x.canvas, lies = `translate(${(X + x.box[0] / q - dx - p.x) / k}px, ${(Y + x.box[1] / q - dy - p.y) / k}px) scale(${1 / q / k})`;
        if (lies !== x.lies) style.transform = x.lies = lies; if (much !== x.much) style.opacity = x.much = much;
      }
    },
  });
}

// ---- The heading comes word by word where the old one stood, and the sentence after it. The engine has just begun both: what it knows about the start is taken from there
const split = () => { for (const h of document.querySelectorAll('.words h1')) if (!h.firstElementChild) h.replaceChildren(...h.textContent.trim().split(/\s+/).flatMap((w, i) => [i ? ' ' : '', Object.assign(document.createElement('span'), { textContent: w })])); };
const say = ({ title, sub, layer }) => {
  const [whole, second] = [title, sub].map((el) => el?.getAnimations().find((a) => a.id === 'words')); if (!whole) return;
  const { delay, duration } = whole.effect.getTiming(), from = +whole.effect.getKeyframes()[0].opacity, at = whole.startTime;
  if (from) whole.cancel(); else whole.effect.updateTiming({ duration: 1 });      // the heading itself stays away until its first word comes: whoever asks how much of it can be seen gets the right answer
  const mine = [...title.children].map((w, i) => w.animate([{ opacity: from }, { opacity: 1 }], { delay: delay + i * 40, duration, fill: 'backwards' }));
  if (at != null) for (const a of mine) a.startTime = at; else queueMicrotask(() => together([...(layer.movements?.() ?? []), ...mine]));      // they go by the clock of the edge, or on a busy phone they would come while the old ones still stand
  second?.effect.updateTiming({ delay: second.effect.getTiming().delay + (mine.length - 1) * 40 });
};

// ---- Our Methodology on a phone: the necklace stops under the header and is made as the five stages are read. Everything is a function of where the page is scrolled to: nothing is remembered, nothing takes time
const THUMB = '(max-width: 899px) and (min-height: 501px) and (orientation: portrait) and (prefers-reduced-motion: no-preference)';      // as in held.css: every phone held upright, also as low as its browser leaves the page with the address bar (390 x 664, 375 x 553)
let now = null, frame = 0, told = 0, finger = false;
const follow = () => {
  frame = 0;
  const page = document.querySelector('[data-page="methodology"]:not([hidden])'), picture = document.querySelector('.ground > .picture'), ground = picture.parentNode;
  if (!page || !matchMedia(THUMB).matches) {      // another page, a wide window, a phone held sideways, or less motion is asked for: there the necklace goes with its page like any other
    if (page && told) now.stones.scrub('methodology', (told = 0));
    if (picture.style.scale) { picture.style.scale = picture.style.translate = ''; if (page) now.gold.wake(); }
    return;
  }
  const head = page.querySelector('.head'), box = page.querySelector('.frame'), bar = document.querySelector('.bar.top').offsetHeight, stages = [...page.querySelectorAll('[data-stage]')];
  // While the page opens its light part is still on its way up, by a transform: that is taken off again, or everything below would be measured where it only is for a moment
  const moved = new DOMMatrix(getComputedStyle(page.querySelector('.paper')).transform).f, bottom = stages.at(-1).getBoundingClientRect().bottom - moved;
  ground.style.setProperty('--high', ground.offsetHeight + 'px'); ground.style.setProperty('--after', document.querySelector('main').getBoundingClientRect().bottom - bottom + 'px');
  // On its way up it becomes small enough to stand between the header and the light page. In the picture the necklace reaches from 56 to 957; its lower end keeps to the edge.
  // How high the dark is that stays is asked of the browser: on a phone whose address bar slides away, innerHeight is another height than svh
  const stays = parseFloat(getComputedStyle(ground).top) + ground.offsetHeight, u = ease(0, head.offsetHeight - stays, scrollY), h = box.offsetHeight / 1206, k = mix(1, min(1, (stays - bar - 22) / (901 * h)), u);
  const x = box.offsetLeft + box.offsetWidth / 2, y = 1500 + box.offsetTop + 957 * h, down = y * (1 - k) + (head.offsetHeight - box.offsetTop - 957 * h - 12) * u;
  // A stage is being read while its text passes the middle of the light that is left. Not before the first one is reached: when the page opens the stones are still being taken off
  const line = innerHeight * 0.62, tops = stages.map((s) => s.getBoundingClientRect().top - moved), i = tops.findLastIndex((t) => t < line), next = tops[i + 1] ?? bottom, share = i < 0 ? 0 : min(1, (i + (line - tops[i]) / (next - tops[i])) / 5);
  picture.style.scale = k; picture.style.translate = `${x * (1 - k)}px ${down}px`;
  if (share || told) now.stones.scrub('methodology', (told = share));
  now.gold.wake();
};
const begin = (c) => {
  if (!now) {
    split();
    const soon = () => { frame ||= requestAnimationFrame(follow); }, picture = document.querySelector('.ground > .picture');
    addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon);
    addEventListener('pointerdown', (e) => { finger = e.pointerType === 'touch'; }, true); addEventListener('keydown', () => { finger = false; }, true);
    addEventListener('page', () => { told = 0; picture.style.scale = picture.style.translate = ''; });      // the page has changed and nothing has been measured yet: the layer has seen where the necklace was
    // Where it has stopped it lies above the page, and feels the finger itself: there too it is the way home, and its gold begins to open
    const ground = picture.parentNode, on = (f) => ({ clientX: x, clientY: y }) => { const r = picture.getBoundingClientRect(); if (hypot(x - r.left - r.width / 2, y - r.top - 0.42 * r.height) < 0.48 * r.width) f(); };
    const gold = (u) => () => { if (now.state === 'methodology') held(now.gold, now.stones, now.state).run(u); };
    ground.addEventListener('pointerdown', on(gold(OPEN))); for (const end of ['pointerup', 'pointercancel', 'pointerleave']) ground.addEventListener(end, gold(SHUT));
    ground.addEventListener('click', on(() => document.querySelector('[data-page="methodology"]:not([hidden]) .homeward')?.click()));
  }
  now = c; follow();
};

const all = (gold, stones, f) => ORDER.forEach((state, i) => f(held(gold, stones, state), i, state));
const to = (t, u, how) => (how === 'cut' ? t.show(u) : t.run(u));
// While its page is open the neighbours keep a part of the room they made, so that the gold is seen to lie in it
const roomy = (state, share) => ({ ...states[state], press: (p, q, c) => giveWay(p, q, c, mix(1, p.kind === 'brilliant' ? 0 : share, hand(span(c.t, 40, 300)))) });
// The Heritage: an old photograph, and out of it, as white as ever, the flower that was touched and the row that is graded from it
const graded = alongRing(122, 540, 'both');
const heritage = {
  ...roomy('heritage', 0.5),
  move(p, t, q, c) {
    states.heritage.move(p, t, q, c);
    const w = hand(span(c.t, 60, 360));
    if (p === c.held) { q.gold = 0; light(q, 0.95, w); about(q, p.x, p.y, 0, 1 + 0.35 * w); shift(q, -14 * w, 0); }
    else if (p.kind === 'brilliant') { const u = hand(t / 110) * (1 - hand(span(graded(p), 0.35, 0.75))); q.gold *= 1 - u; q.tone *= 1 - 0.14 * u; }
  },
};

// The gold is only as good as what it holds: where the touched flower is small it comes a little nearer, on the spot. low: how far below its middle the point lies that stays where it is
const grown = (q, by, low = 0) => about(q, q.x, q.y + low, 0, 1 + by);
const boutique = { ...states.boutique, move(p, t, q, c) { states.boutique.move(p, t, q, c); if (p === c.held) grown(q, 0.16 * hand(span(c.t, 60, 360)), 56); } };
const methodology = { ...states.methodology, move(p, t, q, c) { states.methodology.move(p, t, q, c); if (p === c.held) grown(q, 0.14 * hand(span(c.t, 60, 360)) * (1 - hand(span(5 * c.u, 4.1, 4.8)))); } };
// The Journal: nothing of the old place is seen between its petals
const journal = { ...roomy('journal', 0.5), move(p, t, q, c) { states.journal.move(p, t, q, c); if (p === c.held || p.flower === 'f01') q.under = 0; } };

export default {
  name: 'held', paper: 'slides',
  states: {
    boutique, methodology, heritage, journal,
    left: { held: 'b85' }, right: { held: 'b01' },      // no page asks for these two: by them stones.where() says where the ends of the row are, on both sides of the clasp
  },

  // With the last stones the gold comes under the seven, one after the other; the last two, the band and the ring, grow along themselves. It waits for the stones and not for the clock:
  // the first frames of the opening are long, and count here as little as in stones.js. A touch meanwhile has called cut(): then the seven lie already
  first(c) {
    begin(c);
    return new Promise((laid) => { let at = 0, n = 0, last = 0; const look = (t) => { at += n ? min(n < 4 ? 34 : 100, t - last) : 0; n++; last = t; if (at < 920) requestAnimationFrame(look); else laid(); }; requestAnimationFrame(look); })
      .then(() => { const runs = []; if (now === c) all(c.gold, c.stones, (t, i) => { t.soft = i < 5; runs.push(t.run(LIES, { after: 50 * i })); }); return Promise.all(runs); });
  },
  press({ gold, stones, state, was, how }) {
    if (state === 'whole') { to(held(gold, stones, was).for(false), OPEN, how); return; }      // on the necklace of a page: that is the way home, and the strip begins to open
    gold.run(0); if (was === 'whole') all(gold, stones, (t) => to(t, how === 'cut' ? LIES : HUSH, how));
    to(held(gold, stones, state).for(finger), OPEN, how);
  },
  release({ gold, stones, state, how }) {
    gold.run(0); if (state === 'whole') all(gold, stones, (t) => to(t, LIES, how)); else to(held(gold, stones, state), SHUT, how);
  },
  go(c) {
    const { gold, stones, state, was, at } = c, tapped = finger && !!at;      // the browser's own Back and Forward have no finger on the part
    begin(c); say(c); gold.run(0);
    if (state === 'whole') all(gold, stones, (t, i, part) => { t.soft = part !== was; t.for(false).run(LIES, { after: part === was ? { boutique: 500, custom: 420 }[part] ?? 320 : part === 'custom' ? 430 : 300 + 25 * i }); });      // what was held is let go of when it is back in its place. The sketch is the last thing that comes back, so its gold is too
    else held(gold, stones, state).for(tapped).stop().run(SHUT, { after: state === 'brides' ? 640 : tapped && state !== 'maison' ? 150 : 30 });                                // Kirthi Brides: the gold is closed behind the neck when the necklace is
  },
  cut(c) {      // with less motion too: it is part of the picture, and clears with it
    const { gold, stones, state } = c;
    begin(c); gold.clear();
    if (state === 'whole') all(gold, stones, (t, i) => { quiet = i < 6; t.show(LIES); }); else held(gold, stones, state).show(SHUT);
  },
};
