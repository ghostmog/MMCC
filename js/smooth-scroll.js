// Smooth scrolling for the mouse wheel in the desktop app. Its window (WebKitGTK, through Neutralino) moves a
// whole wheel notch at once, a visible jump; a browser already glides, so this does nothing there. A touchpad
// sends many small, smooth steps of its own, which are left alone; only notch-sized steps are eased.
//
// Each notch adds to the distance still to go, and every frame covers a share of what's left, so notches in
// quick succession speed it up and it settles gently. It moves by differences rather than toward a fixed
// position, so anything else that scrolls the same box meanwhile (the app keeping your place as a tile grows,
// js/shell.js keepPlace) adds to it instead of being undone.
/* eslint-disable */
(function () {
  // (asked at each wheel turn: the desktop app's globals may not be set yet when this file runs)
  var on = function () { return !!window.NL_PORT || window.SMOOTH_SCROLL_TEST === true; };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  var NOTCH = 40;        // a step at least this big (in pixels) is a wheel notch, not a touchpad
  var EASE = 0.2;        // the share of the remaining distance covered each 60th of a second
  var jobs = new Map();  // scrolling box → { left, top, last } still to go
  var frame = 0;

  // The nearest box under the pointer that can still scroll the way the wheel turned.
  function scroller(el, dx, dy) {
    for (; el && el !== document; el = el.parentElement || (el.getRootNode && el.getRootNode().host)) {
      if (el === document.body || el === document.documentElement) break;
      var cs = getComputedStyle(el);
      if (dy && /(auto|scroll|overlay)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        var j = jobs.get(el), at = el.scrollTop + (j ? j.top : 0);
        if (dy < 0 ? at > 0 : at < el.scrollHeight - el.clientHeight - 1) return el;
      }
      if (dx && /(auto|scroll|overlay)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        var k = jobs.get(el), atx = el.scrollLeft + (k ? k.left : 0);
        if (dx < 0 ? atx > 0 : atx < el.scrollWidth - el.clientWidth - 1) return el;
      }
    }
    return document.scrollingElement || document.documentElement;
  }

  function tick(now) {
    frame = 0;
    var test = window.DEVCURVE && DEVCURVE.test;   // (development: a curve being tried, js/dev-curve.js)
    jobs.forEach(function (j, el) {
      var dt = Math.min(64, now - (j.last || now - 16.7)); j.last = now;
      var k = 1 - Math.pow(1 - EASE, dt / 16.7);
      var sy = Math.abs(j.top) < 0.5 ? j.top : j.top * k, sx = Math.abs(j.left) < 0.5 ? j.left : j.left * k;
      if (test) {
        // (what was left to go when the last notch came follows the curve, instead of that share of it)
        if (!j.t0) { j.t0 = now; j.top0 = j.top; j.left0 = j.left; }
        var p = (now - j.t0) / (test.ms || DEVCURVE.SCROLL_MS), left = 1 - DEVCURVE.at(test.c, p);
        sy = j.top - j.top0 * left; sx = j.left - j.left0 * left;
      }
      var y0 = el.scrollTop, x0 = el.scrollLeft;
      if (sy) el.scrollTop = y0 + sy;
      if (sx) el.scrollLeft = x0 + sx;
      // (at an end the box stops moving, and the rest is dropped)
      if (Math.abs(sy) >= 1 && Math.abs(el.scrollTop - y0) < 0.5) j.top = j.top0 = 0; else j.top -= sy;
      if (Math.abs(sx) >= 1 && Math.abs(el.scrollLeft - x0) < 0.5) j.left = j.left0 = 0; else j.left -= sx;
      if (test ? p >= 1 : Math.abs(j.top) < 0.5 && Math.abs(j.left) < 0.5) jobs.delete(el);
    });
    if (jobs.size) frame = requestAnimationFrame(tick);
  }

  addEventListener('wheel', function (e) {
    if (!on() || e.defaultPrevented || e.ctrlKey || e.metaKey || (reduce && reduce.matches)) return;
    var px = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1;
    var dy = e.deltaY * px, dx = e.deltaX * px;
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    if (Math.max(Math.abs(dx), Math.abs(dy)) < NOTCH) return;          // a touchpad: already smooth
    var t = e.target;
    // (a dropdown's list, or a field that uses the wheel itself, keeps it)
    if (t && t.closest && t.closest('select, [data-wheel], .crop-view')) return;
    var el = scroller(t, dx, dy);
    if (!el) return;
    e.preventDefault();
    var j = jobs.get(el) || { top: 0, left: 0, last: 0 };
    // (turning the other way stops what's left first)
    if (dy && Math.sign(dy) !== Math.sign(j.top)) j.top = 0;
    if (dx && Math.sign(dx) !== Math.sign(j.left)) j.left = 0;
    j.top += dy; j.left += dx; j.t0 = 0;
    jobs.set(el, j);
    if (!frame) { j.last = 0; frame = requestAnimationFrame(tick); }
  }, { passive: false });
})();
