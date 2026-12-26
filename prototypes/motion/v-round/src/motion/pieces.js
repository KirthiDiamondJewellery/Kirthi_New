/* What the necklace does with itself while the layer carries it: its real pieces, moved on a canvas inside the carried element.
   An extra. Without this file, without WebGL, or when the phone takes the graphics context away, the plain picture stands in the
   same place and nothing else changes. It knows nothing about pages, places or scrolling. No framework.

   const p = pieces(host, image, data, moves, { width, pace, edge })      null without WebGL
       host     the carried element. A canvas of class "pieces" is added to it; the attribute data-pieces on the host says that it shows
       image    the loaded <img> of the whole necklace
       data     the pieces, cut along the picture's own gaps (parts/triangles.json)
       moves    one function per state: { boutique: (part, k) => [right, down, turn] }
                part   { i, x, y, round }: its middle, measured from the middle of the necklace in px of the picture, and its angle from the top
                k      0 whole, 1 arrived. right and down in px of the picture, turn in radians, clockwise
       width    the widest the picture is shown on this screen, CSS px: the canvas gets that many pixels, at most two per CSS px
       pace     how quickly a state arrives, 9 by default: 90 percent after 0.43 s
       edge     room round the picture for pieces that move outwards, as a share of its width

   p.want(state, how)   'travel': go there from wherever it is, at the speed it has; 'cut': stand there at once. A state without a move is the whole necklace
   p.size(width)        when the screen has changed. Not at the start: a new size makes the graphics chip begin again
   p.stop()             take the canvas away

   Nothing is drawn while nothing moves. */
import { drawParts } from './draw-parts.js';

export function pieces(host, image, data, moves, { width = host.offsetWidth, pace = 9, edge = 0.12 } = {}) {
  const W = data.picture.width, H = data.picture.height, room = edge * W, names = Object.keys(moves), canvas = document.createElement('canvas');
  const spring = Object.fromEntries(names.map((n) => [n, { p: 0, v: 0, goal: 0, t: 0 }]));     // one per state: distance from its goal, speed, since when
  let art = null, part = [], move = null, raf = 0;
  canvas.className = 'pieces';
  Object.assign(canvas.style, { position: 'absolute', left: -100 * edge + '%', width: 100 + 200 * edge + '%', top: (-100 * room) / H + '%', height: 100 + (200 * room) / H + '%' });

  const at = ({ p, v, t }, now) => { const s = (now - t) / 1000, b = v + pace * p, e = Math.exp(-pace * s); return [(p + b * s) * e, (v - pace * b * s) * e]; };
  const draw = () => {
    const now = document.timeline.currentTime; let moving = false;
    const k = names.map((n) => { const [p, v] = at(spring[n], now), still = Math.abs(p) < 0.002 && Math.abs(v) < 0.02; moving ||= !still; return spring[n].goal + (still ? 0 : p); });
    move.fill(0);
    part.forEach((q, i) => names.forEach((n, j) => { if (k[j]) { const m = moves[n](q, k[j]); for (let c = 0; c < 3; c++) move[3 * i + c] += m[c]; } }));
    const scale = canvas.width / (W + 2 * room);
    art.draw('groups', move, [scale, room * scale, room * scale]);
    host.toggleAttribute('data-pieces', moving || k.some(Boolean));                              // whole and at rest: the plain picture again
    raf = moving ? requestAnimationFrame(draw) : 0;
  };
  const warm = () => { draw(); art.gl.readPixels(0, 0, 1, 1, art.gl.RGBA, art.gl.UNSIGNED_BYTE, new Uint8Array(4)); };  // the graphics chip does its slow first work now, not at the first tap
  const make = () => {
    art = drawParts(canvas, data, image); if (!art) return false;
    const L = art.levels.groups; move = new Float32Array(3 * L.parts);
    part = Array.from({ length: L.parts }, (_, i) => { const x = L.middle[2 * i] - data.centre[0] * W, y = L.middle[2 * i + 1] - data.centre[1] * H; return { i, x, y, round: Math.atan2(x, -y) }; });
    warm(); return true;
  };
  const lost = (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; art = null; host.removeAttribute('data-pieces'); };
  const size = (width) => { const w = Math.round(width * (1 + 2 * edge) * Math.min(devicePixelRatio, 2)); if (w === canvas.width) return; canvas.width = w; canvas.height = Math.round((w * (H + 2 * room)) / (W + 2 * room)); if (art) warm(); };

  host.append(canvas); size(width); if (!make()) { canvas.remove(); return null; }
  canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', make);
  return {
    size,
    want(state, how = 'travel') {
      const now = document.timeline.currentTime;
      for (const n of names) { const s = spring[n], goal = n === state ? 1 : 0, [p, v] = at(s, now); if (how !== 'travel') Object.assign(s, { p: 0, v: 0, goal, t: now }); else if (goal !== s.goal) Object.assign(s, { p: s.goal + p - goal, v, goal, t: now }); }
      if (!art) return;
      if (how !== 'travel') { cancelAnimationFrame(raf); draw(); } else raf ||= requestAnimationFrame(draw);
    },
    stop() { cancelAnimationFrame(raf); canvas.removeEventListener('webglcontextrestored', make); host.removeAttribute('data-pieces'); canvas.remove(); art?.gl.getExtension('WEBGL_lose_context')?.loseContext(); art = null; },
  };
}
