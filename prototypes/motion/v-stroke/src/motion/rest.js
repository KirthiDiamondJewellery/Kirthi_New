// The quiet answers, and the slider between the sketch and the piece.
import { $, $$, how } from './sheets.js';

/* Whatever can be pressed answers in the next frame after a finger lands, before it lifts. :active does not do that: under a finger it comes late
   or never (Chromium with a real touch held for 400 ms: never). So the look hangs on [data-press], which is set and taken away here.
   Photographs, rows and entries of a list get a short line of gold along their lower edge, out from under the finger. Everything else changes its tone.
   The necklace has its own answers (touch.js), and is left alone. */
const LINED = '.tile, .story, .strip a, a.card, .back-home, [role="button"], #menu .menu-names a';
let pressed = null, line = null, scrolled = -1e3;

addEventListener('scroll', (e) => (scrolled = e.timeStamp), { capture: true, passive: true });
addEventListener('pointerdown', (e) => {
  release();
  if (e.pointerType === 'touch' && e.timeStamp - scrolled < 50) return;         // it stops a running scroll and presses nothing: no click will come
  const el = e.isPrimary && !e.button && e.target.closest?.('a[href], button, [role="button"]');
  if (!el || el.closest('.frame')) return;
  pressed = { el, at: e.timeStamp, x: e.clientX, y: e.clientY };
  el.dataset.press = el.matches(LINED) ? 'line' : 'tone';
  if (el.dataset.press === 'tone') return;
  const host = el.matches('a.card:not(.lead), .back-home') ? el : $('.slot, .name', el) ?? el, box = host.getBoundingClientRect();
  line = document.createElement('i');
  line.className = 'gold-line';
  line.style.setProperty('--x', Math.max(0, Math.min(box.width, e.clientX - box.left)) + 'px');
  host.append(line);
  if (how() === 'move') line.animate([{ transform: 'scaleX(0.3)' }, { transform: 'none' }], { duration: 130, fill: 'backwards', easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}, { capture: true, passive: true });

// A quick tap shows its answer for 120 ms all the same. A finger that begins to scroll or drag has let go.
function release(at) {
  if (!pressed) return;
  const { el, at: since } = pressed, gone = line;
  pressed = line = null;
  setTimeout(() => {
    delete el.dataset.press;
    gone?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 80, fill: 'forwards' }).finished.then(() => gone.remove());
  }, at ? Math.max(0, 120 - (at - since)) : 0);
}
addEventListener('pointerup', (e) => release(e.timeStamp), true);
addEventListener('pointercancel', () => release(), true);
addEventListener('pointermove', (e) => pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 10 && release(), { capture: true, passive: true });

for (const c of $$('.compare')) {
  const range = $('input[type="range"]', c), set = () => c.style.setProperty('--split', range.value + '%');
  range.addEventListener('input', set);
  set();
}
