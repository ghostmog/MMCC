// Development build only (./dev.sh): move and resize the Biography tab's tiles by hand, to try layouts
// (⋯ → Arrange Biography tiles…). The built-in layout is css/desktop.css's .bio; "Copy layout" gives the text to
// build a new one from. It shows only while the tool is open; the one tried last is kept on this computer until Reset. Does nothing in other builds.
/* global BIOARRANGE:true */
var BIOARRANGE = (function () {
  const on = typeof HOST !== 'undefined' && HOST.app && HOST.dev;
  const COLS = 3, ROW = 0.375, GAP = 1.125, KEY = 'bioLayoutDev';   // columns; a row step and the gap between tiles (rem)
  const TILES = { 'bio-id': 'identity', 'bio-app': 'appearance', 'bio-per': 'personality', 'bio-story': 'backstory', 'bio-notes': 'notes', 'bio-rel': 'relationships', 'bio-comp': 'complications' };
  let editing = false, panel = null, host = null;   // host: { ui, save(), redraw() } from the app

  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  const unit = () => ROW * rem();
  const layout = () => host.ui[KEY] || null;
  const bio = () => document.querySelector('#app .bio');
  const keyOf = (el) => TILES[Object.keys(TILES).find((c) => el.classList.contains(c))];
  const tiles = (box) => [...box.querySelectorAll('.card')].filter(keyOf);
  const column = (box) => (box.getBoundingClientRect().width + GAP * rem()) / COLS;
  // v moved to the nearest of the other tiles' edges, when one is within two steps (so lining up is easy)
  const snap = (v, edges) => { const near = edges.filter((e) => Math.abs(e - v) <= 2).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]; return near == null ? v : near; };

  // where the tiles are on screen now, in columns and row steps
  function measure(box) {
    const b = box.getBoundingClientRect(), u = unit(), col = column(box), gap = GAP * rem(), out = {};
    for (const el of tiles(box)) {
      const r = el.getBoundingClientRect(), y = Math.round((r.top - b.top) / u);   // (the height from the rounded edges, so neighbours never overlap)
      out[keyOf(el)] = { x: Math.round((r.left - b.left) / col), y,
        w: Math.max(1, Math.round((r.width + gap) / col)), h: Math.max(12, Math.round((r.bottom - b.top + gap) / u) - y) };
    }
    return out;
  }
  const place = (el, p) => { el.style.gridColumn = `${p.x + 1} / span ${p.w}`; el.style.gridRow = `${p.y + 1} / span ${p.h}`; };
  // after every render
  function apply(h) {
    if (!on) return;
    host = h;
    const box = bio();
    if (!box) { if (editing) stop(); return; }
    // only while the tool is open: otherwise the tiles are the built-in layout, growing with their contents
    if (!editing) return;
    const L = layout(), narrow = box.clientWidth < 53.75 * rem();
    box.classList.toggle('arranged', !!L && !narrow);
    if (narrow) return;
    if (L) for (const el of tiles(box)) if (L[keyOf(el)]) place(el, L[keyOf(el)]);
    box.classList.add('arranging');
    for (const el of tiles(box)) addGrips(box, el);
    mark(box);
  }
  // (until something is dragged, the built-in layout stays as it is: what's shown is only measured from it)
  const current = (box) => layout() || measure(box);
  function addGrips(box, el) {
    if (el.querySelector(':scope > .ba-cover')) return;
    const cover = document.createElement('div'); cover.className = 'ba-cover';
    const tag = document.createElement('span'); tag.className = 'ba-tag';
    const grip = document.createElement('span'); grip.className = 'ba-grip'; grip.title = 'Drag to resize';
    cover.append(tag, grip); el.append(cover);
    const key = keyOf(el);
    const label = () => { const p = current(box)[key]; tag.textContent = `${el.querySelector('h2').textContent} · ${p.w}/${COLS} wide · ${Math.round(p.h * unit() - GAP * rem())}px tall`; };
    label();
    cover.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (!layout()) {
        host.ui[KEY] = measure(box);
        box.classList.add('arranged');
        for (const t of tiles(box)) place(t, layout()[keyOf(t)]);
      }
      const sizing = e.target === grip, start = Object.assign({}, layout()[key]), u = unit(), col = column(box);
      const others = Object.entries(layout()).filter(([k]) => k !== key).map(([, p]) => p);
      const tops = [0].concat(others.map((p) => p.y), others.map((p) => p.y + p.h)), bottoms = others.map((p) => p.y + p.h).concat(others.map((p) => p.y));
      const sc = box.closest('.app-main') || document.scrollingElement, s0 = sc.scrollTop, x0 = e.clientX, y0 = e.clientY;
      cover.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const dx = Math.round((ev.clientX - x0) / col), dy = Math.round((ev.clientY - y0 + sc.scrollTop - s0) / u), p = layout()[key];
        if (sizing) { p.w = Math.min(COLS - start.x, Math.max(1, start.w + dx)); p.h = Math.max(12, snap(start.y + start.h + dy, bottoms) - start.y); }
        else {   // (either its top or its bottom can catch on another tile)
          const y = start.y + dy, byTop = snap(y, tops), byEnd = snap(y + start.h, bottoms) - start.h;
          p.x = Math.min(COLS - start.w, Math.max(0, start.x + dx)); p.y = Math.max(0, byTop !== y ? byTop : byEnd);
        }
        place(el, p); label(); mark(box);
      };
      const up = () => { cover.removeEventListener('pointermove', move); cover.removeEventListener('pointerup', up); cover.removeEventListener('pointercancel', up); host.save(); };
      cover.addEventListener('pointermove', move); cover.addEventListener('pointerup', up); cover.addEventListener('pointercancel', up);
    });
  }
  // overlapping tiles turn red, and the panel shows the layout as text
  function mark(box) {
    const L = current(box), hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const el of tiles(box)) { const k = keyOf(el); el.classList.toggle('ba-over', Object.keys(L).some((o) => o !== k && hit(L[o], L[k]))); }
    if (panel) panel.querySelector('textarea').value = JSON.stringify(L);
  }
  function button(label, fn) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = label;
    b.addEventListener('click', () => fn(b)); return b;
  }
  function start(h) {
    if (!on) return;
    host = h;
    if (!bio()) return;
    editing = true;
    if (!panel) {
      panel = document.createElement('div'); panel.className = 'ba-panel';
      const t = document.createElement('b'); t.textContent = 'Arrange tiles (development only)';
      const p = document.createElement('p'); p.textContent = 'Drag a tile to move it; drag its bottom-right corner to resize. Overlapping tiles turn red. Your layout shows only while this is open.';
      const out = document.createElement('textarea'); out.readOnly = true; out.rows = 3; out.setAttribute('aria-label', 'Layout');
      const row = document.createElement('div'); row.className = 'ba-btns';
      row.append(
        button('Copy layout', (b) => { out.select(); (navigator.clipboard ? navigator.clipboard.writeText(out.value) : Promise.reject()).catch(() => document.execCommand('copy')).then(() => { b.textContent = 'Copied'; }); }),
        button('Reset', () => { delete host.ui[KEY]; host.save(); host.redraw(); }),
        button('Done', stop));
      panel.append(t, p, out, row);
      document.body.append(panel);
    }
    host.redraw();
  }
  function stop() {
    if (!editing) return;
    editing = false;
    if (panel) { panel.remove(); panel = null; }
    document.querySelectorAll('.ba-cover').forEach((x) => x.remove());
    document.querySelectorAll('.ba-over').forEach((x) => x.classList.remove('ba-over'));
    if (bio()) host.redraw();   // (back to the built-in layout)
  }
  return { on, apply, start, stop };
})();
