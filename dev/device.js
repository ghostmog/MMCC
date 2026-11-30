// Development only: the page that shows the app in a frame the size of another screen (see js/dev-view.js).
/* eslint-disable */
(function () {
  const $ = (id) => document.getElementById(id);
  const screen = $('screen'), stage = $('stage'), select = $('view');
  let view = DEVVIEW.find(new URLSearchParams(location.search).get('view'));
  if (!view.w) view = DEVVIEW.VIEWS.find((v) => v.w);

  // The frame is always exactly the size picked; if the window is smaller, it's drawn scaled down to fit.
  function fit() {
    const room = 16, scale = Math.min(1, (stage.clientWidth - room) / view.w, (stage.clientHeight - room) / view.h);
    screen.style.width = view.w + 'px';
    screen.style.height = view.h + 'px';
    screen.style.transform = `translate(-50%, -50%) scale(${scale})`;
    $('size').textContent = `${view.w} × ${view.h}` + (scale < 1 ? `, shown at ${Math.round(scale * 100)}%` : '');
  }
  DEVVIEW.fill(select, view.id);
  fit();
  addEventListener('resize', fit);

  // (added once the size is set, so the app never starts at any other)
  const frame = document.createElement('iframe');
  frame.title = 'MMCC';
  frame.src = '../index.html' + location.hash;
  screen.append(frame);

  // The app in the frame keeps the choice with its other settings, and saves everything before leaving for Desktop.
  select.addEventListener('change', () => {
    const app = frame.contentWindow.DEVVIEW, v = DEVVIEW.find(select.value);
    if (!app || !app.on) { select.value = view.id; return; }   // (still loading)
    app.choose(v.id);
    if (!v.w) return;
    view = v; fit();
    history.replaceState(null, '', `?view=${v.id}${frame.contentWindow.location.hash}`);   // (whoever's open now)
    frame.focus();
  });

  // The animation curve tool (js/dev-curve.js) is out here, and works the app in the frame. A reload puts the app's
  // own curves back, so it closes the tool.
  $('curves').append(DEVCURVE.button(() => frame.contentWindow.DEVCURVE));
  frame.addEventListener('load', () => DEVCURVE.close());

  // Reloading works from out here too: the app does it, as it saves first. If it can't (it failed to start), the
  // frame is just reloaded.
  addEventListener('keydown', (e) => {
    const ctrlR = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'r';
    if (!ctrlR && e.key !== 'F5') return;
    e.preventDefault();
    const w = frame.contentWindow;
    const unhandled = w.dispatchEvent(new w.KeyboardEvent('keydown', { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true }));
    if (unhandled) w.location.reload();
  });
})();
