/* Version 2, "Once round".

   One gesture: the ribbon of the logo comes out from behind what was touched, swings round the necklace, through it and out from behind it again to the lower left,
   over, and along the top of the light page, where it stays as its gold edge. What it passes changes as it passes, not before and not after. On the way home it runs back
   the way it came.

   WAY       for each page the way of the ribbon, drawn by hand: places in px of the picture
   lap()     lays it on the page, with the two ends the logo has: a broad one that leads, and a long fine foot
   swash()   the first piece of it, that shows under a finger. The lap goes on from there: it is the same ribbon
   the rest  what each part of the necklace does when the ribbon passes it */
import { states as given, hand, span, put, mix, light, shift, about, carry, opened, drawnOut, aside, lines, CENTRE } from '../states.js';

const { min, max, abs, hypot, atan2, sin, cos, exp, floor, ceil, PI } = Math, DEG = PI / 180, clamp = (x) => min(1, max(0, x));
const angle = (x, y) => atan2(x - CENTRE[0], y - CENTRE[1]) / DEG, turnTo = (a) => ((a + 540) % 360) - 180;      // degrees round the ring as in states.js: 0 in front, + to the right, 180 at the clasp
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the seven ways
// No way lies round the necklace like a hoop: each swings out wider on one side than on the other, and lies behind the stones here and there. A ring round a ring is what a page shows that is still loading.
// To the sides none goes further than x = -68 and 968: there a phone's screen ends when the necklace stands as large as on home.
// way: the places. finger: which of them lies at the finger, and grip: how far the piece under the finger reaches. round: +1 against the clock, -1 with it.
// back: from which place to which it lies behind the necklace: under what was touched, and wherever it crosses the stones. The last time to the last turn, so that it never comes out in
// the middle of a flower. turns: where it turns over
// rest: where its foot stays: at the part that was touched, if the way comes back to it, otherwise behind the last stones it came through. So at rest the gold always comes out of the
// necklace, and on every page out of another place: it does not begin somewhere in the dark, and it is not one drawing printed seven times
// from: where the change begins to go round with the ribbon, if not at the finger
// over: from this place on both sides of the necklace change at once, from the clasp down to the foot: for the ways that do not go round all of it. till: up to this place
// on: where the way ends before all of the necklace is changed, how many degrees the change runs on by itself for each further place
// waits: a part that is taken along at a certain place of the way, wherever it stands in the ring. early: see before()
// loop: the last turn, at the lower left: how many px further in than the margin, and how high. Each page has its own, as nobody draws the same line seven times
// ms: how long the head is on its way, where the way is a long one: 1000 on the others
// fine: how broad the gold is against the other pages. Where the necklace goes back to its drawing, it is a pen's line
// lets: after how many ms the tail leaves, where it has to be sooner than on the others: on this way the ribbon would lie crossed for a while, and a loop with crossed ends is another sign
const WAY = {
  boutique: { way: [[715, 845], [580, 925], [440, 960], [290, 960], [140, 900], [20, 785], [-50, 625], [-68, 440], [-30, 265], [75, 130], [232, 58], [405, 70], [550, 160], [640, 300], [665, 450], [640, 595], [575, 730], [462, 842], [318, 918], [160, 960], [0, 992], [-138, 1048]], finger: 2, grip: 3.7, round: -1, back: [[0, 12.3], [15.3]], turns: [7, 12.3, 16.3], early: 0, rest: 17, ms: 1060, loop: [0, 1] },
  custom: { way: [[590, 985], [715, 1003], [830, 965], [915, 872], [958, 740], [966, 585], [930, 428], [845, 318], [715, 265], [575, 315], [495, 430], [480, 570], [525, 695], [610, 800], [700, 895], [740, 1005], [690, 1090], [560, 1130], [400, 1138], [210, 1125]], finger: 1, grip: 3, round: 1, back: [[0, 1.9], [6, 8.2], [12.2, 14.4]], turns: [4, 8.3, 12.2, 15.8], early: 0.1, rest: 14.2, on: 24, waits: { f01: 12.4 }, loop: [10, 0.92] },
  brides: { way: [[262, 330], [338, 425], [450, 478], [580, 492], [700, 478], [812, 436], [905, 356], [935, 250], [885, 148], [775, 78], [630, 45], [470, 45], [335, 85], [232, 165], [160, 268], [108, 372], [84, 480], [86, 590], [100, 700], [92, 810], [50, 920], [-15, 1020]], finger: 2, from: 5.1, grip: 3.6, round: 1, back: [[4.4, 5.7], [12.4]], turns: [4.9, 10, 15.5], early: 0.05, rest: 13.6, on: 24, loop: [30, 0.95] },
  methodology: { way: [[640, 400], [765, 350], [880, 365], [950, 460], [965, 600], [925, 750], [820, 880], [665, 970], [480, 998], [290, 960], [125, 855], [10, 695], [-25, 505], [25, 320], [135, 195], [280, 155], [395, 230], [425, 370], [385, 530], [300, 680], [195, 830], [70, 960], [-60, 1050]], finger: 1, grip: 3.5, round: -1, back: [[0, 2.2], [14, 16], [19.3]], turns: [4.6, 9.3, 16, 19.2], early: 0, rest: 19.6, ms: 1060, lets: 300, loop: [2, 1.12], fine: 0.5 },
  heritage: { way: [[235, 445], [120, 520], [20, 615], [-40, 735], [-20, 865], [70, 965], [215, 1022], [385, 1030], [560, 1000], [730, 925], [870, 795], [950, 625], [940, 435], [850, 280], [700, 185], [525, 190], [390, 280], [318, 425], [272, 590], [215, 750], [120, 900], [-30, 1015]], finger: 1, grip: 3.4, round: 1, back: [[0, 2.2], [12.4, 14.4], [18.3]], turns: [5.2, 10, 14.2, 18.3], early: 0.2, rest: 18.6, ms: 1060, loop: [12, 1.2] },
  maison: { way: [[260, 135], [440, 100], [625, 60], [800, 100], [920, 230], [966, 410], [930, 580], [820, 690], [680, 690], [560, 590], [490, 440], [445, 290], [390, 150], [300, 75], [200, 112], [115, 205], [66, 330], [50, 470], [62, 610], [70, 740], [40, 870], [-10, 990]], finger: 1, grip: 2.8, round: -1, back: [[0, 2.6], [6.2, 7.8], [12.3]], turns: [2.7, 7, 12.4, 17], early: 0.1, rest: 12.9, over: 1, till: 7, on: 30, ms: 1060, loop: [10, 1] },
  journal: { way: [[655, 760], [560, 745], [470, 680], [425, 565], [440, 430], [510, 318], [620, 235], [745, 185], [868, 200], [945, 320], [968, 500], [945, 670], [870, 790], [760, 830], [650, 795], [555, 742], [455, 745], [355, 800], [255, 880], [165, 965], [100, 1040]], finger: 0.9, grip: 3.4, round: -1, back: [[0, 1.7], [5.8, 7.4], [12.3]], turns: [5.6, 9.8, 13.8], early: 0, rest: 14.2, over: 6.4, loop: [40, 1.08] },
};
// How broad it is, and its two ends, [how long in widths, how round]: the foot runs out fine over a long stretch, the head is half a slim leaf. A half circle there would look like the end of a progress bar
const broad = (s) => 14 * (s / 0.32) ** 0.7, ENDS = [[10, 0.12], [2.6, 2]];
// The gold of a stretch runs from dark to bright. The first one is lit as if it had begun earlier, so what comes out from under the finger is bright: two turns that lie before the start of the way
const before = (F, k) => { const a = -F.early * k(F.turns[0]); return [[a - 0.001, 0.01], [a, 0.01]]; };
const laid = ({ x, y, s }) => ([a, b]) => [x + a * s, y + b * s, 0, 0, 0];

// The whole way on a page, as gold.way() wants it
function figure(state, h) {
  const F = WAY[state], { W, edge: E, s } = h, n = F.way.length, z = W < 900 ? 1 : 1.5, [near, high] = F.loop, m = max(14, h.x - 330 * s) + near * z;      // m: where it turns over, at the left
  // The ways are drawn for 355 px of the picture and more between the necklace and the light page. Where there is less, the end of the way is lifted, behind the lowest stones and into the free
  // corner at the lower left of the ring. So the last turn has its height there too, instead of being pressed flat
  const room = (E - h.y) / s - 905, less = max(0, 355 - room), [low, last] = [F.way.at(-1)[1] - 800, F.back.at(-1)[0]];
  const y = min(z, (room * s) / 105) * high + (less * s) / 150;                   // how high that turn is
  const ring = F.way.map(([a, b], i) => [a, b - 0.86 * less * max(0, (b - 800) / low) * smooth(i, last - 1.5, last + 0.5)]).map(laid(h));
  const end = [[m + 18 * y, E - 60 * y, 0.9, 0.9, 0], [m, E - 27 * y, 1, 1, 0], [m + 11 * y, E - 6 * y, 1, 1, 0], [m + 46 * y, E, 1, 1, 0], [mix(m, W, 0.4), E, 1, 1, 0], [mix(m, W, 0.7), E, 1, 1, 0], [W + 44, E, 1, 1, 0]];
  return {
    places: [...ring, ...end], reach: 41 * (s / 0.274),
    shape(K, L) {
      const k = (i) => { const a = floor(i); return mix(K[a], K[a + 1] ?? K[a], i - a); }, swell = (u) => [[0, 1], [k(n + 0.5), 1], [k(n + 3), u], [1, u]];
      return { k, ms: F.ms ?? 1000, lets: F.lets ?? 340, follow: 700, rest: k(F.rest), width: broad(s) * (F.fine ?? 1), ends: ENDS, turns: [...before(F, k), ...F.turns.map((i) => [k(i)]), [k(n + 1), 0.8]], behind: F.back.map(([a, b = n]) => [k(a), k(b)]),
        swell: swell(0.5), still: swell(0.35), shade: 'rgba(38,22,8,.42)' };
    },
  };
}

// ---------------------------------------------------------------- the ribbon
let line = null, piece = null, home = null;                                       // the ribbon of the page that shows, the piece under the finger, and the ribbon that runs home
const push = {};                                                                  // for each page: which way each part gives way

// Where v lies in a rising list: the number of its place, with what is beyond it
const seek = (T, v) => { let a = 0, b = T.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= v) a = m; else b = m; } return a + clamp((v - T[a]) / (T[b] - T[a] || 1)); };
const spot = (w, i) => { const a = min(w.length - 2, floor(i)), f = i - a; return [mix(w[a][0], w[a + 1][0], f), mix(w[a][1], w[a + 1][1], f)]; };

// For each page: at which place of its way the ribbon has come round by so many degrees, seen from the middle of the necklace. Worked out while the finger is still down
const rounds = {}, turned = (state) => rounds[state] ||= (() => {
  const F = WAY[state], { way, round, over } = F, start = over ?? F.from ?? F.finger, R = [], R0 = R.from = angle(...spot(way, start));
  for (let i = start, sum = 0, last = R0; i < (F.till ?? way.length - 1); i += 0.125) {
    const a = angle(...spot(way, i)); sum += round * turnTo(a - last); last = a;
    while (R.length <= (over ? 180 - abs(a) : sum)) R.push(i);                    // over: from the clasp down both sides at once
  }
  for (let i = R.at(-1); R.length < 361; i += 1 / (F.on ?? 1e9)) R.push(min(i, way.length - 1));      // where it does not go all the way round, what it set going does
  return R;
})();

// The whole ribbon. held: how much of it is out already under the finger
function lap(gold, state, box, held = 0) {
  const F = WAY[state]; let plan, S, T = null;
  const t = gold.way({ box, places: (h) => (plan = figure(state, h)).places, reach: 41, shape: (K, L) => { T = null; return (S = plan.shape(K, L)); } });
  // The pace is the engine's, a hand's: slower in the bends, slower at both ends. But the way is long, and on its straight stretches the head would run twice as fast as in a bend:
  // so the differences are halved. T: after how many ms the head has done each two hundredth of the way
  const { stretch, lay, move } = t, beat = () => T ||= (() => {
    const T = new Float64Array(201); for (let i = 1; i < 201; i++) T[i] = T[i - 1] + (t.when(i / 200) - t.when((i - 1) / 200)) ** 0.5;
    return T.map((x) => (x / T[200]) * S.ms);
  })(), gone = (ms) => seek(beat(), ms) / 200, when = (share) => { const T = beat(), i = min(199, floor(share * 200)); return mix(T[i], T[i + 1], share * 200 - i); };
  const grip = () => mix(S.k(F.finger), S.k(F.grip), held), tail0 = () => S.k(F.finger) * (1 - held);
  const long = () => max(S.ms, S.lets + S.follow), story = (u) => (t.from ? u / (1.5 - u / 2) : u) * long();
  const tail = (at) => { const x = clamp((at - S.lets) / S.follow); return max(tail0(), gone((x * (5 - x ** 4)) / 4 * when(S.rest))); };      // it leaves with the hand's pace and settles
  t.stretch = () => { stretch(); const at = story(t.u); return [tail(at), gone(at)]; };      // the engine's own stretch() also makes the gold finer when it has come to rest
  return Object.assign(t, {
    // On its way out it stays as it lies. The engine would measure it anew: the page it belongs to is still to be seen for a moment, but the light page's edge is already where the next one has it
    lay() { if (!box.closest('[data-leaf]')) lay(); },
    move: (u, v, goal, dt) => move(u, v, goal, dt * (t.hurry || 1)),
    state, start: () => when(grip()) / long(),
    // When the ribbon is at a part: each part once, in the order of their places round the ring, from the finger on
    round(back) {
      const R = turned(state), from = when(grip()), Q = back && Array.from({ length: 81 }, (_, i) => tail(story(i / 80))), at = (d) => R[min(R.length - 1, ceil(d))];
      // On the way back the tail leaves first, and runs round the other way
      const ms = back ? (i) => ((1 - seek(Q, S.k(i)) / 80) * long()) / 1.25 : (i) => max(0, when(S.k(i)) - from - 40);
      return (p) => {
        const i = F.waits?.[p.id] ?? at(F.over ? 180 - min(180, abs(p.angle)) : (((F.round * (p.angle - R.from)) % 360) + 360) % 360);
        if (!back) aim(state, p, spot(F.way, i));
        return ms(i);
      };
    },
  });
}
const away = (t, hurry = 2.2) => { if (t) t.hurry = hurry; };                      // how much faster than by itself: only for one that has to make room for another
const aim = (state, p, [x, y]) => { const dx = p.hx - x, dy = p.hy - y, d = hypot(dx, dy) || 1, k = 1 - smooth(d, 130, 450); (push[state] ||= {})[p.i] = [(dx / d) * k, (dy / d) * k]; };

// The piece under the finger: out both ways at once, from the finger's place
function swash(gold, state, box) {
  const F = WAY[state], few = ceil(F.turns[0]) + 2, size = +getComputedStyle(document.querySelector(`.page-head [data-necklace="${state}"]`)).getPropertyValue('--size') || 0.8; let S;      // size: how large the necklace will be on that page. The gold has the breadth it will have there
  const t = gold.way({ box, reach: 41, places: (h) => (S = { s: h.s * size }, F.way.slice(0, few).map(laid(h))), shape: (K) => {
    const k = (i) => { const a = floor(i); return mix(K[a], K[a + 1] ?? K[a], i - a); }; S.k = k;
    return { ms: 200, width: broad(S.s) * (F.fine ?? 1), ends: ENDS, swell: [[0, 1], [1, 1]], turns: [...before(F, k), [k(F.turns[0])]], behind: F.back.filter(([a]) => a < few - 1).map(([a, b]) => [k(a), k(min(b, few - 1))]) };
  } });
  return Object.assign(t, {
    state, stretch: () => { const f = S.k(F.finger); return [f * (1 - t.u), mix(f, S.k(F.grip), t.u)]; },
    move(u, v, goal, dt) {      // a spring that never swings past its goal; a finger sees a first piece in the very next frame
      if (goal > 0) u ||= 0.4;
      const to = goal || -0.08, k = 0.0039 / (goal ? 0.17 : 0.26), p = u - to, q = v + k * p, e = exp(-k * dt), x = (p + q * dt) * e;
      return (goal ? abs(x) < 0.003 : to + x <= 0) ? [goal, 0] : [to + x, (v - k * q * dt) * e];
    },
  });
}

// ---------------------------------------------------------------- the necklace
const RAISED = 'f01';
// The ribbon passes: away from it, and back
const passed = (state, p, t, q, much = 32) => { const g = push[state]?.[p.lead]; if (!g || !p.jewel || t <= 0 || t >= 330) return; const k = (p.kind === 'brilliant' ? 0.25 : 1) * much * hand(t / 95) * (1 - hand((t - 95) / 235)); shift(q, g[0] * k, g[1] * k); };

const boutique = {                                                                // the pieces part along their own gaps
  held: 'f06', takes: 330, until: 320,
  over: (p) => (p.flower && p.flower !== RAISED ? 3 + abs(p.angle) / 180 : 0),
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 320));
    light(q, 1, w);
    if (aside(p, q, c) || lines(p, q, w, 0.25, 0.4)) return;
    if (p !== c.held) passed('boutique', p, t, q);
    if (!p.flower || p.flower === RAISED) return;
    const u = put(t, 280), a = p.angle, f = 1 - smooth(abs(a), 45, 150), r = hypot(p.hx - CENTRE[0], p.hy - CENTRE[1]), b = (a + 0.06 * a * f) * DEG, R = r + f * (14 + 0.36 * max(0, r - 300));
    about(q, p.hx, p.hy, 4 * DEG * p.chance[1] * f * u);
    carry(q, CENTRE[0] + R * sin(b) - p.hx, CENTRE[1] + R * cos(b) - p.hy, u, 0.085 * p.chance[0]);
    q.under = 0.2 * f * w;
  },
};

const custom = {                                                                  // the raised flower is taken out and set down on its own drawing
  held: 'k01', takes: 400, until: 420,
  over: (p) => (p.id === RAISED ? 8 : 0),
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 320));
    if (p.kind === 'sketch' || p.kind === 'sheet') { light(q, 1.15, w); return; }
    if (p.id === RAISED) {
      const u = put(t, 360); light(q, 1.06, w);
      about(q, p.x, p.y, -23.88 * DEG * u, 1 + 0.0344 * u + 0.09 * sin(PI * clamp(u))); carry(q, 727 - 567, 932 - 735, u, -0.1); q.under = 0.8;      // beside the ribbon, not beneath it
      return;
    }
    light(q, 0.78, hand(t / 200));
    if (lines(p, q, w, 0.3, 0.4)) return;
    if (p.flower === RAISED) { q.there = 1 - hand(t / 160); q.under = 0.8; return; }
    passed('custom', p, t, q);
  },
};

const brides = {                                                                  // as it is worn: it hangs, and the ends go back round a neck that is not shown
  ...given.brides, takes: 380, until: 480, stands: undefined,
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 320)), u = hand(span(c.t, 40, 480)), up = max(0, -cos(p.angle * DEG)), arc = p.kind === 'arc';      // up: 0 as far as the shoulders, 1 at the clasp
    light(q, 1 + 0.1 * (1 - smooth(abs(p.angle), 30, 100)), w);
    if (aside(p, q, c)) return;
    if (p.kind === 'construction') { q.there = 1 - w; return; }
    if (arc) q.there = 1 - 0.7 * w; else passed('brides', p, t, q, 20);
    drawnOut(q, 1 - 0.36 * u * up ** 1.5, 1 + 0.1 * u, 250);                      // its shape changes as one, so the row does not tear
    q.tone *= 1 - (arc ? u : hand(t / 380)) * min(1, 1.6 * up * up);              // and where the ribbon has been round it, it lies in the dark
  },
};

const methodology = {                                                             // stone after stone goes back to its drawing. Not one moves
  held: 'f29', takes: 150, until: 320,
  press(p, q, c) { if (p !== c.held) light(q, 0.7, c.press); },
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 300));
    if (p === c.held) { about(q, p.x, p.y, 0, 1 + 0.35 * w); light(q, 1.25, w); return; }
    if (aside(p, q, c) || lines(p, q, w, 0.5, 0.8)) return;
    const u = hand(t / 150);
    q.drawn = u; light(q, 1.3, u);
  },
};

const FIRST = 63, YEARS = new Date().getFullYear() - 1974;                        // the inner row from the stone beside the touched one on, against the clock: one for each year from 1975 to this one. There are enough until 2037
const year = (p) => { if (p.kind !== 'brilliant') return false; const n = +p.id.slice(1); return n <= FIRST && n > FIRST - YEARS; };
const heritage = {
  held: 'f14', takes: 330, until: 360,
  move(p, t, q, c) {
    const w = hand(span(c.t, 60, 360)), u = hand(t / 160);
    q.gold = u;
    if (aside(p, q, c)) return;
    if (p === c.held) { q.gold = w; light(q, 1.05, w); return; }
    if (p.kind === 'construction') { q.there = 1 - w; return; }
    light(q, year(p) ? 1.25 : 0.74, u);
    passed('heritage', p, t, q, 26);
  },
};

const maison = {                                                                  // the clasp opens, and it is laid open
  ...given.maison, takes: 330, until: 530, stands: undefined,
  move(p, t, q, c) {
    light(q, 1, hand(span(c.t, 60, 320)));
    if (aside(p, q, c)) return;
    if (p.kind === 'construction') { q.there = min(q.there, 1 - hand(span(c.t, 30, 220))); return; }
    if (p.kind !== 'arc') passed('maison', p, t, q, 20);
    opened(q, p, 40 * put(c.t - 40, 420));
  },
};

const journal = {                                                                 // all of it back into the dark, but for the one flower
  held: RAISED, takes: 330, until: 520,
  move(p, t, q, c) {
    const u = put(c.t - 60, 420);
    if (p === c.held) { about(q, p.x, p.y, -3 * DEG * sin(PI * clamp(u)), 1 + 0.7 * u); carry(q, -20, -30, u, 0.4); light(q, 1.08, u); q.under = 0.5; return; }
    if (aside(p, q, c)) return;
    if (p.flower === RAISED) { q.there = 1 - hand(span(c.t, 60, 240)); q.under = 0.5; return; }
    light(q, 0.42, hand(t / 200));
    if (lines(p, q, hand(span(c.t, 60, 320)), 0.15, 0.3)) return;
    passed('journal', p, t, q);
  },
};

const open = {                                                                    // the first visit: the drawing stands, and the stones come over it from the clasp down both sides
  takes: 190, until: 300,
  begin: (p) => (p.id === RAISED ? 680 : max(0, 630 - 4.6 * abs(p.angle)) + 14 * p.chance[0]),      // behind the shoulders there are hardly any stones: those come at once
  move(p, t, q, c) {
    if (!p.jewel) { q.drawn = 1 - hand(span(c.t, 0, 300)); q.there = 1 - 0.15 * q.drawn; return; }
    const d = p.id === RAISED ? 190 : 160, air = 1 - put(t, d);
    q.under = 0.85; q.there = min(1, 2.4 * hand(t / d));
    about(q, p.hx, p.hy, 3 * DEG * p.chance[1] * air, 1 + 0.07 * air); shift(q, 0, -12 * air);
  },
};

// ----------------------------------------------------------------
export default {
  name: 'round', paper: 'slides', states: { boutique, custom, brides, methodology, heritage, maison, journal, open },

  press({ gold, state, box, how }) {
    gold.run(0); piece = null;
    if (state === 'whole') { line?.run(0.94); return; }                           // on the necklace of a page: its gold begins to go back
    away(line); if (home?.state !== state) away(home);                            // another part while a ribbon is still on its way: it goes back at once, there are not to be two
    piece = swash(gold, state, box); turned(state);
    if (how === 'cut') piece.show(1); else piece.run(1);
  },
  release({ gold }) { gold.run(0); piece = null; away(line, 1); line?.run(1); },
  go({ gold, state, box }) {
    const held = piece?.state === state ? piece : null, old = line, back = home; piece = home = null;
    gold.run(0);
    if (state === 'whole') { home = old; line = null; return old?.u > 0.9 ? old.round(true) : undefined; }
    if (back?.state === state && back.u > 0.2) { held?.clear(); away(line = back, 1); line.run(1); return; }      // the same page again while its ribbon is still on the way home: it turns round
    line = lap(gold, state, box, held?.u ?? 0); held?.clear();
    away(old); away(back);
    const after = old && !held ? 140 : 0;
    line.show(line.start()); line.run(1, { after });
    const round = line.round();
    return (p) => after + round(p);
  },
  cut({ gold, state, box, calm }) {
    gold.clear(); piece = line = home = null;
    if (state !== 'whole') line = lap(gold, state, box).show(1, calm ? 150 : 0);
  },
};
