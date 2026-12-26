// Runs in the page: lays the ground, the gold, the stones and the light page of this moment over one another, as one cell of a large sheet
export const sheet = () => {
  const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, o) { return get.call(this, kind, /webgl/.test(kind) ? { ...o, preserveDrawingBuffer: true } : o); };      // so that the stones can be copied when they rest, too
  let sheet, x, o, n = 0; const q = (s) => document.querySelector(s);
  window.__sheet = {
    begin(p) { o = p; sheet = document.createElement('canvas'); sheet.width = o.cols * (o.crop[2] * o.zoom + 4); sheet.height = Math.ceil(o.count / o.cols) * (o.crop[3] * o.zoom + 18); x = sheet.getContext('2d'); x.fillStyle = '#5a5a5a'; x.fillRect(0, 0, sheet.width, sheet.height); n = 0; },
    cell(says) {
      const [cx, cy, cw, ch] = o.crop, z = o.zoom, X = (n % o.cols) * (cw * z + 4), Y = Math.floor(n / o.cols) * (ch * z + 18) + 16; n++;
      const g = q('.ground'), edge = g.getBoundingClientRect().bottom, pic = q('.ground > .picture');
      x.save(); x.fillStyle = '#fff'; x.font = '12px sans-serif'; x.fillText(says, X + 2, Y - 4);
      x.beginPath(); x.rect(X, Y, cw * z, ch * z); x.clip(); x.fillStyle = getComputedStyle(g).backgroundColor; x.fillRect(X, Y, cw * z, ch * z);
      x.fillStyle = '#ece1cd'; x.fillRect(X, Y + (edge - cy) * z, cw * z, 2000);
      const put = (e, low) => { const r = e.getBoundingClientRect(); if (!r.width || !e.width && !e.naturalWidth) return; x.save(); if (low) { x.beginPath(); x.rect(X, Y, cw * z, (edge - cy) * z); x.clip(); } x.imageSmoothingQuality = 'high'; x.drawImage(e, X + (r.left - cx) * z, Y + (r.top - cy) * z, r.width * z, r.height * z); x.restore(); };
      for (const c of g.children) if (c.tagName === 'CANVAS') put(c, true);
      for (const c of pic.children) if (c.tagName === 'CANVAS' && !c.classList.contains('pieces') && c.style.zIndex === '0') put(c, true);
      if (pic.hasAttribute('data-pieces')) put(pic.querySelector('.pieces'), true); else put(pic.querySelector(pic.hasAttribute('data-drawing') ? '.lines' : '.plain'), true);
      for (const c of pic.children) if (c.tagName === 'CANVAS' && !c.classList.contains('pieces') && c.style.zIndex !== '0') put(c, true);
      for (const c of g.parentNode.children) if (c.tagName === 'CANVAS') put(c);
      x.restore();
    },
    end: () => sheet.toDataURL('image/png').split(',')[1],
  };
};
