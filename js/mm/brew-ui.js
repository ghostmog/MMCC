// Homebrew rules: where each person's rule sets are kept, and the editor for making and changing them.
//  • Desktop app: one .json file per rule set in the homebrew/ folder next to the app (js/host.js).
//  • Browser: this browser's localStorage.
// Either way they stay on this device; the published app itself has none. Rule sets move between people and
// devices as exported .json files (Import / Export).
/* eslint-disable */
var BREWUI = (function () {
  const { h, store, int } = CORE;
  const B = MMBREW, D = MMDATA;
  const LS = 'mmcc-homebrew-v1';
  let list = [];            // clean (normalized) rule sets, in the order shown
  const files = {};         // id → file name in homebrew/ (desktop app)
  const drafts = {};        // id → the copy being edited (kept as typed; cleaned when saved)

  // ------------------------------------------------------------ storage
  async function load() {
    if (HOST.app) {
      let found = [];
      try { found = await HOST.brew.list(); } catch (e) { console.error('Could not read the homebrew folder', e); }
      const next = [];
      for (const f of found) {
        if (!f.data || !B.accepts(f.data)) continue;
        const rs = B.normalize(f.data);
        if (next.some((x) => x.id === rs.id)) { rs.id = B.newId(); save(rs); }  // a copied file: give it its own id
        files[rs.id] = f.file; next.push(rs);
      }
      list = next;
    } else list = (store.json(LS, []) || []).filter((x) => x && typeof x === 'object').map(B.normalize);
    sortList(); apply();
  }
  const sortList = () => list.sort((a, b) => a.name.localeCompare(b.name));
  const apply = () => MMRULES.useRuleSets(list);
  const get = (id) => list.find((x) => x.id === id) || null;
  const writes = {};
  // Save one rule set (typing saves on every keystroke; the file is written once things settle).
  function save(rs) {
    if (!HOST.app) { store.set(LS, JSON.stringify(list)); return; }
    clearTimeout(writes[rs.id]);
    writes[rs.id] = setTimeout(async () => {
      delete writes[rs.id];
      const cur = get(rs.id); if (!cur) return;
      try { const r = await HOST.brew.put({ file: files[cur.id], name: cur.name, data: cur }); files[cur.id] = r.file; }
      catch (e) { console.error(e); CORE.tell('Could not write to the “homebrew” folder — check that it isn’t read-only.'); }
    }, 400);
  }
  const flush = () => Promise.all(Object.keys(writes).map((id) => { clearTimeout(writes[id]); delete writes[id]; const cur = get(id); return cur ? HOST.brew.put({ file: files[id], name: cur.name, data: cur }).then((r) => { files[id] = r.file; }) : null; }));
  if (HOST.app) HOST.onClose(flush);
  function put(rs) {
    const clean = B.normalize(rs), i = list.findIndex((x) => x.id === clean.id);
    if (i >= 0) list[i] = clean; else list.push(clean);
    save(clean); apply();
    return clean;
  }
  function remove(id) {
    list = list.filter((x) => x.id !== id); delete drafts[id];
    if (HOST.app) { clearTimeout(writes[id]); delete writes[id]; if (files[id]) HOST.brew.del(files[id]).catch(() => {}); delete files[id]; }
    else store.set(LS, JSON.stringify(list));
    apply();
  }
  // A .json file of homebrew rules. Resolves to the rule set, or null if the text isn't one.
  async function importText(text) {
    let data; try { data = JSON.parse(text); } catch (e) { return null; }
    if (!B.accepts(data)) return null;
    const rs = B.normalize(data), old = get(rs.id);
    if (old && !await CORE.ask(`You already have “${old.name}”. Replace it with the imported version, or keep both?`, { title: 'Replace these rules?', ok: 'Replace', cancel: 'Keep both' })) rs.id = B.newId();
    const clean = put(rs); delete drafts[clean.id];
    return clean;
  }
  function exportSet(rs) {
    const clean = B.normalize(rs), file = (clean.name || 'homebrew') + '.json';
    if (!HOST.app) return CORE.download(file, clean);
    HOST.saveJSON(file, clean, 'Export homebrew rules').catch((e) => { console.error(e); CORE.tell('Could not save that file.'); });
  }
  // Files dropped into homebrew/ while the app runs show up when the window comes back into focus.
  // Only redraws when something actually changed, and never in the middle of a click (SHELL.backgroundRender).
  addEventListener('focus', () => {
    if (!HOST.app || ed.open || Object.keys(writes).length) return;
    const before = JSON.stringify(list);
    load().then(() => { if (JSON.stringify(list) !== before) SHELL.backgroundRender(); });
  });

  // ------------------------------------------------------------ the editor (a window over the app)
  const ed = { open: false, sel: null, tab: 'overview', effQ: '', eff: null, modQ: '', mod: null, json: null, jsonErr: '' };
  const wrap = h('div', { class: 'brew-wrap', hidden: true, onpointerdown: (e) => { if (e.target === wrap) close(); } });
  const attach = () => { if (!wrap.isConnected) document.body.append(wrap); };
  if (document.body) attach(); else document.addEventListener('DOMContentLoaded', attach);
  addEventListener('keydown', (e) => { if (ed.open && e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    doImport(await f.text());
  } });
  async function doImport(text) {
    if (text == null) return;
    const rs = await importText(text);
    if (!rs) { CORE.tell('That file isn’t a homebrew rules file. (Characters are imported from the character list.)'); return; }
    ed.sel = rs.id; ed.tab = 'overview'; changed();
  }
  async function pickImport() {
    if (!HOST.app) return fileIn.click();
    try { doImport(await HOST.openJSON('Import homebrew rules')); } catch (e) { console.error(e); CORE.tell('Could not read that file.'); }
  }

  function open(id) { ed.open = true; ed.sel = (id && get(id)) ? id : ed.sel && get(ed.sel) ? ed.sel : (list[0] || {}).id || null; ed.json = null; attach(); draw(); }
  function close() { ed.open = false; wrap.hidden = true; wrap.replaceChildren(); SHELL.render(); }
  const draft = (id) => drafts[id] || (drafts[id] = JSON.parse(JSON.stringify(get(id))));
  // Every edit: save the cleaned-up rule set, re-apply it, and redraw both the editor and the sheet behind it.
  function changed() {
    if (ed.sel && drafts[ed.sel]) { const old = get(ed.sel); const clean = put(drafts[ed.sel]); if (old && old.name !== clean.name) sortList(); }
    draw(); SHELL.render();
  }
  const W = CORE.widgets(changed);
  // A number box that can be left empty (empty = "as in the core rules").
  const optNum = (k, val, set, attrs) => h('input', Object.assign({ type: 'number', inputmode: 'numeric', 'data-k': k, value: val == null ? '' : val,
    oninput: (e) => { const v = e.target.value; if (v === '-') return; set(v === '' ? null : int(v)); changed(); } }, attrs || {}));
  const field = (label, ctl, hint) => h('div', { class: 'bf' }, h('span', { class: 'bf-l' }, label), ctl, hint ? h('span', { class: 'bf-h' }, hint) : null);
  const clean = (o) => { for (const k of Object.keys(o)) if (o[k] == null || o[k] === '' || o[k] === false || (typeof o[k] === 'object' && !Array.isArray(o[k]) && !Object.keys(o[k]).length)) delete o[k]; return o; };

  function draw() {
    if (!ed.open) return;
    const ae = document.activeElement, key = ae && wrap.contains(ae) && ae.dataset ? ae.dataset.k : null;
    let range = null; try { if (key && ae.selectionStart != null) range = [ae.selectionStart, ae.selectionEnd]; } catch (e) {}
    const ys = {}; wrap.querySelectorAll('[data-scroll]').forEach((el) => { ys[el.dataset.scroll] = el.scrollTop; });
    if (ed.sel && !get(ed.sel)) ed.sel = null;
    wrap.replaceChildren(h('div', { class: 'brew', role: 'dialog', 'aria-label': 'Homebrew rules' },
      h('header', { class: 'brew-head' }, h('h2', {}, 'Homebrew rules'),
        h('span', { class: 'muted small' }, HOST.app ? 'Saved as .json files in the “homebrew” folder next to the app.' : 'Saved in this browser only — export them to keep a copy or share them.'),
        h('span', { class: 'grow' }), h('button', { class: 'icon', title: 'Close (Esc)', 'aria-label': 'Close', onclick: close }, '×')),
      h('div', { class: 'brew-body' }, sidebar(), ed.sel ? editor(draft(ed.sel)) : emptyPane()), fileIn));
    wrap.hidden = false;
    wrap.querySelectorAll('[data-scroll]').forEach((el) => { if (ys[el.dataset.scroll] != null) el.scrollTop = ys[el.dataset.scroll]; });
    if (key) { const n = wrap.querySelector(`[data-k="${CSS.escape(key)}"]`); if (n) { n.focus({ preventScroll: true }); if (range) try { n.setSelectionRange(range[0], range[1]); } catch (e) {} } }
  }
  function sidebar() {
    return h('aside', { class: 'brew-list' },
      h('div', { class: 'brew-list-items', 'data-scroll': 'brew-list' }, list.length ? list.map((rs) => h('button', { class: 'brew-item' + (rs.id === ed.sel ? ' on' : ''), onclick: () => { ed.sel = rs.id; ed.json = null; draw(); } },
        h('b', {}, rs.name), h('span', { class: 'muted small' }, (() => { const n = B.describe(rs).length; return n ? `${n} change${n === 1 ? '' : 's'}` : 'no changes yet'; })())))
        : h('p', { class: 'muted small', style: 'padding:8px' }, 'No homebrew rules yet.')),
      h('div', { class: 'brew-list-btns' },
        h('button', { class: 'btn primary', onclick: () => { const rs = put(B.blank()); ed.sel = rs.id; ed.tab = 'overview'; changed(); } }, '+ New'),
        h('button', { class: 'btn', onclick: pickImport }, 'Import…')));
  }
  const emptyPane = () => h('section', { class: 'brew-ed brew-empty' },
    h('p', {}, 'Homebrew rules change the core rules for your table: cost changes, banned powers, new effects, a speed table, an injury track, and notes for your players.'),
    h('p', { class: 'muted' }, 'Make a new set, or import a .json file someone shared with you. Then pick it from the “Rules” menu on a character.'));

  const TABS = [['overview', 'Overview'], ['effects', 'Effects'], ['mods', 'Extras & flaws'], ['new', 'New effects'], ['speed', 'Speed'], ['damage', 'Damage'], ['notes', 'Notes'], ['json', 'JSON']];
  function editor(rs) {
    const body = { overview: tabOverview, effects: tabEffects, mods: tabMods, new: tabNew, speed: tabSpeed, damage: tabDamage, notes: tabNotes, json: tabJson }[ed.tab] || tabOverview;
    // (on a phone this scrolls, rather than the pane in it: css/mobile.css)
    return h('section', { class: 'brew-ed', 'data-scroll': SHELL.phone() ? 'brew-ed:' + ed.tab : null },
      h('div', { class: 'brew-title' }, W.textIn('bn-name', rs.name, (v) => rs.name = v, { class: 'brew-name', placeholder: 'Name of these rules', 'aria-label': 'Name' })),
      h('nav', { class: 'seg brew-tabs', role: 'tablist' }, TABS.map(([id, l]) => h('button', { role: 'tab', class: ed.tab === id ? 'on' : '', 'aria-selected': ed.tab === id ? 'true' : 'false', onclick: () => { ed.tab = id; ed.json = null; draw(); } }, l))),
      h('div', { class: 'brew-pane', 'data-scroll': 'brew-pane:' + ed.tab }, body(rs)),
      h('footer', { class: 'brew-foot' },
        h('button', { class: 'btn', onclick: () => exportSet(rs), title: 'Save these rules as a .json file to keep or share' }, 'Export .json'),
        h('button', { class: 'btn', onclick: () => { const c = JSON.parse(JSON.stringify(B.normalize(rs))); c.id = B.newId(); c.name = rs.name + ' (copy)'; const n = put(c); ed.sel = n.id; changed(); } }, 'Duplicate'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn danger', onclick: async () => { if (await CORE.ask(`Characters using “${rs.name}” will fall back to the core rules until you import it again. Export it first if you want to keep it.`, { title: 'Delete these rules?', ok: 'Delete', danger: true })) { remove(rs.id); ed.sel = (list[0] || {}).id || null; draw(); SHELL.render(); } } }, 'Delete')));
  }

  // ------------------------------------------------------------ Overview
  function tabOverview(rs) {
    const lines = B.describe(rs);
    return [field('Description', W.textArea('bn-desc', rs.description, (v) => rs.description = v, { rows: 3, placeholder: 'What these rules are for, whose table, anything players should know' })),
      h('h3', {}, 'What changes'),
      lines.length ? h('ul', { class: 'brew-sum' }, lines.map((t) => h('li', {}, t))) : h('p', { class: 'muted' }, 'Nothing yet — use the tabs above. Everything you leave alone works as in the core rules.'),
      h('p', { class: 'faint small' }, 'Changes save as you type. To use these rules, pick them from the “Rules” menu in a character’s toolbar.')];
  }

  // ------------------------------------------------------------ Effects (changes to core effects)
  function tabEffects(rs) {
    const q = ed.effQ.trim();
    const all = D.EFFECTS.filter((e) => e.id !== 'custom');
    const shown = all.filter((e) => CORE.searchScore(q, e.name, e.desc, e.type) > 0);
    const cur = all.find((e) => e.id === ed.eff);
    return h('div', { class: 'brew-split' },
      h('div', { class: 'brew-pick' },
        h('input', { type: 'search', 'data-k': 'bn-effq', value: ed.effQ, placeholder: 'Search effects…', 'aria-label': 'Search effects', oninput: (e) => { ed.effQ = e.target.value; draw(); } }),
        h('div', { class: 'brew-pick-list', 'data-scroll': 'bn-eff-list' }, shown.map((e) => h('button', { class: 'brew-pi' + (e.id === ed.eff ? ' on' : '') + (rs.effects[e.id] && Object.keys(clean(Object.assign({}, rs.effects[e.id]))).length ? ' changed' : ''), onclick: () => { ed.eff = e.id; draw(); } },
          h('span', {}, e.name), h('span', { class: 'faint small' }, e.type))))),
      cur ? effectForm(rs, cur) : h('div', { class: 'brew-form muted' }, 'Pick an effect to change its cost, ban it or its options, or add a note. Effects marked with a dot are changed.'));
  }
  function effectForm(rs, def) {
    const p = rs.effects[def.id] || (rs.effects[def.id] = {});
    const k = 'be-' + def.id + '-';
    const rows = [];
    if (typeof def.cost === 'number') rows.push(field('Cost per rank', optNum(k + 'cost', p.cost, (v) => p.cost = v, { min: 0, placeholder: String(def.cost) }), `core: ${def.cost}`));
    rows.push(field('Banned', W.check(k + 'ban', p.banned, (v) => p.banned = v || undefined, 'Players can’t take this effect')));
    rows.push(field('Required flaw', W.sel(k + 'flaw', p.requiredFlaw || '', [['', 'None'], ['limited', 'A Limited flaw'], ['any', 'Any flaw agreed with the GM']], (v) => p.requiredFlaw = v || undefined), 'it doesn’t lower the cost'));
    rows.push(field('No attacks', W.check(k + 'noatk', p.noAttacks, (v) => p.noAttacks = v || undefined, 'The hero can’t attack while this effect is active')));
    if (B.MOVE_EFFECTS.includes(def.id)) rows.push(field('Speed rank ±', optNum(k + 'off', p.speedOffset, (v) => p.speedOffset = v, { placeholder: '0' }), 'added to the speed or distance rank it gives'));
    rows.push(field('Note for players', W.textArea(k + 'note', p.note, (v) => p.note = v, { rows: 3, placeholder: 'Shown with the effect in the catalog and editor' })));
    const opts = def.options ? h('div', {}, h('h3', {}, `${def.name} options`),
      h('table', { class: 'grid-table brew-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Option'), h('th', {}, 'Core'), h('th', { class: 'c' }, 'Banned'), def.rankFrom === 'options' ? h('th', {}, 'Cost per rank') : null)),
        h('tbody', {}, def.options.map((o) => {
          const po = (p.options = p.options || {})[o.id] || (p.options[o.id] = {});
          return h('tr', {}, h('td', {}, o.l), h('td', { class: 'muted small' }, o.r != null ? `${o.r} rank${o.r === 1 ? '' : 's'}` : `${o.c}/rank`),
            h('td', { class: 'c' }, h('input', { type: 'checkbox', 'data-k': k + 'ob-' + o.id, checked: !!po.banned, 'aria-label': `Ban ${o.l}`, onchange: (e) => { po.banned = e.target.checked || undefined; changed(); } })),
            def.rankFrom === 'options' ? h('td', {}, optNum(k + 'oc-' + o.id, po.rankCost, (v) => po.rankCost = v, { min: 0, placeholder: String(def.cost), 'aria-label': `${o.l} cost per rank` })) : null);
        })))) : null;
    return h('div', { class: 'brew-form' },
      h('div', { class: 'brew-form-head' }, h('b', {}, def.name), def.page ? h('span', { class: 'chip page' }, 'p.' + def.page) : null, h('span', { class: 'chip' }, def.type), h('span', { class: 'grow' }),
        h('button', { class: 'btn small', onclick: () => { delete rs.effects[def.id]; changed(); } }, 'Reset to core')),
      h('p', { class: 'muted small' }, def.desc), rows, opts);
  }

  // ------------------------------------------------------------ Extras & flaws
  function tabMods(rs) {
    const q = ed.modQ.trim();
    const shown = D.GENERAL_MODS.filter((m) => CORE.searchScore(q, m.name, m.desc, m.k === 'e' ? 'extra' : 'flaw') > 0);
    const cur = D.GENERAL_MODS.find((m) => m.id === ed.mod);
    return h('div', { class: 'brew-split' },
      h('div', { class: 'brew-pick' },
        h('input', { type: 'search', 'data-k': 'bn-modq', value: ed.modQ, placeholder: 'Search extras and flaws…', 'aria-label': 'Search modifiers', oninput: (e) => { ed.modQ = e.target.value; draw(); } }),
        h('div', { class: 'brew-pick-list', 'data-scroll': 'bn-mod-list' }, shown.map((m) => h('button', { class: 'brew-pi' + (m.id === ed.mod ? ' on' : '') + (rs.modifiers[m.id] && Object.keys(clean(Object.assign({}, rs.modifiers[m.id]))).length ? ' changed' : ''), onclick: () => { ed.mod = m.id; draw(); } },
          h('span', {}, m.name), h('span', { class: 'faint small' }, m.k === 'e' ? 'extra' : 'flaw'))))),
      cur ? modForm(rs, cur) : h('div', { class: 'brew-form muted' }, 'Pick a general extra or flaw to disallow it, reword it, or change its cost options.'));
  }
  function modForm(rs, md) {
    const p = rs.modifiers[md.id] || (rs.modifiers[md.id] = {});
    const k = 'bm-' + md.id + '-';
    const opts = p.opts || null;
    return h('div', { class: 'brew-form' },
      h('div', { class: 'brew-form-head' }, h('b', {}, md.name), md.page ? h('span', { class: 'chip page' }, 'p.' + md.page) : null, h('span', { class: 'chip' }, md.k === 'e' ? 'extra' : 'flaw'), h('span', { class: 'grow' }),
        h('button', { class: 'btn small', onclick: () => { delete rs.modifiers[md.id]; changed(); } }, 'Reset to core')),
      h('p', { class: 'muted small' }, md.desc),
      field('Not allowed', W.check(k + 'ban', p.banned, (v) => p.banned = v || undefined, 'Players can’t add this modifier')),
      field('Note for players', W.textArea(k + 'note', p.note, (v) => p.note = v, { rows: 2, placeholder: 'e.g. what to use instead' })),
      field('Rules text', W.textArea(k + 'desc', p.desc, (v) => p.desc = v, { rows: 3, placeholder: 'Leave empty to keep the core wording' })),
      field('Maximum ranks', optNum(k + 'max', typeof p.max === 'number' ? p.max : null, (v) => p.max = v, { min: 1, placeholder: md.max == null ? '—' : String(md.max) }), md.max === 'rank' ? 'core: up to the effect’s rank' : null),
      h('h3', {}, 'Cost options'),
      h('p', { class: 'muted small', style: 'margin-top:0' }, opts ? 'Players pick one of these, each with its own cost.' : `Core cost: ${md.c > 0 ? '+' : ''}${md.c} ${md.t === 'r' ? 'per rank' : 'flat'}${md.opts ? ` (${md.opts.length} options)` : ''}. Add options to replace it.`),
      opts ? h('table', { class: 'grid-table brew-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Option'), h('th', {}, 'Cost'), h('th', {}))),
        h('tbody', {}, opts.map((o, i) => h('tr', {},
          h('td', {}, W.textIn(k + 'ol' + i, o.l, (v) => o.l = v, { 'aria-label': 'Option name' })),
          h('td', {}, W.numIn(k + 'oc' + i, o.c, (v) => o.c = v, { 'aria-label': 'Option cost' })),
          h('td', { class: 'c' }, h('button', { class: 'icon', 'aria-label': 'Remove option', onclick: () => { opts.splice(i, 1); if (!opts.length) delete p.opts; changed(); } }, '×')))))) : null,
      h('button', { class: 'btn small', onclick: () => { p.opts = p.opts || (md.opts ? JSON.parse(JSON.stringify(md.opts)) : [{ l: md.name, c: md.c }]); if (md.opts || opts) p.opts.push({ l: 'New option', c: md.c }); changed(); } }, opts ? '+ Add an option' : 'Set cost options'));
  }

  // ------------------------------------------------------------ New effects
  const OPT = (list, labels) => list.map((x) => [x, labels ? labels[x] || x : x[0].toUpperCase() + x.slice(1)]);
  function tabNew(rs) {
    const add = () => { rs.newEffects.push({ id: 'hb-' + B.newId().slice(2), name: 'New effect', type: 'General', cost: 1, action: 'standard', range: 'personal', dur: 'instant', desc: '' }); changed(); };
    return [h('p', { class: 'muted small', style: 'margin-top:0' }, 'Effects that aren’t in the core rules. They show up in the power catalog for characters using these rules.'),
      rs.newEffects.map((e, i) => {
        const k = 'bx-' + i + '-';
        return h('div', { class: 'card brew-card' },
          h('div', { class: 'brew-form-head' }, W.textIn(k + 'n', e.name, (v) => e.name = v, { class: 'cell-in', 'aria-label': 'Effect name', placeholder: 'Effect name' }), h('span', { class: 'grow' }),
            h('button', { class: 'icon', title: 'Remove this effect', 'aria-label': 'Remove effect', onclick: async () => { if (await CORE.ask(`Characters that use ${e.name || 'this effect'} will show it as unknown.`, { title: 'Remove this effect?', ok: 'Remove', danger: true })) { rs.newEffects.splice(i, 1); changed(); } } }, '×')),
          h('div', { class: 'brew-grid' },
            field('Type', W.sel(k + 't', e.type, OPT(B.EFFECT_TYPES), (v) => e.type = v)),
            field('Cost per rank', W.numIn(k + 'c', e.cost, (v) => e.cost = Math.max(0, v), { min: 0 })),
            field('Action', W.sel(k + 'a', e.action, OPT(B.ACTIONS, { none: 'None' }), (v) => e.action = v)),
            field('Range', W.sel(k + 'r', e.range, OPT(B.RANGES), (v) => e.range = v)),
            field('Duration', W.sel(k + 'd', e.dur, OPT(B.DURATIONS), (v) => e.dur = v)),
            field('Resisted by', W.textIn(k + 'res', e.resist, (v) => e.resist = v, { placeholder: 'e.g. Fortitude (blank: none)' }))),
          field('What it does', W.textArea(k + 'desc', e.desc, (v) => e.desc = v, { rows: 3 })),
          W.check(k + 'def', e.defenseChoice, (v) => e.defenseChoice = v, 'Choose a defense (Toughness, Fortitude or Will) for it'),
          W.check(k + 'imp', e.impervious, (v) => e.impervious = v, 'Works like Impervious: effects of its rank or less don’t affect that defense'));
      }),
      h('button', { class: 'btn', onclick: add }, '+ Add an effect')];
  }

  // ------------------------------------------------------------ Speed
  function tabSpeed(rs) {
    const sp = rs.speed;
    if (!sp) return [h('p', {}, 'A speed table replaces the core distances for movement effects with your own: how far a hero moves per turn in battle, their top speed, and miles per hour.'),
      h('button', { class: 'btn primary', onclick: () => { rs.speed = { note: '', maxRank: null, rows: [{ rank: 0, battle: 30, max: 60, mph: null, mphMax: null, label: '' }] }; changed(); } }, 'Use a speed table')];
    sp.rows = sp.rows || [];
    return [h('div', { class: 'brew-grid' },
      field('Highest speed rank', optNum('bs-max', sp.maxRank, (v) => sp.maxRank = v, { placeholder: 'none' }), 'faster heroes get a warning'),
      h('span', { class: 'grow' })),
      field('Note for players', W.textArea('bs-note', sp.note, (v) => sp.note = v, { rows: 3, placeholder: 'How the table works at the table' })),
      h('table', { class: 'grid-table brew-table' }, h('thead', {}, h('tr', {}, ['Rank', 'Battle ft/turn', 'Max ft/turn', 'MPH', 'MPH all-out', 'Description', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, sp.rows.map((r, i) => h('tr', {},
          h('td', {}, W.numIn('bs-r' + i, r.rank, (v) => r.rank = v, { 'aria-label': 'Speed rank' })),
          h('td', {}, optNum('bs-b' + i, r.battle, (v) => r.battle = v == null ? 0 : v, { 'aria-label': 'Battle feet per turn', style: 'width:80px' })),
          h('td', {}, optNum('bs-x' + i, r.max, (v) => r.max = v, { 'aria-label': 'Max feet per turn', placeholder: 'same', style: 'width:80px' })),
          h('td', {}, optNum('bs-m' + i, r.mph, (v) => r.mph = v, { 'aria-label': 'Miles per hour', style: 'width:70px' })),
          h('td', {}, optNum('bs-mx' + i, r.mphMax, (v) => r.mphMax = v, { 'aria-label': 'Miles per hour all-out', style: 'width:70px' })),
          h('td', {}, W.textIn('bs-l' + i, r.label, (v) => r.label = v, { 'aria-label': 'Description', class: 'cell-in' })),
          h('td', { class: 'c' }, h('button', { class: 'icon', 'aria-label': 'Remove row', onclick: () => { sp.rows.splice(i, 1); changed(); } }, '×')))))),
      h('div', { class: 'row', style: 'gap:8px;margin-top:8px' },
        h('button', { class: 'btn small', onclick: () => { const last = sp.rows[sp.rows.length - 1]; sp.rows.push({ rank: last ? last.rank + 1 : 0, battle: last ? last.battle : 30, max: null, mph: null, mphMax: null, label: '' }); changed(); } }, '+ Add a rank'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn small danger', onclick: async () => { if (await CORE.ask('Its rows will be removed.', { title: 'Stop using a speed table?', ok: 'Remove', danger: true })) { rs.speed = null; changed(); } } }, 'Remove the speed table')),
      h('p', { class: 'faint small' }, 'Ranks outside the table use its lowest or highest row. Rows are sorted by rank when saved.')];
  }

  // ------------------------------------------------------------ Damage (injury track)
  const SEV = [['ko', 'Out of the fight'], ['dying', 'Dying'], ['dead', 'Dead or worse']];
  function tabDamage(rs) {
    const dm = rs.damage;
    if (!dm) return [h('p', {}, 'An injury track replaces the core damage conditions. Each degree of failure on a resistance check against damage is one injury, and your chart says what status each result leaves the hero in. The condition panel on the Sheet then tracks injuries instead.'),
      h('button', { class: 'btn primary', onclick: () => { rs.damage = { mode: 'injuries', note: '', statuses: [{ id: 'st-ko', label: 'Knocked out', sev: 'ko', note: '' }], chart: [{ deg: 1, status: '', result: '1 injury.' }, { deg: 4, status: 'st-ko', result: 'Knocked out.' }], dying: null }; changed(); } }, 'Use an injury track')];
    dm.statuses = dm.statuses || []; dm.chart = dm.chart || [];
    const stOpts = [['', '— no change —']].concat(dm.statuses.map((s) => [s.id, s.label || s.id]));
    const dy = dm.dying;
    return [field('How it works', W.textArea('bd-note', dm.note, (v) => dm.note = v, { rows: 3, placeholder: 'Shown above the damage chart on the Sheet' })),
      h('h3', {}, 'Statuses'), h('p', { class: 'muted small', style: 'margin-top:0' }, 'From least to most serious. A note can show the current injuries: {injuries}, or {injuries+15} for a DC.'),
      h('table', { class: 'grid-table brew-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Status'), h('th', {}, 'Severity'), h('th', {}, 'Note while in it'), h('th', {}))),
        h('tbody', {}, h('tr', {}, h('td', { class: 'muted' }, 'Up and fighting'), h('td', { class: 'muted small' }, 'fine'), h('td', {}), h('td', {})),
          dm.statuses.map((s, i) => h('tr', {},
            h('td', {}, W.textIn('bd-sl' + i, s.label, (v) => s.label = v, { 'aria-label': 'Status name', class: 'cell-in' })),
            h('td', {}, W.sel('bd-ss' + i, s.sev, SEV, (v) => s.sev = v, { 'aria-label': 'Severity' })),
            h('td', {}, W.textIn('bd-sn' + i, s.note, (v) => s.note = v, { 'aria-label': 'Note', class: 'cell-in' })),
            h('td', { class: 'c' }, h('button', { class: 'icon', 'aria-label': 'Remove status', onclick: () => { dm.statuses.splice(i, 1); changed(); } }, '×')))))),
      h('button', { class: 'btn small', onclick: () => { dm.statuses.push({ id: 'st-' + B.newId().slice(2), label: 'New status', sev: 'ko', note: '' }); changed(); } }, '+ Add a status'),
      h('h3', {}, 'Damage chart'), h('p', { class: 'muted small', style: 'margin-top:0' }, 'Each row applies from that many degrees of failure up. The hero takes the worst status a hit reaches.'),
      h('table', { class: 'grid-table brew-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Degrees failed'), h('th', {}, 'Status'), h('th', {}, 'Result'), h('th', {}))),
        h('tbody', {}, dm.chart.map((r, i) => h('tr', {},
          h('td', {}, W.numIn('bd-cd' + i, r.deg, (v) => r.deg = Math.max(0, v), { min: 0, 'aria-label': 'Degrees of failure' })),
          h('td', {}, W.sel('bd-cs' + i, r.status, stOpts, (v) => r.status = v, { 'aria-label': 'Status' })),
          h('td', {}, W.textIn('bd-cr' + i, r.result, (v) => r.result = v, { 'aria-label': 'Result', class: 'cell-in' })),
          h('td', { class: 'c' }, h('button', { class: 'icon', 'aria-label': 'Remove row', onclick: () => { dm.chart.splice(i, 1); changed(); } }, '×')))))),
      h('button', { class: 'btn small', onclick: () => { const last = dm.chart[dm.chart.length - 1]; dm.chart.push({ deg: last ? last.deg + 1 : 1, status: '', result: '' }); changed(); } }, '+ Add a row'),
      h('h3', {}, 'Dying checks'),
      h('div', { class: 'brew-grid' },
        field('Status that needs checks', W.sel('bd-dy', dy ? dy.status : '', [['', 'None']].concat(dm.statuses.map((s) => [s.id, s.label || s.id])), (v) => {
          if (!v) dm.dying = null; else dm.dying = Object.assign({ dcBase: 10, dieAt: 4, stableAt: 2, deadStatus: '', stableStatus: '', note: '' }, dm.dying || {}, { status: v });
        })),
        dy ? field('DC = injuries +', W.numIn('bd-dc', dy.dcBase, (v) => dy.dcBase = v)) : null,
        dy ? field('Dies when failing by', W.numIn('bd-die', dy.dieAt, (v) => dy.dieAt = Math.max(1, v), { min: 1 }), 'degrees or more') : null,
        dy ? field('Stabilizes when beating it by', W.numIn('bd-stab', dy.stableAt, (v) => dy.stableAt = Math.max(1, v), { min: 1 }), 'degrees or more') : null,
        dy ? field('Status on death', W.sel('bd-dead', dy.deadStatus, stOpts, (v) => dy.deadStatus = v)) : null,
        dy ? field('Status once stable', W.sel('bd-stst', dy.stableStatus, [['', 'Up and fighting']].concat(dm.statuses.map((s) => [s.id, s.label || s.id])), (v) => dy.stableStatus = v)) : null),
      dy ? field('Note', W.textArea('bd-dnote', dy.note, (v) => dy.note = v, { rows: 2 })) : null,
      h('p', { class: 'faint small' }, 'Each turn in that status the hero makes a Fortitude check; every degree of failure adds an injury.'),
      h('button', { class: 'btn small danger', onclick: async () => { if (await CORE.ask('The injury track will be removed.', { title: 'Go back to the core damage conditions?', ok: 'Remove', danger: true })) { rs.damage = null; changed(); } } }, 'Remove the injury track')];
  }

  // ------------------------------------------------------------ Notes
  function tabNotes(rs) {
    return [h('p', { class: 'muted small', style: 'margin-top:0' }, 'Rules that don’t change any numbers, for players to read: shown on the Sheet and in the Rules panel.'),
      rs.notes.map((n, i) => h('div', { class: 'card brew-card' },
        h('div', { class: 'brew-form-head' }, W.textIn('bo-t' + i, n.title, (v) => n.title = v, { class: 'cell-in', placeholder: 'Title', 'aria-label': 'Note title' }), h('span', { class: 'grow' }),
          h('button', { class: 'icon', 'aria-label': 'Remove note', onclick: () => { rs.notes.splice(i, 1); changed(); } }, '×')),
        W.textArea('bo-x' + i, n.text, (v) => n.text = v, { rows: 6, 'aria-label': 'Note text', style: 'width:100%' }))),
      h('button', { class: 'btn', onclick: () => { rs.notes.push({ title: 'New note', text: '' }); changed(); } }, '+ Add a note')];
  }

  // ------------------------------------------------------------ JSON (everything, as text)
  function tabJson(rs) {
    if (ed.json == null) ed.json = JSON.stringify(B.normalize(rs), null, 2);
    return [h('p', { class: 'muted small', style: 'margin-top:0' }, 'The whole rule set as it’s saved. Edit it here for anything the other tabs don’t cover, then apply. The format is described at the top of js/mm/homebrew.js.'),
      h('textarea', { class: 'brew-json', 'data-k': 'bj', spellcheck: 'false', 'aria-label': 'Rules as JSON', oninput: (e) => { ed.json = e.target.value; ed.jsonErr = ''; } }, ed.json),
      ed.jsonErr ? h('p', { class: 'over small' }, ed.jsonErr) : null,
      h('div', { class: 'row', style: 'gap:8px;margin-top:8px' },
        h('button', { class: 'btn primary', onclick: () => {
          let data; try { data = JSON.parse(ed.json); } catch (err) { ed.jsonErr = 'That isn’t valid JSON: ' + err.message; draw(); return; }
          data.format = B.FORMAT; data.id = rs.id;
          drafts[rs.id] = JSON.parse(JSON.stringify(B.normalize(data))); ed.json = null; changed();
        } }, 'Apply'),
        h('button', { class: 'btn', onclick: () => { ed.json = null; ed.jsonErr = ''; draw(); } }, 'Revert'))];
  }

  return { load, open, close, importText, all: () => list.slice(), get };
})();
