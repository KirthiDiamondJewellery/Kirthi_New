/* The necklace and its pieces: when each part is where. What the pages make of them is in states.js, the drawing in draw-parts.js.

   necklace(host, { image, lines, data, states, width, edge, density, clock }) → null without WebGL (the plain picture stays), or
     want(state, { how, from, after })   go to a state: a name in `states`, or 'whole'
                                           how    'travel' | 'cut' (the finished pose, in the next frame)
                                           from   where the finger was, px of the picture; handed to the state
                                           after  ms the whole waits, or (part) => ms: when that part starts, for instance as the ribbon passes it
     press(state | null, at, how)        a finger or a resting mouse is on the part that opens `state`; null: it has let go. how: 'cut' for the keyboard, as above
     open({ quick }) → promise           the first load: the drawing stands, the stones are put down. quick: in 120 ms. Always ends at 'whole'.
                                           A version may put another state in its place: states.open. null: no opening, the necklace simply stands
     hurry()                             whatever open() still has to do, it does in 120 ms. want() and press() call it
     scrub(state, u)                     stand at share u (0 to 1) of a state's story
     where(state) → { x, y, turn, size } the middle of the part held in `state`, as it is now. px of the picture, radians, 1 as it is
     outline(state) → [[x, y], ...]      its outline, whole and at rest, clockwise, px of the picture
     busy                                something is moving
     size(width)                         how wide the necklace now stands on the home page, CSS px: call it when the page has been laid out anew
     stop()

   host    the element with the plain picture in it, filling it. While the canvas shows it has the attribute data-pieces: hide the plain picture then,
           and the canvas (class pieces) at all other times. Give it whole numbers for width and height, such as 450 x 603, or the plain picture is stretched
   image, lines    the necklace and its drawing: loaded <img>s, or better bitmaps, which the browser unpacks beside the page's own work:
           await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' })
   width   how wide the necklace stands on the home page, CSS px. edge: how far pieces may go beyond the picture, as a share of its width
   density canvas pixels to one CSS px at most: 2 unless told. On a screen with 3 the stones then look a little softer than the plain picture;
           with 3 they do not, for 1.6 instead of 0.7 million pixels on a phone. Never more than 2.6 million
   clock   () => ms, for a test page that stops the time

   HOW IT KEEPS TIME. Every state on its way in or out is a run with a playhead. Nothing is added up from frame to frame: any moment can be worked out
   from the clock alone. Going back turns the playhead round, at 1.25 times the speed; a change of mind bends its speed over some 60 ms, so nothing jumps
   and nothing starts again. A new state sets off while the old one is still being put back, and their moves are done one upon the other. */
import { drawParts, TEN } from './draw-parts.js';
import { facts, first, giveWay } from './states.js';

const BACK = -1.25, TURN = 60, PRESS = 0.18, RELEASE = 0.28;
const mix = (a, b, u) => a + (b - a) * u;

// A critically damped spring, worked out from the clock: comes to rest without going past.
const spring = (x) => ({ x, v: 0, to: x, w: 1, t: 0 });
const read = (s, now) => { const d = (now - s.t) / 1000, a = s.x - s.to, b = s.v + s.w * a, e = Math.exp(-s.w * d); return Math.abs(a) + Math.abs(s.v) && s.w * d < 9 ? [s.to + (a + b * d) * e, (b - s.w * (a + b * d)) * e] : [s.to, 0]; };
const pull = (s, to, seconds, now, kick = 0) => { if (s.to === to) return; const [x, v] = read(s, now), w = (2 * Math.PI) / seconds; Object.assign(s, { x, v: v + kick * w * (to - x), to, w, t: now }); };

export function necklace(host, { image, lines, data, states, width, edge = 0.12, density = 2, clock }) {
  const { width: W, height: H } = data.picture, canvas = document.createElement('canvas');
  canvas.className = 'pieces';
  let art = drawParts(canvas, data, image, lines);
  if (!art) return null;
  const parts = facts(art), { parts: many, triangles, home } = art, pose = new Float64Array(TEN * parts.length), q = {}, runs = new Map();
  let wanted = 'whole', pressed = null, wide = width, beside = [0, 0], view, order, frame = 0, opened = null;
  // The necklace's own time, in ms. It goes with the clock of the browser's animations, and stands while nothing moves: so what is asked for
  // at rest is already one frame under way in the next frame, however long nobody looked at the clock.
  let own = 0, last = null;
  const stamp = clock ?? (() => document.timeline?.currentTime ?? performance.now());
  const time = () => (last === null ? own : own + stamp() - last);

  // The canvas reaches `edge` over the picture on every side. Where it takes over from the plain picture its pixels lie on those of the screen:
  // half a pixel beside them it would look softer, and the change could be seen.
  Object.assign(canvas.style, { position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', pointerEvents: 'none' });
  const fit = () => {
    const screen = devicePixelRatio || 1, box = host.getBoundingClientRect(), here = Math.abs(box.width / wide - 1) < 0.01;
    if (here) wide = box.width;
    const k = Math.min(screen, density, Math.sqrt(2.6e6 / ((1 + 2 * edge) * (H / W + 2 * edge))) / wide), px = wide * k, rim = Math.round(px * edge);
    if (here) beside = [box.left, box.top].map((v) => (k === screen ? v * k - Math.round(v * k) : 0));
    const w = Math.round(px) + 2 * rim, h = Math.round((px * H) / W) + 2 * rim, [x, y] = beside;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    Object.assign(canvas.style, { width: `${w}px`, height: `${h}px`, transform: `scale(${host.offsetWidth / px}) translate(${-rim - x}px, ${-rim - y}px)` });
    view = [px / W, rim + x, rim + y];
  };

  // ------------------------------------------------------------ time
  const since = (r, now) => Math.max(0, now - r.since);                          // a run told to wait has its `since` still to come
  const head = (r, now) => { const d = since(r, now); return Math.min(r.end, r.from0 + r.rate * d + (r.speed - r.rate) * TURN * (1 - Math.exp(-d / TURN))); };
  const steer = (r, rate, now) => {                                              // forward 1, back BACK
    if (r.rate === rate) return;
    const t = head(r, now), still = t >= r.end || t <= 0;
    r.speed = still ? rate : r.rate + (r.speed - r.rate) * Math.exp(-since(r, now) / TURN);
    r.from0 = Math.max(0, t); r.rate = rate; r.since = now;
  };
  // A run stands at its beginning until want() sends it off: that is a part being pressed.
  const run = (name, state, now) => {
    let r = runs.get(name);
    if (!r) {
      r = { name, state, held: parts.find((p) => p.id === state.held), begin: new Float32Array(parts.length), end: 0, from0: 0, speed: 0, rate: 0, since: now, push: spring(0), life: spring(1), weight: spring(1), u: 0, from: null, room: W / wide };
      plan(r); runs.set(name, r); sort();
    }
    return r;
  };
  // When each part starts. A flower and its loose stones go by one clock, or they would come apart.
  const plan = (r, after = null) => {
    const own = r.state.begin ?? (() => 0), takes = r.state.takes ?? 0;
    parts.forEach((p) => { if (p.lead === p.i) r.begin[p.i] = after?.(p) ?? own(p); });
    parts.forEach((p) => { r.begin[p.i] = r.begin[p.lead]; });
    r.end = Math.max(r.state.until ?? 0, takes && Math.max(...r.begin) + takes);
  };
  const sort = () => {
    const goes = (i) => (parts[i].kind === 'patch' ? parts[parts[i].lead] : parts[i]), base = { construction: 0, sheet: 0, arc: 1, brilliant: 2, stone: 3, flower: 3, patch: 3, sketch: 5 }, z = parts.slice(0, many).map((p) => {
      let top = p.id === 'f01' ? 4 : base[p.kind];
      for (const r of runs.values()) top = Math.max(top, p === r.held ? 9 : r.state.over?.(p) ?? 0);
      return top;
    });
    order = [...z.keys()].sort((a, b) => z[goes(a).i] - z[goes(b).i] || a - b);
  };

  // ------------------------------------------------------------ one moment
  const look = (now) => {                                                        // every run's own numbers for this moment
    for (const r of runs.values()) {
      r.at = head(r, now); r.t = Math.max(0, r.at);
      [r.press] = read(r.push, now); [r.live] = read(r.life, now); [r.share] = read(r.weight, now);
    }
  };
  // How far q now lies from there: 1 is quite apart.
  const away = (p, x, y, turn) => Math.min(1, (Math.hypot(q.x - x, q.y - y) + p.r * Math.abs(q.turn - turn)) / 9);
  // Lays q as part p lies now. The moves of the runs are done one upon the other, their looks are laid over one another.
  const lay = (p) => {
    let tone = 1, there = 1, drawn = 0, gold = 0, under = 0, gilt = 0, patch = 0;
    q.x = p.x; q.y = p.y; q.turn = 0; q.size = 1;
    for (const r of runs.values()) {
      const { x, y, turn, size } = q, s = r.share;
      q.tone = q.there = 1; q.drawn = q.gold = q.gilt = q.under = q.whole = 0;
      if (r.press > 0) (r.state.press ?? giveWay)(p, q, r);
      const pushed = r.held && p.kind === 'stone' && r.press > 0 ? away(p, x, y, turn) : 0;
      if (r.t > 0) r.state.move(p, Math.max(0, r.t - r.begin[p.i]), q, r);
      if (s < 1) { q.x = mix(x, q.x, s); q.y = mix(y, q.y, s); q.turn = mix(turn, q.turn, s); q.size = mix(size, q.size, s); q.tone = mix(1, q.tone, s); q.there = mix(1, q.there, s); }
      tone *= q.tone; there *= q.there; drawn += (1 - drawn) * q.drawn * s; gold += (1 - gold) * q.gold * s; gilt += (1 - gilt) * q.gilt * s;
      // Its own line shows only where this state has taken the stone away from it: under a stone that lies at home it would brighten the edges.
      const gone = q.under && away(p, x, y, turn);
      under = Math.max(under, q.under * s * Math.min(1, 1 - q.there + gone));
      patch = Math.max(patch, pushed, q.whole * s, gone * Math.min(1, 10 * q.under), p.kind === 'arc' ? Math.max(r.press, Math.min(1, r.t / 100)) : r.held === p ? r.press : 0);
    }
    Object.assign(q, { tone, there, drawn, gold, gilt, under, patch });
  };
  const draw = () => {
    for (const p of parts) {
      if (p.kind === 'arc' && p.i < many) continue;                         // asked for corner by corner
      const patch = p.kind === 'patch', o = TEN * p.i;                      // a patch completes what the original half hides of a part, and goes with it
      lay(patch ? parts[p.lead] : p);
      if (patch) { q.there *= q.patch; q.under = 0; }
      pose[o] = q.x; pose[o + 1] = q.y; pose[o + 2] = q.turn; pose[o + 3] = q.size; pose[o + 4] = q.tone;
      pose[o + 5] = q.drawn; pose[o + 6] = q.there; pose[o + 7] = q.gold; pose[o + 8] = q.under; pose[o + 9] = q.gilt;
    }
    art.draw(pose, order, view);
  };
  const moving = (now) => {
    for (const r of runs.values()) if ((r.rate > 0 && r.at < r.end) || r.rate < 0 || [r.push, r.life, r.weight].some((s) => (s.x !== s.to || s.v) && s.w * (now - s.t) < 9000)) return true;
    return false;
  };
  const show = (on) => host.toggleAttribute('data-pieces', on);

  const step = () => {
    const t = stamp(), now = (own += last === null ? 16 : t - last);
    last = t; frame = 0;
    look(now);
    for (const r of runs.values()) {                                             // what has come home is done with. Held again meanwhile, it stands at its beginning, and nothing goes on
      if (r.rate < 0 && r.at <= 0) Object.assign(r, { from0: 0, speed: 0, rate: 0, since: now });
      const gone = r.name !== wanted && r.name !== pressed && r.press < 0.002 && ((r.rate <= 0 && r.t <= 0) || r.share < 0.002);
      if (gone || (r === opened?.run && r.at >= r.end)) { runs.delete(r.name); sort(); }
    }
    if (opened && !runs.has('open')) { opened.done(); opened = null; }
    if (art && runs.size) { if (!host.hasAttribute('data-pieces')) fit(); draw(); show(true); } else show(false);
    if (moving(now)) ask(); else last = null;
  };
  const ask = () => { frame ||= requestAnimationFrame(step); };

  // ------------------------------------------------------------ what can be asked of it
  const feel = (now) => {                                                        // a part stays held while its page is open
    for (const r of runs.values()) { const on = r.name === pressed || r.name === wanted; pull(r.push, on ? 1 : 0, on ? PRESS : RELEASE, now, on ? 0.5 : 0); }
  };
  const settle = (r) => { Object.assign(r, { from0: r.end, rate: 1, speed: 1 }); r.push = spring(1); r.life = spring(1); r.weight = spring(1); };

  const api = {
    want(name, { how = 'travel', from = null, after = null } = {}) {
      const now = time(), state = states[name];
      if (name !== 'whole' && !state) throw new Error(`no state ${name}`);
      if (opened && how !== 'cut') api.hurry();
      if (how === 'cut') { pressed = null; runs.clear(); sort(); }
      if (name === wanted && how !== 'cut') return;
      wanted = name;
      for (const r of runs.values()) if (r !== opened?.run && r.name !== name) {
        const t = head(r, now), done = t >= r.end;
        if (r.u) pull(r.weight, 0, RELEASE, now);                                // out of the middle of a story: straight home
        else if (t > 0 || r.rate > 0) {
          steer(r, BACK, now);
          if (done) { r.life = spring(0); r.from0 = r.state.stands ?? r.end; hold(r, after, now); } else pull(r.life, 0, RELEASE, now);
        }
      }
      if (state) {
        const r = run(name, state, now), fresh = head(r, now) <= 0;
        r.from = from;
        if (how === 'cut') settle(r);
        else {
          steer(r, 1, now); pull(r.life, 1, PRESS, now); pull(r.weight, 1, PRESS, now);
          if (fresh && typeof after === 'function') plan(r, after); else if (fresh && after > 0) r.since = now + after;
        }
      }
      feel(now); ask();
    },
    press(name, at, how) {
      const now = time();
      if (name && opened) api.hurry();
      pressed = name;
      if (name) { const r = run(name, states[name], now); r.from ??= at ?? null; r.room = W / (host.getBoundingClientRect().width || wide); }
      feel(now);
      if (how === 'cut') for (const r of runs.values()) r.push = spring(r.push.to);
      ask();
    },
    open({ quick = false } = {}) {
      const now = time(), way = 'open' in states ? states.open : first;
      if (!art || !way || wanted !== 'whole' || opened) return Promise.resolve();
      return new Promise((done) => {
        const r = run('open', way, now);
        steer(r, 1, now); opened = { run: r, done };
        if (quick) api.hurry();
        ask();
      });
    },
    hurry() {
      if (!opened) return;
      const now = time(), r = opened.run, t = head(r, now);
      Object.assign(r, { from0: t, since: now, rate: Math.max(1, (r.end - t) / 120) }); r.speed = r.rate; ask();
    },
    scrub(name, u) {
      if (name !== wanted) api.want(name, { how: 'cut' });
      runs.get(name).u = Math.max(0, Math.min(1, u)); ask();
    },
    where(name) {
      const state = states[name], held = parts.find((p) => p.id === state.held);
      if (!held) return { x: state.spot[0], y: state.spot[1], turn: 0, size: 1 };
      look(time()); lay(held);
      return { x: q.x, y: q.y, turn: q.turn, size: q.size };
    },
    outline(name) {
      const state = states[name], i = parts.find((p) => p.id === state.held)?.i;
      if (i === undefined) return Array.from({ length: 72 }, (_, k) => [state.spot[0] + state.ring * Math.sin(k * 5 * Math.PI / 180), state.spot[1] - state.ring * Math.cos(k * 5 * Math.PI / 180)]);
      const t = triangles[i], rim = new Set(), line = [];                    // an edge that only one triangle has lies on the outside
      t.forEach((a, k) => { const b = t[k % 3 === 2 ? k - 2 : k + 1]; if (!rim.delete(b * 65536 + a)) rim.add(a * 65536 + b); });
      const next = new Map([...rim].map((e) => [Math.floor(e / 65536), e % 65536]));
      for (let v = next.keys().next().value; line.length < next.size; v = next.get(v)) line.push([home[2 * v], home[2 * v + 1]]);
      return line;
    },
    get busy() { return frame !== 0; },
    size(w) { wide = w; fit(); if (art && runs.size) { look(time()); draw(); } },
    stop() { cancelAnimationFrame(frame); off.abort(); show(false); canvas.remove(); },
  };
  // On the way back `after` says when a part starts to go home: the run is laid out anew, so that seen from its end every part is reached in time.
  const hold = (r, after, now) => {
    const { takes = 0, until = 0 } = r.state;
    if (typeof after === 'function' && takes) {
      const late = parts.map((p) => -BACK * Math.max(0, after(parts[p.lead]) ?? 0)), last = Math.max(...late), all = Math.max(until, takes) + last;
      parts.forEach((p) => { r.begin[p.i] = all - late[p.lead] - takes; });
      r.end = r.from0 = all;
    } else if (after > 0) r.since = now + after;
  };

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); art = null; show(false); });
  canvas.addEventListener('webglcontextrestored', () => { art = drawParts(canvas, data, image, lines); ask(); });
  const off = new AbortController();
  document.addEventListener('visibilitychange', () => { if (runs.size) ask(); }, { signal: off.signal });      // a phone may forget what a resting canvas showed
  fit(); sort(); host.append(canvas);
  // The graphics chip gets everything ready now, not at the first touch. Two frames of it are really shown, with the necklace as it lies in the plain picture:
  // unseen the browser would leave part of that work for later, and the first touch would cost one long frame
  draw(); art.gl.flush(); show(true);
  requestAnimationFrame(() => requestAnimationFrame(() => runs.size || show(false)));
  return api;
}
