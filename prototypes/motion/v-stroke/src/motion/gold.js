/* The logo's ribbon on the site: wound round one part of the necklace, once round all of it, or as the long stroke of the K.
   Drawn with ribbon.js. Nothing here knows which version uses it.

   const gold = goldOn(picture)       the carried .picture; its parent is the .ground
   gold.hold(state, stones, look)     a strip bent to the outline of the part held in `state`. It goes where stones.where(state)
                                      says. 0 = not there, 0.5 = open under the finger, its ends apart, 1 = wound round the part.
                                      Asked for twice, it is the same strip
        look    left out, or what is to be otherwise than in STRIP: { more: 1.4 } that much broader, { near, far, out } further off, { lean, twist } in degrees
   gold.lap({ state, at, box })       from the finger once round the necklace, over at the left, along the top edge of the light page
   gold.stroke({ state, at, box, title })   the long stroke of the K: from the part, over at the left margin, beneath the heading.
                                      Ask for these two when the page they belong to is in place: they measure it
        at      where it starts, in px of the picture (900 x 1206); left out: the middle of the part
        box     the .frame the necklace is on its way to
        ms      how long the head takes. Left out: 740 for the lap, 820 on a wide screen; for the stroke 420, up to 640 the further it goes
        lets    ms after which the tail lets go, and follow: how long it takes then. Left out: so that all is still within 1.1 s
        rest    false: the tail follows until nothing is left. Otherwise it comes to rest on the edge, or beneath the heading
   gold.way({ box, places, shape })   the same ribbon along any other way, for a version that needs one.
        places  (h) → [[x, y, page, edge], ...] in CSS px of the page: where it goes. h = { x, y, s, edge, W }: the corner of the necklace's picture, px of the screen
                per px of the picture, the top edge of the light page, the width of the window. page: 0 = it goes with the necklace, 1 = with the page (left out: 0);
                edge: 1 = it lies on the light page's edge. The corners are evened out; a fifth number, 0..1, says how much a place keeps where it is
        shape   (K, length) → { ms, lets, follow, rest, width, swell, still, turns, behind }. K[i]: which share of the way, 0..1, lies before place i. All may be left out:
                rest: the share at which the tail stops, -1 = it runs out. swell: [[share, 0..1], ...] how broad it is there, still: the same when it has come to rest.
                turns: [[share], ...] where it turns over. behind: [[from, to], ...] shares that lie behind the necklace
   gold.wake()                        call it when the stones begin to move without the gold being asked for anything
   gold.set(u)  gold.run(u, how)      all that is out at once. gold.run(0) is the way home: call it on every page change, when the new page is
                                      in place, before the new page's own gold is asked for
   gold.clear()  gold.stop()          take it all away at once; stop() for good

   Each of the four gives back the same kind of thing:
     t.show(u, ms)        stand at share u of its story, 0..1, without moving. ms: fade in there, for people who ask for less motion
     t.run(u, { after })  go there from where it is, at the speed it has. A promise: true = arrived, false = sent elsewhere.
                          after = ms to wait. Back takes 0.8 of the time
     t.stop()             come to a stand where it is
     t.clear()            take it away
     t.length             in px of the screen
     t.when(share)        ms from the start of a run to 1 until the head has done that share of its way
     t.passes([x, y], page)   ms until the head passes that place: in px of the picture, or with page = true in CSS px of the page
     t.u                  where it is in its story */
import { ribbon } from './ribbon.js';

const { sin, cos, min, max, abs, hypot, cbrt, ceil, round, exp, atan2, PI } = Math, RAD = PI / 180;
const clamp = (x) => min(1, max(0, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- The strip round a part. Degrees run clockwise on the screen: 0 = right, 90 = the near side, 270 = the far side ----

// The middle of each part, as stones.where() gives it while the necklace is whole. For two of them there is no outline to follow, but a circle.
const PARTS = { boutique: [436.9, 890.6], custom: [722.5, 932.7], brides: [440, 452], methodology: [775.9, 364.6], heritage: [98.3, 537], maison: [450, 112], journal: [567, 730.5] };
const STRIP = {
  from: -46, to: 412, mid: 118,        // where its two ends lie, and the place that stays put while it is bent
  near: 3.1, far: 1.3, out: 5.4,       // how far outside the part: near side, far side, and more towards the free end
  lean: -8, twist: 60, turns: 282,     // how far the strip leans; the free end twists to show its breadth, from there on
  thin: 0.42, more: 1,                 // the far side against the near side; and how much broader it is than a strip for a part of that size has to be
  arc: [0, 0.74, 1], bend: [0.5, 0.84, 1],      // how much of it is out, and how far it is bent, at 0, 0.5 and 1
  front: [-0.29, 0.93, 0.084, 1.23], back: [-1.2, 0.2, 2, -0.2],      // from where to where the light runs, in radii from the middle. In front as on the diamond
};
const OWN = {
  brides: { circle: 286, to: 396, near: -2.6, far: -2.4, out: 6, broad: 4.8, size: 1.3, arc: [0, 0.8, 1], bend: [1.3, 1.1, 1], under: [40, 84] },   // sprung into the neckline; under the raised flower
  maison: { circle: 40 },
};
const WAVES = 5;

// The outline, softened: how far the part reaches in every direction, as a few waves. Anything small on it is smoothed away.
function soften(points, softly = 0.3) {
  const c = new Float64Array(2 * WAVES + 1), N = 90;
  for (let j = 0; j < N; j++) {
    const t = (j / N) * 2 * PI, x = cos(t), y = sin(t), h = max(...points.map((p) => p[0] * x + p[1] * y)); c[0] += h / N;
    for (let k = 1; k <= WAVES; k++) { const w = (2 / N) * exp(-((k * softly) ** 2) / 2); c[2 * k - 1] += h * w * cos(k * t); c[2 * k] += h * w * sin(k * t); }
  }
  return c;
}

// The strip at share u of its story, in px of the screen round the middle of the part: s = px of the screen per px of the part.
// It is a length of metal that is bent: the piece in the middle lies against the part first, the ends stand off until they are pressed home.
function strip(c, o, s, u) {
  const N = 60, D = 2 * c[0] * s + 6, size = min(o.size || 9, 0.55 + 0.012 * D), broad = min(o.broad || 99, 1.8 + 0.05 * D) * o.more;
  const of = (l) => (u < 0.5 ? mix(l[0], l[1], u * 2) : mix(l[1], l[2], u * 2 - 1)), arc = of(o.arc), bend = of(o.bend);
  const a = mix(o.mid, o.from, arc), b = mix(o.mid, o.to, arc), deg = Array.from({ length: N + 1 }, (_, i) => mix(a, b, i / N));
  const lies = (d) => {
    const t = d * RAD; let h = c[0] * s + size * (mix(o.far, o.near, (1 + sin(t)) / 2) + o.out * ease(o.turns, o.to, d)), k = 0;
    for (let i = 1; i <= WAVES; i++) { const p = c[2 * i - 1] * s, q = c[2 * i] * s, x = cos(i * t), y = sin(i * t); h += p * x + q * y; k += i * (q * x - p * y); }
    return [h * cos(t) - k * sin(t), h * sin(t) + k * cos(t)];
  };
  const pts = deg.map(lies), flat = pts.map((p) => [...p]), m = round(((o.mid - a) / (b - a)) * N);
  for (const d of bend === 1 ? [] : [-1, 1]) for (let i = m; pts[i + d]; i += d) {
    const w = (bend - 1) * ((deg[i] + deg[i + d]) / 2 - o.mid) * RAD, x = flat[i + d][0] - flat[i][0], y = flat[i + d][1] - flat[i][1];
    pts[i + d] = [pts[i][0] + x * cos(w) - y * sin(w), pts[i][1] + x * sin(w) + y * cos(w)];
  }
  const free = (d) => ease(o.turns + 33, o.turns + 90, d), few = deg.filter((_, i) => i % 3 === 0), r = c[0] * s + 3 * size, at = (d) => clamp((d - a) / (b - a));
  return {
    pts, broad, r,
    swell: few.map((d) => 1 - (1 - o.thin) * (ease(165, 225, d) * (1 - free(d)) + ease(20, -30, d))),
    lean: few.map((d) => mix(o.lean, o.twist, free(d)) * RAD),
    under: o.under ? [[at(o.under[0]), at(o.under[1])]] : [],
  };
}

// ---- The two long ways. In px of the picture; what follows on the page is added in lap() and stroke() ----

// Once round, clockwise: up inside the neckline on the left, through the ring behind its right shoulder, down outside it and under the front
const ROUND = [[176, 540], [178, 392], [250, 254], [396, 176], [570, 172], [736, 236], [868, 352], [930, 520], [916, 700], [822, 868], [674, 986], [500, 1052], [340, 1062]];
// How each part gets there. The Maison goes the other way about: down inside on the left, round, and out over the left shoulder
const TO_ROUND = {
  boutique: [[356, 800], [232, 690]], custom: [[610, 800], [410, 760], [246, 680]], brides: [[520, 560], [420, 680], [250, 660]], journal: [[470, 730], [290, 684]],
  heritage: [[150, 620]], methodology: [[736, 500], [620, 690], [430, 750], [246, 676]],
};
const MAISON = [[330, 180], [206, 300], [166, 470], [220, 650], [370, 764], [540, 762], [676, 650], [726, 480], [682, 310], [546, 196], [376, 170], [196, 226], [66, 360], [-4, 540], [-30, 720], [-44, 860]];

// The long stroke of the K, as far as the left margin: it curls out from behind the part, swings low and rises on the left, following
// the necklace. Where the necklace stands far from the margin the last two are left out, see stroke()
const TO_MARGIN = {
  boutique: [[520, 950], [470, 1050], [300, 1080], [110, 1000], [-50, 820]], custom: [[690, 1040], [500, 1100], [280, 1080], [80, 970], [-70, 780]], brides: [[560, 540], [540, 690], [380, 780], [180, 830], [0, 790], [-120, 640]],
  methodology: [[770, 520], [680, 680], [500, 780], [280, 850], [60, 830], [-100, 680]], heritage: [[160, 640], [130, 780], [0, 830], [-120, 690]], maison: [[400, 210], [270, 300], [90, 370], [-90, 330]],
  journal: [[600, 830], [480, 900], [280, 920], [70, 880], [-80, 720]],
};

// The places above only say where it goes. Laid through them at even steps and evened out, the line has no corners left: a hand draws in one go.
// way: [x, y, page, edge, firm]; firm, 0..1: how much a place keeps where it is. reach: over how many px it is evened out.
// Gives back the line, five numbers a point, then where on it (0..1) each place lies, and its length
function flow(way, reach) {
  const step = 14, K = [0]; let s = 0;
  for (let i = 1; i < way.length; i++) K[i] = s += hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
  const n = round(s / step), P = new Float64Array(5 * (n + 1));
  for (let i = 0, k = 1; i <= n; i++) {
    const d = (i / n) * s; while (K[k] < d && k < way.length - 1) k++;
    for (let j = 0; j < 5; j++) P[i * 5 + j] = mix(way[k - 1][j] || 0, way[k][j] || 0, (d - K[k - 1]) / (K[k] - K[k - 1] || 1));
  }
  for (let t = round(2 * (reach / step) ** 2); t--;) for (let j = 0; j < 5; j++) for (let i = 1, was = P[j]; i < n; i++) {
    const c = i * 5 + j, v = P[c]; P[c] = mix((was + 2 * v + P[c + 5]) / 4, v, P[i * 5 + 4]); was = v;
  }
  return [P, K.map((k) => k / s), s];
}

// ---- A hand's pace ----

// Slower where the way bends more (the time for a step goes with one over the cube root of the radius), slower at both ends.
// share(t): how far it is at share t of its time; time(s): the reverse. `end`: only the way up to there
function pace(r, end = 1) {
  const L = r.length * end, n = max(8, ceil(L / 8)), h = L / n, T = [0], p = Array.from({ length: n + 1 }, (_, i) => r.at((i / n) * end, [0, 0])), at = (i) => p[min(n, max(0, i))];
  for (let i = 1; i <= n; i++) {
    const a = at(i - 2), b = p[i], c = at(i + 2), x = b[0] - a[0], y = b[1] - a[1], z = c[0] - b[0], w = c[1] - b[1];
    const R = hypot(x, y) / (abs(atan2(x * w - y * z, x * z + y * w)) || 1e-9);
    T[i] = T[i - 1] + ((1 + 2 * max(0, 1 - (i * h) / 60)) * (1 + max(0, 1 - (L - i * h) / 68))) / cbrt(min(600, max(30, R)));
  }
  const time = (s) => { const u = clamp(s / end) * n, i = min(n - 1, u | 0); return mix(T[i], T[i + 1], u - i) / T[n]; };
  const share = (t) => { let a = 0, b = n; const v = clamp(t) * T[n]; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= v) a = m; else b = m; } return ((a + (v - T[a]) / (T[b] - T[a])) / n) * end; };
  return { time, share };
}

export function goldOn(picture) {
  const ground = picture.parentNode, all = new Set(), fine = () => min(2, window.devicePixelRatio || 1);
  // Where the picture lies on the page now, px of the screen per px of the picture, and the top edge of the light page
  const now = () => { const r = picture.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, s: r.width / 900, edge: ground.getBoundingClientRect().bottom + scrollY, wide: picture.offsetWidth }; };
  const canvas = (over, parent, before) => { const c = document.createElement('canvas'); c.style.cssText = `position:absolute;left:0;top:0;width:auto;height:auto;margin:0;transform-origin:0 0;pointer-events:none;z-index:${over}`; parent.insertBefore(c, before); return c.getContext('2d'); };
  const wipe = (x, w, h) => { const c = x.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); } return x; };

  // ---- One clock for all. It runs only while something moves ----
  let frame = 0, last = 0, closed = false;
  const carried = () => { for (const t of all) if (t.stones?.busy) return true; return all.size > 0 && [picture, ground].some((e) => e.getAnimations().length > 0); };      // the ground alone: it comes down again after a page without a necklace, and the gold on its edge with it
  const wake = () => { if (!closed) frame ||= requestAnimationFrame(tick); };
  const again = (now) => { const c = carried(); if (now || !frame) paint(!c); if (c) wake(); };
  function tick(t) {
    const dt = last ? t - last : 16; let moving = false;
    frame = 0; last = t;
    for (const x of all) if (x.step(dt)) moving = true;
    moving = moving || carried();
    paint(!moving);
    if (moving) wake(); else last = 0;
  }

  // What the three have in common: a share u of a story, and its speed v per ms, that can be sent anywhere from anywhere.
  // move(u, v, goal, dt) gives the next [u, v]. from: the end of the story, 0 or 1, at which it stood last
  function thing(o) {
    let u = 0, v = 0, goal = 0, from = 0, next = null, wait = 0, tell = null;
    const end = (ok) => { const f = tell; tell = null; f?.(ok); };
    const t = Object.assign(Object.defineProperties(o, { u: { get: () => u }, from: { get: () => from } }), {
      show(x, ms) { end(false); u = goal = x; from = x === 1 ? 1 : 0; v = 0; next = null; all.add(t); again(ms); if (ms) for (const c of t.sheets()) c?.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, fill: 'backwards' }); return t; },
      run(x, { after = 0 } = {}) { end(false); t.starts?.(); next = x; wait = after; all.add(t); steady(); wake(); return new Promise((f) => { tell = f; }); },
      stop() { end(false); next = null; goal = t.halt(u, v); wake(); return t; },
      clear() { end(false); all.delete(t); t.away?.(); if (![...all].some((x) => x.trail)) drop(); again(); },      // at once, or a new page would show it for one frame where it does not belong
      step(dt) {
        if (next != null && (wait -= dt) <= 0) { goal = next; next = null; if (!v) dt = -wait; }      // it began somewhere within this frame
        if (u !== goal) { [u, v] = t.move(u, v, goal, dt); if (u === goal) v = 0; if (u === 0 || u === 1) from = u; }
        if (u !== goal || next != null) return true;
        end(true);
        if (!u) { all.delete(t); t.away?.(); }
        return false;
      },
    });
    all.add(t);
    return t;
  }

  // ---- hold ----
  function hold(state, stones, look) {
    for (const t of all) if (t.state === state && t.hold) return t;
    const o = { ...STRIP, ...OWN[state], ...look }, [mx, my] = PARTS[state];
    const c = soften(o.circle ? Array.from({ length: 72 }, (_, i) => [o.circle * cos(i * 5 * RAD), o.circle * sin(i * 5 * RAD)]) : stones.outline(state).map(([x, y]) => [x - mx, y - my]));
    const light = [[], []], back = [[0, 0]]; let a = null, b = null, r = null, was = '', at = null;
    // Pressed or let go it is a spring that never swings past its goal: 90 percent of the way after 0.18 s, 0.24 s to close, 0.28 s when let go
    const stiff = (v, goal, u) => 0.0039 / (goal >= 1 ? 0.24 : goal > u ? 0.18 : 0.28);
    const lie = (u, s) => {
      const g = strip(c, o, s, u), R = g.r; back[0] = g.under[0] || [0, 0];
      light[1] = o.front.map((x) => x * R); light[0] = o.back.map((x) => x * R);
      return { ...g, ribbon: ribbon(g.pts, { width: g.broad, step: max(1, R / 24), hair: 0.46 + 0.02 * g.broad, upright: g.lean, swell: g.swell, light, behind: back[0][1] > back[0][0] ? back : [], ends: [[3.2, 0.1], [4.2, 0.12]], shade: 'rgba(16,10,5,.5)', rim: [min(1.7, 0.6 + 0.07 * g.broad), '#e7b864'] }) };
    };
    const t = thing({
      hold: true, state, stones,
      get length() { return lie(1, now().s).ribbon.length; },
      move(u, v, goal, dt) {
        if (goal > 0) u ||= min(goal, 0.09);      // a finger must see it in the very next frame: a first piece of it is there at once
        const to = goal || -0.1;                  // let go it aims a little past nothing, so that its last bit does not linger
        const k = stiff(v, goal, u), p = u - to, q = v + k * p, e = exp(-k * dt), x = (p + q * dt) * e; v = (v - k * q * dt) * e;
        return (goal ? abs(x) < 0.002 && abs(v) < 2e-5 : to + x <= 0) ? [goal, 0] : [to + x, v];
      },
      halt: (u, v) => clamp(u + v / stiff(v, u + v, u)),
      // the strip comes out from its middle both ways; its head is the end that has the longer way
      when(share) { return t.till((u) => mixed(o.arc, u) >= share); },
      passes([x, y], page) {
        const p = now(), w = stones.where(state) || { x: mx, y: my }; if (page) { x = (x - p.x) / p.s; y = (y - p.y) / p.s; }
        let d = atan2(y - w.y, x - w.x) / RAD; if (d < o.mid - 180) d += 360; if (d > o.mid + 180) d -= 360;
        return t.when(min(1, d < o.mid ? (o.mid - d) / (o.mid - o.from) : (d - o.mid) / (o.to - o.mid)));
      },
      till(there) { let u = 0, v = 0, ms = 0; while (ms < 1000 && !there(u)) { [u, v] = t.move(u, v, 1, 4); ms += 4; } return ms; },
      draw(p, still) {
        const w = stones.where(state) || { x: mx, y: my }, turn = w.turn || 0, s = p.s * (w.size || 1), q = fine(), now = [t.u, w.x, w.y, turn, s, p.s].join(), here = still && `${p.x} ${p.y}`;
        if (now === was && (!still || here === at)) return; was = now; at = here;      // one that lies still is not drawn again because another one moves
        a ||= canvas(0, picture, picture.firstChild); b ||= canvas(1, picture, null);
        if (!t.u) { wipe(a, 0, 0); wipe(b, 0, 0); return; }
        r = lie(t.u, s);
        let far = 0; for (const [x, y] of r.pts) far = max(far, hypot(x, y));
        // Once it stands still its pixels are laid exactly on those of the screen
        const n = 2 * ceil((far + r.broad + 2) * q), k = (p.s * 900) / p.wide, X = p.x + w.x * p.s - n / 2 / q, Y = p.y + w.y * p.s - n / 2 / q, dx = still ? X - round(X * q) / q : 0, dy = still ? Y - round(Y * q) / q : 0;
        [a, b].forEach((x, i) => {
          wipe(x, n, n).setTransform(q * cos(turn), q * sin(turn), -q * sin(turn), q * cos(turn), n / 2 + dx * q, n / 2 + dy * q);
          x.canvas.style.transform = `translate(${(X - dx - p.x) / k}px, ${(Y - dy - p.y) / k}px) scale(${1 / q / k})`;
          r.ribbon.draw(x, 1 - i);
        });
      },
      sheets: () => [a, b],
      away() { a?.canvas.remove(); b?.canvas.remove(); a = b = null; was = ''; },
    });
    const mixed = (l, u) => (u < 0.5 ? mix(l[0], l[1], u * 2) : mix(l[1], l[2], u * 2 - 1));
    return t;
  }

  // ---- lap and stroke: a ribbon that is drawn along its way by its head and let go by its tail ----
  // measure() finds the places on the page, plan() lays the ribbon there: now, and again whenever the page has been laid out anew (the
  // phone was turned). jump: by how much the page was moved under it when another one came, see starts(). Plan gives back
  //   line      see flow(), in px of the page when all is in its place. page = 0: tied to the necklace, 1: to the page; edge = 1: rides on the light page's edge
  //   ms, lets, follow   how long the head takes, when the tail lets go, how long it takes. rest: where on the way it stops, -1 = it runs out
  //   swell     its widths while it runs; still: when it has come to rest. What remains is for ribbon.js
  function trail(measure, plan) {
    let was, home, line, path, ms, lets, follow, rest, swell, still, look, r, head, foot, span, scrolled, jump, seen, stride;
    const lay = () => {
      const h = measure(), now = Object.values(h).join(); if (!h.s || now === was) return; was = now; home = h;      // s = 0: its page is gone or going, so it stays as it is
      scrolled = scrollY; jump = 0; seen = null;
      ({ line, ms, lets, follow, rest, swell, still, ...look } = plan(h)); look.swell = [...swell]; path = Array.from({ length: line.length / 5 }, () => [0, 0]);
      r = ribbon(lie(home), look); head = pace(r); foot = pace(r, rest < 0 ? 1 : rest); span = max(ms, lets + follow);
    };
    const lie = (p) => {
      // The light page carries the gold that lies on its edge. On the way home it falls away from under it: the gold goes down with it a little, and stays
      const d = p.edge - home.edge - jump, down = d > 0 ? 24 * (1 - exp(-d / 24)) : d;
      for (let i = 0, c = 0; i < path.length; i++, c += 5) {
        const x = line[c], y = line[c + 1], w = line[c + 2];
        path[i][0] = mix(p.x + ((x - home.x) / home.s) * p.s, x, w); path[i][1] = mix(p.y + ((y - home.y) / home.s) * p.s, y + jump + line[c + 3] * down, w);
      }
      return path;
    };
    lay(); if (!r) throw new Error('gold: this page is not in place yet, so there is no way to lay it');
    const t = thing({
      trail: true, lay,
      // Scrolled by hand the gold goes with the page. But another page comes with a scroll position of its own, before any scroll event:
      // what is still out of the old page then keeps its place on the screen, as the necklace does
      scrolls() { scrolled = scrollY; },
      starts() { jump += scrollY - scrolled; scrolled = scrollY; seen = null; },
      sheets: () => [under, over],
      get length() { return r.length; },
      move(u, v, goal, dt) {
        const back = goal < u, full = (back ? -1.25 : 1) / span, want = goal === 0 || goal === 1 ? full : full * min(1, abs(goal - u) * span / 60);
        v = v || (u && u !== 1) ? mix(want, v, exp(-dt / 28)) : want;      // a change of mind takes about 60 ms, a start none: the story itself starts slowly
        const x = u + v * dt; return (v < 0 === back) && (back ? x <= goal : x >= goal - 1e-4) ? [goal, 0] : [clamp(x), v];
      },
      halt: (u, v) => clamp(u + v * 28),
      when: (share) => head.time(share) * ms,
      passes([x, y], page) {
        if (!page) { x = home.x + x * home.s; y = home.y + y * home.s; }
        // This is asked for every one of the 296 stones in the frame in which the finger lifts. So the way is laid out for it once only, as 401 places,
        // and where it is far off it is gone along in long strides: a px of way never brings it nearer by more than a px
        if (!seen) { r.bend(lie(home)); stride = r.length / 400; seen = Float64Array.from({ length: 802 }, (_, i) => r.at((i >> 1) / 400, [0, 0])[i & 1]); }
        let best = Infinity, u = 0;
        for (let i = 0; i <= 400;) { const a = seen[2 * i] - x, b = seen[2 * i + 1] - y, d = Math.sqrt(a * a + b * b); if (d < best) { best = d; u = i / 400; } i += 1 + Math.floor((d - best) / stride); }
        return t.when(u);
      },
      // What of it can be seen at this moment of the story. On the way there the head runs ahead. On the way back from its rest both ends leave
      // at once, half as quick again at first: other words will soon stand where it lay
      stretch() { const at = (t.from ? t.u / (1.5 - t.u / 2) : t.u) * span; if (still) { const k = ease(lets + follow * 0.35, span, at); swell.forEach((w, i) => { look.swell[i] = mix(w, still[i], k); }); } return [foot.share((at - lets) / follow), head.share(at / (t.from ? span : ms))]; },
      box(p) { const [a, b] = t.stretch(); if (b - a < 1e-3) return null; r.bend(lie(p)); const B = [1e9, 1e9, -1e9, -1e9], q = [0, 0]; for (let i = 0; i <= 60; i++) { r.at(mix(a, b, i / 60), q); B[0] = min(B[0], q[0]); B[1] = min(B[1], q[1]); B[2] = max(B[2], q[0]); B[3] = max(B[3], q[1]); } return B; },
      // Where the dark is still on its way down to where this page has it, nothing of it is seen on the light below
      draw(p, x, layer) {
        const [a, b] = t.stretch(); if (b - a < 1e-3) return;
        x.save(); if (p.edge < home.edge + jump - 1) { x.beginPath(); x.rect(0, 0, 1e5, p.edge + 8); x.clip(); }
        r.bend(lie(p)).show(a, b).draw(x, layer); x.restore();
      },
    });
    return t;
  }

  // Their two canvases lie in the document and scroll with the page: one on the ground, under the picture, and one over it and over
  // the light page's edge. As large as the screen while something moves, only as large as what is left when all is still.
  let under = null, over = null, slide = null, level = null, area = [0, 0, 0, 0];
  function cover(x, y, w, h) {
    const top = ground.offsetTop;      // asked before the canvases are put in, or the page would be laid out twice in that frame
    area = [x, y, w, h]; under ||= canvas(0, ground, picture); over ||= canvas(2, ground.parentNode, ground.nextSibling);
    over.canvas.style.translate = `${x}px ${y}px`; under.canvas.style.translate = `${x}px ${y - top}px`;      // not left and top: the browser would count that as a jump of the layout
  }
  function drop() { under?.canvas.remove(); over?.canvas.remove(); under = over = slide = level = null; }
  // The ground slides while the page changes. The canvas on it takes that back, in the browser's own time, as the picture does
  function steady() {
    if (!under) return;
    const a = ground.getAnimations().at(-1) || null;
    if (a !== slide) { slide = a; level?.cancel(); level = a && under.canvas.animate(a.effect.getKeyframes().map((k) => ({ transform: `translateY(${-parseFloat(k.transform.slice(11)) || 0}px)` })), { duration: a.effect.getTiming().duration, fill: 'backwards' }); }
    if (level && slide.startTime != null) level.startTime = slide.startTime;
  }

  function paint(still) {
    const p = now(), trails = [], W = document.documentElement.clientWidth;
    for (const t of all) if (t.trail) trails.push(t); else t.draw(p, still);
    if (!trails.length) return drop();
    if (still) {
      const B = trails.map((t) => t.box(p)).filter(Boolean); if (!B.length) return drop();
      const side = (i, f) => f(...B.map((b) => b[i])), x = max(0, Math.floor(side(0, min)) - 8), y = Math.floor(side(1, min)) - 8;
      cover(x, y, min(W, ceil(side(2, max)) + 8) - x, ceil(side(3, max)) + 8 - y);
    } else if (!under || area[1] !== scrollY || area[2] !== W || area[3] !== innerHeight) cover(0, scrollY, W, innerHeight);
    steady();
    const q = min(fine(), Math.sqrt(2.6e6 / area[2] / area[3]));      // a phone's screen at 2 px per CSS px fits; on a large screen it is drawn a little coarser while it moves
    [under, over].forEach((x, i) => {
      const c = x.canvas; wipe(x, round(area[2] * q), round(area[3] * q)).setTransform(q, 0, 0, q, -area[0] * q, -area[1] * q);
      c.style.width = area[2] + 'px'; c.style.height = area[3] + 'px';
      for (const t of trails) t.draw(p, x, 1 - i);
    });
  }

  // Where the necklace will lie, the edge under it, and the width of the page. The layer sets them at once and only plays the way there.
  // A page that is being left is still to be seen, but the edge is that of the next one already: s = 0, its gold stays as it was laid
  const place = (box) => { if (box.closest('[data-leaf]')) return { s: 0 }; const r = box.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, s: r.width / 900, edge: ground.offsetTop + ground.offsetHeight, W: document.documentElement.clientWidth }; };
  // The heading: its lower edge, and from where to where its last line runs. If a version has split it into words, each of them has a box of its own
  const words = (title) => {
    const q = document.createRange(); q.selectNodeContents(title);
    const all = [...q.getClientRects()].filter((r) => r.width > 1), last = all.filter((r) => r.bottom > all.at(-1).bottom - 9);
    return last.length && { x0: min(...last.map((r) => r.left)) + scrollX, x1: max(...last.map((r) => r.right)) + scrollX, low: title.getBoundingClientRect().bottom + scrollY };
  };
  const start = (at, state, h) => { const [x, y] = at || PARTS[state]; return [h.x + x * h.s, h.y + y * h.s]; };
  // A place of the picture on the page. On some pages the necklace is cut off by the light page or reaches the sides of the screen:
  // the gold keeps clear of both. soft(v, end, room): runs towards `end` from `room` before it, never past it
  const soft = (v, end, room) => (v < end - room ? v : end - room * exp((end - room - v) / room));
  const on = (h, side) => ([x, y]) => [soft(-soft(-h.x - x * h.s, -side, 24), h.W - side, 24), soft(h.y + y * h.s, h.edge - 34, 60)];
  // How broad the ribbon is at its broadest: 11 to 15 px on a phone, a little more where the necklace is large
  const broad = (h) => (h.W < 900 ? 13 : 15.6) * (h.s / 0.274) ** 0.3;
  // How far each point of a line lies from the middle of the necklace, in px of the picture: the neckline is 276 wide, the stones end at 446
  const off = (line, h) => Array.from({ length: line.length / 5 }, (_, i) => hypot(line[i * 5] - h.x - 445 * h.s, line[i * 5 + 1] - h.y - 460 * h.s) / h.s);
  // widths at given places along the way → evenly spaced ones
  const along = (list) => Array.from({ length: 81 }, (_, i) => { const u = i / 80; let k = 1; while (k < list.length - 1 && list[k][0] < u) k++; const [a, p] = list[k - 1], [b, q] = list[k]; return mix(p, q, ease(a, b, u)); });

  const lap = ({ state, at, box, rest = true, ...how }) => trail(() => place(box), (h) => {
    const { W, edge: E } = h, z = W < 900 ? 1 : 1.5, ms = how.ms || (W < 900 ? 740 : 820), m = W < 900 ? -6 : h.x - 270 * h.s;      // m: where it turns over, at the left
    const way = [start(at, state, h), ...(state === 'maison' ? MAISON : [...TO_ROUND[state], ...ROUND]).map(on(h, 12))]; while (way.at(-1)[1] > E - 80 * z) way.pop();
    const n = way.length - 1, [lx, ly] = way[n];
    way.push([mix(lx, m, 0.5), mix(ly, E - 34 * z, 0.62), 0.5, 0.5], [m + 14 * z, E - 45 * z, 0.9, 0.9], [m, E - 24 * z, 1, 1], [m + 10 * z, E - 7 * z, 1, 1], [m + 44 * z, E - 1, 1, 1], [mix(m, W, 0.4), E - 1, 1, 1], [mix(m, W, 0.7), E - 0.5, 1, 1], [W + 60, E - 0.5, 1, 1]);
    const [line, K, L] = flow(way, 41 * (h.s / 0.274)), over = K[n + 3], turns = [], loop = [[0, 0.7], [0.15, 1], [K[n - 4], 0.9], [K[n], 1.05], [over, 0.85]];
    for (let s = over * L, i = 0; s > 70; s -= [205, 176, 240, 168, 222, 190, 250, 180][i++] * z) turns.unshift([s / L]);
    // It lies behind the necklace until it is inside the neckline, and again from there until it is clear of the stones. It changes sides
    // only where it turns over: there it is a hairline, and nothing shows the place
    const d = off(line, h), N = d.length, half = broad(h) / 2 / h.s, inside = (v, i) => i < over * N && v < 276 - half, last = d.findLastIndex(inside), free = d.findIndex((v, i) => i > last && v > 446 + half);
    const turn = (i, from) => turns.reduce((best, [t]) => (t >= from && abs(t - i / N) < abs(best - i / N) ? t : best), over), into = turn(d.findIndex(inside), 0);
    return { line, width: broad(h), turns, behind: [[0, into], [turn(last, into), turn(free, free < 0 ? 1 : free / N)]], lets: ms / 2, follow: 0.78 * ms, rest: rest ? K[n + 4] : -1,
      swell: along([...loop, [K[n + 5], 0.62], [K[n + 6], 0.5], [1, 0.4]]), still: along([...loop, [K[n + 5], 0.2], [K[n + 6], 0.15], [1, 0.18]]), ...how, ms };
  });

  const stroke = ({ state, at, box, title, rest = true, ...how }) => trail(() => ({ ...place(box), ...words(title) }), (h) => {
    // m: the margin. There it turns over and bends into the line under the heading, close enough to go round the sentence below
    const { x0 } = h, x1 = h.x1 + 6, y = h.low + 7, z = h.W < 900 ? 1 : 2.3, m = max(6, x0 - (z > 1 ? 46 : 15)), a = x0 + 6 - m, b = 38 * z, far = h.x - m > 600 * h.s;
    const way = [start(at, state, h), ...TO_MARGIN[state].map(on(h, m)).map(([x, v]) => [max(x, m + (max(0, v - y - b) / 48) ** 2), v])];      // never a straight line up the margin
    if (far) {      // the necklace stands far off: one long low swing across the dark, that bends more and more until it reaches the margin
      way.length -= 2; const [ax, ay] = way.at(-1), by = y + b, wide = ax - m, deep = min(h.edge - 36 * z, ay + 0.3 * wide), low = (deep - (ay + by) / 8) / 0.75, c = mix(ax, m, 0.5 - 0.14 * min(2.2, (deep - by) / wide));
      for (let i = 1; i < 12; i++) { const t = i / 12, q = 1 - t; way.push([q ** 3 * ax + 3 * q * q * t * c + (3 * q * t * t + t ** 3) * m, q ** 3 * ay + 3 * q * t * low + t ** 3 * by, 0, 0, 0.8]); }
    } else way.push([m + 2 * z, y + b + 62 * z], [m, y + b + 16 * z, 0, 0, 0.7]);
    // The nearer to the margin, the more it belongs to the page and the less to the necklace: so it stays on the screen while the necklace moves
    const n = way.length, reach = way[0][0] - m; for (const p of way) p[2] = clamp(1 - (p[0] - m) / reach);
    for (let i = 0; i <= 6; i++) way.push([m + a * (1 - cos(i * 15 * RAD)), y + b * (1 - sin(i * 15 * RAD)), 1, 0, 1]);
    way.push([mix(m + a, x1, 0.35), y + 0.4, 1, 0, 1], [mix(m + a, x1, 0.7), y - 0.8, 1, 0, 1], [x1, y - 3, 1, 0, 1]);
    const [line, K, L] = flow(way, far ? 60 : 41), over = K[n + 2], ms = how.ms || min(640, max(420, L / 2));
    const d = off(line, h), first = K[n - 3] * (L * over > 560 ? 0.4 : 0.32), out = max(first, d.findLastIndex((v) => v < 500) / d.length);      // behind the necklace until it is clear of it
    return { line, width: broad(h) * 0.95, turns: [[first], [over, 0.9]], behind: [[0, out]], lets: 0.78 * ms, follow: 0.86 * ms, rest: rest ? K[n + 5] : -1,
      swell: along([[0, 0.6], [K[n - 3] * 0.7, 1], [K[n - 1], 0.85], [over, 0.62], [K[n + 7], 0.26], [1, 0.18]]), ...how, ms };
  });

  const way = ({ box, places, shape, reach = 41 }) => trail(() => place(box), (h) => {
    const [line, K, L] = flow(places(h), reach), o = shape?.(K, L) ?? {}, { ms = min(900, max(420, L / 2)), swell = [[0, 0.7], [0.3, 1], [1, 0.5]], still } = o;
    return { width: broad(h), turns: [], behind: [], lets: 0.6 * ms, follow: 0.8 * ms, rest: -1, ...o, line, ms, swell: along(swell), still: still && along(still) };
  });

  const watch = new ResizeObserver(() => { for (const t of all) t.lay?.(); again(); }); watch.observe(ground);
  const scrolls = () => { for (const t of all) t.scrolls?.(); }; addEventListener('scroll', scrolls, { passive: true });
  // The first ribbon costs three times as much as every later one. That is spent in an idle moment, not in the frame in which the finger lifts
  (window.requestIdleCallback || setTimeout)(() => { if (!closed && picture.offsetWidth) lap({ state: 'boutique', box: picture }).clear(); });
  const api = {
    hold, lap, stroke, way,
    wake() { steady(); wake(); },
    set(u) { for (const t of [...all]) t.show(u); },
    run: (u, how) => Promise.all([...all].map((t) => t.run(u, how))),
    clear() { for (const t of [...all]) t.clear(); },
    stop() { cancelAnimationFrame(frame); frame = 0; closed = true; api.clear(); watch.disconnect(); removeEventListener('scroll', scrolls); },
  };
  return api;
}
