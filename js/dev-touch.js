// Development only (./dev.sh): while the app is shown at another screen size (js/dev-view.js), the mouse acts as a
// finger. Nothing here runs otherwise.
//
//  • Dragging scrolls, and a flick keeps going. As on a phone, CSS touch-action decides: where it allows a scroll
//    that way, the browser takes the gesture and the app gets pointercancel; where it doesn't, the app gets the drag.
//  • A tap sends what a phone's does: touch pointer events, then (once lifted) mouseover, mousedown, mouseup, click.
//  • A long press opens whatever a right-click would. (A real right-click is left alone, for the inspector.)
//  • There's no hovering. What was tapped last counts as hovered until the next tap, as it does on phones, so :hover
//    styles are matched that way too. Media queries see a touch screen (hover: none, pointer: coarse).
//  • Scrollbars take up no room, and a circle shows where the finger is.
//
// Not covered: more than one finger, touchstart and the like (the app uses pointer events, and touchmove only to stop
// a scroll before it starts, which is covered), the on-screen
// keyboard, and selecting text by long press. Drop-down lists, sliders, and the text field you're already in get
// the mouse as it is, as the browser's own handling of those can't be set off from here: drags on them don't scroll.
//
// It loads before everything else that listens for the mouse (js/boot.js), so it's first to see each event. The
// events it makes itself aren't trusted (isTrusted), which is how it tells them from the mouse's.
/* eslint-disable */
(function () {
  if (typeof HOST === 'undefined' || !HOST.dev || window.parent === window) return;
  const SLOP = 10;        // how far (px) a finger moves before it's a drag, not a tap
  const LONG = 500;       // how long (ms) a finger stays put before it's a long press
  const GLIDE = 325;      // how slowly a flick dies away (ms; its speed falls by about two thirds in this time)
  const FASTEST = 5;      // a flick's top speed (px per ms)
  const now = () => performance.now();

  // ------------------------------------------------------------ the events a finger makes
  const common = (e, more) => Object.assign({ bubbles: true, cancelable: true, composed: true, view: window, clientX: e.clientX, clientY: e.clientY,
    screenX: e.screenX, screenY: e.screenY, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey }, more);
  // (the mouse's own pointerId, so the app's setPointerCapture works)
  const pointer = (type, el, e, more) => el.dispatchEvent(new PointerEvent(type, common(e, Object.assign({ pointerId: e.pointerId, pointerType: 'touch', isPrimary: true, width: 24, height: 24 }, more))));
  const mouse = (type, el, e, more) => el.dispatchEvent(new MouseEvent(type, common(e, more)));
  // Where the finger's events go: whatever has captured it, or else what it first touched.
  const target = (e) => (g.captured && g.captured.isConnected ? g.captured : g.start.isConnected ? g.start : e.target);

  // ------------------------------------------------------------ hover
  let over = null;   // what was tapped last
  const chain = (el) => { const out = []; for (; el && el.nodeType === 1; el = el.parentElement) out.push(el); return out; };
  function markHover(el) {
    const keep = new Set(chain(el));
    document.querySelectorAll('[data-hover]').forEach((x) => { if (!keep.has(x)) x.removeAttribute('data-hover'); });
    keep.forEach((x) => x.setAttribute('data-hover', ''));
  }
  function hoverTo(el, e) {
    if (el !== over) {
      const was = over && over.isConnected ? over : null, a = chain(was), b = chain(el);
      if (was) { mouse('mouseout', was, e, { relatedTarget: el }); for (const x of a) if (!b.includes(x)) mouse('mouseleave', x, e, { bubbles: false, cancelable: false, relatedTarget: el }); }
      mouse('mouseover', el, e, { relatedTarget: was });
      for (const x of b.reverse()) if (!a.includes(x)) mouse('mouseenter', x, e, { bubbles: false, cancelable: false, relatedTarget: was });
      over = el;
    }
    markHover(el);
    mouse('mousemove', el, e);
  }
  // Make the stylesheets, and matchMedia, see a touch screen.
  const asTouch = (q) => q.replace(/\((any-)?(hover\s*:\s*none|pointer\s*:\s*coarse)\)/g, '(min-width: 0)').replace(/\((any-)?(hover(\s*:\s*hover)?|pointer\s*:\s*(fine|none))\)/g, '(max-width: 0)');
  function convert(rules) {
    for (const r of rules) {
      if (r.selectorText && r.selectorText.includes(':hover')) r.selectorText = r.selectorText.replace(/:hover\b/g, '[data-hover]');
      if (r.media && asTouch(r.media.mediaText) !== r.media.mediaText) r.media.mediaText = asTouch(r.media.mediaText);
      if (r.cssRules) convert(r.cssRules);
    }
  }
  const realMatch = window.matchMedia.bind(window);
  window.matchMedia = (q) => realMatch(asTouch(String(q)));

  // ------------------------------------------------------------ scrolling
  // Which ways a finger on el may scroll, and the box it would scroll each way. Every element from el up to that
  // box has its say (touch-action). dx, dy: how far the finger has moved, so a box already at its end passes the
  // scroll on to the one around it.
  function scrollers(el, dx, dy) {
    const may = { x: true, y: true }, box = { x: null, y: null }, page = document.scrollingElement;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n), ta = cs.touchAction || 'auto', free = /auto|manipulation/.test(ta);
      if (!box.x && !free && !/pan-(x|left|right)/.test(ta)) may.x = false;
      if (!box.y && !free && !/pan-(y|up|down)/.test(ta)) may.y = false;
      const can = (flow, size, room, at, d) => (n === page || /auto|scroll/.test(flow)) && size > room + 1 && (d > 0 ? at > 0 : at < size - room - 1);
      if (may.x && !box.x && can(cs.overflowX, n.scrollWidth, n.clientWidth, n.scrollLeft, dx)) box.x = n;
      if (may.y && !box.y && can(cs.overflowY, n.scrollHeight, n.clientHeight, n.scrollTop, dy)) box.y = n;
    }
    return { may, box };
  }
  // Scroll one way, keeping the fraction of a pixel that's left over for next time. False once it's at its end.
  // (A redraw swaps the box for a new one with the same data-scroll.)
  function scrollBy(s, axis, d) {
    if (!s.box[axis]) return false;
    if (!s.box[axis].isConnected) s.box[axis] = s.box[axis].dataset.scroll ? document.querySelector(`[data-scroll="${CSS.escape(s.box[axis].dataset.scroll)}"]`) : null;
    const el = s.box[axis], prop = axis === 'x' ? 'scrollLeft' : 'scrollTop';
    if (!el) return false;
    const want = s.rest[axis] + d, whole = Math.trunc(want), was = el[prop];
    s.rest[axis] = want - whole;
    if (!whole) return true;
    el.scrollBy({ left: axis === 'x' ? whole : 0, top: axis === 'y' ? whole : 0, behavior: 'instant' });
    return el[prop] !== was;
  }
  let gliding = 0;
  const stopGlide = () => { const was = gliding !== 0; cancelAnimationFrame(gliding); gliding = 0; return was; };
  function glide(s, v) {
    let last = now();
    const step = () => {
      const t = now(), dt = Math.min(64, t - last), fade = Math.exp(-dt / GLIDE);
      last = t; gliding = 0;
      for (const axis of ['x', 'y']) {
        if (!v[axis]) continue;
        const d = v[axis] * GLIDE * (1 - fade);   // (how far it goes in dt as it slows)
        v[axis] *= fade;
        if (!scrollBy(s, axis, d) || Math.abs(v[axis]) < 0.02) v[axis] = 0;
      }
      if (v.x || v.y) gliding = requestAnimationFrame(step);
    };
    gliding = requestAnimationFrame(step);
  }

  // ------------------------------------------------------------ the gesture
  // g: what the finger is doing. mode: 'press' (could still be anything), 'scroll', 'app' (a drag that's the app's),
  // 'over' (nothing more to come from it) or 'native' (left to the browser).
  let g = null, dropClick = false;
  const isText = (el) => el.matches('textarea, [contenteditable=""], [contenteditable="true"]') || (el.tagName === 'INPUT' && !/^(button|checkbox|color|file|image|radio|range|reset|submit)$/.test(el.type));
  const isNative = (el) => !!el.closest('select, option, input[type="range"]') || (isText(el) && document.activeElement === el);

  // A tap shows no keyboard focus ring (:focus-visible). The browser never sees a tap's mouse press, so it would
  // take any focus set by script, here or when the app redraws, for the keyboard's. Text fields always show theirs.
  let keys = false;   // (whether the keyboard was used last)
  const realFocus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (o) { return realFocus.call(this, keys || isText(this) ? o : Object.assign({ focusVisible: false }, o)); };
  addEventListener('keydown', (e) => { if (!/^(Control|Shift|Alt|Meta)$/.test(e.key)) keys = true; }, true);

  function down(e) {
    dropClick = false;
    keys = false;
    const caught = stopGlide();   // (a touch that stops a flick does nothing else)
    g = { mode: 'press', start: e.target, captured: null, x0: e.clientX, y0: e.clientY, tap: !caught, quiet: false, trail: [], scroll: null, long: 0 };
    if (isNative(e.target)) { g.mode = 'native'; return; }
    e.stopImmediatePropagation();
    // (if the app prevents this, a tap sends no mousedown or mouseup, though it still clicks)
    g.quiet = !pointer('pointerdown', g.start, e, { button: 0, buttons: 1, pressure: 0.5 });
    const mine = g;
    g.long = setTimeout(() => {
      if (g !== mine || g.mode !== 'press' || !g.tap) return;
      g.tap = false;
      // (something opened, unless the app says it only stopped the menu, and is keeping the touch: js/mm/bench.js)
      const menu = new MouseEvent('contextmenu', common(e, { button: 0 }));
      if (g.start.isConnected && !g.start.dispatchEvent(menu) && !menu.keepTouch) cancel(e);
    }, LONG);
  }
  // The gesture isn't the app's any more.
  function cancel(e, mode) {
    const el = target(e);
    clearTimeout(g.long);
    g.mode = mode || 'over'; g.tap = false;
    pointer('pointercancel', el, e, { cancelable: false, button: 0, buttons: 0 });
    try { if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch (err) {}
  }
  function move(e) {
    e.stopImmediatePropagation();
    if (!(e.buttons & 1)) { lift(e, true); return; }   // (let go somewhere the page couldn't see)
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (g.mode === 'press') {
      if (Math.hypot(dx, dy) < SLOP) return;
      clearTimeout(g.long); g.tap = false;
      const { may, box } = scrollers(g.start.isConnected ? g.start : e.target, dx, dy), sideways = Math.abs(dx) > Math.abs(dy);
      // (a page can stop a scroll before it starts, by preventing the first touchmove)
      const keep = !g.start.dispatchEvent(new Event('touchmove', { bubbles: true, cancelable: true }));
      if (!keep && (sideways ? may.x : may.y)) {
        // Mostly straight: it only scrolls that way.
        if (Math.abs(dx) > 2 * Math.abs(dy)) box.y = null;
        else if (Math.abs(dy) > 2 * Math.abs(dx)) box.x = null;
        cancel(e, 'scroll');
        g.scroll = { box, rest: { x: 0, y: 0 } };
        g.trail = [{ t: now(), x: e.clientX, y: e.clientY }];
        return;   // (it starts from here, so it doesn't jump by the distance it took to tell)
      }
      g.mode = 'app';
    }
    if (g.mode === 'app') pointer('pointermove', target(e), e, { button: -1, buttons: 1, pressure: 0.5 });
    else if (g.mode === 'scroll') {
      const last = g.trail[g.trail.length - 1];
      scrollBy(g.scroll, 'x', last.x - e.clientX); scrollBy(g.scroll, 'y', last.y - e.clientY);
      g.trail.push({ t: now(), x: e.clientX, y: e.clientY });
      while (g.trail.length > 2 && now() - g.trail[0].t > 100) g.trail.shift();
    }
  }
  function lift(e, lost) {
    clearTimeout(g.long);
    const was = g.mode;
    if (was === 'scroll' && !lost) {
      // A flick: it was still moving when it was let go.
      const a = g.trail[0], b = g.trail[g.trail.length - 1], dt = b.t - a.t;
      if (dt > 0 && now() - b.t < 60) {
        const speed = (d) => Math.max(-FASTEST, Math.min(FASTEST, d / Math.max(dt, 16)));
        const v = { x: speed(a.x - b.x), y: speed(a.y - b.y) };
        for (const axis of ['x', 'y']) if (!g.scroll.box[axis] || Math.abs(v[axis]) < 0.1) v[axis] = 0;
        if ((v.x || v.y) && !realMatch('(prefers-reduced-motion: reduce)').matches) glide(g.scroll, v);
      }
    } else if (was === 'press' || was === 'app') {
      if (lost) cancel(e); else pointer('pointerup', target(e), e, { button: 0, buttons: 0 });
    }
    dropClick = !g.tap;
    if (lost) { g = null; return; }
    g.mode = 'lifted';   // (the browser's mouseup and click are still to come)
  }
  // The end of a tap: the mouse events a phone sends once the finger's up, and what a press does (moving the focus).
  // The click itself is the browser's own, so it can do what only a real one can (open a file picker, say).
  function tap(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el) return;
    hoverTo(el, e);
    if (!g.quiet) {
      if (mouse('mousedown', el, e, { button: 0, buttons: 1, detail: e.detail })) {
        const f = el.closest('input, textarea, select, button, a[href], summary, [tabindex], [contenteditable=""], [contenteditable="true"]');
        if (f && !f.disabled) {
          f.focus({ preventScroll: true });
          if (isText(f)) try { f.setSelectionRange(f.value.length, f.value.length); } catch (err) {}   // (number boxes can't)
        } else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      }
      if (el.isConnected) mouse('mouseup', el, e, { button: 0, buttons: 0, detail: e.detail });
    }
    // (the click may redraw the page: what's there now is what's hovered)
    const { clientX, clientY } = e;
    requestAnimationFrame(() => requestAnimationFrame(() => markHover(document.elementFromPoint(clientX, clientY))));
  }

  // ------------------------------------------------------------ the mouse
  const on = (types, fn) => types.forEach((type) => addEventListener(type, (e) => { if (e.isTrusted) fn(e); }, { capture: true, passive: false }));
  const stop = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
  const active = () => g && g.mode !== 'lifted';
  const isMouse = (e) => e.pointerType === 'mouse';   // (a real touch screen needs no help)

  on(['pointerdown'], (e) => { if (!isMouse(e)) return; dot(e, true); if (e.button === 0) down(e); });
  on(['pointermove'], (e) => {
    if (!isMouse(e)) return;
    dot(e, !!(e.buttons & 1));
    if (g && g.mode === 'native' && !(e.buttons & 1)) g = null;   // (let go over a drop-down's list, which the page can't see)
    if (!active()) e.stopImmediatePropagation();
    else if (g.mode !== 'native') move(e);
  });
  on(['pointerup'], (e) => {
    if (!isMouse(e)) return;
    dot(e, false);
    if (e.button !== 0 || !active() || g.mode === 'native') return;
    e.stopImmediatePropagation(); lift(e);
  });
  on(['pointercancel'], (e) => {
    if (!isMouse(e) || !active() || g.mode === 'native') return;
    e.stopImmediatePropagation(); lift(e, true);
  });
  on(['gotpointercapture'], (e) => { if (g) g.captured = e.target; });
  on(['lostpointercapture'], (e) => { if (g && g.captured === e.target) g.captured = null; });
  on(['mousedown'], (e) => { if (e.button === 0 && g && g.mode !== 'native') stop(e); });
  on(['mouseup'], (e) => {
    if (e.button !== 0 || !g) return;
    if (g.mode !== 'native') { e.stopImmediatePropagation(); if (g.tap) tap(e); }
    g = null;
  });
  // (detail is 0 for a click that came from the keyboard)
  on(['click', 'dblclick'], (e) => { if (dropClick && e.detail > 0) stop(e); });
  on(['dragstart', 'selectstart'], (e) => { if (g && g.mode !== 'native') stop(e); });
  on(['mousemove', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave'], (e) => {
    if (e.type === 'mouseout' && !e.relatedTarget) finger.hidden = true;   // (it's left the screen)
    if (!(g && g.mode === 'native')) e.stopImmediatePropagation();
  });
  addEventListener('blur', () => { if (g) clearTimeout(g.long); });

  // ------------------------------------------------------------ what you see
  const finger = document.createElement('div');
  finger.id = 'dev-finger'; finger.hidden = true;
  function dot(e, pressed) {
    finger.hidden = false;
    finger.classList.toggle('down', pressed);
    finger.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  }
  const css = document.createElement('style');
  css.textContent = `
    *, *::before, *::after { cursor: none !important; scrollbar-width: none !important; }
    *::-webkit-scrollbar { display: none !important; }
    #dev-finger { position: fixed; left: -14px; top: -14px; z-index: 2147483647; width: 28px; height: 28px; border-radius: 50%; pointer-events: none;
      background: rgba(128, 140, 165, .35); border: 1.5px solid rgba(255, 255, 255, .75); box-shadow: 0 0 0 1px rgba(0, 0, 0, .45); }
    #dev-finger.down { background: rgba(80, 140, 255, .6); }
    #dev-finger[hidden] { display: none; }
    @media print { #dev-finger { display: none; } }`;
  addEventListener('DOMContentLoaded', () => {
    for (const sheet of document.styleSheets) try { convert(sheet.cssRules); } catch (err) { console.error('Could not convert a stylesheet to touch', err); }
    document.head.append(css); document.body.append(finger);
  });
})();
