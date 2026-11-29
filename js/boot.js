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
  var v = window.LOAD_V || (window.LOAD_V = '?v=' + Date.now());
  function load(files) {
    document.write(files.map(function (f) {
      return /\.css$/.test(f) ? '<link rel="stylesheet" href="' + f + v + '">' : '<script src="' + f + v + '"><\/script>';
    }).join('\n'));
  }

  if (part === 'app') {
    load(['js/shell.js',
      // The rules (Open Game Content, see LICENSE), homebrew rule sets, and the character editor
      'js/mm/data.js', 'js/mm/homebrew.js', 'js/mm/rules.js', 'js/mm/text.js', 'js/mm/fulltext.js', 'js/mm/archetypes.js', 'js/mm/brew-ui.js', 'js/mm/bio-arrange.js', 'js/mm/app.js',
      'js/main.js']);
    return;
  }

  // The desktop app's saved settings: its page is always served from this computer (127.0.0.1 or localhost, on a
  // port), so a page from there asks for the file. (The desktop globals, NL_PORT and the rest, aren't set yet this
  // early, so they can't tell.) A published page, or index.html opened from a downloaded copy, never asks.
  var desktop = !!window.NL_PORT || (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname) && !!location.port);
  load(['fonts/fonts.css', 'css/style.css', 'css/desktop.css', 'css/print.css',
    // Desktop app (Neutralino): its client library, the app's saved settings, then the bridge to the folder.
    // Opened straight in a browser, these do nothing and the app uses the browser's storage instead.
    'js/vendor/neutralino.js'].concat(desktop ? ['.tmp/settings.js'] : [], ['js/host.js', 'js/smooth-scroll.js', 'js/core.js', 'js/tips.js',
    // Light / dark: set before the page is drawn, so it never flashes the wrong colours.
    'js/theme.js']));
  // The loading screen (#boot) normally goes away once start-up is done (js/shell.js warmUp). If start-up fails,
  // it gets out of the way after 10 seconds regardless.
  setTimeout(function () { var b = document.getElementById('boot'); if (b) b.remove(); }, 10000);
})();
