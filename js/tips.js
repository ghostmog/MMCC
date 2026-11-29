// Hover tooltips for every element with a title attribute, drawn by the page instead of the browser.
// The built-in ones are unreliable in the desktop app's webview: after one has shown, the next element
// often shows nothing until the pointer has wandered over something else. On first hover an element's
// title moves to data-tip, so the built-in tooltip never fires as well.
// Elements with a power-level limit card (.has-lim, js/mm/app.js) keep their own, richer tooltip.
/* eslint-disable */
var TIPS = (function () {
  const DELAY = 450;   // ms of hovering before the first tip shows
  const GRACE = 300;   // ms after a tip hides during which the next one shows at once
  let box = null, cur = null, timer = 0, lastHide = 0;

  function ensureBox() {
    if (box) return box;
    box = document.createElement('div');
    box.className = 'title-tip'; box.setAttribute('role', 'tooltip'); box.hidden = true;
    document.body.append(box);
    return box;
  }
  // The element under the pointer that has tip text, taking a fresh title over an older data-tip.
  function tipTarget(node) {
    const el = node && node.closest ? node.closest('[title], [data-tip]') : null;
    if (!el || el === document.documentElement || el === document.body) return null;
    if (node.closest('.has-lim')) return null;
    if (el.hasAttribute('title')) {
      const t = el.getAttribute('title');
      el.removeAttribute('title');
      if (t) el.dataset.tip = t; else delete el.dataset.tip;
    }
    return el.dataset.tip ? el : null;
  }
  function place(el) {
    const b = ensureBox();
    b.textContent = el.dataset.tip; b.hidden = false;
    const r = el.getBoundingClientRect(), t = b.getBoundingClientRect(), pad = 8;
    let top = r.bottom + 6; if (top + t.height > innerHeight - pad) top = Math.max(pad, r.top - t.height - 6);
    const left = Math.min(Math.max(pad, r.left), innerWidth - t.width - pad);
    b.style.top = top + 'px'; b.style.left = left + 'px';
  }
  function show(el) {
    if (cur === el) return;
    clearTimeout(timer);
    cur = el;
    const visible = box && !box.hidden;
    if (visible || Date.now() - lastHide < GRACE) place(el);
    else { if (box) box.hidden = true; timer = setTimeout(() => { if (cur === el && el.isConnected) place(el); }, DELAY); }
  }
  function hide() {
    clearTimeout(timer);
    if (box && !box.hidden) { box.hidden = true; lastHide = Date.now(); }
    cur = null;
  }

  document.addEventListener('mouseover', (e) => { const el = tipTarget(e.target); el ? show(el) : hide(); });
  document.addEventListener('mouseleave', hide);
  document.addEventListener('mousedown', hide, true);
  document.addEventListener('keydown', hide, true);
  addEventListener('scroll', hide, true);
  addEventListener('blur', hide);

  return { hide };
})();
