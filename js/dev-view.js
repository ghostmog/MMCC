// Development only (./dev.sh): try the app at other screen sizes. The status bar's View menu picks one, and it's
// kept until it's changed, through reloads and restarts.
//
// Any size but Desktop shows the app inside a frame that size, on a page of its own (dev/device.html). To the app
// in the frame, the frame is the whole window: media queries, vw and vh, innerWidth and pop-ups all work as they
// would on a screen that size, and the mouse acts as a finger (js/dev-touch.js). (It's still this computer's
// browser engine, though, not a phone's.)
// The View menu is then in that page's own bar, outside the frame. Only one copy of the app ever runs: when the
// window opens index.html itself and a size has been picked, it goes to that page instead of starting (js/main.js).
// It's a separate page so that index.html's security policy can go on forbidding frames.
//
// Both pages load this file. On dev/device.html there's no HOST, so it only supplies the list of sizes.
/* eslint-disable */
var DEVVIEW = (function () {
  const KEY = 'mmcc-dev-view';
  const VIEWS = [
    { id: 'desktop', name: 'Desktop' },
    { id: 'mobile', name: 'Mobile', w: 390, h: 844 },
    { id: 'mobile-s', name: 'Mobile, small', w: 360, h: 640 },
    { id: 'mobile-l', name: 'Mobile, large', w: 430, h: 932 },
    { id: 'tablet', name: 'Tablet', w: 768, h: 1024 },
  ];
  const find = (id) => VIEWS.find((v) => v.id === id) || VIEWS[0];
  const on = typeof HOST !== 'undefined' && HOST.dev;
  const framed = on && window.parent !== window;
  const current = () => find(on ? CORE.store.get(KEY) : null);
  const page = (v) => (v.w ? `dev/device.html?view=${v.id}` : 'index.html') + location.hash;

  // Pick a size. Between two sizes in the frame, only the frame changes (dev/device.js); to or from Desktop,
  // everything is saved and the window goes to the other page, at the same place in the app.
  let busy = false;
  async function choose(id) {
    const v = find(id);
    if (!on || busy) return;
    CORE.store.set(KEY, v.id);
    if (framed && v.w) return;
    if (!framed && !v.w) return;
    busy = true;
    try { await HOST.flush(); } catch (e) { console.error('Could not save everything before changing the view', e); }
    // (worked out from index.html, whichever page the window is on)
    window.top.location.replace(new URL(page(v), location.href).href);
  }
  // The menu itself. (dev/device.js makes its own with it too.)
  function fill(select, id) {
    select.replaceChildren(...VIEWS.map((v) => new Option(v.w ? `${v.name} (${v.w} × ${v.h})` : v.name, v.id, false, v.id === id)));
    return select;
  }
  const menu = () => fill(CORE.h('select', { class: 'sb-view', 'data-k': 'dev-view', title: 'Development: show the app at another screen size', 'aria-label': 'View',
    onchange: (e) => choose(e.target.value) }), current().id);

  // The window opened the app itself, but a size has been picked: go to its page.
  const leaving = on && !framed && !!current().w;
  if (leaving) location.replace(page(current()));

  return { VIEWS, find, fill, menu, choose, on, framed, leaving };
})();
