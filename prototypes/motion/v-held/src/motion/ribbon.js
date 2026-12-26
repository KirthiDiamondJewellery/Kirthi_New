/* The gold ribbon of the logo, along any path. No dependencies.

   const r = ribbon(path, { width: 16, turns: [[.3], [.7]], behind: [[.4, .6]] })
   r.show(tail, head)     the visible stretch, 0..1 of the path
   r.draw(ctx, layer)     layer 1 = what passes behind, 0 = what passes in front
   r.bend(path)           the same ribbon along another path of as many points: for one that follows something. Cheap: once a frame
   r.at(u, out)           the place at u
   r.length               in px

   path      points [x, y], in px. A smooth curve is laid through them
   width     how broad the ribbon is where it faces you, in px
   turns     in order, [at, long]: at = 0..1 along the path; long = how long it stays thin there: 1 = the edges cross, as in the
             first turn of the logo (left out: 1), 3 = a long hair, as in its second
   hair      how broad it still is where it is thinnest, in px, from the middle
   behind    [from, to] stretches that pass behind
   ends      for tail and head: [length in widths, round (0 = a point, .15 = the logo's fine foot)]
   swell     factors on the width, evenly spaced along the path, such as [1, .8, 1]
   upright   no turns, but a hoop: the strip stands on its edge, as where the logo's ribbon is wound round the diamond. How far it
             leans to the right, in radians, evenly spaced along the path: [0] = straight up all the way, more = it twists.
             It thins and turns over by itself at both sides; what turns its back passes behind
   light     for a hoop: two lines [x0, y0, x1, y1] along which the gold runs once from deep to bright, for its back and for the
             side that faces you. An ordinary ribbon lights itself
   rim       [px, colour]: a lit edge along the upper side of a hoop
   shade     colour of a hard edge, 1 px, under what passes in front
   step      how far apart its samples lie, in px */

const { hypot, abs, max, min, ceil, sqrt } = Math;

// The one gradient of the logo file: every piece of ribbon in it is lit with this, only laid on differently.
export const GOLD = [0, '#834e23', .1326, '#e7b864', .3978, '#e5b863', .5507, '#8d5c25', .6114, '#a77737', .672, '#be8f47',
  .7327, '#d0a254', .7934, '#deb15e', .8541, '#e5b863'];

let paint;

export function ribbon(path, o = {}) {
  const W = o.width, step = o.step || 4, hair = o.hair || .4, back = o.behind || [], up = o.upright;
  const ends = (o.ends || [[9, .15], [9, .15]]).map(([l, k]) => [l * W, k]);
  const D = [], M = [], folds = [], turns = (o.turns || []).map(() => []), N = turns.length;
  let L, h, n, T;

  // 1. The path as evenly spaced samples, with the direction across it and the direction of the ribbon's breadth.
  // T: x, y, across x, y, breadth x, y, how square the two are (its sign flips at a fold), half the width
  function lay(path) {
    let k = 0, s = 0, [x, y] = path[0];
    const add = (a, b) => { s += hypot(a - x, b - y); D[k++] = x = a; D[k++] = y = b; D[k++] = s; };
    add(x, y);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], z = path[i - 2] || a, w = path[i + 1] || b, d = hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
      const e = d / 3 / (d + hypot(a[0] - z[0], a[1] - z[1])), f = d / 3 / (d + hypot(w[0] - b[0], w[1] - b[1]));
      const p = a[0] + (b[0] - z[0]) * e, q = a[1] + (b[1] - z[1]) * e, r = b[0] - (w[0] - a[0]) * f, v = b[1] - (w[1] - a[1]) * f;
      const m = (M[i] ||= ceil((hypot(p - a[0], q - a[1]) + hypot(r - p, v - q) + hypot(b[0] - r, b[1] - v)) / step) + 2);
      for (let j = 1; j <= m; j++) {
        const t = j / m, u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, F = t * t * t;
        add(A * a[0] + B * p + C * r + F * b[0], A * a[1] + B * q + C * v + F * b[1]);
      }
    }
    L = s; n ||= max(48, ceil(L / step)); T ||= new Float32Array(n * 8 + 16); h = L / n; folds.length = 0;
    // it closes, and opens out again, over a sixth of the stretch on that side
    (o.turns || []).forEach(([at, long = 1], i, g) => Object.assign(turns[i], [at, max(1, (at - (i && g[i - 1][0])) * L / 6), max(1, ((g[i + 1] || [1])[0] - at) * L / 6), long]));
    for (let i = 0, j = 3; i <= n; i++) {
      while (j < k - 3 && D[j + 2] < i * h) j += 3;
      const t = (i * h - D[j - 1]) / (D[j + 2] - D[j - 1] || 1); T[i * 8] = D[j - 3] + (D[j] - D[j - 3]) * t; T[i * 8 + 1] = D[j - 2] + (D[j + 1] - D[j - 2]) * t;
    }
    const m = max(1, Math.round(W * .1 / h)), along = (w, i) => { const e = i / n * (w.length - 1), f = min(e | 0, max(0, w.length - 2)); return w[f] + ((w[f + 1] ?? w[f]) - w[f]) * (e - f); };
    for (let i = 0, was = 0; i <= n; i++) {
      const a = max(0, i - m) * 8, b = min(n, i + m) * 8, x = T[b] - T[a], y = T[b + 1] - T[a + 1], l = hypot(x, y) || 1, z = up && along(up, i);
      const u = up ? Math.sin(z) : -y / l, v = up ? -Math.cos(z) : x / l, g = (v * x - u * y) / l, c = i * 8;
      T[c + 2] = -y / l; T[c + 3] = x / l; T[c + 4] = u; T[c + 5] = v; T[c + 6] = g; T[c + 7] = W / 2 * along(o.swell || [1], i);
      if (g * was < 0) folds.push((i - g / (g - was)) * h);
      was = g;
    }
  }
  lay(path);

  // 2. Every frame, in memory that is set aside here once. Q: the sample at Q[8]; Q[9], Q[10] = tail, head
  const most = N + 6 + back.length * 2, bends = new Float64Array(most), cuts = new Float64Array(most + 2), Q = new Float64Array(11), V = new Float32Array((n + most * 4 + 16) * 4);
  const runs = Array.from(cuts, () => ({ from: 0, to: 0, face: 1, behind: 0, first: 0, last: 0, light: new Float64Array(4) }));
  let at = 0, count = 0;
  const pick = () => { const u = min(n, max(0, Q[8] / h)), i = (u | 0) * 8, f = u - (u | 0); for (let j = 0; j < 8; j++) Q[j] = T[i + j] + (T[i + 8 + j] - T[i + j]) * f; };
  const sort = (A, k) => { for (let i = 1; i < k; i++) for (let j = i; j && A[j - 1] > A[j]; j--) { const v = A[j]; A[j] = A[j - 1]; A[j - 1] = v; } };

  // One step of the strip: the two edges at Q[8]. The width closes to a hair at every turn and to nothing at both ends.
  function put() {
    pick();
    const s = Q[8], x = Q[0], y = Q[1]; let w = Q[7], c = 1;
    for (let i = 0; i < 2; i++) {
      const e = ends[i], l = e[0], d = i ? Q[10] * L - s : s - Q[9] * L, t = d / l;
      if (d < l) c = min(c, d > 0 ? sqrt(t * (e[1] + (1 - e[1]) * t)) : 0);
    }
    w *= c;
    for (let i = 0; i < N; i++) { const t = turns[i], e = s - t[0] * L, b = e > 0 ? 1 : 0; let d = e / t[1 + b]; d *= d; w *= (d / (1 + d)) ** (t[3] / 2); }
    const v = w * abs(Q[6]), e = (max(v, hair * c) - v) * (Q[6] < 0 ? -1 : 1), dx = w * Q[4] + e * Q[2], dy = w * Q[5] + e * Q[3];
    V[at++] = x + dx; V[at++] = y + dy; V[at++] = x - dx; V[at++] = y - dy;
  }

  // Light for a stretch, between turn j - 1 and turn j: laid on as in the loop of the logo, in proportion to the stretch. The upper
  // side is gold with one soft dark band; the under side comes out of the turn dark and clears to gold. A hoop has its own.
  function lit(r, j, k) {
    const g = r.light;
    if (up) { const G = o.light[(r.face + 1) / 2]; g[0] = G[0]; g[1] = G[1]; g[2] = G[2] - G[0]; g[3] = G[3] - G[1]; return; }
    const over = r.face > 0, a = j ? bends[j - 1] : 0, d = (j < k ? bends[j] : L) - a, l = d * (over ? .8 : 1.5);
    Q[8] = a + d * (over ? .62 : .1); pick();
    g[2] = (Q[3] * .85 + Q[2] * .52) * l; g[3] = (Q[3] * .52 - Q[2] * .85) * l; g[0] = Q[0] - g[2] * .5507; g[1] = Q[1] - g[3] * .5507;
  }

  function fill() {
    const lo = max(0, Q[9]) * L, hi = min(1, Q[10]) * L, under = min(1, h); let k = 0, c = 2;
    at = count = 0; cuts[0] = lo; cuts[1] = hi;
    for (let i = 0; i < N; i++) bends[k++] = turns[i][0] * L;
    for (let i = 0; i < min(6, folds.length); i++) bends[k++] = folds[i];
    sort(bends, k);
    for (let i = 0; i < k; i++) if (bends[i] > lo && bends[i] < hi) cuts[c++] = bends[i];
    for (let i = 0; i < back.length * 2; i++) { const s = back[i >> 1][i & 1] * L; if (s > lo && s < hi) cuts[c++] = s; }
    sort(cuts, c);
    for (let i = 1; i < c; i++) {
      let a = cuts[i - 1], b = cuts[i], j = 0; const u = (a + b) / 2, r = runs[count], z = min(2 * h, (b - a) / 2); if (b - a < 1e-3) continue;
      while (j < k && bends[j] < u) j++;
      r.from = a / L; r.to = b / L; r.face = j % 2 ? -1 : 1; r.behind = 0;
      if (up) { Q[8] = u; pick(); r.face = Q[6] < 0 ? -1 : 1; r.behind = r.face < 0 ? 1 : 0; }
      for (let q = 0; q < back.length; q++) if (u > back[q][0] * L && u < back[q][1] * L) r.behind = 1;
      if (r.behind) { a = max(lo, a - under); b = min(hi, b + under); }      // it reaches a little under the part in front, so no gap shows
      lit(r, j, k); r.first = at; Q[8] = a; put();
      if (a == lo) for (let e = 1; e < 7; e++) { Q[8] = a + z * e * e / 49; put(); }      // closer together at the two tips
      for (let e = ceil((a + (a == lo ? z : 1e-3)) / h); e * h < b - (b == hi ? z : 1e-3); e++) { Q[8] = e * h; put(); }
      if (b == hi) for (let e = 6; e; e--) { Q[8] = b - z * e * e / 49; put(); }
      Q[8] = b; put(); r.last = at; count++;
    }
  }

  const api = {
    get length() { return L; },
    show(a, b) { Q[9] = a; Q[10] = b; return api; },
    bend(path) { lay(path); return api; },
    at(u, out) { Q[8] = u * L; pick(); out[0] = Q[0]; out[1] = Q[1]; return out; },
    draw(ctx, layer) {
      fill();
      // Where a hoop turns over we look at the edge of the strip. It shows its thickness there, and its two sides meet in that
      if (up && layer) for (let i = 0; i < folds.length; i++) {
        const s = folds[i], d = min(s - Q[9] * L, Q[10] * L - s) / W; if (d <= 0) continue;
        ctx.beginPath(); for (let e = -3; e < 4; e++) { Q[8] = s + e * W / 5; pick(); ctx.lineTo(Q[0], Q[1]); }
        ctx.lineWidth = 2 * hair * min(1, d / 4); ctx.strokeStyle = GOLD[3]; ctx.stroke();
      }
      if (!paint) { paint = ctx.createLinearGradient(0, 0, 1, 0); for (let i = 0; i < GOLD.length; i += 2) paint.addColorStop(GOLD[i], GOLD[i + 1]); }
      for (let k = 0; k < count; k++) {
        const r = runs[k], g = r.light; if (r.behind != layer) continue;
        if (o.shade && !r.behind) {      // along the two long edges only, and not where it turns over
          const a = r.first + 4 * ceil(W / h), z = r.last - 4 * ceil(W / h);
          ctx.beginPath(); for (let e = 0; e < 4; e += 2) for (let i = a; i < z; i += 4) ctx[i > a ? 'lineTo' : 'moveTo'](V[i + e], V[i + e + 1]);
          ctx.strokeStyle = o.shade; ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.beginPath(); for (let i = r.first; i < r.last; i += 4) ctx.lineTo(V[i], V[i + 1]); for (let i = r.last - 4; i >= r.first; i -= 4) ctx.lineTo(V[i + 2], V[i + 3]);
        ctx.closePath();
        ctx.save(); ctx.transform(g[2], g[3], -g[3], g[2], g[0], g[1]); ctx.fillStyle = paint; ctx.fill(); ctx.restore();
        if (o.rim) {
          ctx.beginPath(); for (let i = r.first; i < r.last; i += 4) ctx.lineTo(V[i], V[i + 1]);
          for (let i = r.last - 4; i >= r.first; i -= 4) { const x = V[i + 2] - V[i], y = V[i + 3] - V[i + 1], t = min(1, o.rim[0] / (hypot(x, y) || 1)); ctx.lineTo(V[i] + x * t, V[i + 1] + y * t); }
          ctx.fillStyle = o.rim[1]; ctx.fill();
        }
      }
    },
  };
  return api.show(0, 1);
}
