// Where the app is running, and what it can reach there.
//
//  • As the desktop app ("MMCC" in this folder, built on Neutralino): characters are .json files in
//    ./characters, homebrew rules are .json files in ./homebrew, and the app's own settings (open tab, chosen system, …) are kept in ./.tmp/settings.js, so the
//    whole folder can be copied anywhere and carries everything with it.
//  • As index.html opened in a browser: HOST.app is false and the app falls back to the browser's localStorage.
/* eslint-disable */
var HOST = (function () {
  const app = typeof window !== 'undefined' && !!window.NL_PORT && typeof Neutralino !== 'undefined';
  // Development: developer-only shortcuts (Ctrl+R reload, Ctrl+Shift+R cold restart, js/shell.js) are on only in
  // the desktop app started with ./dev.sh, which passes the development config (neutralino.dev.config.json): it
  // sets NL_DEV, and grants the extra permission a restart needs; the shipped config doesn't. Never in a browser.
  const dev = app && window.NL_DEV === true;
  if (!app) return { app: false, dev };
  Neutralino.init();
  const FS = Neutralino.filesystem;
  const ROOT = NL_PATH, DATA = ROOT + '/.tmp', SETTINGS = DATA + '/settings.js';

  // Write via a temporary file and a rename, so a half-written file is never seen.
  async function writeAtomic(path, text) {
    const tmp = path.replace(/[^/]+$/, (f) => '.' + f + '.part');
    await FS.writeFile(tmp, text);
    await FS.move(tmp, path);
  }

  // ------------------------------------------------------------ settings
  // index.html loads .tmp/settings.js before this file, which sets window.__SETTINGS.
  const mem = Object.assign({}, window.__SETTINGS || {});
  // (a safeguard: if the file wasn't loaded at start-up, the first save reads it from disk first and keeps every
  // setting this run hasn't set itself, so a load that failed can never wipe the saved settings)
  let loaded = typeof window.__SETTINGS === 'object' && window.__SETTINGS !== null;
  let timer = null, chain = Promise.resolve();
  async function mergeFromDisk() {
    if (loaded) return;
    try {
      const t = await FS.readFile(SETTINGS), m = /window\.__SETTINGS\s*=\s*(\{[\s\S]*\});?\s*$/.exec(t);
      const disk = m ? JSON.parse(m[1]) : {};
      for (const k of Object.keys(disk)) if (!Object.prototype.hasOwnProperty.call(mem, k)) mem[k] = disk[k];
      loaded = true;
    } catch (e) { loaded = true; }   // (no file yet: nothing to keep)
  }
  function flushSettings() {
    clearTimeout(timer); timer = null;
    return (chain = chain.then(mergeFromDisk).then(() => FS.createDirectory(DATA).catch(() => {}))
      .then(() => writeAtomic(SETTINGS, '// Saved by the app: last-used tabs, searches and the chosen system.\nwindow.__SETTINGS = ' + JSON.stringify(mem) + ';\n'))
      .catch((e) => console.error('Could not save settings', e)));
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(flushSettings, 300); };
  const settings = {
    get(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    set(k, v) { v = String(v); if (mem[k] !== v) { mem[k] = v; later(); } return true; },
    del(k) { if (k in mem) { delete mem[k]; later(); } },
  };

  // ------------------------------------------------------------ folders of .json files
  // One folder per kind of file: characters/ (one "<Hero name>.json" each) and homebrew/ (one "<Rules name>.json"
  // per set of homebrew rules). Both are local to this copy of the app and are never part of the published site.
  // A file name that's safe on Linux, macOS and Windows, made from the item's name.
  function stemFor(name, fallback) {
    const s = String(name || '').replace(/[\/\\:*?"<>|\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80).trim();
    return s || fallback;
  }
  const isJsonFile = (f) => typeof f === 'string' && f.endsWith('.json') && !f.startsWith('.') && !f.includes('/');
  // A file's identity for change detection: Neutralino's times are whole seconds, so the size is included too.
  const stamp = (st) => st.modifiedAt + st.size / 1e9;
  // One write at a time across every folder, so two quick saves can't race over the same name.
  let queue = Promise.resolve();
  const serial = (fn) => (queue = queue.then(fn, fn));

  function makeFolder(DIR, fallback) {
    const stat = (f) => FS.getStats(DIR + '/' + f).catch(() => null);
    // Keep the current file if it already carries the right name ("Hero.json" or "Hero (2).json"); otherwise the
    // first free "Hero.json", "Hero (2).json", …
    async function chooseFile(name, current) {
      const stem = stemFor(name, fallback);
      if (current) {
        const m = current.slice(0, -5).match(/^(.*?)(?: \((\d+)\))?$/);
        if (m && m[1] === stem) return current;
      }
      for (let n = 1; ; n++) {
        const f = n === 1 ? stem + '.json' : `${stem} (${n}).json`;
        if (f === current || !(await stat(f))) return f;
      }
    }
    const cache = {};   // file → { mtime, data | error }, so unchanged files aren't re-read on every scan
    async function list() {
      await FS.createDirectory(DIR).catch(() => {});
      const entries = await FS.readDirectory(DIR);
      const out = [], seen = {};
      for (const { entry, type } of entries) {
        if (type !== 'FILE' || !isJsonFile(entry)) continue;
        const st = await stat(entry);
        if (!st || !st.isFile) continue;
        const mtime = stamp(st);
        seen[entry] = true;
        if (!cache[entry] || cache[entry].mtime !== mtime) {
          try { cache[entry] = { mtime, data: JSON.parse(await FS.readFile(DIR + '/' + entry)) }; }
          catch (e) { cache[entry] = { mtime, error: 'not valid JSON' }; }
        }
        out.push(Object.assign({ file: entry }, cache[entry]));
      }
      for (const f in cache) if (!seen[f]) delete cache[f];
      return out.sort((a, b) => (a.file < b.file ? -1 : 1));
    }
    const put = ({ file, name, data }) => serial(async () => {
      await FS.createDirectory(DIR).catch(() => {});
      const current = isJsonFile(file) && (await stat(file)) ? file : null;
      const target = await chooseFile(name, current);
      await writeAtomic(DIR + '/' + target, JSON.stringify(data, null, 2) + '\n');
      if (current && current !== target) await FS.remove(DIR + '/' + current).catch(() => {});
      const st = await stat(target);
      return { file: target, mtime: st ? stamp(st) : 0 };
    });
    const del = (file) => serial(async () => { if (isJsonFile(file)) await FS.remove(DIR + '/' + file).catch(() => {}); });
    return { list, put, del };
  }

  // ------------------------------------------------------------ backups
  // Earlier versions of each character, one file per character in .tmp/backups ("<id>.json", a list, newest
  // first). js/shell.js decides when to keep a version and how many.
  const BAK = DATA + '/backups';
  const safeId = (id) => String(id).replace(/[^A-Za-z0-9_-]/g, '');
  const backups = {
    async read(id) { try { const v = JSON.parse(await FS.readFile(BAK + '/' + safeId(id) + '.json')); return Array.isArray(v) ? v : []; } catch (e) { return []; } },
    write: (id, list) => serial(async () => { await FS.createDirectory(DATA).catch(() => {}); await FS.createDirectory(BAK).catch(() => {}); await writeAtomic(BAK + '/' + safeId(id) + '.json', JSON.stringify(list)); }),
    remove: (id) => serial(async () => { await FS.remove(BAK + '/' + safeId(id) + '.json').catch(() => {}); }),
    async ids() { try { return (await FS.readDirectory(BAK)).filter((x) => x.type === 'FILE' && /^[A-Za-z0-9_-]+\.json$/.test(x.entry)).map((x) => x.entry.slice(0, -5)); } catch (e) { return []; } },
  };

  // ------------------------------------------------------------ import / export dialogs
  const JSON_FILTER = [{ name: 'JSON files', extensions: ['json'] }];
  async function saveJSON(name, data, title) {
    const path = await Neutralino.os.showSaveDialog(title || 'Export character', { defaultPath: ROOT + '/' + name, filters: JSON_FILTER });
    if (!path) return false;
    await FS.writeFile(/\.json$/i.test(path) ? path : path + '.json', JSON.stringify(data, null, 2) + '\n');
    return true;
  }
  async function openJSON(title) {
    const [path] = await Neutralino.os.showOpenDialog(title || 'Import', { defaultPath: ROOT + '/', filters: JSON_FILTER });
    return path ? FS.readFile(path) : null;
  }

  // ------------------------------------------------------------ closing the window
  // The window stays open until the app has written everything out (neutralino.config.json:
  // exitProcessOnClose is false).
  const closers = [];
  // Everything waiting to be written (characters, settings) goes out before this resolves.
  async function flush() { for (const fn of closers) await fn(); await flushSettings(); await queue; }
  Neutralino.events.on('windowClose', async () => {
    try { await flush(); }
    catch (e) { console.error(e); }
    finally { Neutralino.app.exit(); }
  });

  return { app: true, dev, settings, folder: makeFolder(ROOT + '/characters', 'Unnamed hero'), brew: makeFolder(ROOT + '/homebrew', 'Homebrew rules'), saveJSON, openJSON, backups, flush, onClose: (fn) => closers.push(fn) };
})();
