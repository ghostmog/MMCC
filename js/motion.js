// Changes part of a page smoothly. Most of the app builds its page anew for each change (js/shell.js render). This
// is for parts that stay put instead (the power builder on phones, js/mm/bench.js): they're changed in place to match
// some new HTML, so a box keeps its focus, its scroll and its CSS transitions, and things get to where they go from
// wherever they are.
//
// Anything marked data-m="a name" is animated. (Names are told apart within a parent, and are how the same thing is
// found again. Their parents need to be blocks or flex columns, not grids: see edges().)
//   • new: it opens up from nothing, and what's below makes room
//   • gone: it closes up, and what's below moves up
//   • a different height: it grows or shrinks
//   • somewhere else (put in another order, say): it slides there. If its name starts with @ (and is the only one
//     like it), that can be in another box.
// Heights really change, frame by frame, so the boxes around them, and everything below, keep up. That's for
// something small. Big things (screens, panels) should only be moved with transforms.
/* eslint-disable */
var MOTION = (function () {
  const EASE = 'cubic-bezier(.22, 1, .36, 1)', MS = 300;
  const calm = () => !Element.prototype.animate || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const running = new WeakMap();   // element → { size, move }: its animations
  const isGone = (n) => n.nodeType === 1 && n.hasAttribute('data-gone');
  let log = null;    // while update() is making a change: { added, removed, crossed (moved to another box) }
  let pool = null;   // while morph() is at work: { has: the elements with an @ name, wants: the @ names it needs }

  // ------------------------------------------------------------ changing the page in place
  // Makes what's in el match the HTML. (An element with _own set is being moved by hand, so its class and style stay.)
  function morph(el, html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    const at = (root) => [...root.querySelectorAll('[data-m^="@"]')].filter((x) => !x.closest('[data-gone]'));
    pool = { has: new Map(at(el).map((x) => [x.dataset.m, x])), wants: new Set(at(t.content).map((x) => x.dataset.m)) };
    try { kids(el, t.content); } finally { pool = null; }
  }
  const name = (n) => (n.nodeType === 1 ? n.getAttribute('data-m') || n.id || '' : '');
  const alike = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.classList[0] || '') === (b.classList[0] || ''));
  function kids(old, next) {
    const named = new Map(), rest = [];
    for (const n of old.childNodes) { if (isGone(n)) continue; const k = name(n); if (k && !named.has(k)) named.set(k, n); else rest.push(n); }
    const want = [], made = new Set();
    for (const n of [...next.childNodes]) {
      const k = name(n);
      let same = null;
      if (k) { const o = named.get(k); if (o && o.nodeName === n.nodeName) { same = o; named.delete(k); }
        else if (k[0] === '@' && pool.has.has(k) && pool.has.get(k).nodeName === n.nodeName) { same = pool.has.get(k); if (log) log.crossed.add(same); }
      }
      else { const i = rest.findIndex((o) => !name(o) && alike(o, n)); if (i >= 0) same = rest.splice(i, 1)[0]; }
      if (same) patch(same, n);
      else if (n.nodeType === 1 && [...n.querySelectorAll('[data-m^="@"]')].some((x) => pool.has.has(x.dataset.m))) {
        // (a new box for something that's already here: it's built around it)
        same = n.cloneNode(false); kids(same, n); made.add(same);
      } else made.add(n);
      want.push(same || n);
    }
    for (const n of [...named.values(), ...rest]) {
      if (n.nodeType === 1 && n.parentNode !== old) continue;               // (it's already been moved to its new box)
      if (pool.wants.has(name(n)) && pool.has.get(name(n)) === n) continue;   // (or it's about to be)
      if (log && n.nodeType === 1 && n.hasAttribute('data-m')) { log.removed.push(n); n.setAttribute('data-gone', ''); } else n.remove();
    }
    const live = (n) => { while (n && isGone(n)) n = n.nextSibling; return n; };
    let at = live(old.firstChild);
    for (const n of want) {
      if (n === at) at = live(at.nextSibling); else old.insertBefore(n, at);
      if (log && made.has(n) && n.nodeType === 1 && n.hasAttribute('data-m')) log.added.add(n);
    }
  }
  function patch(el, next) {
    if (el.nodeType !== 1) { if (el.data !== next.data) el.data = next.data; return; }
    const skip = (a) => el._own && (a === 'style' || a === 'class');
    for (const a of next.attributes) if (!skip(a.name) && el.getAttribute(a.name) !== a.value) el.setAttribute(a.name, a.value);
    for (const a of [...el.attributes]) if (!skip(a.name) && !next.hasAttribute(a.name)) el.removeAttribute(a.name);
    if (el.nodeName === 'INPUT') {
      if (/^(checkbox|radio)$/.test(el.type)) el.checked = next.hasAttribute('checked');
      else { const v = next.getAttribute('value') || ''; if (el.value !== v) el.value = v; }
      return;
    }
    kids(el, next);
    if (el.nodeName === 'SELECT') { const o = [...el.options].find((x) => x.hasAttribute('selected')); el.value = o ? o.value : el.options.length ? el.options[0].value : ''; }
  }

  // ------------------------------------------------------------ animating the change
  // The gap that comes with el (its parent's, unless it's alone there).
  function gapOf(el) {
    const p = el.parentElement, cs = getComputedStyle(p);
    if (!/flex/.test(cs.display) || ![...p.children].some((x) => x !== el && !isGone(x))) return 0;
    return parseFloat(cs.rowGap) || 0;
  }
  // What an element takes up when it's shut, and as it is. (A negative margin takes back the gap. In a grid, that
  // wouldn't work, as a row is never less than nothing tall.)
  function edges(el, height) {
    const cs = getComputedStyle(el), px = (v) => `${parseFloat(v) || 0}px`;
    return {
      shut: { height: '0px', minHeight: '0px', paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px', marginTop: '0px', marginBottom: `${-gapOf(el)}px`, opacity: 0, overflow: 'clip' },
      open: { height: `${height}px`, minHeight: '0px', paddingTop: px(cs.paddingTop), paddingBottom: px(cs.paddingBottom), borderTopWidth: px(cs.borderTopWidth), borderBottomWidth: px(cs.borderBottomWidth), marginTop: px(cs.marginTop), marginBottom: px(cs.marginBottom), opacity: cs.opacity, overflow: 'clip' },
    };
  }
  function run(el, kind, frames, ms) {
    const r = running.get(el) || {};
    running.set(el, r);
    const a = r[kind] = el.animate(frames, { duration: ms || MS, easing: EASE, fill: kind === 'shut' ? 'both' : 'backwards' });
    a.onfinish = () => { if (r[kind] === a) r[kind] = null; };
    return a;
  }
  function stop(el) {
    const r = running.get(el);
    if (r) for (const k of ['size', 'move']) if (r[k]) { r[k].cancel(); r[k] = null; }
  }
  // Runs change(), which changes what's in root (with morph), and animates what's different.
  function update(root, change) {
    if (calm() || log || !root.offsetParent && getComputedStyle(root).position !== 'fixed') { change(); return; }
    const marked = () => [...root.querySelectorAll('[data-m]')].filter((el) => !el.closest('[data-gone]'));
    const was = new Map();
    for (const el of marked()) { const b = el.getBoundingClientRect(); was.set(el, { top: b.top, left: b.left, h: el.offsetHeight, w: el.offsetWidth }); }
    log = { added: new Set(), removed: [], crossed: new Set() };
    let done = null;
    try { change(); } finally { done = log; log = null; }
    // what's gone closes up from however tall it was
    for (const el of done.removed) {
      const b = was.get(el);
      if (!b || !el.isConnected || !b.h) { el.remove(); continue; }
      el.inert = true; el.setAttribute('aria-hidden', 'true');
      for (const x of [el, ...el.querySelectorAll('[id]')]) x.removeAttribute('id');
      const e = edges(el, b.h);   // (as it looks now, whatever it was in the middle of)
      stop(el);
      run(el, 'shut', [e.open, e.shut]).onfinish = () => el.remove();
    }
    const now = marked();
    for (const el of now) if (was.has(el)) stop(el);
    // sizes, from the inside out, so a box starts at the size that what's in it starts at. (Only something with
    // nothing animated in it is cut off as it changes: in a box, things may be on their way from outside it.)
    const cut = (el) => (el.querySelector('[data-m]') ? {} : { overflow: 'clip' });
    for (const el of [...now].reverse()) {
      const b = was.get(el), h = el.offsetHeight;
      if (b) { if (Math.abs(h - b.h) > 0.5 && b.h && el.offsetWidth === b.w && !el._own) { const c = cut(el); run(el, 'size', [{ height: `${b.h}px`, minHeight: '0px', ...c }, { height: `${h}px`, minHeight: '0px', ...c }]); } }
      else if (h && done.added.has(el) && ![...done.added].some((x) => x !== el && x.contains(el))) {
        const e = edges(el, h);
        if (el.querySelector('[data-m]')) for (const f of [e.shut, e.open]) { delete f.overflow; delete f.opacity; }
        run(el, 'size', [e.shut, e.open]);
      }
    }
    // then places, from the outside in: how far each has moved, besides moving with the box it's in
    const to = new Map(), off = new Map();
    for (const el of now) if (was.has(el)) to.set(el, el.getBoundingClientRect());
    for (const el of now) {
      const up = el.parentElement.closest('[data-m]'), from = (up && off.get(up)) || { x: 0, y: 0 }, a = was.get(el), b = to.get(el);
      if (!a || el._own) { off.set(el, from); continue; }
      const x = a.left - b.left, y = a.top - b.top, dx = x - from.x, dy = y - from.y;
      off.set(el, { x, y });
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) { const z = done.crossed.has(el) ? { zIndex: 2 } : {}; run(el, 'move', [{ transform: `translate(${dx}px, ${dy}px)`, ...z }, { transform: 'none', ...z }], MS + 40); }
    }
  }

  // Runs fn() with everything in root where it's on its way to, and returns what it does (to measure something, say).
  function settled(root, fn) {
    const all = calm() ? [] : root.getAnimations({ subtree: true }).filter((a) => a.constructor === Animation && a.currentTime != null && a.playState !== 'finished').map((a) => [a, a.currentTime]);
    for (const [a] of all) a.currentTime = a.effect.getComputedTiming().endTime - 0.01;
    try { return fn(); } finally { for (const [a, t] of all) a.currentTime = t; }
  }

  // Holds animations at their start until it's been drawn. (Drawing something big for the first time can take longer
  // than a frame, and they'd have moved on by then, so it'd look like a jump.)
  function afterDrawn(anims) {
    for (const a of anims) a.pause();
    requestAnimationFrame(() => requestAnimationFrame(() => { for (const a of anims) if (a.playState === 'paused') a.play(); }));
  }

  return { EASE, MS, calm, morph, update, settled, afterDrawn };
})();
