/* What a finger, a mouse and the keyboard mean on the necklace. It finds out which part is meant; what then happens is up to main.js.

   const hold = touch(area, picture, { here, since, press, name, release, open })
     area             holds the pages; the necklace is felt wherever a .frame is, and up to 24 px round it
     here(), since(t) the page that shows, and how many ms before the moment t it was opened. For 600 ms the necklace is still on its way: a finger on it then means another part.
                      After that it means the way home: the part 'home'
     press(part, at, how)   that part is held; at: where, in px of the picture (900 x 1206), or null. how: 'cut' for the keyboard: no movement
     name(part)       time to say what it is called
     release(how)     let go, and nothing chosen
     open(part, x, y) chosen by a finger, at that place on the screen. A mouse and the keyboard use the link itself
   hold.drop()        forget what is held: the page has changed

   A finger answers at once, but the name waits about 90 ms, or every swipe that begins on the necklace would make the words flicker. Up and down the browser scrolls (touch-action in
   pages.css) and takes the finger away from us; if the page was too busy to hear that in time, the way the finger went says the same. Sideways it feels its way from part to part.
   On a page that still rolls after a swipe a finger only stops it, as everywhere on a phone. Every time is the finger's own (timeStamp), not the moment a busy page hears of it. */

// Where each part is felt: its middle, and how far it reaches. px of the picture. The empty middle counts only inside the row of small stones.
const PARTS = { boutique: [438, 885, 66], custom: [740, 960, 130], brides: [440, 452, 250], methodology: [775, 357, 45], heritage: [102, 535, 45], maison: [450, 112, 50], journal: [567, 735, 62] };
const INSIDE = 310, RING = [441, 492, 425], SKETCH = [745, 1010, 250];     // the whole of it: the necklace, and the loose sketch beside it
const SLIP = 14, ROOM = 24, RUN = 600;

export const inPicture = (picture, x, y) => { const r = picture.getBoundingClientRect(), k = 900 / r.width; return { at: [(x - r.left) * k, (y - r.top) * k], k }; };
export function nearest([x, y], k) {
  const far = ([a, b, r]) => Math.hypot(x - a, y - b) - r;
  if (Math.min(far(RING), far(SKETCH)) > ROOM * k) return null;
  const all = Object.keys(PARTS).filter((p) => p !== 'brides' || Math.hypot(x - 440, y - 452) < INSIDE);
  return all.reduce((a, b) => (far(PARTS[b]) < far(PARTS[a]) ? b : a));
}

export function touch(area, picture, { here, since, press, name, release, open }) {
  let on = null, finger = null, said = false, came = 0;                          // the part that is held, the finger that holds it, whether its name has been said, when the finger came to it
  let over = null, last = '';                                                    // the part under a mouse, and where that was
  let wait = 0, turn = 0;                                                        // the name that is still to be said
  let rolls = 0, rolled = 0;                                                     // how often the page has moved without a rest, and when it did last
  const box = (e) => e.target.closest?.('.frame'), went = (e) => [Math.abs(e.clientX - finger.x), Math.abs(e.clientY - finger.y)];
  // The part that is meant at a place on the screen: { part, at }, or null. A finger points a little above the place that is reported.
  const find = (e, up = 0) => {
    const { at, k } = inPicture(picture, e.clientX, e.clientY - up);
    if (here() !== 'home' && since(e.timeStamp) > RUN) return { part: 'home', at };
    const part = nearest(at, k);
    return part && part !== here() ? { part, at } : null;
  };
  const drop = () => { hush(); on = over = null; };
  const letGo = () => { const was = on; drop(); if (was) release(); };
  const say = () => { said = true; name(on); };
  // Said two frames after the time is up: if the page was busy, the finger has perhaps moved on already, and that is heard first
  const hush = () => { clearTimeout(wait); turn++; };
  const soon = (ms) => { hush(); const mine = turn, next = (then) => () => requestAnimationFrame(() => mine === turn && then()); wait = setTimeout(next(next(say)), ms); };
  const take = (hit, ms, when) => {
    if (hit?.part === on) return;
    hush();
    if (!hit) return letGo();
    on = hit.part; said = false; came = when; press(on, hit.at);
    if (ms) soon(ms); else say();
  };

  addEventListener('pointerdown', (e) => { if (finger && e.pointerType !== 'mouse' && e.pointerId !== finger.id && !box(e)) { finger.many = true; letGo(); } }, true);      // also beside the necklace
  area.addEventListener('pointerdown', (e) => {
    if (!box(e) || e.button) return;
    if (e.pointerType === 'mouse') return take(find(e), 0);
    if (finger) { finger.many = true; return letGo(); }                          // two fingers want to see it larger
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, top: scrollY, way: [] };
    if (rolls > 2 && e.timeStamp - rolled < 100) finger.swipes = true;             // the page still rolls after a swipe: this finger only stops it
    else take(find(e, 6), 70);
  });
  area.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      if (last === (last = `${e.clientX} ${e.clientY}`)) return;                 // the page changed under a mouse that lies still
      const hit = box(e) ? find(e) : null;
      for (const a of area.querySelectorAll('.pn-dot')) a.toggleAttribute('data-near', a.dataset.s === hit?.part);
      if (hit?.part === over) return;
      over = hit?.part ?? null; hush();
      if (hit) wait = setTimeout(take, 70, hit, 0); else letGo();
      return;
    }
    if (e.pointerId !== finger?.id || finger.many || finger.swipes) return;
    finger.way.push([e.timeStamp, e.clientX, e.clientY]);
    const [side, tall] = went(e);
    if (!finger.slides && !said && Math.max(side, tall) > 4) {
      hush();                                                                    // perhaps it is a swipe: no name before that is clear
      if (side > SLIP && on) soon(50);
    }
    if (side > SLIP) finger.slides = true;
    if (finger.slides) take(find(e, 6), 50, e.timeStamp); else if (tall > SLIP) { finger.swipes = true; letGo(); }
  });
  area.addEventListener('pointerup', (e) => {
    if (e.pointerId !== finger?.id) return;
    const { slides, many, way } = finger, slip = Math.max(...went(e)) <= SLIP && Math.abs(scrollY - finger.top) < 2, [t, x, y] = way.find((w) => e.timeStamp - w[0] <= 80) ?? [0, e.clientX, e.clientY];
    const slow = Math.hypot(e.clientX - x, e.clientY - y) / Math.max(1, e.timeStamp - t) < 0.25, part = on;
    finger = null;
    if (!part || many || !(slides ? slow && e.timeStamp - came >= 200 : slip)) return letGo();      // a flick never opens, nor does a part on which the finger has hardly rested: its name could not be read
    drop(); open(part, e.clientX, e.clientY);
  });
  addEventListener('scroll', (e) => { rolls = e.timeStamp - rolled < 100 ? rolls + 1 : 1; rolled = e.timeStamp; }, { passive: true });
  area.addEventListener('pointercancel', (e) => { if (e.pointerId === finger?.id) { finger = null; letGo(); } });
  area.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { last = ''; letGo(); } });
  // The finger has been answered. Otherwise the browser would send a click of its own after it, and that would land on the page that has just opened.
  area.addEventListener('touchend', (e) => { if (box(e) && e.cancelable) e.preventDefault(); }, { passive: false });
  // Nor its menu for links when a finger rests on a part. The right button of a mouse keeps it.
  area.addEventListener('contextmenu', (e) => { if (box(e) && (finger || e.pointerType === 'touch')) e.preventDefault(); });
  // A second click of the mouse while the necklace is still on its way to the page is no wish to go home.
  area.addEventListener('click', (e) => { if (e.detail && e.target.closest('.homeward') && since(e.timeStamp) < RUN) { e.preventDefault(); const hit = find(e); if (hit) open(hit.part, e.clientX, e.clientY); } }, true);

  area.addEventListener('focusin', (e) => { const part = e.target.dataset.s; if (part && e.target.matches(':focus-visible:not([data-quiet])')) { drop(); on = part; press(part, null, 'cut'); name(part); } });
  area.addEventListener('focusout', (e) => { if (on && on === e.target.dataset.s) { drop(); release('cut'); } });
  return { drop };
}
