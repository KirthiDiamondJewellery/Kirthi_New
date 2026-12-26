/* The preview's small router: one page at a time, chosen by the address (#/boutique). The real site has Next's router instead.
   It knows nothing about the necklace. Every change of page goes through the one function that main.js hands to start():

   change(swap, { to, y, link, back, how, at })
     swap()     puts the new page in place and sets its scroll position. It has to be called at once
     to, y      the name of the new page, and how far down it will be
     link       the link that was used. On the way back: the link that once led away from the page that is coming back
     back       towards the start: the browser's back, the logo, the link at the foot, the necklace on a page, "back to the list"
     how        'travel', or 'cut' for whoever wants the finished page at once: a keyboard, a link in an open dialog, a browser that has already shown its own way back
     at         where the mouse or the finger was, [x, y] in px of the window, or null */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement, pages = Object.fromEntries($$('[data-page]').map((p) => [p.dataset.page, p]));
const named = () => { const n = location.hash.replace('#/', ''); return Object.hasOwn(pages, n) ? n : 'home'; };
const kept = [];                                        // of every step in this visit: { page, y, link }
export const now = { page: null, step: 0 };
let change = (swap) => swap(), hand = false;            // hand: the last thing that was used is a finger or a mouse, not a key

const mark = () => $$('[data-nav]').forEach((a) => (a.dataset.nav === now.page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
function show(name) {
  for (const n in pages) pages[n].hidden = n !== name;
  html.dataset.view = now.page = name;
  mark();
  document.title = pages[name].dataset.title;
  dispatchEvent(new CustomEvent('page', { detail: name }));
}

function turn(to, y, link, o = {}) {
  const open = $$('dialog[open]'), from = scrollY;
  if (open.length) o.how = 'cut';
  change(() => { show(to); if (from || y) scrollTo(0, y); }, { to, y, link, back: false, how: 'travel', ...o });      // scrollTo makes the browser lay out the page at once
  queueMicrotask(() => open.forEach((d) => d.open && d.close()));                 // sheets.js takes the menu away by itself, right after it has heard that the page has changed
  // The keyboard and a screen reader go on from the new page's heading, or from the link that once led away from here. A finger needs no ring for that:
  // the browser is told so, and older ones, which draw it for every focus set by a script, are kept from it by data-quiet (pages.css)
  const at = document.activeElement, home = at?.closest('[data-page]');
  if (open.length || (at && at !== document.body && (!home || home === pages[to]) && at.getClientRects().length)) return;
  const goal = (o.back && link?.closest('[data-page]') === pages[to] && link) || $('h1', pages[to]);
  if (goal.localName === 'h1') goal.tabIndex = -1;
  goal.toggleAttribute('data-quiet', hand);
  goal.focus({ preventScroll: true, focusVisible: !hand });
}

// replace: in the place of the page that shows, for a change of mind while that one is still opening.
function go(to, { link, replace, ...o }) {
  if (to === now.page) return;
  if (!replace) {
    kept[now.step] = { page: now.page, y: scrollY, link };
    history.replaceState({ step: now.step, y: scrollY }, '');
    kept.length = ++now.step;
  } else if (kept[now.step - 1]) kept[now.step - 1].link = link;
  history[replace ? 'replaceState' : 'pushState']({ step: now.step }, '', '#/' + to);
  const list = link?.matches('.back') && kept.findLast((k) => k?.page === to);      // "back to the list": as it was left
  turn(to, list?.y ?? 0, list ? list.link : link, o);
}

export function start(fn) {
  change = fn;
  history.scrollRestoration = 'manual';                 // the browser would set the old page to the new page's position first
  addEventListener('pointerdown', () => { hand = true; }, true);
  addEventListener('keydown', () => { hand = false; $$('[data-quiet]').forEach((n) => n.removeAttribute('data-quiet')); }, true);
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#/"]'), to = a?.hash.slice(2), on = a?.closest('[data-page]');
    if (!pages[to] || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (to !== now.page) return go(to, { link: a, back: to === 'home' || a.matches('.back'), how: !e.detail && a === document.activeElement ? 'cut' : 'travel', at: e.detail ? [e.clientX, e.clientY] : null, replace: !!on && on !== pages[now.page] });
    const d = a.closest('dialog[open]');                // the page that is there already
    d?.close();
    if (d || a.matches('.wordmark')) scrollTo({ top: 0, behavior: d || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  addEventListener('popstate', (e) => {
    const from = now.step, step = e.state?.step ?? from + 1, back = step < from, to = named();
    if (!e.state) history.replaceState({ step }, '');   // somebody wrote the address by hand
    kept[from] = { page: now.page, y: scrollY, link: kept[from]?.link };
    now.step = step;
    if (to !== now.page) turn(to, kept[step]?.y ?? e.state?.y ?? 0, kept[back ? step : from]?.link, { back, how: !e.state || e.hasUAVisualTransition ? 'cut' : 'travel' });
  });
  // Whoever loads the page again finds it as far down as it was. History would forget it: while a page is being left nothing is written there any more
  addEventListener('pagehide', () => { try { sessionStorage.place = `${now.step} ${scrollY}`; } catch { /* no storage */ } });
  now.step = history.state?.step ?? 0; history.replaceState({ step: now.step }, '');
  let y = 0; try { const [step, at] = sessionStorage.place.split(' ').map(Number); if (step === now.step) y = at; } catch { /* the first page of this visit */ }
  show(named()); if (y) scrollTo(0, y);
  document.addEventListener('DOMContentLoaded', mark);      // the menu stands below this script
  html.dataset.ready = '';
}
