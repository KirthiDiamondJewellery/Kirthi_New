/* Shared behaviour for the three direction prototypes.
   Router with view transitions, menu and sheet dialogs, touch gallery with
   pinch-zoom, scroll progress, and reveal on entry. No dependencies. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const pages = $$('[data-page]');
  const scrollMemory = {};
  let currentPage = null;

  /* ---------- Router ---------- */
  function show(name) {
    pages.forEach((p) => (p.hidden = p.dataset.page !== name));
    document.documentElement.dataset.view = name;
    currentPage = name;
    $$('[data-nav]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === name));
    const title = $(`[data-page="${name}"]`)?.dataset.title;
    if (title) document.title = title;
    const where = $(`[data-page="${name}"]`)?.dataset.section;
    $$('[data-where]').forEach((n) => (n.textContent = where || ''));
    observe();
    measure();
  }

  function go(name, { from = null, restore = false } = {}) {
    if (!$(`[data-page="${name}"]`)) name = 'home';
    if (currentPage) scrollMemory[currentPage] = scrollY;
    const y = restore ? scrollMemory[name] || 0 : 0;
    const swap = () => {
      show(name);
      scrollTo(0, y);
    };
    if (window.kirthiSwirlSkip) { window.kirthiSwirlSkip = false; return swap(); }
    if (window.kirthiSwirl && currentPage && !reduce) return window.kirthiSwirl(swap);
    if (reduce || !document.startViewTransition || !currentPage) return swap();
    const target = $(`[data-page="${name}"] [data-shared]`);
    const origin = from?.closest('[data-shared-from]')?.querySelector('.slot') || null;
    if (origin) origin.style.viewTransitionName = 'shared';
    const t = document.startViewTransition(() => {
      if (origin) origin.style.viewTransitionName = '';
      swap();
      if (origin && target) target.style.viewTransitionName = 'shared';
    });
    // An interrupted transition (a resize, a second navigation) is not an error worth surfacing.
    t.ready.catch(() => {});
    t.updateCallbackDone.catch(() => {});
    t.finished.catch(() => {}).finally(() => {
      if (target) target.style.viewTransitionName = '';
    });
  }

  let lastLink = null;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#/"]');
    if (!a) return;
    lastLink = a;
    $$('dialog[open]').forEach((d) => d.close());
  });
  addEventListener('hashchange', () => {
    go(location.hash.replace('#/', '') || 'home', { from: lastLink, restore: !lastLink });
    lastLink = null;
  });

  /* ---------- Dialogs: menu and sheets ---------- */
  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-open]');
    if (opener) {
      const d = document.getElementById(opener.dataset.open);
      if (d && !d.open) {
        d.dataset.context = opener.dataset.context || '';
        const ctx = $('[data-context-out]', d);
        if (ctx) ctx.textContent = opener.dataset.context || ctx.dataset.default || '';
        d.showModal();
      }
      return;
    }
    const closer = e.target.closest('[data-close]');
    if (closer) return closeDialog(closer.closest('dialog'));
    if (e.target instanceof HTMLDialogElement && e.target.open) closeDialog(e.target); // backdrop
  });

  function closeDialog(d) {
    if (!d || !d.open) return;
    if (reduce) return d.close();
    d.dataset.closing = '';
    const done = () => {
      delete d.dataset.closing;
      d.style.removeProperty('--drag');
      d.close();
    };
    const panel = $('.panel', d) || d;
    panel.addEventListener('transitionend', done, { once: true });
    setTimeout(() => d.dataset.closing !== undefined && done(), 400);
  }
  document.addEventListener('cancel', (e) => {
    if (e.target instanceof HTMLDialogElement) {
      e.preventDefault();
      closeDialog(e.target);
    }
  }, true);

  /* Sheet drag: follows the finger 1:1, can be caught mid-motion, closes on
     distance or velocity. */
  $$('dialog.sheet').forEach((d) => {
    const panel = $('.panel', d);
    const grip = $('.sheet-grip', d);
    if (!panel || !grip) return;
    let startY = 0, lastY = 0, lastT = 0, v = 0, dragging = false;
    grip.addEventListener('pointerdown', (e) => {
      dragging = true;
      startY = lastY = e.clientY;
      lastT = e.timeStamp;
      v = 0;
      grip.setPointerCapture(e.pointerId);
      d.dataset.dragging = '';
    });
    grip.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = e.clientY - startY;
      const dt = e.timeStamp - lastT || 16;
      v = (e.clientY - lastY) / dt;
      lastY = e.clientY;
      lastT = e.timeStamp;
      // Resistance when pulled upward past rest.
      d.style.setProperty('--drag', (dy < 0 ? dy * 0.2 : dy) + 'px');
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      delete d.dataset.dragging;
      const dy = e.clientY - startY;
      if (dy > panel.offsetHeight * 0.35 || v > 0.6) closeDialog(d);
      else d.style.setProperty('--drag', '0px');
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  });

  /* ---------- Forms (prototype only: nothing is sent) ---------- */
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-proto-form]');
    if (!f) return;
    e.preventDefault();
    if (!f.reportValidity()) return;
    f.dataset.sent = '';
    $('[data-sent-name]', f.parentElement)?.replaceChildren(new FormData(f).get('name') || '');
  });
  document.addEventListener('close', (e) => {
    const f = e.target.querySelector?.('form[data-proto-form]');
    if (f) { delete f.dataset.sent; f.reset(); }
  }, true);

  /* ---------- Gallery: swipe with a counter, tap to open the viewer ---------- */
  $$('.gallery').forEach((g) => {
    const track = $('.gallery-track', g);
    const count = $('[data-count]', g);
    const slides = $$('.slot', track);
    if (!track) return;
    let raf = 0;
    track.addEventListener('scroll', () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const i = Math.round(track.scrollLeft / track.clientWidth);
        if (count) count.textContent = String(i + 1).padStart(2, '0');
        g.style.setProperty('--i', i);
      });
    }, { passive: true });
    slides.forEach((s) => {
      s.tabIndex = 0;
      s.setAttribute('role', 'button');
      s.setAttribute('aria-label', 'Open ' + (s.dataset.label || 'image') + ' in the viewer');
      const open = () => openViewer(s);
      s.addEventListener('click', open);
      s.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()));
    });
  });

  /* Viewer: pinch to zoom, drag to pan, double-tap to toggle. */
  const viewer = $('#viewer');
  function openViewer(slot) {
    if (!viewer) return;
    const stage = $('.viewer-stage', viewer);
    const img = $('.viewer-img', viewer);
    img.style.background = getComputedStyle(slot).backgroundColor;
    const picture = slot.querySelector('img');
    if (picture) {
      img.style.backgroundImage = `url("${picture.currentSrc || picture.src}")`;
      img.style.backgroundSize = 'cover';
      img.style.backgroundPosition = 'center';
    }
    img.style.aspectRatio = getComputedStyle(slot).aspectRatio;
    $('.viewer-caption', viewer).textContent = slot.dataset.label || '';
    let s = 1, x = 0, y = 0;
    const pts = new Map();
    let startDist = 0, startS = 1, lastTap = 0, sx = 0, sy = 0, ox = 0, oy = 0;
    const apply = (animate) => {
      const maxX = (img.offsetWidth * (s - 1)) / 2, maxY = (img.offsetHeight * (s - 1)) / 2;
      x = Math.max(-maxX, Math.min(maxX, x));
      y = Math.max(-maxY, Math.min(maxY, y));
      img.style.transition = animate && !reduce ? 'transform 220ms cubic-bezier(0.23,1,0.32,1)' : 'none';
      img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
      $('.viewer-zoom', viewer).textContent = Math.round(s * 100) + '%';
    };
    apply(false);
    stage.onpointerdown = (e) => {
      stage.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, e);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        startDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        startS = s;
      } else {
        sx = e.clientX; sy = e.clientY; ox = x; oy = y;
        if (e.timeStamp - lastTap < 280) { s = s > 1 ? 1 : 2.5; if (s === 1) x = y = 0; apply(true); }
        lastTap = e.timeStamp;
      }
    };
    stage.onpointermove = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, e);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        s = Math.max(1, Math.min(4, (startS * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) / startDist));
        apply(false);
      } else if (s > 1) {
        x = ox + e.clientX - sx; y = oy + e.clientY - sy;
        apply(false);
      }
    };
    stage.onpointerup = stage.onpointercancel = (e) => { pts.delete(e.pointerId); if (s === 1) { x = y = 0; apply(true); } };
    stage.onwheel = (e) => { e.preventDefault(); s = Math.max(1, Math.min(4, s - e.deltaY * 0.004)); apply(false); };
    viewer.showModal();
  }

  /* ---------- Compare slider (sketch to finished piece) ---------- */
  $$('.compare').forEach((c) => {
    const range = $('input[type="range"]', c);
    if (!range) return;
    const set = () => c.style.setProperty('--split', range.value + '%');
    range.addEventListener('input', set);
    set();
  });

  /* ---------- Colour grade instrument: the GIA D to Z scale as a control ---------- */
  const GRADES = [['D', 'F', 'Colourless'], ['G', 'J', 'Near colourless'], ['K', 'M', 'Faint'], ['N', 'R', 'Very light'], ['S', 'Z', 'Light']];
  $$('[data-grade]').forEach((g) => {
    const range = $('input[type="range"]', g);
    const set = () => {
      const i = +range.value;
      const letter = String.fromCharCode(68 + i);
      const band = GRADES.find(([a, z]) => letter >= a && letter <= z);
      $('[data-grade-letter]', g).textContent = letter;
      $('[data-grade-band]', g).textContent = band[2] + ', ' + band[0] + ' to ' + band[1];
      range.setAttribute('aria-valuetext', letter + ', ' + band[2]);
      document.documentElement.style.setProperty('--warm', (i / 22).toFixed(3));
    };
    range.addEventListener('input', set);
    set();
  });
  $$('[data-deck] > *').forEach((c, i) => c.style.setProperty('--d', i));

  /* Tilt: a pressed card leans toward the finger. */
  $$('[data-tilt]').forEach((el) => {
    if (reduce) return;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--rx', (((e.clientY - r.top) / r.height - 0.5) * -10).toFixed(2) + 'deg');
      el.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 12).toFixed(2) + 'deg');
    };
    const reset = () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
    el.addEventListener('pointerdown', move);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', reset);
    el.addEventListener('pointerup', reset);
    el.addEventListener('pointercancel', reset);
  });

  /* ---------- Toggles ---------- */
  document.addEventListener('change', (e) => {
    const t = e.target.closest('[data-toggle]');
    if (t) document.documentElement.toggleAttribute('data-' + t.dataset.toggle, t.checked);
  });
  document.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (chip) {
      document.documentElement.dataset.filter = chip.dataset.filter;
      $$('[data-filter]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      return;
    }
    const add = e.target.closest('[data-bag-add]');
    if (!add) return;
    document.documentElement.dataset.bag = '1';
    $$('[data-bag-count]').forEach((n) => (n.textContent = '1'));
  });

  /* ---------- Scroll progress: sets --p (0 to 1) on [data-progress] ---------- */
  let tracked = [];
  function measure() {
    tracked = $$('[data-progress]').filter((el) => !el.closest('[hidden]'));
    update();
  }
  let ticking = false;
  function update() {
    ticking = false;
    const vh = innerHeight;
    for (const el of tracked) {
      const r = el.getBoundingClientRect();
      const mode = el.dataset.progress;
      // "through": 0 when the top reaches the top of the viewport, 1 when the bottom reaches the bottom.
      // default: 0 when it enters from below, 1 when it leaves at the top.
      const p = mode === 'through' ? -r.top / Math.max(1, r.height - vh) : (vh - r.top) / (vh + r.height);
      const c = Math.max(0, Math.min(1, p));
      el.style.setProperty('--p', c.toFixed(4));
      if (el.dataset.steps) {
        const n = +el.dataset.steps;
        const step = Math.min(n - 1, Math.floor(c * n));
        if (el.dataset.step !== String(step)) {
          el.dataset.step = String(step);
          $$('[data-deck] > *', el).forEach((c, i) => {
            c.style.setProperty('--d', Math.max(0, i - step));
            c.toggleAttribute('data-gone', i < step);
          });
          $$('[data-step-out]', el).forEach((o) => (o.textContent = String(step + 1).padStart(2, '0')));
        }
      }
    }
    const doc = document.documentElement;
    doc.style.setProperty('--page', (scrollY / Math.max(1, doc.scrollHeight - vh)).toFixed(4));
    doc.toggleAttribute('data-scrolled', scrollY > 24);
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', measure);

  /* ---------- Reveal on entry ---------- */
  let io;
  function observe() {
    io?.disconnect();
    if (reduce || !('IntersectionObserver' in window)) return $$('[data-reveal]').forEach((el) => el.classList.add('in'));
    io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    $$('[data-reveal]').filter((el) => !el.closest('[hidden]')).forEach((el) => io.observe(el));
  }

  /* ---------- Start ---------- */
  show(location.hash.replace('#/', '') || 'home');
  if (!$(`[data-page="${currentPage}"]`)) show('home');
  document.documentElement.dataset.ready = '';
})();
