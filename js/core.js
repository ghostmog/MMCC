// Shared helpers for every game system: DOM building, form widgets, storage, search.
/* eslint-disable */
var CORE = (function () {
  const int = (v) => { const n = parseInt(v, 10); return isNaN(n) ? 0 : n; };
  const sign = (n) => (n >= 0 ? '+' : '') + n;
  const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
  const uid = () => Math.random().toString(36).slice(2, 10);

  // Key/value settings: the desktop app keeps them in a file in its folder (js/host.js); in a browser it's
  // localStorage, wrapped so it never throws (private windows, blocked storage…).
  const store = typeof HOST !== 'undefined' && HOST.app ? Object.assign({
    json(k, fallback) { try { const v = JSON.parse(HOST.settings.get(k)); return v == null ? fallback : v; } catch (e) { return fallback; } },
  }, HOST.settings) : {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
    json(k, fallback) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? fallback : v; } catch (e) { return fallback; } },
  };

  // h('div', { class, style, onclick, … }, ...children)
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = (el.className ? el.className + ' ' : '') + v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked') el[k] = v;
      else if (k === 'limit') { el._limit = v; el.classList.add('has-lim'); }
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
    return el;
  }

  // How long to wait for something that takes this long to move. (Only ever longer while a curve is being tried on
  // everything, in development: js/dev-curve.js.)
  const settle = (ms) => { const t = typeof DEVCURVE !== 'undefined' && DEVCURVE.test; return t && t.ms ? Math.max(ms, t.ms + 60) : ms; };
  const noFocus = (e) => { if (e.button === 0) e.preventDefault(); };
  // A number box's up/down arrows, done by the app: the browser's own are hidden and the app draws its own in their
  // place (css/desktop.css, number boxes). The page redraws after every change, so the next click lands on a new
  // box, and the desktop app's webview (WebKit) decides which of its own arrows was pressed from where the mouse
  // last *moved* over the box: a click could count as the other arrow, or as both and cancel out. Here the arrow
  // is taken from where the click is (top half up, bottom half down). (Not for the steppers' boxes, which have − / +.)
  // Which arrow (if any) a point is over: 'up', 'down' or ''.
  const spinBox = (el) => el && el.tagName === 'INPUT' && el.type === 'number' && !el.disabled && !el.readOnly && getComputedStyle(el).getPropertyValue('--spin').trim() === '1';
  function spinPart(el, x, y) {
    if (!spinBox(el)) return '';
    const r = el.getBoundingClientRect(), arrows = Math.min(20, r.width / 3);
    if (x < r.right - arrows || x > r.right || y < r.top || y > r.bottom) return '';
    return y < r.top + r.height / 2 ? 'up' : 'down';
  }
  // The arrow under the pointer lights up and shows the hand (data-spin, css), and while it's pressed it darkens
  // (data-spin-press). Redraws make new boxes under a pointer that hasn't moved, so refreshSpin() (called after
  // each redraw, js/shell.js) marks the box under where the pointer last was.
  let ptX = -1, ptY = -1, spinEl = null;
  function markSpin(el, part) {
    if (spinEl && spinEl !== el) { spinEl.removeAttribute('data-spin'); spinEl.removeAttribute('data-spin-press'); }
    spinEl = part ? el : null;
    if (!el) return;
    if (part) el.setAttribute('data-spin', part); else { el.removeAttribute('data-spin'); el.removeAttribute('data-spin-press'); }
  }
  function refreshSpin() {
    if (ptX < 0 || typeof document === 'undefined') return;
    const el = document.elementFromPoint(ptX, ptY);
    markSpin(el, spinPart(el, ptX, ptY));
  }
  if (typeof addEventListener === 'function') {
    addEventListener('pointermove', (e) => { ptX = e.clientX; ptY = e.clientY; markSpin(e.target, spinPart(e.target, ptX, ptY)); }, true);
    addEventListener('pointerup', () => { if (spinEl) spinEl.removeAttribute('data-spin-press'); }, true);
    addEventListener('mousedown', (e) => {
      const el = e.target;
      ptX = e.clientX; ptY = e.clientY;
      if (e.button !== 0 || !spinBox(el)) return;
      const part = spinPart(el, e.clientX, e.clientY);
      if (!part) return;
      e.preventDefault();
      if (document.activeElement !== el) el.focus({ preventScroll: true });
      const before = el.value;
      try { if (part === 'up') el.stepUp(); else el.stepDown(); } catch (err) { return; }
      if (el.value !== before) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
      // (the change redraws the page: mark the new box under the pointer as pressed)
      refreshSpin(); if (spinEl) spinEl.setAttribute('data-spin-press', '');
    }, true);
  }
  // Form widgets bound to a commit function (save + re-render). Every widget carries a data-k key so the
  // shell can put focus back on it after a re-render.
  function widgets(commit) {
    const numIn = (k, val, set, attrs) => h('input', Object.assign({ type: 'number', inputmode: 'numeric', 'data-k': k, value: val,
      oninput: (e) => { const v = e.target.value; if (v === '' || v === '-') return; set(int(v)); commit(); },
      onchange: (e) => { if (e.target.value === '') { set(0); commit(); } } }, attrs || {}));
    const textIn = (k, val, set, attrs) => h('input', Object.assign({ 'data-k': k, value: val || '', oninput: (e) => { set(e.target.value); commit(); } }, attrs || {}));
    const textArea = (k, val, set, attrs) => h('textarea', Object.assign({ 'data-k': k, oninput: (e) => { set(e.target.value); commit(); } }, attrs || {}), val || '');
    const check = (k, val, set, label, attrs) => h('label', { class: 'inline' }, h('input', Object.assign({ type: 'checkbox', 'data-k': k, checked: !!val, onchange: (e) => { set(e.target.checked); commit(); } }, attrs || {})), label);
    function stepper(k, val, set, min, max, label) {
      const clamp = (v) => Math.max(min == null ? -Infinity : min, Math.min(max == null ? Infinity : max, v));
      // The − and + buttons don't take focus when clicked (keyboard users still tab to them), so clicking them
      // doesn't light up the field's focus ring or select text.
      return h('span', { class: 'stepper' },
        h('button', { type: 'button', 'aria-label': `Decrease ${label || ''}`, disabled: min != null && int(val) <= min, onmousedown: noFocus, onclick: () => { set(clamp(int(val) - 1)); commit(); } }, '−'),
        numIn(k, val, (v) => set(clamp(v)), { min, max, 'aria-label': label }),
        h('button', { type: 'button', 'aria-label': `Increase ${label || ''}`, disabled: max != null && int(val) >= max, onmousedown: noFocus, onclick: () => { set(clamp(int(val) + 1)); commit(); } }, '+'));
    }
    // options: [[value, label, disabled]] or { group: [[…]] } ('' group = no optgroup)
    function sel(k, value, options, set, attrs) {
      const s = h('select', Object.assign({ 'data-k': k, onchange: (e) => { set(e.target.value); commit(); } }, attrs || {}));
      const addOpts = (parent, list) => list.forEach(([v, l, dis]) => parent.append(h('option', { value: v, disabled: dis }, l)));
      if (Array.isArray(options)) addOpts(s, options);
      else for (const g in options) { if (!options[g].length) continue; if (g === '') { addOpts(s, options[g]); continue; } const og = h('optgroup', { label: g }); addOpts(og, options[g]); s.append(og); }
      s.value = value == null ? '' : value;
      return s;
    }
    return { numIn, textIn, textArea, check, stepper, sel };
  }

  // Relevance for catalog search: name matches beat tag matches beat description matches.
  // Every word of the query must appear somewhere; 0 means "not a match".
  function searchScore(query, name, desc, tag) {
    const q = query.trim().toLowerCase();
    if (!q) return 1;
    const n = name.toLowerCase(), d = (desc || '').toLowerCase(), t = (tag || '').toLowerCase();
    const wordStart = (hay, w) => new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(hay);
    let score = 0;
    for (const w of q.split(/\s+/)) {
      if (n === w) score += 100;
      else if (n.startsWith(w)) score += 70;
      else if (wordStart(n, w)) score += 50;
      else if (n.includes(w)) score += 35;
      else if (wordStart(t, w)) score += 25;
      else if (wordStart(d, w)) score += 15;
      else if (d.includes(w) || t.includes(w)) score += 5;
      else return 0;
    }
    if (n === q) score += 200; else if (n.startsWith(q)) score += 60;
    return score;
  }

  function ago(ts) {
    if (!ts) return '';
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    if (m < 60 * 24) return `${Math.round(m / 60)} h ago`;
    if (m < 60 * 24 * 7) return `${Math.round(m / 1440)} d ago`;
    return new Date(ts).toLocaleDateString();
  }

  function download(name, data) {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: name });
    document.body.append(a); a.click(); a.remove();
  }

  // Typing a digit (or minus) while the pointer is over a number field fills that field, even if it isn't focused.
  // Text boxes, selects and textareas keep their keystrokes if one of them has focus.
  if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !/^[0-9-]$/.test(e.key)) return;
    const t = document.querySelector('input[type=number]:hover:not(:disabled):not([readonly])');
    const a = document.activeElement;
    if (!t || t === a) return;
    if (a && a.matches('textarea, select, [contenteditable=""], [contenteditable="true"], input:not([type=number]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button])')) return;
    e.preventDefault();
    t.focus({ preventScroll: true });
    t.value = e.key;
    t.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // The app's own message and question boxes, in place of the browser's alert() and confirm(), which the desktop
  // app's window doesn't show (they return straight away, so a confirm() there always answers no).
  //   ask(text, { ok: 'Delete', danger: true }) → Promise<boolean>: true only if the OK button is chosen
  //   tell(text) → Promise, resolved when it's closed
  //   (text can also be an element, for a box with more than a sentence in it; o.wide makes the box wider)
  // Escape (or a click outside) cancels; Enter chooses the focused button. A dangerous question starts on Cancel,
  // so a stray Enter never deletes anything.
  function dialog(text, o) {
    return new Promise((done) => {
      const prev = document.activeElement;
      const close = (v) => { removeEventListener('keydown', key, true); wrap.remove(); if (prev && prev.focus) prev.focus({ preventScroll: true }); done(v); };
      const ok = h('button', { type: 'button', class: 'btn ' + (o.danger ? 'danger-solid' : 'primary'), onclick: () => close(true) }, o.ok || 'OK');
      const cancel = o.cancel === false ? null : h('button', { type: 'button', class: 'btn', onclick: () => close(false) }, o.cancel || 'Cancel');
      const box = h('div', { class: 'ask' + (o.wide ? ' wide' : ''), role: o.cancel === false ? 'alertdialog' : 'dialog', 'aria-modal': 'true', 'aria-label': o.title || 'Question' },
        o.title ? h('h2', { class: 'ask-t' }, o.title) : null,
        typeof text === 'string' ? h('p', { class: 'ask-p' }, text) : h('div', { class: 'ask-body' }, text),
        h('div', { class: 'ask-btns' }, cancel, ok));
      const wrap = h('div', { class: 'ask-wrap', onmousedown: (e) => { if (e.target === wrap) close(false); } }, box);
      // (keys stay in the box: Escape cancels, Tab moves between its buttons, nothing else reaches the app)
      const key = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(false); }
        else if (e.key === 'Tab') {   // (through everything in the box, its buttons last, and round again)
          e.preventDefault();
          const bs = [...box.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null && !(x.type === 'radio' && !x.checked));
          const i = bs.indexOf(document.activeElement); bs[(i + (e.shiftKey ? bs.length - 1 : 1) + bs.length) % bs.length].focus();
        }
        else if (e.key === 'Enter') {   // (a button in the box presses itself; anywhere else, Enter means OK)
          const a = document.activeElement;
          if (a && a.tagName === 'BUTTON' && a !== ok && a !== cancel && box.contains(a)) return;
          e.preventDefault(); (a === cancel ? cancel : ok).click();
        }
        else return;
        e.stopImmediatePropagation();
      };
      addEventListener('keydown', key, true);
      document.body.append(wrap);
      ((o.danger && cancel) || ok).focus();
    });
  }
  const ask = (text, o) => dialog(text, o || {});
  const tell = (text, o) => dialog(text, Object.assign({ cancel: false }, o || {}));

  // Move keyboard focus to el and glide it into view (instead of the browser's jump).
  function focusSmooth(el) {
    if (!el) return;
    el.focus({ preventScroll: true });
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }

  // ------------------------------------------------------------ character art
  // A character's picture is kept inside the character itself (c.art, a small image as a data: URL), so it goes
  // wherever the character goes: browser storage, the characters folder, exported files.
  const SILHOUETTE = '<svg viewBox="0 0 100 125" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMax meet">' +
    '<path d="M50 14c-11.5 0-19 8.6-19 20.5 0 8.3 3.6 15.3 8.4 19.4l-.9 6.2c-12.7 2.6-22.8 6.8-27.6 12.1C6.4 78 4 88 3 101v24h94v-24c-1-13-3.4-23-7.9-28.8-4.8-5.3-14.9-9.5-27.6-12.1l-.9-6.2C65.4 49.8 69 42.8 69 34.5 69 22.6 61.5 14 50 14z"/></svg>';
  // The picture, or a silhouette when there isn't one.
  function art(src, cls, alt) {
    if (src) return h('img', { class: 'art ' + (cls || ''), src, alt: alt || '', draggable: 'false', decoding: 'async' });
    const el = h('span', { class: 'art art-none ' + (cls || ''), role: 'img', 'aria-label': alt ? `${alt} (no picture)` : 'No picture' });
    el.innerHTML = SILHOUETTE;
    return el;
  }
  // An image file, scaled down (at most `max` px on its longest side) and re-encoded, as a data: URL.
  async function imageToDataURL(file, max) {
    max = max || 512;
    if (!file || !/^image\//.test(file.type)) throw new Error('Not an image');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Could not read that image')); i.src = url; });
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let out = c.toDataURL('image/webp', 0.85);
      if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/jpeg', 0.85);   // browsers without WebP encoding
      return out;
    } finally { URL.revokeObjectURL(url); }
  }

  // Fit a picture to a square, the way profile pictures usually are: a dialog shows it in a square frame, where it
  // can be dragged to move it and zoomed (the slider, the mouse wheel, or + / −) until the right part fills the
  // frame. Resolves to the square picture as a data: URL (size × size pixels), or null if cancelled.
  async function cropImage(file, size) {
    size = size || 512;
    if (!file || !/^image\//.test(file.type)) throw new Error('Not an image');
    const src = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Could not read that image')); i.src = src; });
      const W = img.naturalWidth, H = img.naturalHeight;
      const pic = h('img', { class: 'crop-img', src, alt: '', draggable: 'false' });
      const view = h('div', { class: 'crop-view', tabindex: '0', 'aria-label': 'Picture: drag to move it, use the wheel or + and − to zoom' }, pic, h('div', { class: 'crop-grid', 'aria-hidden': 'true' }));
      const zoom = h('input', { type: 'range', class: 'crop-zoom', min: 1, max: 4, step: 0.01, value: 1, 'aria-label': 'Zoom' });
      const zbtn = (d, label, t) => h('button', { type: 'button', class: 'crop-zbtn', 'aria-label': t, onclick: () => zoomTo(st.z + d) }, label);
      const body = h('div', { class: 'crop' }, view,
        h('div', { class: 'crop-zrow' }, zbtn(-0.25, '−', 'Zoom out'), zoom, zbtn(0.25, '+', 'Zoom in')),
        h('p', { class: 'crop-hint' }, 'Drag the picture to move it; zoom with the slider or the mouse wheel.'));
      // st: zoom (1 = the picture just covers the frame) and where its top-left corner is, in frame pixels
      const st = { z: 1, x: 0, y: 0 };
      const V = () => view.clientWidth || 280, base = () => Math.max(V() / W, V() / H), sc = () => base() * st.z;
      const clamp = () => { const v = V(), s = sc(); st.x = Math.min(0, Math.max(v - W * s, st.x)); st.y = Math.min(0, Math.max(v - H * s, st.y)); };
      const draw = () => { clamp(); const s = sc(); pic.style.width = W * s + 'px'; pic.style.height = H * s + 'px'; pic.style.transform = `translate(${st.x}px, ${st.y}px)`; zoom.value = st.z; };
      // (zooming keeps the point at cx, cy — the frame's middle, or where the wheel is — where it is)
      function zoomTo(z, cx, cy) {
        const v = V(); cx = cx == null ? v / 2 : cx; cy = cy == null ? v / 2 : cy;
        const s1 = sc(); st.z = Math.min(4, Math.max(1, z)); const s2 = sc();
        st.x = cx - (cx - st.x) * (s2 / s1); st.y = cy - (cy - st.y) * (s2 / s1); draw();
      }
      zoom.addEventListener('input', () => zoomTo(+zoom.value));
      view.addEventListener('wheel', (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomTo(st.z * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
      view.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault(); view.setPointerCapture(e.pointerId); view.classList.add('dragging');
        const x0 = e.clientX - st.x, y0 = e.clientY - st.y;
        const move = (ev) => { st.x = ev.clientX - x0; st.y = ev.clientY - y0; draw(); };
        const up = () => { view.classList.remove('dragging'); view.removeEventListener('pointermove', move); view.removeEventListener('pointerup', up); view.removeEventListener('pointercancel', up); };
        view.addEventListener('pointermove', move); view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
      });
      // (arrow keys nudge it, + and − zoom, when the frame has focus)
      view.addEventListener('keydown', (e) => {
        const n = e.shiftKey ? 20 : 4, k = e.key;
        if (k === 'ArrowLeft') st.x += n; else if (k === 'ArrowRight') st.x -= n; else if (k === 'ArrowUp') st.y += n; else if (k === 'ArrowDown') st.y -= n;
        else if (k === '+' || k === '=') { zoomTo(st.z + 0.1); e.preventDefault(); return; } else if (k === '-') { zoomTo(st.z - 0.1); e.preventDefault(); return; } else return;
        e.preventDefault(); e.stopPropagation(); draw();
      });
      // (centred to start with, once the dialog is on screen and the frame has its size)
      requestAnimationFrame(() => { const v = V(), s = sc(); st.x = (v - W * s) / 2; st.y = (v - H * s) / 2; draw(); });
      const ok = await ask(body, { title: 'Fit your picture', ok: 'Use this picture' });
      if (!ok) return null;
      const s = sc(), side = V() / s;
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(img, -st.x / s, -st.y / s, side, side, 0, 0, size, size);
      let out = c.toDataURL('image/webp', 0.85);
      if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/jpeg', 0.85);   // browsers without WebP encoding
      return out;
    } finally { URL.revokeObjectURL(src); }
  }

  return { int, sign, cap, uid, store, h, widgets, noFocus, settle, searchScore, ago, download, focusSmooth, art, imageToDataURL, cropImage, ask, tell, refreshSpin };
})();
if (typeof module !== 'undefined') module.exports = CORE;
