// Boot: every game system has registered itself by now.
// (Unless, in development, the window is on its way to showing it at another screen size: js/dev-view.js. That
// file isn't loaded at all if js/boot.js, which lists it, is an older copy the browser kept.)
// (Nor if a file didn't load, which js/boot.js sees to.)
if (!window.LOAD_FAILED && (typeof DEVVIEW === 'undefined' || !DEVVIEW.leaving)) SHELL.start();
