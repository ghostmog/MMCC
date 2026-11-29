// Light / dark theme. Follows the system setting until the header's button is used; after that the choice is
// remembered (in the app's settings file, or the browser's storage). Sets <html data-theme="light|dark">,
// which css/style.css keys their dark palettes off. Printing always uses the light palette.
/* eslint-disable */
var THEME = (function () {
  const KEY = 'ttrpg-theme-v1';
  const root = document.documentElement;
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  let choice = CORE.store.get(KEY);                // 'light' | 'dark' | null (follow the system)
  if (choice !== 'light' && choice !== 'dark') choice = null;
  let printing = false;
  const current = () => choice || (mq && mq.matches ? 'dark' : 'light');

  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  // A theme button shows what a click switches to: the sun in dark mode, the moon in light.
  function paint(b) {
    const t = current(), next = t === 'dark' ? 'light' : 'dark';
    b.innerHTML = t === 'dark' ? SUN : MOON;
    b.title = `Switch to ${next} mode`;
    b.setAttribute('aria-label', b.title);
  }
  function apply() {
    root.dataset.theme = printing ? 'light' : current();
    document.querySelectorAll('.tb-theme').forEach(paint);
  }
  function toggle() {
    choice = current() === 'dark' ? 'light' : 'dark';
    CORE.store.set(KEY, choice);
    apply();
  }
  if (mq) (mq.addEventListener ? mq.addEventListener('change', apply) : mq.addListener(apply));
  addEventListener('beforeprint', () => { printing = true; apply(); });
  addEventListener('afterprint', () => { printing = false; apply(); });

  apply();   // runs in <head>, before anything is drawn
  // The button, for the header (js/shell.js draws one each time it draws the header).
  function button() { const b = CORE.h('button', { class: 'tb-btn icon-btn tb-theme no-print', type: 'button', onclick: toggle }); paint(b); return b; }

  return { toggle, button, get theme() { return current(); } };
})();

// Text size: the whole interface scales together (text, controls, spacing and columns), since every size in the
// stylesheets is set relative to the base text size (rem): changing the base, on <html>, scales them all at once,
// so nothing gets crowded or cut off the way enlarging only the text would. Remembered like the theme; applied
// before anything is drawn. The printed sheet always uses the normal size.
var UISCALE = (function () {
  const KEY = 'mmcc-ui-scale', STEPS = [0.85, 0.9, 1, 1.1, 1.2, 1.3, 1.4];
  const root = document.documentElement;
  let scale = +CORE.store.get(KEY);
  if (!STEPS.includes(scale)) scale = 1;
  const apply = (v) => { root.style.fontSize = v === 1 ? '' : `${16 * v}px`; };
  function set(v) {
    v = STEPS.includes(v) ? v : 1;
    if (v === scale) return;
    scale = v; CORE.store.set(KEY, String(v)); apply(v);
    // (layouts that measure themselves pick the new size up on the next redraw)
    if (typeof SHELL !== 'undefined') SHELL.render();
  }
  const step = (d) => set(STEPS[Math.max(0, Math.min(STEPS.length - 1, STEPS.indexOf(scale) + d))]);
  addEventListener('beforeprint', () => apply(1));
  addEventListener('afterprint', () => apply(scale));
  // Ctrl + / Ctrl − / Ctrl 0, as in a browser
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.key === '=' || e.key === '+') { e.preventDefault(); step(1); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); step(-1); }
    else if (e.key === '0') { e.preventDefault(); set(1); }
  });
  apply(scale);
  return { STEPS, set, step, get scale() { return scale; } };
})();
