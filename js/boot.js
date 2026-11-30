// Loads the app's files, in order. index.html includes this file twice: once in <head> for the styles and the
// files that must run before the page is drawn, and once (data-part="app") at the end of <body> for the app
// itself. It's a file rather than a script written into index.html so the page's security policy can forbid
// inline scripts altogether.
//
// Every file is loaded with a fresh ?v=, so reloading (Ctrl+R in development, js/shell.js) always runs the files
// as they are now in the folder, never a cached copy. document.write keeps them loading in order, before the page
// is drawn. (This file itself has no ?v=; it only lists files, so it rarely changes.)
/* eslint-disable */
(function () {
  var me = document.currentScript, part = me && me.getAttribute('data-part');

  // The desktop app's own server now and then drops the connection partway through a file, and the app can't start
  // without every one. So if one doesn't load, the app doesn't start (js/main.js): the page is loaded again, a few
  // times at most, and then says so. (.tmp/settings.js is the exception: there isn't one until something's saved.)
  if (part !== 'app') (function () {
    var KEY = 'mmcc-load-tries', MOST = 5, tries = MOST;
    try { tries = +sessionStorage.getItem(KEY) || 0; } catch (e) {}   // (nowhere to count them: don't try again)
    addEventListener('error', function (e) {
      var el = e.target, src = el && el !== window && (el.tagName === 'SCRIPT' ? el.src : el.tagName === 'LINK' ? el.href : '');
      if (!src || src.indexOf('?v=') < 0 || src.indexOf('.tmp/settings.js') >= 0 || window.LOAD_FAILED) return;
      if (window.DEVVIEW && DEVVIEW.leaving) return;   // (it's on its way to another page, which stops what's still loading)
      window.LOAD_FAILED = src;
      console.error('Could not load ' + src + (tries < MOST ? '; loading the page again' : ''));
      if (tries >= MOST) {
        addEventListener('DOMContentLoaded', function () {
          var b = document.querySelector('#boot .boot-spin');
          if (b) { b.className = 'boot-failed'; b.textContent = 'Part of the app couldn’t be loaded. Close it and open it again, or reload the page.'; }
        });
        return;
      }
      try {
        sessionStorage.setItem(KEY, tries + 1);
        // The desktop app's server only gives its key to the first page that asks, and js/host.js, which may be what
        // didn't load, is what normally keeps it for the next.
        if (window.NL_TOKEN) sessionStorage.setItem('NL_TOKEN', window.NL_TOKEN);
        setTimeout(function () { location.reload(); }, 100 * (tries + 1));
      } catch (err) { console.error(err); }
    }, true);
    addEventListener('load', function () { if (!window.LOAD_FAILED) try { sessionStorage.removeItem(KEY); } catch (e) {} });
  })();
  var v = window.LOAD_V || (window.LOAD_V = '?v=' + Date.now());
  function load(files) {
    document.write(files.map(function (f) {
      return /\.css$/.test(f) ? '<link rel="stylesheet" href="' + f + v + '">' : '<script src="' + f + v + '"><\/script>';
    }).join('\n'));
  }

  if (part === 'app') {
    load(['js/shell.js',
      // The rules (Open Game Content, see LICENSE), homebrew rule sets, and the character editor
      'js/mm/data.js', 'js/mm/homebrew.js', 'js/mm/rules.js', 'js/mm/text.js', 'js/mm/fulltext.js', 'js/mm/archetypes.js', 'js/mm/brew-ui.js', 'js/mm/bio-arrange.js', 'js/mm/bench.js', 'js/mm/app.js',
      'js/main.js']);
    return;
  }

  // The desktop app's saved settings: its page is always served from this computer (127.0.0.1 or localhost, on a
  // port), so a page from there asks for the file. (The desktop globals, NL_PORT and the rest, aren't set yet this
  // early, so they can't tell.) A published page, or index.html opened from a downloaded copy, never asks.
  var desktop = !!window.NL_PORT || (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname) && !!location.port);
  load(['fonts/fonts.css', 'css/style.css', 'css/desktop.css', 'css/mobile.css', 'css/bench.css', 'css/print.css',
    // Desktop app (Neutralino): its client library, the app's saved settings, then the bridge to the folder.
    // Opened straight in a browser, these do nothing and the app uses the browser's storage instead.
    'js/vendor/neutralino.js'].concat(desktop ? ['.tmp/settings.js'] : [], ['js/host.js',
    // Development only: the mouse as a finger, at other screen sizes. Before anything else that listens for it.
    'js/dev-touch.js',
    // Before anything that animates: animations follow their curves in the desktop app.
    'js/ease-fix.js',
    // Development only: trying an animation curve on everything. (It builds on the one above.)
    'js/dev-curve.js', 'js/smooth-scroll.js', 'js/core.js', 'js/tips.js', 'js/motion.js', 'js/edges.js',
    // Light / dark: set before the page is drawn, so it never flashes the wrong colours.
    'js/theme.js',
    // Development only: other screen sizes. Here so it can go to that page before the app starts.
    'js/dev-view.js']));
  // The loading screen (#boot) normally goes away once start-up is done (js/shell.js warmUp). If start-up fails,
  // it gets out of the way after 10 seconds regardless.
  setTimeout(function () { var b = document.getElementById('boot'); if (b && !window.LOAD_FAILED) b.remove(); }, 10000);
})();
