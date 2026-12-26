// The menu, the enquiry sheet, and what every sheet of this site has in common. The picture viewer (viewer.js) uses the same tools.
//
// A sheet is a few numbers and one function that draws it from them. A finger sets the numbers, a run moves them. Because everything on the
// sheet is drawn from the same numbers, nothing on it can drift apart, and a run can be caught, turned round or left at any moment.
import { together } from './layer.js';

export const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
// All text made larger by the visitor alone: a word that is now wider than its column is set as large as it fits (--fit in the styles). Otherwise there is nothing to do.
export const fits = (el, cells = [el]) => {
  if (!el) return;
  el.style.removeProperty('--fit');
  const share = Math.min(...cells.map((c) => (c.scrollWidth > c.clientWidth + 1 ? c.clientWidth / c.scrollWidth : 1)));
  if (share < 1) el.style.setProperty('--fit', share);
};
// The sheets stand below the script in the page.
export const ready = (f) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', f) : f());

/* ---- Movement ---- */

// y of a CSS curve at x, by halving: 20 steps are exact to a thousandth of a pixel.
const curve = (x1, y1, x2, y2) => (x) => {
  const at = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const t = (lo + hi) / 2; if (at(t, x1, x2) < x) lo = t; else hi = t; }
  return at(lo, y1, y2);
};
export const hand = curve(0.35, 0.06, 0.39, 1);                                 // things carried and put down
const drawn = curve(0.23, 1, 0.32, 1), slid = curve(0.32, 0.72, 0, 1);          // the menu; the enquiry sheet
export const even = (t) => t;                                                   // fades

/* Numbers that move, and everything that is drawn from them.
     const m = mover([0], draw, [0.0005])   where they start, how things look at them, and how near counts as arrived
     draw(v)       → [[element, { transform, opacity }], ...]
     m.now()       → [where, how fast per ms], also in the middle of a run
     m.goal()      → where it is going, or is
     m.set(v)      be there now: the finger
     m.run(goal, { ms, ease, wait, speed, pace })
                   from rest it takes `ms` (one for all or one for each) on the curve `ease`. Already moving, or let go of by a finger at `speed`, it carries on from where it is
                   at the speed it has, on a spring that comes in without swinging past (`pace` 0.016: nine tenths after 0.24 s; one for all or one for each).
                   → promise: true when it got there, false when something else came first */
export function mover(v, draw, near) {
  let run = null;
  const paint = (at) => { for (const [el, look] of draw(at)) Object.assign(el.style, look); };
  const stop = () => { run?.parts.forEach((a) => a.cancel()); run = null; };
  const m = {
    busy: () => !!run && run.parts[0].playState !== 'finished',
    now() {
      if (!m.busy()) return [v, v.map(() => 0)];
      const t = (run.parts[0].currentTime ?? 0) - run.wait, here = run.path(Math.max(0, t)), next = t < 0 ? here : run.path(t + 1);
      return [here, here.map((x, i) => next[i] - x)];
    },
    goal: () => v,
    set(at) { stop(); v = at; paint(v); },
    run(goal, { ms = 300, ease = hand, wait = 0, speed, pace = 0.016 } = {}) {
      const [from, going] = m.now();
      const each = [ms].flat();
      let path = (t) => from.map((x, i) => x + (goal[i] - x) * ease(Math.min(1, t / (each[i] ?? each[0]))));
      ms = Math.max(...each);
      const on = !!speed || going.some(Boolean);
      if (on) {
        const springs = from.map((x, i) => {
          const d = x - goal[i], u = (speed ?? going)[i], slow = pace[i] ?? pace, k = d ? Math.max(slow, -u / d) : slow;     // quick enough not to run past its goal
          return (t) => goal[i] + (d + (u + k * d) * t) * Math.exp(-k * t);
        });
        path = (t) => springs.map((s) => s(t));
        for (ms = 50; ms < 2500 && path(ms).some((x, i) => Math.abs(x - goal[i]) > near[i]);) ms += 10;
      }
      const steps = Math.ceil(ms / (1000 / 60)), looks = new Map();
      for (let i = 0; i <= steps; i++) for (const [el, look] of draw(i < steps ? path((i / steps) * ms) : goal)) looks.has(el) ? looks.get(el).push(look) : looks.set(el, [look]);
      m.set(goal);                                                              // where it ends is where it is. The run is only laid over it
      const mine = (run = { path, wait, parts: [...looks].map(([el, frames]) => el.animate(frames, { duration: ms, delay: wait, fill: 'backwards' })) });
      if (on) for (const a of mine.parts) a.startTime = document.timeline.currentTime; else together(mine.parts);        // from rest it begins when its first frame is ready; what moves already does not stand still for a frame
      return mine.parts[0].finished.then(() => run === mine && !(run = null), () => false);
    },
  };
  paint(v);
  return m;
}

// How fast a finger goes, in px per ms: how far it is from where it was 80 ms ago. A finger that has come to rest has no speed.
export function trail() {
  const seen = [];
  return {
    add: (e) => seen.push([e.timeStamp, e.clientX, e.clientY]),
    speed(t) {
      const a = seen.findLast((s) => t - s[0] >= 80) ?? seen[0], b = seen.at(-1);
      return a ? [1, 2].map((i) => (b[i] - a[i]) / Math.max(1, t - a[0])) : [0, 0];
    },
  };
}

/* ---- The second half of a double tap ----
   Many people tap or click everything twice. The second time the finger is at the same place, but what it touched may be gone: the page has changed, a sheet has come or left.
   Whatever lies there instead is not meant, for half a second. Everything that puts something else under a finger calls gone(). A button that is still there hears both taps. test/twice.mjs */
let tap = null, was = null, again = null;               // the last tap; the one that has changed what lies under it; the finger that is down now, if it only repeats that one
const on = (e) => e.target.closest?.('a, button, dialog, [data-page]') ?? e.target;
const other = (e, ms) => !!was && e.timeStamp - was.t < ms && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 24 && on(e) !== was.on;
export const gone = () => (was = tap);
addEventListener('pointerdown', (e) => { again = other(e, 500) ? e : null; if (again) e.stopImmediatePropagation(); else tap = { on: on(e) }; }, true);
// It moves: then it is no tap, and what lies there gets it after all, from the beginning. A photograph can be drawn away while it still opens
addEventListener('pointermove', (e) => {
  if (e.pointerId !== again?.pointerId || !e.buttons || Math.hypot(e.clientX - again.clientX, e.clientY - again.clientY) < 8) return;
  const { target } = again, down = new PointerEvent('pointerdown', again);
  again = was = null;
  target.dispatchEvent(down);
}, true);
addEventListener('pointerup', (e) => { if (!again && tap) Object.assign(tap, { x: e.clientX, y: e.clientY, t: e.timeStamp }); }, true);
// The click is judged once more: while the finger was down, a leaving sheet may have uncovered something else. A click without detail comes from the keyboard
for (const type of ['mousedown', 'click']) addEventListener(type, (e) => { if (e.detail && (again ? e.timeStamp - was.t < 1500 : other(e, 800))) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

/* ---- What a sheet is ---- */

// How the next change is to go. Nothing moves for the keyboard. People who ask for less motion get a short fade between two finished states.
let keys = false;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
addEventListener('keydown', () => (keys = true), true);
addEventListener('pointerdown', () => (keys = false), true);
export const how = () => (keys ? 'cut' : calm.matches ? 'fade' : 'move');

/* d: the <dialog>. m: its mover. away, home: the numbers at both ends. settled(home): it has come to rest there.
   A sheet that leaves is closed at once as far as the browser is concerned: the page behind it can be read, scrolled and touched while it goes.
   [data-leaving] keeps it on the screen until it is gone. */
export function sheet(d, m, { away = [0], home = [1], modal = true, settled = () => {} } = {}) {
  const veil = mover([1], ([o]) => [[d, { opacity: o }]], [0.01]);              // only for people who ask for less motion
  const rest = (in_) => { settled(in_); if (!in_) d.removeAttribute('data-leaving'); m.set(in_ ? home : away); veil.set([1]); };
  const go = (in_, run, by) => {
    if (by === 'cut') return rest(in_);
    if (by === 'move') veil.set([1]); else m.set(home);
    (by === 'move' ? m.run(in_ ? home : away, run) : veil.run([+in_], { ms: 150, ease: even })).then((there) => there && rest(in_));
  };
  const s = {
    m,
    open(run) {
      gone();
      if (!d.open && !d.hasAttribute('data-leaving') && how() === 'fade') veil.set([0]);
      d.removeAttribute('data-leaving');
      if (!d.open) modal ? d.showModal() : (d.open = true);
      go(true, run, how());
    },
    close(run, by = how()) {
      gone();
      if (by !== 'cut') d.dataset.leaving = '';
      if (d.open) d.close();
      go(false, run, by);
    },
  };
  d.addEventListener('cancel', (e) => e.target === d && sheets[d.id].close());                  // Escape, or Back on Android
  d.addEventListener('close', () => !d.open && !d.hasAttribute('data-leaving') && rest(false)); // somebody else closed it
  return s;
}

// By the id of the dialog: { open(opener), close() }. Any [data-open="id"] opens one, any [data-close] inside closes it.
// The menu's button opens and closes in turn. Clicks on it less than a third of a second apart are one, no change of mind: or somebody who taps everything twice would never get the menu open.
export const sheets = {};
let pushed = null, when = 0;
document.addEventListener('click', (e) => {
  const opener = e.target.closest('[data-open]'), closer = e.target.closest('[data-close]');
  if (opener) {
    const same = e.detail && opener === pushed && e.timeStamp - when < 350;
    pushed = opener; when = e.timeStamp;
    if (!same) sheets[opener.dataset.open]?.open(opener);
  } else if (closer) sheets[closer.closest('dialog')?.id]?.close();
});

/* ---- The menu ---- */

ready(() => {
  const menu = $('#menu'), button = $('[data-open="menu"]');
  if (!menu || !button) return;
  const inner = $('.menu-sheet', menu), wide = matchMedia('(min-width: 900px)');
  let chosen = null, carried = [], lent = [], above = [], pale = 0;      // the link that was chosen; the words on their way to the heading; what they stand in for; the entries they pass over; how far down the gold edge is when it has gone out
  // p: how far the sheet is down. u: where the chosen name is, 1 its entry, 0 the heading.
  const m = mover([0, 0], ([p, u]) => [
    [$('.menu-window', menu), { transform: `translateY(${(100 * p - 100).toFixed(4)}%)` }],
    [inner, { transform: `translateY(${(100 - 100 * p).toFixed(4)}%)` }],                       // as far the other way: the entries stand still and are uncovered
    [$('.menu-edge', menu), { opacity: carried.length ? Math.min(1, Math.max(0, ((p - pale) * innerHeight) / 40)).toFixed(3) : 1 }],      // it goes out over its last 40 px before the new heading, which would cut it in two
    ...carried.map((w) => [w.el, { transform: w.at(u) }]),
  ], [0.0004, 0.0004]);
  const others = mover([1], ([o]) => above.map((el) => [el, { opacity: o }]), [0.01]);
  const putDown = () => {
    carried.splice(0).forEach((w) => w.el.remove());
    lent.splice(0).forEach((el) => (el.style.opacity = ''));
  };
  /* What the sheet uncovers should not be an empty plate. So the photographs a page shows first are fetched before it is asked for: one of each page when the
     menu has come to rest, the others when a finger, the mouse or the keyboard is on its name. A finger is there some 80 ms before its tap is one: time to unpack them too. */
  const picturesOf = (a) => $$(`[data-page="${a.dataset.nav}"] .slot img`);
  const oneOfEach = () => { for (const a of $$('[data-nav]', menu)) { const [i] = picturesOf(a); if (i && !i.closest('[data-stage]')) i.loading = 'eager'; } };      // the stages lie further down
  const ahead = (e) => { const a = e.target.closest('[data-nav]'); if (a) for (const i of picturesOf(a).slice(0, 3)) { i.loading = 'eager'; i.decode().catch(() => {}); } };
  menu.addEventListener('pointerover', ahead);
  menu.addEventListener('focusin', ahead);

  const s = sheet(menu, m, { away: [0, 0], home: [1, 1], modal: false, settled(in_) {
    if (!in_) { inner.scrollTop = 0; say(false); }
    else if (!navigator.connection?.saveData) oneOfEach();
    putDown();
    others.set([1]); above = [];
  } });

  // Down: the button says Close and the page behind cannot be reached. From the moment it starts to leave, the other way round.
  let back = null;                                      // Back on Android closes what is on top. The browser sees to that for modal dialogs; here it has to be asked
  const say = (down) => {
    if (!down) { back?.destroy(); back = null; }
    button.firstChild.textContent = down ? 'Close' : 'Menu';
    button.setAttribute('aria-expanded', down);
    for (const el of document.body.children) if (el !== menu && !el.contains(button)) el.inert = down;
  };
  button.removeAttribute('aria-haspopup');
  button.setAttribute('aria-controls', 'menu');
  say(false);
  const fit = () => (menu.style.top = button.closest('header').getBoundingClientRect().bottom + 'px');
  addEventListener('resize', fit);
  wide.addEventListener('change', () => menu.open && say(true));                 // turned while the menu is down: the bar at the foot is behind it, in the header it is not. main.js has just put it where it belongs

  const close = (run, h1) => {
    say(false);
    s.close({ ms: 220, ease: drawn, ...run });
    // The keyboard and a screen reader go on from the heading of the new page, as after any other link (router.js), or else from the button. A finger needs no ring for that: [data-quiet]
    if (h1) { h1.tabIndex = -1; h1.toggleAttribute('data-quiet', !keys); h1.focus({ preventScroll: true }); }
    else if (keys && (document.activeElement === document.body || menu.contains(document.activeElement))) button.focus();
  };
  sheets.menu = {
    close,
    open() {
      if (menu.open) return close();
      fit();
      for (const a of $$('[data-nav]', menu)) a.toggleAttribute('data-here', a.dataset.nav === view());        // [aria-current] is the router's, and changes while the sheet still stands
      say(true);
      s.open({ ms: 300, ease: drawn, pace: [0.016, 0.03] });
      fits($('.menu-names', menu), $$('.menu-names li', menu));
      if (carried.length) {                                                     // asked for again while the name was on its way: it is back first, then the others come
        const { color } = getComputedStyle(lent[0]);
        carried.forEach((w) => (w.el.style.color = color));
        others.run([1], { ms: 140, ease: even, wait: 150 });
      }
      if (window.CloseWatcher) (back = new CloseWatcher()).onclose = () => menu.open && close();
    },
  };
  addEventListener('keydown', (e) => e.key === 'Escape' && menu.open && close());

  /* Choosing. The router hears of the same click right after this: it changes the page and closes every open dialog. [data-leaving] keeps the sheet standing
     meanwhile, so the old page is not seen again: it goes up only when the new page is in its place under it. */
  const view = () => document.documentElement.dataset.view;
  menu.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#/"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    if (a.dataset.nav === view()) { scrollTo(0, 0); return close(); }           // it is that page already: no change will come
    chosen = a;
    menu.dataset.leaving = '';
  });
  // The router announces the page before it has scrolled and before the necklace is put in place. Both are done when this task ends.
  addEventListener('page', () => queueMicrotask(() => {
    if (!chosen) { putDown(); return void (menu.open && close()); }             // the browser's own Back, with the menu down or on its way up
    const name = $('.name', chosen), h1 = $('[data-page]:not([hidden]) h1');
    chosen = null;
    // What it uncovers is a finished page: anything that has just begun to move there is where it was going.
    for (const a of document.getAnimations()) if (!menu.contains(a.effect?.target) && isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
    const far = how() === 'move' && name && h1 ? carry(name, h1) : 0;
    if (far) {                                                                  // the name passes over what stands above it: that goes out. What is below stays where it is until the edge takes it, or there would be nothing on the screen but one line of type
      const low = name.closest('li').getBoundingClientRect().bottom;
      above = $$('.menu-first, .menu-names li', menu).filter((el) => el.getBoundingClientRect().top < low);
      others.run([0], { ms: 70, ease: even });
    }
    close(far ? { ms: [1, 0.76].map((share) => share * (260 + 0.15 * far)), ease: hand, wait: 40 } : {}, h1);     // the name is there before the edge passes behind it
  }));

  // The chosen name becomes the heading of the page. Word by word, because a long heading stands on two lines. → how far it has to go, 0: it can't
  function carry(name, h1) {
    putDown();                                                                  // another name may still be on its way: its words are taken away, and its heading and its entry can be seen again
    const from = wordsIn(name), to = wordsIn(h1), text = (words) => words.map((w) => w.text).join(' ');
    if (text(from) !== text(to) || to[0].top < 0) return 0;
    const css = getComputedStyle(h1), u0 = m.now()[0][1];
    carried = to.map(({ text }) => {
      const el = document.createElement('span');
      el.className = 'menu-word';
      el.textContent = text;
      for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'color']) el.style[k] = css[k];
      menu.append(el);
      return { el };
    });
    const first = from[0].top - to[0].top, across = Math.abs(from[0].left - to[0].left);      // across: from the second column of a wide screen
    const own = carried.map(({ el }) => [wordsIn(el)[0], el.getBoundingClientRect()]);
    carried.forEach((w, i) => {
      const a = from[i], b = to[i], [is, box] = own[i], down = b.top - to[0].top;
      // It is set as the heading is and stands on the heading's own pixels, fractions included. The run begins with it moved and scaled down to its entry.
      const x = Math.floor(b.left - is.left), y = Math.floor(b.top - is.top), fx = b.left - is.left - x, fy = b.top - is.top - y;
      Object.assign(w.el.style, { left: x + 'px', top: y + 'px', padding: `${fy}px 0 0 ${fx}px`, transformOrigin: `${is.left - box.left + fx}px ${is.top - box.top + fy}px` });
      w.at = (now) => {
        const u = Math.min(1, now / u0), x = down > 4 ? 1 - (1 - u) ** 2 : u;     // a word for the second line sinks first, then goes left under the first
        const lift = 0.36 * across * u * (1 - u);                                 // carried across it is lifted over the straight line, by a tenth of the way, and set down from above
        return `translate(${((a.left - b.left) * x).toFixed(2)}px, ${(first * u - down * u * u - lift).toFixed(2)}px) scale(${(1 + (a.width / b.width - 1) * u).toFixed(5)}, ${(1 + (a.height / b.height - 1) * u).toFixed(5)})`;
      };
    });
    pale = (h1.getBoundingClientRect().bottom + 8 - menu.offsetTop) / $('.menu-window', menu).offsetHeight;
    lent = [name, h1];
    lent.forEach((el) => (el.style.opacity = 0));                               // not hidden: the heading has the focus, and can be read out
    return Math.max(1, Math.hypot(first, across));
  }
});

// Where every word of a text stands, in px of the window.
function wordsIn(el) {
  const found = [], r = document.createRange(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) for (const w of walk.currentNode.data.matchAll(/\S+/g)) {
    r.setStart(walk.currentNode, w.index);
    r.setEnd(walk.currentNode, w.index + w[0].length);
    const { left, top, width, height } = r.getBoundingClientRect();
    found.push({ text: w[0], left, top, width, height });
  }
  return found;
}

/* ---- The enquiry sheet: from below on a phone, from the side on a wide screen ---- */

ready(() => {
  const d = $('#enquire');
  if (!d) return;
  const panel = $('.sheet', d), form = $('form', d), side = matchMedia('(min-width: 900px)');
  const s = sheet(d, mover([0], ([p]) => [
    [panel, { transform: `translate${side.matches ? 'X' : 'Y'}(${(100 - 100 * p).toFixed(4)}%)` }],
    [$('.scrim', d), { opacity: Math.max(0, Math.min(1, p)).toFixed(4) }],
  ], [0.0005]), { settled(in_) {
    if (in_) return;
    panel.scrollTop = 0;
    if ('sent' in d.dataset) { delete d.dataset.sent; form.reset(); }
  } });
  sheets.enquire = {
    close: (run) => s.close({ ms: 280, ease: slid, ...run }),
    open(opener) {
      if ($('#menu')?.open) sheets.menu.close();
      const about = $('[data-context-out]', d);
      about.textContent = opener.dataset.context || about.dataset.default;
      s.open({ ms: 420, ease: slid });
      if (keys) form.elements[0].focus();
    },
  };
  addEventListener('page', () => d.open && sheets.enquire.close());             // the browser's own Back has changed the page under it
  form.addEventListener('submit', (e) => {
    e.preventDefault();                                                         // the preview sends nothing
    $('[data-sent-name]', d).textContent = form.elements.name.value.trim();
    d.dataset.sent = ''; gone();
    $('.thanks', d).focus({ preventScroll: true });                              // puts the on-screen keyboard away, and a screen reader reads on from here
  });

  /* The finger. By its head the sheet can always be taken; by its words only downwards, and only when they are at their beginning, or the finger scrolls them.
     A second finger changes nothing. */
  let g = null, held = false;                                                   // held: the last touch was for the sheet, not for what is on it
  panel.addEventListener('pointerdown', (e) => {
    if ((g && !e.isPrimary) || side.matches || e.button) return;
    held = false;
    const caught = s.m.busy(), head = !!e.target.closest('.sheet-head');
    if (!caught && !head && (e.pointerType === 'mouse' || panel.scrollTop > 0 || e.target === document.activeElement)) return;
    if (caught) s.m.set(s.m.now()[0]);                                          // a moving sheet stops under the finger
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, p: s.m.now()[0][0], high: panel.offsetHeight, head, caught, mine: caught, moved: false, trail: trail() };
    g.trail.add(e);
  });
  panel.addEventListener('pointermove', (e) => {
    if (e.pointerId !== g?.id) return;
    g.trail.add(e);
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 6) return;
    if (!g.mine && (Math.abs(dx) > Math.abs(dy) || (!g.head && dy < 0))) return void (g = null);
    if (!g.moved) { g.moved = g.mine = true; g.y = e.clientY; panel.setPointerCapture(g.id); return; }     // from here on it lies under the finger
    const down = (1 - g.p) * g.high + dy;
    s.m.set([1 - (down > 0 ? down : -g.high * (1 - 1 / (1 - (0.55 * down) / g.high))) / g.high]);        // upwards it gives a little, less and less
  });
  // The browser may not start to scroll with a finger that holds the sheet, or is about to.
  panel.addEventListener('touchmove', (e) => { if (g && e.cancelable && (g.mine || e.touches[0].clientY > g.y)) e.preventDefault(); }, { passive: false });
  const lift = (e) => {
    if (e.pointerId !== g?.id) return;
    const { mine, moved, high, trail, y } = g, up = e.type === 'pointerup', v = up ? trail.speed(e.timeStamp)[1] : 0;
    g = null;
    if (!(held = mine)) return;
    // Thrown down, or drawn down by three tenths and let go. Or its Close was tapped while it was still on its way in
    const leave = moved ? v > 0.2 || (v > -0.2 && e.clientY > y && s.m.now()[0][0] < 0.7) : up && !!e.target.closest('[data-close]');
    s[leave ? 'close' : 'open']({ speed: [-v / high], pace: leave ? 0.028 : 0.016 });
  };
  panel.addEventListener('pointerup', lift);
  panel.addEventListener('pointercancel', lift);
  panel.addEventListener('click', (e) => { if (held) { e.preventDefault(); e.stopPropagation(); held = false; } }, true);
});
