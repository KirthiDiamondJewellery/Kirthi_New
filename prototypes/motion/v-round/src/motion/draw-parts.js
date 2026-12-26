/* Draws the single parts of the necklace with WebGL, each where its pose says. No dependencies.

   const art = drawParts(canvas, data, stones, lines)      null without WebGL: leave the plain picture where it is
       data      pieces.json (or triangles.json: only its level "stones" is used)
       stones    the picture of the necklace; lines: its drawing, in exact register. Both loaded <img>s
   art.draw(pose, order, [scale, left, top])               the picture's scale and corner on the canvas, in canvas pixels
   art.rows  what a pose is asked for: first every part, then every corner of the parts that bend. Stones are rigid; the outer line and the
             neckline are drawn lines, and bend: each of their corners is moved by itself. { part, x, y: the point its pose is about }

   pose holds TEN numbers for every row:
     0 x, 1 y     where that point is now, px of the picture
     2 turn       radians, clockwise, round it                  3 size     1 as it is
     4 tone       0 dark, 1 as it is, up to 1.3                 5 drawn    0 stones, 1 its own drawing instead
     6 there      0 gone, 1 there                               7 gold     0 as it is, 1 in the brown gold of an old photograph; its drawing in the logo's gold
     8 under      how strongly its own line shows on the ground beneath it, 0 to 1. That line never moves
     9 gilt       that line: 0 pencil, 1 gold
   order is a list of part numbers, the lowest first.

   When the phone has taken WebGL away and given it back, call drawParts again on the same canvas. */
export const TEN = 10;
const GROUND = [26, 18, 11], PENCIL = [235, 222, 190], GOLD = [230, 184, 99], WARM = [1.02, 0.89, 0.7];

export function drawParts(canvas, data, stones, lines) {
  const want = { alpha: true, premultipliedAlpha: true, antialias: false };      // the outlines run through empty ground: smoothing them would only cost
  const gl = canvas.getContext('webgl2', want) || canvas.getContext('webgl', want);
  if (!gl) return null;

  const rgb = (c) => `vec3(${c.map((v) => (v / 255).toFixed(4))})`;
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `
    attribute vec2 at, from; attribute vec4 look; uniform vec4 view; varying vec2 v; varying vec4 k;
    void main() { v = from; k = look; gl_Position = vec4((at * view.xy + view.zw) * vec2(2, -2) + vec2(-1, 1), 0, 1); }`));
  // highp matters: with mediump many phones round the place in the picture to about half a pixel.
  // Dimming goes towards the colour of the ground, so a quiet stone still covers what lies under it. Only the picture that is needed is looked up.
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D stones, lines; uniform float crisp; varying vec2 v; varying vec4 k;
    void main() {
      float tone = k.x * 255. / 127., line = k.y > 0. ? texture2D(lines, v, crisp).a : 0.;
      vec4 stone = k.y < 1. ? texture2D(stones, v, crisp) : vec4(0);
      stone.rgb *= mix(vec3(1), vec3(${WARM.map((n) => n.toFixed(2))}), k.w);
      vec4 c = mix(stone, vec4(mix(${rgb(PENCIL)}, ${rgb(GOLD)}, k.w) * line, line), k.y);
      c.rgb = tone < 1. ? mix(${rgb(GROUND)} * c.a, c.rgb, tone) : min(c.rgb * tone, c.a);
      gl_FragColor = c * k.z;
    }`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const view = gl.getUniformLocation(program, 'view');

  const texture = (unit, name, picture) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    if (gl.texImage3D) gl.generateMipmap(gl.TEXTURE_2D);                       // WebGL 1 cannot, for a picture of this shape
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.texImage3D ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  };
  texture(0, 'stones', stones); texture(1, 'lines', lines);
  gl.uniform1f(gl.getUniformLocation(program, 'crisp'), -0.6);                 // the browser shrinks a plain picture a little sharper than WebGL does
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // The corners twice over: first for the lines on the ground, then for the parts themselves.
  const { width: W, height: H } = data.picture, L = data.levels.stones, n = L.parts, kind = L.kind.map((k) => L.kinds[k]);
  const u16 = (text) => new Uint16Array(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);
  const pixels = (a) => Float32Array.from(a, (v, i) => (v / 65535) * (i % 2 ? H : W));
  const corner = u16(L.position), home = pixels(corner), middle = pixels(u16(L.middle)), part = u16(L.part), index = u16(L.index), many = part.length;
  const from = new Uint16Array(4 * many); from.set(corner); from.set(corner, 2 * many);
  if (L.picture) { const last = u16(L.picture); from.set(last, 4 * many - last.length); }      // patches lie in one place and are taken from another
  const bytes = new ArrayBuffer(24 * many), place = new Float32Array(bytes), look = new Uint8Array(bytes), list = new Uint16Array(2 * index.length);
  const first = new Uint32Array(n + 1), tri = new Uint32Array(n + 1);          // where the corners and the triangles of each part begin
  for (let v = 0; v < many; v++) first[part[v] + 1] = v + 1;
  for (let t = 0; t < index.length; t++) tri[part[index[t]] + 1] = t + 1;
  const shifted = index.map((v) => v + many), own = Array.from({ length: n }, (_, i) => [index.subarray(tri[i], tri[i + 1]), shifted.subarray(tri[i], tri[i + 1])]);
  const rows = kind.map((_, i) => ({ part: i, x: middle[2 * i], y: middle[2 * i + 1] })), row = new Uint16Array(many);        // whose pose a corner follows
  for (let v = 0; v < many; v++) row[v] = kind[part[v]] === 'arc' ? rows.push({ part: part[v], x: home[2 * v], y: home[2 * v + 1] }) - 1 : part[v];

  const attribute = (name, size, type, whole, step, skip) => { const a = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, type, whole, step, skip); };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, from, gl.STATIC_DRAW); attribute('from', 2, gl.UNSIGNED_SHORT, true, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW); attribute('at', 2, gl.FLOAT, false, 12, 0); attribute('look', 4, gl.UNSIGNED_BYTE, true, 12, 8);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.DYNAMIC_DRAW);

  const byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);
  // One corner of the copy on top (or, with `below`, of the line on the ground, which stays at home).
  const paint = (v, pose, below) => {
    const r = row[v], o = TEN * r, p = 3 * (below ? v : v + many), k = 4 * p + 8, hx = home[2 * v], hy = home[2 * v + 1], { x, y } = rows[r];
    if (below) { place[p] = hx; place[p + 1] = hy; look[k] = 127; look[k + 1] = 255; look[k + 2] = byte(pose[o + 8]); look[k + 3] = byte(pose[o + 9]); return; }
    const turn = pose[o + 2], size = pose[o + 3];
    // Unturned parts are only shifted: at home they then share their corners with their neighbours to the last bit, and no hairline can open.
    if (turn === 0 && size === 1) { place[p] = hx + (pose[o] - x); place[p + 1] = hy + (pose[o + 1] - y); }
    else { const c = Math.cos(turn) * size, s = Math.sin(turn) * size; place[p] = pose[o] + (hx - x) * c - (hy - y) * s; place[p + 1] = pose[o + 1] + (hx - x) * s + (hy - y) * c; }
    look[k] = byte(pose[o + 4] * 127 / 255); look[k + 1] = byte(pose[o + 5]); look[k + 2] = byte(pose[o + 6]); look[k + 3] = byte(pose[o + 7]);
  };

  return {
    gl, parts: n, id: L.id, kind, group: L.group.map((g) => (data.groups ?? data.levels.groups.id)[g]), rows, home, first, triangles: own.map((t) => t[0]),
    draw(pose, order, [scale, left, top]) {
      let count = 0;
      const seen = (i, c) => { for (let v = first[i]; v < first[i + 1]; v++) if (pose[TEN * row[v] + c] > 0.003) return true; return false; };
      const add = (i, below) => { for (let v = first[i]; v < first[i + 1]; v++) paint(v, pose, below); const t = own[i][below ? 0 : 1]; list.set(t, count); count += t.length; };
      for (let i = 0; i < n; i++) if (seen(i, 8)) add(i, true);
      for (const i of order) if (seen(i, 6)) add(i, false);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(view, scale / canvas.width, scale / canvas.height, left / canvas.width, top / canvas.height);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, bytes);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, list.subarray(0, count));
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
  };
}
