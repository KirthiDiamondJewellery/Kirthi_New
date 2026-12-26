/* What the pieces of the necklace do: one entry for each page, and the helpers they are made of.

   A STATE
     held    id of the part it holds. Nothing covers it; where() and outline() speak of it
     begin   (p) => ms, when a part's own clock starts. Asked once for a whole flower. `after` in want() can replace it
     takes   ms, how long a part's own handling lasts
     until   ms, how long everything on the common clock lasts
     stands  ms, from when the finished pose stands and only c.live things go on (a swing). The way back starts from here; left out: from the end
     press   (p, q, c)      what a finger on it does, c.press from 0 to 1; left out: giveWay
     move    (p, t, q, c)   how a part lies t ms after its own start; at t = 0 and c.t = 0 as if nothing had happened
     over    (p) => number  what lies on top: the higher, the nearer (3 a stone, 4 the raised flower, 9 the held part; the loose sketch 1.5, or 5 while a state holds a part of it)
     spot, ring             for a state that holds a place instead of a part: its middle and its radius

   p, A PART, the same always: i · id · kind ('flower' 'stone' 'brilliant' 'arc' 'construction' 'sketch' 'sheet') · jewel: one of the first three · x, y its middle · r its reach ·
     flower: id of the flower it belongs to, or '' · hx, hy: the heart of that flower, or its own middle · angle: degrees round the ring,
     0 at the front, + to the right, 180 at the clasp · side: 1 right, -1 left of the clasp · chance: three fixed numbers from -1 to 1, the same for a whole flower
     An arc (the outer line and the neckline: drawn lines) bends: it is asked for corner by corner, each as if it were a small part of its own.
     The sheet is the empty ground round the loose sketch; it has the rim of its strokes, so it goes when the sketch goes
   q, HOW IT LIES: x, y, turn, size · tone, drawn, there, gold, under, gilt (see draw-parts.js) · whole: what a neighbour hides of it is there too. Moves change x, y, turn and size as they find them,
     so two states can overlap; the others start afresh for each state (tone 1, there 1, the rest 0) and are laid over one another afterwards
   c, THE RUN: t: ms since the start, common to all · press · room: px of the picture to one CSS px · held: the part ·
     live: 1, sinks to 0 when the state is left; for what is not part of the finished pose, such as a swing · u: share of the story, see scrub · from ·
     stood: true on the way back from the finished pose: c.t then sinks from `stands` to 0, however late something was done on the way in ·
     loosed: 0 to 1, the loose sketch is on its way home already, ahead of the rest (see want() in stones.js); aside() heeds it

   HELPERS   apart        spread round a point                  about    swing or grow about a point
             opened       open at the clasp by an angle         worn     as worn: the top narrows into the dark, the front hangs longer
             toDrawing    stones become their own drawing       light    bring to a tone: light some, quiet the rest
             nearer       bring one part to the eye             lift     off the bench and gone
             aside        the loose sketch goes, as on six of the pages, 40 to 260 ms          lines    axes and outer line become a quiet drawing
             Both say true if p was one of theirs, so a state begins with:  if (aside(p, q, c) || lines(p, q, u, 0.25, 0.4)) return;
             band         of the outer line only the grey band at the clasp stays, for a necklace that hangs or is worn
   ORDERS    (p) => 0 to 1, for `begin`: byDistance(x, y) · alongRing(x, y, 'both' | 'clockwise' | 'anticlockwise') · fromFront · fromClasp
   HANDS     hand(share)  the curve of a carried thing          put(ms, ms)   the same with a last small touch          span(t, a, b)
   All places are px of the picture (900 x 1206). */
const DEG = Math.PI / 180, { sin, cos, exp, abs, min, max, hypot, atan2 } = Math;
export const CENTRE = [440.4, 451.7], ROW = 301.6, CLASP = [450, 112];          // the ring of brilliants and the clasp

export const mix = (a, b, u) => a + (b - a) * u;
export const span = (t, a, b) => (t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a));
export const hand = (x) => { const p = x <= 0 ? 0 : x >= 1 ? 1 : x ** 0.75; return p * p * p * (10 - 15 * p + 6 * p * p); };
const nudge = (t, d) => hand(span(t, 0.93 * d, 0.93 * d + 90));
export const put = (t, d) => 0.965 * hand(t / d) + 0.035 * nudge(t, d);          // stops a little short, then is trued up in 90 ms

const angleOf = (x, y) => atan2(x - CENTRE[0], y - CENTRE[1]) / DEG;
const turnTo = (a) => ((a + 540) % 360) - 180;
export const byDistance = (x, y) => { const most = hypot(x - CENTRE[0], y - CENTRE[1]) + 410; return (p) => hypot(p.hx - x, p.hy - y) / most; };
export const alongRing = (x, y, way = 'both') => {
  const a = angleOf(x, y);
  return way === 'both' ? (p) => abs(turnTo(p.angle - a)) / 180 : (p) => (((way === 'clockwise' ? a - p.angle : p.angle - a) + 720) % 360) / 360;
};
export const fromFront = (p) => abs(p.angle) / 180;
export const fromClasp = (p) => 1 - fromFront(p);

// Everything a state needs to know about each part, once.
export function facts({ id, kind, group, rows, home, first }) {
  const chance = (n, k) => { const s = sin(n * 12.9898 + k * 78.233) * 43758.5453; return 2 * (s - Math.floor(s)) - 1; };
  return rows.map(({ part, x, y }, i) => {
    const lead = kind[part] === 'stone' || kind[part] === 'patch' ? id.indexOf(group[part]) : i, hx = rows[lead].x, hy = rows[lead].y, from = first[part], to = first[part + 1], side = rows[part].x < CLASP[0] ? -1 : 1;
    let far = 0;
    for (let v = from; v < to; v++) far += (home[2 * v] - x) ** 2 + (home[2 * v + 1] - y) ** 2;
    return { i, id: id[part], kind: kind[part], jewel: 'flower stone brilliant'.includes(kind[part]), x, y, hx, hy, r: Math.sqrt(far / (to - from)), lead, flower: kind[lead] === 'flower' ? id[lead] : '',
      angle: angleOf(hx, hy), side, chance: [chance(lead, 1), chance(lead, 2), chance(lead, 3)] };
  });
}

// ---------------------------------------------------------------- helpers
export const shift = (q, dx, dy) => { q.x += dx; q.y += dy; };
export const about = (q, x, y, turn, size = 1) => {
  const c = cos(turn) * size, s = sin(turn) * size, dx = q.x - x, dy = q.y - y;
  q.x = x + dx * c - dy * s; q.y = y + dx * s + dy * c; q.turn += turn; q.size *= size;
};
// Carry by (dx, dy) along a path that bows to one side by a twelfth of its length.
export const carry = (q, dx, dy, u, bow = 0.085) => { const b = bow * sin(Math.PI * u); shift(q, dx * u - dy * b, dy * u + dx * b); };
export const apart = (q, p, x, y, share, u, bow) => carry(q, (p.hx - x) * share, (p.hy - y) * share, u, bow);
// The necklace bends evenly round its front, so the row keeps its spacing and every stone only turns. degrees: the gap behind the neck.
export const opened = (q, p, degrees) => {
  const e = degrees / 360, x = q.x - CENTRE[0], y = q.y - CENTRE[1], half = atan2(x, y), a = half * p.side < -2 ? half + 2 * Math.PI * p.side : half, b = a * (1 - e), r = hypot(x, y) + ROW / (1 - e) - ROW;
  q.x = CENTRE[0] + r * sin(b); q.y = CENTRE[1] + ROW - ROW / (1 - e) + r * cos(b); q.turn += a - b;
};
// Narrower by `w` about its middle line and longer by `h` from `top` down. Stones do not stretch, they turn with the ring.
export const drawnOut = (q, w, h, top = CLASP[1]) => {
  const x = q.x - CENTRE[0], y = q.y - CENTRE[1];
  q.turn += atan2(-x * h, y * w) - atan2(-x, y); q.x = CENTRE[0] + x * w; q.y = top + (q.y - top) * h;
};
export const worn = (q, p, u) => {
  const up = max(0, -cos(p.angle * DEG));                                        // 0 up to the shoulders, 1 at the clasp
  drawnOut(q, 1 - 0.36 * u * up ** 1.5, 1 + 0.1 * u, 250); q.tone *= 1 - u * min(1, 1.6 * up ** 2);
};
export const toDrawing = (q, u) => { q.drawn = u; };
export const light = (q, tone, u) => { q.tone = mix(q.tone, tone, u); };
export const nearer = (q, x, y, size, dx, dy, u) => { about(q, x, y, -3 * DEG * sin(Math.PI * u), 1 + (size - 1) * u); carry(q, dx, dy, u, 0.6); };
export const lift = (q, p, u) => { about(q, p.hx, p.hy, 0, 1 + 0.1 * u); shift(q, 0, -26 * u); q.there *= 1 - span(u, 0.55, 0.85); };

// ---------------------------------------------------------------- the finger is on a part: its neighbours make room, the rest goes quiet
const ROOM = 7.5, REACH = 80;                                                     // CSS px: how far they give way, and up to where
const closing = (c) => 1 - hand(span(c.t, 40, 300));                              // once the page is chosen the necklace is made whole again
export const giveWay = (p, q, c, room = closing(c)) => {
  if (p === c.held) return;
  light(q, 0.78, c.press);
  if (!p.jewel || !c.held) return;                                                // stones make room, a drawing cannot; round a place there is none to make
  const dx = p.x - c.held.x, dy = p.y - c.held.y, d = hypot(dx, dy), gap = max(0, d - c.held.r - 0.6 * p.r) / c.room;
  const outermost = p.kind === 'stone' && hypot(p.x - CENTRE[0], p.y - CENTRE[1]) > 385;       // nothing holds these on the outside: pushed as far as the rest they would look lost
  const push = (c.press * room * ROOM * c.room * (p.kind === 'brilliant' ? 0.35 : outermost ? 0.3 : 1) * max(0, 1 - gap / REACH)) / d;
  shift(q, dx * push, dy * push);
};

// ---------------------------------------------------------------- what several pages share
const SHEET = { x: 1081.2, y: 416.7, turn: 23.88 * DEG, size: 0.9667 };          // laying the loose sketch on the necklace: a turn about this point
const RAISED = 'f01';
const isLine = (p) => p.kind === 'arc' || p.kind === 'construction';
const HALF = ['s06', 's09'];                                                      // one lies half under the grey band, one is drawn as a plain chip beside it: seen whole where the band goes
// On every page but Custom Jewellery the loose sketch is drawn aside. True: this part belongs to it, and that is all that happens to it
export const aside = (p, q, c) => { if (p.kind !== 'sketch' && p.kind !== 'sheet') return false; const w = hand(span(c.t, 40, 260)) * (1 - (c.loosed ?? 0)); about(q, SHEET.x, SHEET.y, -4 * DEG * w); q.there = 1 - w; return true; };
// Of the drawn lines only the band at the clasp stays; it thins out towards the shoulders, where the flowers take over
export const band = (p, q, u) => { if (HALF.includes(p.id)) q.whole = u; if (p.kind === 'arc') q.there = mix(1, span(abs(p.angle), 118, 158), u); };
// The construction lines and the outer line go back to what they are, a drawing, at these strengths. True: this part is a line
export const lines = (p, q, u, axes, arcs) => { if (HALF.includes(p.id)) q.whole = u; if (!isLine(p)) return false; if (p.kind === 'arc') q.drawn = u; q.there = mix(1, p.kind === 'arc' ? arcs : axes, u); return true; };

// ---------------------------------------------------------------- the seven pages
const boutique = {                                                                // laid out on the tray
  held: 'f06', takes: 325, until: 320,
  begin: (p) => 250 + 400 * fromFront(p) + 9 * p.chance[0],
  over: (p) => (p.flower && p.flower !== RAISED ? 3 + fromFront(p) : 0),
  press: (p, q, c) => giveWay(p, q, c, 1 - 0.75 * put(c.t - c.begin[p.i], 250)), // from where the finger pushed it, each goes straight to its place on the tray; a quarter of the room stays
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 320));
    light(q, p === c.held ? 1.08 : 0.82, w);                                      // the touched one stays the brightest thing on the tray
    if (aside(p, q, c) || lines(p, q, w, 0, 0.4) || !p.flower || p.flower === RAISED) return;
    const share = 0.2 * (1 + 0.12 * p.chance[0]) * span(-abs(p.angle), -140, -100);      // the top is only sketched: it stays where it is
    q.under = 2.1 * share * w;
    const u = put(t, 250), side = p.angle < 0 ? 1 : -1;
    about(q, p.hx, p.hy, 3 * DEG * p.chance[1] * (hand(t / 250) - 0.4 * nudge(t, 250)), 1 + 0.07 * sin(Math.PI * u));
    apart(q, p, 445, 240, share, u, 0.085 * side);
  },
};

const LEFT_OUT = new Set('k04 k05 k11 k-round-01 k-round-03 k-round-14 k-far k-arrow'.split(' '));      // cut by the edge of the picture, astray, or no part of the jewel
const TRACED = new Set('f01 f02 f03 f04 f05 f06 f07 f33 s31 s34 s35 s36 s37 s38 s40 s41 s42 s43 s44 s45 s46 s47 s48 s49 s50 s51 s52 s53 s54 s55 s56 s57 s60 b30 b31 b32 b33 b34 b35 b36 b37 b38 b39 b40 b41 b42 b43 b44 b45 b46 b47'.split(' '));
const fromRaised = byDistance(567, 735);
const custom = {                                                                  // the tracing is laid on the work
  held: 'k01', takes: 150, until: 720,
  begin: (p) => 350 + 330 * min(0.39, fromRaised(p)) + 12 * p.chance[0],         // nothing further off is traced
  move(p, t, q, c) {
    if (p.kind === 'sheet') { q.there = 1 - hand(span(c.t, 40, 230)); return; }
    if (p.kind === 'sketch') {
      const w = 0.955 * hand(span(c.t, 100, 550)) + 0.045 * hand(span(c.t, 590, 720));      // it sets off early: from 270 the edge of the light page would cut it off below
      light(q, 1.22, w);
      about(q, SHEET.x, SHEET.y, SHEET.turn * w, mix(1, SHEET.size, w));
      if (LEFT_OUT.has(p.id)) q.there = 1 - hand(span(c.t, p.id === 'k-arrow' ? 40 : 300, p.id === 'k-arrow' ? 250 : 560));
      return;
    }
    light(q, 0.8, hand(span(c.t, 60, 320)));
    if (TRACED.has(p.id)) { light(q, 0.4, hand(span(c.t, 170, 340))); q.there = 1 - hand(t / 150); q.under = 0.2 * hand(t / 150); }
  },
};

const OPEN = 46;                                                                  // degrees between the two ends
const brides = {                                                                  // fastened behind the neck
  spot: [440, 452], ring: 286, takes: 0, until: 1100, stands: 320,
  begin: () => 0,
  press(p, q, c) {                                                                // the row stays bright and opens a little
    if (p.kind !== 'brilliant') light(q, 0.78, c.press);
    if (!p.jewel) return;
    const dx = p.x - 440, dy = p.y - 452, d = hypot(dx, dy), gap = max(0, d - 302 - 0.6 * p.r) / c.room;
    const push = (c.press * closing(c) * ROOM * c.room * (p.kind === 'brilliant' ? 0.35 : 0.6 * max(0, 1 - gap / REACH))) / d;
    shift(q, dx * push, dy * push);
  },
  move(p, t, q, c) {
    light(q, 1, hand(span(c.t, 60, 320)));
    if (aside(p, q, c)) return;
    if (p.kind === 'construction') { q.there = 1 - hand(span(c.t, 40, 300)); return; }
    band(p, q, hand(span(c.t, 40, 260)));
    const up = max(0, -cos(p.angle * DEG)), far = hand(c.stood ? span(c.t, 0, 320) : span(c.t, 840, 1090));
    q.tone *= 1 - 0.75 * far * min(1, 1.6 * up * up);
    opened(q, p, c.live * OPEN * (hand(span(c.t, 300, 520)) - 0.94 * hand(span(c.t, 560, 850)) - 0.06 * hand(span(c.t, 870, 950))));      // that is the last that moves: the necklace itself lies still
  },
};

const METHOD = [775, 357], fromMethod = byDistance(...METHOD), roundMethod = alongRing(...METHOD);
// One stone on the drawing. Its story, told by the page as it scrolls (c.u), has five stages of a fifth each: the flower alone, the drawing barely there ·
// the drawing grows from it both ways round · pencil turns to gold · the stones are put down in order · the lines go and the piece stands.
const methodology = {
  held: 'f29', takes: 170, until: 320,
  begin: (p) => 230 + 420 * (1 - fromMethod(p)) + 45 * p.chance[0],
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 300)), s = 5 * c.u, done = hand(span(s, 4.1, 4.8));
    if (p === c.held) { light(q, mix(1.3, 1, done), w); about(q, p.x, p.y, 0, 1 + 0.25 * w * (1 - done)); return; }
    light(q, 1, w);
    if (aside(p, q, c)) return;
    const a = 0.7 * roundMethod(p), pass = (from) => hand(span(s, from + a, from + a + 0.3));
    const line = mix(mix(1, 0.4, hand(span(s, 0, 0.7))), 1.2, pass(1));
    q.gilt = pass(2);
    if (lines(p, q, w * (1 - done), 0.6, 0.55 * line)) { if (p.kind === 'arc') q.gold = q.gilt * (1 - done) * w; else q.there *= 1 - done * w; return; }
    q.under = 0.55 * line * w;
    lift(q, p, hand(t / 170) * (1 - pass(3)));
  },
};

const heritage = {                                                                // the graded row
  held: 'f14', takes: 110, until: 360,
  begin: (p) => (p.kind === 'brilliant' ? 240 + 420 * gradedAt(p) + 12 * p.chance[0] : 0),
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 360));
    q.gold = w;
    if (aside(p, q, c)) return;
    if (p === c.held) { light(q, 1.05, w); return; }
    light(q, 0.58, w);
    if (p.kind === 'construction') { q.there = 1 - hand(span(c.t, 40, 260)); return; }
    band(p, q, w);
    if (p.kind !== 'brilliant') return;
    const u = hand(t / 110), a = gradedAt(p);
    light(q, mix(1.12, 0.62, hand(span(a, 0.45, 0.8))), u);
    about(q, CENTRE[0], CENTRE[1], 4.2 * (turnTo(p.angle - angleOf(122, 540)) < 0 ? 1 : -1) * DEG * min(1, 3 * (1 - a)) * (hand(span(c.t, 60, 240)) - u));
  },
};
const gradedAt = alongRing(122, 540, 'both');

const maison = {                                                                  // hung by its clasp
  spot: CLASP, ring: 45, takes: 0, until: 1600, stands: 420,
  begin: () => 0,
  press(p, q, c) {                                                                // the band stays bright at the clasp, and its ends part a little
    light(q, p.kind === 'arc' ? mix(0.78, 1, span(abs(p.angle), 125, 165)) : 0.78, c.press);
    if (p.kind === 'construction') q.there = 1 - 0.8 * c.press;                     // nothing may stand in the gap
    if (p.kind === 'arc') q.there = mix(1, 1 - span(abs(p.angle), 178, 179.5), c.press);
    if (p.jewel || p.kind === 'arc') opened(q, p, 6 * c.press * closing(c));
  },
  move(p, t, q, c) {
    light(q, 1, hand(span(c.t, 60, 320)));
    if (aside(p, q, c)) return;
    if (p.kind === 'construction') { q.there = 1 - hand(span(c.t, 30, 220)); return; }
    band(p, q, hand(span(c.t, 30, 200)));
    const w = hand(span(c.t, 60, 420)), s = c.t - 60;
    drawnOut(q, 1 - 0.04 * w, 1 + 0.08 * w); if (p.jewel) q.size *= 1 - 0.03 * w;      // a touch smaller, or the narrowed rows would lie over one another
    about(q, ...CLASP, c.live * 5.5 * DEG * sin((2 * Math.PI * s) / 850) * hand(span(s, 0, 240)) * exp(-s / 560) * (1 - span(c.t, 1350, 1600)));
  },
};

const journal = {                                                                 // brought to the eye
  held: RAISED, takes: 0, until: 600,
  begin: () => 0,
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 360)), u = hand(span(c.t, 200, 500));
    if (p === c.held) { about(q, p.x, p.y, -3 * DEG * sin(Math.PI * u), 1 + 0.9 * hand(span(c.t, 260, 600))); carry(q, -45, -85, u, 0.6); q.under = 0.3 * u; return; }
    if (aside(p, q, c)) return;
    if (p.flower === RAISED) { q.there = 1 - u; q.under = 0.3 * u; }                  // the small stones its petals lie over: only their lines stay
    const gap = max(0, hypot(p.x - 547, p.y - 709) - 105);
    light(q, 0.46 - 0.08 * exp(-gap / 60), w);
    lines(p, q, w, 0, 0.4);
  },
};

export const states = { boutique, custom, brides, methodology, heritage, maison, journal };

// ---------------------------------------------------------------- the first load: the drawing stands, the stones are put down on their own lines
export const first = {
  takes: 250, until: 300,
  begin: (p) => (p.kind === 'brilliant' ? 150 + 740 * fromFront(p) + 8 * p.chance[0] : p.id === RAISED ? 310 : 820 * fromFront(p) + 12 * p.chance[0]),
  move(p, t, q, c) {
    if (!p.jewel) { q.drawn = 1 - hand(span(c.t, 0, 300)); q.there = 1 - 0.15 * q.drawn; return; }
    const d = p.kind === 'brilliant' ? 120 : 170, u = put(t, d), air = 1 - u;
    q.under = 0.85; q.there = min(1, 5 * hand(t / d));
    about(q, p.hx, p.hy, 2.4 * DEG * p.chance[1] * (hand(t / d) - nudge(t, d)), 1 + 0.08 * air); shift(q, 0, -13 * air);
  },
};
