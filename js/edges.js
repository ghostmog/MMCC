// Shows where there's more to scroll to: a box with more out of sight above or below has a gradient at that edge
// (css/desktop.css .edge). They're laid over the page, one for each edge, and fade in and out. They're kept when the
// app's drawn anew, so they don't blink. (The power builder has its own, which move with its panel: js/mm/bench.js.)
/* eslint-disable */
var EDGES = (function () {
  const BOXES = '[data-scroll], .app, .ask, .ask-body, .palette ul, .picker ul, .art-menu, .core-pop-body, .nc-grid, .dice-log, .trk-log ul, .tr-in, .ed-top, .cat-list';
  // Dialogs, which their boxes' gradients go inside, so that they come and go with them.
  const LAYERS = '.ask-wrap, .palette-wrap, .brew-wrap';
  // What can stay put at the top or bottom of a box as it scrolls: the gradient goes next to it, not over it.
  const TOPS = 'thead th, .cat-tools, .bulk-bar', ENDS = '.app-sb, .brew-foot';
  const NEAR = 12;   // how much more there has to be (px)
  const TALL = 30;   // how tall a gradient is (px): less in a short box
  const edges = new Map();   // a box's name → { top, bottom }

  function make(side) {
    const el = document.createElement('div');
    el.className = `edge ${side} no-print`;
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
  // A box's name is its place, not what's in it ("main:skills" is "main"), so going between tabs changes nothing.
  function nameOf(b, used) {
    const k = b.dataset.scroll != null ? b.dataset.scroll.split(':')[0] : `.${b.className || b.parentElement.className}`.split(' ')[0] + b.nodeName, n = (used[k] = (used[k] || 0) + 1);
    return `${k}#${n}`;
  }
  // How far in from a box's edge the things that stay put there reach.
  function stuck(b, r, what, side) {
    let by = 0;
    for (const x of b.querySelectorAll(what)) {
      if (x.parentElement.closest(BOXES) !== b || getComputedStyle(x).position !== 'sticky') continue;
      const s = x.getBoundingClientRect();
      if (s.height && Math.abs(s[side] - r[side]) < 2) by = Math.max(by, side === 'top' ? s.bottom - r.top : r.bottom - s.top);
    }
    return by;
  }
  // What cuts the box off: the boxes it's in that don't show what's outside them.
  function shownIn(b) {
    let top = 0, bottom = innerHeight;
    for (let n = b; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (n !== b && cs.overflowY !== 'visible') { const q = n.getBoundingClientRect(); top = Math.max(top, q.top); bottom = Math.min(bottom, q.bottom); }
      if (cs.position === 'fixed') break;
    }
    return { top, bottom };
  }
  // The corners to keep inside: the box's own, or those of something round it whose corner is in the same place.
  function corner(b, r, side) {
    const at = (x, y) => Math.abs(x - y) < 3, px = (v) => parseFloat(v) || 0;
    let left = 0, right = 0;
    for (let n = b, i = 0; n && i < 4; n = n.parentElement, i++) {
      const q = n.getBoundingClientRect();
      if (!at(q[side], r[side])) break;
      const cs = getComputedStyle(n), [l, t] = side === 'top' ? [cs.borderTopLeftRadius, cs.borderTopRightRadius] : [cs.borderBottomLeftRadius, cs.borderBottomRightRadius];
      if (at(q.left, r.left)) left = Math.max(left, px(l) - px(cs.borderLeftWidth));
      if (at(q.right, r.right)) right = Math.max(right, px(t) - px(cs.borderRightWidth));
    }
    return side === 'top' ? `${left}px ${right}px 0 0` : `0 0 ${right}px ${left}px`;
  }
  // Above whatever the box is in. (A page's are below its pop-ups, which are at 60.)
  function depth(b, layer) {
    let z = layer ? 1 : 59;
    for (let n = b; n && n !== layer && n !== document.body; n = n.parentElement) z = Math.max(z, parseInt(getComputedStyle(n).zIndex, 10) || 0);
    return z;
  }

  let known = new Set();   // the boxes there were last time
  function look() {
    if (document.querySelector('.head-moving')) return;   // (the header's on the move: js/shell.js looks again after)
    const used = {}, found = new Map(), all = [];
    for (const b of document.querySelectorAll(BOXES)) {   // (a box comes after any it's in)
      const key = nameOf(b, used), more = b.scrollHeight - b.clientHeight;
      if (more <= 1 && !b.dataset.shift) continue;
      const cs = getComputedStyle(b);
      if (cs.visibility === 'hidden' || !/auto|scroll/.test(cs.overflowY) || !b.getClientRects().length) continue;
      const q = b.getBoundingClientRect(), r = { left: q.left + b.clientLeft, right: q.right - parseFloat(cs.borderRightWidth), top: q.top + b.clientTop, bottom: q.bottom - parseFloat(cs.borderBottomWidth) };
      if (r.bottom - r.top <= 40 || r.right - r.left <= 40) continue;
      // (one that's only just appeared may not have its final size yet, so it waits a frame)
      const tall = Math.min(TALL, (r.bottom - r.top) / 4);
      const it = { b, r, tall, fresh: !known.has(b), above: b.scrollTop > NEAR || !!b.dataset.shift, below: more - b.scrollTop > NEAR };
      it.y1 = r.top + (it.above ? stuck(b, r, TOPS, 'top') : 0);
      it.y2 = r.bottom - stuck(b, r, ENDS, 'bottom');
      // An edge that's out of sight isn't shown (but if it's only just out, it's brought back in), and neither is one
      // right by the same edge of a box it's in.
      const out = all.filter((x) => x.b.contains(b)), see = shownIn(b);
      for (const x of out) { see.top = Math.max(see.top, x.y1); see.bottom = Math.min(see.bottom, x.y2); }
      if (see.top - it.y1 > NEAR || it.y1 > see.bottom - tall || out.some((x) => x.above && it.y1 - x.y1 < TALL)) it.above = false;
      if (it.y2 - see.bottom > NEAR || it.y2 < see.top + tall || out.some((x) => x.below && x.y2 - it.y2 < TALL)) it.below = false;
      it.y1 = Math.max(it.y1, see.top); it.y2 = Math.min(it.y2, see.bottom);
      all.push(it);
      found.set(key, it);
    }
    for (const [key, it] of found) {
      it.layer = it.b.closest(LAYERS); it.z = depth(it.b, it.layer);
      if (it.above) it.topCorner = corner(it.b, it.r, 'top');
      if (it.below) it.endCorner = corner(it.b, it.r, 'bottom');
      if (!edges.has(key) && (it.above || it.below)) edges.set(key, { top: make('top'), bottom: make('bottom') });
    }
    known = new Set(all.map((x) => x.b));
    if (all.some((x) => x.fresh)) mark();
    // (everything's been measured: now it's only changes)
    for (const [key, e] of edges) {
      const it = found.get(key);
      if (!it) {
        for (const el of [e.top, e.bottom]) { el.classList.toggle('now', !!el._pop); el.classList.remove('on'); }   // (a menu's goes with it, at once)
        continue;
      }
      put(e.top, it, it.above, it.y1, it.topCorner);
      put(e.bottom, it, it.below, it.y2 - it.tall, it.endCorner);
    }
  }
  function put(el, it, on, y, radius) {
    if (it.fresh && !el.classList.contains('on')) on = false;
    const home = it.layer || document.body;
    if (el.parentNode !== home) {
      const was = el.classList.contains('on') && el._home === home;   // (its dialog was drawn anew)
      if (!was) el.classList.remove('on');
      home.append(el); el._home = home;
      if (!was && on) void el.offsetWidth;   // (so it fades in)
    }
    el._pop = !it.layer && it.z > 59;
    if (on) {
      const set = (k, v) => { if (el.style[k] !== v) el.style[k] = v; };
      set('left', `${it.r.left}px`); set('width', `${it.r.right - it.r.left}px`); set('top', `${y}px`); set('height', `${it.tall}px`);
      set('borderRadius', radius); set('zIndex', String(it.z));
    }
    el.classList.remove('now');
    el.classList.toggle('on', on);
  }

  // ------------------------------------------------------------ when to look
  // At most once a frame, after anything that could change it. While something's moving or changing size, every frame.
  const MOVES = /height|width|margin|padding|inset|top|bottom|left|right|transform|translate|scale|grid|flex|all/;
  function moving() {
    return document.getAnimations().some((a) => {
      const el = a.effect && a.effect.target;
      if (a.playState !== 'running' || !el || el.closest('.edge') || a.effect.getComputedTiming().endTime === Infinity) return false;
      return !a.transitionProperty || MOVES.test(a.transitionProperty);
    });
  }
  let due = 0;
  function mark() {
    if (!due) due = requestAnimationFrame(() => { due = 0; look(); if (document.getAnimations && moving()) mark(); });
  }
  const start = () => {
    new MutationObserver((l) => { if (l.some((m) => !(m.target.classList && m.target.classList.contains('edge')) && ![...m.addedNodes].some((n) => n.nodeType === 1 && n.classList.contains('edge')))) mark(); })
      .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
    mark();
  };
  document.addEventListener('scroll', mark, { capture: true, passive: true });
  for (const type of ['transitionrun', 'transitionend', 'animationstart', 'animationend', 'input']) document.addEventListener(type, mark, true);
  addEventListener('resize', mark);
  if (document.body) start(); else addEventListener('DOMContentLoaded', start);

  return { mark };
})();
