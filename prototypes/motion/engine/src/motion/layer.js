/* What outlives a page change: the dark ground, the picture that lies on it, and the edge where the light page begins.
   No framework, no dependency, and not a word about necklaces. It carries one element from place to place and one edge with it, and what lies on that edge
   rides along. Everything is laid out in its new place at once and only ever moved by a transform, on one clock, run by the browser: it goes on while the page is busy.

   const l = layer(ground, picture)
       ground    one element outside the pages, a direct child of <body>: position: absolute; left: 0; width: 100%; overflow: clip; pointer-events: none
       picture   its child: position: absolute; left: 0; top: 0; transform-origin: 0 0, with a width that never changes.
                 Make that width the largest it is ever shown at: it is then only scaled down, and stays sharp

   A place is { picture: the element whose box the picture takes, ground: the element whose lower edge is the end of the dark }, or null for a page without a dark head.

   l.seen()                   Where the picture and the edge are on the screen NOW, and how they move: { left, top, width, height, edge, v, at, stays }. null: nothing there.
                              Ask before the page changes, then hand it to one of these, with the new page in the document and its scroll position set.
                              The layer writes only `transform` (and the ground's top and height). At rest it looks where things really are: so somebody else may have
                              moved them with `translate`, `scale` or `position`, and they are fetched from there, if those are taken off in the same frame:
   l.put(place)               there, at once
   l.carry(place, seen, o)    the picture and the edge, from where they were seen. o: { ms, paper, old, low, head }
                                paper   the light part of the new page: it rides on the edge
                                old     the light part of the page that was left, lying where it was: it goes down with the edge, and on until it is below `low`,
                                        the lowest place on the screen that can be seen
                                head    the dark part of the new page: if the dark grows downwards, it is uncovered at the edge
   l.sheet(place, top, o)     the dark comes down over everything, from `top` px below the top of the window, with the picture and o.head already on it
   l.grow(place, small, o)    the picture and its dark ground out of a small square: { left, top, width, height, picture: { left, top, width, height } }
   l.lift(place, seen, o)     the ground goes with the picture lying on it: up and away over the top of the window (place null; o.then: the place where it belongs, out of
                              sight), or down from o.top, at the speed it is seen at
   l.bring(place, seen, o)    what l.carry does, where somebody else has the last word: the ground is kept on the screen by a style while its page is scrolled (position: sticky), and the
                              picture lies on it smaller, or elsewhere, by scale and translate. o.laid() sees to that; then both go from where they were seen to where they are
   l.raise(share)             the picture is picked up: that much larger, where it is. raise(1) lays it down again
   l.again(place, o)          the page was laid out anew (phone turned, list filled in): follow
   l.movements()              what is under way, as the browser's own animations: for whatever has to go by the same clock (together)
   l.halt()                   whatever moves is where it was going, at once
                              o.ms: how long. o.end is called once, when the movement is over or something else has taken its place

   Lengths are CSS px, times ms. */

const { abs, ceil, exp, hypot, max, min } = Math, FRAME = 1000 / 60, HERE = [0, 0, 0, 0];
const ABOVE = 1500;     // how far the ground reaches over the top of the page: a page pulled down on a phone never shows a gap there

// The pace of a hand that carries something and puts it down: which share of the way is done after a share of the time. Its fastest moment is 1.8 times its average speed.
export const hand = (u) => { const p = u <= 0 ? 0 : u >= 1 ? 1 : u ** 0.75; return p * p * p * (10 - 15 * p + 6 * p * p); };

// Two ways to arrive. Both give (ms since the start) => how far every number still is from its goal. gap is how far that is now; its first two are a place, the middle of a thing.
// From rest, by hand. A way longer than 40 px bows upwards by 9 percent, unless it has to be straight.
const straight = (gap, ms) => (t) => { const left = 1 - hand(t / ms); return gap.map((g) => g * left); };
const carried = (gap, ms) => {
  const [x, y] = gap, bow = hypot(x, y) > 40 ? (x < 0 ? -1.44 : 1.44) : 0, line = straight(gap, ms);   // 1.44 = 0.09 * 16, because u²(1 - u)² is 1/16 at its highest
  return (t) => { const u = min(1, t / ms), b = bow * (u * (1 - u)) ** 2, d = line(t); d[0] += y * b; d[1] -= x * b; return d; };
};
// Moving already, or answering a finger: a spring that never swings past its goal, taken up at the present speed (px per ms). Nine tenths of the way after 0.69 ms, as by hand.
const sprung = (gap, v, ms) => {
  const slow = 5.67 / ms, k = min(4 * slow, max(slow, ...gap.map((g, i) => (abs(g) > 1 ? -v[i] / g : 0))));    // stiffer, if at its present speed it would run past
  return (t) => gap.map((g, i) => (g + (v[i] + k * g) * t) * exp(-k * t));
};
const LONG = 1.6;       // it is still after that many ms
const moves = (v) => v?.some((x) => abs(x) > 0.02);
// The same numbers at every sixtieth of a second, for the browser to play. What it plays holds its first place backwards: if a frame comes that lies before its beginning, the goal would flash up otherwise
const frames = (at, ms, none) => { const n = ceil(ms / FRAME); return Array.from({ length: n + 1 }, (_, i) => (i < n ? at(i * FRAME) : none)); };
// What is sent off in one moment goes by one clock. The browser says by itself when each movement begins, and what its graphics side does not take up may begin three frames before the rest:
// so the first beginning that is known holds for all, for the words of a change as well as for its edge. Seen by test/smooth.mjs, with gold on the ground; looked after by test/oneclock.mjs
export const together = (all) => Promise.any(all.map((a) => a.ready)).then(() => {
  const t = all.find((a) => a.startTime != null)?.startTime;
  if (t != null) for (const a of all) if (a.startTime !== t && a.playState !== 'idle') a.startTime = t;
}, () => {});

const slide = (y) => `translateY(${y.toFixed(2)}px)`;
const down = (d) => slide(d[3]);
const laidOut = (el) => { let x = 0, y = 0; for (; el; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; } return [x, y]; };       // whatever moves it at the moment

export function layer(ground, picture) {
  let box = null, base = null, edge = 0;     // where the picture and the lower edge of the ground belong, in the document's own coordinates: they scroll with the page without any script
  let layout = '';                           // the layout they were measured in
  let X = 0, Y = 0, W = 1;                   // how far the page was scrolled then, and the picture's own width. To ask again after something was written would lay the page out once more
  let run = null;                            // the movement under way: { at(t) => [x, y, width, edge] still to go, all: its animations, end }
  let plate = null, square = null, rode = 0; // the small dark square that grows into the whole dark, see grow(); where it is so many ms after it began: [left, top, width, height] in the window; how far the ground, or the finger that scrolls, has carried it since

  const going = () => run?.all[0].playState === 'running';
  // The picture lies on the ground, so it takes back the ground's own movement.
  const put = ([x, y, w, e]) => `translate(${(box.x + x - w / 2).toFixed(2)}px, ${(box.y + y - (w * box.h) / box.w / 2 - e + ABOVE).toFixed(2)}px) scale(${((box.w + w) / W).toFixed(5)})`;
  const lay = (b, e) => {
    box = base = b; edge = e; ground.hidden = !e && !b; picture.hidden = !b;
    Object.assign(ground.style, { top: -ABOVE + 'px', height: ABOVE + e + 'px' });
    if (b) picture.style.transform = put(HERE);
  };
  const read = (p) => `${p.picture.offsetWidth} ${laidOut(p.picture)} ${laidOut(p.ground)[1] + p.ground.offsetHeight}`;
  const rest = (place) => {
    X = scrollX; Y = scrollY; W = parseFloat(getComputedStyle(picture).width); layout = place ? read(place) : '';
    if (!place) return lay(null, 0);
    const r = place.picture.getBoundingClientRect();
    lay({ x: r.left + X, y: r.top + Y, w: r.width, h: r.height }, place.ground.getBoundingClientRect().bottom + Y);
  };
  const whole = () => { plate?.remove(); plate = null; delete ground.dataset.bare; };
  const halt = () => { const r = run; run = null; if (r && plate) rode += r.at(r.all[0].currentTime || 0)[3] - r.at(0)[3] + Y - scrollY; r?.all.forEach((a) => a.cancel()); r?.end?.(); };
  // riders: [element, (still to go, share of the time) => transform]. What takes over from another movement goes on from the moment that one was seen, however long the page took.
  const play = (at, ms, riders, { since, end } = {}) => {
    const way = frames(at, ms, HERE), n = way.length - 1;
    if (plate) {      // a dark square that is still growing goes on where it is seen, on whatever carries it now, and quicker if the picture would run out of it. If the ground comes down there would be a gap above it: then the dark is whole at once
      const grows = plate.getAnimations()[0], t0 = grows?.currentTime ?? 0, foot = way[0][3];
      const holds = (rate) => !box || way.every((d, i) => { const [x, y, w, h] = square(t0 + i * FRAME * rate), across = box.x + box.w / 2 + d[0] - X - x, below = box.y + box.h / 2 + d[1] - d[3] + foot - rode - Y - y; return min(across, below, w - across, h - below) > 0; });
      const rate = foot >= 0 && [3, 4].find(holds);
      if (rate) { plate.style.top = ABOVE + Y - 4 - foot + rode + 'px'; grows?.updatePlaybackRate(rate); } else whole();
    }
    const all = riders.map(([el, f]) => el.animate(way.map((d, i) => ({ transform: f(d, i / n) })), { duration: n * FRAME, fill: 'backwards' })), mine = (run = { at, all, end });
    if (since != null) for (const a of all) a.startTime = since; else together(all);
    all[0].finished.then(() => { if (run === mine) { run = null; end?.(); } }, () => {});
  };
  // The dark part of a page as a window that is opened downwards: what stands in it does not move.
  const opened = (head) => (head ? [[head, (d) => slide(min(0, d[3]))], ...[...head.children].map((c) => [c, (d) => slide(-min(0, d[3]))])] : []);
  const from = (s) => [s.left + s.width / 2 + X - box.x - box.w / 2, s.top + s.height / 2 + Y - box.y - box.h / 2, s.width - box.w];

  const api = {
    seen() {
      if (ground.hidden) return null;
      const t = going() ? run.all[0].currentTime || 0 : 0, d = going() ? run.at(t) : HERE, v = going() ? run.at(t + 1).map((x, i) => x - d[i]) : HERE, on = moves(v), stays = going() && run.stays;
      const how = { v: on ? v : null, at: on ? document.timeline.currentTime : null, stays };
      if (!going() || stays) {
        const p = box ? picture.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
        return { left: p.left, top: p.top, width: p.width, height: p.height, edge: ground.getBoundingClientRect().bottom, ...how };
      }
      const b = box ?? { x: 0, y: 0, w: 0, h: 0 }, width = b.w + d[2], height = b.w ? (width * b.h) / b.w : 0;
      return { left: b.x + (b.w - width) / 2 + d[0] - scrollX, top: b.y + (b.h - height) / 2 + d[1] - scrollY, width, height, edge: edge + d[3] - scrollY, ...how };
    },
    put(place) { halt(); whole(); rest(place); },
    carry(place, seen, { ms = 420, paper, old, low = innerHeight, head, end } = {}) {
      halt();
      let top = old && old.getBoundingClientRect().top; if (old && !seen.v && seen.edge - top > 2) top = seen.edge;      // its first lines lie under the ground (a dark that stays while the page scrolls): it goes down from where it is
      rest(place);
      const gap = [...from(seen), seen.edge + Y - edge], foot = edge - Y, more = max(0, low - foot), riders = [[ground, down], [picture, put]];      // the ground comes first: gold.js reads its keyframes
      if (paper) riders.push([paper, down]);
      if (old) riders.push([old, (d, u) => slide(foot + d[3] - top + more * hand(u))]);
      if (gap[3] < 0) riders.push(...opened(head));
      play(seen.v ? sprung(gap, seen.v, ms) : carried(gap, ms), seen.v ? LONG * ms : ms, riders, { since: seen.at, end });
    },
    sheet(place, top, { ms = 300, head, end } = {}) {
      halt(); rest(place);
      const gap = top + Y - edge;
      play((t) => [0, 0, 0, gap * (1 - min(1, t / ms)) ** 2.6], ms, [[ground, down], [picture, put], ...opened(head)], { end });
    },
    grow(place, small, { ms = 415, end } = {}) {
      const w = innerWidth + 8; halt(); rest(place);
      const h = edge - Y + 8, left = straight([small.left + 4, small.top + 4, small.width / w - 1, small.height / h - 1], ms);
      whole(); const mine = (plate = document.createElement('div')); plate.className = 'plate'; plate.style.cssText = `left:-4px;width:${w}px;height:${h}px`;        // 4 px past the screen all round: no hairline of the page is left at its sides
      ground.prepend(plate); ground.dataset.bare = '';
      rode = 0; square = (t) => { const [x, y, a, b] = left(t); return [x - 4, y - 4, w * (1 + a), h * (1 + b)]; };
      play(straight([...from(small.picture), 0], ms), ms, [[ground, down], [picture, put]], { end });       // no bow: so the necklace is inside the dark square all the way
      const way = frames(left, ms, HERE);
      const grows = plate.animate(way.map(([x, y, a, b]) => ({ transform: `translate(${x}px, ${y}px) scale(${1 + a}, ${1 + b})` })), { duration: (way.length - 1) * FRAME, fill: 'backwards' });
      together([...run.all, grows]); grows.finished.then(() => { if (plate === mine) whole(); }, () => {});       // it grows to its end, whatever becomes of the picture on it
    },
    lift(place, seen, { ms = 300, top = 0, head, then = null, end } = {}) {
      const goal = then ? read(then) : ''; halt(); rest(place);
      if (!place) layout = goal, lay(seen.width ? { x: seen.left + X, y: seen.top - seen.edge + Y, w: seen.width, h: seen.height } : null, Y || 1);
      const gap = place ? top + Y - edge : seen.edge, v = seen?.v?.[3] ?? 0, way = [0, gap, 0, gap];
      play(v ? sprung(way, [0, v, 0, v], ms) : straight(way, ms), v ? LONG * ms : ms, [[ground, down], ...opened(place && head)], { since: seen?.at, end: () => { if (!place) rest(then); end?.(); } });
    },
    bring(place, seen, { ms = 420, laid, end } = {}) {
      halt(); whole(); rest(place); laid?.();
      const r = picture.getBoundingClientRect(), k = r.width / box.w;            // the scale is not ours: what is written inside it is seen k times as large
      const gap = [seen.left + seen.width / 2 - r.left - r.width / 2, seen.top + seen.height / 2 - r.top - r.height / 2, seen.width - r.width, seen.edge - ground.getBoundingClientRect().bottom];
      play(seen.v ? sprung(gap, seen.v, ms) : carried(gap, ms), seen.v ? LONG * ms : ms, [[ground, down], [picture, (d) => put(d.map((x) => x / k))]], { since: seen.at, end });
      run.stays = true;
    },
    raise(share) {
      if (!box || (run && !run.raised)) return;
      const s = run ? api.seen() : { left: box.x - scrollX, top: box.y - scrollY, width: box.w, height: box.h }, { x, y, w, h } = base, more = share - 1, ms = more ? 180 : 280; halt(); X = scrollX; Y = scrollY;
      box = { x: x - (w * more) / 2, y: y - (h * more) / 2, w: w * share, h: h * share }; picture.style.transform = put(HERE);
      play(sprung([...from(s), 0], s.v ?? HERE, ms), LONG * ms, [[picture, put]]); run.raised = true;
    },
    again(place, o) {
      if (!place || layout === read(place)) return;
      const s = going() && !run.raised && !run.stays && api.seen();
      if (s) api.carry(place, { ...s, v: s.v ?? HERE }, o); else api.put(place);
    },
    movements: () => run?.all ?? [],
    halt,
  };
  return api;
}

/* A photograph that goes along: from a list to the page that shows it large, or back into the list. It is seen through a window, its frame. The window grows from one frame to
   the other while the picture in it keeps its own proportions, so it is never stretched. It goes straight: an edge that stands on the page's margin before and after stays on it.

   const f = flight()
   f.sees(slot)               the photograph in that element, as it is on the screen now or on its way there. null: there is none, or it is not on the screen
   f.go(shot, slot, { ms })   from there into slot, whose own picture shows as soon as it lands. → (box in the window) => after how many ms it will have left that place for good. undefined: there is no picture in that slot
   f.movements()              as l.movements()
   f.stop()                   it is where it was going, at once */
export function flight() {
  let run = null;
  // The middle of the window, its width and height, the width of the whole picture behind it, and how far the middle of that lies from the window's. own: the element that says how it is cropped there
  const measure = (slot, img, own = img) => {
    const r = slot.getBoundingClientRect(), tall = img.naturalHeight / img.naturalWidth, w = max(r.width, r.height / tall), [px, py] = getComputedStyle(own).objectPosition.split(' ').map((p) => parseFloat(p) / 100);
    return [r.left + r.width / 2 + scrollX, r.top + r.height / 2 + scrollY, r.width, r.height, w, (r.width - w) * (px - 0.5), (r.height - w * tall) * (py - 0.5)];
  };
  const stop = () => { const r = run; run = null; if (r) { delete r.slot.dataset.away; r.all.forEach((a) => a.cancel()); r.el.remove(); } };
  return {
    stop, movements: () => run?.all ?? [],
    sees(slot) {
      const img = slot?.querySelector('img');
      if (!img?.naturalWidth) return null;
      if (run?.slot === slot) {
        const t = run.all[0].currentTime || 0, d = run.at(t), v = run.at(t + 1).map((x, i) => x - d[i]);
        return { img: run.img, crop: run.crop, now: run.goal.map((g, i) => g + d[i]), y: scrollY, ...(moves(v) && { v, at: document.timeline.currentTime }) };
      }
      const now = measure(slot, img), [x, y, , h] = now, top = y - h / 2 - scrollY;
      return min(innerHeight, top + h) - max(0, top) > 0.2 * h && x > scrollX && x < scrollX + innerWidth ? { img, crop: getComputedStyle(img).objectPosition, now, y: scrollY } : null;
    },
    go(shot, slot, { ms = 360 } = {}) {
      stop();
      const own = slot.querySelector('img'), tall = shot.img.naturalHeight / shot.img.naturalWidth; if (!own) return;      // an entry without a photograph
      const el = document.createElement('div'), img = shot.img.cloneNode();
      // The page stands ready with one photograph. Another one that is brought there brings its crop along; the same one ends in the crop it has there, as after a fresh load
      if (own.src !== shot.img.src) { own.src = shot.img.src; own.style.objectPosition = shot.crop; }
      own.loading = 'eager';
      const goal = measure(slot, shot.img, own), [, , W, H, P] = goal, gap = shot.now.map((n, i) => n - goal[i] + (i === 1 ? scrollY - shot.y : 0));      // from where it was on the screen, not in the old page
      const at = shot.v ? sprung(gap, shot.v, ms) : straight(gap, ms), way = frames(at, shot.v ? LONG * ms : ms, gap.map(() => 0)).map((d) => goal.map((g, i) => g + d[i])), time = { duration: (way.length - 1) * FRAME, fill: 'both' };
      const outer = way.map(([x, y, w, h]) => ({ transform: `translate(${x - w / 2}px, ${y - h / 2}px) scale(${w / W}, ${h / H})` }));
      const inner = way.map(([, , w, h, p, ox, oy]) => ({ transform: `translate(${((ox + (w - p) / 2) * W) / w}px, ${((oy + (h - p * tall) / 2) * H) / h}px) scale(${((p / P) * W) / w}, ${((p / P) * H) / h})` }));
      // It stands at its beginning also without the movement: otherwise it would lie in the corner of the page for as long as that is not in effect (seen once, for one frame, on a machine that was very busy)
      el.className = 'flight'; el.style.cssText = `width:${W}px;height:${H}px;transform:${outer[0].transform}`;
      img.style.cssText = `width:${P}px;height:${P * tall}px;transform:${inner[0].transform}`; Object.assign(img, { loading: 'eager', decoding: 'sync', alt: '' });
      el.append(img); document.body.append(el); slot.dataset.away = '';
      const all = [el.animate(outer, time), img.animate(inner, time)], mine = (run = { at, goal, slot, el, img, all, crop: getComputedStyle(own).objectPosition });      // crop: the flying copy itself has none, and once it is taken away it cannot be asked
      if (shot.at != null) for (const a of all) a.startTime = shot.at; else together(all);
      all[0].finished.then(() => own.decode()).catch(() => {}).then(() => { if (run === mine) stop(); });
      const X = scrollX, Y = scrollY;
      return (r) => FRAME * (way.findLastIndex(([x, y, w, h]) => abs(x - X - r.left - r.width / 2) < (w + r.width) / 2 && abs(y - Y - r.top - r.height / 2) < (h + r.height) / 2) + 1);
    },
  };
}
