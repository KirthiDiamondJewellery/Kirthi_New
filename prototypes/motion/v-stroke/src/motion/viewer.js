// The gallery, and the photograph taken in the hand: it grows from its place on the page and is put back into it.
// It comes after the first paint, in a file of its own (later.js), and is handed the tools of the sheets that are there already: everything sheets.js exports.

const MOST = 4, NEAR = 2.5;                     // the files bear no more than four times; a double tap goes to two and a half
const AWAY = [0, 0, 0, 1, 0], HOME = [1, 0, 0, 1, 0];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, u) => a + (b - a) * u;
const between = (a, b, u, lift) => ({ x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) - lift, w: mix(a.w, b.w, u), h: mix(a.h, b.h, u) });
const give = (x, of) => Math.sign(x) * of * (1 - 1 / ((0.55 * Math.abs(x)) / of + 1));                  // past an edge it gives less and less

export function viewer({ $, $$, mover, sheet, sheets, trail, how, hand }) {
  for (const g of $$('.gallery')) {
    const track = $('.gallery-track', g), count = $('[data-count]', g), all = $$('.slot', track);
    if (count) track.addEventListener('scroll', () => {
      const n = String(Math.round(track.scrollLeft / track.clientWidth) + 1).padStart(2, '0');
      if (count.textContent !== n) count.textContent = n;
    }, { passive: true });
    if (count) for (const [way, name] of [[-1, 'Previous photograph'], [1, 'Next photograph']]) {      // a mouse cannot swipe
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'gallery-step', textContent: way < 0 ? '\u2190' : '\u2192' });
      b.setAttribute('aria-label', name);
      b.addEventListener('click', () => track.scrollBy({ left: way * track.clientWidth, behavior: how() === 'move' ? 'smooth' : 'auto' }));
      $('.gallery-meta', g).append(b);
    }
    all.forEach((slot, i) => {
      slot.tabIndex = 0;
      slot.setAttribute('role', 'button');
      slot.setAttribute('aria-label', 'Open ' + (slot.dataset.label || `photograph ${i + 1} of ${all.length}`));
      slot.addEventListener('click', () => sheets.viewer?.open(slot));
      slot.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), sheets.viewer?.open(slot)));
    });
  }

  const d = $('#viewer');
  if (!d) return;
  const ground = $('.viewer-ground', d), frame = $('.viewer-window', d), picture = $('.viewer-picture', d), top = $('.viewer-head', d), foot = $('.viewer-foot', d), zoom = $('.viewer-zoom', d);
  let slot = null, W = 1, H = 1;                // the photograph's place on the page; the screen
  const lend = (away) => { const shot = slot && $('img', slot); if (shot) shot.style.visibility = away ? 'hidden' : ''; };     // while it travels it is not in two places: its own stays empty
  let S, I, F;                                  // boxes on the screen: what is seen of it in its place; the whole of it, as it lies there; the whole of it here
  S = I = F = { x: 0, y: 0, w: 1, h: 1 };

  /* Five numbers: q, 0 in its place on the page and 1 here; x and y, how far its corner lies from where it stands when it is seen whole; z, how many
     times larger; pull, how far the whole viewer has been drawn down.
     The dark is a plain rectangle that opens from the photograph to the edges of the screen, so it never fades. The photograph lies in a window: on the page
     it is cut to 4:5, and the window opens to the whole of it while the picture keeps its proportions. */
  const m = mover(AWAY, ([q, x, y, z, pull]) => {
    const lift = 0.36 * Math.abs(F.x + F.w / 2 - S.x - S.w / 2) * q * (1 - q);                              // on a wide screen it goes sideways: taken up and set down, a tenth of the way over the straight line
    const here = { x: F.x + x, y: F.y + y + pull, w: F.w * z, h: F.h * z };
    const all = between(I, here, q, lift), seen = between(S, here, q, lift), dark = between(S, { x: 0, y: pull, w: W, h: H }, q, lift);
    dark.h += lift;                                                                                         // its lower edge keeps covering the empty place
    const open = (1 - q) * Math.max(S.x, S.y, W - S.x - S.w, H - S.y - S.h);                                // px of the page not yet covered by the dark, on its widest side
    const words = { opacity: clamp(1 - open / 8, 0, 1).toFixed(3), transform: `translateY(${pull.toFixed(2)}px)` };
    return [
      [ground, { transform: `translate(${dark.x.toFixed(2)}px, ${dark.y.toFixed(2)}px) scale(${(dark.w / W).toFixed(5)}, ${(dark.h / H).toFixed(5)})` }],
      [frame, { transform: `translate(${(seen.x - F.x).toFixed(2)}px, ${(seen.y - F.y).toFixed(2)}px) scale(${(seen.w / F.w).toFixed(5)}, ${(seen.h / F.h).toFixed(5)})` }],
      [picture, { transform: `translate(${(((all.x - seen.x) * F.w) / seen.w).toFixed(2)}px, ${(((all.y - seen.y) * F.h) / seen.h).toFixed(2)}px) scale(${(all.w / seen.w).toFixed(5)}, ${(all.h / seen.h).toFixed(5)})` }],
      [top, words], [foot, words],
    ];
  }, [0.0006, 0.3, 0.3, 0.001, 0.3]);

  function measure() {
    const r = slot.getBoundingClientRect(), shot = $('img', slot), track = slot.parentElement.getBoundingClientRect(), dock = $('.dock')?.getBoundingClientRect();
    W = innerWidth; H = innerHeight;
    // What the header, the bottom bar and the gallery's own edges leave of it.
    const x0 = Math.max(r.left, track.left), x1 = Math.min(r.right, track.right), y0 = Math.max(r.top, $('header').getBoundingClientRect().bottom), y1 = Math.min(r.bottom, dock?.top > H / 2 ? dock.top : H);
    S = x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: r.left, y: r.top, w: r.width, h: r.height };
    I = { x: r.left, y: r.top, w: r.width, h: r.height };
    if (shot) {
      const k = Math.max(r.width / shot.naturalWidth, r.height / shot.naturalHeight), w = shot.naturalWidth * k, h = shot.naturalHeight * k, [px, py] = getComputedStyle(shot).objectPosition.split(' ').map((p) => parseFloat(p) / 100);
      I = { x: r.left + (r.width - w) * px, y: r.top + (r.height - h) * py, w, h };
    }
    // On whole pixels: the browser rounds a box before it scales it, and the photograph would come back to its place up to a pixel beside it.
    const t = top.offsetHeight, room = H - t - foot.offsetHeight, k = Math.min(W / I.w, room / I.h), w = Math.round(I.w * k), h = Math.round(I.h * k);
    F = { x: Math.round((W - w) / 2), y: Math.round(t + (room - h) / 2), w, h };
    Object.assign(frame.style, { left: F.x + 'px', top: F.y + 'px', width: F.w + 'px', height: F.h + 'px' });
  }

  const s = sheet(d, m, { away: AWAY, home: HOME, settled(here) {
    if (here) { tell(); if (on.size) hold(); return; }                          // a finger that came down on the way here has it from now on
    lend(false);
    picture.replaceChildren();
    on.clear(); grip = null;
  } });
  const tell = () => { const n = Math.round(m.goal()[3] * 100) + '%'; if (zoom.textContent !== n) { zoom.textContent = n; zoom.ariaLabel = 'Zoom, now ' + n; } };
  sheets.viewer = {
    open(el) {
      if (d.open) return;
      if (slot !== el || !d.hasAttribute('data-leaving')) {
        lend(false);
        slot = el;
        const shot = $('img', slot)?.cloneNode();
        if (shot) { shot.removeAttribute('style'); Object.assign(shot, { loading: 'eager', decoding: 'sync' }); }
        picture.replaceChildren(...(shot ? [shot] : []));
        picture.style.background = getComputedStyle(slot).backgroundColor;
        $('.viewer-label', d).textContent = slot.dataset.label || '';
        d.dataset.leaving = '';                                                 // laid out, so that it can be measured
        measure();
        d.removeAttribute('data-leaving');
        m.set(AWAY);
      }
      lend(how() === 'move');
      s.open({ ms: 340, ease: hand });
      if (how() === 'cut') $('[data-close]', d).focus();
    },
    close(run) { measure(); lend(how() === 'move'); s.close({ ms: 270, ease: hand, ...run }); },
  };
  addEventListener('page', () => s.close({}, 'cut'));                           // the browser's own Back: the place it would go back to is not there any more
  addEventListener('resize', () => { if (d.open) { measure(); m.set(HOME); tell(); } });

  /* ---- Fingers, mouse, wheel, keys ---- */

  const on = new Map();                         // every finger that is on it
  let grip = null, tapped = null;               // how it lay when the number of fingers last changed; the last tap
  const about = (z, [px, py], [, x, y, z0] = m.goal()) => [1, px - ((px - F.x - x) * z) / z0 - F.x, py - ((py - F.y - y) * z) / z0 - F.y, z, 0];     // z times, and the point stays under the finger
  // The nearest place where it may stay: no edge comes further in than the screen's, and what is smaller stands in the middle.
  const within = ([, x, y, z]) => {
    const w = F.w * z, h = F.h * z, t = top.offsetHeight, b = H - foot.offsetHeight;
    return [1, w > W ? clamp(x, W - w - F.x, -F.x) : (F.w - w) / 2, h > b - t ? clamp(y, b - h - F.y, t - F.y) : (F.h - h) / 2, z, 0];
  };
  const zoomTo = (z, point, run = { ms: 300 }) => { const goal = within(about(clamp(z, 1, MOST), point)); how() === 'move' ? m.run(goal, run) : m.set(goal); tell(); };
  const hold = () => {
    const f = [...on.values()], mid = [0, 1].map((i) => f.reduce((sum, p) => sum + p[i], 0) / f.length);
    grip = { v: m.now()[0], mid, apart: f.length > 1 ? Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1]) : 0, trail: trail(), moved: grip?.moved };
    m.set(grip.v);                              // whatever was moving stops under the finger
  };

  d.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || e.button || on.size > 1) return;
    if (d.hasAttribute('data-leaving')) return s.open({});                      // touched on its way back: it turns round
    on.set(e.pointerId, [e.clientX, e.clientY]);
    d.setPointerCapture(e.pointerId);
    if (on.size === 1) grip = null;
    if (m.now()[0][0] === 1) hold();
    if (on.size === 1 && grip) Object.assign(grip, { moved: false, at: e.timeStamp });
  });
  d.addEventListener('pointermove', (e) => {
    if (!on.has(e.pointerId)) return;
    on.set(e.pointerId, [e.clientX, e.clientY]);
    if (!grip) {                                                                // it came down while the picture was still on its way: from the moment that is there, it has it
      if (m.now()[0][0] < 1) return;
      hold(); grip.at = 0;
    }
    grip.trail.add(e);
    const f = [...on.values()], mid = [0, 1].map((i) => f.reduce((sum, p) => sum + p[i], 0) / f.length), dx = mid[0] - grip.mid[0], dy = mid[1] - grip.mid[1];
    if (!grip.moved && !grip.apart && Math.hypot(dx, dy) < 6) return;
    if (!grip.moved) { grip.moved = true; if (!grip.apart) return hold(); }     // from here on it lies under the finger
    const [, x, y, z0, pull] = grip.v;
    if (!grip.apart && z0 <= 1.001) return m.set([1, 0, dy + pull < 0 ? give(dy + pull, H) : 0, 1, Math.max(0, dy + pull)]);      // seen whole: it can only be drawn down
    let z = grip.apart ? (z0 * Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1])) / grip.apart : z0;
    z = z < 1 ? 1 - (1 - z) * 0.4 : z > MOST ? MOST * (z / MOST) ** 0.3 : z;
    const free = about(z, grip.mid, [1, x, y, z0]), ok = within([1, free[1] + dx, free[2] + dy, z]);
    m.set([1, ok[1] + give(free[1] + dx - ok[1], W), ok[2] + give(free[2] + dy - ok[2], H), z, 0]);
    tell();
  });
  const lift = (e) => {
    if (!on.delete(e.pointerId) || !grip) return;
    if (on.size) return hold();                                                 // one of two fingers has gone: the other has it, as it lies now
    const { moved, trail, mid, at } = grip, [vx, vy] = e.type === 'pointerup' ? trail.speed(e.timeStamp) : [0, 0], [, x, y, z, pull] = m.now()[0];
    grip = null;
    if (!moved) {
      if (e.type !== 'pointerup' || e.timeStamp - at > 300) return;
      const twice = tapped && e.timeStamp - tapped.t < 320 && Math.hypot(mid[0] - tapped.at[0], mid[1] - tapped.at[1]) < 30;
      tapped = twice ? null : { t: e.timeStamp, at: mid };
      if (twice) return zoomTo(z > 1.05 ? 1 : NEAR, mid);
      if (mid[0] < F.x + x || mid[0] > F.x + x + F.w * z || mid[1] < F.y + y || mid[1] > F.y + y + F.h * z) sheets.viewer.close();     // beside the picture
      return;
    }
    if (z <= 1.001) return pull && (vy > 0.2 || (vy > -0.2 && pull > 0.15 * H)) ? sheets.viewer.close({ speed: [0, 0, 0, 0, vy], pace: 0.02 }) : m.run(HOME, { speed: [0, 0, vy * !pull, 0, vy * !!pull] });
    if (z < 0.9) return sheets.viewer.close({ speed: [0, 0, 0, 0, 0], pace: 0.02 });                    // pinched together: put back
    // It glides on as far as its speed carries it, and no edge comes in further than it may.
    const goal = z > MOST ? within(about(MOST, mid, [1, x, y, z])) : within([1, x + vx * 220, y + vy * 220, Math.max(1, z)]);
    const free = [x + vx * 220, y + vy * 220].map((to, i) => (Math.abs(to - goal[i + 1]) < 0.01 ? 1 / 220 : 0.016));
    m.run(goal, { speed: [0, vx, vy, 0, 0], pace: [0.016, ...free, 0.016, 0.016] });
    tell();
  };
  d.addEventListener('pointerup', lift);
  d.addEventListener('pointercancel', lift);
  d.addEventListener('wheel', (e) => { e.preventDefault(); if (m.goal()[0] === 1) zoomTo(m.goal()[3] * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), [e.clientX, e.clientY], { ms: 120 }); }, { passive: false });
  zoom.addEventListener('click', () => zoomTo(m.goal()[3] > 1.05 ? 1 : NEAR, [W / 2, H / 2]));
  d.addEventListener('keydown', (e) => {
    const [, x, y, z] = m.goal(), step = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] }[e.key];
    if (step) { e.preventDefault(); m.set(within([1, x + step[0], y + step[1], z])); }
    else if ('+=-0'.includes(e.key)) zoomTo(e.key === '0' ? 1 : e.key === '-' ? z / 1.5 : z * 1.5, [W / 2, H / 2]);
  });
}
