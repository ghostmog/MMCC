// The application shell: game-system registry, character rosters, routing, and the start screen.
// Each game system registers itself with SHELL.register({ ... }) and draws its own character editor.
/* eslint-disable */
var SHELL = (function () {
  const { h, store, uid } = CORE;
  const HOME_UI = 'ttrpg-home-v1';
  const systems = [];               // in registration order
  const byId = {};
  let home = Object.assign({ sys: null }, store.json(HOME_UI, {}));
  delete home.sel;   // the character list always opens with nothing selected
  delete home.q;     // …and unsearched (the sort order, home.sort, is kept)
  home.multi = [];   // several characters picked at once (Shift- or Ctrl-click), for changes to all of them
  let sys = null;                   // the open character's system
  let S = null;                     // the open character, or null on the start screen
  let lastSaved = null;

  // ------------------------------------------------------------ rosters
  // Two places a character can live:
  //  • the characters/ folder, in the desktop app (js/host.js) — one "<Hero name>.json" per character, kept in
  //    sync both ways (files dropped in, edited or removed in a file manager show up within a couple of seconds);
  //  • otherwise (index.html opened in a browser) this browser's localStorage: one key each (sys.keys.char + id),
  //    sys.keys.roster lists the ids.
  const disk = { on: HOST.app, chars: {} };  // chars: id → { sys, raw (JSON text), file, mtime }
  const localIds = (s) => { const r = store.json(s.keys.roster, null); return Array.isArray(r) ? r : null; };
  const rosterIds = (s) => disk.on ? Object.keys(disk.chars).filter((id) => disk.chars[id].sys === s) : localIds(s);
  const setRoster = (s, ids) => store.set(s.keys.roster, JSON.stringify(ids));
  function loadChar(s, id) {
    try {
      const raw = disk.on ? (disk.chars[id] && disk.chars[id].sys === s ? disk.chars[id].raw : null) : store.get(s.keys.char + id);
      return raw ? Object.assign(s.normalize(JSON.parse(raw)), { id }) : null;
    } catch (e) { return null; }
  }
  const listChars = (s) => (rosterIds(s) || []).map((id) => loadChar(s, id)).filter(Boolean).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  function writeChar(s, c) {
    if (disk.on) { const e = disk.chars[c.id] || (disk.chars[c.id] = { sys: s, file: null, mtime: 0 }); e.raw = JSON.stringify(c); diskWrite(c.id); return; }
    const ok = store.set(s.keys.char + c.id, JSON.stringify(c));
    const ids = localIds(s) || [];
    if (!ids.includes(c.id)) { ids.push(c.id); if (!setRoster(s, ids)) storageFull(); }
    if (!ok) storageFull();
  }
  // The browser's storage for this site is limited (a few megabytes); once it's full, saves fail. Say so once,
  // rather than let changes quietly go unsaved.
  let fullWarned = false;
  function storageFull() {
    if (fullWarned) return; fullWarned = true;
    CORE.tell('This browser’s storage for the app is full, so your latest changes couldn’t be saved. Export the characters you want to keep, then delete ones you don’t need (pictures take the most room).', { title: 'Changes not saved' });
  }
  function addChar(s, c) { c.id = uid(); c.updated = Date.now(); writeChar(s, c); return c; }

  // ------------------------------------------------------------ backups: earlier versions of each character
  // Undo only lasts while the app is open, so a version of each character is also kept: when it's opened (if it
  // changed since the last kept version), every 10 minutes while it's edited, and just before it's deleted,
  // restored from an older version, or changed along with others from the character list. The desktop app keeps
  // the last 20 in .tmp/backups (js/host.js); a browser keeps the last 8, without pictures, as its storage is
  // small. A deleted character's versions stay for 30 days, so it can be brought back (Recently deleted…).
  const BAK_MAX = disk.on ? 20 : 8, BAK_GAP = 10 * 60 * 1000, BAK_KEEP_DELETED = 30 * 24 * 3600 * 1000;
  const bakKey = (s, id) => s.keys.char + 'bak-' + id;
  const bakLast = {};   // character id → when a version was last kept this session
  async function bakRead(s, id) { try { return disk.on ? await HOST.backups.read(id) : store.json(bakKey(s, id), []) || []; } catch (e) { return []; } }
  async function bakWrite(s, id, list) {
    if (disk.on) return HOST.backups.write(id, list.slice(0, BAK_MAX));
    // (in the browser: without pictures, and fewer versions if that's what it takes to fit)
    let l = list.slice(0, BAK_MAX).map((v) => (v.data && v.data.art ? Object.assign({}, v, { data: Object.assign({}, v.data, { art: undefined }) }) : v));
    while (l.length && !store.set(bakKey(s, id), JSON.stringify(l))) l = l.slice(0, -1);
  }
  async function bakIds(s) {
    if (disk.on) return HOST.backups.ids();
    const pre = s.keys.char + 'bak-', out = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(pre)) out.push(k.slice(pre.length)); } } catch (e) {}
    return out;
  }
  // Keep a version of c now (unless it's the same as the last one kept). reason: 'opened' | 'edited' | 'deleted' | 'restored' | 'bulk'
  async function backup(s, c, reason) {
    try {
      const { id, updated, ...data } = JSON.parse(JSON.stringify(c));
      const list = await bakRead(s, c.id), json = JSON.stringify(data);
      bakLast[c.id] = Date.now();
      if (list[0] && JSON.stringify(list[0].data) === json && reason !== 'deleted') return;
      list.unshift({ t: Date.now(), reason, name: s.charName(c) || '', data });
      await bakWrite(s, c.id, list);
    } catch (e) { console.error('Could not keep a backup', e); }
  }
  const timeLabel = (t) => { const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
  const REASONS = { opened: 'when opened', edited: 'while editing', deleted: 'before it was deleted', restored: 'before an earlier version was restored', bulk: 'before a change to several characters' };
  // ⋯ › Earlier versions…: the open character's kept versions, newest first, each with a Restore button.
  async function showVersions() {
    if (!S) return;
    const s = sys, c = S, list = (await bakRead(s, c.id)).filter((v) => v && v.data);
    const note = (d) => { try { return s.versionNote ? s.versionNote(s.normalize(JSON.parse(JSON.stringify(d)))) : ''; } catch (e) { return ''; } };
    const rows = list.map((v) => h('div', { class: 'ver-row' },
      h('div', { class: 'ver-t' }, h('b', {}, timeLabel(v.t)), h('span', {}, `${CORE.ago(v.t)} · kept ${REASONS[v.reason] || ''}`)),
      h('div', { class: 'ver-n' }, h('span', {}, v.name || s.unnamed), h('span', { class: 'muted' }, note(v.data))),
      h('button', { class: 'btn small', onclick: async () => {
        await backup(s, c, 'restored');
        const back = Object.assign(s.normalize(JSON.parse(JSON.stringify(v.data))), { id: c.id });
        if (S && S.id === c.id) {   // (undoable: Ctrl+Z goes back to how it was a moment ago)
          record(snapshot(S)); S = back; lastSaved = snapshot(S); S.updated = Date.now(); writeChar(s, S);
          const box = document.querySelector('.ask'); if (box) box.querySelector('.ask-btns button').click();
          render(); if (s.onRestore) s.onRestore();
        }
      } }, 'Restore')));
    CORE.tell(list.length ? h('div', { class: 'versions' }, h('p', { class: 'ask-p' }, 'A version is kept when you open a character, every ten minutes while you edit it, and before big changes. Restoring one keeps the current version too (and Ctrl+Z undoes it).'), rows)
      : 'No earlier versions yet. One is kept when you open this character again, and every ten minutes while you edit it.', { title: 'Earlier versions', ok: 'Close', wide: true });
  }
  // The character list's ⋯ › Recently deleted…: characters deleted in the last 30 days, from their kept versions.
  async function showDeleted() {
    const s = homeSys(), have = new Set((rosterIds(s) || []).concat(Object.keys(disk.chars))), found = [];
    for (const id of await bakIds(s)) {
      if (have.has(id)) continue;
      const list = await bakRead(s, id), v = list.find((x) => x && x.data);
      if (!v) continue;
      if (Date.now() - list[0].t > BAK_KEEP_DELETED) { if (disk.on) HOST.backups.remove(id); else store.del(bakKey(s, id)); continue; }
      found.push({ id, v, when: list[0].t });
    }
    found.sort((a, b) => b.when - a.when);
    CORE.tell(found.length ? h('div', { class: 'versions' }, found.map(({ id, v, when }) => h('div', { class: 'ver-row' },
      h('div', { class: 'ver-t' }, h('b', {}, v.name || s.unnamed), h('span', {}, `deleted ${CORE.ago(when)}`)),
      h('div', { class: 'ver-n' }),
      h('button', { class: 'btn small', onclick: () => {
        const c = Object.assign(s.normalize(JSON.parse(JSON.stringify(v.data))), { id, updated: Date.now() });
        writeChar(s, c); home.sel = id; home.multi = [];
        const box = document.querySelector('.ask'); if (box) box.querySelector('.ask-btns button').click();
        commit();
      } }, 'Bring back'))))
      : 'Nothing deleted in the last 30 days.', { title: 'Recently deleted', ok: 'Close', wide: true });
  }
  function deleteChar(s, c) {
    backup(s, c, 'deleted');
    if (disk.on) { const e = disk.chars[c.id]; delete disk.chars[c.id]; if (e) diskDelete(e); return; }
    store.del(s.keys.char + c.id); setRoster(s, (localIds(s) || []).filter((x) => x !== c.id));
  }

  // ------------------------------------------------------------ the characters folder (desktop app)
  const pending = {};   // id → timer for a save that hasn't been sent yet
  let inflight = 0;     // writes that change the folder and haven't finished yet
  let writeSeq = 0;     // bumps whenever the app changes the folder, so a scan that overlapped one is thrown away
  const fileData = (id) => { const e = disk.chars[id], c = JSON.parse(e.raw); return Object.assign({ system: e.sys.id }, c); };
  function diskWrite(id) {
    writeSeq++;
    clearTimeout(pending[id]);
    // Typing saves on every keystroke; the file is written once things settle.
    pending[id] = setTimeout(() => sendWrite(id), 400);
  }
  async function sendWrite(id) {
    clearTimeout(pending[id]); delete pending[id];
    const e = disk.chars[id];
    if (!e) return;
    const raw = e.raw, data = fileData(id);
    inflight++;
    try {
      const { file, mtime } = await HOST.folder.put({ file: e.file, name: e.sys.charName(data) || e.sys.unnamed, data });
      if (disk.chars[id] === e) { e.file = file; if (e.raw === raw) e.mtime = mtime; }
      else if (!disk.chars[id]) diskDelete({ file }); // deleted while saving
    } catch (err) { console.error('Could not save to the characters folder', err); diskTrouble(); }
    finally { inflight--; writeSeq++; }
  }
  // Write out anything still waiting for the save delay (the window is closing).
  const flushWrites = () => Promise.all(Object.keys(pending).map(sendWrite));
  async function diskDelete(e) {
    writeSeq++; inflight++;
    try { if (e.file) await HOST.folder.del(e.file); }
    catch (err) { console.error('Could not delete from the characters folder', err); diskTrouble(); }
    finally { inflight--; writeSeq++; }
  }
  let warned = false;
  function diskTrouble() { if (!warned) { warned = true; CORE.tell('Could not write to the “characters” folder — check that it exists and isn’t read-only. Changes are kept in this window until it can.'); } }

  // Read the folder and bring the app up to date with it.
  async function scan() {
    const seq = writeSeq;
    let list;
    try { list = await HOST.folder.list(); } catch (e) { console.error('Could not read the characters folder', e); return; }
    // The app changed the folder while this was being read: the listing may be stale, so wait for the next one.
    if (seq !== writeSeq || inflight || Object.keys(pending).length) return;
    const byFile = {}; for (const id in disk.chars) if (disk.chars[id].file) byFile[disk.chars[id].file] = id;
    const next = {}, rewrite = [];
    let changed = false;
    // A file that already holds its id claims it first, so a copy made in the file manager is the one renumbered.
    list.sort((a, b) => (byFile[b.file] === (b.data && b.data.id)) - (byFile[a.file] === (a.data && a.data.id)));
    for (const { file, mtime, data } of list) {
      if (!data || typeof data !== 'object' || Array.isArray(data)) continue;   // not a character (or broken JSON)
      const s = (data.system && byId[data.system]) || systems.find((x) => x.accepts(data));
      if (!s) continue;
      // The id inside the file keeps links and the open sheet attached to it. Dropped-in files may have none,
      // and a copied file shares its original's — those get a fresh one, written back to the file.
      let id = typeof data.id === 'string' && data.id && !next[data.id] ? data.id : null;
      if (!id) { id = byFile[file] && !next[byFile[file]] ? byFile[file] : uid(); rewrite.push(id); }
      const old = disk.chars[id];
      if (old && old.file === file && old.mtime === mtime && old.sys === s) { next[id] = old; continue; }
      let c;
      try { c = s.fromImport(data); } catch (e) { continue; }
      delete c.system; c.id = id; c.updated = c.updated || Math.round(mtime);
      next[id] = { sys: s, raw: JSON.stringify(c), file, mtime };
      changed = true;
    }
    if (Object.keys(next).length !== Object.keys(disk.chars).length || Object.keys(disk.chars).some((id) => !next[id])) changed = true;
    disk.chars = next;
    for (const id of rewrite) diskWrite(id);
    if (changed && disk.ready) {
      // The open character was edited or removed outside the app.
      if (S && !next[S.id]) { S = null; history.replaceState(null, '', location.pathname + location.search); }
      else if (S && next[S.id]) { const c = loadChar(sys, S.id); if (c && snapshot(c) !== snapshot(S)) { S = c; lastSaved = snapshot(c); if (sys.onOpen) sys.onOpen(c); } }
      backgroundRender();
    }
  }
  async function connect() {
    if (!disk.on) return;
    await scan();
    disk.ready = true;
    let busy = false;
    const poll = async () => { if (busy || document.visibilityState !== 'visible') return; busy = true; try { await scan(); } finally { busy = false; } };
    setInterval(poll, 2000);
    addEventListener('focus', poll);
    document.addEventListener('visibilitychange', poll);
    HOST.onClose(() => { save(); return flushWrites(); });
  }
  const snapshot = (c) => { const { updated, id, ...rest } = c; return JSON.stringify(rest); };

  function register(s) {
    systems.push(s); byId[s.id] = s;
    if (!rosterIds(s)) { setRoster(s, []); if (s.migrate) for (const c of s.migrate() || []) addChar(s, c); }
  }
  const homeSys = () => byId[home.sys] || systems[0];

  // ------------------------------------------------------------ saving & routing
  // ------------------------------------------------------------ undo / redo
  // Every change to the open character goes through save(), so the state before each change is kept on a
  // stack (per character, up to 100 steps). A burst of typing in one field counts as one step.
  // (The stacks of a hero and its minions are kept together, so going between them loses none; opening anyone
  // else starts afresh.)
  const hists = {};   // character id → { root: its hero's id, undo, redo, key, t }
  function rootOf(c) {
    const seen = new Set([c.id]);
    while (c.parent && !seen.has(c.parent)) { const up = loadChar(sys || homeSys(), c.parent); if (!up) break; seen.add(up.id); c = up; }
    return c;
  }
  function keepHists(c) { const root = rootOf(c).id; for (const id of Object.keys(hists)) if (hists[id].root !== root) delete hists[id]; }
  const isTyping = (el) => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|range)$/.test(el.type)));
  function record(before, c) {
    c = c || S;
    const hist = hists[c.id] || (hists[c.id] = { root: rootOf(c).id, undo: [], redo: [], key: null, t: 0 });
    const ae = document.activeElement, key = isTyping(ae) && ae.dataset ? ae.dataset.k : null, now = Date.now();
    if (!(key && key === hist.key && now - hist.t < 1500)) { hist.undo.push(before); if (hist.undo.length > 100) hist.undo.shift(); }
    hist.redo = []; hist.key = key; hist.t = now;
  }
  function travel(a, b) {
    const hist = S && hists[S.id], from = hist && hist[a], to = hist && hist[b];
    if (!from || !from.length) return;
    to.push(snapshot(S));
    const prev = Object.assign(sys.normalize(JSON.parse(from.pop())), { id: S.id });
    S = prev; lastSaved = snapshot(S); S.updated = Date.now(); writeChar(sys, S);
    hist.key = null;
    render();
  }
  const undo = () => travel('undo', 'redo'), redo = () => travel('redo', 'undo');
  const canUndo = () => !!S && !!hists[S.id] && hists[S.id].undo.length > 0, canRedo = () => !!S && !!hists[S.id] && hists[S.id].redo.length > 0;
  addEventListener('keydown', (e) => {
    if (!S || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  });

  function save() {
    if (S && sys) {
      const json = snapshot(S);
      if (json !== lastSaved) {
        if (lastSaved != null) record(lastSaved); lastSaved = json; S.updated = Date.now(); writeChar(sys, S);
        if (Date.now() - (bakLast[S.id] || 0) > BAK_GAP) backup(sys, S, 'edited');
      }
    }
    if (sys && sys.saveUI) sys.saveUI();
    store.set(HOME_UI, JSON.stringify(home));
  }
  const commit = () => { save(); render(); };
  // Save a change to a character that isn't the open one (a minion's hero, say), undoable from that character.
  // (quiet: not something to undo, such as a name kept in step)
  function saveOther(c, quiet) {
    if (S && S.id === c.id) return;   // (the open one is saved by save())
    const old = loadChar(sys, c.id), before = old && snapshot(old);
    if (before === snapshot(c)) return;
    if (before && !quiet) record(before, c);
    c.updated = Date.now(); writeChar(sys, c);
    if (Date.now() - (bakLast[c.id] || 0) > BAK_GAP) backup(sys, c, 'edited');
  }
  // o.replace: take the place of the character that was open in the browser's history, rather than adding to it
  function openChar(c, s, o) {
    sys = s || sys; S = c; lastSaved = snapshot(c); keepHists(c);
    home.sys = sys.id;
    backup(sys, c, 'opened');
    if (sys.onOpen) sys.onOpen(c);
    const hash = '#' + sys.id + '/' + c.id;
    if (location.hash !== hash) history[o && o.replace ? 'replaceState' : 'pushState'](null, '', hash);
    commit(); window.scrollTo(0, 0);
  }
  function goHome() {
    S = null; home.sel = null;   // back on the character list, nothing is selected until you pick someone
    if (location.hash) history.pushState(null, '', location.pathname + location.search);
    commit(); window.scrollTo(0, 0);
  }
  // A new character: a blank sheet (the default), or one of the system's ready-made starting points
  // (s.starters(): [{ id, name, blurb, choices, variants, variantLabel, make(variant) }]), picked in a dialog.
  async function newChar(s) {
    s = s || sys || homeSys();
    const starters = s.starters ? s.starters() : [];
    if (!starters.length) { openChar(addChar(s, s.blank()), s); return; }
    const pickState = { mode: 'custom', id: starters[0].id, variant: null };
    // Built once; choosing a mode or an archetype only moves the highlights and refills the details, so the
    // archetype list can glide open and shut (a 0fr → 1fr grid row, css .nc-arch-wrap) instead of popping in.
    const choice = (mode, title, sub, icon) => h('label', { class: 'nc-opt', 'data-mode': mode },
      h('input', { type: 'radio', name: 'nc-mode', checked: pickState.mode === mode ? true : null, onchange: () => { pickState.mode = mode; sync(); } }),
      h('span', { class: 'nc-ico', 'aria-hidden': 'true' }, icon),
      h('span', { class: 'nc-txt' }, h('b', {}, title), h('small', {}, sub)),
      h('span', { class: 'nc-dot', 'aria-hidden': 'true' }));
    const create = () => { const ok = document.querySelector('.ask .ask-btns .primary'); if (ok) ok.click(); };
    const cards = starters.map((x) => h('button', { type: 'button', role: 'radio', class: 'nc-card', 'data-id': x.id,
      onclick: () => { pickState.id = x.id; pickState.variant = null; sync(); }, ondblclick: () => { pickState.id = x.id; create(); } },
      h('b', {}, x.name), h('small', {}, x.blurb)));
    const detail = h('div', { class: 'nc-detail', 'aria-live': 'polite' });
    const arch = h('div', { class: 'nc-arch-wrap' }, h('div', { class: 'nc-arch' },
      h('div', { class: 'nc-grid-wrap' }, h('div', { class: 'nc-grid', role: 'radiogroup', 'aria-label': 'Archetype' }, cards)), detail));
    const body = h('div', { class: 'nc' },
      h('div', { class: 'nc-opts' }, choice('custom', 'Custom hero', 'Start from a blank sheet and build it your way.', '+'),
        choice('archetype', 'From an archetype', `Start from one of the book’s ${starters.length} ready-made heroes (power level 10, 150 points), then make it your own.`, '★')),
      arch);
    let shownId = null;
    const sync = () => {
      const on = pickState.mode === 'archetype';
      body.querySelectorAll('.nc-opt').forEach((o) => o.classList.toggle('on', o.dataset.mode === pickState.mode));
      arch.classList.toggle('open', on); arch.inert = !on;
      cards.forEach((c) => { const sel = c.dataset.id === pickState.id; c.classList.toggle('on', sel); c.setAttribute('aria-checked', sel ? 'true' : 'false'); c.tabIndex = on ? 0 : -1; });
      const st = starters.find((x) => x.id === pickState.id);
      if (st && st.id !== shownId) {
        shownId = st.id;
        detail.replaceChildren(...[   // (replaceChildren writes a null out as the text "null", so the absent parts are dropped)
          h('div', { class: 'nc-d-head' }, h('b', {}, st.name),
            st.variants ? h('label', { class: 'nc-var' }, h('span', {}, st.variantLabel || 'Option'),
              h('select', { onchange: (e) => { pickState.variant = e.target.value; } }, st.variants.map((v) => h('option', { value: v, selected: v === (pickState.variant || st.variants[0]) ? true : null }, v)))) : null),
          st.choices ? h('p', { class: 'nc-note' }, h('span', { class: 'nc-note-k' }, 'Choices in the book'), st.choices) : null,
          st.bookNote ? h('p', { class: 'nc-note muted' }, st.bookNote) : null].filter(Boolean));
        detail.classList.remove('swap'); void detail.offsetWidth; detail.classList.add('swap');
      }
    };
    sync();
    if (!await CORE.ask(body, { title: 'New character', ok: 'Create', wide: true })) return;
    if (pickState.mode === 'custom') { openChar(addChar(s, s.blank()), s); return; }
    const st = starters.find((x) => x.id === pickState.id);
    openChar(addChar(s, st.make(pickState.variant || (st.variants ? st.variants[0] : ''))), s);
  }
  function route() {
    const raw = decodeURIComponent(location.hash.slice(1));
    let s = null, id = raw;
    if (raw.includes('/')) { const i = raw.indexOf('/'); s = byId[raw.slice(0, i)] || systems.find((x) => x.legacyHash); id = raw.slice(i + 1); }
    else if (raw) s = systems.find((x) => x.legacyHash); // links from before there were several systems (and, above, from when this one went by another name)
    S = s && id ? loadChar(s, id) : null;
    if (S) { sys = s; home.sys = s.id; lastSaved = snapshot(S); keepHists(S); if (sys.onOpen) sys.onOpen(S); backup(sys, S, 'opened'); }
    else if (raw) history.replaceState(null, '', location.pathname + location.search);
  }
  addEventListener('popstate', () => { route(); render(); window.scrollTo(0, 0); });

  // ------------------------------------------------------------ import / export
  function importText(text) {
    try {
      const data = JSON.parse(text);
      const notOurs = 'That file isn’t a character or homebrew rules exported from this app.';
      if (!data || typeof data !== 'object' || Array.isArray(data)) { CORE.tell(notOurs); return; }
      // A system can take files that aren't characters (homebrew rules, for one).
      for (const x of systems) if (x.importOther && x.importOther(data, text)) return;
      // A file names its system (files from before that are the first system's sheets); one this app doesn't
      // know, or that doesn't look like a character at all, is turned away rather than becoming a blank hero.
      const s = systems.find((x) => x.accepts(data));
      if (!s) { CORE.tell(typeof data.system === 'string' && !byId[data.system] ? `That file is for a game this app doesn’t build (“${data.system}”).` : notOurs); return; }
      // Several characters exported together (from a multiple selection): add them all, and select them.
      if (Array.isArray(data.characters)) {
        const list = data.characters.filter((d) => d && typeof d === 'object' && !Array.isArray(d));
        if (!list.length) { CORE.tell('That file doesn’t have any characters in it.'); return; }
        const added = list.map((d) => { const c = s.fromImport(Object.assign({ system: data.system }, d)); delete c.id; return addChar(s, c); });
        if (S) goHome();
        home.sys = s.id; home.multi = added.length > 1 ? added.map((c) => c.id) : []; home.sel = added.length ? added[added.length - 1].id : null; commit();
        return;
      }
      const c = s.fromImport(data); delete c.id;
      openChar(addChar(s, c), s);
    } catch (err) { CORE.tell('Could not read that file.'); }
  }
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (f) importText(await f.text());
  } });
  async function importFile() {
    if (!HOST.app) return fileInput.click();
    try { const text = await HOST.openJSON(); if (text != null) importText(text); }
    catch (err) { console.error(err); CORE.tell('Could not read that file.'); }
  }
  async function exportChar(c, name) {
    const { id, updated, ...rest } = c, file = (name || 'character') + '.json';
    if (!HOST.app) return CORE.download(file, rest);
    try { await HOST.saveJSON(file, Object.assign({ system: sys.id }, rest)); }
    catch (err) { console.error(err); CORE.tell('Could not save that file.'); }
  }

  // ------------------------------------------------------------ the window frame
  // Every screen is one desktop window: a toolbar, an optional strip (the budget gauge), a row of section tabs,
  // the main pane with an inspector beside it on the right, and a status bar. The window itself never scrolls;
  // each pane scrolls on its own and keeps its place across re-renders (data-scroll, see render()).
  //  o = { brand, onBrand, title, tools: [...] (left), right: [...], actions: [...], band,
  //        nav: [{ id, label, count, title }], tab, onTab,
  //        key (what the tabs belong to, if not just the open character: switching tabs animates within it),
  //        strip (a row between the tabs and the page), main, mainKey, inspector: { tabs: [[id, label, cls]], cur, onTab, body } | null, status: [...] }
  let navNow = null;   // the current tabs, for Ctrl+1…9
  function showInspector() {}   // the inspector is always shown now; kept for the systems' calls
  // Tab changes animate (see render): the highlight glides from the old tab to the new one, and the page slides
  // in from the side of the tab you went to. frameNow holds what the frame being built shows.
  let frameNow = null;
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function frame(o) {
    navNow = o.nav && o.onTab ? { ids: o.nav.map((n) => n.id), go: o.onTab } : null;
    frameNow = { key: o.key || (S ? 'c:' + S.id : 'home'), char: S ? S.id : null, idx: (o.nav || []).findIndex((n) => n.id === o.tab), insp: o.inspector ? o.inspector.cur : null };
    const tabs = (o.nav || []).map((n, i) => {
      const on = n.id === o.tab;
      return h('button', { class: 'tab' + (on ? ' on' : '') + (n.cls ? ' ' + n.cls : ''), style: n.style || null, 'data-tab': n.id, role: 'tab', 'aria-selected': on ? 'true' : 'false', title: n.title || (i < 9 ? `Ctrl+${i + 1}` : null), onclick: () => o.onTab(n.id) },
        n.color ? h('i', { class: 'tab-swatch', style: Array.isArray(n.color) ? `background:linear-gradient(90deg, var(${n.color[0]}) 50%, var(${n.color[1]}) 50%)` : `background:var(${n.color})`, 'aria-hidden': 'true' }) : null, n.label, n.count != null ? h('span', { class: 'count' }, n.count) : null);
    });
    const ins = o.inspector ? h('aside', { class: 'app-insp', 'aria-label': 'Inspector' },
      o.inspector.tabs && o.inspector.tabs.length > 1 ? h('div', { class: 'insp-tabs', role: 'tablist' }, o.inspector.tabs.map(([id, label, cls]) =>
        h('button', { role: 'tab', class: (id === o.inspector.cur ? 'on' : '') + (cls ? ' ' + cls : ''), 'aria-selected': id === o.inspector.cur ? 'true' : 'false', onclick: () => o.inspector.onTab(id) }, label))) : null,
      h('div', { class: 'insp-body', 'data-scroll': 'insp:' + (o.inspector.cur || '') }, o.inspector.body)) : null;
    return h('div', { class: 'app' + (ins ? '' : ' no-insp') + (o.band ? ' has-band' : '') + (o.strip ? ' has-strip' : '') },
      // Three parts: what you're looking at (and its main numbers) on the left, the logo in the middle, and
      // settings and commands on the right. The right runs from the general to the specific, in groups: find,
      // undo and redo, this screen's settings (o.right: a character's rules), then commands (o.actions).
      h('header', { class: 'app-tb' },
        h('div', { class: 'tb-left' },
          o.back ? h('button', { class: 'tb-back', title: o.backTitle || 'Back to your characters', 'aria-label': o.backTitle || 'Back to your characters', onclick: o.back }, icon('back')) : null,
          o.title, o.tools || null),
        h('div', { class: 'tb-center' }, h('button', { class: 'brand', title: o.brandTitle || 'Your characters', onclick: o.onBrand || goHome }, o.brand), o.band || null),
        h('div', { class: 'tb-right' },
          h('button', { class: 'tb-btn tb-find', title: 'Find a command, or add a power, effect, advantage… (Ctrl+K)', 'aria-label': 'Search (Ctrl+K)', onclick: openPalette },
            icon('search'), h('span', { class: 'tb-find-l' }, 'Search'), h('kbd', { class: 'tb-kbd' }, 'Ctrl K')),
          // light / dark (js/theme.js)
          typeof THEME !== 'undefined' ? THEME.button() : null,
          S ? h('span', { class: 'tb-group', role: 'group', 'aria-label': 'Undo and redo' },
            h('button', { class: 'tb-btn icon-btn', title: 'Undo (Ctrl+Z)', 'aria-label': 'Undo', disabled: !canUndo(), onclick: undo }, icon('undo')),
            h('button', { class: 'tb-btn icon-btn', title: 'Redo (Ctrl+Shift+Z)', 'aria-label': 'Redo', disabled: !canRedo(), onclick: redo }, icon('redo'))) : null,
          o.right ? h('span', { class: 'tb-set' }, o.right) : null,
          o.actions ? h('span', { class: 'tb-acts' }, o.actions) : null)),
      tabs.length ? h('nav', { class: 'app-tabs', role: 'tablist', 'aria-label': 'Sections' }, h('span', { class: 'tab-ink', 'aria-hidden': 'true' }), tabs) : null,
      o.strip ? h('div', { class: 'app-strip' }, o.strip) : null,
      h('div', { class: 'app-body' },
        h('main', { class: 'app-main', 'data-scroll': 'main:' + (o.mainKey || o.tab || '') }, o.main),
        ins),
      h('footer', { class: 'app-sb no-print' }, o.status || null, h('span', { class: 'grow' }),
        // (so you can tell at a glance that the developer shortcuts are on)
        HOST.dev ? h('span', { class: 'sb-dev', title: 'Development mode: Ctrl+R saves and reloads the app, Ctrl+Shift+R saves and restarts it cold' }, 'Development · Ctrl+R / Ctrl+Shift+R') : null,
        h('span', { class: 'sb-save', title: disk.on ? 'Every change is written to its file in the “characters” folder next to the app; copy them out or drop new ones in at any time.'
          : 'Every change is saved in this browser only: clearing your browser data deletes your characters, so export the ones you want to keep.' },
          disk.on ? 'Saved to the characters folder' : 'Saved in this browser')));
  }
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (/^[1-9]$/.test(e.key) && navNow) { const id = navNow.ids[+e.key - 1]; if (id) { e.preventDefault(); navNow.go(id); } }
  });
  // ------------------------------------------------------------ keyboard shortcuts (?)
  // Every shortcut in the app, in one box: press ? (anywhere you aren't typing), or pick it from a menu.
  const SHORTCUTS = [
    ['Anywhere', [['Ctrl K', 'Search: add a power, effect or advantage, go to a tab, run a command'], ['?', 'This list of shortcuts'],
      ['Esc', 'Close a menu, dialog or search'], ['Ctrl +  Ctrl −', 'Larger or smaller text (everything scales)'], ['Ctrl 0', 'Text back to 100%'], ['0–9', 'With the pointer over a number box, type to fill it (no click needed)']]],
    ['Editing a character', [['Ctrl 1 … 7', 'Go to a tab: Sheet, Abilities & Defenses, Skills, Advantages, Powers, Biography, Minions (if there are any)'],
      ['Ctrl Z', 'Undo'], ['Ctrl Shift Z  or  Ctrl Y', 'Redo']]],
    ['Powers tab outline', [['↑ ↓', 'Move through powers, arrays and effects'], ['← →', 'Fold or unfold a power'], ['Home  End', 'First or last item'], ['F2', 'Rename the selected item']]],
    ['Character list', [['← → ↑ ↓', 'Move between characters'], ['Enter  or double-click', 'Open the character'], ['Delete', 'Delete the selected characters'],
      ['Shift-click  or  Ctrl-click', 'Add a character to the selection, or take it out'], ['Ctrl A', 'Select every character'], ['Esc', 'Clear the selection'], ['Ctrl F', 'Search the characters']]],
  ];
  function showShortcuts() {
    const keys = (k) => k.split(/(\s+or\s+|\s{2,})/).map((part) => /^\s+or\s+$/.test(part) ? h('span', { class: 'sc-or' }, ' or ') : /^\s{2,}$/.test(part) ? ' '
      : part.split(' ').map((x, i) => [i ? ' ' : '', /^(double-click|Shift-click|Ctrl-click)$/.test(x) ? h('span', { class: 'sc-or' }, x) : h('kbd', {}, x)]));
    const list = SHORTCUTS.concat(HOST.dev ? [['Development', [['Ctrl R', 'Save and reload the app'], ['Ctrl Shift R', 'Save and restart it cold']]]] : []);
    CORE.tell(h('div', { class: 'shortcuts' }, list.map(([group, rows]) => h('section', {},
      h('h3', {}, group), h('dl', {}, rows.map(([k, what]) => [h('dt', {}, keys(k)), h('dd', {}, what)]))))), { title: 'Keyboard shortcuts', ok: 'Close', wide: true });
  }
  // ⋯ › Text size…: the sizes as a row of buttons, applied as you click (js/theme.js UISCALE).
  function showTextSize() {
    if (typeof UISCALE === 'undefined') return;
    const btns = UISCALE.STEPS.map((v) => h('button', { type: 'button', class: 'ts-b' + (v === UISCALE.scale ? ' on' : ''), 'aria-pressed': v === UISCALE.scale ? 'true' : 'false',
      onclick: (e) => { UISCALE.set(v); for (const b of e.currentTarget.parentElement.children) { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } } }, Math.round(v * 100) + '%'));
    CORE.tell(h('div', { class: 'ts' }, h('div', { class: 'ts-row', role: 'group', 'aria-label': 'Text size' }, btns),
      h('p', { class: 'ask-p' }, 'Everything scales together: text, buttons and spacing. Ctrl + and Ctrl − change it from anywhere, Ctrl 0 goes back to 100%.')), { title: 'Text size', ok: 'Done' });
  }
  addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.ask')) return;
    const t = e.target; if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    e.preventDefault(); showShortcuts();
  });
  // ------------------------------------------------------------ command palette (Ctrl+K)
  // Type to find anything you can do: go to a tab, or add a power, effect, advantage, talent… The open system
  // supplies its commands (sys.commands(): [{ name, desc, group, run }]); the shell adds its own.
  const pal = { open: false, q: '', idx: 0, list: [] };
  const palBox = h('div', { class: 'palette-wrap', hidden: true, onpointerdown: (e) => { if (e.target === palBox) closePalette(); } });
  document.addEventListener('DOMContentLoaded', () => document.body.append(palBox));
  if (document.body) document.body.append(palBox);
  function paletteCommands() {
    const out = S && sys && sys.commands ? sys.commands(S) : [];
    if (S) out.push(
      { group: 'App', name: 'Undo', desc: 'Ctrl+Z', run: undo }, { group: 'App', name: 'Redo', desc: 'Ctrl+Shift+Z', run: redo },
      { group: 'App', name: 'Print the character sheet', run: () => setTimeout(() => window.print(), 50) },
      { group: 'App', name: 'Export this character', desc: 'save as a .json file', run: () => exportChar(S, sys.charName(S) || 'character') },
      { group: 'App', name: 'Back to your characters', run: goHome });
    out.push({ group: 'App', name: 'New character', run: () => newChar() }, { group: 'App', name: 'Import a character…', run: importFile },
      { group: 'App', name: 'Switch light / dark mode', run: () => typeof THEME !== 'undefined' && THEME.toggle() },
      { group: 'App', name: 'Keyboard shortcuts', desc: '?', run: () => setTimeout(showShortcuts, 0) },
      { group: 'App', name: 'Text size…', desc: 'Ctrl + / Ctrl −', run: () => setTimeout(showTextSize, 0) });
    return out;
  }
  function openPalette() { pal.open = true; pal.q = ''; pal.idx = 0; drawPalette(); const i = palBox.querySelector('input'); if (i) i.focus(); }
  function closePalette() { pal.open = false; palBox.hidden = true; palBox.replaceChildren(); }
  function drawPalette() {
    if (!pal.open) return;
    const q = pal.q.trim();
    const all = paletteCommands();
    pal.list = all.map((c, i) => ({ c, i, s: CORE.searchScore(q, c.name, c.desc || '', c.group || '') })).filter((r) => r.s > 0)
      .sort((a, b) => q ? b.s - a.s || a.i - b.i : a.i - b.i).slice(0, 60).map((r) => r.c);
    pal.idx = Math.max(0, Math.min(pal.idx, pal.list.length - 1));
    const run = (c) => { closePalette(); c.run(); };
    let lastG = null;
    const rows = [];
    pal.list.forEach((c, i) => {
      if (!q && c.group !== lastG) { rows.push(h('li', { class: 'pal-g', role: 'presentation' }, c.group)); lastG = c.group; }
      rows.push(h('li', { class: 'pal-i' + (i === pal.idx ? ' on' : ''), role: 'option', 'aria-selected': i === pal.idx ? 'true' : 'false',
        onpointermove: () => { if (pal.idx !== i) { pal.idx = i; palBox.querySelectorAll('.pal-i').forEach((el, j) => el.classList.toggle('on', j === i)); } }, onclick: () => run(c) },
        h('span', { class: 'pal-n' }, c.name), c.desc ? h('span', { class: 'pal-d' }, c.desc) : null, q && c.group ? h('span', { class: 'pal-t' }, c.group) : null));
    });
    const input = h('input', { type: 'search', value: pal.q, placeholder: 'Type to find a tab, power, effect, advantage… (↑↓ Enter, Esc to close)', 'aria-label': 'Command',
      oninput: (e) => { pal.q = e.target.value; pal.idx = 0; drawPalette(); const i = palBox.querySelector('input'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); },
      onkeydown: (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pal.idx = (pal.idx + (e.key === 'ArrowDown' ? 1 : -1) + pal.list.length) % Math.max(1, pal.list.length); drawPalette(); const i = palBox.querySelector('input'); i.focus(); const on = palBox.querySelector('.pal-i.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
        else if (e.key === 'Enter') { e.preventDefault(); const c = pal.list[pal.idx]; if (c) run(c); }
        else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
      } });
    palBox.replaceChildren(h('div', { class: 'palette', role: 'dialog', 'aria-label': 'Command palette' }, input,
      h('ul', { role: 'listbox' }, rows.length ? rows : h('li', { class: 'pal-none' }, 'Nothing matches.'))));
    palBox.hidden = false;
  }
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.open ? closePalette() : openPalette(); }
  });

  // A toolbar button.
  // Line icons for the toolbar, drawn in the text colour.
  const ICONS = {
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    go: '<path d="M5 12h13"/><path d="M12.5 6.5L18 12l-5.5 5.5"/>',
    download: '<path d="M12 4v11"/><path d="M7 10.5l5 5 5-5"/><path d="M5 20h14"/>',
    book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>',
    caret: '<path d="M7 10l5 5 5-5"/>',
    warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4"/><path d="M12 17.5v.01"/>',
    more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  };
  function icon(name) {
    const el = h('span', { class: 'tb-ico', 'aria-hidden': 'true' });
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">${ICONS[name]}</svg>`;
    return el;
  }
  const tbBtn = (label, onclick, title, cls) => h('button', { class: 'tb-btn' + (cls ? ' ' + cls : ''), title: title || null, onclick }, label);

  // ------------------------------------------------------------ character art
  // Choose a picture from a file (or drop one onto a portrait); it's fitted to a square, scaled down and stored in
  // the character.
  const artInput = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const f = e.target.files[0], to = artInput._for; e.target.value = ''; artInput._for = null;
    if (f && to) setArtFromFile(to.s, to.c, f);
  } });
  async function setArtFromFile(s, c, file) {
    let url;
    // (it's fitted to the square portrait first: move and zoom it in a dialog, js/core.js cropImage)
    try { url = await CORE.cropImage(file, 512); } catch (e) { CORE.tell('That file isn’t an image this browser can read.'); return; }
    if (url) setArt(s, c, url);
  }
  function setArt(s, c, url) {
    const target = S && S.id === c.id ? S : c;
    if (url) target.art = url; else delete target.art;
    if (target === S) { commit(); return; }
    target.updated = Date.now(); writeChar(s, target); commit();
  }
  // A file dropped anywhere else mustn't make the window navigate away to it.
  addEventListener('dragover', (e) => { if (Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files')) e.preventDefault(); });
  addEventListener('drop', (e) => { if (Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files')) e.preventDefault(); });
  function chooseArt(s, c) { artInput._for = { s, c }; artInput.click(); }
  const imageFile = (e) => Array.from((e.dataTransfer && e.dataTransfer.files) || []).find((f) => /^image\//.test(f.type));
  // Drop an image file on el to make it the character's picture.
  function artDrop(el, s, c) {
    el.addEventListener('dragover', (e) => { if (Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); el.classList.add('art-drop'); } });
    el.addEventListener('dragleave', () => el.classList.remove('art-drop'));
    el.addEventListener('drop', (e) => { const f = imageFile(e); el.classList.remove('art-drop'); if (f) { e.preventDefault(); setArtFromFile(s, c, f); } });
    return el;
  }
  // A small menu under a portrait: choose a picture, or remove it.
  const artMenuBox = h('div', { class: 'art-menu', role: 'menu', hidden: true });
  const closeArtMenu = () => { artMenuBox.hidden = true; artMenuBox.replaceChildren(); };
  addEventListener('pointerdown', (e) => { if (!artMenuBox.hidden && !artMenuBox.contains(e.target)) closeArtMenu(); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !artMenuBox.hidden) { e.preventDefault(); closeArtMenu(); } });
  // A small pop-up menu under anchor. items: [[label, fn, title?]] (null entries are skipped); tip: a note at the bottom.
  function openMenu(anchor, items, tip) {
    artMenuBox.replaceChildren(...items.filter(Boolean).map(([label, fn, title]) => h('button', { role: 'menuitem', title: title || null, onclick: () => { closeArtMenu(); fn(); } }, label)),
      tip ? h('div', { class: 'art-menu-tip' }, tip) : '');
    if (!artMenuBox.isConnected) document.body.append(artMenuBox);
    artMenuBox.hidden = false;
    const r = anchor.getBoundingClientRect(), b = artMenuBox.getBoundingClientRect();
    artMenuBox.style.left = Math.max(8, Math.min(r.left, innerWidth - b.width - 8)) + 'px';
    artMenuBox.style.top = (r.bottom + 6 + b.height > innerHeight ? Math.max(8, r.top - b.height - 6) : r.bottom + 6) + 'px';
    const first = artMenuBox.querySelector('button'); if (first) first.focus();
  }
  // A character card's commands (its ⋯ button, or a right-click on the card).
  function duplicateOne(s, c) {
    const nm = s.charName(c), copy = s.normalize(JSON.parse(JSON.stringify(c)));
    s.setName(copy, (nm || s.unnamed) + ' (copy)'); return addChar(s, copy);
  }
  function duplicateChar(s, c) { home.sel = duplicateOne(s, c).id; home.multi = []; commit(); }
  async function removeChar(s, c) {
    const nm = s.charName(c);
    if (!await CORE.ask(`${nm || 'This unnamed character'} will be deleted. This can’t be undone, so export it first if you want to keep it.`, { title: 'Delete this character?', ok: 'Delete', danger: true })) return;
    deleteChar(s, c); commit();
  }
  // A new name, typed in a box of its own (Enter keeps it, Escape leaves the name as it was).
  async function renameChar(s, c) {
    const inp = h('input', { type: 'text', class: 'ask-input', value: s.charName(c) || '', placeholder: s.unnamed, 'aria-label': 'Name', spellcheck: 'false' });
    const ask = CORE.ask(inp, { title: 'Rename character', ok: 'Rename' });
    inp.focus(); inp.select();
    if (!await ask) return;
    const nm = inp.value.trim(), target = S && S.id === c.id ? S : c;
    if (nm === (s.charName(target) || '')) return;
    s.setName(target, nm);
    if (target === S) { commit(); return; }
    target.updated = Date.now(); writeChar(s, target); commit();
  }
  const cardMenu = (anchor, s, c) => openMenu(anchor, [['Open', () => openChar(c, s)], ['Rename…', () => renameChar(s, c)], ['Duplicate', () => duplicateChar(s, c)], ['Export…', () => exportFrom(s, c)],
    [c.art ? 'Change picture…' : 'Choose a picture…', () => chooseArt(s, c)], c.art ? ['Remove picture', () => setArt(s, c, null)] : null, ['Delete…', () => removeChar(s, c)]],
    'Double-click a card to open it; drop an image on it to use as the picture.');
  const openArtMenu = (anchor, s, c) => openMenu(anchor, [[c.art ? 'Change picture…' : 'Choose a picture…', () => chooseArt(s, c)], c.art ? ['Remove picture', () => setArt(s, c, null)] : null],
    'Tip: you can also drop an image file onto the portrait.');
  // A toolbar button that opens a menu of less-used commands.
  const menuBtn = (label, items, title) => h('button', { class: 'tb-btn tb-more', title: title || 'More', 'aria-haspopup': 'menu', onclick: (e) => {
    if (!artMenuBox.hidden) { closeArtMenu(); return; } openMenu(e.currentTarget, typeof items === 'function' ? items() : items); } }, label);
  // The open character's portrait (or another's) for its toolbar: click for the menu, or drop an image on it.
  function avatar(who) {
    if (!S || !sys) return null;
    const s = sys, c = who || S, nm = s.charName(c);
    return artDrop(h('button', { class: 'tb-avatar', title: c.art ? 'Change or remove the picture (or drop an image here)' : 'Add a picture (or drop an image here)', 'aria-label': 'Character picture',
      onclick: (e) => openArtMenu(e.currentTarget, s, c) }, CORE.art(c.art, '', nm || s.unnamed)), s, c);
  }

  // ------------------------------------------------------------ start screen: a grid of character cards
  // The character list's search and sort: by name (and anything else the system adds, s.searchText), ordered by
  // last edit, name, or one of the system's own orders (s.sorts: [{ id, label, key(c), desc }]).
  // ------------------------------------------------------------ allies: characters that belong to another
  // A minion, sidekick or summoned creature is a character of its own with `parent` (its hero's id);
  // which of the hero's advantages or effects it's for is kept on those. It's left off the character list (its hero's card
  // counts it) and opened from its hero; if its hero is deleted it becomes an ordinary character.
  // (This is asked for on every redraw, so only characters whose saved text names c as their parent are read.)
  function alliesOf(s, c) {
    const mark = `"parent":${JSON.stringify(c.id)}`, raw = (id) => (disk.on ? (disk.chars[id] || {}).raw : store.get(s.keys.char + id)) || '';
    return (rosterIds(s) || []).filter((id) => id !== c.id && raw(id).includes(mark)).map((id) => loadChar(s, id)).filter((x) => x && x.parent === c.id);
  }
  // A new ally. Returns its id.
  function newAlly(parent, fields) {
    const s = sys || homeSys();
    return addChar(s, Object.assign(s.blank(), fields, { parent: parent.id })).id;
  }
  function openById(id, o) { const s = sys || homeSys(), c = loadChar(s, id); if (c) openChar(c, s, o); }
  // (leave() closes its pages first, so there's nothing open left to save it again; gone() tidies up after it)
  async function deleteAlly(c, leave, gone) {
    const s = sys || homeSys();
    if (!await CORE.ask(`${s.charName(c) || 'This unnamed minion'} will be deleted. For 30 days, you can bring it back from Recently deleted (the character list’s ⋯ menu).`, { title: 'Delete this minion?', ok: 'Delete', danger: true })) return;
    leave(); deleteChar(s, c); gone(); commit();
  }
  function shownChars(s) {
    const ids = new Set((listChars(s)).map((c) => c.id));
    const all = listChars(s).filter((c) => !(c.parent && ids.has(c.parent))), q = (home.q || '').trim().toLowerCase();
    let list = q ? all.filter((c) => ((s.charName(c) || '') + ' ' + (s.searchText ? s.searchText(c) : '')).toLowerCase().includes(q)) : all.slice();
    const custom = (s.sorts || []).find((x) => x.id === home.sort);
    if (home.sort === 'name') {
      const nm = (c) => (s.charName(c) || '').trim();
      list.sort((a, b) => (!nm(a) - !nm(b)) || nm(a).localeCompare(nm(b), undefined, { sensitivity: 'base', numeric: true }));
    } else if (custom) list.sort((a, b) => (custom.desc ? custom.key(b) - custom.key(a) : custom.key(a) - custom.key(b)) || (b.updated || 0) - (a.updated || 0));
    return { all, list, q };
  }
  function homeFind(s, shown) {
    const sorts = [['edited', 'Last edited'], ['name', 'Name']].concat((s.sorts || []).map((x) => [x.id, x.label]));
    return h('div', { class: 'home-find' },
      h('label', { class: 'hf-search' }, icon('search'),
        h('input', { type: 'search', 'data-k': 'home-q', value: home.q || '', placeholder: 'Search characters', 'aria-label': 'Search characters',
          oninput: (e) => { home.q = e.target.value; home.multi = []; render(); },
          onkeydown: (e) => { if (e.key === 'Escape' && home.q) { e.stopPropagation(); home.q = ''; render(); } else if (e.key === 'ArrowDown' && shown.list.length) { e.preventDefault(); home.sel = shown.list[0].id; render(); const r = document.querySelector(`[data-char="${shown.list[0].id}"]`); if (r) r.focus(); } } })),
      shown.q ? h('span', { class: 'hf-count' }, `${shown.list.length} of ${shown.all.length}`) : null,
      h('span', { class: 'grow' }),
      h('label', { class: 'hf-sort' }, h('span', {}, 'Sort by'),
        h('select', { 'data-k': 'home-sort', 'aria-label': 'Sort characters by', onchange: (e) => { home.sort = e.target.value; commit(); } },
          sorts.map(([v, l]) => h('option', { value: v, selected: (home.sort || 'edited') === v ? true : null }, l)))));
  }
  // Ctrl+F on the character list goes to its search box.
  addEventListener('keydown', (e) => {
    if (S || !(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'f') return;
    const box = document.querySelector('#app [data-k="home-q"]'); if (!box) return;
    e.preventDefault(); box.focus(); box.select();
  });
  function viewHome() {
    const s = homeSys(), shown = shownChars(s), chars = shown.list;
    if (!chars.some((c) => c.id === home.sel)) home.sel = null;
    home.multi = (home.multi || []).filter((id) => chars.some((c) => c.id === id));
    if (home.multi.length < 2) home.multi = [];
    const multi = home.multi.length > 1, picked = (c) => multi ? home.multi.includes(c.id) : c.id === home.sel;
    const pick = (c) => { if (home.sel !== c.id || multi) { home.sel = c.id; home.multi = []; commit(); } const r = document.querySelector(`[data-char="${c.id}"]`); if (r) CORE.focusSmooth(r); };
    // Shift- or Ctrl-click: add the card to the selection, or take it out.
    const toggle = (c) => {
      const m = multi ? home.multi.slice() : home.sel ? [home.sel] : [], i = m.indexOf(c.id);
      if (i >= 0) m.splice(i, 1); else m.push(c.id);
      home.multi = m.length > 1 ? m : []; home.sel = i >= 0 ? (m[m.length - 1] || null) : c.id; commit();
    };
    const selectAll = () => { if (chars.length > 1) { home.multi = chars.map((c) => c.id); commit(); } };
    // Arrow keys move through the grid: left/right one card, up/down one row.
    const cols = () => { const g = document.querySelector('#app .char-grid'); return g ? Math.max(1, getComputedStyle(g).gridTemplateColumns.split(' ').length) : 1; };
    const onKey = (e, c, i) => {
      const k = e.key, step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols(), ArrowDown: cols() }[k];
      if (step && e.target === e.currentTarget) { e.preventDefault(); pick(chars[Math.max(0, Math.min(chars.length - 1, i + step))]); }
      else if (k === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); openChar(c, s); }
      else if (k === 'Delete' && e.target === e.currentTarget) { e.preventDefault(); if (multi) removeChars(s, chars.filter(picked)); else removeChar(s, c); }
      else if (k.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey) && e.target === e.currentTarget) { e.preventDefault(); selectAll(); }
      else if (k === 'Escape' && multi) { e.preventDefault(); home.multi = []; commit(); }
    };
    const cards = chars.map((c, i) => {
      // (a character that can't be summed up still gets a card, so the rest of the list keeps working)
      let info; try { info = s.card(c); } catch (e) { console.error('Could not draw the card for', c.id, e); info = { meta: ['Can’t show this character'], status: h('span', { class: 'status small bad' }, '⚠ damaged file') }; }
      const nAllies = alliesOf(s, c).length;
      if (nAllies) info = Object.assign({}, info, { meta: [].concat(info.meta || [], ` · +${nAllies} minion${nAllies === 1 ? '' : 's'}`) });
      const nm = s.charName(c), on = picked(c), cur = c.id === home.sel;
      // with nothing selected, the first card is the one Tab reaches
      return artDrop(h('article', { class: 'char-card' + (on ? ' sel' : '') + (multi && on ? ' multi' : ''), tabindex: cur || (!home.sel && i === 0) ? '0' : '-1', 'data-char': c.id, 'data-k': 'char-' + c.id, 'aria-selected': on ? 'true' : 'false',
        'aria-label': nm || s.unnamed, onclick: (e) => (e.shiftKey || e.ctrlKey || e.metaKey ? toggle(c) : pick(c)), ondblclick: (e) => { if (!e.shiftKey && !e.ctrlKey && !e.metaKey) openChar(c, s); }, onkeydown: (e) => onKey(e, c, i),
        // (Shift-click would otherwise select the cards' text)
        onmousedown: (e) => { if (e.shiftKey) e.preventDefault(); },
        oncontextmenu: (e) => { e.preventDefault(); if (home.sel !== c.id || multi) { home.sel = c.id; home.multi = []; commit(); } cardMenu(document.querySelector(`[data-char="${c.id}"] .cc-art-btn`) || e.currentTarget, s, c); } },
        h('div', { class: 'cc-art' }, CORE.art(c.art, '', nm || s.unnamed),
          multi && on ? h('span', { class: 'cc-check', 'aria-hidden': 'true' }, '✓') : null,
          multi ? null : h('button', { class: 'cc-art-btn', title: 'Open, duplicate, export, picture, delete', 'aria-label': `Commands for ${nm || s.unnamed}`, 'aria-haspopup': 'menu',
            onclick: (e) => { e.stopPropagation(); if (home.sel !== c.id) { home.sel = c.id; home.multi = []; commit(); } const b = document.querySelector(`[data-char="${c.id}"] .cc-art-btn`); cardMenu(b || e.currentTarget, s, c); } }, '⋯'),
          info.status ? h('div', { class: 'cc-status' }, info.status) : null,
          // an Open button in the middle of the portrait, popping in on the card you point at (or the selected one,
          // when you're not pointing at another; css .cc-open). Double-click still works.
          !multi ? h('button', { class: 'cc-open', tabindex: on ? null : '-1', 'data-k': 'char-open-' + c.id, 'aria-label': `Open ${nm || s.unnamed}`,
            onclick: (e) => { e.stopPropagation(); openChar(c, s); }, ondblclick: (e) => e.stopPropagation() }, 'Open', h('span', { class: 'cc-open-arr', 'aria-hidden': 'true' }, '→')) : null),
        // The card stops at the point gauge: name, power level and rules, points.
        h('div', { class: 'cc-info' },
          h('div', { class: 'cc-name' + (nm ? '' : ' unnamed') }, nm || s.unnamed),
          h('div', { class: 'cc-meta muted small' }, info.meta),
          info.body || null)), s, c);
    });
    const newTile = h('button', { class: 'char-card char-new', onclick: () => newChar(s) }, h('span', { class: 'cn-plus', 'aria-hidden': 'true' }, '+'), h('span', {}, 'New character'));
    return frame({
      brand: s.short, onBrand: () => {}, brandTitle: s.name,
      title: null,
      actions: [menuBtn(icon('more'), [...(s.homeMenu ? s.homeMenu() : []), ['Import a character…', importFile, 'Import a character (or homebrew rules) exported from this app'], ['Recently deleted…', showDeleted, 'Bring back a character deleted in the last 30 days'], ['Text size…', showTextSize, 'Make everything larger or smaller (Ctrl + / Ctrl −)'], ['Keyboard shortcuts', showShortcuts, 'Every shortcut in the app (or press ?)']], 'Recently deleted, text size, keyboard shortcuts'),
        ...(s.homeActions ? s.homeActions() : []), tbBtn('Import…', importFile, 'Import a character (or homebrew rules) exported from this app', 'tb-roomy'), tbBtn('+ New character', () => newChar(s), `Start a new ${s.name} character`, 'primary')],
      nav: systems.length > 1 ? systems.map((x) => ({ id: x.id, label: x.name, count: (rosterIds(x) || []).length, title: x.blurb })) : null,
      tab: s.id, onTab: (id) => { home.sys = id; home.sel = null; commit(); },
      main: [
        shown.all.length > 1 ? homeFind(s, shown) : null,
        multi ? bulkBar(s, chars.filter(picked), chars.length) : null,
        shown.q && !chars.length ? h('div', { class: 'empty-state' }, h('p', {}, `No characters match “${home.q.trim()}”.`),
          h('button', { class: 'btn', onclick: () => { home.q = ''; render(); } }, 'Clear the search')) :
        chars.length ? h('div', { class: 'char-grid', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Characters' }, cards, newTile)
          : h('div', { class: 'empty-state' }, h('p', {}, s.emptyText || 'Create a character to start building, or import one you exported earlier.'),
            h('button', { class: 'btn primary', onclick: () => newChar(s) }, `+ New ${s.name} character`))],
      inspector: null,   // the side panel slides in when a character is opened
      status: [h('span', {}, `${shown.all.length} ${systems.length > 1 ? s.name + ' ' : ''}character${shown.all.length === 1 ? '' : 's'}`),
        h('span', { class: 'sb-sep' }),
        h('span', { class: 'sb-license' }, 'Game rules used under the Open Game License v1.0a — ', h('a', { href: 'LICENSE.txt', target: '_blank', rel: 'noopener' }, 'license and copyright notices'))],
    });
  }
  // ------------------------------------------------------------ several characters at once
  // The bar over the character grid while two or more are selected: the system's own changes (rules, power
  // level…, from s.bulk), then duplicate, export and delete for all of them.
  function bulkBar(s, list, total) {
    // Change every selected character with fn, save each, and redraw.
    const apply = (fn) => { for (const c of list) { backup(s, c, 'bulk'); fn(c); c.updated = Date.now(); writeChar(s, c); } commit(); };
    const n = list.length;
    return h('div', { class: 'bulk-bar', role: 'toolbar', 'aria-label': `${n} characters selected` },
      h('span', { class: 'bulk-n' }, h('b', {}, n), ' selected'),
      s.bulk ? s.bulk(list, apply) : null,
      h('span', { class: 'grow' }),
      h('button', { class: 'btn small', title: 'Make a copy of each', onclick: () => { const ids = list.map((c) => duplicateOne(s, c).id); home.multi = ids; home.sel = ids[ids.length - 1]; commit(); } }, 'Duplicate'),
      h('button', { class: 'btn small', title: 'Save them all in one file, which Import brings back as separate characters', onclick: () => exportMany(s, list) }, 'Export'),
      h('button', { class: 'btn small danger', onclick: () => removeChars(s, list) }, 'Delete…'),
      h('span', { class: 'bulk-sep' }),
      n < total ? h('button', { class: 'linkish small', title: 'Ctrl+A', onclick: () => { home.multi = shownChars(s).list.map((c) => c.id); commit(); } }, 'Select all') : null,
      h('button', { class: 'icon bulk-x', title: 'Clear the selection (Esc)', 'aria-label': 'Clear the selection', onclick: () => { home.multi = []; commit(); } }, '×'));
  }
  async function removeChars(s, list) {
    if (!await CORE.ask(`${list.map((c) => s.charName(c) || s.unnamed).join(', ')} will be deleted. This can’t be undone, so export them first if you want to keep them.`,
      { title: `Delete ${list.length} characters?`, ok: `Delete ${list.length}`, danger: true })) return;
    for (const c of list) deleteChar(s, c);
    home.multi = []; home.sel = null; commit();
  }
  function exportMany(s, list) {
    const data = { system: s.id, characters: list.map((c) => { const { id, updated, ...rest } = c; return rest; }) }, file = `${list.length} characters.json`;
    (HOST.app ? HOST.saveJSON(file, data, 'Export characters') : Promise.resolve(CORE.download(file, data))).catch((e) => { console.error(e); CORE.tell('Could not save that file.'); });
  }
  const exportFrom = (s, c) => { const { id, updated, ...rest } = c, nm = s.charName(c); (HOST.app ? HOST.saveJSON((nm || 'character') + '.json', Object.assign({ system: s.id }, rest)) : Promise.resolve(CORE.download((nm || 'character') + '.json', rest))).catch((e) => { console.error(e); CORE.tell('Could not save that file.'); }); };

  // ------------------------------------------------------------ render
  // Redraws that nobody clicked for (the folders were re-read when the window came back into focus, say) wait
  // while a mouse button is down: redrawing between press and release would replace the thing being clicked,
  // and the click would be lost — the first click into the window, most of all.
  let held = false, deferred = false;
  addEventListener('pointerdown', () => { held = true; }, true);
  const released = () => { if (!held) return; held = false; if (deferred) { deferred = false; setTimeout(render, 0); } };
  for (const ev of ['pointerup', 'pointercancel', 'dragend']) addEventListener(ev, released, true);
  addEventListener('blur', released);
  function backgroundRender() { if (held) deferred = true; else render(); }
  // The control you're working with (focused, or just clicked: a stepper's − / + count as its box) stays where it
  // is on screen when a redraw changes what's above it, so a second click in the same spot lands on the same
  // thing. (Without this, a change that rewraps text above a field, e.g. raising a rank, moved it under the mouse.)
  // Only a control you change in place counts (a number box or its arrows, a stepper, a text field, a drop-down, a
  // tick box): that's what can grow or shrink its tile while your pointer stays put. Clicking to open or select
  // something (an effect's row, say) doesn't, so opening a tile never pushes what's above it out of sight.
  let anchorK = null, anchorT = 0;
  const changesInPlace = (el) => !!el && el.matches('input, select, textarea');
  addEventListener('pointerdown', (e) => {
    const t = e.target && e.target.closest ? e.target : null, st = t && t.closest('.stepper'), el = st ? st.querySelector('[data-k]') : t && t.closest('[data-k]');
    anchorK = changesInPlace(el) ? el.dataset.k : null; anchorT = Date.now();
  }, true);
  function render() {
    const root = document.getElementById('app');
    const active = sys || homeSys();
    document.body.dataset.system = S ? sys.id : homeSys().id;
    if (active && active.beforeRender) active.beforeRender();
    if (typeof TIPS !== 'undefined') TIPS.hide();
    const ae = document.activeElement, key = ae && ae.dataset ? ae.dataset.k : null;
    const aKey = (anchorK && Date.now() - anchorT < 2000 ? anchorK : null) || (changesInPlace(ae) ? key : null);
    const aEl = aKey && root.querySelector(`[data-k="${CSS.escape(aKey)}"]`), aTop = aEl && !sliding(aEl) ? aEl.getBoundingClientRect().top : null;
    let selRange = null;
    try { if (key && ae.selectionStart != null) selRange = [ae.selectionStart, ae.selectionEnd]; } catch (e) {}
    // Scrolling boxes marked data-scroll="key" keep their position across re-renders.
    const boxY = {}; root.querySelectorAll('[data-scroll]').forEach((el) => { boxY[el.dataset.scroll] = el.scrollTop; });
    // Gauges (elements marked data-anim="key") glide from the width they had to the new one.
    const gaugeW = {}; root.querySelectorAll('[data-anim]').forEach((el) => { gaugeW[el.dataset.anim] = el.style.width; });
    const before = frameNow, oldInk = root.querySelector('.tab-ink'), inkFrom = oldInk && oldInk.style.width ? { left: oldInk.style.left, width: oldInk.style.width } : null;

    // A redraw replaces the page's elements; without this, hover effects would fade in again on every change.
    root.classList.add('redrawn'); clearTimeout(render._t);
    render._t = setTimeout(() => root.classList.remove('redrawn'), 60);
    if (!S) { document.title = 'Your characters · ' + homeSys().name; root.replaceChildren(viewHome(), fileInput, artInput); }
    else {
      document.title = sys.title(S);
      // A character that can't be drawn shows what went wrong and a way back, never a blank window.
      let view = null;
      try { view = sys.render(S); } catch (e) { console.error('Could not draw this character', e); }
      if (view) { root.replaceChildren(...view, fileInput, artInput); if (sys.afterRender) sys.afterRender(); }
      else root.replaceChildren(h('div', { class: 'empty-state broken-char' },
        h('h2', {}, 'This character can’t be shown'),
        h('p', {}, 'Something in its file isn’t what the app expects. Your other characters aren’t affected. You can export it to keep a copy, or go back to your characters.'),
        h('div', { class: 'row', style: 'gap:8px;justify-content:center' },
          h('button', { class: 'btn', onclick: () => exportChar(S, sys.charName(S) || 'character') }, 'Export it'),
          h('button', { class: 'btn primary', onclick: goHome }, 'Back to your characters'))), fileInput, artInput);
    }
    // Opening a character from the list: the side panel slides in from the right.
    if (before && before.key === 'home' && frameNow && frameNow.key !== 'home' && !reduceMotion()) {
      const app = root.querySelector('.app'); if (app) { app.classList.add('insp-enter'); setTimeout(() => app.classList.remove('insp-enter'), 450); }
    }
    colorTraits(root);
    fitInspector();
    animateTabs(before, inkFrom);
    animateGauges(before, gaugeW);
    // (a new box starts at the top, so only a box that was scrolled needs setting, which makes the browser lay out)
    root.querySelectorAll('[data-scroll]').forEach((el) => { if (boxY[el.dataset.scroll]) el.scrollTop = boxY[el.dataset.scroll]; });
    // (anything the system places against the page's final layout, now its scrolling boxes are back where they were)
    if (S && sys.afterScroll) sys.afterScroll();
    if (key) {
      const n = root.querySelector(`[data-k="${CSS.escape(key)}"]`);
      if (n) { n.focus({ preventScroll: true }); if (selRange) try { n.setSelectionRange(selRange[0], selRange[1]); } catch (e) {} }
    }
    if (aTop != null) {
      // (again once the page has settled: boxes sized after drawing, and warnings that slide in, move it too)
      keepPlace(aKey, aTop); requestAnimationFrame(() => keepPlace(aKey, aTop)); setTimeout(() => keepPlace(aKey, aTop), 260);
    }
    CORE.refreshSpin();   // (a number box's arrow under the pointer, js/core.js)
    markHidden(); requestAnimationFrame(markHidden);
  }
  // Printing: the system's print view (sys.printView, a layout made for paper) is built just before printing and
  // is the only thing on the page while it prints; the screen's own layout never goes to paper.
  function preparePrint() {
    let pr = document.getElementById('print-root');
    if (!pr) { pr = h('div', { id: 'print-root' }); document.body.append(pr); }
    let view = null;
    try { view = S && sys && sys.printView ? sys.printView(S) : null; } catch (e) { console.error('Could not lay out the printout', e); }
    pr.replaceChildren(...(view ? [view] : []));
    document.documentElement.classList.toggle('has-print', !!view);
    // (when the first page runs over a page, the powers follow straight on rather than leaving most of a page
    // blank: measured at the printed width, against the shorter of A4 and US Letter)
    const p1 = view && view.querySelector('.pr-page1');
    if (view) {
      pr.classList.add('pr-measuring');
      if (sys.printFit) try { sys.printFit(view); } catch (e) { console.error('Could not fit the printout', e); }
      const mm = p1 ? p1.getBoundingClientRect().height * 25.4 / 96 : 0;
      pr.classList.remove('pr-measuring');
      view.classList.toggle('pr-long', mm > 258);
    }
  }
  addEventListener('beforeprint', preparePrint);
  // Whether el is partway through an animation that moves or scales it (or a box around it): where it is on
  // screen then isn't where it rests, so keepPlace leaves it be (its later checks find it settled).
  // (a box marked data-float, like a pop-up search, is placed by its own code beside something else, so it's
  // left to that: moving the page to keep it still would only move what it's placed by)
  function sliding(el) {
    if (el.closest('[data-float]')) return true;
    return document.getAnimations().some((a) => {
      const t = a.playState === 'running' && a.effect && a.effect.target;
      return t && t.contains && t.contains(el) && a.effect.getKeyframes().some((f) => f.transform || f.translate || f.scale);
    });
  }
  // Something around this control (which has a data-k) is about to get this much shorter: if that would leave the
  // page too short to stay scrolled where it is, give it the room it needs, as keepPlace does.
  function keepRoom(el, shrink) {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll') continue;
      const room = p.scrollHeight - p.clientHeight - p.scrollTop;
      if (p.scrollTop > 0 && shrink > room) { holdSpace(p, el.dataset.k); p.style.paddingBottom = `${(parseFloat(cs.paddingBottom) || 0) + Math.ceil(shrink - room)}px`; }
      return;
    }
  }
  // Put the control with this key back at `top` on screen, if a redraw moved it: the nearest box around it that
  // can scroll takes up the difference. When it can't scroll that far, it gets the space it needs (at its bottom
  // to scroll down into, or at its top when it's already scrolled to the top), for as long as this view lasts.
  function keepPlace(k, top) {
    const n = document.querySelector(`#app [data-k="${CSS.escape(k)}"]`);
    if (!n || sliding(n)) return;
    const moved = n.getBoundingClientRect().top - top;
    if (Math.abs(moved) < 1) return;
    for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) {
      const oy = getComputedStyle(p).overflowY;
      if (oy !== 'auto' && oy !== 'scroll') continue;
      const cs = getComputedStyle(p), pad = (v) => parseFloat(v) || 0;
      if (moved > 0) {
        // (scroll down to follow it, making room at the bottom if need be; a box that can't scroll at all, because
        // it's as tall as its contents, slides its contents up out of sight under its top edge instead)
        const room = p.scrollHeight - p.clientHeight - p.scrollTop, before = p.scrollTop, padWas = p.style.paddingBottom;
        if (moved > room) { holdSpace(p, k); p.style.paddingBottom = `${pad(cs.paddingBottom) + Math.ceil(moved - room)}px`; }
        p.scrollTop += moved;
        const rest = moved - (p.scrollTop - before);
        if (rest >= 1 && p.firstElementChild) {
          if (p.scrollTop === before) p.style.paddingBottom = padWas;
          holdSpace(p, k);
          const y = (parseFloat(p.dataset.shift) || 0) - Math.round(rest);
          p.dataset.shift = y;
          for (const c of p.children) c.style.transform = `translateY(${y}px)`;
          markHidden(p);
        }
      } else {
        const back = -moved, up = Math.min(back, p.scrollTop);
        p.scrollTop -= up;
        if (back - up >= 1) { holdSpace(p, k); p.style.paddingTop = `${pad(cs.paddingTop) + Math.round(back - up)}px`; }
      }
      return;
    }
  }
  // A scrolling box with more of its contents out of sight above or below shows it at that edge: the edge fades
  // (css .more-above / .more-below), a shadow falls across it, and a small arrow tab sits on it (one overlay per
  // edge, laid over the page, css .edge-cue). E.g. a tile pushed partly out of view to keep a control in place.
  // Checked after every redraw and whenever anything scrolls.
  const cues = new Map();   // a scrolling box's data-scroll key → { top, bottom } overlay elements (kept across redraws)
  const NO_TOP = '.sk-table-wrap, .xfer-scroll, .cat-scroll';   // (headers stick to their top: no cue there)
  const NO_BOTTOM = '.cat-scroll';   // (the powers catalog: a long list that plainly goes on, so no arrow at its foot)
  function cueFor(b) {
    let c = cues.get(b.dataset.scroll);
    if (!c) {
      const mk = (side) => { const el = document.createElement('div'); el.className = 'edge-cue ' + side; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<span class="edge-cue-tab"><svg viewBox="0 0 12 8" width="12" height="8"><path d="' + (side === 'top' ? 'M2 6l4-4 4 4' : 'M2 2l4 4 4-4') + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'; document.body.append(el); return el; };
      c = { top: mk('top'), bottom: mk('bottom') }; cues.set(b.dataset.scroll, c);
    }
    return c;
  }
  function placeCues(b, above, below) {
    if (!above && !below && !cues.has(b.dataset.scroll)) return;
    const c = cueFor(b), r = b.getBoundingClientRect(), on = r.height > 40 && r.width > 40;
    const put = (el, show, y) => {
      el.classList.toggle('on', on && show);
      if (on && show) { el.style.left = r.left + 'px'; el.style.width = r.width + 'px'; el.style.top = y + 'px'; }
    };
    put(c.top, above && !b.matches(NO_TOP), r.top);
    put(c.bottom, below && !b.matches(NO_BOTTOM), r.bottom - c.bottom.offsetHeight);
  }
  function markHidden(el) {
    const all = !(el && el.nodeType === 1 && el.dataset && el.dataset.scroll != null);
    const boxes = all ? [...document.querySelectorAll('#app [data-scroll]')] : [el];
    if (all) { const live = new Set(boxes.map((b) => b.dataset.scroll)); for (const [k, c] of cues) if (!live.has(k)) { c.top.remove(); c.bottom.remove(); cues.delete(k); } }
    for (const b of boxes) {
      const above = b.scrollTop > 1 || !!b.dataset.shift, below = b.scrollHeight - b.clientHeight - b.scrollTop > 1;
      // (a box a redraw just made takes its edges' state at once, so they don't fade in again on every change)
      if (!b._cued) { b._cued = true; b.style.transition = 'none'; b.classList.toggle('more-above', above); b.classList.toggle('more-below', below); void b.offsetHeight; b.style.transition = ''; }
      // (as an edge stops fading it eases back, so the mask stays on a moment longer: .cue-out)
      if ((b.classList.contains('more-above') && !above) || (b.classList.contains('more-below') && !below)) {
        b.classList.add('cue-out'); clearTimeout(b._cueT); b._cueT = setTimeout(() => b.classList.remove('cue-out'), 320);
      }
      b.classList.toggle('more-above', above);
      b.classList.toggle('more-below', below);
      placeCues(b, above, below);
    }
  }
  // (a box scrolling updates itself; the page or anything else scrolling moves them all)
  document.addEventListener('scroll', (e) => { markHidden(e.target); if (!(e.target.dataset && e.target.dataset.scroll != null)) markHidden(); }, true);
  addEventListener('resize', () => markHidden());
  // The space keepPlace adds stays only while the pointer is on the box you're working in (like tabs in a browser
  // that keep their size while you close them, until you move away); once it leaves, the space eases shut.
  let spaceHeld = null;   // { k: the control's key } while some box has space added (marked data-held, its own padding saved)
  function holdSpace(p, k) {
    if (!p.dataset.held) { p.dataset.held = '1'; p.dataset.padTop = p.style.paddingTop; p.dataset.padBottom = p.style.paddingBottom; }
    spaceHeld = { k };
  }
  // (the box the control is in: e.g. an extra's own box, the effect's header row, or the effect's settings)
  const heldTile = () => { const n = spaceHeld && document.querySelector(`#app [data-k="${CSS.escape(spaceHeld.k)}"]`); return n && (n.closest('.mod-r, .fx-line, .ed-head, .mode-row, .bio-row, .pg, .eq-traits, .fx-row, .ed-arr, .card, section') || n.parentElement); };
  function releaseSpace() {
    spaceHeld = null;
    for (const p of document.querySelectorAll('#app [data-held]')) {
      const done = () => { p.style.transition = ''; delete p.dataset.held; delete p.dataset.padTop; delete p.dataset.padBottom; };
      if (reduceMotion()) { p.style.paddingTop = p.dataset.padTop; p.style.paddingBottom = p.dataset.padBottom; done(); continue; }
      p.style.transition = 'padding-top .38s cubic-bezier(.22, 1, .36, 1), padding-bottom .38s cubic-bezier(.22, 1, .36, 1)';
      void p.offsetHeight;
      p.style.paddingTop = p.dataset.padTop; p.style.paddingBottom = p.dataset.padBottom;
      setTimeout(() => { done(); markHidden(); }, 420);
    }
    // (contents slid up out of sight come back down into view the same way)
    for (const p of document.querySelectorAll('#app [data-shift]')) {
      const kids = [...p.children];
      const done = () => { for (const c of kids) { c.style.transition = ''; c.style.transform = ''; } delete p.dataset.shift; markHidden(p); };
      if (reduceMotion()) { done(); continue; }
      for (const c of kids) c.style.transition = 'transform .38s cubic-bezier(.22, 1, .36, 1)';
      void p.offsetHeight;
      for (const c of kids) c.style.transform = 'translateY(0)';
      setTimeout(done, 420);
    }
  }
  addEventListener('pointermove', (e) => {
    if (!spaceHeld) return;
    const t = heldTile();
    if (!t) return releaseSpace();
    const r = t.getBoundingClientRect(), m = 4;
    if (e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m) releaseSpace();
  }, true);
  document.addEventListener('pointerleave', () => { if (spaceHeld) releaseSpace(); });
  // A gauge that just changed starts at its old width (or empty, if it's new) and eases to the new one. Only
  // within the same screen: opening a character draws its gauges as they are.
  function animateGauges(before, gaugeW) {
    if (!before || !frameNow || before.key !== frameNow.key || before.char !== frameNow.char || reduceMotion()) return;
    for (const el of document.querySelectorAll('#app [data-anim]')) {
      const to = el.style.width, from = gaugeW[el.dataset.anim] != null ? gaugeW[el.dataset.anim] : '0%';
      if (from === to) continue;
      el.style.transition = 'none'; el.style.width = from; void el.offsetWidth;
      el.style.transition = 'width .45s cubic-bezier(.2, .8, .2, 1)'; el.style.width = to;
    }
  }
  // Place the tab highlight under the open tab; if the tab just changed, glide it there and slide the page in.
  // The tab ink (the page-coloured shape behind the open tab) goes where the open tab is. The tabs keep a fixed
  // size, so where each one sits is remembered (tabGeo) rather than measured on every redraw, which would make
  // the browser lay the page out an extra time; a ResizeObserver measures them once the browser has laid them
  // out anyway (the first time, or when the window or a label changes) and puts the ink right.
  const tabGeo = new Map();   // tab index → { left, width } in px
  const placeInk = (ink, g) => { ink.style.left = g.left + 'px'; ink.style.width = g.width + 'px'; ink.style.opacity = 1; };
  const tabRO = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    const nav = document.querySelector('#app .app-tabs'); if (!nav) return;
    nav.querySelectorAll('.tab').forEach((t, i) => tabGeo.set(i, { left: t.offsetLeft, width: t.offsetWidth }));
    const ink = nav.querySelector('.tab-ink'), on = nav.querySelector('.tab.on');
    if (ink && on && !ink.getAnimations().length) placeInk(ink, tabGeo.get([...nav.querySelectorAll('.tab')].indexOf(on)));
  });
  function animateTabs(before, inkFrom) {
    const nav = document.querySelector('#app .app-tabs'), ink = nav && nav.querySelector('.tab-ink'), on = nav && nav.querySelector('.tab.on');
    if (ink && on) {
      const g = tabGeo.get([...nav.querySelectorAll('.tab')].indexOf(on));
      if (g) {
        const moved = before && frameNow && before.key === frameNow.key && before.idx !== frameNow.idx && before.idx >= 0;
        placeInk(ink, g);
        // glide from where it was (no measuring needed: the old place is in inkFrom)
        if (moved && inkFrom && !reduceMotion() && ink.animate) ink.animate([inkFrom, { left: g.left + 'px', width: g.width + 'px' }], { duration: 280, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      }
      if (tabRO) { tabRO.disconnect(); tabRO.observe(nav); nav.querySelectorAll('.tab').forEach((t) => tabRO.observe(t)); }
      else if (!g) { tabGeo.set([...nav.querySelectorAll('.tab')].indexOf(on), { left: on.offsetLeft, width: on.offsetWidth }); animateTabs(null, null); }
    }
    if (!before || !frameNow || before.key !== frameNow.key || reduceMotion()) return;
    const main = document.querySelector('#app .app-main > *');
    if (main && before.idx !== frameNow.idx && before.idx >= 0) main.classList.add(frameNow.idx > before.idx ? 'enter-next' : 'enter-prev');
    const ib = document.querySelector('#app .insp-body');
    if (ib && before.insp !== frameNow.insp && before.insp != null) ib.classList.add('enter-fade');
  }
  if (!tabRO) addEventListener('resize', () => { const ink = document.querySelector('#app .tab-ink'), on = document.querySelector('#app .app-tabs .tab.on'); if (ink && on) Object.assign(ink.style, { left: on.offsetLeft + 'px', width: on.offsetWidth + 'px' }); });
  // Trait colours: every mention of an ability or defense in rules text is tinted with that trait's colour.
  // The open system lists its traits (sys.traits: [{ c: colour key, words: [...] }]); only text inside the
  // rules-text containers below is touched, never names, inputs or buttons.
  // Only containers of the app's own text are listed; anything the user typed (names, labels, notes,
  // descriptors) is either outside them or marked .ut, and never changes colour.
  const TRAIT_TEXT = ['.fx-desc', '.md', '.bt-desc', '.sk-line', '.ap-d', '.desc-strip', '.pw-detail p', '.pw-detail dd', '.mod-list dd',
    '.use-v', '.atk-res', '.lrow-sub', '.def-note', '.ep-desc', '.pfx-how', '.cat-d', '.opt-desc', '.tl-desc', '.params',
    '.situ li', '.dv-notes li', '.cr-item span', '.lg-row .pt-sub', '.sk-desc', '.bt-src', '.pw-desc', '.rank-d', '.arch-detail p', '.fx-ed .pg > div:not(.pg-k)'].join(', ');
  let traitRe = null, traitOf = null, traitSys = null;
  function colorTraits(root) {
    const list = sys && S && sys.traits; if (!list) return;
    if (traitSys !== sys) {
      traitSys = sys; traitOf = {};
      for (const t of list) for (const w of t.words) traitOf[w] = t.c;
      traitRe = new RegExp('(?<![\\w-])(' + Object.keys(traitOf).sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\w])', 'g');
    }
    for (const box of root.querySelectorAll(TRAIT_TEXT)) {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.parentElement.closest('input, textarea, select, button, .tr, .ut') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const n of nodes) {
        const text = n.nodeValue; traitRe.lastIndex = 0; if (!traitRe.test(text)) continue;
        traitRe.lastIndex = 0; const frag = document.createDocumentFragment(); let last = 0, m;
        while ((m = traitRe.exec(text))) {
          if (m.index > last) frag.append(text.slice(last, m.index));
          frag.append(h('span', { class: 'tr tr-' + traitOf[m[1]] }, m[1])); last = m.index + m[1].length;
        }
        if (last < text.length) frag.append(text.slice(last));
        n.replaceWith(frag);
      }
    }
  }

  // The inspector should fit without scrolling: if its contents run over, it steps down to a tighter layout
  // (no detail lines, then smaller rows).
  // A redraw starts at the step it was at before, without measuring anything (measuring straight after a redraw
  // makes the browser lay the page out an extra time). A ResizeObserver then checks it once the browser has laid
  // the page out anyway, before it's painted: tighter if it runs over; looser again only when what's in it has
  // changed (that's the one check that has to measure).
  let inspLevel = 0, inspSig = null;
  const inspEl = () => document.querySelector('#app .insp-body');
  const setLevel = (ib, l) => { ib.classList.toggle('tight', l >= 1); ib.classList.toggle('tighter', l >= 2); };
  function checkInspector() {
    const ib = inspEl(); if (!ib) return;
    const over = () => ib.scrollHeight > ib.clientHeight + 1, sig = ib.dataset.scroll + ':' + ib.textContent.length;
    if (over()) { while (inspLevel < 2 && over()) setLevel(ib, ++inspLevel); inspSig = sig; return; }
    if (inspLevel > 0 && sig !== inspSig) {
      inspSig = sig;
      while (inspLevel > 0) { setLevel(ib, inspLevel - 1); if (over()) { setLevel(ib, inspLevel); break; } inspLevel--; }
    }
  }
  const inspRO = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(checkInspector);
  function fitInspector() {
    const ib = inspEl(); if (!ib) return;
    setLevel(ib, inspLevel);
    if (!inspRO) { checkInspector(); return; }
    // its own box, and each block in it (whose sizes change when what's in them does)
    inspRO.disconnect(); inspRO.observe(ib); for (const k of ib.children) inspRO.observe(k);
  }
  if (!inspRO) addEventListener('resize', checkInspector);

  // Switching sections is instant, as in a desktop app; the old (dir, change) signature is kept for the systems.
  function switchTab(dir, change) { change(); commit(); }

  async function start() {
    for (const s of systems) if (s.init) { try { await s.init(); } catch (e) { console.error(e); } }
    await connect(); route(); render();
    await warmUp();
  }
  // ------------------------------------------------------------ start-up warm-up
  // The first time anything is drawn costs more than later times: fonts are set up, the code for each screen
  // is compiled, styles are matched, the portrait is decoded. Left alone, that shows as a hitch the first time
  // you open a character or each tab. So at start-up, behind a small loading screen (#boot in index.html):
  // set up the fonts, then draw the most recent character's every tab once and go back to where you were.
  const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  async function warmUp() {
    const boot = document.getElementById('boot');
    // (no keyboard shortcuts meanwhile: an undo, say, would land on the character being drawn behind it)
    const hold = (e) => { if (e.key !== 'F5' && !((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) { e.preventDefault(); e.stopImmediatePropagation(); } };
    addEventListener('keydown', hold, true);
    try {
      // (the app's own fonts first, so it's those that get set up; never wait more than a second for them)
      if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1000))]);
      await warmFonts();
      await warmScreens();
    } catch (e) { console.error('Warm-up stopped early', e); }
    removeEventListener('keydown', hold, true);
    render();
    if (!boot) return;
    boot.classList.add('done');
    setTimeout(() => boot.remove(), 400);
  }
  // Draw the most recent character's screens for real (under the loading screen), then put everything back.
  // Nothing is saved: lastSaved matches the character, so a stray save finds nothing changed.
  async function warmScreens() {
    const s = homeSys(), c = s && s.warm ? (listChars(s) || [])[0] : null;
    if (!c) return;
    const keep = { S, sys, lastSaved, sel: home.sel };
    try {
      S = null; home.sel = c.id; render(); await nextPaint();   // the character list, with a card picked
      sys = s; S = c; lastSaved = snapshot(c);
      if (s.onOpen) s.onOpen(c);
      await s.warm(async () => { render(); void document.body.offsetHeight; await nextPaint(); });
    } finally {
      S = keep.S; sys = keep.sys; lastSaved = keep.lastSaved; home.sel = keep.sel;
      if (S && sys.onOpen) sys.onOpen(S);
    }
  }
  // The first time the browser draws text in a given font, size and weight, it has to set that font up, which
  // (on Linux especially) takes about a millisecond each. The app uses a few hundred such combinations, so the
  // first view of a busy screen (a character's sheet, then each tab) stalls while they're set up. So set them
  // all up at start-up: every font, size and weight the stylesheets ask for, plus the symbols the app draws,
  // laid out a frame's worth at a time in a hidden box. Resolves when they're done.
  function warmFonts() {
    const base = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', display = getComputedStyle(document.documentElement).getPropertyValue('--display').trim() || base;
    const fam = (f) => !f ? base : /--display|Oswald/.test(f) ? display : f.replace(/;$/, '');
    const combos = new Set();
    const visit = (rules) => { for (const r of rules) {
      if (r.cssRules) { try { visit(r.cssRules); } catch (e) {} }
      if (!r.style) continue;
      const t = r.style.cssText, short = t.match(/(?:^|;)\s*font:\s*([^;]+)/), m = short && short[1].match(/^(?:(italic|normal)\s+)?(?:(\d{3}|bold)\s+)?([\d.]+(?:px|rem))(?:\/[\d.]+(?:px|rem)?)?\s+(.+)$/);
      const size = m ? m[3] : (t.match(/font-size:\s*([\d.]+(?:px|rem))/) || [])[1];
      const weight = m ? m[2] : (t.match(/font-weight:\s*(\d{3}|bold)/) || [])[1];
      const family = m ? m[4] : (t.match(/font-family:\s*([^;]+)/) || [])[1];
      if (!size && !weight && !family) continue;
      for (const w of weight ? [weight] : ['400', '600']) for (const f of family ? [fam(family)] : [base, display]) combos.add(`${w} ${size || '13px'} ${f}`);
    } };
    for (const sh of document.styleSheets) { try { visit(sh.cssRules); } catch (e) {} }
    const list = [...combos], text = 'Aa 0123 §±·×–—’“”•…›↑→↓↔⇄−≤⋯▶▸▾●⚠✎✓';
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:-10000px;top:0;width:400px;visibility:hidden;pointer-events:none;contain:strict;height:1px;overflow:hidden';
    document.body.append(box);
    return new Promise((done) => {
      const step = () => {
        const t0 = performance.now();
        // (about 12ms of work a frame, so the spinner keeps turning)
        while (list.length && performance.now() - t0 < 12) {
          const frag = document.createDocumentFragment();
          for (let n = 0; n < 8 && list.length; n++) { const s = document.createElement('div'); s.style.font = list.pop(); s.textContent = text; frag.append(s); }
          box.replaceChildren(frag); void box.offsetHeight;   // laying them out is what sets the fonts up
        }
        if (list.length) requestAnimationFrame(step); else { box.remove(); done(); }
      };
      requestAnimationFrame(step);
    });
  }

  // Development only (HOST.dev, see js/host.js); otherwise these keys do what the browser does by itself.
  // Ctrl+R (or F5): save everything, then reload the app from the files in its folder, so the latest
  // code runs without restarting it. index.html loads every file with a fresh ?v= so nothing stale is reused.
  // Ctrl+Shift+R: a cold start, to see start-up as it is the very first time. A reload keeps the window's
  // process, and with it everything held in memory (fonts already set up, font files, images, the sound, the
  // browser's style caches), so instead the desktop app saves everything and restarts as a new process (which
  // needs os.execCommand, granted only by neutralino.dev.config.json). Your characters, homebrew and settings
  // are kept; only what's cached is dropped. In a browser, which a page can't restart, it empties what the page
  // can reach (its cache storage) and reloads.
  let reloading = false;
  async function reloadApp(cold) {
    if (reloading) return;
    reloading = true;
    try { save(); await flushWrites(); if (HOST.app) await HOST.flush(); }
    catch (e) { console.error('Could not save everything before reloading', e); }
    if (cold) {
      try {
        if (HOST.app) {
          // Start a fresh copy through dev.sh (so its output keeps going to dev.log), with any extra arguments this
          // one was given, then close this one.
          const own = (a) => a === '--load-dir-res' || a.startsWith('--config-file=');
          const q = (a) => "'" + String(a).replace(/'/g, "'\\''") + "'";
          const extra = (window.NL_ARGS || []).slice(1).filter((a) => !own(a)).map(q).join(' ');
          await Neutralino.os.execCommand(`${q(NL_PATH + '/dev.sh')} ${extra}`, { background: true, cwd: NL_PATH });
          await Neutralino.app.exit();
          return;
        }
        if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
      } catch (e) { console.error('Could not restart the app; reloading instead', e); }
    }
    location.reload();
  }
  if (HOST.dev) addEventListener('keydown', (e) => {
    const ctrlR = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'r';
    if (!ctrlR && e.key !== 'F5') return;
    e.preventDefault(); e.stopPropagation();
    reloadApp(ctrlR && e.shiftKey);
  }, true);

  return { markHidden: () => markHidden(), keepRoom, register, preparePrint, start, commit, save, render, backgroundRender, goHome, saveOther, rootOf, deleteAlly, alliesOf: (c) => alliesOf(sys || homeSys(), c), newAlly, openById, loadChar: (id) => loadChar(sys || homeSys(), id), showShortcuts, showVersions, showTextSize, newChar, openChar, importFile, exportChar, switchTab, frame, tbBtn, menuBtn, icon, showInspector, openPalette, avatar,
    get current() { return S; }, get system() { return sys; } };
})();
