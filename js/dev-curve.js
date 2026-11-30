// Development only (./dev.sh): try an animation curve on everything in the app that moves. The status bar's Curves
// button opens it. It's only for looking: nothing is saved, and closing it (or reloading) puts everything back.
//
// There are two parts. The first is in the app's own window, and gives everything the curve while it's being tried
// (and, if asked to, one length):
//   • element.animate(): its easing (and its duration) are swapped as it's called (js/ease-fix.js, underneath, sees
//     that the desktop app's webview follows it)
//   • CSS transitions and animations: a stylesheet that outranks every other sets their timing functions. (It can't
//     set lengths: that would make things move that don't. Each is given its length as it starts instead.)
//   • the browser's smooth scrolling (behavior: 'smooth'), whose curve can't be set: done here instead
//   • the desktop app's mouse wheel (js/smooth-scroll.js), which asks for `test`
// Things that repeat (a spinner, a flashing tab) get the curve but keep their length. What the app does a set time
// after something moves waits for it, if it's made longer (CORE.settle).
// The second is the tool itself. At another screen size it's on the page around the app (dev/device.html), which
// loads this file too, and works the app in the frame; there's no HOST there, so the first part does nothing.
/* eslint-disable */
var DEVCURVE = (function () {
  const on = typeof HOST !== 'undefined' && HOST.dev;
  const here = document.currentScript ? document.currentScript.src : location.href;
  const cssOf = (c) => `cubic-bezier(${c.map((x) => +x.toFixed(3)).join(', ')})`;
  // How far along (0 to 1, or past either) the curve is at time t (0 to 1), as CSS works it out.
  function at(c, t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const b = (p1, p2, s) => 3 * p1 * s * (1 - s) * (1 - s) + 3 * p2 * s * s * (1 - s) + s * s * s;
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (b(c[0], c[2], mid) < t) lo = mid; else hi = mid; }
    return b(c[1], c[3], (lo + hi) / 2);
  }

  // ------------------------------------------------------------ in the app: everything takes the curve
  let test = null;   // { c: [x1, y1, x2, y2], ms: one length for everything, or null for their own }, while it's on
  const SCROLL_MS = 400;   // how long a scroll takes when no length is set (the browser's own isn't known)
  let sheet = null;
  function set(v) {
    if (!on) return;
    test = v ? { c: v.c.slice(), ms: v.ms || null } : null;
    if (!sheet) { sheet = document.createElement('style'); document.head.append(sheet); }
    // (in a layer, as an !important there outranks every one that isn't in a layer, however specific)
    sheet.textContent = test ? `@layer dev-curve { *, *::before, *::after { transition-timing-function: ${cssOf(test.c)} !important; animation-timing-function: ${cssOf(test.c)} !important; } }` : '';
  }
  if (on) {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, timing) {
      if (!test) return animate.apply(this, arguments);
      const t = typeof timing === 'number' ? { duration: timing } : Object.assign({}, timing);
      t.easing = cssOf(test.c);
      if (test.ms && t.duration && !(t.iterations > 1)) t.duration = test.ms;
      const plain = (f) => { const o = Object.assign({}, f); delete o.easing; return o; };   // (a keyframe can have its own, too)
      return animate.call(this, Array.isArray(frames) ? frames.map(plain) : frames && plain(frames), t);
    };
    const started = (e, mine) => {
      if (!test || !test.ms || !e.target.getAnimations) return;
      for (const a of e.target.getAnimations({ subtree: true })) {
        const f = a.effect;
        if (f && f.target === e.target && (f.pseudoElement || '') === (e.pseudoElement || '') && mine(a) && !(f.getTiming().iterations > 1)) f.updateTiming({ duration: test.ms });
      }
    };
    addEventListener('transitionrun', (e) => started(e, (a) => a.transitionProperty === e.propertyName), true);
    addEventListener('animationstart', (e) => started(e, (a) => a.animationName === e.animationName), true);

    // Smooth scrolling. (native: the browser's own scrollTo, always at once here)
    const native = Element.prototype.scrollTo, by = Element.prototype.scrollBy, into = Element.prototype.scrollIntoView;
    const winTo = window.scrollTo, winBy = window.scrollBy;
    const jump = (el, left, top) => native.call(el, { left, top, behavior: 'instant' });
    const gliding = new Map();   // scrolling box → the frame it's waiting for
    const stop = (el) => { cancelAnimationFrame(gliding.get(el)); gliding.delete(el); };
    function glide(el, left, top) {
      stop(el);
      const { c, ms } = test, x = el.scrollLeft, y = el.scrollTop, t0 = performance.now();
      const step = () => {
        const p = (performance.now() - t0) / (ms || SCROLL_MS), k = at(c, p);
        jump(el, x + (left - x) * k, y + (top - y) * k);
        if (p < 1) gliding.set(el, requestAnimationFrame(step)); else gliding.delete(el);
      };
      gliding.set(el, requestAnimationFrame(step));
    }
    // (scrolling by hand takes over)
    for (const type of ['wheel', 'pointerdown', 'touchstart']) addEventListener(type, () => [...gliding.keys()].forEach(stop), { capture: true, passive: true });
    const smooth = (o) => test && o && typeof o === 'object' && o.behavior === 'smooth';
    const num = (v, or) => (v == null ? or : +v);
    Element.prototype.scrollTo = Element.prototype.scroll = function (o) {
      if (smooth(o)) glide(this, num(o.left, this.scrollLeft), num(o.top, this.scrollTop)); else native.apply(this, arguments);
    };
    Element.prototype.scrollBy = function (o) {
      if (smooth(o)) glide(this, this.scrollLeft + num(o.left, 0), this.scrollTop + num(o.top, 0)); else by.apply(this, arguments);
    };
    const page = () => document.scrollingElement || document.documentElement;
    window.scrollTo = window.scroll = function (o) { if (smooth(o)) page().scrollTo(o); else winTo.apply(window, arguments); };
    window.scrollBy = function (o) { if (smooth(o)) page().scrollBy(o); else winBy.apply(window, arguments); };
    // (the browser works out where every box around it goes; then they're put back, to glide there)
    Element.prototype.scrollIntoView = function (o) {
      if (!smooth(o)) { into.apply(this, arguments); return; }
      const boxes = [];
      for (let n = this.parentElement; n; n = n.parentElement) { stop(n); boxes.push([n, n.scrollLeft, n.scrollTop]); }
      into.call(this, Object.assign({}, o, { behavior: 'instant' }));
      for (const [n, x, y] of boxes) {
        const left = n.scrollLeft, top = n.scrollTop;
        if (left !== x || top !== y) { jump(n, x, y); glide(n, left, top); }
      }
    };
  }

  // ------------------------------------------------------------ the tool
  const PRESETS = [['Glide', [.22, 1, .36, 1]], ['Snap', [0, 1.087, .221, .926]], ['Smooth', [.45, 0, .2, 1]], ['Ease in-out', [.65, 0, .35, 1]], ['Overshoot', [.34, 1.56, .64, 1]], ['Linear', [0, 0, 1, 1]]];
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const k in props || {}) { if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]); else if (k in n && k !== 'list') n[k] = props[k]; else n.setAttribute(k, props[k]); }
    n.append(...kids);
    return n;
  };
  let tool = null, engine = null;   // (engine: the DEVCURVE of the window the app's in)
  const tell = () => document.querySelectorAll('.sb-curves').forEach((b) => b.setAttribute('aria-expanded', tool ? 'true' : 'false'));
  function close() {
    if (!tool) return;
    tool.remove(); tool = null;
    const e = engine(); if (e) e.set(null);
    tell();
  }
  function open() {
    if (!document.getElementById('dev-curve-css')) document.head.append(el('link', { id: 'dev-curve-css', rel: 'stylesheet', href: new URL('../dev/curve.css', here).href }));
    const st = { c: PRESETS[0][1].slice(), len: false, ms: 300, apply: false };
    // ---- the graph
    const W = 200, H = 250, px = (x) => 20 + x * 160, py = (y) => 195 - y * 140;   // (y 0 → 195, y 1 → 55)
    const svgEl = (tag, attrs) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cv-graph' });
    const arms = [0, 1].map(() => svgEl('line', { class: 'cv-arm' })), path = svgEl('path', { class: 'cv-path' });
    const dots = [0, 1].map(() => svgEl('circle', { r: 7, class: 'cv-h' }));
    const grabs = [0, 1].map(() => svgEl('circle', { r: 16, class: 'cv-grab' }));   // (larger than the dots, and invisible)
    svg.append(svgEl('rect', { x: px(0), y: py(1), width: 160, height: 140, class: 'cv-box' }), svgEl('line', { x1: px(0), y1: py(0), x2: px(1), y2: py(1), class: 'cv-diag' }), ...arms, path, ...dots, ...grabs);
    // (the drag follows the pointer anywhere in the window: the desktop app's webview doesn't reliably hand a
    // captured pointer back to part of an SVG)
    grabs.forEach((g, i) => g.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const move = (e) => {
        const r = svg.getBoundingClientRect();
        st.c[2 * i] = Math.min(1, Math.max(0, ((e.clientX - r.left) * W / r.width - 20) / 160));
        st.c[2 * i + 1] = Math.min(1.35, Math.max(-.35, (195 - (e.clientY - r.top) * H / r.height) / 140));
        change();
      };
      const up = () => { for (const t of ['pointermove', 'pointerup', 'pointercancel']) removeEventListener(t, t === 'pointermove' ? move : up, true); svg.classList.remove('dragging'); play(); };
      addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
      svg.classList.add('dragging'); move(ev);
    }));
    // ---- the rest
    const read = el('code', { className: 'cv-read', title: 'Click to select it' }), dot = el('div', { className: 'cv-dot' }), state = el('p', { className: 'cv-state', role: 'status' });
    const applyIn = el('input', { type: 'checkbox', onchange: () => { st.apply = applyIn.checked; draw(); } });
    const lenIn = el('input', { type: 'checkbox', onchange: () => { st.len = lenIn.checked; change(); play(); } });
    const msIn = el('input', { type: 'range', min: '60', max: '2000', step: '10', 'aria-label': 'Length', oninput: () => { st.ms = +msIn.value; st.len = true; change(); }, onchange: () => play() });
    // The length, to type: as it's typed if it's one that can be used, and tidied up once it's done (Enter, or going
    // elsewhere). Emptied, everything goes back to its own. ↑ and ↓ change it by 10, or 100 with Shift. It can be
    // longer than the slider goes. (It isn't a number box: the app draws its own arrows on those.)
    const MIN = 10, MOST = 10000, setLen = (ms) => { st.ms = Math.min(MOST, Math.max(MIN, Math.round(ms))); st.len = true; };
    const typed = () => (/^\s*\d+(\.\d+)?\s*(ms)?\s*$/i.test(msBox.value) ? parseFloat(msBox.value) : null);
    const msBox = el('input', { type: 'text', inputMode: 'numeric', className: 'cv-ms', placeholder: 'own', title: 'Length in milliseconds. Leave it empty for everything to keep its own', 'aria-label': 'Length in milliseconds', autocomplete: 'off', spellcheck: false,
      onfocus: () => msBox.select(),
      oninput: () => { const n = typed(); if (n != null && n >= MIN && n <= MOST) { setLen(n); change(); } },
      onchange: () => {
        const n = typed();
        if (n != null) { setLen(n); change(); } else if (!msBox.value.trim()) { st.len = false; change(); }
        tidy(); play();
      },
      onkeydown: (e) => {
        e.stopPropagation();   // (the app's own shortcuts, like undo, aren't for this)
        if (e.key === 'Enter') { e.preventDefault(); msBox.blur(); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const n = typed();
          setLen((n == null ? st.ms : n) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 100 : 10)); change(); tidy();
        }
      } });
    const tidy = () => { msBox.value = st.len ? st.ms : ''; };
    let demo = null;
    const play = () => {
      if (demo) demo.cancel();
      // (the curve's on the keyframe, as the desktop app's webview needs: js/ease-fix.js isn't on dev/device.html)
      demo = dot.animate([{ transform: 'none', easing: cssOf(st.c) }, { transform: `translateX(${dot.parentElement.clientWidth - dot.offsetWidth - 4}px)` }], { duration: st.len ? st.ms : SCROLL_MS, fill: 'forwards' });
    };
    const change = () => { st.apply = true; draw(); };   // (changing anything tries it)
    function draw() {
      const c = st.c, ends = [[0, 0], [1, 1]];
      path.setAttribute('d', `M${px(0)} ${py(0)} C${px(c[0])} ${py(c[1])} ${px(c[2])} ${py(c[3])} ${px(1)} ${py(1)}`);
      for (const i of [0, 1]) {
        const x = px(c[2 * i]), y = py(c[2 * i + 1]);
        for (const [k, v] of [['x1', px(ends[i][0])], ['y1', py(ends[i][1])], ['x2', x], ['y2', y]]) arms[i].setAttribute(k, v);
        for (const n of [dots[i], grabs[i]]) { n.setAttribute('cx', x); n.setAttribute('cy', y); }
      }
      read.textContent = cssOf(c);
      applyIn.checked = st.apply; lenIn.checked = st.len; msIn.value = st.ms;
      if (document.activeElement !== msBox) tidy();   // (not while it's being typed in)
      const e = engine();
      if (e) e.set(st.apply ? { c, ms: st.len ? st.ms : null } : null);
      state.textContent = !e ? 'The app is still loading.' : st.apply ? 'Everything in the app is using this curve.' : 'The app is using its own curves.';
      tool.classList.toggle('trying', !!e && st.apply);
    }
    const btn = (label, fn, cls) => el('button', { type: 'button', className: 'cv-btn' + (cls ? ' ' + cls : ''), onclick: fn }, label);
    tool = el('div', { className: 'curve-tool', role: 'dialog', 'aria-label': 'Animation curves' },
      el('div', { className: 'cv-head' }, el('b', {}, 'Animation curves'), el('button', { type: 'button', className: 'cv-x', title: 'Close, and go back to the app’s own curves', 'aria-label': 'Close', onclick: close }, '×')),
      svg, read,
      el('div', { className: 'cv-presets' }, ...PRESETS.map(([l, c]) => btn(l, () => { st.c = c.slice(); change(); play(); }))),
      el('div', { className: 'cv-len' }, el('label', { title: 'Give everything this length (things that repeat keep theirs)' }, lenIn, 'Length'), msIn, el('span', { className: 'cv-msbox' }, msBox, 'ms')),
      el('div', { className: 'cv-track' }, dot),
      el('label', { className: 'cv-apply' }, applyIn, 'Use on everything in the app'), state,
      el('div', { className: 'cv-foot' }, btn('▶ Play sample', play, 'main'), btn('Reset', () => { Object.assign(st, { c: PRESETS[0][1].slice(), len: false, ms: 300, apply: false }); draw(); tidy(); })));
    document.body.append(tool);
    draw(); tell();
  }
  // The button that opens and closes it. of(): the DEVCURVE of the window the app's in.
  function button(of) {
    engine = of || (() => api);
    return el('button', { type: 'button', className: 'sb-curves', title: 'Development: try an animation curve on the whole app (nothing is saved)', 'aria-expanded': tool ? 'true' : 'false', onclick: () => (tool ? close() : open()) }, 'Curves');
  }

  const api = { on, set, at, button, close, SCROLL_MS, get test() { return test; } };
  return api;
})();
