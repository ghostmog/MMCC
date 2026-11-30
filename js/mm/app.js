// The character editor. Registers itself with the shell (js/shell.js).
/* eslint-disable */
(function () {
  const D = MMDATA, R = MMRULES;
  const { int, sign } = R;
  const pts = (n) => `${n} point${Math.abs(n) === 1 ? '' : 's'}`;
  // A tab's point count, laid out at a fixed width, so the tabs never change size: the count sits over two hidden
  // copies of the widest things that can go there ("000 points" and the "+1 free rank" chip), and every tab
  // reserves the same room whatever it shows.
  // An odd number of skill ranks leaves one rank already paid for: the Skills tab says so in place of its count.
  const freeChip = (t) => h('span', { class: 'free-chip', title: `${t.skRanks} rank${t.skRanks === 1 ? '' : 's'} cost ${pts(t.sk)}: skills are 1 point per 2 ranks rounded up, so you’re already paying for ${t.skRanks + 1}. Add one more rank anywhere at no cost.` }, '+1 free rank');
  const tabCount = (n, chip) => h('span', { class: 'tc' + (chip ? ' tc-free' : '') },
    chip || h('span', { class: 'tc-shown' }, h('span', { class: 'tc-n' }, n), h('span', { class: 'tc-w' }, Math.abs(n) === 1 ? ' point' : ' points')),
    h('span', { class: 'tc-ghost', 'aria-hidden': 'true' }, '000', h('span', { class: 'tc-w' }, ' points')),
    h('span', { class: 'tc-ghost free-chip', 'aria-hidden': 'true' }, '+1 free rank'));
  // (shown only away from the Skills tab — while you're there, its count — and it fades in when it first appears)
  let freeShown = false;
  function skillsTabCount(t) {
    const show = t.skRanks % 2 === 1 && ui.tab !== 'skills', fresh = show && !freeShown;
    freeShown = show;
    if (!show) return tabCount(t.sk);
    const chip = freeChip(t); if (fresh) chip.classList.add('fade-in');
    return tabCount(t.sk, chip);
  }
  const { h, cap, uid, store, searchScore } = CORE;
  const STORE = 'mmcc-sheet-v2', UISTORE = 'mmcc-ui-v1', KEYS = { roster: 'mmcc-roster-v1', char: 'mmcc-char-' };
  // Whether this is plainly one of this app's characters, whatever game its file says it's for: the files and saves
  // of early versions, from before the app was published, go by another name.
  const isHero = (x) => !!x && typeof x === 'object' && x.v === 2 && Array.isArray(x.powers) && Array.isArray(x.advantages)
    && !!x.abilities && typeof x.abilities === 'object' && D.ABILITIES.every((a) => a.id in x.abilities);
  // What an early version saved on this computer is copied to the names used now, once. (The desktop app's
  // characters and homebrew are files, which need no copying, so there it's only the view settings. In a browser
  // it's only done for a copy of the app on this computer, never on a published page, whose storage may be shared
  // with other sites' pages, and only for saves that hold one of this app's characters. The old saves are left as
  // they were; if there isn't room to copy them all, none are.)
  (function carryOver() {
    try {
      if (HOST.app) {
        const old = store.get(UISTORE) == null && Object.keys(window.__SETTINGS || {}).find((k) => /^[a-z0-9]+-ui-v1$/.test(k));
        if (old) store.set(UISTORE, window.__SETTINGS[old]);
        return;
      }
      if (location.protocol !== 'file:' && !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname)) return;
      if (store.get(KEYS.roster) != null) return;
      const all = Object.keys(localStorage), parsed = (k) => store.json(k, null);
      const pre = all.map((k) => (k.match(/^([a-z0-9]+-)roster-v1$/) || [])[1]).find((p) => {
        const ids = p && parsed(p + 'roster-v1');
        return Array.isArray(ids) && ids.some((id) => isHero(parsed(`${p}char-${id}`)));
      });
      if (!pre) return;
      const from = all.filter((k) => k.startsWith(pre) && /^(roster-v1|ui-v1|homebrew-v1|sheet-v[12]|char-.+)$/.test(k.slice(pre.length)));
      const to = (k) => 'mmcc-' + k.slice(pre.length), fresh = from.filter((k) => store.get(to(k)) == null);
      if (!fresh.every((k) => store.set(to(k), store.get(k)))) {
        fresh.forEach((k) => store.del(to(k)));
        console.error('Not enough room in this browser’s storage to bring over the characters saved by an early version');
      }
    } catch (e) { console.error('Could not bring over what an early version saved', e); }
  })();
  const RANGE_NAMES = { personal: 'Personal', close: 'Close', ranged: 'Ranged', perception: 'Perception', rank: 'Rank' };
  const AB_GRID = ['STR', 'AGL', 'FGT', 'AWE', 'STA', 'DEX', 'INT', 'PRE']; // the printed sheet's order
  const SEGMENTS = [['ab', 'Abilities', '--seg-ab'], ['pw', 'Powers', '--seg-pw'], ['adv', 'Advantages', '--seg-adv'], ['sk', 'Skills', '--seg-sk'], ['def', 'Defenses', '--seg-def']];

  // ------------------------------------------------------------ state
  // What a character can spend: its budget (PL × 15 to start with) plus any bonus points earned in play.
  const budgetOf = (c) => int(c.budget) + Math.max(0, int(c.bonus));
  function blank() {
    return {
      v: 2, name: '', pl: 10, budget: 150, bonus: 0,
      abilities: Object.fromEntries(D.ABILITIES.map((a) => [a.id, 0])), absent: {},
      defenses: Object.fromEntries(D.DEFENSES.map((d) => [d.id, 0])),
      skills: D.SKILLS.filter((s) => !s.spec).map((s) => ({ skill: s.id, spec: '', ranks: 0 })),
      advantages: [], powers: [],
      track: { injuries: 0, cond: 'ok', hero: 1, log: [], bruise: 0, conds: [], mnv: {} },
      bio: blankBio(),
    };
  }
  function blankBio() {
    return { realName: '', identity: '', pronouns: '', age: '', height: '', weight: '', eyes: '', hair: '', group: '', base: '',
      appearance: '', personality: '', backstory: '', notes: '', relations: [], complications: [] };
  }
  // A character from anywhere (this device's storage, a file dropped in the characters folder, an import someone
  // shared) is made safe to draw: every part is the type the editor expects, and anything that isn't (a list
  // that's text, an effect that's missing, a name that's a number) is dropped or reset. One broken file must
  // never stop the app from drawing.
  const isObj = (x) => x != null && typeof x === 'object' && !Array.isArray(x);
  const objOr = (x) => (isObj(x) ? x : {});
  const listOf = (x) => (Array.isArray(x) ? x.filter(isObj) : []);
  const str = (x) => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '');
  const numMap = (x, keys) => { const o = objOr(x), out = {}; for (const k of keys) { const v = o[k]; out[k] = typeof v === 'number' && Number.isFinite(v) ? v : int(v); } return out; };
  function cleanPower(p) {
    p.uid = typeof p.uid === 'string' && p.uid ? p.uid : uid();
    p.name = str(p.name);
    p.effects = listOf(p.effects).filter((e) => typeof e.eff === 'string' && e.eff);
    for (const e of p.effects) {
      e.uid = typeof e.uid === 'string' && e.uid ? e.uid : uid();
      e.mods = listOf(e.mods).filter((m) => typeof m.id === 'string' && m.id);
      e.cfg = objOr(e.cfg);
      if ('options' in e.cfg) e.cfg.options = listOf(e.cfg.options);
      for (const k of ['trait', 'resist', 'skill', 'text', 'minion']) if (k in e.cfg && typeof e.cfg[k] !== 'string') delete e.cfg[k];
      if ('label' in e) e.label = str(e.label);
      if (typeof e.mode !== 'string') delete e.mode;
    }
    // equipment: a flag, and a vehicle's or headquarters' traits as numbers and a list of feature names
    if (p.equip) p.equip = true; else delete p.equip;
    for (const k of ['vehicle', 'hq']) {
      if (!(k in p)) continue;
      if (!isObj(p[k])) { delete p[k]; continue; }
      const t = p[k]; t.size = str(t.size);
      for (const n of ['str', 'tough', 'def']) if (n in t) t[n] = int(t[n]);
      t.features = Array.isArray(t.features) ? t.features.filter((f) => typeof f === 'string' && f) : [];
      p.equip = true;
    }
    // how its tile is sized and arranged on the Sheet (see placePowerTiles)
    if ('tile' in p) {
      const t = objOr(p.tile), n = {}, num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
      if (num(t.w, 1, 12)) n.w = 4 * Math.max(1, Math.round(t.w / 4));   // (thirds of the row)
      if (num(t.k, 1, 12)) n.k = Math.round(t.k);
      if (Array.isArray(t.order)) n.order = t.order.filter((x) => typeof x === 'string');
      const ok = (v) => Array.isArray(v) && v.length === 2 && num(v[0], 2, 12) && num(v[1], 0, 11) && v.every(Number.isInteger) && v[1] < v[0];
      const at = Object.entries(objOr(t.at)).filter(([, v]) => ok(v));
      if (at.length) n.at = Object.fromEntries(at);
      if (Object.keys(n).length) p.tile = n; else delete p.tile;
    }
    p.arrays = listOf(p.arrays).map((a) => Object.assign(a, { uid: typeof a.uid === 'string' && a.uid ? a.uid : uid(), modes: listOf(a.modes).filter((m) => typeof m.uid === 'string') }));
    for (const a of p.arrays) for (const m of a.modes) m.name = str(m.name);
    return p;
  }
  function normalize(s) {
    const b = blank();
    s = Object.assign(b, objOr(s));
    s.name = str(s.name);
    s.bonus = Math.max(0, int(s.bonus));   // bonus character points earned in play, on top of the budget
    s.abilities = numMap(s.abilities, Object.keys(b.abilities)); s.defenses = numMap(s.defenses, Object.keys(b.defenses));
    s.absent = objOr(s.absent); delete s.tier;
    s.skills = listOf(s.skills).filter((r) => typeof r.skill === 'string' && r.skill).map((r) => Object.assign(r, { spec: str(r.spec) }));
    // (each advantage has a lasting id, which allies point at; one saved before ids existed gets one worked out
    // from the advantage and its place among its namesakes, so it's the same every time it's loaded)
    const seen = {};
    s.advantages = listOf(s.advantages).filter((a) => typeof a.id === 'string' && a.id).map((a) => {
      seen[a.id] = (seen[a.id] || 0) + 1;
      if (typeof a.minion !== 'string') delete a.minion;
      return Object.assign(a, { detail: str(a.detail), uid: typeof a.uid === 'string' && a.uid ? a.uid : `${a.id}-${seen[a.id]}` });
    });
    if (typeof s.parent !== 'string') delete s.parent;
    if (typeof s.ally !== 'string') delete s.ally;
    s.powers = listOf(s.powers);
    if (typeof s.rules !== 'string') delete s.rules;
    if ('rulesName' in s) s.rulesName = str(s.rulesName);
    // A picture is only ever an image stored in the character itself (see CORE.imageToDataURL). Anything else
    // (a web address, say, in a file someone shared) is dropped, so opening a character never reaches out anywhere.
    if (typeof s.art !== 'string' || !/^data:image\/(webp|jpeg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(s.art)) delete s.art;
    // Before homebrew rule sets there was one built-in set of house rules, switched on with `house`.
    if (s.house && !s.rules) { s.rules = 'house'; s.rulesName = s.rulesName || 'House rules'; }
    delete s.house; if (!s.rules) { delete s.rules; delete s.rulesName; }
    const tr = objOr(s.track); delete tr.effort; tr.log = [];
    s.track = Object.assign(blank().track, tr);
    s.track.conds = Array.isArray(s.track.conds) ? s.track.conds.filter((c) => typeof c === 'string') : [];
    if (typeof s.track.cond !== 'string') s.track.cond = 'ok';
    // (attack maneuvers in use: one trading attack for effect, one trading attack for defense; see MANEUVERS)
    const mv = objOr(s.track.mnv), okM = (x, ids) => x && ids.includes(x.k) && int(x.n) > 0 ? { k: x.k, n: int(x.n) } : undefined;
    s.track.mnv = { ae: okM(mv.ae, ['accurate', 'power']), ad: okM(mv.ad, ['allout', 'defensive']) };
    s.bio = Object.assign(blankBio(), objOr(s.bio));
    for (const k of Object.keys(blankBio())) if (k !== 'relations' && k !== 'complications') s.bio[k] = str(s.bio[k]);
    s.bio.relations = listOf(s.bio.relations); s.bio.complications = listOf(s.bio.complications);
    // Every skill without specialties always has a row (older saves and imports may lack some).
    for (const sd of D.SKILLS) if (!sd.spec && !s.skills.some((r) => r.skill === sd.id)) {
      const order = (n) => D.SKILLS.findIndex((x) => x.id === n), at = s.skills.findIndex((r) => order(r.skill) > order(sd.id));
      s.skills.splice(at < 0 ? s.skills.length : at, 0, { skill: sd.id, spec: '', ranks: 0 });
    }
    for (const p of s.powers) R.migratePower(cleanPower(p));
    return s;
  }
  function migrateV1(old) {
    const s = blank();
    s.name = old.name || ''; s.pl = int(old.pl) || 10; s.budget = int(old.budget) || 150;
    Object.assign(s.abilities, old.abilities || {}); Object.assign(s.defenses, old.defenses || {});
    if (Array.isArray(old.skills)) s.skills = old.skills;
    for (const a of old.advantages || []) {
      const d = D.ADVANTAGES.find((x) => x.name.toLowerCase() === String(a.name || '').trim().toLowerCase());
      if (d) s.advantages.push({ id: d.id, ranks: int(a.ranks) || 1, detail: '' });
    }
    for (const p of old.powers || []) {
      s.powers.push({ uid: uid(), name: p.name || 'Power', effects: [{ uid: uid(), eff: 'custom', rank: int(p.rank), mods: [],
        cfg: { base: int(p.base) + int(p.extras) - int(p.flaws), flat: int(p.flat), text: 'Imported from the old sheet' } }] });
    }
    return s;
  }
  // The single-sheet keys from before the roster existed (STORE, v1) are imported once by the shell
  // (see migrate() at the bottom) and left in place as a backup.
  function legacySheet() {
    let old = null;
    try { const raw = store.get(STORE); if (raw) old = normalize(JSON.parse(raw)); else { const v1 = store.get('mmcc-sheet-v1'); if (v1) old = migrateV1(JSON.parse(v1)); } } catch (e) {}
    return old && (old.name || R.totals(old).total) ? [old] : [];
  }

  let S = null; // the open character (set by the shell before each render)
  let ui = { tab: 'sheet', advQ: '', advType: 'All', pwQ: '', pwCat: 'All', pwSel: null, open: {}, addOpen: false, hit: { rank: '', def: 'Toughness', pen: '', total: '' }, dyTotal: '' };
  try { Object.assign(ui, JSON.parse(store.get(UISTORE) || '{}')); } catch (e) {}
  // (folds and open rules saved before they were kept for each hero separately can't be told apart: dropped)
  for (const k of ['sheetFold', 'sheetRules']) if (ui[k]) ui[k] = Object.fromEntries(Object.entries(ui[k]).filter(([id]) => id.includes('/')));
  for (const k of ['fxCurve', 'fxMs', 'fxCurveV']) delete ui[k];   // (the reveal's curve and length could once be changed)
  const save = () => SHELL.save();
  const commit = () => SHELL.commit();
  const goHome = () => SHELL.goHome();
  const render = () => SHELL.render();
  const { numIn, textIn, check, stepper, sel } = CORE.widgets(commit);
  const tip = (text, src, cls) => h('span', { class: ((src && src.length > 1) ? 'tip ' : '') + (cls || ''), title: src ? src.map(([l, v]) => `${l} ${sign(v)}`).join('\n') : '' }, text);
  const srcText = (src) => src && src.length > 1 ? src.map(([l, v]) => `${l} ${sign(v)}`).join('\n') : null;
  const big = (v, src, extra) => h('div', { class: 'big' + (srcText(src) ? ' has-src' : ''), title: srcText(src) }, v, extra || null);
  // Hover card for a power-level limit: the total against the cap, then where every point comes from.
  function limitCard(v) {
    const over = v.value > v.max;
    const num = (x) => typeof x === 'number' ? sign(x) : x;
    const rows = [];
    for (const p of v.parts || []) {
      if (p.label) rows.push(h('div', { class: 'lt-row lt-group' }, h('span', {}, p.label), h('span', {}, String(p.value))));
      for (const [l, x] of p.src) rows.push(h('div', { class: 'lt-row' + (p.label ? ' lt-sub' : '') }, h('span', {}, l), h('span', {}, num(x))));
    }
    return [
      h('div', { class: 'lt-head' }, h('span', { class: 'lt-name' }, v.label), h('span', { class: 'lt-total' + (over ? ' over' : '') }, `${v.value}`, h('small', {}, ` / ${v.max}`))),
      h('div', { class: 'lt-cap' + (over ? ' over' : '') }, over ? `${v.value - v.max} over the limit (${v.limitText})` : `Limit ${v.limitText}`),
      rows.length ? h('div', { class: 'lt-rows' }, rows) : null];
  }
  const tipBox = h('div', { class: 'lim-tip', role: 'tooltip', hidden: true });
  document.body.append(tipBox);
  let tipFor = null;
  function showTip(el) {
    if (tipFor === el) return;
    tipFor = el; tipBox.replaceChildren(...limitCard(el._limit).flat().filter(Boolean)); tipBox.hidden = false;
    const r = el.getBoundingClientRect(), b = tipBox.getBoundingClientRect(), pad = 8;
    let top = r.bottom + 6; if (top + b.height > innerHeight - pad) top = Math.max(pad, r.top - b.height - 6);
    const left = Math.min(Math.max(pad, r.left), innerWidth - b.width - pad);
    tipBox.style.top = top + 'px'; tipBox.style.left = left + 'px';
  }
  function hideTip() { tipFor = null; tipBox.hidden = true; }
  document.addEventListener('mouseover', (e) => { const el = e.target.closest && e.target.closest('.has-lim'); el ? showTip(el) : hideTip(); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest && e.target.closest('.has-lim'); el ? showTip(el) : hideTip(); });
  addEventListener('scroll', hideTip, true);
  const pg = (p) => p ? h('span', { class: 'chip page', title: 'Page in the core rulebook' }, 'p.' + p) : null;
  const card = (title, sub, ...kids) => h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', {}, title), sub ? h('span', { class: 'sub' }, sub) : null), kids);

  // ------------------------------------------------------------ text helpers
  // Rules text, always shown in full: the word-for-word text in js/mm/fulltext.js when it has an entry, otherwise
  // the longest explanation the app has (js/mm/text.js), otherwise the data's own description.
  // A homebrew rewrite of a modifier (its desc differs from the book data) wins over the book text.
  const T = (typeof MMTEXT !== 'undefined') ? MMTEXT : { own: {}, gen: {}, effects: {} };
  const FULL = (typeof MMFULL !== 'undefined') ? MMFULL : {};
  const full = (kind, id) => { const t = (FULL[kind] || {})[id]; return typeof t === 'string' && t.trim() ? t.trim() : null; };
  function modText(effId, md) {
    const base = (D.EFFECTS.find((x) => x.id === effId) || {}).mods || [];
    const book = base.find((x) => x.id === md.id) || D.GENERAL_MODS.find((x) => x.id === md.id);
    if (book && book.desc !== md.desc) return md.desc;
    // A general extra or flaw: its own text, then whatever this effect's description says about it.
    const note = full('modifiers', effId + '/' + md.id), gen = D.GENERAL_MODS.some((x) => x.id === md.id) && full('modifiers', md.id);
    if (gen) return note ? `${gen}\n\nWith ${(R.EFF[effId] || {}).name || 'this effect'}: ${note}` : gen;
    return note || T.own[effId + '/' + md.id] || T.gen[md.id] || md.desc;
  }
  // The rules an advantage or effect points to (a maneuver, an action, a table, conditions…), from MMFULL.see,
  // each as a "§ Title · p.N" block followed by its text; richRules boxes each one under its own heading.
  const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function seeAlso(key) { return ((FULL.see || {})[key] || []).map(refText).filter(Boolean).join('\n\n'); }
  // One rule referred to ("rules/grab", "conditions/dazed,stunned", "modifiers/area"), as a "§ Title · p.N" block.
  function refText(ref) {
    {
      const at = ref.indexOf('/'), kind = ref.slice(0, at), id = ref.slice(at + 1);
      if (kind === 'rules') { const x = (FULL.rules || {})[id]; return x ? `§ ${x.title} · p.${x.page}\n\n${x.text}` : null; }
      if (kind === 'conditions') {
        const items = id.split(',').map((c) => full('conditions', c) ? `• ${capFirst(c)}: ${full('conditions', c)}` : null).filter(Boolean);
        return items.length ? `§ Conditions · p.17\n\n${items.join('\n')}` : null;
      }
      if (kind === 'modifiers') {
        const md = D.GENERAL_MODS.find((x) => x.id === id), t = full('modifiers', id);
        return md && t ? `§ ${md.name} (${md.k === 'e' ? 'extra' : 'flaw'}) · p.${md.page}\n\n${t}` : null;
      }
      return null;
    }
  }
  const withSee = (text, key) => { const s = text && seeAlso(key); return s ? `${text}\n\n${s}` : text; };
  const effectText = (id) => withSee(full('effects', id) || T.effects[id] || (R.EFF[id] || {}).desc || '', 'effects/' + id);
  const advText = (a) => withSee(full('advantages', a.id) || a.desc, 'advantages/' + a.id);
  // A skill's rules: the full text when there is one, otherwise what it's for, its main uses and its action.
  function skillText(id) {
    const f = full('skills', id), st = (T.skills || {})[id];
    if (f) return f;
    return st ? `${st.desc}\n\n${st.uses}\n\nAction: ${st.action}.` : '';
  }
  const condText = (id, desc) => full('conditions', id) || desc;
  const abText = (id) => full('abilities', id) || AB_DESC[id];
  const defText = (id) => full('defenses', id) || DEF_DESC[id];
  function modCostText(md, m) {
    const c = R.modCost(md, m) * R.modApps(md, m);
    const s = (c < 0 ? '–' : '+') + Math.abs(c);
    return md.t === 'r' ? `${s}/rank` : `flat ${s}`;
  }
  function modDefText(md) {
    const cs = md.opts ? md.opts.map((o) => o.c) : [md.c];
    const f = (c) => (c < 0 ? '–' : '+') + Math.abs(c);
    const range = cs.length > 1 ? `${f(Math.min(...cs))} to ${f(Math.max(...cs))}` : f(cs[0]);
    return md.t === 'r' ? `${range}/rank` : `flat ${range}${md.max ? '/rank' : ''}`;
  }
  function costLabel(e) {
    if (typeof e.cost === 'number') return `${e.cost}/rank`;
    if (e.cost === 'trait') return 'as trait';
    if (e.cost === 'tier') return `${e.tiers[0].c}–${e.tiers[e.tiers.length - 1].c}/rank`;
    if (e.cost === 'options') return '1–2/rank';
    return 'custom';
  }
  function grantText(a, ranks) {
    const g = a.grants || {}, out = [];
    if (g.closeAttack) out.push(`+${g.closeAttack * ranks} close attacks`);
    if (g.rangedAttack) out.push(`+${g.rangedAttack * ranks} ranged attacks`);
    if (g.initiative) out.push(`+${g.initiative * ranks} initiative`);
    if (g.toughness) out.push(`+${g.toughness * ranks} Toughness`);
    if (a.id === 'grabbing-finesse') out.push('grab with DEX');
    return out.join(', ');
  }

  // ------------------------------------------------------------ factories
  function newEffect(eff, preset) {
    const def = R.EFF[eff];
    const e = { uid: uid(), eff, rank: 1, mods: [], cfg: {}, on: eff !== 'insubstantial' }; // start solid
    if (def.resistChoice) e.cfg.resist = def.resist;
    if (eff === 'affliction') e.cfg.cond = ['dazed', 'stunned', 'incapacitated'];
    if (def.rankFrom || def.costFrom) e.cfg.options = [];
    if (eff === 'custom') e.cfg.base = 1;
    if (preset) {
      Object.assign(e.cfg, JSON.parse(JSON.stringify(preset.cfg || {})));
      if (preset.text) e.cfg.text = preset.text;
      e.mods = (preset.mods || []).map(([id, n, opt, text, to]) => Object.assign({ id, n: n || 1, opt: opt || 0, text: text || '' }, to ? { to } : {}));
      if (preset.rank != null) e.rank = preset.rank;
    }
    return e;
  }
  // New equipment: a ready-made item from the catalog (D.EQUIPMENT), or a blank vehicle or headquarters.
  function equipFromCatalog(t) {
    const p = { uid: uid(), name: t.name, equip: true, effects: (t.effects || []).map((pe) => newEffect(pe.eff, pe)) };
    if (t.vehicle) p.vehicle = JSON.parse(JSON.stringify(t.vehicle));
    if (t.hq) p.hq = JSON.parse(JSON.stringify(t.hq));
    return R.migratePower(p);
  }
  const newGear = (kind) => (kind === 'vehicle' ? { uid: uid(), name: 'Vehicle', equip: true, vehicle: { size: 'L', str: 4, tough: 7, def: 0, features: [] }, effects: [newEffect('speed', { rank: 5 })] }
    : { uid: uid(), name: 'Headquarters', equip: true, hq: { size: 'Small', tough: 6, features: [] }, effects: [] });
  function addEquipment(kind, id) {
    let p;
    if (kind === 'vehicle' || kind === 'hq') p = newGear(kind);
    else { const t = D.EQUIPMENT.find((x) => x.id === id); if (!t) return; p = equipFromCatalog(t); }
    R.migratePower(p);
    S.powers.push(p); ui.pwSel = null; selectNode('power', p.uid); flashNode('power', p.uid);
    commit();
  }
  function addPower(kind, id) {
    if (kind === 'gear') return addEquipment('item', id);
    let p;
    if (kind === 'eff') p = { uid: uid(), name: '', effects: [newEffect(id)] };
    else { const t = D.TEMPLATES.find((x) => x.id === id); p = { uid: uid(), name: t.name, effects: t.effects.map((pe) => newEffect(pe.eff, pe)) }; }
    // The catalog stays open so several powers can be added in a row; the new power flashes in the list.
    S.powers.push(p); ui.pwSel = null; selectNode('power', p.uid); flashNode('power', p.uid);
    commit();
  }

  // ------------------------------------------------------------ render
  let measCtx = { size: -2 }; // what effect measurements are relative to (current size rank, Strength)
  let curWarn = [];            // rule issues for the open character (R.validate), for inline markers

  // ------------------------------------------------------------ rule issues
  // Each issue knows where it lives (tab / power / effect / advantage) so it can be shown in place and
  // the lists can jump straight to it.
  const issuesFor = (pred) => curWarn.filter(pred);
  function goToIssue(w) {
    SHELL.hideInspector();
    if (w.power) MMBENCH.ask();
    if (w.adv != null) ui.advPane = 'mine';
    if (w.tab) ui.tab = w.tab;
    if (w.effect) ui.pwNode = { type: 'effect', id: w.effect }; else if (w.mode) ui.pwNode = { type: 'mode', id: w.mode }; else if (w.power) ui.pwNode = { type: 'power', id: w.power };
    if (w.power) ui.addOpen = false;
    commit();
    const sel = w.effect ? `[data-effect="${w.effect}"]` : w.mode ? `[data-mode="${w.mode}"]` : w.power ? `[data-power="${w.power}"]` : w.adv != null ? `[data-adv="${w.adv}"]` : null;
    const el = sel && document.querySelector(sel);
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('flash-issue'); void el.offsetWidth; el.classList.add('flash-issue'); }
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const issueItem = (w) => h('li', { class: 'lim-item warn issue' },
    h('span', {}, w.text || String(w)),
    w.tab ? h('button', { class: 'linkish small', onclick: () => goToIssue(w) }, w.tab === ui.tab && !w.power && w.adv == null ? 'Show' : 'Fix it →') : null);
  const inlineIssues = (list) => list.length ? h('ul', { class: 'inline-issues' }, list.map((w) => h('li', {}, '⚠ ', w.text.replace(/^[^:]*\([^)]*\):\s*/, '').replace(/^./, (c) => c.toUpperCase())))) : null;
  // The status-bar pill: opens the Issues tab of the inspector (or goes straight to a lone issue).
  function statusClick(bad, warn) {
    if (!bad && warn.length === 1) return goToIssue(warn[0]);
    ui.insTab = 'issues'; SHELL.showInspector(); commit();
  }
  // The open character: the shared desktop frame (js/shell.js) with this system's toolbar, sections,
  // inspector (limits and issues) and status bar around the current tab.
  function renderChar(c) {
    S = c;
    // A minion is shown on its hero's Minions tab: H is whose header and tabs these are, which is the hero's while a
    // minion is open (inMinion), and changes made there are saved to the hero. A minion's budget keeps in step with
    // the advantage or effect it's chosen for, and its rules with its hero's.
    const H = SHELL.rootOf(S), inMinion = H.id !== S.id, rows = curRows = minionRows(H);
    const mine = inMinion ? rows.find((r) => r.kid === S) : null;
    for (const r of rows) if (r.slot && r.kid && r.slot.name !== (r.kid.name || '')) r.slot.rename(r.slot.name = r.kid.name || '');   // (renamed since)
    if (mine && mine.slot) { S.budget = mine.slot.budget; S.bonus = 0; }
    if (inMinion && (S.rules !== H.rules || S.rulesName !== H.rulesName)) { for (const k of ['rules', 'rulesName']) if (H[k] === undefined) delete S[k]; else S[k] = H[k]; }
    const put = (set) => (v) => { set(v); if (inMinion) SHELL.saveOther(H); };
    const asHero = (fn) => () => { if (inMinion) openAt(H.id, 'sheet'); fn(); };
    if (ui.tab === 'minions' && (inMinion || !rows.length)) ui.tab = kidPage();
    const narrow = SHELL.compact(), mode = modeNow();
    ui.mode = mode; if (mode === 'edit' && ui.tab !== 'minions') ui.editTab = ui.tab;
    noteMinions(H, rows, inMinion || ui.tab === 'minions');
    R.setRules(H);
    const hSheet = narrow && mode === 'sheet' ? sheetTabs(H, R.derive(H)) : null;
    const ht = R.totals(H), hBudget = budgetOf(H), hLeft = hBudget - ht.total, hScale = Math.max(hBudget, ht.total, 1);
    R.setRules(S);
    const ctx = { t: R.totals(S), d: R.derive(S), lim: R.checkLimits(S), warn: R.validate(S) };
    measCtx = { size: ctx.d.size, str: ctx.d.ab.STR }; curWarn = ctx.warn;   // (str: for Strength-based Damage's range, R.effRange)
    const views = { sheet: viewSheet, abilities: viewAbilities, skills: viewSkills, advantages: viewAdvantages, powers: viewPowers, bio: viewBio, minions: viewMinions };
    if (!views[ui.tab]) ui.tab = 'sheet';
    const view = views[ui.tab](ctx);
    benchCtx = ctx;
    const { t, lim, warn } = ctx, budget = budgetOf(S), left = budget - t.total, bad = lim.list.length;
    const nIss = bad + warn.length;
    if (ui.insTab !== 'issues') ui.insTab = 'limits';
    // Power level and points: under the name, or in a narrow window, in the panel its button opens.
    const points = h('div', { class: 'tb-hero-row' },
      tbSpin(SHELL.compact() ? 'Power level' : 'PL', 'pl', H.pl, put((v) => { H.pl = Math.max(1, v); H.budget = H.pl * 15; }), 1, 'Power level: sets the limits, and the budget to PL × 15'),
      tbSpin('Budget', 'budget', H.budget, put((v) => H.budget = Math.max(0, v)), 0, 'Character points to spend'),
      // (bonus points earned in play, added to the budget)
      tbSpin('Bonus', 'bonus', H.bonus, put((v) => H.bonus = Math.max(0, v)), 0, 'Bonus character points earned in play, added to the budget'),
      int(H.budget) === int(H.pl) * 15 ? null : h('button', { class: 'tb-note', title: `Set the budget back to PL × 15 (${pts(int(H.pl) * 15)})`, onclick: () => { put(() => H.budget = int(H.pl) * 15)(); commit(); } }, 'reset'));
    return [SHELL.frame({
      brand: 'MMCC', brandTitle: 'Back to your characters',
      // The hero: a big portrait, the name, and power level and budget under it.
      title: h('div', { class: 'tb-hero' }, SHELL.avatar(H),
        h('div', { class: 'tb-hero-txt' },
          textIn('name', H.name, put((v) => H.name = v), { class: 'hero-name' + (H.name.length > 20 ? ' long' : ''), placeholder: 'Hero name', 'aria-label': 'Hero name' }),
          SHELL.compact() ? null : points)),
      back: goHome, backTitle: 'Back to your characters',
      right: [rulesSelect(H, put)],
      actions: [SHELL.tbBtn([SHELL.icon('download'), h('span', {}, 'Export')], () => SHELL.exportChar(H, H.name || 'hero'), 'Save this hero as a .json file', 'tb-export'),
        SHELL.menuBtn(SHELL.icon('more'), () => [
          SHELL.compact() ? ['Export…', () => SHELL.exportChar(H, H.name || 'hero'), 'Save this hero as a .json file'] : null,
          ['Print…', asHero(() => printDialog()), 'Print the character sheet for the table (choose what to include)'],
          ['Copy as text', () => copyText(statText(H, false), 'Stat block'), 'The whole character as a plain-text stat block, to paste anywhere'],
          ['Copy as Markdown', () => copyText(statText(H, true), 'Stat block'), 'The stat block with bold labels, for Discord, forums and notes apps'],
          ['Import a character…', SHELL.importFile, 'Open a character from a .json file'],
          ['New character', () => SHELL.newChar()],
          ['Homebrew rules…', () => BREWUI.open(H.rules)],
          ['Earlier versions…', asHero(() => SHELL.showVersions()), 'Restore this character as it was earlier'],
          ['Text size…', SHELL.showTextSize, 'Make everything larger or smaller (Ctrl + / Ctrl −)'],
          ['Keyboard shortcuts', SHELL.showShortcuts, 'Every shortcut in the app (or press ?)'],
          // (development build only: js/mm/bio-arrange.js)
          ...(BIOARRANGE.on ? [['Arrange Biography tiles…', () => { ui.tab = 'bio'; commit(); BIOARRANGE.start(arrangeHost); }, 'Development: move and resize the Biography tiles']] : [])], 'Print, import, new character, homebrew rules, animation')],
      sw: narrow ? { labels: ['Sheet', 'Edit'], on: mode === 'edit', title: mode === 'edit' ? 'Edit mode: switch to the Sheet' : 'Sheet mode: switch to editing', onToggle: toggleMode } : null,
      nav: modeNav(hSheet, [
        { id: 'sheet', label: 'Sheet', group: '', title: 'The character sheet, for play (Ctrl+1)' },
        { id: 'abilities', label: 'Abilities & Defenses', group: 'Build', count: tabCount(ht.ab + ht.def), color: '--seg-ab', title: 'Ctrl+2' },
        { id: 'skills', label: 'Skills', group: 'Build', count: skillsTabCount(ht), color: '--seg-sk', title: 'Ctrl+3' },
        { id: 'advantages', label: 'Advantages', group: 'Build', count: tabCount(ht.adv), color: '--seg-adv', title: 'Ctrl+4' },
        { id: 'powers', label: 'Powers', group: 'Build', count: tabCount(ht.pw), color: '--seg-pw', title: 'Ctrl+5' },
        { id: 'bio', label: 'Biography', group: '', title: 'Who the hero is: identity, backstory, relationships, complications (Ctrl+6)' },
        // (only for a hero that has, or has had, something that grants one)
        ...(rows.length ? [{ id: 'minions', label: 'Minions', group: '', color: '--seg-mn', title: 'Minions, sidekicks and summoned creatures (Ctrl+7)',
          count: `${rows.filter((r) => r.kid).length} / ${rows.filter((r) => r.kid || !r.barred).length}`,
          cls: Date.now() - flashAt < FLASH_MS ? 'flash' : null, style: Date.now() - flashAt < FLASH_MS ? `--flash-from:-${Date.now() - flashAt}ms` : null }] : [])]),
      key: 'c:' + H.id, tab: inMinion || ui.tab === 'minions' ? 'minions' : pageNow(ctx.d), onTab: inMinion ? (id) => openAt(H.id, pageTab(id)) : goPage,
      strip: inMinion || ui.tab === 'minions' ? minionStrip(H, rows, ctx) : null, mainKey: inMinion ? `mn:${S.id}:${pageNow(ctx.d)}` : null,

      // The character point gauge, under the logo in the middle of the header: spent of budget, the spend split by
      // category (each segment and the tab counts say which), and what's left.
      band: h('div', { class: 'tb-gauge', title: SEGMENTS.map(([k, l]) => `${l}: ${pts(ht[k])}`).join('\n') },
        h('span', { class: 'band-total' + (hLeft < 0 ? ' over' : hLeft === 0 ? ' exact' : '') }, `${ht.total}`, h('small', {}, ` / ${hBudget}`, h('span', { class: 'band-w' }, pts(hBudget).slice(String(hBudget).length)))),
        h('div', { class: 'meter band-meter', role: 'img', 'aria-label': `Spent ${ht.total} of ${hBudget} character points` },
          SEGMENTS.map(([k, l, col]) => ht[k] > 0 ? h('span', { title: `${l} ${pts(ht[k])}`, 'data-anim': 'band:' + k, style: `width:${100 * ht[k] / hScale}%;background:var(${col})` }) : null))),
      // (in a narrow window: what opens the header's settings, and the dice)
      fold: { label: `PL ${int(H.pl)}`, title: 'Change power level, budget, bonus points and rules', heading: 'Power level & points', body: points },
      pageName: narrow ? pageName(ctx.d) : null,
      barTools: ui.tab === 'sheet' ? h('button', { class: 'sb-tool sb-dice', title: 'Dice', 'aria-label': 'Dice', 'aria-expanded': diceOpen ? 'true' : 'false', onclick: () => showDice(!diceOpen) }, d20Icon()) : null,
      main: ui.tab === 'sheet' || ui.tab === 'advantages' || ui.tab === 'powers' ? view : h('div', { class: 'stack' }, view),
      inspector: { tabs: [['limits', 'Limits'], ['issues', nIss ? `⚠ Issues (${nIss})` : 'Issues', nIss ? 'bad' : null]], cur: ui.insTab, onTab: (id) => { ui.insTab = id; commit(); },
        body: ui.insTab === 'issues' ? issuesPanel(ctx) : railLimits(ctx) },
      status: [
        inMinion ? h('span', { class: 'sb-minion' }, kidName(S)) : null,
        h('span', {}, h('b', {}, `${t.total} / ${pts(budget)}`), left > 0 ? ` · ${left} to spend` : left === 0 ? ' · all spent' : h('span', { class: 'over' }, ` · ${-left} over`)),
        h('span', { class: 'sb-sep' }), h('span', {}, `PL ${int(S.pl)}`), h('span', { class: 'sb-sep' }),
        h('button', { class: 'status ' + (bad ? 'bad' : warn.length ? 'warn' : 'ok'), title: bad || warn.length ? 'Show what needs fixing' : 'Within every power level limit', onclick: () => statusClick(bad, warn) },
          bad ? `⚠ ${bad} limit break${bad > 1 ? 's' : ''}${warn.length ? ` · ${warn.length} issue${warn.length > 1 ? 's' : ''}` : ''}` : warn.length ? `⚠ ${warn.length} rule issue${warn.length > 1 ? 's' : ''}` : '✓ Within PL limits'),
        R.brew ? h('span', {}, `Homebrew: ${R.brew.name}`) : R.missingRules ? h('span', { class: 'over' }, `Rules not loaded: ${S.rulesName || S.rules}`) : null],
    })];
  }
  // Which rules this character is built with: the core rules, or one of the homebrew rule sets loaded here.
  function rulesSelect(H, put) {
    const sets = R.ruleSets().slice().sort((a, b) => a.name.localeCompare(b.name));
    const opts = [['', 'Core rules']].concat(sets.map((x) => [x.id, x.name]));
    if (H.rules && !R.ruleSet(H.rules)) opts.push([H.rules, `${H.rulesName || H.rules} (not loaded)`]);
    opts.push(['__manage', 'Manage homebrew rules…']);
    // Drawn as a chip (a book, "Rules" over the rule set's full name, a warning if it isn't loaded here), with the
    // real dropdown laid invisibly over it, so it opens the usual list.
    const missing = !!(H.rules && !R.ruleSet(H.rules)), name = !H.rules ? 'Core rules' : (R.ruleSet(H.rules) || {}).name || H.rulesName || H.rules;
    return h('span', { class: 'tb-rules-pick' + (missing ? ' missing' : '') + (H.rules ? ' has-brew' : ''),
      title: `${name}${missing ? ' (not loaded on this device)' : ''}: the rules this hero is built with. Homebrew rules are kept on this device and never part of the published app.` },
      SHELL.icon(missing ? 'warn' : 'book'),
      h('span', { class: 'tbr-txt' }, h('span', { class: 'tbr-cap' }, missing ? 'Rules · not loaded' : 'Rules'), h('b', { class: 'tbr-name' }, name)),
      SHELL.icon('caret'),
      sel('rules', H.rules || '', opts, put((v) => setCharRules(H, v)), { id: 'tb-rules', class: 'tb-rules', 'aria-label': 'Rules' }));
  }
  function setCharRules(c, v) {
    if (v === '__manage') { setTimeout(() => BREWUI.open(c.rules), 0); return; }
    if (v) { c.rules = v; c.rulesName = (R.ruleSet(v) || {}).name || c.rulesName; } else { delete c.rules; delete c.rulesName; }
  }
  // The compiled rule set a character uses (null: the core rules, or a set that isn't loaded).
  const rulesOf = (c) => R.ruleSet(c && c.rules);
  const damageOf = (c) => { const rs = rulesOf(c); return rs && rs.damage; };
  const rulesName = () => R.brew ? `“${R.brew.name}”` : 'these rules';
  // A note a rule set adds to an effect or modifier.
  const brewNote = (text) => text ? h('div', { class: 'house-note' }, h('span', { class: 'chip house' }, 'homebrew'), ' ', text) : null;
  // A labelled −/value/+ box for the toolbar.
  function tbSpin(label, k, val, set, min, title) {
    const v = int(val), id = 'tb-' + k;
    const step = (d) => { set(Math.max(min, v + d)); commit(); };
    return h('span', { class: 'tb-field', title },
      h('label', { for: id }, label),
      h('span', { class: 'tb-spin' },
        h('button', { type: 'button', 'aria-label': `Decrease ${label}`, disabled: v <= min, onmousedown: CORE.noFocus, onclick: () => step(-1) }, '−'),
        numIn(k, val, set, { id, min, 'aria-label': label }),
        h('button', { type: 'button', 'aria-label': `Increase ${label}`, onmousedown: CORE.noFocus, onclick: () => step(1) }, '+')));
  }
  const TAB_ORDER = ['sheet', 'abilities', 'skills', 'advantages', 'powers', 'bio'];
  const goTab = (id) => { if (id === ui.tab) return; SHELL.switchTab(0, () => { ui.tab = id; ui.editFrom = null; }); };

  // ------------------------------------------------------------ Sheet and Edit modes (narrow windows)
  // In a narrow window, the Sheet would be one very long page, so a switch in the header goes between two modes that
  // share the tab row. In Sheet mode the tabs are the Sheet's parts (ui.shTab; as tab ids, 'sh:' + the part's id);
  // in Edit mode they're the building tabs. ui.tab still says which page it is, 'sheet' for any part of the Sheet,
  // so a wider window shows the same place in its own way. The Minions tab is in both modes (ui.mode says which),
  // and an open minion's own pages follow the mode too.
  const modeNow = () => (ui.tab === 'sheet' ? 'sheet' : ui.tab === 'minions' ? ui.mode || 'sheet' : 'edit');
  // Every tab's symbol in a narrow window, where they take the names' place (so every tab is always in view); the
  // open one's name is over the page. What's in both modes has the same one in each.
  const TAB_ICONS = { cond: 'heart', attacks: 'sword', abilities: 'shield', skills: 'cap', powers: 'bolt', equip: 'toolbox', advantages: 'star', other: 'list', bio: 'idcard', minions: 'people' };
  const tabIcon = (id) => TAB_ICONS[id.replace('sh:', '')];
  // Every part this character's Sheet has: { id, label, color, badge }. (d: its derived stats, under its own rules.)
  function sheetTabs(c, d) {
    const tr = c.track || {}, n = (tr.conds || []).length + (int(tr.bruise) ? 1 : 0) + (int(tr.injuries) ? 1 : 0);
    return [
      // (how many things are in effect, as they're out of sight on the other tabs)
      { id: 'cond', label: 'Condition', badge: n ? { n, label: 'in effect' } : null },
      { id: 'attacks', label: 'Attacks' },
      { id: 'abilities', label: 'Abilities & Defenses', color: '--seg-ab' },
      { id: 'skills', label: 'Skills', color: '--seg-sk' },
      { id: 'powers', label: 'Powers', color: '--seg-pw' },
      c.powers.some((p) => p.equip) ? { id: 'equip', label: 'Equipment' } : null,
      { id: 'advantages', label: 'Advantages', color: '--seg-adv' },
      sheetMisc(d).length || brewCard(d) ? { id: 'other', label: 'Other' } : null].filter(Boolean);
  }
  const sheetPart = (d) => (sheetTabs(S, d).some((x) => x.id === ui.shTab) ? ui.shTab : 'cond');
  // The open page, as a tab id; going to one; and what one is as a ui.tab (setting the part of the Sheet it is).
  const pageNow = (d) => (SHELL.compact() && ui.tab === 'sheet' ? 'sh:' + sheetPart(d) : ui.tab);
  const pageTab = (id) => { if (!id.startsWith('sh:')) return id; ui.shTab = id.slice(3); return 'sheet'; };
  const goPage = (id) => { if (id.startsWith('sh:')) SHELL.switchTab(0, () => { ui.tab = pageTab(id); }); else goTab(id); };
  // The tab row: all the tabs, or in a narrow window, the mode's. hSheet: the Sheet's parts, in Sheet mode.
  function modeNav(hSheet, all) {
    if (!SHELL.compact()) return all;
    const tabs = hSheet ? hSheet.map((x) => Object.assign({}, x, { id: 'sh:' + x.id })).concat(all.filter((n) => n.id === 'minions')) : all.filter((n) => n.id !== 'sheet');
    return tabs.map((n) => Object.assign({}, n, { icon: tabIcon(n.id) }));
  }
  // The open page's name, and an open minion's pages as tabs.
  const pageName = (d) => (ui.tab === 'minions' ? 'Minions' : ui.tab === 'sheet' ? sheetTabs(S, d).find((x) => x.id === sheetPart(d)).label : (MINION_PAGES.find(([id]) => id === ui.tab) || [])[1]);
  function minionPages(d) {
    if (!SHELL.compact()) return MINION_PAGES.map(([id, label]) => ({ id, label }));
    const COLORS = { abilities: '--seg-ab', skills: '--seg-sk', advantages: '--seg-adv', powers: '--seg-pw' };
    const list = modeNow() === 'sheet' ? sheetTabs(S, d).map((x) => Object.assign({}, x, { id: 'sh:' + x.id })) : MINION_PAGES.slice(1).map(([id, label]) => ({ id, label, color: COLORS[id] }));
    return list.map((x) => Object.assign(x, { icon: tabIcon(x.id) }));
  }
  // Where a minion opens: in a narrow window's Edit mode, the tab last used there; otherwise its Sheet.
  const kidPage = () => (SHELL.compact() && ui.mode === 'edit' ? ui.editTab || 'abilities' : 'sheet');
  // To the other mode: to the same thing there, if it has it, or else the tab last used there. Coming straight back
  // from Edit (ui.editFrom: the tab the switch went to, until another's chosen) is always to where you were, which
  // needn't be what matches: from Condition, say, or from Equipment, which is built on the Powers tab.
  const EDIT_OF = { abilities: 'abilities', skills: 'skills', powers: 'powers', equip: 'powers', advantages: 'advantages' };
  function toggleMode() {
    const to = modeNow() === 'sheet' ? 'edit' : 'sheet';
    SHELL.switchTab(0, () => {
      ui.mode = to;
      if (ui.tab === 'minions') return;
      if (to === 'edit') ui.tab = ui.editFrom = EDIT_OF[sheetPart(R.derive(S))] || ui.editTab || 'abilities';
      else {
        if (ui.editFrom !== ui.tab && EDIT_OF[ui.tab]) ui.shTab = ui.tab;
        ui.tab = 'sheet'; ui.editFrom = null;
      }
    });
  }

  // ------------------------------------------------------------ home (character list card)
  function homeCard(c) {
    const t = R.totals(c), lim = R.checkLimits(c);
    const budget = budgetOf(c), scale = Math.max(budget, t.total, 1), bad = lim.list.length;
    return {
      meta: [`PL ${int(c.pl)}`, c.rules ? ` · ${(rulesOf(c) || {}).name || c.rulesName || 'homebrew'}` : ''],
      // Only a power level limit break earns a badge on the card; a hero within the limits shows nothing.
      status: bad ? h('span', { class: 'status small bad' }, `⚠ ${bad} limit break${bad > 1 ? 's' : ''}`) : null,
      body: [
        h('div', { class: 'char-pp' + (t.total > budget ? ' over' : '') }, h('b', {}, `${t.total} / ${pts(budget)}`)),
        h('div', { class: 'meter' }, SEGMENTS.map(([k, l, col]) => t[k] > 0 ? h('span', { title: `${l} ${pts(t[k])}`, style: `width:${100 * t[k] / scale}%;background:var(${col})` }) : null))],
    };
  }

  // ------------------------------------------------------------ rail (build tabs)
  function limitItems(lim) {
    return lim.list.map((v) => h('li', { class: 'lim-item', limit: v }, h('b', {}, v.label), `${v.detail} — limit ${v.limitText}`,
      h('div', { class: 'when' }, v.when.length ? `Only while ${v.when.join(' + ')} ${v.when.length > 1 ? 'are' : 'is'} active.` : 'Always, even with switchable powers off.')));
  }
  // A limit row: label, value / max, a bar split into its parts, and how much room is left.
  // parts: [{ label, value, cls }]; the marker shows where the limit sits when the total runs over it.
  function limRow(v, parts, sub) {
    const total = v.value, max = v.max, scale = Math.max(max, total, 1), room = max - total;
    const state = room < 0 ? 'is-over' : room <= 1 ? 'is-near' : 'is-ok';
    return h('div', { class: 'lrow ' + state, limit: v },
      h('div', { class: 'lrow-top' }, h('span', { class: 'lrow-l' }, v.label),
        h('span', { class: 'room' }, room < 0 ? `${-room} over` : room === 0 ? 'at limit' : `${room} spare`),
        h('span', { class: 'lrow-v' }, h('b', {}, total), ` / ${max}`)),
      h('div', { class: 'lbar' }, parts.map((pt, i) => pt.value > 0 ? h('span', { class: 'seg ' + (pt.cls || ''), 'data-anim': `lim:${v.key}:${i}`, style: `width:${100 * pt.value / scale}%`, title: `${pt.label} ${pt.value}` }) : null),
        total > max ? h('i', { class: 'cap', style: `left:${100 * max / scale}%` }) : null),
      // (a gauge of two parts names each at its own end: the first part's on the left, the second's on the right)
      sub === false ? null : Array.isArray(sub) ? h('div', { class: 'lrow-sub ends' }, h('span', {}, sub[0]), h('span', {}, sub[1]))
        : h('div', { class: 'lrow-sub' }, sub || parts.map((pt) => `${pt.label} ${pt.text != null ? pt.text : pt.value}`).join(' + ')));
  }
  function railSection(title, note, kids) {
    if (!kids || (Array.isArray(kids) && !kids.filter(Boolean).length)) return null;
    return h('div', { class: 'rsec' }, h('div', { class: 'rsec-head' }, h('h3', {}, title), note ? h('span', { class: 'faint small' }, note) : null), kids);
  }
  function railLimits({ lim, warn, d }) {
    const pl = int(S.pl), viol = R.violations(S, d);
    const n = (x) => (typeof x === 'number' ? x : 0);
    // defenses
    const defRows = viol.filter((v) => v.group === 'defense').map((v) => {
      const [a, b] = v.parts;
      return limRow(v, [{ label: a.label, value: Math.max(0, n(a.value)), cls: 'tc tr-' + a.label }, { label: b.label, value: Math.max(0, n(b.value)), cls: 'tc tr-' + b.label }],
        [`${a.label} ${a.value == null ? '—' : a.value}`, `${b.label} ${b.value == null ? '—' : b.value}`]);
    });
    // attacks & effects
    const atkRows = viol.filter((v) => v.group === 'attack').map((v) => {
      const a = d.attacks.find((x) => 'atk:' + x.key === v.key);
      const dc = a.dc != null ? ` · DC ${a.dc}` : '';
      // (the attack and the effect named in the colours of their parts of the bar, as the defenses are)
      const effL = h('span', { class: 'tr lr-eff' }, a.effect);
      if (!a.check) return limRow(v, [{ label: a.effect, value: Math.max(0, a.rank), cls: 'eff' }],
        h('span', {}, effL, ` ${a.rank}${dc} · ${a.area ? 'area' : 'perception'}, no attack roll`));
      return limRow(v, [{ label: 'Attack', value: Math.max(0, a.attack), cls: 'atk' }, { label: a.effect, value: Math.max(0, a.rank), cls: 'eff' }],
        [[h('span', { class: 'tr lr-atk' }, 'Attack'), ` ${sign(a.attack)}`], [effL, ` ${a.rank}${dc}`]]);
    });
    const blocked = d.attacks.filter((a) => a.blocked).map((a) => h('div', { class: 'small muted' }, `${a.name}: can’t attack while ${a.blocked} is active.`));
    // skills: every trained skill, plus untrained ones close to the cap
    const skillRows = viol.filter((v) => v.group === 'skill').filter((v) => {
      const sk = d.skills.find((x) => 'skill:' + x.label === v.key);
      return (sk && sk.ranks > 0) || v.value >= v.max - 2;
    }).sort((x, y) => (y.value - y.max) - (x.value - x.max)).map((v) => {
      const sk = d.skills.concat(d.untrained).find((x) => 'skill:' + x.label === v.key) || {};
      const abv = d.ab[sk.ab];
      return limRow(v, [{ label: 'Bonus', value: Math.max(0, v.value), cls: 'sk' }],
        `${sk.ab} ${abv == null ? '—' : sign(abv)}${sk.ranks ? ` + ${sk.ranks} rank${sk.ranks > 1 ? 's' : ''}` : ' (untrained)'}${sk.bonus ? ` ${sign(sk.bonus)} from advantages/powers` : ''}`);
    });
    return h('div', { class: 'rail-limits', id: 'limits' },
      railSection('Defenses', `pairs ≤ 2 × PL = ${2 * pl}`, defRows),
      railSection('Attacks & effects', `attack + rank ≤ ${2 * pl}`, [atkRows, blocked]),
      railSection('Skills', `bonus ≤ PL + 10 = ${pl + 10}`, skillRows.length ? skillRows : h('p', { class: 'small muted', style: 'margin:0' }, 'No trained skills yet.')));
  }
  // Inspector: everything that needs fixing — power level limit breaks first, then rule issues.
  function issuesPanel({ lim, warn }) {
    if (!lim.list.length && !warn.length) return h('div', { class: 'ok-banner' }, '✓ Nothing to fix: within every limit, in every combination of active powers.');
    return h('div', { class: 'issues-panel', id: 'attention' },
      lim.list.length ? railSection('Limit breaks', `PL ${int(S.pl)}`, h('ul', { class: 'lim-list' }, limitItems(lim))) : null,
      warn.length ? railSection(`Rule issue${warn.length > 1 ? 's' : ''}`, 'things to fix or check', h('ul', { class: 'lim-list' }, warn.map(issueItem))) : null);
  }

  // ------------------------------------------------------------ defense groups
  const DEF_INFO = {
    Dodge: { kind: 'active', vs: 'Ranged & area attacks' },
    Parry: { kind: 'active', vs: 'Close attacks' },
    Fortitude: { kind: 'res', vs: 'Health — poison, disease, Afflictions' },
    Toughness: { kind: 'res', vs: 'Damage' },
    Will: { kind: 'res', vs: 'Mental effects' },
  };

  // ------------------------------------------------------------ SHEET VIEW (read-only, book style)
  function defenseBase(df, d) { return S.absent[df.ab] && df.id !== 'Toughness' ? null : (d.ab[df.ab] == null ? 0 : d.ab[df.ab]); }
  function immuneTo(opt) { return S.powers.some((p) => p.effects.some((e) => e.eff === 'immunity' && (e.cfg.options || []).some((o) => o.id === opt) && R.uiActive(p, e))); }
  // ------------------------------------------------------------ injury tracker (homebrew)
  // A rule set with a damage track (js/mm/homebrew.js) replaces the core damage conditions with injuries: each
  // degree of failure is an injury, and the set's chart says what status a hit leaves you in.
  const degFail = (dc, roll) => roll >= dc ? 0 : Math.floor((dc - roll) / 5) + 1;
  const degSucc = (dc, roll) => roll < dc ? 0 : Math.floor((roll - dc) / 5) + 1;
  const d20 = () => 1 + Math.floor(Math.random() * 20);
  function trackState(c, dm) {
    const cond = dm.byId[c.track.cond] ? c.track.cond : 'ok', sev = dm.sev(cond);
    return { cond, sev: sev === 'ok' ? 'ok' : sev === 'ko' ? 'ko' : 'bad' };
  }
  const fillNote = (text, tr) => String(text || '').replace(/\{injuries\s*([+-])\s*(\d+)\}/g, (m, op, n) => String(tr.injuries + (op === '+' ? 1 : -1) * int(n))).replace(/\{injuries\}/g, String(tr.injuries));
  // What a hit or check did goes into the dice log (Ctrl+Z undoes the change it made, like any other change).
  // A roll made by clicking spins for a moment first (rollThen); a total typed in by hand applies at once.
  const rollMath = (die, bonus, total) => die == null ? `rolled ${total}` : `d20 ${die} ${bonus < 0 ? '–' : '+'} ${Math.abs(bonus)}`;
  const degText = (n, what) => `${n} ${what}${n > 1 ? 's' : ''}`;
  function takeHit(d, useDie, dm) {
    const hit = ui.hit;
    if (!useDie && hit.total === '') return;
    const rank = hit.rank === '' ? int(S.pl) : int(hit.rank), dc = 15 + rank, def = hit.def, pen = int(hit.pen), typed = int(hit.total);
    const bonus = typeof d.defs[def] === 'number' ? d.defs[def] : 0;
    const imp = d.imperv[def] || 0, eff = Math.max(0, imp - pen);
    hit.total = '';
    // Impervious: nothing to roll.
    if (imp && rank <= eff) { addEntry({ label: `${def} vs damage ${rank}`, note: `Impervious ${imp}${pen ? `, Penetrating ${pen}` : ''}`, verdict: [true, 'No effect'] }); commit(); return; }
    rollThen(useDie, `${def} vs damage ${rank}`, (die) => {
      const tr = S.track, total = die == null ? typed : die + bonus;
      const deg = degFail(dc, total), nc = dm.statusFor(deg), cur = trackState(S, dm).cond, worse = dm.rank(nc) > dm.rank(cur);
      tr.injuries += deg;
      if (worse) tr.cond = nc;
      commit();
      return { die, bonus, total, math: `${rollMath(die, bonus, total)} vs DC ${dc}`,
        note: `${deg ? `failed by ${degText(deg, 'degree')}, +${deg} injur${deg > 1 ? 'ies' : 'y'}` : 'no injuries'}${worse ? ` · ${dm.label(nc)}` : ''}`, verdict: deg ? [false, 'Fail'] : [true, 'Pass'] };
    });
  }
  function dyingCheck(d, useDie, dm) {
    if (!useDie && ui.dyTotal === '') return;
    const dy = dm.dying, typed = int(ui.dyTotal);
    const bonus = typeof d.defs.Fortitude === 'number' ? d.defs.Fortitude : 0;
    ui.dyTotal = '';
    rollThen(useDie, `${dm.label(dy.status)} check (Fortitude)`, (die) => {
      const tr = S.track, dc = tr.injuries + dy.dcBase, total = die == null ? typed : die + bonus;
      const f = degFail(dc, total), s_ = degSucc(dc, total);
      const dies = f >= dy.dieAt, stable = s_ >= dy.stableAt, still = dm.label(dy.status).toLowerCase();
      let out;
      if (dies) out = `failed by ${degText(f, 'degree')} → ${dy.deadStatus ? dm.label(dy.deadStatus).toLowerCase() : 'dies'}`;
      else if (f) out = `failed by ${degText(f, 'degree')} → +${f} injur${f > 1 ? 'ies' : 'y'}, still ${still}`;
      else if (stable) out = `${degText(s_, 'degree')} of success → stabilized`;
      else out = `success, still ${still}`;
      tr.injuries += f;
      if (dies && dy.deadStatus) tr.cond = dy.deadStatus; else if (stable) tr.cond = dy.stableStatus || 'ok';
      commit();
      return { die, bonus, total, math: `${rollMath(die, bonus, total)} vs DC ${dc}`, note: out, verdict: f ? [false, 'Fail'] : [true, 'Pass'] };
    });
  }
  // The condition panel, for the core rules and homebrew damage tracks alike, built for a ~300px column: where you stand
  // (damage penalty, or injuries and status), a dying check when it applies, taking a hit, the condition
  // toggles, and the log.
  function conditionPanel(d) {
    const tr = S.track, hit = ui.hit, rank = hit.rank === '' ? int(S.pl) : int(hit.rank), dm = damageOf(S), house = !!dm;
    const rawIn = (k, val, set, attrs) => h('input', Object.assign({ type: 'number', inputmode: 'numeric', 'data-k': k, value: val, oninput: (e) => set(e.target.value) }, attrs || {}));
    const tough = typeof d.defs.Toughness === 'number' ? d.defs.Toughness : 0, now = tough - int(tr.bruise);
    const st = house ? trackState(S, dm) : null, hurt = house ? tr.injuries || st.cond !== 'ok' || (tr.conds || []).length : int(tr.bruise) || (tr.conds || []).length;
    const doHit = (die) => house ? takeHit(d, die, dm) : bookHit(d, die);
    const sub = house ? dm.label(st.cond) : null;
    const stNote = house && st.cond !== 'ok' && dm.byId[st.cond].note ? fillNote(dm.byId[st.cond].note, tr) : '';
    const dying = house && dm.dying && st.cond === dm.dying.status;
    const defOpts = ['Toughness', 'Fortitude', 'Will'].map((x) => [x, `${x} ${typeof d.defs[x] === 'number' ? sign(d.defs[x]) : '—'}${d.imperv[x] ? ` · Imp ${d.imperv[x]}` : ''}`]);
    const state = house
      ? h('div', { class: 'cp-state sev-' + st.sev },
        h('div', { class: 'cp-k' }, 'Injuries'), stepper('trk-inj', tr.injuries, (v) => { tr.injuries = v; }, 0, null, 'injuries'),
        h('div', { class: 'cp-k' }, 'Status'), sel('trk-cond', st.cond, dm.order.map((id) => [id, dm.label(id)]), (v) => { addEntry({ label: `Status set to ${dm.label(v)}` }); tr.cond = v; }, { 'aria-label': 'Set status', title: 'Set the status by hand' }))
      : h('div', { class: 'cp-state sev-' + (int(tr.bruise) ? 'ko' : 'ok') },
        h('div', { class: 'cp-k', title: 'Each failed Toughness check against damage gives –1 to later ones until you recover (p.24).' }, 'Damage penalty'), stepper('trk-bruise', int(tr.bruise), (v) => tr.bruise = v, 0, null, 'damage penalty'),
        h('div', { class: 'cp-k' }, 'Toughness checks'), h('b', { class: int(tr.bruise) ? 'over' : '' }, sign(now)));
    return h('section', { class: 'card cpanel no-print', id: 'tracker' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Condition'), sub ? h('span', { class: 'sub' + (hurt ? ' over' : '') }, sub) : null),
      state,
      dying ? h('div', { class: 'cp-box dying' },
        h('div', { class: 'cp-t' }, h('b', {}, `${dm.label(dm.dying.status)} check`), h('span', { class: 'muted small' }, `Fortitude ${typeof d.defs.Fortitude === 'number' ? sign(d.defs.Fortitude) : '—'} vs DC ${tr.injuries + dm.dying.dcBase}`)),
        h('div', { class: 'cp-roll' }, h('button', { class: 'btn small primary cp-dice', onclick: () => dyingCheck(d, true, dm) }, d20Icon(), 'Roll'), h('span', { class: 'muted small' }, 'or'),
          rawIn('trk-dy', ui.dyTotal, (v) => ui.dyTotal = v, { placeholder: 'total', 'aria-label': 'Check total', onkeydown: (e) => { if (e.key === 'Enter') dyingCheck(d, false, dm); } }),
          h('button', { class: 'btn small', onclick: () => dyingCheck(d, false, dm) }, 'Apply'))) : null,
      h('div', { class: 'cp-box' },
        h('div', { class: 'cp-t' }, h('b', {}, 'Take a hit'), h('span', { class: 'muted small' }, house ? `DC ${15 + rank}` : `Toughness ${sign(now)} vs DC ${15 + rank}`)),
        h('div', { class: 'cp-fields' },
          h('label', {}, h('span', {}, 'Damage'), rawIn('trk-rank', hit.rank, (v) => hit.rank = v, { placeholder: String(int(S.pl)), 'aria-label': 'Damage rank' })),
          house ? h('label', {}, h('span', {}, 'Against'), sel('trk-def', hit.def, defOpts, (v) => hit.def = v)) : null,
          house ? h('label', { title: 'The attacker’s Penetrating rank, which lowers your Impervious for this hit' }, h('span', {}, 'Pen.'), rawIn('trk-pen', hit.pen, (v) => hit.pen = v, { placeholder: '0', 'aria-label': 'Attacker Penetrating rank' })) : null),
        h('div', { class: 'cp-roll' },
          h('button', { class: 'btn small primary cp-dice', onclick: () => doHit(true) }, d20Icon(), 'Roll'), h('span', { class: 'muted small' }, 'or'),
          rawIn('trk-total', hit.total, (v) => hit.total = v, { placeholder: 'total', 'aria-label': 'Resistance check total', onkeydown: (e) => { if (e.key === 'Enter') doHit(false); } }),
          h('button', { class: 'btn small', onclick: () => doHit(false) }, 'Apply'))),
      h('div', { class: 'cp-conds' }, h('div', { class: 'cp-k' }, house ? 'Other conditions' : 'Conditions'), condToggles()),
      conditionRules(tr, dm, st, stNote, dying),
      h('div', { class: 'cp-btns' }, h('span', { class: 'grow' }),
        house ? h('button', { class: 'btn small', disabled: !tr.injuries && tr.cond === 'ok' && !(tr.conds || []).length, title: 'Clear injuries, status and every condition', onclick: () => { tr.injuries = 0; tr.cond = 'ok'; tr.conds = []; commit(); } }, 'Heal fully')
          : h('button', { class: 'btn small', disabled: !hurt, title: 'Clear the damage penalty and every condition', onclick: () => { tr.bruise = 0; tr.conds = []; commit(); } }, 'Recover fully')));
  }
  // What the hero's current conditions mean, written out: the injury status (homebrew), the damage penalty, and
  // every condition switched on.
  function conditionRules(tr, dm, st, stNote, dying) {
    const items = [];
    const item = (name, text, cls) => items.push(h('div', { class: 'cr-item' + (cls ? ' ' + cls : '') }, h('b', {}, name), h('span', {}, text)));
    if (dm && st.cond !== 'ok') {
      item(dm.label(st.cond), [stNote, dying && dm.dying.note ? dm.dying.note : ''].filter(Boolean).join(' ') || `${tr.injuries} injur${tr.injuries === 1 ? 'y' : 'ies'}.`, 'sev-' + st.sev);
    }
    if (!dm && int(tr.bruise)) item(`Damage penalty –${int(tr.bruise)}`, `–${int(tr.bruise)} on Toughness checks against damage, until you recover (p.24).`);
    for (const [id, l, desc] of CONDITIONS) if ((tr.conds || []).includes(id)) item(l, condText(id, desc));
    return h('div', { class: 'cp-rules' },
      h('div', { class: 'cp-k' }, 'In effect'),
      items.length ? h('div', { class: 'cr-list' }, items) : h('div', { class: 'faint small' }, 'No conditions in effect.'));
  }

  // The Sheet's homebrew card: the rule set's speed table for this hero's movement, its damage chart, and its notes.
  function brewCard(d) {
    const rs = R.brew; if (!rs) return null;
    const speeds = rs.speed ? d.moves.filter((m) => m.speed && m.table) : [];
    const dm = rs.damage, fmt = (n) => n == null ? '—' : n.toLocaleString();
    const max = rs.speed && rs.speed.maxRank;
    const parts = [
      speeds.length ? [h('h3', { style: 'margin-top:0' }, 'Speed'),
        h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Mode'), h('th', { class: 'n' }, 'Rank'), h('th', { class: 'n' }, 'Battle ft/turn'), h('th', { class: 'n' }, 'Max ft/turn'), h('th', { class: 'n' }, 'Max mph'))),
          h('tbody', {}, speeds.map((m) => h('tr', {},
            h('td', {}, m.mode, h('div', { class: 'muted small' }, `${m.src}${m.table.label ? ' · ' + m.table.label : ''}`)),
            h('td', { class: 'n' + (max != null && m.rank > max ? ' over' : '') }, m.rank),
            h('td', { class: 'n' }, fmt(m.table.battle)), h('td', { class: 'n' }, fmt(m.table.max)),
            h('td', { class: 'n' }, m.table.mph == null ? '—' : `${fmt(m.table.mph)}${m.table.mphX != null ? ` (${fmt(m.table.mphX)} all-out)` : ''}`)))))),
        rs.speed.note ? h('p', { class: 'small muted', style: 'margin:6px 0 0' }, rs.speed.note) : null] : null,
      dm && dm.chart.length ? h('details', { class: 'house-damage', open: ui.dmgOpen ? true : null, ontoggle: (e) => { ui.dmgOpen = e.target.open; save(); } },
        h('summary', {}, h('h3', {}, 'Damage & injuries')),
        dm.note ? h('p', { class: 'small', style: 'margin:0 0 8px' }, dm.note) : null,
        h('table', { class: 'dmg-chart' }, h('thead', {}, h('tr', {}, h('th', { class: 'n' }, 'Degrees failed'), h('th', {}, 'Result'))),
          h('tbody', {}, dm.chart.map((r) => { const sv = r.status ? dm.sev(r.status) : 'ok'; return h('tr', { class: sv !== 'ok' ? 'sev-' + sv : null }, h('td', { class: 'n' }, r.deg), h('td', {}, r.result || (r.status ? dm.label(r.status) : ''))); }))),
        dm.dying && dm.dying.note ? h('p', { class: 'small muted', style: 'margin:6px 0 0' }, dm.dying.note) : null) : null,
      rs.notes.map((n) => h('details', { class: 'house-damage brew-note' }, h('summary', {}, h('h3', {}, n.title || 'Note')), h('p', { class: 'small brew-text' }, n.text)))];
    if (!parts.flat(Infinity).filter(Boolean).length) return null;
    return card(rs.name, 'homebrew rules', parts);
  }
  // ------------------------------------------------------------ dice
  // Every rollable number on the Sheet rolls d20 + that number when clicked (hovering one lights it up and shows a
  // d20 at its corner). The dice panel sits at the foot of the inspector while the Sheet is open: a d20 spins in it
  // while a roll is in the air, then the result lands at the top of the log, which keeps every roll and hit
  // (newest first). It also has a plain d20 to roll and the sound switch. The panel is one element kept across
  // re-renders: afterRender puts it back into the new inspector (placeDice).
  const D20_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">' +
    '<path stroke-width="2" d="M12 1.8 20.8 6.9v10.2L12 22.2 3.2 17.1V6.9z"/>' +
    '<path stroke-width="1.3" d="M12 7.6l4.6 8H7.4zM12 1.8v5.8M3.2 6.9 12 7.6l8.8-.7M3.2 17.1l4.2-1.5L12 22.2l4.6-6.6 4.2 1.5M7.4 15.6 3.2 6.9M16.6 15.6l4.2-8.7"/></svg>';
  const SPEAKER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9h4l5-4v14l-5-4H4z"/>';
  const SOUND_ON = SPEAKER + '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>', SOUND_OFF = SPEAKER + '<path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>';
  // Equipment in the Powers tab's outline (and its add buttons): an item, a vehicle or a
  // headquarters, drawn as line icons in the style of the app's others (the emoji they used to be don't match the rest).
  const EQ_SVG = {
    item: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    vehicle: '<path d="M3.5 16.5V13l2.2-5.2A1.5 1.5 0 0 1 7.1 7h9.8a1.5 1.5 0 0 1 1.4.8l2.2 5.2v3.5z"/><path d="M3.5 13h17"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
    hq: '<path d="M4 20.5V9l8-5.5L20 9v11.5"/><path d="M2.5 20.5h19M9.5 20.5v-5.5h5v5.5"/>',
  };
  const eqIcon = (kind, cls) => { const el = h('span', { class: 'eq-ico' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + EQ_SVG[kind] + '</svg>'; return el; };
  const d20Icon = (cls) => { const el = h('span', { class: 'd20' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' }); el.innerHTML = D20_SVG; return el; };
  const SOUND_KEY = 'mmcc-dice-sound', SPIN_MS = 750, LOG_MAX = 100;
  let soundOn = store.get(SOUND_KEY) !== 'off';
  const logs = {};   // character id → that character's log, newest first (kept while the app is open)
  let rolls = [];    // the open character's log

  const diceLog = h('div', { class: 'dice-log', 'aria-live': 'polite' });
  const soundBtn = h('button', { type: 'button', class: 'icon dice-sound', onclick: () => { soundOn = !soundOn; store.set(SOUND_KEY, soundOn ? 'on' : 'off'); drawSound(); } });
  const clearBtn = h('button', { type: 'button', class: 'linkish small', title: 'Clear the log', onclick: () => { rolls.splice(0, rolls.length); drawDice(); } }, 'Clear');
  const modIn = h('input', { type: 'number', inputmode: 'numeric', class: 'dice-mod', placeholder: '+0', 'aria-label': 'Modifier for the d20', title: 'Added to the d20',
    onkeydown: (e) => { if (e.key === 'Enter') freeRoll(); } });
  const freeRoll = () => { const m = int(modIn.value); rollD20(m ? `d20 ${sign(m)}` : 'd20', m, 'free'); };
  const dicePanel = h('section', { class: 'dice-panel no-print', 'aria-label': 'Dice' },
    h('div', { class: 'dice-head' }, h('h3', {}, 'Dice'), h('span', { class: 'grow' }), clearBtn, soundBtn,
      h('button', { type: 'button', class: 'icon dice-close narrow-only', title: 'Close', 'aria-label': 'Close the dice', onclick: () => showDice(false) }, '×')),
    // the log, then (like a chat's message box) the free roll underneath it
    diceLog,
    h('div', { class: 'dice-free' },
      h('button', { type: 'button', class: 'btn small dice-roll', title: 'Roll a d20, plus the modifier beside it', onclick: freeRoll }, d20Icon(), 'Roll d20'),
      h('span', { class: 'muted' }, '+'), modIn));
  function drawSound() {
    soundBtn.innerHTML = soundOn ? SOUND_ON : SOUND_OFF;
    soundBtn.title = soundOn ? 'Dice sound on: click to mute' : 'Dice sound off: click to turn it on';
    soundBtn.setAttribute('aria-label', soundBtn.title); soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
  }
  drawSound();
  if (soundOn) setTimeout(() => { if (!diceClip) { diceClip = new Audio(DICE_SOUND); diceClip.preload = 'auto'; } }, 0);
  function entryEl(r, i) {
    const cls = 'roll' + (i === 0 ? ' latest' : '');
    if (r.pending) {
      // The spin carries on from where it was, however often the log is redrawn.
      const spin = d20Icon('spin'); spin.style.animationDelay = `-${Date.now() - r.t}ms`;
      return h('div', { class: cls + ' pending' }, h('div', { class: 'roll-top' }, h('span', { class: 'roll-l' }, r.label), spin));
    }
    const v = r.verdict;
    return h('div', { class: cls + (Date.now() - r.t < 400 ? ' new' : '') },
      h('div', { class: 'roll-top' }, h('span', { class: 'roll-l' }, r.label),
        v ? h('span', { class: 'verdict ' + (v[0] ? 'pass' : 'fail') }, v[1]) : null,
        r.total != null ? h('span', { class: 'roll-total' }, r.total) : null),
      r.math || r.note ? h('div', { class: 'roll-math' }, [r.math, r.note].filter(Boolean).join(' · ')) : null);
  }
  function drawDice() {
    clearBtn.disabled = !rolls.length;
    // Like a chat: oldest at the top, the newest at the bottom (rolls[0] is the newest), kept in view.
    diceLog.replaceChildren(...(rolls.length ? rolls.map(entryEl).reverse() : [h('p', { class: 'faint small dice-empty' }, 'No rolls yet.')]));
    diceLog.scrollTop = diceLog.scrollHeight;
  }
  // The panel belongs in the inspector while the Sheet is open. In a narrow window, where the inspector isn't always
  // showing, it sits over the foot of the page instead: each roll opens it, and so does the status bar's dice button.
  let diceOpen = false;
  function showDice(open) {
    diceOpen = open;
    dicePanel.classList.toggle('open', open);
    const b = document.querySelector('#app .sb-dice'); if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) diceLog.scrollTop = diceLog.scrollHeight;
  }
  function placeDice() {
    const box = ui.tab === 'sheet' && document.querySelector(SHELL.compact() ? '#app .app' : '#app .app-insp');
    if (!box) { dicePanel.remove(); return; }
    box.append(dicePanel);
    if (rolls.some((r) => r.pending)) drawDice();   // re-inserting restarts animations; put the spin back where it was
  }
  function addEntry(e) {
    e.t = Date.now(); rolls.unshift(e);
    if (SHELL.compact()) showDice(true);
    if (rolls.length > LOG_MAX) rolls.length = LOG_MAX;
    drawDice();
    return e;
  }
  // Roll with a moment's suspense: a spinning d20 in the log for SPIN_MS, then fn(die) works out (and applies) the
  // result. Without a die (a total typed in by hand) fn runs straight away. If another character is opened while
  // the die spins, the roll is dropped rather than applied to the wrong hero.
  function rollThen(useDie, label, fn) {
    if (!useDie) { addEntry(Object.assign({ label }, fn(null))); return; }
    const c = S, log = rolls, e = addEntry({ label, pending: true });
    playDice();
    setTimeout(() => {
      if (S !== c) { const i = log.indexOf(e); if (i >= 0) log.splice(i, 1); drawDice(); return; }
      Object.assign(e, fn(d20()), { pending: false, t: Date.now() });
      drawDice();
    }, SPIN_MS);
  }
  function rollD20(label, bonus, kind) {
    rollThen(true, label, (die) => {
      const total = die + bonus;
      let note = null, verdict = null;
      if (kind === 'attack') {
        if (die === 20) { verdict = [true, 'Hit']; note = 'natural 20: hits, and it’s a critical if the total hits too'; }
        else if (die === 1) { verdict = [false, 'Miss']; note = 'natural 1: automatic miss'; }
        else note = `hits if their defense is ${total - 10} or less`;
      } else if (die === 20) note = 'natural 20';
      return { die, bonus, total, math: rollMath(die, bonus), note, verdict };
    });
  }
  // The dice sound: sounds/dice-roll.wav (made by tools/mkdice.js), played as an ordinary <audio> clip (the desktop app's webview
  // handles those reliably). Each roll plays its own copy, so quick rolls can overlap.
  const DICE_SOUND = 'sounds/dice-roll.wav';
  let diceClip = null;
  function playDice() {
    if (!soundOn) return;
    try {
      if (!diceClip) { diceClip = new Audio(DICE_SOUND); diceClip.preload = 'auto'; }
      const a = diceClip.cloneNode();
      a.volume = 0.675;
      const p = a.play(); if (p && p.catch) p.catch(() => {});
    } catch (e) { /* no audio here: rolls still work */ }
  }
  // A clickable bonus: the number, lit up on hover (in its trait's colour, if it has one) with a d20 at its corner.
  const rollBtn = (label, bonus, kind, why, trait) => h('button', { type: 'button', class: 'roll-btn' + (trait ? ' tr-' + trait : ''), title: `Roll d20 ${sign(bonus)} — ${label}${why ? '\n\n' + why : ''}`,
    'aria-label': `Roll ${label}, d20 ${sign(bonus)}`, onclick: (e) => { e.stopPropagation(); rollD20(label, bonus, kind); } },
    h('span', { class: 'rv' }, sign(bonus), d20Icon('mark')));

  // ------------------------------------------------------------ conditions (book rules, both modes)
  // Toggled on the Sheet while playing. Descriptions are short paraphrases of the condition list (p.17–19).
  const CONDITIONS = [
    ['dazed', 'Dazed', 'Only a free action and one standard action per turn (no move action).'],
    ['staggered', 'Staggered', 'Dazed and hindered (half speed). A second staggered result makes you incapacitated.'],
    ['incapacitated', 'Incapacitated', 'Defenseless, stunned and unaware — you usually fall prone.'],
    ['stunned', 'Stunned', 'You can’t take any actions.'],
    ['vulnerable', 'Vulnerable', 'Your active defenses (Dodge and Parry) are halved.'],
    ['defenseless', 'Defenseless', 'Your active defenses are 0; close attacks against you can be routine.'],
    ['prone', 'Prone', 'On the ground: –5 to your close attacks; foes get +5 to hit you up close, –5 at range.'],
    ['hindered', 'Hindered', 'You move at half speed (–1 speed rank).'],
    ['immobile', 'Immobile', 'You can’t move from where you are.'],
    ['impaired', 'Impaired', '–2 on checks with the affected trait.'],
    ['disabled', 'Disabled', '–5 on checks with the affected trait.'],
    ['fatigued', 'Fatigued', 'Hindered. Recover with an hour of rest.'],
    ['exhausted', 'Exhausted', 'Impaired and hindered. Recover with an hour of rest.'],
  ];
  const hasCond = (id) => (S.track.conds || []).includes(id);
  function condToggles() {
    const tr = S.track;
    return h('div', { class: 'cond-toggles', role: 'group', 'aria-label': 'Conditions' }, CONDITIONS.map(([id, l, d]) => {
      const on = hasCond(id);
      return h('button', { type: 'button', class: 'cond-t' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', title: condText(id, d), 'data-k': 'cond-' + id,
        onclick: () => { tr.conds = on ? tr.conds.filter((x) => x !== id) : tr.conds.concat(id); commit(); } }, l);
    }));
  }
  // Book damage (p.24): a failed Toughness check gives –1 to later checks against damage per failure; two degrees
  // also daze you, three stagger you, four incapacitate you.
  function bookHit(d, useDie) {
    const hit = ui.hit;
    if (!useDie && hit.total === '') return;
    const rank = hit.rank === '' ? int(S.pl) : int(hit.rank), dc = 15 + rank, typed = int(hit.total);
    const tough = typeof d.defs.Toughness === 'number' ? d.defs.Toughness : 0, bonus = tough - int(S.track.bruise);
    hit.total = '';
    rollThen(useDie, `Toughness vs damage ${rank}`, (die) => {
      const tr = S.track, total = die == null ? typed : die + bonus, deg = degFail(dc, total);
      const add = (c) => { if (!tr.conds.includes(c)) tr.conds.push(c); };
      const out = [];
      if (deg >= 4 || (deg === 3 && tr.conds.includes('staggered'))) { add('incapacitated'); out.push('incapacitated'); }
      else if (deg) {
        tr.bruise = int(tr.bruise) + 1; out.push('–1 to further Toughness checks');
        if (deg === 2) { add('dazed'); out.push('dazed until the end of your next turn'); }
        if (deg === 3) { add('staggered'); out.push('staggered'); }
      }
      commit();
      return { die, bonus, total, math: `${rollMath(die, bonus, total)} vs DC ${dc}`, note: deg ? `failed by ${degText(deg, 'degree')}: ${out.join(', ')}` : 'no effect', verdict: deg ? [false, 'Fail'] : [true, 'Pass'] };
    });
  }
  // ------------------------------------------------------------ powers, as things you use
  const ACTION_INFO = {
    standard: ['Standard action', 'Uses your standard action this turn (you still get a move action).'],
    move: ['Move action', 'Uses your move action this turn.'],
    free: ['Free action', 'Takes no real time: do it alongside your other actions.'],
    reaction: ['Reaction', 'Happens automatically when its trigger occurs, even on someone else’s turn.'],
    none: ['No action', 'Nothing to do: it simply works.'],
  };
  const RANGE_INFO = {
    personal: ['Personal', 'Affects only you.'],
    close: ['Close', 'You have to touch the target: a close attack against their Parry.'],
    ranged: ['Ranged', 'A ranged attack against the target’s Dodge.'],
    perception: ['Perception', 'Works on anyone you can perceive. No attack roll needed.'],
  };
  const DUR_INFO = {
    instant: ['Instant', 'Happens once; its results then last as long as they normally would.'],
    concentration: ['Concentration', 'Lasts while you spend a standard action on it each turn.'],
    sustained: ['Sustained', 'Lasts while you spend a free action on it each turn; it drops if you’re stunned or knocked out.'],
    continuous: ['Continuous', 'Stays on until you switch it off.'],
    permanent: ['Permanent', 'Always on. It can’t be switched off.'],
  };
  const ACTION_STEPS = ['reaction', 'free', 'move', 'standard'];
  function effAction(e) {
    let a = R.EFF[e.eff].action;
    for (const m of e.mods || []) {
      const md = R.modDef(e.eff, m); if (!md) continue;
      if (m.id === 'reaction' || m.id === 'reaction-in') a = 'reaction';
      else if (m.id === 'increased-action' && ACTION_STEPS.includes(a)) a = ACTION_STEPS[Math.min(3, ACTION_STEPS.indexOf(a) + R.modApps(md, m))];
    }
    const dur = R.effDuration(e);
    if (dur === 'permanent') a = 'none';
    else if (a === 'none' && dur !== 'instant') a = 'free'; // e.g. Sustained Protection: switching it on is a free action
    return a;
  }
  const effName = (e) => {
    if (e.eff === 'enhanced-trait') { const ti = R.traitInfo(e.cfg.trait); return 'Enhanced ' + (ti ? ti.label : 'Trait'); }
    if (e.eff === 'custom' && e.cfg && e.cfg.pkg) return 'Book package';   // (equipment priced as the book gives it)
    return R.EFF[e.eff].name;
  };
  const effTitle = (p, e) => e.label || (p.effects.length === 1 ? p.name : '') || effName(e);
  // Effects of a power, grouped: effects that work together, and arrays (modes, each a set of effects),
  // in the order they first appear. Modes with no effects yet are left off the sheet.
  function groupsOf(p) {
    const out = [], seen = new Set();
    for (const e of p.effects) {
      const am = R.arrayOf(p, e);
      if (!am) out.push({ e });
      else if (!seen.has(am.arr)) {
        seen.add(am.arr);
        out.push({ arr: am.arr, ai: p.arrays.indexOf(am.arr), modes: am.arr.modes.map((m) => ({ m, fx: R.modeEffects(p, m) })).filter((x) => x.fx.length) });
      }
    }
    return out;
  }
  let modeFlash = null;
  function setMode(arr, m) {
    if (R.activeMode(arr) === m) return;
    arr.active = m === arr.modes[0] ? null : m.uid; modeFlash = { uid: m.uid, t: Date.now() }; commit();
  }
  function editPower(p) {
    ui.tab = 'powers'; ui.addOpen = false; ui.pwNode = { type: 'power', id: p.uid }; MMBENCH.ask(); commit();
  }
  const chip = (cls, [label, tipText], extra) => h('span', { class: 'kw ' + cls, title: tipText }, label, extra || null);
  // What happens to a target, in plain words.
  function outcomeText(e) {
    const cfg = e.cfg || {};
    if (e.eff === 'damage') return damageOf(S) ? '1 injury per degree of failure (see the damage chart).'
      : 'Each degree of failure is worse: –1 to later Toughness checks → dazed → staggered → incapacitated.';
    if (e.eff === 'affliction') {
      const c = (cfg.cond || []).map((x) => x && x !== '—' ? cap(x) : null);
      return c.some(Boolean) ? h('span', { class: 'degrees' }, c.map((x, i) => x ? h('span', { class: 'deg' }, h('i', {}, `${i + 1}`), x) : null)) : null;
    }
    if (e.eff === 'weaken') return ['Loses 1 rank of ', cfg.text ? h('span', { class: 'ut' }, cfg.text) : 'the trait', ' per degree of failure (comes back at 1 rank per round).'];
    return null;
  }
  // The "how to use it" rows of an effect card.
  function useRows(p, e, d, on) {
    const def = R.EFF[e.eff], cfg = e.cfg || {}, rank = R.effRank(e), rows = [];
    const row = (k, ...v) => rows.push(h('div', { class: 'use' }, h('span', { class: 'use-k' }, k), h('span', { class: 'use-v' }, v)));
    const range = R.effRange(e, false, measCtx.str), area = (e.mods || []).find((m) => m.id === 'area');
    const a = on ? d.attacks.find((x) => x.uid === e.uid && !x.part) : null;
    if (R.targetsOthers(e)) {
      const label = effTitle(p, e);
      if (R.needsAttackCheck(e)) {
        if (a && a.attack != null) row('Attack', rollBtn(label + ' attack', a.attack, 'attack', srcText(a.atkSrc)), ` vs ${range === 'close' ? 'Parry' : 'Dodge'}`, a.blocked ? h('span', { class: 'over small' }, ` · not while ${a.blocked} is active`) : null);
        else row('Attack', h('span', { class: 'muted' }, on ? '—' : 'switch it on to see the bonus'), ` vs ${range === 'close' ? 'Parry' : 'Dodge'}`);
      } else if (area) row('Area', `No attack roll: everything in the ${(area.text || 'burst').toLowerCase()} is hit. Each target may make a Dodge check (DC ${10 + rank}) to take half.`);
      else if (range === 'perception') row('Targets', 'No attack roll: it hits anyone you can perceive.');
      const resist = R.effResist(e);
      const dmgRank = a ? a.rank : rank + (e.eff === 'damage' && cfg.strength && d.ab.STR != null ? d.ab.STR : 0);
      const dc = a ? a.dc : def.dc != null ? def.dc + dmgRank : null;
      if (resist) row('Resisted by', h('b', {}, resist), dc != null ? h('span', { class: 'dc' }, `DC ${dc}`) : null,
        e.eff === 'damage' && cfg.strength ? h('span', { class: 'muted small' }, ` (Damage ${rank} + Strength ${d.ab.STR == null ? '—' : d.ab.STR})`) : null);
      // (a split range, p.187: the lower ranks that reach further, with their own roll and DC)
      const reach = R.rangeReach(e, measCtx.str), far = reach && on ? d.attacks.find((x) => x.uid === e.uid && x.part === 'reach') : null;
      if (reach) row(RANGE_NAMES[reach.range],
        far && far.check && far.attack != null ? [rollBtn(label + ' attack at range', far.attack, 'attack', srcText(far.atkSrc)), ' vs Dodge · '] : reach.range === 'perception' ? 'no attack roll · ' : '',
        h('b', {}, `${effName(e)} ${far ? far.rank : reach.rank}`), far && far.dc != null ? h('span', { class: 'dc' }, `DC ${far.dc}`) : null,
        h('span', { class: 'muted small' }, ` (only ${reach.rank} of its ${rank} ranks reach this far)`));
      const out = outcomeText(e);
      if (out) row(e.eff === 'affliction' ? 'Each failure' : 'On a failure', out);
    }
    if (e.eff === 'protection') row('Gives', `+${rank} Toughness`, h('span', { class: 'muted small' }, on ? ' · already counted in your defenses' : ' · not counted while off'));
    if (e.eff === 'enhanced-trait') { const ti = R.traitInfo(cfg.trait); if (ti) row('Gives', `+${rank} ${ti.label}`, h('span', { class: 'muted small' }, on ? ' · already counted on the sheet' : ' · not counted while off')); }
    for (const m of R.effectMeasures(e, measCtx)) row(m.label, m.value);
    if (def.rankFrom === 'options' || def.costFrom === 'options') {
      const list = (cfg.options || []).map((o) => {
        const od = def.options.find((x) => x.id === o.id); if (!od) return null;
        const n = Math.max(1, int(o.n) || 1);
        return [od.l + (od.rep && n > 1 ? ` ×${n}` : ''), o.text ? [' (', h('span', { class: 'ut' }, o.text), ')'] : null];
      }).filter(Boolean);
      if (list.length) row(e.eff === 'immunity' ? 'Immune to' : 'Includes', h('span', { class: 'popt-list' }, list.map((x) => h('span', { class: 'popt' }, x))));
    }
    if (def.cost === 'tier') row('Scope', def.tiers[Math.min(int(cfg.tier), def.tiers.length - 1)].l);
    if (e.eff === 'impervious') row('Ignores', `damage of rank ${rank} or less against ${cfg.defense || 'Toughness'}`);
    if (cfg.text && e.eff !== 'weaken') row(def.textLabel || 'Notes', h('span', { class: 'ut' }, cfg.text));
    return rows;
  }
  const SKIP_MOD_CHIPS = ['increased-range', 'reduced-range', 'area', 'attack', 'alternate-resistance'];
  function modChips(e) {
    const list = (e.mods || []).filter((m) => !SKIP_MOD_CHIPS.includes(m.id)).map((m) => {
      const md = R.modDef(e.eff, m); if (!md) return null;
      if (md.dur || (R.modOpt(md, m) || {}).dur) return null; // shown as the duration keyword
      const n = R.modApps(md, m), o = R.modOpt(md, m);
      const extra = [o && md.opts.length > 1 ? o.l : null, m.text || null].filter(Boolean);
      return h('span', { class: 'mchip ' + (md.k === 'e' ? 'extra' : 'flaw'), title: (md.k === 'e' ? 'Extra: ' : 'Flaw: ') + (md.custom ? (m.text || 'your own modifier') : modText(e.eff, md)) },
        (md.custom ? (m.label || 'Custom') : md.name) + (md.max && n > 1 ? ` ${n}` : ''), extra.length ? h('span', { class: 'faint' }, ` (${extra.join(', ')})`) : null);
    }).filter(Boolean);
    if (e.cfg && e.cfg.strength) list.unshift(h('span', { class: 'mchip extra', title: 'Adds your Strength rank to the Damage rank (p.156).' }, 'Strength-based'));
    return list.length ? h('div', { class: 'mchips' }, list) : null;
  }
  // One effect on the sheet, laid out like its tile on the Powers tab: a header tinted in its type's colour
  // (name, what it is, its keywords, its switch), then what you need at the table (the roll, the DC, what
  // happens), its extras and flaws, and its full rules folded away under a "Rules" button.
  function playEffect(p, e, d, o) {
    const def = R.EFF[e.eff], on = R.uiActive(p, e), dur = R.effDuration(e), range = R.effRange(e, false, measCtx.str);
    const area = (e.mods || []).find((m) => m.id === 'area');
    const canToggle = !int(p.activation) && R.isToggleable(e) && (!o || o.toggle !== false);
    const act = effAction(e);
    const kws = [
      chip('k-act', ACTION_INFO[act] || [cap(act), '']),
      range !== 'rank' ? chip('k-rng', RANGE_INFO[range] || [cap(range), '']) : null,
      // (a split range, p.187: how far its lower ranks reach)
      R.rangeReach(e, measCtx.str) ? (() => { const r = R.rangeReach(e, measCtx.str); return chip('k-rng', [`${RANGE_NAMES[r.range]} at ${r.rank}`, `Only ${r.rank} of its ranks reach this far (Increased Range on some ranks, p.187).`]); })() : null,
      area ? chip('k-area', [`${area.text || 'Burst'} area`, 'Fills an area instead of hitting one target (p.190).']) : null,
      chip('k-dur', DUR_INFO[dur] || [cap(dur), '']),
    ];
    // Its title: the effect and its rank ("Damage 8"), after its own name when it has one ("Fire Blast", then
    // "Damage 8" beside it). The rest of its full description (range, resistance, conditions…) is in the rows
    // below, so it isn't repeated here; the whole line is still the tooltip.
    const what = `${effName(e)} ${R.effRank(e)}`, full = R.effectText(e, measCtx);
    const named = effTitle(p, e), own = e.label || (named !== effName(e) && named !== (p.name || '') ? named : null);
    // (clicking the bar folds the effect down to just this bar, and back; its switch still works)
    const folded = !!(ui.sheetFold || {})[sheetKey(e.uid)];
    const head = h('div', { class: 'pfx-bar', role: 'button', tabindex: '0', 'data-k': 'fold-' + e.uid, onpointerdown: (ev) => fxDragStart(ev, p), 'aria-expanded': folded ? 'false' : 'true', title: foldTip(false, folded),
        onclick: (ev) => { if (Date.now() - tileDraggedAt > 300 && !ev.target.closest('.pswitch, button, a, input')) toggleFold(e.uid, ev.currentTarget.parentElement); },
        onkeydown: (ev) => { if (ev.target !== ev.currentTarget || fxKeyMove(ev, p)) return; if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggleFold(e.uid, ev.currentTarget.parentElement); } } },
      h('span', { class: 'fold-car', 'aria-hidden': 'true' }),
      h('div', { class: 'pfx-names', title: full }, h('span', { class: 'pfx-title' }, own || what), own ? h('span', { class: 'pfx-line' }, what) : null),
      canToggle ? h('label', { class: 'pswitch', title: on ? 'Switch it off (its bonuses come off the sheet)' : 'Switch it on' },
        h('input', { type: 'checkbox', role: 'switch', 'data-k': 'play-on-' + e.uid, checked: on, onchange: (ev) => { e.on = ev.target.checked; commit(); } }),
        h('span', { class: 'ptrack' }), h('span', { class: 'plabel' }, on ? 'On' : 'Off')) : null,
      h('span', { class: 'kws' }, kws));
    const how = effectText(e.eff);
    const open = !!(ui.sheetRules || {})[sheetKey(e.uid)];
    const toggleRules = () => { ui.sheetRules = Object.assign({}, ui.sheetRules); if (open) delete ui.sheetRules[sheetKey(e.uid)]; else ui.sheetRules[sheetKey(e.uid)] = true; commit(); };
    const fresh = modeFlash && modeFlash.uid === e.mode && Date.now() - modeFlash.t < 600;
    const uses = useRows(p, e, d, on);
    return h('div', { class: `pfx type-${def.type}` + (folded ? ' folded fold-shut' : '') + (on ? '' : ' off') + (fresh ? ' fresh' : ''), 'data-play': e.uid },
      head,
      uses.length ? h('div', { class: 'uses' }, uses) : null,
      modChips(e),
      how ? h('div', { class: 'pfx-foot' },
        h('button', { type: 'button', class: 'pfx-rules-btn no-print', 'aria-expanded': open ? 'true' : 'false', title: open ? 'Hide the rules' : `Show the full rules for ${effName(e)}`, onclick: toggleRules },
          h('span', { class: 'car', 'aria-hidden': 'true' }, open ? '▾' : '▸'), 'Rules'),
        h('span', { class: 'grow' }), def.page ? pg(def.page) : null) : null,
      how && open ? h('div', { class: 'pfx-how' }, rulesWithStats(how, true)) : null);
  }
  // What a mode button says under its name: the effect and rank, or what the mode is made of.
  function modeSub(x) {
    if (x.fx.length === 1) { const e = x.fx[0]; return (x.m.name || e.label ? effName(e) + ' ' : 'rank ') + R.effRank(e); }
    return x.m.name ? x.fx.map((e) => e.label || effName(e)).join(' + ') : `${x.fx.length} effects together`;
  }
  // Powers on the sheet: one header row per power, one compact row per effect (what it is, the roll and DC if
  // it's an attack, its on/off switch). Click an effect to unfold its full card. An array is a switch on its
  // own row; only the mode in use shows its effects, tucked under the switch.
  function playPower(p, d) {
    const pc = R.powerCost(p), act = int(p.activation), activated = !act || p.on !== false;
    const issues = issuesFor((w) => w.power === p.uid);
    // Every effect shows in full, as a card: what it is, its keywords, how to use it, its modifiers. Effects that
    // work together sit side by side; an array spans the width, its mode switch over the mode in use.
    const body = [];
    // (in the order they've been arranged in on the Sheet; any that haven't come after, as they are in the build)
    const tile = p.tile || {}, rank = (id) => { const i = (tile.order || []).indexOf(id); return i < 0 ? Infinity : i; };
    const arranged = (list, id) => list.slice().sort((a, b) => { const x = rank(id(a)), y = rank(id(b)); return x === y ? 0 : x - y; });
    const fxCard = (e) => { const el = playEffect(p, e, d, {}); el.dataset.fit = e.uid; const at = (tile.at || {})[e.uid]; if (at) el.dataset.at = at.join(':'); return el; };
    for (const g of arranged(groupsOf(p), (x) => x.arr ? x.arr.uid : x.e.uid)) {
      if (!g.arr) { body.push(fxCard(g.e)); continue; }
      const cur = R.activeMode(g.arr), curE = g.modes.find((x) => x.m === cur) || g.modes[0];
      body.push(h('div', { class: 'carr ' + arrClass(g.ai), 'data-fit': g.arr.uid },
        h('div', { class: 'carr-head', onpointerdown: (ev) => fxDragStart(ev, p) },
          h('span', { class: 'arr-tag' }, 'Array'), h('span', { class: 'carr-say', title: 'Only one mode works at a time; switching is a free action' }, 'Use one:'),
          h('div', { class: 'modes-seg', role: 'radiogroup', 'aria-label': `${p.name || 'Power'} modes` }, g.modes.map((x) => h('button', { type: 'button', role: 'radio', class: 'mseg' + (x === curE ? ' on' : ''),
            'aria-checked': x === curE ? 'true' : 'false', title: x.fx.map((e) => R.effectText(e, measCtx)).join('\n') + '\nSwitching is a free action', onclick: () => setMode(g.arr, x.m) }, R.modeLabel(p, x.m)))),
          g.arr.dynamic ? h('span', { class: 'kw k-dyn', title: 'Dynamic array: you can split its points between modes (p.189).' }, 'Dynamic') : null),
        h('div', { class: 'carr-fx' }, arranged(curE.fx, (e) => e.uid).map(fxCard))));
    }
    // (a click on the header, rather than a drag, folds the power down to its header, and back)
    const folded = !!(ui.sheetFold || {})[sheetKey(p.uid)];
    return h('article', { class: 'ppower cpower' + (activated ? '' : ' off') + (folded ? ' folded fold-shut' : ''), 'data-pplay': p.uid, 'data-span': tile.w || null, 'data-cols': tile.k || null },
      h('header', { class: 'pp-head', 'data-k': 'fold-' + p.uid, title: foldTip(true, folded), 'aria-expanded': folded ? 'false' : 'true',
          onpointerdown: (ev) => tileDragStart(ev, p.uid),
          onclick: (ev) => {
            if (Date.now() - tileDraggedAt <= 300 || ev.target.closest('button, input, label, a, select, .pp-name-in')) return;
            if (ev.target.closest('.pp-name')) nameFold.click(ev, p.uid, ev.currentTarget.parentElement);
            else toggleFold(p.uid, ev.currentTarget.parentElement);
          } },
        h('span', { class: 'pp-grip', 'aria-hidden': 'true' }),   // (a grip, so it reads as something to pick up)
        h('span', { class: 'fold-car', 'aria-hidden': 'true' }),
        // (the name and its Removable chip together: in a narrow card the chip drops under the name, never squeezing it)
        h('div', { class: 'pp-title' }, h('h3', { class: 'pp-name', tabindex: '0', title: 'Double-click to rename',
          ondblclick: (ev) => { nameFold.cancel(p.uid); renamePowerInPlace(ev.currentTarget, p); }, onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === 'F2') { ev.preventDefault(); renamePowerInPlace(ev.currentTarget, p); } } }, p.name || 'Unnamed power'),
          int(p.removable) ? h('span', { class: 'kw k-flaw', title: int(p.removable) === 2 ? 'Easily removable: it’s a device someone can take from you easily (p.201)' : 'Removable: it’s a device someone can take from you (p.201)' }, int(p.removable) === 2 ? 'Easily removable' : 'Removable') : null),
        h('span', { class: 'pp-pts', title: 'What this power costs' }, pc.total, h('small', {}, pc.total === 1 ? ' pt' : ' pts')),
        issues.length ? h('button', { class: 'issue-badge', title: issues.map((w) => '• ' + w.text).join('\n') + '\n\nClick to fix it', onclick: () => goToIssue(issues[0]) }, `⚠ ${issues.length}`) : null,
        act ? h('label', { class: 'pswitch', title: `Activation: switching it on or off takes a ${act === 1 ? 'move' : 'standard'} action (p.197).` },
          h('input', { type: 'checkbox', role: 'switch', 'data-k': 'play-act-' + p.uid, checked: activated, onchange: (ev) => { p.on = ev.target.checked; commit(); } }),
          h('span', { class: 'ptrack' }), h('span', { class: 'plabel' }, activated ? 'Active' : 'Off')) : null,
        h('button', { class: 'icon pp-edit no-print', title: 'Edit this power', 'aria-label': `Edit ${p.name || 'power'}`, onclick: () => editPower(p) }, '✎')),
      h('div', { class: 'pp-body fx-grid' }, body),
      h('button', { type: 'button', class: 'pp-size no-print', 'data-k': 'size-' + p.uid, 'aria-label': `Resize ${p.name || 'power'} (arrow keys)`, title: 'Drag to resize · double-click for the usual size',
        onpointerdown: (ev) => sizeStart(ev, p), ondblclick: () => { if (Date.now() - tileDraggedAt > 300) setTile(p, { w: null, k: null }); }, onkeydown: (ev) => sizeKey(ev, p) }));
  }
  // Which powers and effects are folded on the Sheet (ui.sheetFold, by hero and uid): kept like the other view settings.
  // Folding never redraws the page: a folded tile's contents are still there, just hidden (css .folded), so its
  // header is never swapped out between a press and its release, which would lose the click. Every click counts:
  // one made mid-slide turns the slide round from wherever it has got to. It takes as long as an effect opening in
  // the Powers tab (REVEAL), on a curve that never overshoots (that would cut into the header).
  // (kept for each hero separately: copies of a hero, or heroes from the same archetype, share their powers' ids)
  const sheetKey = (id) => `${S.id}/${id}`;
  const foldJobs = new Map();   // the tile sliding → { end }, which settles it at once
  const foldTip = (power, shut) => power ? (shut ? 'Click to show this power · drag to move it' : 'Click to fold this power · drag to move it') : `${shut ? 'Click to show this effect' : 'Click to fold this effect'} · drag to move it`;
  function toggleFold(uid, el) {
    const key = sheetKey(uid), shut = !(ui.sheetFold || {})[key];
    ui.sheetFold = Object.assign({}, ui.sheetFold);
    if (shut) ui.sheetFold[key] = true; else delete ui.sheetFold[key];
    store.set(UISTORE, JSON.stringify(ui));
    const head = el.querySelector(':scope > .pp-head, :scope > .pfx-bar'), rest = Array.from(el.children).filter((c) => c !== head);
    // (the header says which way it's going straight away: its chevron, tooltip and state)
    el.classList.toggle('fold-shut', shut);
    head.setAttribute('aria-expanded', shut ? 'false' : 'true');
    head.removeAttribute('title'); head.dataset.tip = foldTip(el.classList.contains('cpower'), shut);   // (js/tips.js)
    // A slide in the power around this effect, or in an effect inside this power, would be heading for a height
    // that's about to be wrong: settle it first.
    for (const [x, job] of Array.from(foldJobs)) if (x !== el && (x.contains(el) || el.contains(x))) job.end();
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm || !el.animate) { const h0 = boxH(el); el.classList.toggle('folded', shut); SHELL.keepRoom(head, h0 - boxH(el)); layoutTiles(); SHELL.markHidden(); return; }
    // Where it is now (perhaps partway through a slide), then where it's going, measured with nothing running.
    const was = el.classList.contains('folded'), from = el.getBoundingClientRect().height;
    const faded = rest.map((c) => was ? 0 : +getComputedStyle(c).opacity);
    const old = foldJobs.get(el); if (old) old.stop();
    el.classList.remove('folded');
    if (was && el.classList.contains('cpower')) layoutBodies([el]);   // (its effects couldn't be laid out while hidden)
    const full = rest.map((c) => +getComputedStyle(c).opacity);   // (a switched-off one is dimmed, not at 1)
    el.classList.toggle('folded', shut);
    const to = el.getBoundingClientRect().height;
    el.classList.remove('folded');                                // (its contents show while it slides)
    el.style.overflow = 'hidden';
    // (folding near the bottom of the page would pull it up and the header from under the pointer, so the page
    // keeps the room it needs until the pointer moves away)
    const { ms } = REVEAL;
    const anims = [el.animate([{ height: from + 'px' }, { height: to + 'px' }], { duration: ms, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' })]
      .concat(rest.map((c, i) => c.animate([{ opacity: faded[i] }, { opacity: shut ? 0 : full[i] }], { duration: ms * 0.6, easing: 'ease-out', fill: 'both' })));
    if (to < from) SHELL.keepRoom(head, from - to);
    let timer = 0;
    const job = {
      stop: () => { clearTimeout(timer); foldJobs.delete(el); anims.forEach((x) => x.cancel()); el.style.overflow = ''; },
      end: () => { if (foldJobs.get(el) !== job) return; el.classList.toggle('folded', shut); job.stop(); settleTiles(); },
    };
    foldJobs.set(el, job);
    followFolds();
    anims[0].onfinish = job.end;
    timer = setTimeout(job.end, CORE.settle(ms) + 150);   // (should the animation stall, or its tile be redrawn away)
  }
  // A click on a power's name folds the power, as anywhere on its header, but a moment later: it may be the first of
  // a double-click, which renames it instead. (If a slow double-click comes after it has folded, that's undone.)
  const nameFold = {
    uid: null, timer: 0, done: null,
    click(ev, uid, el) {
      if (ev.detail > 1) return;
      clearTimeout(this.timer); this.uid = uid; this.done = null;
      this.timer = setTimeout(() => { this.timer = 0; if (el.isConnected) { toggleFold(uid, el); this.done = el; } }, 280);
    },
    cancel(uid) {
      if (this.uid !== uid) return;
      clearTimeout(this.timer); this.timer = 0;
      if (this.done && this.done.isConnected) toggleFold(uid, this.done);
      this.uid = this.done = null;
    },
  };
  // A power's name on the sheet (double-clicked) turns into a field where it is: Enter or clicking away keeps it, Escape doesn't.
  function renamePowerInPlace(el, p) {
    const inp = h('input', { type: 'text', class: 'pp-name-in', value: p.name || '', placeholder: 'Unnamed power', 'aria-label': 'Power name', spellcheck: 'false' });
    let done = false;
    const outside = (ev) => { if (ev.target !== inp) finish(true); };
    const finish = (keep) => {
      if (done) return; done = true;
      removeEventListener('pointerdown', outside, true);
      const nm = inp.value.trim();
      if (keep && nm !== (p.name || '')) { p.name = nm; commit(); } else inp.replaceWith(el);
    };
    inp.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); finish(true); } else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); } });
    inp.addEventListener('blur', () => finish(true));
    el.replaceWith(inp); inp.focus(); inp.select();
    addEventListener('pointerdown', outside, true);   // (a click anywhere else keeps it, even if the field never had focus)
  }
  // ------------------------------------------------------------ the Sheet's power tiles: layout
  // Tiles sit on a 12-column grid, each at the highest place it fits, in order. A tile takes a third of the row
  // (half, then all of it, as the space narrows) unless it's been resized: power.tile = { w: 4, 8 or 12 of the columns,
  // k: how many columns its effects are in (none: as many as fit), order: ids of its effects and arrays, as
  // arranged on the Sheet, at: { id: [columns, column] }, the column each was put in when there were that many (with
  // any other number, they go wherever they fit) }. A tile is always just as tall as its effects need. The effects inside a tile are laid out the same way,
  // except that one that's been put in a column stays in it, however tall that makes the tile.
  // Everything is placed by position and never taken out of the page: that would lose a click under way on it.
  const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const boxH = (el) => el.getBoundingClientRect().height;
  const boxesOf = () => Array.from(document.querySelectorAll('#app .masonry'));
  // Where each item goes, from its span and height: the highest place it fits, leftmost first. An item given an
  // `x` keeps that column (so nothing changes sides while something slides open or shut).
  function packTiles(items, cols, gap) {
    const sky = Array(cols).fill(0);
    const at = items.map((it) => {
      const top = (x) => Math.max(...sky.slice(x, x + it.span));
      let x = it.x != null && it.x + it.span <= cols ? it.x : 0;
      if (it.x == null) for (let i = 1; i <= cols - it.span; i++) if (top(i) < top(x) - 0.5) x = i;
      const y = top(x);
      sky.fill(y + it.h + gap, x, x + it.span);
      return { x, y };
    });
    return { at, height: Math.max(0, Math.max(...sky) - gap) };
  }
  const tileGap = () => 0.625 * remPx();
  // The widths a tile can have in a row this wide, in grid columns: thirds of it (halves, then just the whole row,
  // as it narrows), leaving out any too narrow to read.
  function tileSteps(W) {
    const g = tileGap(), min = (11 * remPx() + g) / ((W + g) / 12);
    const fit = (W >= 600 ? [4, 8, 12] : W >= 440 ? [6, 12] : [12]).filter((x) => x >= min);
    return fit.length ? fit : [12];
  }
  // (a size is kept in thirds: 4, 8 or 12. Where the row is in halves, a third shows as a half, anything more as all)
  const tileSpan = (el, W) => tileSteps(W).find((x) => x >= (+el.dataset.span || 4)) || 12;
  const spanSize = (span) => span <= 6 ? 4 : span;
  // The most columns of effects a tile's body has room for.
  const fitCols = (w) => Math.max(1, Math.floor((w + 0.5 * remPx()) / (13.5 * remPx())));
  // (while one of them is being dragged, c._order is the arrangement being tried, with a slot in its place)
  const fitItems = (c) => c._order || Array.from(c.children).filter((x) => x.dataset.fit);
  // A box of effects: its inner width, padding and gap.
  function fitBox(c) {
    const cs = getComputedStyle(c), n = (v) => parseFloat(v) || 0;
    return { l: n(cs.paddingLeft), t: n(cs.paddingTop), b: n(cs.paddingBottom), w: c.clientWidth - n(cs.paddingLeft) - n(cs.paddingRight), gap: 0.5 * remPx() };
  }
  const isArr = (x) => x.classList.contains('carr') || !!x.dataset.wide;
  // The column an item was put in (while one is being dragged, c._try says where each is being tried).
  function pinOf(c, x) {
    if (isArr(x)) return 0;
    if (c._try) return c._try.get(x);
    const [n, col] = (x.dataset.at || '').split(':').map(Number);
    return n === c._cols && col < n ? col : null;
  }
  function placeFit(c, items, fixed) {
    const m = c._m, cols = c._cols, unit = (m.w + m.gap) / cols;
    const { at, height } = packTiles(items.map((x) => ({ span: isArr(x) ? cols : 1, h: boxH(x), x: fixed ? x._x : pinOf(c, x) })), cols, m.gap);
    return () => {
      items.forEach((x, i) => { x._x = at[i].x; x.style.left = m.l + at[i].x * unit + 'px'; x.style.top = m.t + at[i].y + 'px'; });
      c.style.height = m.t + height + m.b + 'px';
    };
  }
  // Lay out the effects inside these tiles. (Reading and writing are kept apart, all the tiles together at each
  // step, so the browser lays the page out a few times in all rather than a few times for every tile.)
  function layoutBodies(tiles, fixed) {
    const bodies = tiles.map((el) => el.querySelector(':scope > .pp-body')).filter((b) => b && b.clientWidth);
    const widths = (cs) => {
      cs.forEach((c) => { c._m = fitBox(c); });
      cs.forEach((c) => { for (const x of Array.from(c.children)) if (x.dataset.fit) x.style.width = (isArr(x) ? c._m.w : (c._m.w + c._m.gap) / c._cols - c._m.gap) + 'px'; });
    };
    if (!fixed) {
      bodies.forEach((b) => {
        const w = fitBox(b).w, want = +b.parentElement.dataset.cols || 0;
        b._k = Math.min(fitCols(w), want || (b.parentElement.dataset.span ? 12 : 1));
        const single = fitItems(b).filter((x) => !isArr(x)).length;
        b._cols = Math.max(1, Math.min(b._k, single));
      });
      widths(bodies);
    }
    const inner = bodies.flatMap((b) => Array.from(b.querySelectorAll('.carr-fx')));
    if (!fixed) { inner.forEach((c) => { c._cols = Math.max(1, Math.min(c.closest('.pp-body')._k, fitItems(c).length)); }); widths(inner); }
    for (const cs of [inner, bodies]) cs.map((c) => placeFit(c, fitItems(c), fixed)).forEach((write) => write());
  }
  function layoutTiles(o) {
    const fixed = !!(o && o.fixed);
    for (const box of boxesOf()) {
      const W = box.clientWidth; if (!W) continue;
      const items = (o && o.items) || Array.from(box.children), g = tileGap(), unit = (W + g) / 12, tiles = items.filter((x) => x.classList.contains('cpower'));
      if (fixed) layoutBodies(tiles.filter((x) => Array.from(foldJobs.keys()).some((j) => j !== x && x.contains(j))), true);
      else {
        items.forEach((x) => { x._span = tileSpan(x, W); x.style.width = x._span * unit - g + 'px'; });
        layoutBodies(tiles);
      }
      const { at, height } = packTiles(items.map((x) => ({ span: x._span, h: boxH(x), x: fixed ? x._x : null })), 12, g);
      items.forEach((x, i) => { x._x = at[i].x; x.style.left = at[i].x * unit + 'px'; x.style.top = at[i].y + 'px'; });
      box.style.height = height + 'px'; box._w = W;
      for (const x of box.querySelectorAll('.pfx')) x._h = x.offsetHeight;
    }
  }
  // Make a change to the layout, with everything that moves gliding to its new place. (Places are taken relative
  // to what each thing is in, so an effect doesn't also glide by as far as its tile does.)
  function glideLayout(change) {
    const all = () => boxesOf().flatMap((b) => Array.from(b.querySelectorAll('.cpower, .pfx, .carr'))).filter((x) => !x.classList.contains('fx-lifted'));
    const spot = (x) => { const a = x.getBoundingClientRect(), b = x.parentElement.getBoundingClientRect(); return [a.left - b.left, a.top - b.top]; };
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { change(); return; }
    const before = new Map(all().map((x) => [x, spot(x)]));
    for (const x of before.keys()) if (x._glide) { x._glide.cancel(); x._glide = null; }
    change();
    const moved = [];
    for (const [x, a] of before) { if (!x.isConnected) continue; const b = spot(x), dx = a[0] - b[0], dy = a[1] - b[1]; if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) moved.push([x, dx, dy]); }
    for (const [x, dx, dy] of moved) x._glide = x.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }
  const tilesBusy = () => foldJobs.size || (tdrag && tdrag.on) || (fdrag && fdrag.on) || sizing;
  // While anything slides open or shut, what's below follows it, frame by frame, and nothing changes sides; once
  // it has all settled, anything that now fits better elsewhere glides there.
  let followRaf = 0;
  function followFolds() {
    if (followRaf) return;
    const step = () => { followRaf = 0; if (!foldJobs.size) return; layoutTiles({ fixed: true }); followRaf = requestAnimationFrame(step); };
    followRaf = requestAnimationFrame(step);
  }
  const settleTiles = () => { if (!tilesBusy()) glideLayout(() => layoutTiles()); SHELL.markHidden(); };
  const settleFolds = () => { for (const job of Array.from(foldJobs.values())) job.end(); };
  // A change of width, or an effect changing height by itself (a font loading, say).
  const tileRO = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((entries) => {
    if (tilesBusy()) return;
    if (entries.some(({ target: x }) => x.isConnected && (x.classList.contains('masonry') ? x.clientWidth !== x._w : x.offsetHeight && x.offsetHeight !== x._h))) layoutTiles();
  });
  function placePowerTiles() {
    layoutTiles();
    if (tileRO) { tileRO.disconnect(); for (const box of boxesOf()) { tileRO.observe(box); for (const x of box.querySelectorAll('.pfx')) tileRO.observe(x); } }
  }
  if (!tileRO) addEventListener('resize', () => { if (!tilesBusy()) layoutTiles(); });

  // ------------------------------------------------------------ dragging: shared
  // Follows a drag on the window (not the element, which may move), and scrolls the page when it's held near the
  // top or bottom edge. d: { el, pid, x, y } plus move(), end() and cancel().
  function trackDrag(ev, d) {
    Object.assign(d, { pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY });
    const sc = ev.currentTarget.closest('[data-scroll]');
    d.sc = sc; d.scroll0 = sc ? sc.scrollTop : 0; d.scrolled = () => sc ? sc.scrollTop - d.scroll0 : 0;
    let raf = 0;
    const edge = () => {
      raf = 0; if (!d.on || !sc) return;
      const r = sc.getBoundingClientRect(), z = 48, v = d.y < r.top + z ? d.y - r.top - z : d.y > r.bottom - z ? d.y - r.bottom + z : 0;
      if (!v) return;
      const was = sc.scrollTop; sc.scrollTop += Math.max(-14, Math.min(14, v / 3));
      if (sc.scrollTop !== was) { d.move(); raf = requestAnimationFrame(edge); }
    };
    const move = (e) => {
      if (e.pointerId !== d.pid) return;
      d.x = e.clientX; d.y = e.clientY;
      if (!d.on) { if (Math.hypot(d.x - d.x0, d.y - d.y0) < 5) return; settleFolds(); d.on = true; d.begin(); document.body.classList.add(d.cursor || 'is-dragging'); }
      d.move(); if (!raf) raf = requestAnimationFrame(edge);
    };
    const onScroll = () => { if (d.on) d.move(); };
    // (no selecting text from the press on, not just once it's a drag: the few pixels before that are enough to
    // start highlighting whatever the pointer passes over. Nor dragging text that was already selected.)
    const noSelect = (e) => e.preventDefault();
    document.addEventListener('selectstart', noSelect, true); document.addEventListener('dragstart', noSelect, true);
    document.body.classList.add('is-pressing');
    const stop = (keep) => {
      document.removeEventListener('selectstart', noSelect, true); document.removeEventListener('dragstart', noSelect, true);
      document.body.classList.remove('is-pressing');
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', off);
      removeEventListener('blur', off); removeEventListener('keydown', key, true); removeEventListener('scroll', onScroll, true);
      cancelAnimationFrame(raf); document.body.classList.remove(d.cursor || 'is-dragging');
      const on = d.on; d.on = false; d.done();
      if (on) { tileDraggedAt = Date.now(); if (keep) d.end(); else d.cancel(); }
    };
    const up = (e) => { if (e.pointerId === d.pid) stop(true); }, off = () => stop(false);
    const key = (e) => { if (e.key === 'Escape' && d.on) { e.preventDefault(); e.stopPropagation(); stop(false); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', off);
    addEventListener('blur', off); addEventListener('keydown', key, true); addEventListener('scroll', onScroll, true);
  }
  // The order that would put the slot nearest to where the dragged thing is held. Things go to the highest place
  // they fit, so a place in the order doesn't map simply onto the screen: try each, and keep the nearest (with a
  // little stickiness, so the slot doesn't flicker between two spots).
  function nearestOrder(items, slot, spotOf, x, y) {
    const rest = items.filter((it) => it !== slot);
    const score = (order) => { const s = spotOf(order); return Math.hypot(s.x - x, s.y - y); };
    let best = items, bd = score(items) - 24;
    for (let i = 0; i <= rest.length; i++) {
      const order = rest.slice(0, i).concat(slot, rest.slice(i)), v = score(order);
      if (v < bd) { bd = v; best = order; }
    }
    return best;
  }

  // Drag a power by its header to reorder the Sheet: the tile follows the pointer, a dashed slot shows where it
  // will land, and the others glide into the arrangement that would make. Escape puts it back.
  let tdrag = null, fdrag = null, sizing = null, tileDraggedAt = 0;   // (tileDraggedAt: the click that ends a drag isn't a fold)
  function tileDragStart(ev, uid) {
    if (ev.button !== 0 || ev.target.closest('button, input, label, a, select')) return;
    const el = ev.currentTarget.closest('.cpower'), box = el && el.closest('.masonry');
    if (!box) return;
    ev.preventDefault();
    const t = tdrag = { el, box };
    t.begin = () => {
      const r = el.getBoundingClientRect();
      t.dx = t.x0 - r.left; t.dy = t.y0 - r.top; t.home = Array.from(box.children);
      t.slot = h('div', { class: 'tile-slot', style: `height:${r.height}px` });
      t.slot.dataset.span = el._span;
      t.items = t.home.map((it) => it === el ? t.slot : it);
      t.h = new Map(t.items.map((it) => [it, it === t.slot ? r.height : boxH(it)]));
      el.classList.add('tile-lifted'); el.style.width = r.width + 'px';
      box.append(t.slot); document.body.append(el);
      layoutTiles({ items: t.items });
    };
    t.move = () => {
      const left = t.x - t.dx, top = t.y - t.dy, b = box.getBoundingClientRect(), g = tileGap(), unit = (b.width + g) / 12;
      el.style.left = left + 'px'; el.style.top = top + 'px';
      const next = nearestOrder(t.items, t.slot, (order) => {
        const s = packTiles(order.map((it) => ({ span: it._span, h: t.h.get(it) })), 12, g).at[order.indexOf(t.slot)];
        return { x: s.x * unit, y: s.y };
      }, left - b.left, top - b.top);
      if (next !== t.items) { t.items = next; glideLayout(() => layoutTiles({ items: next })); }
    };
    t.done = () => { tdrag = null; };
    t.end = () => {
      const order = t.items.map((it) => it === t.slot ? uid : it.dataset.pplay);
      S.powers.sort((a, b) => order.indexOf(a.uid) - order.indexOf(b.uid));
      el.remove(); commit();
    };
    t.cancel = () => { el.classList.remove('tile-lifted'); if (!box.isConnected) { el.remove(); return; } box.replaceChildren(...t.home); layoutTiles(); };
    trackDrag(ev, t);
  }

  // ------------------------------------------------------------ arranging the effects inside a power
  // Drag an effect by its bar (or an array by its heading) to move it within its power; an effect in an array
  // moves within that array. Only the Sheet's arrangement changes, never the build: which effect is which array's
  // main mode, and so what it all costs, stays as it is on the Powers tab.
  function saveFitOrder(p, ids, at) {
    const old = ((p.tile || {}).order || []).filter((id) => !ids.includes(id));   // (effects of modes not showing)
    p.tile = Object.assign({}, p.tile, { order: ids.concat(old) });
    if (Object.keys(at).length) p.tile.at = Object.assign({}, p.tile.at, at);
    commit();
  }
  // How to keep these items as placed (cols: item → column): in reading order, so they also read well when there's only
  // room for a different number of columns, and each in its column, so nothing else moves across to fill a gap.
  function fitAs(c, items, cols, height) {
    const n = c._cols, spots = packTiles(items.map((x) => ({ span: isArr(x) ? n : 1, h: height(x), x: cols.get(x) })), n, c._m.gap).at;
    const sorted = items.map((x, i) => ({ x, col: spots[i].x, y: spots[i].y })).sort((q, r) => q.y - r.y || q.col - r.col);
    const at = {};
    if (n > 1) for (const { x, col } of sorted) if (!isArr(x)) at[x.dataset.fit] = [n, col];
    return { ids: sorted.map(({ x }) => x.dataset.fit), at };
  }
  const fitIds = (el) => Array.from(el.querySelectorAll('[data-fit]'), (x) => x.dataset.fit);
  // All the ids in a tile, with one box's put in a new order.
  function reordered(tile, ids) { const mine = new Set(ids), q = ids.slice(); return fitIds(tile).map((id) => mine.has(id) ? q.shift() : id); }
  function fxDragStart(ev, p) {
    if (ev.button !== 0 || ev.target.closest('button, input, label, a, select')) return;
    const el = ev.currentTarget.closest('[data-fit]'), c = el && el.parentElement;
    if (!c || !el.closest('.masonry') || fitItems(c).length < 2) return;
    const t = fdrag = { el };
    t.begin = () => {
      const r = el.getBoundingClientRect();
      t.dx = t.x0 - r.left; t.dy = t.y0 - r.top; t.home = fitItems(c);
      t.slot = h('div', { class: 'tile-slot', style: `height:${r.height}px;width:${r.width}px` });
      t.slot.dataset.fit = el.dataset.fit; if (isArr(el)) t.slot.dataset.wide = '1';
      t.items = t.home.map((it) => it === el ? t.slot : it);
      t.h = new Map(t.items.map((it) => [it, it === t.slot ? r.height : boxH(it)]));
      t.cols = new Map(t.items.map((it) => [it, (it === t.slot ? el : it)._x || 0]));   // (the rest stay in the columns they're in)
      el.classList.add('fx-lifted'); c.append(t.slot);
      c._order = t.items; c._try = t.cols; layoutTiles();
    };
    t.move = () => {
      const b = c.getBoundingClientRect(), m = c._m, unit = (m.w + m.gap) / c._cols, left = t.x - t.dx - b.left - c.clientLeft, top = t.y - t.dy - b.top - c.clientTop;
      el.style.left = left + 'px'; el.style.top = top + 'px';
      // The column it's over, then the place in that column nearest to where it's held: under any effect in it,
      // however short the others are. (Both a little sticky, so the slot doesn't flicker between two places.)
      const n = c._cols, was = t.cols.get(t.slot), over = (left - m.l) / unit;
      const col = isArr(el) ? 0 : Math.abs(over - was) < 0.58 ? was : Math.max(0, Math.min(n - 1, Math.round(over)));
      const cols = new Map(t.cols).set(t.slot, col), rest = t.items.filter((it) => it !== t.slot);
      const score = (order) => Math.abs(m.t + packTiles(order.map((it) => ({ span: isArr(it) ? n : 1, h: t.h.get(it), x: cols.get(it) })), n, m.gap).at[order.indexOf(t.slot)].y - top);
      let next = t.items, bd = score(t.items) - 12;
      for (let i = 0; i <= rest.length; i++) {
        const order = rest.slice(0, i).concat(t.slot, rest.slice(i)), v = score(order);
        if (v < bd) { bd = v; next = order; }
      }
      if (next !== t.items || col !== was) { t.items = c._order = next; t.cols = c._try = cols; glideLayout(() => layoutTiles()); }
    };
    t.done = () => { fdrag = null; };
    const drop = () => { c._order = c._try = null; t.slot.remove(); el.classList.remove('fx-lifted'); };
    t.end = () => { const { ids, at } = fitAs(c, t.items, t.cols, (x) => t.h.get(x)); drop(); saveFitOrder(p, reordered(el.closest('.cpower'), ids), at); };
    t.cancel = () => { drop(); if (el.isConnected) glideLayout(() => layoutTiles()); };
    trackDrag(ev, t);
  }
  // Alt and an arrow key move the focused effect: up or down past the next one in its column, or a column across.
  function fxKeyMove(ev, p) {
    if (!ev.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) return false;
    ev.preventDefault(); ev.stopPropagation();
    const el = ev.currentTarget.closest('[data-fit]'), c = el.parentElement, back = ev.key === 'ArrowUp' || ev.key === 'ArrowLeft';
    let items = fitItems(c);
    const cols = new Map(items.map((x) => [x, x._x || 0])), i = items.indexOf(el);
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      const to = cols.get(el) + (back ? -1 : 1);
      if (to < 0 || to >= c._cols) return true;
      cols.set(el, to);
    } else {
      const meets = (x) => isArr(x) || cols.get(x) === cols.get(el);
      const other = back ? items.slice(0, i).reverse().find(meets) : items.slice(i + 1).find(meets);
      if (!other) return true;
      items = items.filter((x) => x !== el);
      items.splice(items.indexOf(other) + (back ? 0 : 1), 0, el);
    }
    const { ids, at } = fitAs(c, items, cols, boxH);
    saveFitOrder(p, reordered(el.closest('.cpower'), ids), at);
    return true;
  }

  // ------------------------------------------------------------ resizing a power tile
  // Drag the grip in a tile's bottom-right corner. Its width snaps to thirds of the row, and its effects flow into
  // as many columns as fit. Dragging up or down too asks for a height: the effects take the fewest columns that
  // fit in it (as many as there's room for, if none does). Let go, and any empty space under them closes up: the
  // tile's bottom edge slides up to its lowest effect. Double-click the grip for the usual size.
  function setTile(p, t) {
    const n = Object.assign({}, p.tile, t);
    for (const k of Object.keys(n)) if (n[k] == null) delete n[k];
    if (Object.keys(n).length) p.tile = n; else delete p.tile;
    commit();
  }
  function showTile(el, t) {   // (on the page only, while it's being resized)
    for (const [k, v] of [['span', t.w], ['cols', t.k]]) if (v) el.dataset[k] = v; else delete el.dataset[k];
    el.querySelector(':scope > .pp-body').style.minHeight = t.h ? t.h + 'rem' : '';
  }
  function sizeStart(ev, p) {
    if (ev.button !== 0) return;
    ev.preventDefault(); ev.stopPropagation();
    const el = ev.currentTarget.closest('.cpower'), box = el.closest('.masonry'), body = el.querySelector(':scope > .pp-body'), was = p.tile || {};
    if (!box) return;
    const t = { el, cursor: 'is-sizing' };
    t.begin = () => {
      sizing = t;
      const r = el.getBoundingClientRect();
      t.w = r.width; t.body = boxH(body); t.now = { w: was.w || spanSize(el._span), k: was.k }; t.span = el._span; t.key = ''; t.heights = new Map();
      t.grab = r.bottom - t.y0; t.auto = 0;
      el.classList.add('tile-sizing');
    };
    // how tall the effects are in each number of columns, at this width
    const heightsAt = (span, unit) => {
      if (!t.heights.has(span)) {
        const out = [];
        showTile(el, { w: span }); el.style.width = span * unit - tileGap() + 'px';
        const most = fitCols(fitBox(body).w);
        for (let k = 1; k <= most; k++) { el.dataset.cols = k; layoutBodies([el]); out.push(parseFloat(body.style.height)); if (k > 1 && body._k > Math.max(body._cols, ...Array.from(body.querySelectorAll('.carr-fx'), (c) => c._cols))) break; }
        t.heights.set(span, out);
      }
      return t.heights.get(span);
    };
    t.move = () => {
      const W = box.clientWidth, g = tileGap(), unit = (W + g) / 12, rem = remPx(), dy = t.y - t.y0 + t.scrolled() - t.auto;
      const want = (t.w + t.x - t.x0 + g) / unit, span = tileSteps(W).reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a);
      const tall = Math.abs(dy) > 2.5 * rem ? t.body + dy : null;   // (a little drift isn't asking for a height)
      const key = span + '|' + (tall == null ? '' : Math.round(tall));
      if (key === t.key) return;
      t.key = key;
      const y0 = t.sc ? t.sc.scrollTop : 0;
      glideLayout(() => {
        const hs = heightsAt(span, unit);
        let k = tall == null && span === t.span ? was.k || null : null, hh = null;
        if (tall != null) {
          const i = hs.findIndex((v) => v <= tall + 4);
          k = (i < 0 ? hs.indexOf(Math.min(...hs)) : i) + 1;
          if (tall > hs[k - 1]) hh = tall / rem;   // (only while dragging: the edge keeps up with the pointer)
        }
        t.now = { w: span === t.span && was.w ? was.w : spanSize(span), k, h: hh };   // (only a change of width changes the saved one)
        showTile(el, t.now); layoutTiles();
        // (wider usually means shorter, or moves it to another row: the page scrolls to keep the corner with the
        // pointer, and that scrolling, or any from the page itself getting shorter, isn't part of the drag)
        if (t.sc) { t.sc.scrollTop += el.getBoundingClientRect().bottom - (t.y + t.grab); t.auto += t.sc.scrollTop - y0; }
      });
    };
    t.done = () => { sizing = null; el.classList.remove('tile-sizing'); };
    t.end = () => {
      const from = boxH(el);
      setTile(p, { w: t.now.w, k: t.now.k });
      const now = document.querySelector(`#app .cpower[data-pplay="${CSS.escape(p.uid)}"]`);
      if (now) closeUp(now, from);
    };
    t.cancel = () => { if (el.isConnected) glideLayout(() => { showTile(el, was); layoutTiles(); if (t.sc) t.sc.scrollTop = t.scroll0; }); };
    trackDrag(ev, t);
  }
  // Slide a tile just resized from the height it was let go at up to the height its effects need, with the tiles
  // under it following (the same way as when one folds).
  function closeUp(el, from) {
    const to = boxH(el);
    if (from - to < 1 || !el.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const { ms } = REVEAL;
    const anim = el.animate([{ height: from + 'px' }, { height: to + 'px' }], { duration: ms, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' });
    let timer = 0;
    const job = {
      stop: () => { clearTimeout(timer); foldJobs.delete(el); anim.cancel(); },
      end: () => { if (foldJobs.get(el) !== job) return; job.stop(); settleTiles(); },
    };
    foldJobs.set(el, job);
    layoutTiles({ fixed: true }); followFolds();
    anim.onfinish = job.end; timer = setTimeout(job.end, CORE.settle(ms) + 150);
  }
  // With the keyboard: left and right change the width, up and down the number of columns of effects (more makes
  // it shorter); Delete or Backspace resets it.
  function sizeKey(ev, p) {
    const el = ev.currentTarget.closest('.cpower'), body = el.querySelector(':scope > .pp-body');
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      const steps = tileSteps(el.parentElement.clientWidth), to = steps[steps.indexOf(el._span) + (ev.key === 'ArrowRight' ? 1 : -1)];
      if (to) setTile(p, { w: spanSize(to) });
    }
    else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') setTile(p, { w: (p.tile || {}).w || spanSize(el._span), k: Math.min(fitCols(fitBox(body).w), Math.max(1, body._k + (ev.key === 'ArrowUp' ? 1 : -1))) });
    else if (ev.key === 'Delete' || ev.key === 'Backspace') setTile(p, { w: null, k: null });
    else return;
    ev.preventDefault(); ev.stopPropagation();
  }
  // The book-style stat block (also what prints).
  // ------------------------------------------------------------ copy as text
  // The whole character as a book-style stat block, for pasting into a chat, forum or document: plain text, or
  // Markdown (bold labels) for Discord and the like.
  function statText(c, md) {
    R.setRules(c);
    const d = R.derive(c), t = R.totals(c), b = (s) => (md ? `**${s}**` : s);
    const num = (v) => (v == null ? '—' : String(v)), sgn = (v) => (v == null ? '—' : sign(v));
    const lines = [md ? `### ${c.name || 'Unnamed hero'} — PL ${int(c.pl)}` : `${(c.name || 'Unnamed hero').toUpperCase()} — PL ${int(c.pl)}`];
    if (c.bio && (c.bio.realName || c.bio.group)) lines.push([c.bio.realName, c.bio.group].filter(Boolean).join(' · '));
    lines.push('', D.ABILITIES.map((a) => `${b(a.id)} ${num(d.ab[a.id])}`).join(' · '));
    const statLines = (list) => { for (const p of list) for (const l of R.powerLines(p, { size: d.size })) lines.push(`${'  '.repeat(l.indent || 0)}${l.alt ? '• ' : ''}${l.name ? b(l.name + ':') + ' ' : ''}${l.text}.`); };
    const gear = c.powers.filter((p) => p.equip);
    if (gear.length) { lines.push('', b(`Equipment (${t.ep.used} of ${t.ep.have} equipment points)`)); statLines(gear); }
    if (c.powers.some((p) => !p.equip)) {
      lines.push('', b('Powers'));
      for (const p of c.powers.filter((x) => !x.equip)) for (const l of R.powerLines(p, { size: d.size })) lines.push(`${'  '.repeat(l.indent || 0)}${l.alt ? '• ' : ''}${l.name ? b(l.name + ':') + ' ' : ''}${l.text}.`);
    }
    const advs = c.advantages.map((a) => R.advantageText(a)).filter(Boolean);
    if (advs.length) lines.push('', `${b('Advantages:')} ${advs.join(', ')}.`);
    const sk = d.skills.filter((s) => s.ranks > 0).map((s) => `${s.label} ${s.ranks} (${sign(s.total)})`);
    if (sk.length) lines.push('', `${b('Skills:')} ${sk.join(', ')}.`);
    const atk = d.attacks.map((a) => {
      const src = a.uid ? findEffect(a.uid) : null, nm = src ? effTitle(src.p, src.e) : a.name;
      const what = [a.range ? a.range[0].toUpperCase() + a.range.slice(1) : '', `${a.effect || ''} ${a.rank}`.trim()].filter(Boolean).join(', ');
      return `${nm}${a.check && a.attack != null ? ' ' + sign(a.attack) : ''} (${what})`;
    });
    lines.push('', `${b('Offense:')} Initiative ${sgn(d.initiative)}${atk.length ? ', ' + atk.join(', ') : ''}.`);
    lines.push('', `${b('Defense:')} ${D.DEFENSES.map((df) => `${df.id} ${num(d.defs[df.id])}`).join(', ')}.`);
    lines.push('', `${b('Character points:')} Abilities ${t.ab} + Powers ${t.pw} + Advantages ${t.adv} + Skills ${t.sk} (${t.skRanks} ranks) + Defenses ${t.def} = ${t.total} (budget ${int(c.budget)}${int(c.bonus) ? ` + ${int(c.bonus)} bonus` : ''}).`);
    const comps = ((c.bio && c.bio.complications) || []).filter((x) => x.text || x.type).map((x) => (x.type ? `${b(x.type + ':')} ` : '') + (x.text || ''));
    if (comps.length) lines.push('', `${b('Complications:')}`, ...comps.map((x) => `• ${x}`));
    R.setRules(S);
    return lines.join('\n');
  }
  async function copyText(text, what) {
    let ok = false;
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) {}
    if (!ok) {   // (the desktop app's webview may not offer the clipboard API)
      const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0;opacity:0', 'aria-hidden': 'true' }); ta.value = text;
      document.body.append(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
    }
    toast(ok ? `${what} copied to the clipboard` : 'Couldn’t reach the clipboard');
  }
  // A short note at the bottom of the window that fades away by itself.
  function toast(text) {
    const el = h('div', { class: 'toast', role: 'status' }, text);
    document.body.append(el);
    setTimeout(() => el.classList.add('out'), 1800); setTimeout(() => el.remove(), 1800 + CORE.settle(500));
  }
  const powerBlock = (list) => (list || S.powers.filter((p) => !p.equip)).map((p) => h('div', { class: 'pw' }, R.powerLines(p, measCtx).map((l) =>
    h('div', { class: `l i${l.indent}${l.head ? ' head' : ''}` }, l.alt ? '• ' : '', l.name ? h('b', {}, l.name + ': ') : null, l.text, '.'))));
  // ------------------------------------------------------------ minions (Minion, Sidekick, Summon: p.139–140, 180)
  // What a hero's advantages and effects grant in other characters: a Minion is (15 × rank) points, a Sidekick
  // (5 × rank), a Summon effect a minion of (15 × rank), up to its rank in power level. Each minion is a character of
  // its own, made by one hero and only ever that hero's (its `parent`: js/shell.js allies). Which minion an
  // advantage or effect is for is chosen there (minionSelect) and kept there, as the minion's id: `minion` on the
  // advantage, cfg.minion on the effect ('' for none). A minion's budget follows the rank of whatever it's chosen
  // for, and its rules are its hero's. Making, building and playing them is done on the hero's Minions tab: an
  // overview of them all, or one of them, with its own pages. While one of them is open it's the open character (so
  // every page works on it as usual), but the header and tabs are still its hero's (renderChar).
  //   slot: { key, link: the minion chosen, put(id), rename(name): what the advantage or effect says it's for, … }
  function allySlots(c) {
    const out = [];
    const seen = {};
    for (const a of c.advantages || []) {
      seen[a.id] = (seen[a.id] || 0) + 1;
      if (!a.uid) a.uid = `${a.id}-${seen[a.id]}`;
      if (a.id !== 'minion' && a.id !== 'sidekick') continue;
      const r = Math.max(1, int(a.ranks)), role = a.id === 'sidekick' ? 'Sidekick' : 'Minion';
      out.push({ key: 'adv:' + a.uid, role, rank: r, adv: a, budget: (role === 'Sidekick' ? 5 : 15) * r, maxPl: int(c.pl), from: `${role} ${r}`, name: a.detail || '',
        link: a.minion, put: (id) => { a.minion = id; }, rename: (v) => { a.detail = v; } });
    }
    for (const p of c.powers || []) for (const e of p.effects) if (e.eff === 'summon') {
      const r = Math.max(1, R.effRank(e)), cfg = e.cfg || (e.cfg = {});
      out.push({ key: 'fx:' + e.uid, role: 'Summoned', rank: r, power: p.uid, fx: e.uid, budget: 15 * r, maxPl: r, from: `${p.name || 'Summon'} (Summon ${r})`, name: cfg.text || '',
        link: cfg.minion, put: (id) => { cfg.minion = id; }, rename: (v) => { cfg.text = v; } });
    }
    return out;
  }
  // Every minion of a hero, and what it's chosen for, in order: { owner, slot, kid }. A slot with no kid has none
  // chosen; a kid with no slot isn't chosen for anything. A slot only ever has a minion its own character made, and
  // a minion is only in one. A sidekick's own minions follow it; minions can't have any themselves (p.139, 180), so
  // a slot of theirs is `barred`. (Before the choice was kept on the slot, the minion named its slot, as `ally`: that
  // still counts for a slot where none has been chosen since.) The open character is S itself, not a copy.
  let curRows = [];
  function minionRows(hero) {
    const out = [], seen = new Set([hero.id]);
    (function add(owner, barred) {
      const kids = SHELL.alliesOf(owner).filter((k) => !seen.has(k.id)).map((k) => (S && k.id === S.id ? S : k)).sort((x, y) => (x.id < y.id ? -1 : 1));
      kids.forEach((k) => seen.add(k.id));
      const slots = allySlots(owner), got = new Map(), free = new Set(kids);
      const give = (slot, kid) => { if (kid) { got.set(slot, kid); free.delete(kid); } };
      for (const slot of slots) if (slot.link) give(slot, kids.find((k) => k.id === slot.link && free.has(k)));
      for (const slot of slots) if (slot.link === undefined) give(slot, kids.find((k) => k.ally === slot.key && free.has(k)));
      for (const slot of slots) {
        const kid = got.get(slot) || null;
        out.push({ owner, slot, kid, barred });
        if (kid) add(kid, slot.role !== 'Sidekick');
      }
      for (const kid of kids) if (free.has(kid)) { out.push({ owner, slot: null, kid, barred: false }); add(kid, false); }
    })(hero, false);
    return out;
  }
  const kidName = (k) => k.name || 'Unnamed minion';
  // Open a hero, or one of its minions, at a page. Moving around within a family doesn't fill up the browser's history.
  let openTab = null;
  function openAt(id, tab) {
    if (SHELL.current && SHELL.current.id === id) { goTab(tab); return; }
    save(); openTab = tab; SHELL.openById(id, { replace: true });
  }
  const openMinions = () => openAt(SHELL.rootOf(S).id, 'minions');
  // Save a change to one of the family. (The open character is saved by the commit that follows.)
  const keep = (c) => { if (c !== S) SHELL.saveOther(c); };
  // Choose a minion for a slot (null: none). If it's chosen for another, the two slots trade.
  function chooseMinion(row, kid) {
    const was = row.kid, other = kid && curRows.find((r) => r !== row && r.slot && r.kid === kid);
    const set = (slot, k) => { slot.put(k ? k.id : ''); slot.rename(k ? k.name || '' : ''); };
    if (kid === was) return;
    if (other) set(other.slot, was);
    set(row.slot, kid); keep(row.owner);
  }
  // Make a new minion, chosen for a slot. Returns its id. (It's named after the slot or its hero, and numbered if
  // that name's taken.)
  function createMinion(row) {
    save();
    const { owner, slot } = row, role = slot.role === 'Summoned' ? 'summoned minion' : slot.role.toLowerCase();
    const names = new Set(curRows.filter((r) => r.kid && r.owner === owner).map((r) => r.kid.name));
    const base = (!row.kid && slot.name) || (owner.name ? `${owner.name}’s ${role}` : cap(role));
    let name = base; for (let n = 2; names.has(name); n++) name = `${base} ${n}`;
    const id = SHELL.newAlly(owner, { name, pl: Math.max(1, Math.min(int(owner.pl) || 1, slot.maxPl)), budget: slot.budget, rules: owner.rules, rulesName: owner.rulesName });
    slot.put(id); slot.rename(name); keep(owner);
    return id;
  }
  // On an advantage or a Summon effect: the list that chooses its minion, from those this character has made, or
  // makes a new one (the Minions tab then flashes), with a link to the one chosen.
  function minionSelect(key) {
    const row = curRows.find((r) => r.slot && r.owner === S && r.slot.key === key);
    if (!row) return null;
    const { slot, kid } = row, what = slot.role === 'Sidekick' ? 'sidekick' : 'minion';
    if (row.barred) return h('div', { class: 'mn-warn' }, '⚠ Minions can’t have minions of their own.');
    const made = curRows.filter((r) => r.kid && r.owner === S);
    return h('div', { class: 'mn-choose' },
      sel('mn-choose:' + key, kid ? kid.id : '', [['', kid ? `No ${what}` : `Choose a ${what}…`]]
        .concat(made.map((r) => [r.kid.id, kidName(r.kid) + (r !== row && r.slot ? ` (${r.slot.from})` : '')]), [['+', `+ Create a new ${what}`]]),
      (v) => { if (v === '+') createMinion(row); else chooseMinion(row, v ? made.find((r) => r.kid.id === v).kid : null); },
      { class: 'mn-sel' + (kid ? '' : ' none'), 'aria-label': `Which ${what} this is for` }),
      kid ? h('button', { type: 'button', class: 'mn-go', title: `Open ${kidName(kid)} on the Minions tab`, 'aria-label': `Open ${kidName(kid)}`, onclick: () => openAt(kid.id, kidPage()) }, SHELL.icon('go')) : null);
  }
  // Show the advantage or effect a minion's chosen for.
  function goToSlot(row) {
    if (row.slot.fx) { openAt(row.owner.id, 'powers'); ui.pwNode = { type: 'effect', id: row.slot.fx }; MMBENCH.ask(); commit(); return; }
    ui.advPane = 'mine';
    openAt(row.owner.id, 'advantages');
    const el = document.querySelector(`[data-k="mn-choose:${row.slot.key}"]`), tr = el && el.closest('tr');
    if (tr) { tr.scrollIntoView({ block: 'nearest' }); tr.classList.remove('flash-issue'); void tr.offsetWidth; tr.classList.add('flash-issue'); }
  }
  // (what an advantage or effect says it's for goes with its minion. Once the minion's gone, not before: until then,
  // drawing its hero puts the name back.)
  const unname = (k) => { const r = curRows.find((x) => x.slot && x.kid && x.kid.id === k.id); if (r) { r.slot.rename(''); SHELL.saveOther(r.owner, true); } };
  // (from a minion's own pages, these go back to the overview first: it's about to stop being one, or to be gone)
  async function separateMinion(k) {
    if (!await CORE.ask(`${kidName(k)} will become a character of its own, on the character list. It can’t be made a minion again.`, { title: 'Make it a separate character?', ok: 'Separate' })) return;
    openMinions();
    const c = SHELL.loadChar(k.id); if (!c) return;
    delete c.parent; delete c.ally; keep(c); unname(k); commit();
  }
  const removeMinion = (k) => SHELL.deleteAlly(k, () => { if (S.id === k.id) openMinions(); }, () => unname(k));
  function removeGrant(row) {
    row.owner.advantages = row.owner.advantages.filter((a) => a !== row.slot.adv);
    keep(row.owner); commit();
  }
  const minionMenu = (row) => [
    ['Export…', () => SHELL.exportChar(row.kid, row.kid.name || 'minion'), 'Save it as a .json file'],
    ['Make it a separate character…', () => separateMinion(row.kid), 'Move it to the character list'],
    ['Delete…', () => removeMinion(row.kid)]];

  // What's wrong with a minion as its hero's: each a short line.
  function minionWarnings(row) {
    const { slot, kid, barred } = row, out = [];
    if (barred) out.push(`Minions can’t have minions of their own${kid ? '' : ', so this can’t have one'}.`);
    if (!slot) return out;
    if (slot.role === 'Summoned' && kid && int(kid.pl) > slot.maxPl) out.push(`Its power level can’t be higher than its Summon rank (${slot.maxPl}).`);
    else if (kid && int(kid.pl) > slot.maxPl) out.push(`Its power level is above ${row.owner.name || 'its hero'}’s (${slot.maxPl}).`);
    if (slot.role === 'Sidekick') {
      const own = R.totals(row.owner).total;
      if (slot.budget >= own) out.push(`A sidekick’s points (${slot.budget}) must be less than its hero’s (${own}).`);
    }
    return out;
  }
  // The overview: a card for each advantage or effect, with its minion if one's chosen, then the minions that
  // aren't chosen for anything.
  function viewMinions() {
    const rows = curRows, sidekick = S.advantages.some((a) => a.id === 'sidekick');
    const grant = (id) => { S.advantages.push({ id, ranks: 1, detail: '', uid: uid() }); commit(); };
    const cardOf = (row) => {
      const { owner, slot, kid, barred } = row, mine = owner.id === S.id;
      const t = kid ? R.totals(kid).total : 0, budget = kid ? (slot ? slot.budget : budgetOf(kid)) : slot.budget, over = t > budget;
      const breaks = kid ? R.checkLimits(kid).list.length : 0, warns = minionWarnings(row);
      const adv = slot && slot.adv, key = kid ? kid.id : owner.id + slot.key;
      const open = kid ? () => openAt(kid.id, kidPage()) : null;
      return h('article', { class: 'mn-card' + (kid ? '' : ' unbuilt') + (slot ? '' : ' loose'), 'data-minion': key },
        h('header', { class: 'mn-top' },
          kid ? h('button', { type: 'button', class: 'mn-art', tabindex: '-1', 'aria-hidden': 'true', onclick: open }, CORE.art(kid.art, '', kidName(kid))) : h('span', { class: 'mn-art', 'aria-hidden': 'true' }, CORE.art(null, '', '')),
          h('div', { class: 'mn-id' },
            kid ? h('button', { type: 'button', class: 'mn-name', onclick: open }, kidName(kid)) : h('b', { class: 'mn-name' }, slot.name || `No ${slot.role === 'Sidekick' ? 'sidekick' : 'minion'} yet`),
            h('div', { class: 'mn-tags' }, h('span', { class: 'chip mn-role' }, slot ? slot.role : 'Not chosen'), kid ? h('span', { class: 'muted small' }, `PL ${int(kid.pl)}`) : null,
              mine ? null : h('span', { class: 'muted small' }, `${kidName(owner)}’s`))),
          kid || adv ? SHELL.menuBtn(SHELL.icon('more'), () => (kid ? minionMenu(row) : []).concat(adv ? [[`Remove the ${slot.role} advantage`, () => removeGrant(row), kid ? 'The minion itself is kept' : null]] : []), 'More') : null),
        h('div', { class: 'mn-from' },
          slot ? h('span', {}, slot.from) : h('span', {}, 'Choose it on an advantage or Summon effect to use it.'),
          adv ? h('label', { class: 'mn-rank' }, 'Rank', stepper('mn-r:' + key, slot.rank, (v) => { adv.ranks = v; keep(owner); }, 1, null, `${slot.role} rank`)) : null,
          slot && slot.fx ? h('button', { class: 'linkish small', onclick: () => goToSlot(row) }, 'Go to the power') : null),
        kid ? h('div', { class: 'mn-pts' }, h('div', { class: 'meter', role: 'img', 'aria-label': `${t} of ${pts(budget)} spent` }, h('span', { class: over ? 'over' : '', style: `width:${Math.min(100, 100 * t / Math.max(1, budget))}%` })),
          h('span', { class: over ? 'over' : '' }, `${t} / ${pts(budget)}`)) : h('div', { class: 'mn-pts muted' }, `${pts(budget)} to spend`),
        breaks ? h('div', { class: 'mn-warn bad' }, `⚠ ${breaks} limit break${breaks > 1 ? 's' : ''}`) : null,
        warns.map((w) => h('div', { class: 'mn-warn' }, '⚠ ' + w)),
        h('footer', { class: 'mn-acts' },
          kid ? h('button', { class: 'btn small primary', onclick: open }, 'Open')
            : barred ? null : h('button', { class: 'btn small primary', onclick: () => openAt(createMinion(row), 'abilities') }, 'Create'),
          slot && adv ? h('button', { class: 'linkish small', title: 'Choose which minion it’s for', onclick: () => goToSlot(row) }, 'Go to the advantage') : null));
    };
    const granted = rows.filter((r) => r.slot), loose = rows.filter((r) => !r.slot);
    return [h('section', { class: 'card mn-over' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Minions'), h('span', { class: 'row' },
        h('button', { class: 'btn small', title: 'Take another Minion advantage (1 point per rank)', onclick: () => grant('minion') }, '+ Minion'),
        sidekick ? null : h('button', { class: 'btn small', title: 'Take the Sidekick advantage (1 point per rank)', onclick: () => grant('sidekick') }, '+ Sidekick'))),
      granted.length ? h('div', { class: 'mn-grid' }, granted.map(cardOf)) : h('p', { class: 'muted', style: 'margin:0' }, 'Nothing grants a minion.')),
    loose.length ? h('section', { class: 'card mn-over' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Not chosen'), h('span', { class: 'sub' }, 'Not chosen for any advantage or effect')),
      h('div', { class: 'mn-grid' }, loose.map(cardOf))) : null];
  }
  // The strip under the tabs on the Minions tab: the overview and each minion, then (with one open) its name,
  // points and pages.
  const MINION_PAGES = [['sheet', 'Sheet'], ['abilities', 'Abilities & Defenses'], ['skills', 'Skills'], ['advantages', 'Advantages'], ['powers', 'Powers'], ['bio', 'Biography']];
  function minionStrip(root, rows, ctx) {
    const pages = minionPages(ctx.d), page = pageNow(ctx.d);
    const open = S.id !== root.id, row = open ? rows.find((r) => r.kid === S) : null, slot = row && row.slot;
    const chips = h('div', { class: 'mn-chips', role: 'tablist', 'aria-label': 'Minions', 'data-scroll': 'mn-chips' },
      h('button', { type: 'button', role: 'tab', class: 'mn-chip' + (open ? '' : ' on'), 'aria-selected': open ? 'false' : 'true', 'data-k': 'mnc:all', onclick: openMinions }, 'Overview'),
      rows.map((r) => {
        if (!r.kid) return r.barred ? null : h('button', { type: 'button', class: 'mn-chip new', 'data-k': 'mnc:' + r.owner.id + r.slot.key, title: `Create a minion: ${r.slot.from}, ${pts(r.slot.budget)}`, onclick: () => openAt(createMinion(r), 'abilities') }, '+ ', r.slot.name || r.slot.role);
        const k = r.kid, on = k === S;
        return h('button', { type: 'button', role: 'tab', class: 'mn-chip' + (on ? ' on' : '') + (r.slot ? '' : ' loose'), 'aria-selected': on ? 'true' : 'false', 'data-k': 'mnc:' + k.id,
          title: r.slot ? r.slot.from : 'Not chosen for anything', onclick: () => { if (!on) openAt(k.id, open ? ui.tab : kidPage()); } }, CORE.art(k.art, '', ''), h('span', {}, kidName(k)));
      }));
    if (!open) return chips;
    const { t } = ctx, budget = budgetOf(S), over = t.total > budget, warns = row ? minionWarnings(row) : [];
    return [chips, h('div', { class: 'mn-head' },
      SHELL.avatar(),
      textIn('mn-name', S.name, (v) => { S.name = v; if (slot) { slot.rename(v); SHELL.saveOther(row.owner, true); } }, { class: 'mn-name-in', placeholder: 'Minion name', 'aria-label': 'Minion name' }),
      h('span', { class: 'chip mn-role', title: slot ? slot.from : 'Choose it on an advantage or Summon effect to use it' }, slot ? slot.role : 'Not chosen'),
      h('label', { class: 'mn-rank', title: 'Power level: sets the limits' }, 'PL', stepper('mn-pl', int(S.pl), (v) => S.pl = v, 1, null, 'Power level')),
      slot ? null : h('label', { class: 'mn-rank' }, 'Budget', stepper('mn-budget', int(S.budget), (v) => S.budget = v, 0, null, 'Budget')),
      h('span', { class: 'mn-total' + (over ? ' over' : ''), title: slot ? `Its budget comes from ${slot.from}` : null }, h('b', {}, t.total), ` / ${pts(budget)}`),
      warns.length ? h('span', { class: 'mn-flag', title: warns.join('\n') }, '⚠') : null,
      h('div', { class: 'mn-pages', role: 'tablist', 'aria-label': `${kidName(S)}’s pages` }, pages.map((n) =>
        h('button', { type: 'button', role: 'tab', class: page === n.id ? 'on' : '', 'aria-selected': page === n.id ? 'true' : 'false', 'data-k': 'mnp:' + n.id,
          title: n.icon ? n.label : null, 'aria-label': n.icon ? SHELL.tabName(n) : null, onclick: () => goPage(n.id) }, n.icon ? SHELL.tabFace(n) : n.label))),
      SHELL.menuBtn(SHELL.icon('more'), () => [
        ['Print…', printDialog, 'Print this minion’s sheet'],
        ['Copy as text', () => copyText(statText(S, false), 'Stat block')],
        ['Earlier versions…', SHELL.showVersions, 'Restore this minion as it was earlier']].concat(minionMenu({ kid: S })), `More for ${kidName(S)}`))];
  }
  // The Minions tab flashes when the hero gains a minion, or something that grants one (not when a hero that has some is opened).
  const FLASH_MS = 3200;
  let minionKeys = { id: null, keys: [] }, flashAt = 0;
  function noteMinions(root, rows, onTab) {
    const keys = rows.filter((r) => r.slot && !r.barred).map((r) => r.owner.id + r.slot.key).concat(rows.filter((r) => r.kid).map((r) => r.kid.id));
    if (minionKeys.id === root.id && !onTab && keys.some((k) => !minionKeys.keys.includes(k))) {
      flashAt = Date.now();
      setTimeout(() => { if (Date.now() - flashAt >= FLASH_MS) document.querySelectorAll('.app-tabs .tab.flash').forEach((x) => x.classList.remove('flash')); }, FLASH_MS + 50);
    } else if (minionKeys.id !== root.id || onTab) flashAt = 0;
    minionKeys = { id: root.id, keys };
  }
  // (with too little room for every tab, the row scrolls: bring the flashing one, or the open one, into view)
  function showMinionTab() {
    const tab = document.querySelector('#app .app-tabs .tab[data-tab="minions"]'), nav = tab && tab.parentElement;
    if (tab && (tab.classList.contains('flash') || tab.classList.contains('on')) && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = nav.scrollWidth;
  }
  // The sheet's equipment, in stat-block lines, with the equipment points used and available.
  function equipmentCard(t) {
    const gear = S.powers.filter((p) => p.equip);
    if (!gear.length) return null;
    return h('section', { class: 'card equip-card' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Equipment'), h('span', { class: 'sub' + (t.ep.used > t.ep.have ? ' over' : '') }, `${t.ep.used} / ${t.ep.have} equipment points`)),
      h('div', { class: 'block' }, powerBlock(gear)));
  }
  function powersCard(t, d) {
    const view = ui.pwView === 'text' ? 'text' : 'cards';
    const mine = S.powers.filter((p) => !p.equip);
    const seg = mine.length ? h('span', { class: 'seg no-print', role: 'group', 'aria-label': 'Powers layout' },
      [['cards', 'Cards'], ['text', 'Stat block']].map(([k, l]) => h('button', { class: view === k ? 'on' : '', 'aria-pressed': view === k ? 'true' : 'false', onclick: () => { ui.pwView = k; commit(); } }, l))) : null;
    const content = !mine.length ? h('p', { class: 'muted' }, 'No powers yet — add some on the Powers tab.')
      : view === 'text' ? h('div', { class: 'block' }, powerBlock())
      : [h('div', { class: 'pplay masonry no-print' }, mine.map((p) => playPower(p, d))), h('div', { class: 'block print-only' }, powerBlock())];
    return h('section', { class: 'card powers-card' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Powers'), h('span', { class: 'row' }, seg, h('span', { class: 'sub' }, `${pts(t.pw)}`))),
      content);
  }

  // ------------------------------------------------------------ offense
  function findEffect(uid) {
    for (const p of S.powers) for (const e of p.effects) if (e.uid === uid) return { p, e };
    return null;
  }
  // ------------------------------------------------------------ attack maneuvers (p.249–250)
  // Four trades you can declare as you attack, until the start of your next turn: Accurate Attack (effect for
  // attack) or Power Attack (attack for effect), and All-out Attack (defense for attack) or Defensive Attack
  // (attack for defense). Anyone can trade up to 2, or up to 5 with the advantage of the same name. One of each pair
  // can be in use at once. The Sheet's attacks and active defenses show the result; the power level limits are
  // worked out without them.
  const MANEUVERS = [
    { id: 'accurate', pair: 'ae', name: 'Accurate', adv: 'accurate-attack', say: '+ attack, − effect' },
    { id: 'power', pair: 'ae', name: 'Power', adv: 'power-attack', say: '− attack, + effect' },
    { id: 'allout', pair: 'ad', name: 'All-out', adv: 'all-out-attack', say: '+ attack, − Dodge and Parry' },
    { id: 'defensive', pair: 'ad', name: 'Defensive', adv: 'defensive-attack', say: '− attack, + Dodge and Parry' },
  ];
  const mnvHas = (m) => S.advantages.some((a) => a.id === m.adv);
  const mnvMax = (m) => mnvHas(m) ? 5 : 2;
  const mnvOn = () => { const mv = S.track.mnv || {}; return MANEUVERS.filter((m) => mv[m.pair] && mv[m.pair].k === m.id).map((m) => ({ m, n: Math.min(int(mv[m.pair].n), mnvMax(m)) })); };
  // What they do to each attack, and to Dodge and Parry, within the book's limits (js/mm/rules.js maneuverAttack).
  const mnvIds = () => mnvOn().map(({ m, n }) => ({ id: m.id, n }));
  const activeDefs = (d) => [d.defs.Dodge, d.defs.Parry];
  const mnvDefense = (d) => R.maneuverDefense(d.attacks, mnvIds(), activeDefs(d));
  function mnvAttack(a0, d) {
    const { attack, trades } = R.maneuverAttack(a0, mnvIds(), activeDefs(d)), shown = Math.abs(mnvDefense(d));
    // (an attack that can't trade as much as another says what Dodge and Parry get if it's the one you make)
    const notes = MANEUVERS.filter((m) => trades[m.id]).map((m) => `${m.name} Attack ${trades[m.id]}`
      + (m.pair === 'ad' && trades[m.id] < shown ? ` (Dodge and Parry only ${m.id === 'allout' ? '–' : '+'}${trades[m.id]})` : ''));
    return { a: attack, notes };
  }
  function setManeuver(m, n) {
    const mv = S.track.mnv || (S.track.mnv = {});
    if (n <= 0) delete mv[m.pair]; else mv[m.pair] = { k: m.id, n: Math.min(n, mnvMax(m)) };
    commit();
  }
  function maneuverBar() {
    const on = mnvOn();
    const chip = (m) => {
      const cur = on.find((x) => x.m === m), max = mnvMax(m);
      const other = on.find((x) => x.m.pair === m.pair && x.m !== m);
      const title = `${m.name} Attack: ${m.say}, up to ${max} (${mnvHas(m) ? `with the ${m.name} Attack advantage` : `5 with the ${m.name} Attack advantage`}). Lasts until the start of your next turn (p.${m.id === 'power' ? 250 : 249}).${other ? `\nReplaces ${other.m.name} Attack.` : ''}`;
      return h('span', { class: 'mnv' + (cur ? ' on' : '') },
        h('button', { type: 'button', class: 'mnv-t', 'aria-pressed': cur ? 'true' : 'false', title, onclick: () => setManeuver(m, cur ? 0 : max) }, m.name),
        cur ? h('span', { class: 'mnv-n' },
          h('button', { type: 'button', 'aria-label': `Less ${m.name} Attack`, onclick: () => setManeuver(m, cur.n - 1) }, '−'),
          h('b', { title: `Trading ${cur.n}` }, cur.n),
          h('button', { type: 'button', 'aria-label': `More ${m.name} Attack`, disabled: cur.n >= max, onclick: () => setManeuver(m, cur.n + 1) }, '+')) : null);
    };
    return h('div', { class: 'mnv-bar no-print' }, h('span', { class: 'idle-l', title: 'Maneuvers you can declare as you attack (p.249–250). They last until the start of your next turn.' }, 'Maneuvers'),
      MANEUVERS.map(chip),
      on.length ? h('button', { type: 'button', class: 'mnv-clear', title: 'Stop all maneuvers (they end at the start of your next turn)', onclick: () => { S.track.mnv = {}; commit(); } }, 'Clear') : null);
  }
  function offenseCard(d) {
    const pl = int(S.pl), viol = R.violations(S, d);
    const rows = d.attacks.map((a0) => {
      // (the limits are checked on the attack as built; what's shown, and rolled, includes any maneuvers)
      const mv = mnvAttack(a0, d), a = mv.a;
      const lv = viol.find((x) => x.key === 'atk:' + a.key);
      const total = a0.check ? (a0.attack == null ? null : a0.attack + a0.rank) : a0.rank, max = a0.check ? 2 * pl : pl;
      const src = a.uid ? findEffect(a.uid) : null;
      const name = src ? effTitle(src.p, src.e) : a.name, from = src && name !== src.p.name ? src.p.name : null;
      const area = src && (src.e.mods || []).find((m) => m.id === 'area');
      // Three columns, to fit half the sheet: the attack (range, reach and extras under it), the roll and what it's
      // against, and the effect with its DC and power level limit.
      const extras = src ? (() => {
        // (a split range shows its distances on its ranged row only)
        const rng = R.effectMeasures(src.e, measCtx).find((m) => (m.label === 'Range' && a.range === 'ranged') || (m.label === 'Reach' && a.range === 'close'));
        const ft = rng && rng.label === 'Range' ? (rng.value.replace(/^at rank \d+: /, '').match(/[\d,]+ ft/g) || []) : [];
        const mods = (src.e.mods || []).filter((m) => !['increased-range', 'reduced-range', 'area', 'attack'].includes(m.id)).map((m) => { const md = R.modDef(src.e.eff, m); return md ? (md.custom ? m.label || 'Custom' : md.name) : null; }).filter(Boolean);
        return [ft.length === 3 ? h('span', { title: rng.value }, `${ft[0].replace(' ft', '')} / ${ft[1].replace(' ft', '')} / ${ft[2]}`) : rng ? rng.value : null].concat(mods).filter(Boolean);
      })() : a.key === 'grab' ? ['hold: Strength vs their Strength or Dodge'] : [];
      return h('tr', { class: a.blocked ? 'blocked' : '' },
        h('td', {}, h('div', { class: 'atk-n' }, name),
          h('div', { class: 'atk-sub' }, [from, `${RANGE_NAMES[a.range]}${area ? ` · ${area.text || 'Burst'} area` : ''}`].filter(Boolean).join(' · ')),
          extras.length ? h('div', { class: 'atk-x' }, extras.map((x, i) => [i ? ' · ' : '', x])) : null,
          a.blocked ? h('div', { class: 'atk-sub over' }, `Not while ${a.blocked} is active (homebrew)`) : null,
          mv.notes.length ? h('div', { class: 'atk-sub atk-mnv' }, mv.notes.join(' · ')) : null),
        h('td', { class: 'atk-roll' + (a.attack !== a0.attack ? ' mnv-changed' : '') }, a.check ? (a.attack == null ? '—' : rollBtn(name + ' attack', a.attack, 'attack', srcText(a.atkSrc)))
          : h('span', { class: 'muted small', title: area ? `Targets in the area may make a Dodge check (DC ${10 + a.rank}) for half effect.` : 'Perception range: hits anyone you can perceive.' }, area ? 'area' : 'auto-hit'),
          a.check ? h('div', { class: 'atk-vs muted small' }, `vs ${a.range === 'close' ? 'Parry' : 'Dodge'}`) : null),
        h('td', { class: a.rank !== a0.rank ? 'mnv-changed' : null }, h('div', { class: 'atk-eff' }, tip(`${a.effect} ${a.rank}`, a.rankSrc),
            total == null ? null : h('span', { class: 'atk-lim ' + (total > max ? 'over' : 'faint') }, h('span', { class: lv ? 'tip' : '', limit: lv || null, title: lv ? null : 'Power level limit: attack + effect against 2 × PL (or effect against PL with no attack roll)' }, `PL ${total}/${max}`))),
          a.resist ? h('div', { class: 'atk-sub atk-res' }, `${a.resist}${a.dc != null ? ` DC ${a.dc}` : ''}`) : null));
    });
    for (const df of d.deflects) rows.push(h('tr', {}, h('td', {}, h('div', { class: 'atk-n' }, df.name), h('div', { class: 'atk-sub' }, 'Deflect — protect someone else')),
      h('td', { class: 'atk-roll' }, rollBtn(df.name + ' (Deflect)', df.value, 'attack', srcText(df.src)), h('div', { class: 'atk-vs muted small' }, 'vs attack')), h('td', { class: 'small' }, 'Replaces their Dodge/Parry')));
    // Attack modes of arrays that are set to something else: one click switches the array over.
    const idle = [];
    for (const p of S.powers) for (const g of groupsOf(p)) if (g.arr) for (const x of g.modes) {
      const cur = R.activeMode(g.arr);
      if (x.m === cur || !x.fx.some((e) => R.targetsOthers(e))) continue;
      idle.push(h('button', { class: 'idle-mode ' + arrClass(g.ai), title: `${p.name || 'Power'} is set to ${R.modeLabel(p, cur)}. Switch it to ${R.modeLabel(p, x.m)} (a free action).`, onclick: () => setMode(g.arr, x.m) },
        h('span', { class: 'im-n' }, R.modeLabel(p, x.m)), h('span', { class: 'im-s' }, `${modeSub(x)} · ${p.name || 'array'}`), h('span', { class: 'im-go', 'aria-hidden': 'true' }, '⇄')));
    }
    return h('section', { class: 'card offense-card' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Attacks')),
      rows.length ? h('div', { class: 'scroll' }, h('table', { class: 'atk-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Attack'), h('th', {}, 'Roll'), h('th', {}, 'Effect'))),
        h('tbody', {}, rows))) : h('p', { class: 'muted' }, 'No attacks.'),
      d.attacks.some((a) => a.check && a.attack != null) ? maneuverBar() : null,
      idle.length ? h('div', { class: 'idle no-print' }, h('span', { class: 'idle-l' }, 'Other array modes'), idle) : null);
  }

  // ------------------------------------------------------------ the Sheet
  // Extra effort's cost (p.19): fatigued, then exhausted if you were fatigued, then incapacitated if you were
  // exhausted. It's applied when you use it; the book has it start with your next turn.
  const effortNext = () => hasCond('incapacitated') ? null : hasCond('exhausted') ? 'incapacitated' : hasCond('fatigued') ? 'exhausted' : 'fatigued';
  function useExtraEffort() {
    const nx = effortNext(), tr = S.track;
    if (!nx) return;
    if (nx === 'exhausted') tr.conds = tr.conds.filter((c) => c !== 'fatigued');
    if (!tr.conds.includes(nx)) tr.conds = tr.conds.concat(nx);
    commit();
  }
  // Minions, sidekicks and summoned creatures have no victory points of their own (p.139).
  const hasVP = () => SHELL.rootOf(S).id === S.id;
  // Spend or gain a victory point (on the Sheet's tile, and in its list of uses).
  const vpButtons = (after) => h('span', { class: 'hp-btns' },
    h('button', { class: 'btn small', disabled: int(S.track.hero) <= 0, 'aria-label': 'Spend a victory point', title: 'Spend one', onclick: () => { S.track.hero = Math.max(0, int(S.track.hero) - 1); commit(); if (after) after(); } }, '−'),
    h('button', { class: 'btn small', 'aria-label': 'Gain a victory point', title: 'Gain one', onclick: () => { S.track.hero = int(S.track.hero) + 1; commit(); if (after) after(); } }, '+'));
  // The book's text for victory points or extra effort, in a panel beside its tile. It stays open while you spend
  // or gain points from it; a click elsewhere, Escape, or scrolling the page closes it.
  let corePopEl = null;
  function closeCorePop() {
    if (!corePopEl) return;
    const el = corePopEl; corePopEl = null; el.remove();
    document.querySelectorAll('.core-info[aria-expanded]').forEach((x) => x.removeAttribute('aria-expanded'));
    removeEventListener('pointerdown', corePopEl_out, true); removeEventListener('keydown', corePopEl_key, true); removeEventListener('scroll', corePopEl_scroll, true);
  }
  const corePopEl_out = (ev) => { if (corePopEl && !corePopEl.contains(ev.target) && !ev.target.closest('.core-info')) closeCorePop(); };
  const corePopEl_key = (ev) => { if (ev.key === 'Escape' && corePopEl) { ev.preventDefault(); ev.stopPropagation(); const k = corePopEl.dataset.k; closeCorePop(); const t = document.querySelector(`.core-info[data-k="${k}"]`); if (t) t.focus({ preventScroll: true }); } };
  const corePopEl_scroll = (ev) => { if (corePopEl && !corePopEl.contains(ev.target)) closeCorePop(); };
  // (hover: true opens it only while the pointer is over its button or the panel; a click keeps it open)
  let corePopHide = 0;
  const corePopLeave = () => { clearTimeout(corePopHide); corePopHide = setTimeout(() => { if (corePopEl && !corePopEl.dataset.pinned) closeCorePop(); }, 220); };
  // The ⓘ in the corner of the victory points and extra effort tiles: hovering shows the rules, a click keeps them.
  const infoBtn = (key, tileSel, label) => h('button', { type: 'button', class: 'core-info', 'data-k': key, 'aria-haspopup': 'dialog', 'aria-label': label,
    onmouseenter: (ev) => corePop(ev.currentTarget.closest(tileSel), key, { hover: true }), onmouseleave: corePopLeave,
    onclick: (ev) => corePop(ev.currentTarget.closest(tileSel), key, { pin: true }) }, 'i');
  function corePop(tile, key, o) {
    clearTimeout(corePopHide);
    const hover = !!(o && o.hover), same = corePopEl && corePopEl.dataset.k === key;
    if (same && hover) return;
    if (same && !corePopEl.dataset.pinned && o && o.pin) { corePopEl.dataset.pinned = '1'; return; }
    closeCorePop();
    if (same) return;
    const r = (FULL.rules || {})[key];
    if (!r) return;
    const vp = key === 'victory-points';
    const vpNow = () => h('span', { class: 'core-pop-vp' }, h('b', {}, int(S.track.hero)), ' left', vpButtons(() => { const o = corePopEl && corePopEl.querySelector('.core-pop-vp'); if (o) o.replaceWith(vpNow()); }));
    corePopEl = h('div', { class: 'core-pop', role: 'dialog', 'aria-label': r.title, 'data-k': key },
      h('div', { class: 'core-pop-head' }, h('h2', {}, vp ? 'Victory points' : r.title), pg(r.page),
        vp ? vpNow() : null,
        h('button', { type: 'button', class: 'icon core-pop-x', 'aria-label': 'Close', onclick: closeCorePop }, '×')),
      h('div', { class: 'core-pop-body' }, richRules(r.text)));
    if (!hover) corePopEl.dataset.pinned = '1';
    const trig = tile.querySelector('.core-info'); if (trig) trig.setAttribute('aria-expanded', 'true');
    corePopEl.addEventListener('mouseenter', () => clearTimeout(corePopHide));
    corePopEl.addEventListener('mouseleave', corePopLeave);
    document.body.append(corePopEl);
    // (beside the tile, over the abilities; above or below it if there's no room at the side)
    const a = tile.getBoundingClientRect(), b = corePopEl.getBoundingClientRect(), m = 8;
    let left = a.right + m, top = a.top;
    if (left + b.width > innerWidth - m) left = Math.max(m, a.left - b.width - m);
    top = Math.max(m, Math.min(top, innerHeight - b.height - m));
    corePopEl.style.left = left + 'px'; corePopEl.style.top = top + 'px';
    addEventListener('pointerdown', corePopEl_out, true); addEventListener('keydown', corePopEl_key, true); addEventListener('scroll', corePopEl_scroll, true);
  }
  // Two columns, each a single stack so nothing leaves gaps beside it. Left, the character as numbers and state:
  // the condition panel, then every skill. Right, what the hero does: attacks beside one card of initiative,
  // victory points, abilities and defenses, then powers, advantages, movement.
  // How it moves, its size and the like, each as a line of text.
  function sheetMisc(d) {
    const misc = [];
    const table = !!(R.brew && R.brew.speed);
    if (!table) for (const m of d.moves) misc.push(`${m.mode}${m.distance ? ' (distance)' : ''} ${m.rank}`);
    for (const m of d.moves) if (table && m.distance) misc.push(`${m.mode} (distance rank) ${m.rank}`);
    if (d.size !== -2) misc.push(`Size rank ${d.size}`);
    if (d.lift) misc.push(`Lifting Strength ${(d.ab.STR || 0) + d.lift}`);
    if (d.quickness) misc.push(`Quickness ${d.quickness}`);
    return misc;
  }
  // In a narrow window, a part of the Sheet with nothing done to it yet says where to do it: what Edit is for there,
  // or null once something has been. (Condition has none: it's changed right where it is.)
  function editHint(part, d) {
    const zero = (o) => Object.values(o).every((v) => v === 0);
    const fresh = {
      // (Unarmed is always there: it only counts once something's made it better)
      attacks: () => d.attacks.every((a) => !a.uid && !a.attack && !a.rank) && !S.powers.some((p) => p.effects.some((e) => R.targetsOthers(e))) && 'add powers or equipment to attack with',
      abilities: () => zero(d.ab) && zero(d.defs) && 'set abilities and defenses',
      skills: () => !S.skills.some((r) => int(r.ranks) || r.spec) && !d.skills.some((x) => x.ranks || x.bonus) && 'add skill ranks',
      powers: () => !S.powers.some((p) => !p.equip) && 'add powers',
      advantages: () => !S.advantages.length && 'add advantages',
    };
    return (fresh[part] && fresh[part]()) || null;
  }
  function viewSheet({ t, d }) {
    const pl = int(S.pl), tr = S.track;
    // A rollable tile: hovering lights it up in its colour and puts a d20 at the number's top-right corner.
    const rollTile = (cls, key, label, value, roll, title, extra) => h('button', { type: 'button', class: 'st-tile ' + cls, title: `${title ? title + '\n\n' : ''}Roll d20 ${sign(roll)}`,
      'aria-label': `Roll ${label}, d20 ${sign(roll)}`, onclick: () => rollD20(label, roll, 'check') },
      h('span', { class: 'st-key' }, key), h('span', { class: 'st-label' }, extra || ''), h('span', { class: 'st-v' }, value, d20Icon('mark')));
    const abTiles = D.ABILITIES.map((a) => {
      const v = d.ab[a.id], base = int(S.abilities[a.id]);
      if (v == null) return h('div', { class: 'st-tile tr-' + a.id + ' absent' }, h('span', { class: 'st-key' }, a.id), h('span', { class: 'st-label' }, a.name), h('span', { class: 'st-v' }, '—'));
      return rollTile('tr-' + a.id + (v !== base ? ' boosted' : ''), a.id, a.name + ' check', v, v, [abText(a.id), srcText(d.abSrc[a.id])].filter(Boolean).join('\n\n'), a.name);
    });
    const vuln = hasCond('defenseless') ? 'defenseless' : hasCond('vulnerable') ? 'vulnerable' : null;
    // Defenses as tiles, like the abilities: active defenses show the DC attackers need (they roll, not you);
    // resistances roll on click. Anything changing a defense (Impervious, vulnerable, damage penalty) shows under it.
    const mnvD = mnvDefense(d);
    const defTiles = D.DEFENSES.map((df) => {
      const v = d.defs[df.id], info = DEF_INFO[df.id];
      const imm = (df.id === 'Fortitude' && immuneTo('fort-effects')) || (df.id === 'Will' && immuneTo('will-effects'));
      const active = info.kind === 'active' && typeof v === 'number';
      // (an All-out or Defensive Attack moves Dodge and Parry first; vulnerable then halves what's left)
      const mk = active ? { v: v + mnvD, k: mnvD } : { v, k: 0 };
      const eff = active && vuln ? (vuln === 'defenseless' ? 0 : Math.ceil(mk.v / 2)) : mk.v;
      const bruise = df.id === 'Toughness' && !damageOf(S) ? int(tr.bruise) : 0;
      const notes = [d.imperv[df.id] ? `Impervious ${d.imperv[df.id]}` : null, mk.k ? `${mk.k > 0 ? 'Defensive' : 'All-out'} ${sign(mk.k)}` : null, active && vuln ? cap(vuln) : null, bruise ? `–${bruise} damage` : null].filter(Boolean);
      const hurt = eff < v || bruise;
      const title = `${defText(df.id)}${srcText(d.defSrc[df.id]) ? '\n\n' + srcText(d.defSrc[df.id]) : ''}`;
      const cls = 'df-tile ' + (info.kind === 'active' ? 'df-act' : 'df-res') + ' tr-' + df.id + (hurt ? ' hurt' : '');
      const label = notes.length ? notes.join(' · ') : info.vs.split(' — ')[0];
      if (active) return h('div', { class: 'st-tile ' + cls, title: `${title}\n\nAttackers need ${10 + eff} to hit you.` },
        h('span', { class: 'st-key' }, df.id), h('span', { class: 'st-label' }, h('span', { class: 'df-dc' }, `DC ${10 + eff}`), notes.length ? ' ' + notes.join(' · ') : ''),
        h('span', { class: 'st-v' }, eff));
      if (imm || v == null) return h('div', { class: 'st-tile absent ' + cls, title },
        h('span', { class: 'st-key' }, df.id), h('span', { class: 'st-label' }, imm ? 'Immune' : label), h('span', { class: 'st-v' }, imm ? 'Imm.' : '—'));
      return rollTile(cls, df.id, df.id + ' check', v - bruise, v - bruise, title, label);
    });
    // Every skill, in the book's order. With ranks, or usable untrained, it has its roll; a trained-only skill
    // you have no ranks in, or a specialty skill (Close Combat, Expertise…) with no specialty yet, says so instead.
    const all = d.skills.concat(d.untrained);
    // A row: an edge in the skill's ability colour (solid when you have ranks), the name (with its ranks), the
    // ability as a small chip, and the roll.
    const skillRow = (s) => h('div', { class: 'sk-row tr-' + s.ab + (s.ranks ? ' trained' : ' untrained') },
      h('span', { class: 'sk-n' }, s.label, s.ranks ? h('span', { class: 'sk-rk' }, `${s.ranks} rank${s.ranks === 1 ? '' : 's'}`) : null),
      h('span', { class: 'sk-ab' }, s.ab),
      rollBtn(s.label, s.total, 'check', srcText(s.src), s.ab));
    const noRoll = (sd, why, tip) => h('div', { class: 'sk-row untrained no-roll tr-' + sd.ab, title: tip },
      h('span', { class: 'sk-n' }, sd.id), h('span', { class: 'sk-why' }, why));
    const skillRows = [];
    for (const sd of D.SKILLS) {
      const st = (T.skills || {})[sd.id], trainedOnly = !!(st && st.trained);
      if (sd.spec) {
        const mine = all.filter((x) => x.label.startsWith(sd.id + ':') && x.ranks > 0);
        if (mine.length) mine.forEach((x) => skillRows.push(skillRow(x)));
        else skillRows.push(noRoll(sd, 'no specialty', `${sd.id} is taken for a particular specialty (pick one on the Skills tab).`));
        continue;
      }
      const s = all.find((x) => x.label === sd.id);
      if (s && (s.ranks > 0 || !trainedOnly)) skillRows.push(skillRow(s));
      else skillRows.push(noRoll(sd, 'trained only', `${sd.id} can only be used with at least 1 rank.`));
    }
    const advs = S.advantages.map((a) => ({ a, def: R.ADV[a.id] })).filter((x) => x.def).sort((x, y) => x.def.name.localeCompare(y.def.name));
    const misc = sheetMisc(d);
    const nTrained = d.skills.filter((x) => x.ranks > 0).length;
    const skillsCard = card('Skills', `${nTrained ? `${nTrained} trained · ` : ''}${pts(t.sk)}`, h('div', { class: 'sk-list' }, skillRows));
    const advCard = card('Advantages', `${pts(t.adv)}`, advs.length ? h('div', { class: 'adv-play' }, advs.map(({ a, def }) => h('div', { class: 'ap' },
      h('div', { class: 'ap-n' }, def.name, def.ranked && Math.max(1, int(a.ranks)) > 1 ? ` ${Math.max(1, int(a.ranks))}` : '', a.detail ? h('span', { class: 'muted ut' }, ` (${a.detail})`) : null),
      h('div', { class: 'ap-d' }, richRules(advText(def)))))) : h('p', { class: 'muted', style: 'margin:0' }, 'None.'));
    // Abilities and defenses in one card, half each, with initiative and victory points down its left edge.
    const abdefCard = h('section', { class: 'card abdef-card' },
      h('div', { class: 'abdef' },
        // Initiative and victory points, stacked down the card's left edge.
        h('div', { class: 'abdef-core' },
          rollTile('core', 'Initiative', 'Initiative', sign(d.initiative), d.initiative, srcText(d.initSrc)),
          // (victory points and extra effort each have an ⓘ for the book's list of what they can do)
          !hasVP() ? null : h('div', { class: 'st-tile core vp-tile' },
            h('span', { class: 'st-key' }, 'Victory points'),
            h('span', { class: 'st-v' }, int(tr.hero)),
            vpButtons(),
            infoBtn('victory-points', '.vp-tile', 'Victory points: what you can spend them on')),
          // (its rules show while the pointer is on the ⓘ, and stay open when it's clicked)
          h('div', { class: 'st-tile core ee-tile' + (hasCond('incapacitated') ? ' absent' : '') },
            (() => { const nx = effortNext(); return h('button', { type: 'button', class: 'ee-use', disabled: !nx, title: nx ? `Use extra effort: you become ${nx}.\n(The book applies it at the start of your next turn${hasVP() ? '; spending a victory point then removes it' : ''}.)` : 'You’re incapacitated.',
              onclick: useExtraEffort }, h('span', { class: 'st-key' }, 'Use extra effort'), h('span', { class: 'ee-cost' }, nx ? `→ ${nx}` : 'incapacitated')); })(),
            infoBtn('extra-effort', '.ee-tile', 'Extra effort: the full rules'))),
        h('div', { class: 'abdef-half' }, h('div', { class: 'card-head' }, h('h2', {}, 'Abilities')), h('div', { class: 'st-grid' }, abTiles)),
        h('div', { class: 'abdef-half' }, h('div', { class: 'card-head' }, h('h2', {}, 'Defenses')),
          h('div', { class: 'df-body' },
            h('div', { class: 'df-group act' }, h('span', {}, 'Active'), h('span', { class: 'muted' }, 'attackers roll vs 10 + rank')),
            h('div', { class: 'df-tiles act' }, defTiles.slice(0, 2)),
            h('div', { class: 'df-group res' }, h('span', {}, 'Resistances'), h('span', { class: 'muted' }, 'you roll d20 + rank')),
            h('div', { class: 'df-tiles res' }, defTiles.slice(2))))));
    const miscCard = () => (misc.length ? card('Movement & other', null, h('p', { style: 'margin:0' }, misc.join(' • '))) : null);
    // In a narrow window, one part at a time (see sheetTabs).
    if (SHELL.compact()) {
      const parts = { cond: () => conditionPanel(d), attacks: () => offenseCard(d), abilities: () => abdefCard, skills: () => skillsCard, powers: () => powersCard(t, d),
        equip: () => equipmentCard(t), advantages: () => advCard, other: () => [miscCard(), brewCard(d)] };
      const part = sheetPart(d), hint = editHint(part, d);
      return h('div', { class: 'sheet mm-sheet sheet-v sheet-part', 'data-part': part },
        hint ? h('p', { class: 'edit-hint' }, 'Tap ', h('b', {}, 'Edit'), ` at the top to ${hint}.`) : null,
        // (an empty list's card would only say it's empty)
        hint && (part === 'powers' || part === 'advantages') ? null : parts[part]());
    }
    return h('div', { class: 'sheet mm-sheet sheet-v' },
      h('h1', { class: 'print-title' }, `${S.name || 'Unnamed hero'} — PL ${pl}`),
      h('div', { class: 'stack sv-left' },
        conditionPanel(d),
        skillsCard),
      h('div', { class: 'stack sv-right' },
        // Attacks and defenses side by side: what you do to them, and what they need to do to you.
        h('div', { class: 'sv-pair' }, offenseCard(d), abdefCard),
        powersCard(t, d), equipmentCard(t),
        advCard,
        miscCard(), brewCard(d)));
  }

  // ------------------------------------------------------------ PRINT
  // The printed sheet: its own layout, made for a table with pencils rather than squeezed from the screen.
  //   Page 1: who (name, picture, PL, points), abilities, defenses, initiative and victory points, every attack
  //           in one table, skills, the condition track to mark in pencil, advantages, movement, complications.
  //   Then:   powers and equipment, each effect with what you need in play (roll, DC, what happens), in two
  //           columns; every array mode is printed with its own numbers, with a box to tick the one in use.
  //   Then:   (optional) biography and notes, with ruled lines to write on; (optional) the full rules text of
  //           every advantage, effect and modifier the hero uses.
  // Built fresh each time it's printed (js/shell.js preparePrint). opts: { bio, rules, notes }.
  const PRINT_DEFAULTS = { bio: true, rules: false, notes: true };
  const printOpts = () => Object.assign({}, PRINT_DEFAULTS, ui.printOpts || {});
  // Print…: what to include besides the sheet itself (remembered), then the system's print dialog.
  async function printDialog() {
    const o = printOpts();
    const opt = (k, label, sub) => h('label', { class: 'pr-opt' }, h('input', { type: 'checkbox', checked: o[k] ? true : null, onchange: (e) => { o[k] = e.target.checked; } }),
      h('span', {}, h('b', {}, label), h('small', {}, sub)));
    const body = h('div', { class: 'pr-opts' },
      h('p', { class: 'ask-p' }, 'The sheet itself, then its powers and equipment, always print. Also include:'),
      opt('bio', 'Biography', 'Identity, appearance, personality, relationships, backstory and notes.'),
      opt('notes', 'Lines for notes', 'Ruled lines to write on during play.'),
      opt('rules', 'Rules reference', 'The full rules text of every advantage, effect, extra and flaw the hero uses. Adds pages.'));
    if (!await CORE.ask(body, { title: 'Print the character', ok: 'Print' })) return;
    ui.printOpts = o; store.set(UISTORE, JSON.stringify(ui));
    setTimeout(() => window.print(), 50);
  }
  // After the printout is on the page at its printed width (js/shell.js preparePrint): each two-column part is
  // packed like the sheet's powers on screen, every block going to whichever column is shorter so far, so the
  // columns come out even and the notes fill the shorter one.
  function printFit(view) {
    for (const flow of view.querySelectorAll('.pr-flow')) {
      const items = [...flow.children], cols = [h('div', { class: 'pr-col' }), h('div', { class: 'pr-col' })];
      flow.classList.add('packed'); flow.replaceChildren(...cols);
      cols[0].append(...items);
      const hs = items.map((it) => it.getBoundingClientRect().height);
      cols[0].replaceChildren();
      // (a block taller than most of a page can't sit in one column: those parts flow in columns instead, which
      // can split it)
      if (hs.some((x) => x * 25.4 / 96 > 250)) { flow.classList.remove('packed'); flow.replaceChildren(...items); continue; }
      const tot = [0, 0];
      items.forEach((it, i) => { const k = tot[0] <= tot[1] ? 0 : 1; cols[k].append(it); tot[k] += hs[i]; });
    }
  }
  function printSheet(o) {
    o = Object.assign(printOpts(), o || {});
    const t = R.totals(S), d = R.derive(S), pl = int(S.pl), bio = S.bio || {}, tr = S.track || {};
    const ctx = { size: d.size, str: d.ab.STR };
    const sec = (cls, title, sub, ...kids) => h('section', { class: 'pr-sec ' + cls }, h('h2', { class: 'pr-h' }, h('span', {}, title), sub ? h('span', { class: 'pr-sub' }, sub) : null), kids);
    const boxes = (n, labels) => h('span', { class: 'pr-boxes' }, Array.from({ length: n }, (_, i) => h('span', { class: 'pr-box' }, labels ? h('small', {}, labels[i]) : null)));
    const tick = (on, label) => h('span', { class: 'pr-tick' + (on ? ' on' : '') }, h('i'), label);
    const val = (v) => (v == null ? '—' : v);

    // --- header
    const who = [bio.realName, bio.identity ? `${bio.identity} identity` : null, bio.group].filter(Boolean).join(' · ');
    const header = h('header', { class: 'pr-head' },
      S.art ? h('img', { class: 'pr-art', src: S.art, alt: '' }) : null,
      h('div', { class: 'pr-id' }, h('h1', {}, S.name || 'Unnamed hero'), who ? h('div', { class: 'pr-who' }, who) : null),
      h('div', { class: 'pr-pl' }, h('span', { class: 'pr-k' }, 'Power level'), h('b', {}, pl)),
      h('div', { class: 'pr-pl' }, h('span', { class: 'pr-k' }, 'Points'), h('b', {}, `${t.total}`, h('small', {}, ` / ${budgetOf(S)}`)), int(S.bonus) ? h('small', { class: 'pr-bonus' }, `${int(S.budget)} + ${int(S.bonus)} bonus`) : null));

    // --- abilities, defenses, initiative and victory points
    const abil = h('div', { class: 'pr-abil' }, D.ABILITIES.map((a) => h('div', { class: 'pr-stat' + (d.ab[a.id] == null ? ' absent' : '') },
      h('span', { class: 'pr-k' }, a.id), h('b', {}, val(d.ab[a.id])), h('small', {}, a.name))));
    const defRow = (df) => {
      const v = d.defs[df.id], info = DEF_INFO[df.id], active = info.kind === 'active' && typeof v === 'number';
      const imm = (df.id === 'Fortitude' && immuneTo('fort-effects')) || (df.id === 'Will' && immuneTo('will-effects'));
      const note = [active ? `DC ${10 + v} to hit you` : null, d.imperv[df.id] ? `Impervious ${d.imperv[df.id]}` : null, imm ? 'immune' : null].filter(Boolean).join(' · ');
      return h('div', { class: 'pr-def' }, h('span', { class: 'pr-dn' }, df.id, note ? h('small', {}, note) : null), h('b', {}, imm ? 'Imm.' : val(v)));
    };
    const core = h('div', { class: 'pr-core' },
      h('div', { class: 'pr-stat wide' }, h('span', { class: 'pr-k' }, 'Initiative'), h('b', {}, d.initiative == null ? '—' : sign(d.initiative))),
      !hasVP() ? null : h('div', { class: 'pr-vp' }, h('span', { class: 'pr-k' }, 'Victory points'), h('span', { class: 'pr-vp-boxes' }, Array.from({ length: 8 }, () => h('i')))));
    const top = h('div', { class: 'pr-top' },
      h('div', { class: 'pr-block' }, h('h3', {}, 'Abilities'), abil),
      h('div', { class: 'pr-block' }, h('h3', {}, 'Defenses'), h('div', { class: 'pr-defs' }, D.DEFENSES.map(defRow))),
      h('div', { class: 'pr-block' }, core));

    // --- attacks: every way to hurt or hinder someone, with its roll, what it does and the DC they resist; an
    // array's other modes too (worked out as if each were in use), marked as such
    const modeData = (p, arr, m) => {
      const copy = JSON.parse(JSON.stringify(S)), cp = copy.powers.find((x) => x.uid === p.uid), ca = cp.arrays.find((x) => x.uid === arr.uid);
      ca.active = ca.modes[0].uid === m.uid ? null : m.uid;
      R.setRules(copy); const dd = R.derive(copy); R.setRules(S);
      return { dd, cp };
    };
    const allAttacks = d.attacks.slice(), seenAtk = new Set(d.attacks.map((a) => a.key));
    for (const p of S.powers) for (const arr of p.arrays || []) for (const m of arr.modes) {
      if (R.activeMode(arr) === m) continue;
      const { dd } = modeData(p, arr, m);
      for (const a of dd.attacks) if (!seenAtk.has(a.key) && R.modeEffects(p, m).some((e) => e.uid === a.uid)) { seenAtk.add(a.key); allAttacks.push(Object.assign({}, a, { mode: R.modeLabel(p, m) })); }
    }
    const atkRows = allAttacks.map((a) => {
      const src = a.uid ? findEffect(a.uid) : null;
      const name = src ? effTitle(src.p, src.e) : a.name, from = src && name !== src.p.name ? src.p.name : null;
      const mods = src ? (src.e.mods || []).filter((m) => !['increased-range', 'reduced-range', 'attack'].includes(m.id)).map((m) => { const md = R.modDef(src.e.eff, m); return md ? (md.custom ? m.label || 'Custom' : md.name) + (md.id === 'area' && m.text ? ` (${m.text})` : '') : null; }).filter(Boolean) : [];
      const rng = src ? R.effectMeasures(src.e, ctx).find((m) => m.label === 'Range' && a.range === 'ranged') : null;
      const notes = [a.mode ? `array mode: ${a.mode}` : null, a.part === 'reach' ? 'lower ranks only' : null, rng ? rng.value.replace(/ · /g, ', ') : null, a.key === 'grab' ? 'hold: Strength vs their Strength or Dodge' : null, a.blocked ? `not while ${a.blocked} is active` : null].concat(mods).filter(Boolean).join(' · ');
      return h('tr', {},
        h('td', { class: 'pr-an' }, h('b', {}, name + (a.part === 'reach' ? ` (${RANGE_NAMES[a.range].toLowerCase()})` : '')), from ? h('small', {}, from) : null),
        h('td', {}, RANGE_NAMES[a.range] || cap(a.range || '')),
        h('td', { class: 'pr-num' }, a.check ? (a.attack == null ? '—' : sign(a.attack)) : h('small', {}, 'no roll')),
        h('td', {}, a.check ? (a.range === 'close' ? 'Parry' : 'Dodge') : (a.area ? `Dodge DC ${10 + a.rank} for half` : '—')),
        h('td', {}, `${a.effect} ${a.rank}`),
        h('td', {}, a.dc != null ? [a.resist ? a.resist + ' ' : '', h('b', { class: 'pr-nowrap' }, `DC ${a.dc}`)] : (a.resist || '—')),
        h('td', { class: 'pr-notes' }, notes));
    });
    const attacks = sec('pr-atk', 'Attacks', null, h('table', { class: 'pr-table' },
      h('thead', {}, h('tr', {}, ['Attack', 'Range', 'Roll', 'vs', 'Effect', 'They resist', 'Notes'].map((x) => h('th', { class: x === 'Roll' ? 'pr-num' : null }, x)))),
      h('tbody', {}, atkRows.length ? atkRows : h('tr', {}, h('td', { colspan: 7, class: 'pr-none' }, 'None.')))));

    // --- skills: all of them in the book's order (bold when trained), the roll, and why one can't be rolled
    const all = d.skills.concat(d.untrained), skRows = [];
    for (const sd of D.SKILLS) {
      const st = (T.skills || {})[sd.id], trainedOnly = !!(st && st.trained);
      if (sd.spec) {
        const mine = all.filter((x) => x.label.startsWith(sd.id + ':') && x.ranks > 0);
        if (mine.length) mine.forEach((x) => skRows.push([x.label, x.ab, x.ranks, sign(x.total), true]));
        else skRows.push([sd.id, sd.ab, '', 'no specialty', false, true]);
        continue;
      }
      const s = all.find((x) => x.label === sd.id);
      if (s && (s.ranks > 0 || !trainedOnly)) skRows.push([s.label, s.ab, s.ranks || '', sign(s.total), s.ranks > 0]);
      else skRows.push([sd.id, sd.ab, '', 'trained only', false, true]);
    }
    const skills = sec('pr-sk', 'Skills', `${t.skRanks} ranks`, h('table', { class: 'pr-table pr-sktable' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Skill'), h('th', {}, ''), h('th', { class: 'pr-num' }, 'Ranks'), h('th', { class: 'pr-num' }, 'Roll'))),
      h('tbody', {}, skRows.map(([n, ab, rk, tot, trained, no]) => h('tr', { class: (trained ? 'tr' : '') + (no ? ' no' : '') },
        h('td', {}, n), h('td', { class: 'pr-ab' }, ab), h('td', { class: 'pr-num' }, rk), h('td', { class: 'pr-num' + (no ? ' pr-why' : '') }, tot))))));

    // --- the condition track, to mark in pencil
    const dm = damageOf(S);
    const track = sec('pr-track', 'Condition', null,
      dm ? h('div', { class: 'pr-trk' }, h('div', { class: 'pr-trk-row' }, h('span', { class: 'pr-k' }, 'Injuries'), h('span', { class: 'pr-write' })),
        h('div', { class: 'pr-trk-row wrap' }, dm.order.filter((id) => id !== 'ok').map((id) => tick(false, dm.label(id)))))
        : h('div', { class: 'pr-trk' },
          h('div', { class: 'pr-trk-row' }, h('span', { class: 'pr-k' }, 'Damage penalty'), boxes(6, ['–1', '–2', '–3', '–4', '–5', '–6'])),
          h('div', { class: 'pr-trk-row' }, h('span', { class: 'pr-k' }, 'Toughness'), h('span', {}, `${typeof d.defs.Toughness === 'number' ? sign(d.defs.Toughness) : '—'}, minus the penalty`))),
      h('div', { class: 'pr-conds' }, CONDITIONS.map(([, name]) => tick(false, name))));

    // --- advantages, movement and the like, complications
    const advs = S.advantages.map((a) => ({ a, def: R.ADV[a.id] })).filter((x) => x.def).sort((x, y) => x.def.name.localeCompare(y.def.name));
    const advList = sec('pr-adv', 'Advantages', null, advs.length ? h('ul', { class: 'pr-list' }, advs.map(({ a, def }) => h('li', {},
      h('b', {}, def.name, def.ranked && Math.max(1, int(a.ranks)) > 1 ? ` ${Math.max(1, int(a.ranks))}` : ''), a.detail ? ` (${a.detail})` : '', def.page ? h('small', { class: 'pr-pg' }, ` p.${def.page}`) : null))) : h('p', { class: 'pr-none' }, 'None.'));
    const misc = [];
    const table = !!(R.brew && R.brew.speed);
    for (const m of d.moves) if (!table || m.distance) misc.push(`${m.mode}${m.distance ? ' (distance)' : ''} ${m.rank}`);
    if (d.size !== -2) misc.push(`Size rank ${d.size}`);
    if (d.lift) misc.push(`Lifting Strength ${(d.ab.STR || 0) + d.lift}`);
    if (d.quickness) misc.push(`Quickness ${d.quickness}`);
    const comps = (bio.complications || []).filter((x) => x.text || x.type);
    const compList = sec('pr-comp', 'Complications', 'each one that causes trouble earns a victory point', comps.length
      ? h('ul', { class: 'pr-list' }, comps.map((x) => h('li', {}, x.type ? h('b', {}, x.type + ': ') : null, x.text || '')))
      : h('div', { class: 'pr-lines' }, Array.from({ length: 2 }, () => h('i'))));

    // --- powers and equipment
    // An effect as it's used in play: its name and rank, its keywords, then the rows the sheet shows (the roll,
    // what resists it and the DC, what happens, how far…), its extras and flaws, and a box for an on/off effect.
    const printFx = (p, e, dd, on) => {
      const named = effTitle(p, e), own = e.label || (named !== effName(e) && named !== (p.name || '') ? named : null);
      return h('div', { class: `pr-fx type-${R.EFF[e.eff].type}` },
        h('div', { class: 'pr-fx-t' }, h('b', {}, own || `${effName(e)} ${R.effRank(e)}`), own ? h('span', {}, ` ${effName(e)} ${R.effRank(e)}`) : null),
        h('div', { class: 'pr-kw' }, effectParams(e)),
        h('div', { class: 'uses' }, useRows(p, e, dd, true)),
        modChips(e));
    };
    // (an array's other modes are worked out as if each were the one in use, so their rolls and DCs print too:
    // modeData, above)
    const printPower = (p) => {
      const pc = R.powerCost(p), act = int(p.activation), body = [];
      for (const g of groupsOf(p)) {
        if (!g.arr) { body.push(printFx(p, g.e, d, true)); continue; }
        const cur = R.activeMode(g.arr);
        body.push(h('div', { class: 'pr-arr' },
          h('div', { class: 'pr-arr-h' }, h('b', {}, 'Array'), g.arr.dynamic ? ' — dynamic: split its points between the modes' : ' — one mode at a time; switching is a free action'),
          g.modes.map((x) => {
            const isCur = x.m === cur, md = isCur ? { dd: d, cp: p } : modeData(p, g.arr, x.m);
            const cp = md.cp, fx = isCur ? x.fx : R.modeEffects(cp, cp.arrays.find((a) => a.uid === g.arr.uid).modes.find((m) => m.uid === x.m.uid));
            return h('div', { class: 'pr-mode' }, h('div', { class: 'pr-mode-h' }, R.modeLabel(p, x.m)), fx.map((e) => printFx(cp, e, md.dd, isCur)));
          })));
      }
      const tags = [act ? `activation: ${act === 1 ? 'move' : 'standard'} action` : null, int(p.removable) ? (int(p.removable) === 2 ? 'easily removable' : 'removable') : null].filter(Boolean);
      // (a long power may split across columns and pages, a short one is kept whole)
      const size = p.effects.length * 3 + p.effects.reduce((n, e) => n + (e.mods || []).length, 0) + (p.arrays || []).length * 2;
      return h('article', { class: 'pr-pow' + (size > 24 ? ' big' : '') },
        h('header', { class: 'pr-pow-h' }, h('b', {}, p.name || 'Unnamed power'), tags.length ? h('span', { class: 'pr-tags' }, tags.join(' · ')) : null,
          h('span', { class: 'pr-pts' }, `${pc.total} ${pc.total === 1 ? 'pt' : 'pts'}`)),
        body);
    };
    const mine = S.powers.filter((p) => !p.equip), gear = S.powers.filter((p) => p.equip);
    const powers = mine.length ? sec('pr-pows', 'Powers', `${t.pw} points`, h('div', { class: 'pr-flow' }, mine.map(printPower))) : null;
    const equip = gear.length ? sec('pr-pows', 'Equipment', `${t.ep.used} of ${t.ep.have} equipment points`, h('div', { class: 'pr-flow' }, gear.map(printPower))) : null;

    // --- biography and notes
    const idRows = [['Real name', bio.realName], ['Identity', bio.identity], ['Pronouns', bio.pronouns], ['Age', bio.age], ['Height', bio.height], ['Weight', bio.weight],
      ['Eyes', bio.eyes], ['Hair', bio.hair], ['Team or group', bio.group], ['Base', bio.base]].filter(([, v]) => v);
    const para = (k, v) => v ? h('div', { class: 'pr-para' }, h('h3', {}, k), String(v).split(/\n{2,}/).map((x) => h('p', {}, x))) : null;
    const rel = (bio.relations || []).filter((r) => r.name || r.relation || r.notes);
    const bioSec = o.bio && (idRows.length || bio.appearance || bio.personality || bio.backstory || rel.length || bio.notes) ? sec('pr-bio', 'Biography', null, h('div', { class: 'pr-flow' },
      idRows.length ? h('dl', { class: 'pr-dl' }, idRows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])) : null,
      para('Appearance', bio.appearance), para('Personality', bio.personality),
      rel.length ? h('div', { class: 'pr-para' }, h('h3', {}, 'Relationships'), h('ul', { class: 'pr-list' }, rel.map((r) => h('li', {}, h('b', {}, r.name || '—'), r.relation ? ` — ${r.relation}` : '', r.notes ? h('small', {}, ` ${r.notes}`) : null)))) : null,
      para('Backstory', bio.backstory), para('Notes', bio.notes))) : null;
    // (the lines for notes go at the end of the last two-column part — biography, equipment or powers — so they
    // fill a column left short rather than starting a page of their own)
    let notes = o.notes ? h('section', { class: 'pr-sec pr-notes-sec' }, h('h2', { class: 'pr-h' }, h('span', {}, 'Notes'), h('span', { class: 'pr-sub' }, 'for play')),
      h('div', { class: 'pr-lines' }, Array.from({ length: 12 }, () => h('i')))) : null;

    // --- rules reference: the full text of what this hero uses
    let rules = null;
    if (o.rules) {
      // (each entry's own text; the rules they refer to — a maneuver, an action, conditions — follow once each)
      const seen = new Set(), entries = [], refs = [];
      const see = (key) => { for (const r of (FULL.see || {})[key] || []) if (!refs.includes(r)) refs.push(r); };
      for (const { def } of advs) { entries.push([def.name, 'Advantage', def.page, full('advantages', def.id) || def.desc]); see('advantages/' + def.id); }
      for (const p of S.powers) for (const e of p.effects) {
        if (!seen.has('e:' + e.eff)) { seen.add('e:' + e.eff); const tx = full('effects', e.eff) || T.effects[e.eff] || (R.EFF[e.eff] || {}).desc; see('effects/' + e.eff); if (tx) entries.push([effName(e), 'Effect', R.EFF[e.eff].page, tx]); }
        for (const m of e.mods || []) {
          const md = R.modDef(e.eff, m);
          if (!md || md.custom || seen.has('m:' + e.eff + '/' + md.id)) continue;
          seen.add('m:' + e.eff + '/' + md.id);
          entries.push([`${md.name} (${effName(e)})`, md.k === 'e' ? 'Extra' : 'Flaw', md.page, modText(e.eff, md)]);
        }
      }
      for (const r of refs) {
        const tx = refText(r), m = tx && tx.match(/^§ (.+?)(?: · p\.(\d+))?\n\n([\s\S]*)$/);
        if (m) entries.push([m[1], 'See also', m[2], m[3]]);
      }
      rules = entries.length ? sec('pr-rules', 'Rules reference', 'the full text of everything this hero uses', h('div', { class: 'pr-rflow' }, entries.map(([n, kind, page, text]) =>
        h('div', { class: 'pr-rule' }, h('h3', {}, n, h('small', {}, ` ${kind}${page ? ` · p.${page}` : ''}`)), richRules(text))))) : null;
    }

    const lastFlow = [bioSec, equip, powers].find(Boolean);
    // (a minus sign never ends a line on its own: "(–5)" and "–2" stay whole)
    const glue = (root) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (/[–-]\d/.test(n.data)) n.data = n.data.replace(/([–-])(\d)/g, '$1\u2060$2').replace(/ \((?=[–-])/g, '\u00a0('); };
    if (notes && lastFlow) { lastFlow.querySelector('.pr-flow').append(notes); notes = null; }
    const out = h('div', { class: 'pr' },
      h('div', { class: 'pr-page1' }, header, top, attacks,
        h('div', { class: 'pr-cols' }, skills,
          h('div', { class: 'pr-stack' }, track, advList, misc.length ? sec('pr-misc', 'Movement and other', null, h('p', {}, misc.join(' · '))) : null, compList))),
      powers, equip, bioSec, notes, rules);
    glue(out);
    return out;
  }

  // ------------------------------------------------------------ BIOGRAPHY
  // Who the hero is, apart from the numbers: identity details, appearance, personality, backstory, the people in
  // their life, and their complications. All free text; none of it changes any costs.
  const COMPLICATION_TYPES = ['Motivation', 'Accident', 'Addiction', 'Disability', 'Enemy', 'Fame', 'Hatred', 'Honor', 'Identity', 'Obsession',
    'Phobia', 'Power Loss', 'Prejudice', 'Quirk', 'Relationship', 'Reputation', 'Responsibility', 'Rivalry', 'Secret', 'Temper', 'Weakness'];
  // (what the development build's tile arranging tool needs from here)
  const arrangeHost = { get ui() { return ui; }, save: () => store.set(UISTORE, JSON.stringify(ui)), redraw: () => commit() };
  // A one-line field that wraps and grows instead of cutting long text off (fitBio sizes it).
  function lineIn(k, val, set, attrs) {
    return h('textarea', Object.assign({ 'data-k': k, rows: 1, oninput: (e) => { set(e.target.value.replace(/\s*\n\s*/g, ' ')); commit(); },
      onkeydown: (e) => { if (e.key === 'Enter') e.preventDefault(); } }, attrs, { class: 'bio-line' }), val || '');
  }
  // The Biography tab after a render: the one-line fields are as tall as their text. Only the two lists' tiles grow
  // with what's in them; the others keep their size and scroll. Backstory and the lists go by Identity's height,
  // and Notes is as tall as the first column.
  function fitBio() {
    const box = document.querySelector('#app .bio');
    if (!box) return;
    const fit = (t) => { t.style.height = 'auto'; t.style.height = (t.scrollHeight + t.offsetHeight - t.clientHeight) + 'px'; };
    const main = box.querySelector('.bio-main'), notes = box.querySelector('.bio-notes');
    notes.style.height = '';
    box.querySelectorAll('textarea.bio-line').forEach(fit);
    box.style.setProperty('--idh', box.querySelector('.bio-id').offsetHeight + 'px');
    if (box.clientWidth > main.offsetWidth * 2) notes.style.height = main.offsetHeight + 'px';   // (side by side)
  }
  // Tiles that changed height ease from the old one to the new (a new entry in a list fades in with it).
  let bioBefore = null, bioWidth = 0;
  function noteBio() {
    const box = document.querySelector('#app .bio');
    bioBefore = box && { id: S && S.id, tiles: [...box.querySelectorAll('.card')].map((el) => ({ h: el.getBoundingClientRect().height, rows: el.querySelectorAll('.bio-row').length })) };
  }
  function easeBio() {
    const was = bioBefore; bioBefore = null;
    fitBio();
    const box = document.querySelector('#app .bio');
    if (!box) return;
    // (a window or panel that changes width re-wraps the text, so the boxes are fitted again)
    if (window.ResizeObserver) new ResizeObserver((_, ro) => {
      if (!box.isConnected) return ro.disconnect();
      if (box.clientWidth !== bioWidth) { bioWidth = box.clientWidth; fitBio(); }
    }).observe(box);
    bioWidth = box.clientWidth;
    if (!was || was.id !== (S && S.id) || noMotion()) return;
    const { ease, ms } = REVEAL, timing = { duration: ms + 80, easing: ease };
    const cards = [...box.querySelectorAll('.card')], now = cards.map((el) => el.getBoundingClientRect().height);   // (all measured before any moves)
    cards.forEach((el, i) => {
      const b = was.tiles[i];
      if (!b || !el.animate || Math.abs(b.h - now[i]) < 1) return;
      el.animate([{ height: b.h + 'px', minHeight: b.h + 'px', overflow: 'hidden' }, { height: now[i] + 'px', minHeight: now[i] + 'px', overflow: 'hidden' }], timing);
      const rows = el.querySelectorAll('.bio-row');
      if (rows.length > b.rows) rows[rows.length - 1].animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], timing);
    });
  }
  function viewBio() {
    const b = S.bio;
    const fld = (k, label, span) => h('label', { class: 'bio-f', style: `grid-column: span ${span || 2}` }, h('span', {}, label), lineIn('bio-' + k, b[k], (v) => b[k] = v, { 'aria-label': label }));
    const area = (k, label, rows) => h('section', { class: 'card bio-text' }, h('div', { class: 'card-head' }, h('h2', {}, label)),
      h('textarea', { class: 'bio-area', 'data-k': 'bio-' + k, 'data-scroll': 'bio-' + k, rows: rows || 6, style: `min-height: calc(${rows || 6} * 1.55em + 14px)`, 'aria-label': label, oninput: (e) => { b[k] = e.target.value; commit(); } }, b[k] || ''));
    const rel = b.relations, comp = b.complications;
    const rm = (list, i, what) => h('button', { class: 'icon', title: `Remove this ${what}`, 'aria-label': `Remove ${what}`, onclick: () => { list.splice(i, 1); commit(); } }, '×');
    // a field in a relationship or complication row, captioned like the Identity card's fields
    const cap = (label, field, cls) => h('label', { class: 'bio-f' + (cls ? ' ' + cls : '') }, h('span', {}, label), field);
    // Three columns (css .bio), each growing on its own: Identity, Appearance, Personality and Backstory; Notes, as
    // tall as the first column at least; Relationships and Complications, together as tall as Identity at least.
    const part = (cls, el) => { el.classList.add(cls); return el; };
    return h('div', { class: 'bio' },
      h('div', { class: 'bio-main' },
      h('section', { class: 'card bio-id' }, h('div', { class: 'card-head' }, h('h2', {}, 'Identity')),
        h('div', { class: 'bio-grid', 'data-scroll': 'bio-id' },
          fld('realName', 'Real name', 6),
          h('label', { class: 'bio-f', style: 'grid-column: span 3' }, h('span', {}, 'Identity'), sel('bio-identity', b.identity, [['', '—'], ['Secret', 'Secret'], ['Public', 'Public'], ['Known to a few', 'Known to a few']], (v) => b.identity = v, { 'aria-label': 'Identity' })),
          fld('pronouns', 'Pronouns', 3), fld('age', 'Age'), fld('height', 'Height'), fld('weight', 'Weight'), fld('eyes', 'Eyes', 3), fld('hair', 'Hair', 3),
          fld('group', 'Team or group', 6), fld('base', 'Base of operations', 6))),
      part('bio-app', area('appearance', 'Appearance', 5)),
      part('bio-per', area('personality', 'Personality', 5)),
      part('bio-story', area('backstory', 'Backstory', 14))),
      part('bio-notes', area('notes', 'Notes', 5)),
      h('div', { class: 'bio-side' },
      h('section', { class: 'card bio-list bio-rel' }, h('div', { class: 'card-head' }, h('h2', {}, 'Relationships'), h('span', { class: 'sub' }, rel.length ? `${rel.length}` : '')),
        rel.length ? h('div', { class: 'bio-rows' }, rel.map((r, i) => h('div', { class: 'bio-row rel' },
          cap('Name', lineIn(`bio-rn-${i}`, r.name, (v) => r.name = v, { 'aria-label': 'Name' })),
          cap('Relationship', lineIn(`bio-rr-${i}`, r.relation, (v) => r.relation = v, { 'aria-label': 'Relationship' })),
          rm(rel, i, 'relationship'),
          cap('Notes', lineIn(`bio-rx-${i}`, r.notes, (v) => r.notes = v, { 'aria-label': 'Notes' }), 'bio-note')))) : h('p', { class: 'muted small', style: 'margin:0 0 8px' }, 'Allies, family, rivals, enemies: the people in the hero’s life.'),
        h('button', { class: 'btn small', onclick: () => { rel.push({ name: '', relation: '', notes: '' }); commit(); const n = document.querySelector(`[data-k="bio-rn-${rel.length - 1}"]`); if (n) n.focus(); } }, '+ Add a relationship')),
      h('section', { class: 'card bio-list bio-comp' }, h('div', { class: 'card-head' }, h('h2', {}, 'Complications'), h('span', { class: 'sub' }, comp.length < 2 ? 'at least two, one a motivation' : `${comp.length}`)),
        comp.length ? h('div', { class: 'bio-rows' }, comp.map((c, i) => h('div', { class: 'bio-row comp' },
          cap('Kind', sel(`bio-ct-${i}`, c.type, [['', '—']].concat(COMPLICATION_TYPES.map((x) => [x, x])), (v) => c.type = v, { 'aria-label': 'Kind of complication' })),
          cap('Complication', lineIn(`bio-cx-${i}`, c.text, (v) => c.text = v, { 'aria-label': 'Complication' })),
          rm(comp, i, 'complication')))) : h('p', { class: 'muted small', style: 'margin:0 0 8px' }, 'The trouble in the hero’s life. Each time one causes trouble in play, the GM awards a victory point.'),
        h('button', { class: 'btn small', onclick: () => { comp.push({ type: comp.some((c) => c.type === 'Motivation') ? '' : 'Motivation', text: '' }); commit(); const n = document.querySelector(`[data-k="bio-cx-${comp.length - 1}"]`); if (n) n.focus(); } }, '+ Add a complication'))));
  }

  // ------------------------------------------------------------ ABILITIES & DEFENSES
  // Two spreadsheet-style tables: what you buy on the left, what you end up with on the right.
  // What each ability does (core rules p.107–109), shown on its tile.
  const AB_DESC = {
    STR: 'Sheer muscle power. Adds to the damage of your unarmed and Strength-based attacks, sets how much you can lift, carry and throw, and is the base for Athletics and for holding a grabbed target.',
    STA: 'Health, endurance and resilience. The base for Toughness, which resists damage, and Fortitude, which resists disease, poison and many Afflictions; also used against fatigue and suffocation.',
    AGL: 'Balance, grace, speed and coordination of the whole body. The base for Dodge, which ranged and area attacks roll against, for Acrobatics and Stealth, and for initiative.',
    DEX: 'Hand–eye coordination, precision and manual skill. Used for ranged attack checks, and the base for Sleight of Hand and Vehicles.',
    FGT: 'Close-combat skill, from brawling to fencing. Used for close attack checks, and the base for Parry, which close attacks roll against.',
    INT: 'Reasoning, memory and learning. The base for Expertise, Investigation, Technology and Treatment.',
    AWE: 'Common sense, intuition and willpower. The base for Will, which resists mental effects, and for Insight and Perception.',
    PRE: 'Force of personality, persuasiveness and leadership. The base for Deception, Intimidation and Persuasion, and for many interaction checks.' };
  // What each defense does, for its tile.
  const DEF_DESC = {
    Parry: 'Blocking and ducking blows up close. A close attack needs 10 + Parry to hit you. Halved when vulnerable, 0 when defenseless.',
    Dodge: 'Avoiding ranged and area attacks. A ranged attack needs 10 + Dodge to hit you; roll Dodge to take half from an area. Halved when vulnerable, 0 when defenseless.',
    Toughness: 'Shrugging off damage. You roll d20 + Toughness against 15 + the damage rank.',
    Fortitude: 'Resisting what attacks your body: disease, poison, many Afflictions, anything that targets your health.',
    Will: 'Resisting mental effects: mind control, illusions, fear, and anything else that targets your mind.' };
  // Abilities & Defenses: two cards of tiles, one tile per trait — its total in big type, its rules text, where
  // the total comes from, then the ranks you buy and their cost. Defenses split into active defenses and
  // resistances, each showing the power level pair it's checked in.
  // (On a phone the rules fold away, so the ranks stay within reach. Which are open lasts while the app is.)
  const openTraits = new Set();
  const traitRules = (id, text) => (!SHELL.phone() ? h('div', { class: 'bt-desc' }, text)
    : h('details', { class: 'bt-rules', open: openTraits.has(id), ontoggle: (e) => { if (e.target.open) openTraits.add(id); else openTraits.delete(id); } },
      h('summary', {}, 'Rules'), h('div', { class: 'bt-desc' }, text)));
  function viewAbilities({ t, d }) {
    const pl = int(S.pl), viol = R.violations(S, d);
    const abTiles = D.ABILITIES.map((a) => {
      const id = a.id, absent = !!S.absent[id], v = d.ab[id], base = int(S.abilities[id]), extra = v == null ? 0 : v - base;
      return h('div', { class: 'big-tile ab-tile tr-' + id + (absent ? ' absent' : '') },
        h('div', { class: 'bt-top' }, h('span', { class: 'bt-name' }, a.name)),
        h('div', { class: 'bt-value' }, absent ? h('span', { class: 'bt-na' }, 'Absent') : tip(String(v), d.abSrc[id]),
          extra ? h('span', { class: 'bt-delta', title: 'From powers such as Enhanced Strength or Growth' }, sign(extra)) : null,
          h('span', { class: 'bt-abbr' }, id)),
        traitRules(id, abText(id)),
        h('div', { class: 'bt-ctl' }, absent ? h('span', { class: 'bt-note' }, 'No ranks') : stepper('ab-' + id, base, (x) => S.abilities[id] = x, -5, null, a.name),
          h('span', { class: 'bt-pp' }, absent ? '–10' : 2 * base, h('small', {}, Math.abs(absent ? 10 : 2 * base) === 1 ? ' point' : ' points'))),
        h('div', { class: 'bt-foot' }, check('abs-' + id, absent, (x) => { S.absent[id] = x; }, 'Absent', { title: 'Absent: refunds 10 points; needs GM approval (p.109)' })));
    });
    const defTile = (df) => {
      const v = d.defs[df.id], base = defenseBase(df, d), info = DEF_INFO[df.id], bought = df.buy ? int(S.defenses[df.id]) : 0;
      const other = v == null ? 0 : v - (base || 0) - bought;
      const pairs = viol.filter((x) => x.group === 'defense' && x.parts.some((pt) => pt.label === df.id));
      return h('div', { class: 'big-tile def-tile def-' + info.kind + ' tr-' + df.id },
        h('div', { class: 'bt-top' }, h('span', { class: 'bt-name' }, df.id)),
        h('div', { class: 'bt-value' }, v == null ? h('span', { class: 'bt-na' }, '—') : tip(String(v), d.defSrc[df.id]),
          info.kind === 'active' && v != null ? h('span', { class: 'bt-dc', title: 'Attack checks against you need this total' }, `DC ${10 + v}`) : null,
          d.imperv[df.id] ? h('span', { class: 'bt-delta', title: 'Ignores effects of this rank or less' }, `Imp. ${d.imperv[df.id]}`) : null,
          h('span', { class: 'bt-abbr' }, df.ab)),
        traitRules(df.id, defText(df.id)),
        h('div', { class: 'bt-src' }, `${df.ab} ${base == null ? '—' : sign(base)}`, df.buy ? ` + ${bought} bought` : '', other ? h('span', { class: 'delta' }, ` ${sign(other)} other`) : null),
        h('div', { class: 'bt-ctl' }, df.buy ? [stepper('def-' + df.id, bought, (x) => S.defenses[df.id] = x, 0, null, df.id + ' bought ranks'),
          h('span', { class: 'bt-pp' }, bought, h('small', {}, bought === 1 ? ' point' : ' points'))]
          : h('span', { class: 'bt-note', title: 'Toughness can’t be bought directly (p.111)' }, 'Raised by Protection or Defensive Roll')),
        h('div', { class: 'bt-foot' }, pairs.map((x) => h('span', { class: 'pair-chip' + (x.value > x.max ? ' over' : ''), limit: x },
          `+ ${x.parts.find((pt) => pt.label !== df.id).label} `, h('b', {}, x.value), `/${x.max}`)),
          h('span', { class: 'grow' })));
    };
    const active = D.DEFENSES.filter((df) => DEF_INFO[df.id].kind === 'active'), res = D.DEFENSES.filter((df) => DEF_INFO[df.id].kind === 'res');
    // No cards around them: the ability tiles, then the defense tiles, straight on the page, sharing its height.
    return [h('div', { class: 'ad-page' },
      h('div', { class: 'ad-free' }, h('div', { class: 'ab-grid' }, abTiles)),
      h('div', { class: 'ad-free def-card' },
        h('div', { class: 'def-grid' },
          h('div', { class: 'def-h act' }, h('b', {}, 'Active defenses'), h('span', { class: 'muted small' }, 'attackers roll against 10 + rank')),
          h('div', { class: 'def-h res' }, h('b', {}, 'Resistances'), h('span', { class: 'muted small' }, 'you roll d20 + rank against the effect’s DC')),
          active.map(defTile), res.map(defTile))))];
  }

  // ------------------------------------------------------------ SKILLS
  // Specialty choices for Close Combat / Ranged Combat / Expertise: the character's own attacks first,
  // then the book's common examples, then "Custom…" for anything else.
  const CUSTOM = '__custom';
  function attackPowers(kind) {
    const out = [];
    for (const p of S.powers) for (const e of p.effects) {
      if (!R.targetsOthers(e) || !R.needsAttackCheck(e) || (R.effRange(e, false, measCtx.str) === 'close') !== (kind === 'Close Combat')) continue;
      out.push({ name: (p.effects.length > 1 && e.label) || p.name || R.EFF[e.eff].name, e });
    }
    return out;
  }
  function specOptions(row) {
    const sd = R.SKILL[row.skill], taken = new Set(S.skills.filter((r) => r !== row && r.skill === row.skill && r.spec).map((r) => r.spec));
    const opt = (v, l) => [v, taken.has(v) ? `${l || v} (already added)` : (l || v), taken.has(v)];
    const groups = { '': [['', 'Choose a specialty…']] };
    if (row.skill === 'Close Combat') groups['Basic attacks'] = [opt('Unarmed', 'Unarmed (punches, kicks)'), opt('Grab', 'Grab (grappling)')];
    if (row.skill !== 'Expertise') {
      const pw = attackPowers(row.skill);
      if (pw.length) groups['Your powers'] = pw.map((x) => opt(x.name));
    }
    const ex = sd.ex.filter((x) => !(row.skill === 'Close Combat' && x === 'Unarmed'));
    groups[row.skill === 'Expertise' ? 'Fields' : 'Weapons & styles'] = ex.map((x) => opt(x));
    groups['Other'] = [[CUSTOM, 'Custom…']];
    return groups;
  }
  function specCell(row, i, remove) {
    const groups = specOptions(row);
    const known = Object.values(groups).flat().some((o) => o[0] === row.spec && o[0] !== '');
    const custom = row.custom || (row.spec && !known);
    return h('span', { class: 'row spec-cell' + (custom ? ' custom' : ''), style: 'gap:6px' },
      sel('sk-spec-' + i, custom ? CUSTOM : row.spec || '', groups, (v) => {
        if (v === CUSTOM) { row.custom = true; if (known) row.spec = ''; return; }
        row.custom = false; row.spec = v;
        // Picking one of your powers also makes this specialty that power's attack skill (unless it already has a working one).
        const pw = attackPowers(row.skill).find((x) => x.name === v);
        if (pw && (!pw.e.cfg.skill || !S.skills.some((r) => r.spec && R.skillLabel(r) === pw.e.cfg.skill))) pw.e.cfg.skill = R.skillLabel(row);
      }, { 'aria-label': `${row.skill} specialty`, class: row.spec || custom ? '' : 'needs-pick' }),
      custom ? textIn('sk-spec-t-' + i, row.spec, (v) => row.spec = v, { placeholder: 'custom specialty', 'aria-label': 'Custom specialty' }) : null,
      remove);
  }
  // Every skill is a row, so you just type ranks; specialty skills group their specialties under them.
  function viewSkills({ t, d }) {
    const pl = int(S.pl), cap = pl + 10;
    // The skill whose rules show beside the table: the last one clicked (a click on a control in the row counts too).
    const selSkill = R.SKILL[ui.skSel] ? ui.skSel : D.SKILLS[0].id;
    // (In a narrow window they open under the skill instead, when its row is tapped rather than a control in it.)
    const inline = SHELL.compact();
    const pickSkill = (id) => (e) => {
      if (inline) {
        if (e.target.closest('button, input, select')) return;
        if (ui.skOpen === id) closeDrop('sk', () => { ui.skOpen = null; }); else { ui.skOpen = id; dropOpening = 'sk:' + id; commit(); }
        return;
      }
      if (ui.skSel === id) return; ui.skSel = id; commit();
    };
    const skSelected = (id) => (inline ? ui.skOpen === id : selSkill === id);
    const skDrop = (id) => !inline || ui.skOpen !== id ? [] : h('tr', { class: 'adv-drop sk-drop' }, h('td', { colspan: 6 },
      h('div', { class: 'adv-drop-in', 'data-drop': 'sk:' + id }, h('div', { class: 'adv-drop-body' }, richRules(skillText(id), R.SKILL[id].ab)))));
    const row = (r, i, sub) => {
      const sd = R.SKILL[r.skill], st = (T.skills || {})[r.skill];
      const ds = d.skills.find((x) => x.label === R.skillLabel(r)) || d.untrained.find((x) => x.label === R.skillLabel(r)) || { total: 0, bonus: 0, src: [] };
      const abv = d.ab[sd.ab], ranks = int(r.ranks), total = ds.total != null ? ds.total : (abv || 0) + ranks;
      const dim = !ranks && (sd.spec || (st && st.trained));
      return h('tr', { class: (sub ? 'sub' : '') + (skSelected(r.skill) ? ' sel' : ''), onclick: pickSkill(r.skill) },
        // (a specialty's picker also takes the Ability cell, which would only repeat its skill's, just above)
        h('td', { colspan: sub ? 2 : null }, sub ? specCell(r, i, h('button', { class: 'icon spec-x', title: 'Remove this specialty', 'aria-label': 'Remove specialty', onclick: (ev) => { ev.stopPropagation(); S.skills.splice(i, 1); commit(); } }, '×')) : h('b', {}, r.skill),
          !sub && st && st.trained ? h('span', { class: 'chip sk-trained', title: 'Can’t be used without at least 1 rank (p.113)' }, 'trained only') : null),
        sub ? null : h('td', { class: 'muted nowrap' }, h('span', { class: 'trn tr-' + sd.ab }, sd.ab), ` ${abv == null ? '—' : sign(abv)}`),
        h('td', { class: 'c sk-rk' }, stepper('sk-' + i, ranks, (v) => r.ranks = v, 0, null, R.skillLabel(r) + ' ranks')),
        h('td', { class: 'n delta' }, ds.bonus ? sign(ds.bonus) : ''),
        h('td', { class: 'n total' + (total > cap ? ' over' : '') }, dim ? h('span', { class: 'faint', title: 'Needs at least 1 rank' }, '—') : tip(sign(total), ds.src)),
        h('td', { class: 'capc' }, dim ? null : h('span', { class: 'capbar' + (total > cap ? ' over' : ''), title: `${sign(total)} of the PL + 10 = ${cap} cap` }, h('i', { style: `width:${Math.max(0, Math.min(100, 100 * total / cap))}%` }))));
    };
    const rows = [];
    for (const sd of D.SKILLS) {
      if (!sd.spec) { const i = S.skills.findIndex((r) => r.skill === sd.id); if (i >= 0) rows.push(row(S.skills[i], i, false), skDrop(sd.id)); continue; }
      // A skill with specialties reads like any other skill; its specialties hang under it as indented sub-rows.
      const st = (T.skills || {})[sd.id], specs = S.skills.map((r, i) => [r, i]).filter(([r]) => r.skill === sd.id), abv = d.ab[sd.ab];
      const addSpec = () => {
        const order = (n) => D.SKILLS.findIndex((x) => x.id === n);
        const at = S.skills.findIndex((x) => order(x.skill) > order(sd.id));
        S.skills.splice(at < 0 ? S.skills.length : at, 0, { skill: sd.id, spec: '', ranks: 0 }); commit();
      };
      rows.push(h('tr', { class: 'spec-parent' + (specs.length ? ' has-subs' : '') + (skSelected(sd.id) ? ' sel' : ''), onclick: pickSkill(sd.id) },
        h('td', {}, h('b', {}, sd.id), ' ',
          h('button', { class: 'add-btn add-spec', title: `Add a ${sd.id} specialty: ranks are bought separately for each weapon, power or field`, 'aria-label': `Add a ${sd.id} specialty`, onclick: addSpec }, '+')),
        h('td', { class: 'muted nowrap' }, h('span', { class: 'trn tr-' + sd.ab }, sd.ab), ` ${abv == null ? '—' : sign(abv)}`),
        h('td', { class: 'c sk-rk' }),
        h('td', {}), h('td', {}), h('td', {})), skDrop(sd.id));
      specs.forEach(([r, i], k) => { const el = row(r, i, true); if (k === specs.length - 1) el.classList.add('last'); rows.push(el); });
    }
    const st = (T.skills || {})[selSkill], sd = R.SKILL[selSkill];
    // A newly picked skill's rules slide in from the direction of the move (down the list: up from below) and fade in.
    const order = (id) => D.SKILLS.findIndex((x) => x.id === id);
    const enter = skShown && skShown !== selSkill && !reduceMotionMM() ? (order(selSkill) > order(skShown) ? ' rr-enter-up' : ' rr-enter-down') : '';
    skShown = selSkill;
    return [h('div', { class: 'sk-split' },
      h('div', { class: 'sk-table-wrap', 'data-scroll': 'sk-table' }, h('table', { class: 'grid-table sk-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Skill'), h('th', {}, 'Ability'), h('th', { class: 'c sk-rk' }, 'Ranks'), h('th', { class: 'n', title: 'From advantages and powers' }, 'Bonus'), h('th', { class: 'n' }, 'Total'), h('th', {}, `Cap ${cap}`))),
        h('tbody', {}, rows))),
      h('aside', { class: 'card sk-rules-pane' + enter, 'data-scroll': 'sk-rules:' + selSkill },
        h('div', { class: 'card-head' }, h('h2', {}, selSkill), st && st.page ? pg(st.page) : null),
        richRules(skillText(selSkill), sd && sd.ab)))];
  }

  let skShown = null;   // the skill whose rules the Skills tab last showed
  // Rules text, laid out: the "Agility • Trained Only" line as tags, short lines as headings, bullet lists as
  // lists, " | " rows as tables (the first row is the header), a run-in "Name:" at the start of a paragraph in
  // bold, and everything else as paragraphs.
  function richRules(text, ab) {
    const top = [];
    let out = top, check = null;
    String(text || '').split(/\n{2,}/).forEach((block, bi) => {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lines.length) return;
      // a degree of a resistance check ("Failure (two degrees): …") goes in the check's box, opened just above
      const deg = check && lines.length === 1 && lines[0].match(/^((?:Success|Failure)(?: \([^)]*\))?) ?:\s*(.*)$/);
      if (deg) { check.appendChild(h('div', { class: 'rr-deg' }, h('b', {}, deg[1]), h('span', {}, deg[2]))); return; }
      check = null;
      // a rule from elsewhere in the book this one relies on (see seeAlso): it and the blocks after it, up to the
      // next one, go in a box of their own headed by its name and page
      const ref = lines.length === 1 && lines[0].match(/^§ (.+?)(?: · p\.(\d+))?$/);
      if (ref) { out = []; top.push({ title: ref[1], page: ref[2], kids: out }); return; }
      // a resistance check's box: its title and what resists it ("Damage Resistance Check" / "Toughness vs. …"),
      // then each degree of success and failure below it, as the book prints it
      if (lines.length === 2 && /Check$/.test(lines[0]) && / vs\. /.test(lines[1])) {
        check = h('div', { class: 'rr-degs' });
        out.push(h('div', { class: 'rr-check' }, h('div', { class: 'rr-check-t' }, h('b', {}, lines[0]), h('span', {}, lines[1])), check)); return;
      }
      // the skill's ability and tags line ("Agility • Trained Only", or just "Fighting")
      if (bi === 0 && lines.length === 1 && lines[0].length < 80 && !/[.:]$/.test(lines[0]) && D.ABILITIES.some((a) => lines[0].split(' • ')[0] === a.name)) {
        out.push(h('div', { class: 'rr-tags' }, lines[0].split(' • ').map((x, i) => h('span', { class: 'chip' + (i === 0 && ab ? ' trn tr-' + ab : '') }, x)))); return;
      }
      // a table, maybe with its title on the line above; its first row is a header unless it holds numbers
      const tableAt = lines[0].includes(' | ') ? 0 : 1;
      if (lines.length > tableAt && lines.slice(tableAt).every((l) => l.includes(' | '))) {
        if (tableAt) out.push(h('h3', { class: 'rr-h' }, lines[0]));
        const rows = lines.slice(tableAt).map((l) => l.split(' | '));
        const head = rows.length > 1 && !rows[0].some((c) => /\d/.test(c)) ? rows.shift() : null;
        out.push(h('table', { class: 'rr-table' }, head ? h('thead', {}, h('tr', {}, head.map((c) => h('th', {}, c)))) : null,
          h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))))); return;
      }
      if (lines.every((l) => l.startsWith('• '))) { out.push(h('ul', { class: 'rr-list' }, lines.map((l) => h('li', {}, runIn(l.slice(2)))))); return; }
      if (lines.length === 1 && lines[0].length < 60 && !/[.:!?”)]$/.test(lines[0])) { out.push(h('h3', { class: 'rr-h' }, lines[0])); return; }
      out.push(h('p', { class: 'rr-p' }, runIn(lines.join(' '))));
    });
    return h('div', { class: 'rr' }, top.map((x) => x.kids ? h('aside', { class: 'rr-ref' },
      h('div', { class: 'rr-ref-t' }, h('span', { class: 'rr-ref-k' }, 'See also'), h('b', {}, x.title), x.page ? pg(x.page) : null), x.kids) : x));
  }
  // A run-in label is a short name in title case ("Requires Tools:", "Hiding:"), not the start of a sentence that
  // happens to have a colon in it ("So a hero might have Close Combat: Swords").
  const runIn = (t) => {
    const m = t.match(/^([A-Z][\w’'()\- ]{1,40}?):\s+/);
    const label = m && m[1].split(' ').length <= 5 && m[1].split(' ').every((w) => /^[A-Z0-9(]/.test(w) || /^(of|and|or|the|to|a|an|in|on|for|by|with)$/.test(w));
    return label ? [h('b', {}, m[1] + ':'), ' ', t.slice(m[0].length)] : t;
  };

  // ------------------------------------------------------------ ADVANTAGES
  // A transfer list: the catalog on the left, what you've taken on the right, and the selected advantage's
  // full text underneath. Double-click, Enter or + adds; both tables scroll on their own.
  // On a phone, the Advantages tab shows one of its lists at a time: these buttons switch between them
  // (css/mobile.css shows the one named by the tab's data-pane). ui[key] is the one showing.
  function panePick(key, panes) {
    const cur = panes.some(([id]) => id === ui[key]) ? ui[key] : panes[0][0];
    return h('div', { class: 'pane-pick phone-only', role: 'tablist' }, panes.map(([id, label]) =>
      h('button', { type: 'button', role: 'tab', class: id === cur ? 'on' : '', 'aria-selected': id === cur ? 'true' : 'false', onclick: () => { ui[key] = id; commit(); } }, label)));
  }
  function addAdvantage(a) {
    if (S.advantages.some((x) => x.id === a.id) && !a.multi) return;
    const row = { id: a.id, ranks: 1, detail: '', uid: uid() };
    S.advantages.push(row);
    // (a description open in the catalog stays where it is, so what was clicked doesn't move)
    if (ui.advIn !== 'cat') { ui.advSel = a.id; ui.advRow = row.uid; }
    commit();
    if (SHELL.phone() && ui.advPane === 'cat') toast(`Added ${a.name}`);
  }
  // (the catalog's − buttons: the newest, of those that can be taken more than once)
  function dropAdvantage(a) {
    const i = S.advantages.map((x) => x.id).lastIndexOf(a.id);
    if (i < 0) return;
    S.advantages.splice(i, 1); commit();
    if (SHELL.phone() && ui.advPane === 'cat') toast(`Removed ${a.name}`);
  }
  function viewAdvantages({ t }) {
    const pl = int(S.pl);
    const q = ui.advQ.trim().toLowerCase();
    const list = D.ADVANTAGES.filter((a) => ui.advType === 'All' || a.type === ui.advType)
      .map((a, i) => ({ a, i, s: searchScore(q, a.name, a.desc, a.type) })).filter((r) => r.s > 0)
      .sort((x, y) => y.s - x.s || x.i - y.i).map((r) => r.a);
    const selDef = R.ADV[ui.advSel];
    // Clicking an advantage opens its description in a panel that slides down under it, pushing the rows below
    // down; clicking it again slides it shut. `where` is which list it opened in ('cat' or 'mine'). One that's been
    // taken is known by its own uid (advRow), as the same advantage can be taken more than once.
    const select = (key, where, quiet) => {
      const row = where === 'mine' ? S.advantages.find((a) => a.uid === key) : null;
      if (ui.advIn === where && (where === 'mine' ? ui.advRow : ui.advSel) === key) { if (!quiet) closeAdvDrop(); return; }
      ui.advSel = row ? row.id : key; ui.advRow = row ? key : null; ui.advIn = where; dropOpening = quiet ? null : 'adv:' + key; commit();
    };
    const move = (e, ids, i, where) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false;
      e.preventDefault(); const n = ids[Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      select(n, where, true); const r = document.querySelector(`[data-k="${e.currentTarget.dataset.k.replace(/:.*/, '')}:${n}"]`); CORE.focusSmooth(r);
      return true;
    };
    // The sliding panel's contents: what the advantage is, what it gives, and (in the catalog) a button to add it.
    const takenN = S.advantages.filter((a) => a.id === (selDef && selDef.id)).length;
    const advDrop = (a, cols, where, key) => h('tr', { class: 'adv-drop' }, h('td', { colspan: cols },
      h('div', { class: 'adv-drop-in', 'data-drop': 'adv:' + key }, h('div', { class: 'adv-drop-body' },
        h('div', { class: 'adv-drop-meta' }, h('span', { class: 'chip type-' + a.type }, a.type), a.ranked ? h('span', { class: 'chip' }, 'ranked') : null,
          a.max ? h('span', { class: 'chip' }, `max ${a.max === 'halfPL' ? 'half PL' : a.max}`) : null, pg(a.page)),
        h('div', { class: 'adv-drop-d' }, richRules(advText(a))),
        grantText(a, 1) ? h('p', { class: 'delta small', style: 'margin:0' }, '→ ' + grantText(a, 1) + (a.ranked ? ' per rank' : '')) : null,
        where === 'cat' && (!takenN || a.multi) ? h('button', { class: 'btn small primary', onclick: (e) => { e.stopPropagation(); addAdvantage(a); } }, takenN ? '+ Add another' : `+ Add ${a.name}`) : null))));
    // The catalog's buttons. (With the same data-k, + and − keep the focus when one turns into the other.)
    const addBtn = (a, label, k) => h('button', { class: 'add-btn', 'data-k': (k || 'adva:') + a.id, title: label, 'aria-label': label, onclick: (e) => { e.stopPropagation(); addAdvantage(a); } }, '+');
    const removeBtn = (a, label, k, off) => h('button', { class: 'add-btn rm', 'data-k': (k || 'adva:') + a.id, title: label, 'aria-label': label, 'aria-disabled': off ? 'true' : null, onclick: (e) => { e.stopPropagation(); dropAdvantage(a); } }, '−');
    // (how many times it's been taken. At 0, − does nothing but isn't disabled, so it doesn't lose the focus.)
    const advCount = (a) => {
      const n = S.advantages.filter((x) => x.id === a.id).length;
      return h('div', { class: 'adv-count', role: 'group', 'aria-label': `${a.name}: taken ${n} ${n === 1 ? 'time' : 'times'}`, onclick: (e) => e.stopPropagation() },
        removeBtn(a, n > 1 ? `Remove the newest ${a.name}` : `Remove ${a.name}`, 'advd:', !n), h('span', { class: 'adv-n' + (n ? '' : ' none') }, n), addBtn(a, n ? `Add another ${a.name}` : `Add ${a.name}`));
    };
    const ids = list.map((a) => a.id);
    const catRows = list.map((a, i) => {
      const taken = S.advantages.some((x) => x.id === a.id) && !a.multi, on = ui.advSel === a.id;
      const open = on && ui.advIn === 'cat';
      const row = h('tr', { class: (open ? 'sel open' : '') + (taken ? ' dim' : ''), tabindex: on || (!selDef && i === 0) ? '0' : '-1', 'data-k': 'advc:' + a.id, 'aria-expanded': open ? 'true' : 'false',
        onclick: () => select(a.id, 'cat'), ondblclick: () => addAdvantage(a),
        onkeydown: (e) => { if (e.target !== e.currentTarget) return; if (move(e, ids, i, 'cat')) return; if (e.key === 'Enter') { e.preventDefault(); addAdvantage(a); } else if (e.key === ' ') { e.preventDefault(); select(a.id, 'cat'); } } },
        // (the add button comes first, on the side nearest the Taken list it adds to)
        // (once it's taken, the button removes it. One that can be taken more than once has a counter instead, all of
        // it there even at 0, so nothing moves. A double-click on these is only two clicks: on the row, it would add it.)
        h('td', { class: 'c adv-add', ondblclick: (e) => e.stopPropagation() }, a.multi ? advCount(a) : taken ? removeBtn(a, `Remove ${a.name}`) : addBtn(a, `Add ${a.name}`)),
        h('td', {}, h('b', {}, a.name), a.ranked ? h('span', { class: 'faint small' }, ' · ranked') : null),
        h('td', {}, h('span', { class: 'chip type-' + a.type }, a.type)));
      return open ? [row, advDrop(a, 3, 'cat', a.id)] : row;
    });
    const mineIds = S.advantages.filter((a) => R.ADV[a.id]).map((a) => a.uid);
    const mineRows = S.advantages.map((a, i) => {
      const def = R.ADV[a.id];
      if (!def) return h('tr', {}, h('td', { colspan: 5 }, `Unknown advantage ${a.id}`), h('td', {}, h('button', { class: 'icon', onclick: () => { S.advantages.splice(i, 1); commit(); } }, '×')));
      const ranks = def.ranked ? Math.max(1, int(a.ranks)) : 1;
      const max = def.max === 'halfPL' ? Math.floor(pl / 2) : def.max;
      const suggest = def.suggest === 'skills' ? D.SKILLS.map((x) => x.id).concat(S.skills.filter((x) => x.spec).map(R.skillLabel)) : def.suggest;
      const g = grantText(def, ranks), iss = issuesFor((w) => w.adv === i);
      const open = ui.advIn === 'mine' && ui.advRow === a.uid;
      const row = h('tr', { class: (open ? 'sel open' : '') + (iss.length ? ' has-issue' : ''), 'data-adv': i, tabindex: '-1', 'data-k': 'advm:' + a.uid, 'aria-expanded': open ? 'true' : 'false',
        onclick: (e) => { if (e.target.closest('input, select, button, datalist')) return; select(a.uid, 'mine'); },
        onkeydown: (e) => { if (e.target !== e.currentTarget) return; if (move(e, mineIds, mineIds.indexOf(a.uid), 'mine')) return; if (e.key === 'Delete') { e.preventDefault(); S.advantages.splice(i, 1); commit(); } } },
        h('td', {}, h('b', {}, def.name), g ? h('div', { class: 'delta small' }, '→ ' + g) : null, iss.length ? inlineIssues(iss.filter((w) => !/exceeds its maximum/.test(w.text))) : null),
        h('td', { class: 'n' }, def.ranked ? stepper('adv-r-' + i, ranks, (v) => a.ranks = v, 1, null, def.name + ' ranks') : h('span', { class: 'faint' }, '—'),
          max && ranks > max ? h('div', { class: 'over small' }, `max ${max}`) : null),
        h('td', {}, a.id === 'minion' || a.id === 'sidekick' ? minionSelect('adv:' + a.uid) : def.detail ? [textIn('adv-d-' + i, a.detail, (v) => a.detail = v, { placeholder: def.detail, list: suggest ? 'adv-s-' + i : null, class: 'cell-in' }),
          suggest ? h('datalist', { id: 'adv-s-' + i }, suggest.map((x) => h('option', { value: x }))) : null] : null),
        h('td', { class: 'n' + (max && ranks > max ? ' over' : '') }, ranks),
        h('td', { class: 'c' }, h('button', { class: 'icon', title: 'Remove (Delete)', 'aria-label': `Remove ${def.name}`, onclick: (e) => { e.stopPropagation(); S.advantages.splice(i, 1); commit(); } }, '×')));
      return open ? [row, advDrop(def, 5, 'mine', a.uid)] : row;
    });
    return h('div', { class: 'fill-pane' },
      h('div', { class: 'pane-head' }, h('h2', {}, 'Advantages'), h('span', { class: 'muted small' }, '1 point per advantage or rank (p.130). Bonuses marked → are already applied across the sheet.')),
      panePick('advPane', [['mine', `Taken (${S.advantages.length})`], ['cat', 'Catalog']]),
      h('div', { class: 'xfer', 'data-pane': ui.advPane || 'mine' },
        h('section', { class: 'xfer-col' },
          h('div', { class: 'xfer-tools' }, h('b', {}, 'Taken'), h('span', { class: 'muted small' }, `${S.advantages.length} · ${pts(t.adv)}`)),
          h('div', { class: 'xfer-scroll', 'data-scroll': 'adv-mine' }, h('table', { class: 'grid-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Advantage'), h('th', { class: 'n' }, 'Ranks'), h('th', {}, 'Detail'), h('th', { class: 'n' }, 'Points'), h('th', {}))),
            h('tbody', {}, mineRows.length ? mineRows : h('tr', {}, h('td', { colspan: 5, class: 'muted' }, SHELL.phone() ? 'None yet. Tap Catalog, then + next to an advantage.' : SHELL.compact() ? 'None yet. Tap + next to an advantage in the catalog.'
              : 'None yet. Double-click an advantage in the catalog, or select it and press Enter.')))))),
        h('section', { class: 'xfer-col' },
          h('div', { class: 'xfer-tools' },
            h('input', { type: 'search', 'data-k': 'adv-q', value: ui.advQ, placeholder: `Search ${D.ADVANTAGES.length} advantages…`, 'aria-label': 'Search advantages', oninput: (e) => { ui.advQ = e.target.value; commit(); } }),
            h('span', { class: 'seg' }, ['All', 'Combat', 'Fortune', 'General', 'Skill'].map((ty) => h('button', { class: ui.advType === ty ? 'on' : '', onclick: () => { ui.advType = ty; commit(); } }, ty)))),
          h('div', { class: 'xfer-scroll', 'data-scroll': 'adv-cat' }, h('table', { class: 'grid-table' },
            h('thead', {}, h('tr', {}, h('th', { class: 'c adv-add' }, 'Add'), h('th', {}, `Catalog · ${list.length}`), h('th', {}, 'Type'))),
            h('tbody', {}, catRows.length ? catRows : h('tr', {}, h('td', { colspan: 3, class: 'muted' }, 'No matches.'))))))));
  }
  // ------------------------------------------------------------ smooth height changes
  // Growing or shrinking a box by animating its height makes the browser lay out the page again on every frame,
  // which drops frames on a busy screen (most of all in the desktop app's webview). Instead the box is laid out
  // once at its full height and only painted differently: a clip shows `from` → `to` pixels of it, and whatever
  // sits below it (in its scrolling area) slides up or down to match, which the graphics card does on its own.
  // The box's real height in the layout is el.offsetHeight (at least the larger of the two).
  //   o: { ms, ease, fill ('forwards' keeps the last frame, for a box that's swapped out when it ends) }
  // Returns { done: Promise, cancel() } — cancel puts everything back as laid out.
  function slideHeight(el, from, to, o) {
    const H = el.offsetHeight;
    const r = getComputedStyle(el).borderRadius || '0px';
    const clip = (v) => `inset(0 0 ${Math.max(0, H - v)}px 0 round ${r})`;
    const timing = { duration: o.ms, easing: o.ease, fill: o.fill || 'none' };
    const anims = [el.animate([{ clipPath: clip(from) }, { clipPath: clip(to) }], timing)].concat(slideBelow(el, from - H, to - H, timing));
    return { done: anims[0].finished.catch(() => {}), cancel: () => anims.forEach((a) => a.cancel()) };
  }
  // Move what's below a box, in the same scrolling area (its later siblings and its ancestors' later siblings;
  // side-by-side neighbours, which start level with it, stay put), from dy0 to dy1 pixels off where it is.
  // (Added to any other slide running on it: when one tile shrinks shut while another grows open, what's below
  // both follows both, rather than only the later one.)
  function slideBelow(el, dy0, dy1, timing) {
    const top = el.getBoundingClientRect().top + 1, stop = el.closest('[data-scroll]') || document.getElementById('app'), anims = [];
    for (let n = el; n && n !== stop; n = n.parentElement) {
      for (let s = n.nextElementSibling; s; s = s.nextElementSibling) {
        const pos = getComputedStyle(s).position;
        if (pos === 'absolute' || pos === 'fixed' || s.getBoundingClientRect().top < top) continue;
        anims.push(s.animate([{ transform: `translateY(${dy0}px)` }, { transform: `translateY(${dy1}px)` }], Object.assign({ composite: 'add' }, timing)));
      }
    }
    return anims;
  }
  // Slide the open description panel shut, then forget the selection (`clear`); opening is animated after the
  // redraw (afterRender → slideDrop), since the panel only exists once the page has been drawn. Used by the
  // advantages catalog and list ('adv') and the powers catalog ('pw').
  let dropOpening = null;
  // The row a panel belongs to fades to its open colour, or back, as the panel slides. (How it looks when it isn't
  // open is asked of the page, as that depends on the list, and on whether you're pointing at it.)
  function tintRow(el, opening, ms, easing) {
    const tr = el.closest('tr.adv-drop'), row = tr && tr.previousElementSibling;
    if (!row || !row.animate) return;
    const parts = [row, ...row.cells], was = row.className, color = () => parts.map((n) => getComputedStyle(n).backgroundColor);
    parts.forEach((n) => { n.style.transition = 'none'; });   // (or they'd start to change here)
    const open = color();
    row.classList.remove('sel', 'open'); const shut = color();
    row.className = was; color();
    parts.forEach((n) => { n.style.transition = ''; });
    parts.forEach((n, i) => {
      if (open[i] === shut[i]) return;
      const [from, to] = opening ? [shut[i], open[i]] : [open[i], shut[i]];
      n.animate([{ backgroundColor: from }, { backgroundColor: to }], { duration: ms, easing, fill: opening ? 'none' : 'forwards' });
    });
  }
  function closeDrop(kind, clear) {
    const el = document.querySelector(`#app .adv-drop-in[data-drop^="${kind}:"]`);
    let fired = false;
    const done = () => { if (fired) return; fired = true; clear(); commit(); };
    if (!el || reduceMotionMM()) return done();
    const box = el.closest('.xfer-scroll, .cat-scroll');
    const from = Math.min(el.offsetHeight, box ? Math.max(0, box.getBoundingClientRect().bottom - el.getBoundingClientRect().top) : el.offsetHeight);
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
    tintRow(el, false, 200, 'cubic-bezier(.4, 0, .2, 1)');
    slideHeight(el, from, 0, { ms: 200, ease: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' }).done.then(done);
    setTimeout(done, CORE.settle(260));   // in case the animation never reports finishing
  }
  const closeAdvDrop = () => closeDrop('adv', () => { ui.advSel = null; ui.advRow = null; ui.advIn = null; });
  function slideDrop() {
    if (!dropOpening) return;
    const el = document.querySelector(`#app .adv-drop-in[data-drop="${CSS.escape(dropOpening)}"]`); dropOpening = null;
    if (!el) return;
    // Long panels (a power's full rules can run to thousands of pixels) slide open only as far as the list can
    // show; the rest, out of sight below, is there when the slide ends. Otherwise the slide would race past.
    const box = el.closest('.xfer-scroll, .cat-scroll');
    const reach = Math.min(el.offsetHeight, box ? box.clientHeight : el.offsetHeight);
    if (!reduceMotionMM()) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      tintRow(el, true, 260, 'cubic-bezier(.2, .8, .2, 1)');
      slideHeight(el, 0, reach, { ms: 260, ease: 'cubic-bezier(.2, .8, .2, 1)' });
    }
    // Keep the whole panel in view if it opened near the bottom of the list.
    setTimeout(() => { const box = el.closest('.xfer-scroll, .cat-scroll'); if (!box) return; const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.bottom > b.bottom) box.scrollBy({ top: Math.min(r.bottom - b.bottom + 8, r.top - b.top - 40), behavior: reduceMotionMM() ? 'auto' : 'smooth' }); }, CORE.settle(230));
  }
  const reduceMotionMM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------ POWERS
  function catalogItems() {
    const items = [];
    for (const t of D.TEMPLATES) {
      const banned = t.effects.some((x) => R.EFF[x.eff].banned);
      items.push({ kind: 'tpl', key: 'tpl:' + t.id, id: t.id, name: t.name, cost: t.desc.split('•').pop().trim(), desc: t.desc.split('•')[0].trim(), tag: 'Sample power', type: 'Sample powers', cat: R.EFF[t.effects[0].eff].type, page: t.page, banned });
    }
    // ready-made equipment (shown under the Equipment filter only), priced by building it
    for (const t of D.EQUIPMENT) {
      const pw = equipFromCatalog(t), c = R.powerCost(pw).total;
      items.push({ kind: 'gear', key: 'gear:' + t.id, id: t.id, name: t.name, cost: `${c} ep`, desc: t.desc || pw.effects.map((e) => R.effectText(e, measCtx)).join(', ') || (t.hq ? t.hq.features.join(', ') : ''),
        tag: t.cat, type: 'Equipment', cat: 'Equipment', page: t.kind === 'vehicle' ? 224 : t.kind === 'hq' ? 229 : 214 });
    }
    for (const e of R.effectsList()) items.push({ kind: 'eff', key: 'eff:' + e.id, id: e.id, name: e.name, cost: costLabel(e), desc: e.desc, tag: e.type + ' effect', type: e.type, page: e.page, banned: e.banned, note: e.brewNote });
    return items;
  }

  function effectParams(e) {
    const def = R.EFF[e.eff], resist = R.effResist(e);
    const reach = R.rangeReach(e, measCtx.str);
    return `${cap(def.action === 'none' ? 'no action' : def.action)} · ${RANGE_NAMES[R.effRange(e, false, measCtx.str)]}${reach ? ` (${RANGE_NAMES[reach.range].toLowerCase()} at rank ${reach.rank})` : ''}${R.hasMod(e, 'area') ? ' area' : ''} · ${cap(R.effDuration(e))}${resist && R.targetsOthers(e) ? ` · resisted by ${resist}` : ''}`;
  }

  function powerDetail(x, inline) {
    if (!x) return h('aside', { class: 'pw-detail empty' }, h('p', { class: 'muted' }, 'Select an effect or sample power to see its details, then add it with ', h('b', {}, '+ Add power'), '.'));
    const body = [];
    if (x.kind === 'eff') {
      const def = R.EFF[x.id], e = newEffect(x.id);
      body.push(h('p', { class: 'params' }, h('b', {}, effectParams(e))), richRules(effectText(x.id)));
      if (x.note) body.push(brewNote(x.note));
      const mods = def.mods || [];
      for (const [k, label] of [['e', 'Extras'], ['f', 'Flaws']]) {
        const ms = mods.filter((m) => m.k === k);
        if (ms.length) body.push(h('h3', {}, label), h('dl', { class: 'mod-list' }, ms.map((m) => [h('dt', { class: k === 'e' ? 'extra' : 'flaw' }, m.name, h('span', { class: 'faint' }, ' ' + modDefText(m))), h('dd', {}, modText(x.id, m))])));
      }
      if (!mods.length) body.push(h('p', { class: 'muted small' }, 'No effect-specific modifiers — general extras and flaws still apply.'));
    } else if (x.kind === 'gear') {
      const t = D.EQUIPMENT.find((y) => y.id === x.id), pw = equipFromCatalog(t);
      if (t.desc) body.push(h('p', {}, t.desc));
      if (t.vehicle) { const vt = R.vehicleTraits(t.vehicle); body.push(h('p', { class: 'small' }, `${vt.base.name} vehicle · Strength ${t.vehicle.str} · Toughness ${t.vehicle.tough}`)); }
      if (t.hq) body.push(h('p', { class: 'small' }, `${t.hq.size} · Toughness ${t.hq.tough} · ${t.hq.features.join(', ')}`));
      if (pw.effects.length) body.push(h('div', { class: 'pw-block small' }, R.powerLines(pw, measCtx).map((l) => h('div', {}, l.name ? h('b', {}, l.name + ': ') : null, l.text, '.'))));
      body.push(h('p', { class: 'muted small' }, 'Bought with equipment points (5 per rank of the Equipment advantage). Edit it freely once it’s added.'));
    } else {
      const t = D.TEMPLATES.find((y) => y.id === x.id);
      body.push(h('p', {}, x.desc), h('h3', {}, t.effects.length > 1 ? 'Built from these effects' : 'Built from'));
      for (const pe of t.effects) {
        const e = newEffect(pe.eff, pe), def = R.EFF[pe.eff];
        body.push(h('div', { class: 'pw-detail-eff' }, h('div', {}, h('b', {}, R.effectText(e, measCtx)), ' ', pg(def.page)), h('div', { class: 'muted small' }, effectParams(e)), h('div', { class: 'small' }, richRules(effectText(pe.eff))),
          brewNote(def.brewNote)));
      }
    }
    const add = h('button', { class: 'btn primary small', disabled: x.banned, title: x.banned ? `Banned by ${rulesName()}` : null, onclick: (ev) => { ev.stopPropagation(); addPower(x.kind, x.id); } }, x.banned ? `Banned by ${rulesName()}` : `+ Add ${x.name}`);
    const meta = h('div', { class: 'adv-drop-meta' }, h('span', { class: 'chip kind' }, x.tag), h('span', { class: 'chip' }, x.cost), pg(x.page), x.banned ? h('span', { class: 'chip house' }, 'banned') : null);
    // In the catalog the details slide open under the entry's row, like the advantages catalog's.
    if (inline) return h('div', { class: 'pw-detail inline kind-' + x.kind }, meta, body, add);
    return h('aside', { class: 'pw-detail kind-' + x.kind },
      h('div', { class: 'pw-detail-head' }, h('h3', {}, x.name), h('button', { class: 'icon', title: 'Clear selection', 'aria-label': 'Clear selection', onclick: () => { ui.pwSel = null; commit(); } }, '×')),
      meta, body, add);
  }

  // The power catalog, shown in the editor pane while adding: search, a category filter, a table of sample
  // powers and effects, and the selected entry's details above it. Double-click, Enter or + adds.
  // A catalog entry's cost: the figure, then its unit in lighter type ("2/rank", "4 points", "3 ep").
  function catCost(x) {
    if (x.banned) return h('span', { class: 'cat-cost banned' }, 'banned');
    const t = x.cost.replace(/\s*\(.*\)$/, '').replace(/ points? per rank/, '/rank'), m = /^(\d+)\s*(.*)$/.exec(t);
    return h('span', { class: 'cat-cost', title: x.cost }, m ? [h('b', {}, m[1]), h('small', {}, m[2].startsWith('/') ? m[2] : ' ' + m[2])] : h('small', {}, t));
  }
  function powerCatalog(all) {
    const q = ui.pwQ.trim().toLowerCase();
    const cats = ['All', 'Attack', 'Control', 'Defense', 'General', 'Movement', 'Sensory', 'Equipment'];
    if (!cats.includes(ui.pwCat)) ui.pwCat = 'All';
    const samples = ui.pwSamples !== false;
    // A sample power’s summary lists the effects it’s built from, so it is searched like a tag.
    // A sample power is filed under its first effect's type; the toggle hides them all.
    const shown = all.filter((x) => (ui.pwCat === 'Equipment' ? x.kind === 'gear' : x.kind !== 'gear') && (x.kind !== 'tpl' || samples) && (ui.pwCat === 'All' || ui.pwCat === (x.kind === 'tpl' ? x.cat : x.type)))
      .map((x, i) => ({ x, i, s: searchScore(q, x.name, x.desc, x.kind !== 'eff' ? `${x.tag} ${x.desc}` : x.tag) })).filter((r) => r.s > 0)
      // Best match first; on a tie effects come before sample powers, then the usual order.
      .sort((a, b) => b.s - a.s || (q ? (a.x.kind === 'eff' ? 0 : 1) - (b.x.kind === 'eff' ? 0 : 1) : 0) || a.i - b.i).map((r) => r.x);
    const sel_ = all.find((x) => x.key === ui.pwSel);
    const keys = shown.map((x) => x.key);
    const pick = (key) => { ui.pwSel = key; commit(); CORE.focusSmooth(document.querySelector(`[data-k="pc:${key}"]`)); };
    return h('div', { class: 'catalog' },
      // The header: title and count, a search box, then one chip per effect type and a switch for sample powers.
      h('div', { class: 'cat-tools' },
        h('div', { class: 'cat-title', title: 'Drag an effect or sample power into the outline, or double-click it, to add it' },
          h('h3', {}, 'Catalog'), h('span', { class: 'cat-count' }, `${shown.length} shown`), h('span', { class: 'grow' }),
          h('button', { type: 'button', class: 'cat-chip cat-samples kind-tpl' + (samples ? ' on' : ''), 'aria-pressed': samples ? 'true' : 'false',
            title: 'Sample powers: ready-made builds from the book, tagged “Sample”. Switch off to list just the effects.', onclick: () => { ui.pwSamples = !samples; commit(); } }, 'Samples')),
        h('label', { class: 'cat-search' }, SHELL.icon('search'),
          h('input', { type: 'search', 'data-k': 'pw-q', value: ui.pwQ, placeholder: samples ? 'Search effects & samples' : 'Search effects', 'aria-label': 'Search powers', oninput: (e) => { ui.pwQ = e.target.value; commit(); },
            onkeydown: (e) => { if (e.key === 'ArrowDown' && keys.length) { e.preventDefault(); pick(keys[0]); } else if (e.key === 'Enter' && shown.length === 1 && !shown[0].banned) addPower(shown[0].kind, shown[0].id); } })),
        h('div', { class: 'cat-chips', role: 'group', 'aria-label': 'Effect type' },
          cats.map((c) => h('button', { type: 'button', class: 'cat-chip' + (c === 'All' ? '' : ' type-' + c) + (ui.pwCat === c ? ' on' : ''), 'aria-pressed': ui.pwCat === c ? 'true' : 'false',
            onclick: () => { ui.pwCat = c; commit(); } }, c === 'All' ? null : h('i', { class: 'cat-dot', 'aria-hidden': 'true' }), c)))),
      // Only the list scrolls, below the search and filters.
      h('div', { class: 'cat-scroll', 'data-scroll': 'pw-cat' },
      h('table', { class: 'grid-table cat-table' },
        h('tbody', {}, shown.length ? shown.map((x, i) => [h('tr', { class: `kind-${x.kind} type-${x.kind === 'gear' ? 'Equipment' : x.cat || x.type}` + (x.key === ui.pwSel ? ' sel' : '') + (x.banned ? ' dim' : ''), tabindex: x.key === ui.pwSel || (!sel_ && i === 0) ? '0' : '-1', 'data-k': 'pc:' + x.key,
          title: x.banned ? `Banned by ${rulesName()}` : null,
          onclick: () => { if (ui.pwSel === x.key) closeDrop('pw', () => { ui.pwSel = null; }); else { ui.pwSel = x.key; dropOpening = 'pw:' + x.key; commit(); } }, ondblclick: () => { if (!x.banned) addPower(x.kind, x.id); },
          draggable: x.banned ? null : 'true', ondragstart: (e) => dragStart(e, { type: 'cat', kind: x.kind, id: x.id, name: x.name }), ondragend: dragEnd,
          onkeydown: (e) => { const k = e.key; if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); pick(keys[Math.max(0, Math.min(keys.length - 1, i + (k === 'ArrowDown' ? 1 : -1)))]); } else if (k === 'Enter' && !x.banned) { e.preventDefault(); addPower(x.kind, x.id); } } },
          h('td', {}, h('div', { class: 'cat-n' }, h('b', {}, x.name), h('span', { class: 'grow' }), catCost(x)),
            h('div', { class: 'cat-d' }, x.kind === 'tpl' ? h('span', { class: 'cat-tag' }, 'Sample') : null, x.desc)),
          h('td', { class: 'c' }, x.banned ? null : h('button', { class: 'add-btn', title: x.kind === 'gear' ? `Add ${x.name} to your equipment` : `Add ${x.name} as a new power`, 'aria-label': `Add ${x.name}`, onclick: (e) => { e.stopPropagation(); addPower(x.kind, x.id); } }, '+'))),
          x.key === ui.pwSel ? h('tr', { class: 'adv-drop pw-drop' }, h('td', { colspan: 2 },
            h('div', { class: 'adv-drop-in', 'data-drop': 'pw:' + x.key }, h('div', { class: 'adv-drop-body' }, powerDetail(x, true))))) : null])
          : h('tr', {}, h('td', { colspan: 2, class: 'muted' }, 'No matches.'))))));
  }

  // ------------------------------------------------------------ Powers: drag and drop
  // Anything in the outline can be dragged, and so can catalog entries. Where it lands decides what happens,
  // and a label by the pointer says so before you let go:
  //   on a power        → into it, working alongside its other effects (a power onto a power: merge them;
  //                        near its top/bottom edge: reorder)
  //   on an effect      → beside it, in the same group (top/bottom edge), or, dropped on its middle, joined
  //                        with it: an array (A or B) if it's always working, or the same mode if it's in one
  //   on a mode         → into that mode (a mode onto a mode of the same power: reorder / move to that array)
  //   on an array       → a new alternate (a mode onto it: move the mode into that array)
  //   on empty space    → a new power (from the catalog) or move the power to the end
  //   on Equipment      → (equipment from the catalog, and only that) a new item; the section is lit up while
  //                        equipment is being dragged, as nowhere else will take it
  let drag = null;   // { src, plan, el }
  const dragHint = h('div', { class: 'drag-hint', hidden: true });
  document.body.append(dragHint);
  const nodeName = (n) => n.type === 'power' ? (n.p.name || 'this power') : n.type === 'array' ? arrName(n.p, n.p.arrays.indexOf(n.arr))
    : n.type === 'mode' ? R.modeLabel(n.p, n.m) : (n.e.label || `${effName(n.e)} ${R.effRank(n.e)}`);
  const powerOf = (e) => S.powers.find((p) => p.effects.includes(e));
  // Take an effect out of its power; tidy up the mode it leaves (an emptied mode goes, an array left with one
  // mode is broken up) and the power (an emptied power goes).
  function detachEffect(e) {
    const p = powerOf(e), am = R.arrayOf(p, e);
    p.effects.splice(p.effects.indexOf(e), 1); delete e.mode;
    return () => {
      if (am && !R.modeEffects(p, am.mode).length && am.arr.modes.includes(am.mode)) {
        am.arr.modes.splice(am.arr.modes.indexOf(am.mode), 1);
        if (am.arr.active === am.mode.uid) am.arr.active = null;
        if (am.arr.modes.length < 2 && p.arrays.includes(am.arr)) breakUpArray(p, am.arr);
      }
      if (!p.effects.length && S.powers.includes(p)) S.powers.splice(S.powers.indexOf(p), 1);
    };
  }
  // Put effects into power p, in mode (uid) or always working, before/after an anchor effect or at the end.
  function placeEffects(list, p, mode, anchor, after) {
    for (const e of list) { if (mode) e.mode = mode; else delete e.mode; }
    const i = anchor && p.effects.includes(anchor) ? p.effects.indexOf(anchor) + (after ? 1 : 0) : p.effects.length;
    p.effects.splice(i, 0, ...list);
  }
  function catalogEffects(src) {
    if (src.kind === 'eff') return [newEffect(src.id)];
    const t = D.TEMPLATES.find((x) => x.id === src.id), list = t.effects.map((pe) => newEffect(pe.eff, pe));
    if (list.length === 1) list[0].label = t.name;
    return list;
  }
  // What dropping src on tgt (a tree node, or null for the empty space) in zone ('before'|'into'|'after') does.
  function dropPlan(src, tgt, zone) {
    // Equipment from the catalog goes only into the outline's Equipment section, and only it goes there.
    const gear = src.type === 'cat' && src.kind === 'gear';
    if (tgt && tgt.type === 'equip') return gear ? { label: `Add ${src.name} to your equipment`, go: () => {
      addEquipment('item', src.id); const p = S.powers[S.powers.length - 1]; return p ? { type: 'power', id: p.uid } : null; } } : null;
    if (gear) return null;
    const T = tgt && findNode(tgt);
    if (tgt && !T) return null;
    // --- from the catalog
    if (src.type === 'cat') {
      const fx = () => catalogEffects(src);
      if (!T || (T.type === 'power' && zone !== 'into')) return { label: src.kind === 'eff' ? `New power, with ${src.name} in it` : `New power: ${src.name}`, go: () => {
        const p = { uid: uid(), name: src.kind === 'eff' ? '' : src.name, effects: fx() };
        const i = T ? S.powers.indexOf(T.p) + (zone === 'after' ? 1 : 0) : S.powers.length;
        S.powers.splice(i, 0, p); return { type: 'power', id: p.uid }; } };
      return effectDrop(fx, T, zone, src.name);
    }
    const S0 = findNode(src); if (!S0) return null;
    // --- an effect
    if (src.type === 'effect') {
      if (T && T.type === 'effect' && T.e === S0.e) return null;
      if (T && T.type === 'mode' && S0.e.mode === T.m.uid && powerOf(S0.e) === T.p) return null;
      if (!T && S0.p.effects.length === 1) return dropPlan({ type: 'power', id: S0.p.uid }, null, 'into');
      if (!T) return { label: `Move ${nodeName(S0)} into a new power`, go: () => { const done = detachEffect(S0.e); const p = { uid: uid(), name: S0.e.label || '', effects: [S0.e] }; S.powers.push(p); done(); return { type: 'effect', id: S0.e.uid }; } };
      return effectDrop(() => [S0.e], T, zone, nodeName(S0), S0.e);
    }
    // --- a mode: reorder within its array, or move to another array of the same power
    if (src.type === 'mode') {
      if (!T || T.p !== S0.p) return null;
      if (T.type === 'mode' && T.m !== S0.m && zone !== 'into') {
        const toIdx = (arr) => { const i = arr.modes.indexOf(T.m) + (zone === 'after' ? 1 : 0); return arr === S0.arr && arr.modes.indexOf(S0.m) < i ? i - 1 : i; };
        const ni = toIdx(T.arr);
        return { label: `Move ${nodeName(S0)} ${zone} ${nodeName(T)}${ni === 0 ? ' (becomes the primary)' : ''}${T.arr !== S0.arr ? ` in ${nodeName({ type: 'array', p: T.p, arr: T.arr })}` : ''}`, go: () => moveMode(S0, T.arr, ni) };
      }
      if (T.type === 'array' && T.arr !== S0.arr) return { label: `Move ${nodeName(S0)} into ${nodeName(T)}`, go: () => moveMode(S0, T.arr, T.arr.modes.length) };
      return null;
    }
    // --- an array: move it, with its effects, to another power
    if (src.type === 'array') {
      if (!T || T.type !== 'power' || T.p === S0.p) return null;
      return { label: `Move ${nodeName(S0)} to ${nodeName(T)}`, go: () => {
        const from = S0.p, ids = new Set(S0.arr.modes.map((m) => m.uid)), fx = from.effects.filter((e) => ids.has(e.mode));
        from.effects = from.effects.filter((e) => !ids.has(e.mode)); from.arrays.splice(from.arrays.indexOf(S0.arr), 1);
        T.p.effects.push(...fx); (T.p.arrays = T.p.arrays || []).push(S0.arr);
        if (!from.effects.length) S.powers.splice(S.powers.indexOf(from), 1);
        return { type: 'array', id: S0.arr.uid }; } };
    }
    // --- a power: reorder, or merge into another power
    if (src.type === 'power') {
      if (T && T.type !== 'power') return null;
      if (T && T.p === S0.p) return null;
      if (T && zone === 'into') return { label: `Merge ${nodeName(S0)} into ${nodeName(T)}`, go: () => {
        T.p.effects.push(...S0.p.effects); (T.p.arrays = T.p.arrays || []).push(...(S0.p.arrays || []));
        S.powers.splice(S.powers.indexOf(S0.p), 1); return { type: 'power', id: T.p.uid }; } };
      return { label: T ? `Move ${nodeName(S0)} ${zone} ${nodeName(T)}` : `Move ${nodeName(S0)} to the end`, go: () => {
        S.powers.splice(S.powers.indexOf(S0.p), 1);
        const i = T ? S.powers.indexOf(T.p) + (zone === 'after' ? 1 : 0) : S.powers.length;
        S.powers.splice(i, 0, S0.p); return { type: 'power', id: S0.p.uid }; } };
    }
    return null;
  }
  // Effects (moved, or new from the catalog) dropped on a tree node. own: the effect being moved, if any.
  function effectDrop(make, T, zone, name, own) {
    const take = () => { const done = own ? detachEffect(own) : () => {}; return { list: make(), done }; };
    const sel = (list) => ({ type: 'effect', id: list[0].uid });
    if (T.type === 'power') return { label: `Into ${nodeName(T)}: works alongside its other effects`, go: () => { const { list, done } = take(); placeEffects(list, T.p, null); done(); return sel(list); } };
    if (T.type === 'mode') return { label: `Into mode ${nodeName(T)}: works together with what’s in it`, go: () => { const { list, done } = take(); placeEffects(list, T.p, T.m.uid); done(); return sel(list); } };
    if (T.type === 'array') return { label: `New alternate in ${nodeName(T)}`, go: () => {
      const m = { uid: uid(), name: '' }; T.arr.modes.push(m); const { list, done } = take(); placeEffects(list, T.p, m.uid); done(); return sel(list); } };
    // onto an effect
    const tm = T.e.mode, am = R.arrayOf(T.p, T.e);
    if (zone === 'into' && !am) return { label: `Make an array: ${nodeName(T)} or ${name}`, go: () => {
      const { list, done } = take(); const arr = newArray(T.p); T.e.mode = arr.modes[0].uid; placeEffects(list, T.p, arr.modes[1].uid, T.e, true); done(); return { type: 'array', id: arr.uid }; } };
    const where = am ? `in ${R.modeLabel(T.p, am.mode)}, working together` : 'always working';
    return { label: zone === 'into' ? `Join ${nodeName(T)} ${where}` : `${zone === 'before' ? 'Before' : 'After'} ${nodeName(T)}, ${where}`,
      go: () => { const { list, done } = take(); placeEffects(list, T.p, tm, T.e, zone !== 'before'); done(); return sel(list); } };
  }
  function moveMode(S0, arr, i) {
    const from = S0.arr, inUse = R.activeMode(arr);   // the mode shown on the sheet stays the same
    from.modes.splice(from.modes.indexOf(S0.m), 1);
    if (from !== arr && R.activeMode(from) === S0.m) from.active = null;
    arr.modes.splice(i, 0, S0.m);
    if (inUse && arr.modes.includes(inUse)) arr.active = inUse === arr.modes[0] ? null : inUse.uid;
    if (from !== arr && from.modes.length < 2) breakUpArray(S0.p, from);
    return { type: 'mode', id: S0.m.uid };
  }
  function zoneOf(e, tgt) {
    if (!tgt || tgt.type === 'equip') return 'into';
    const r = e.currentTarget.getBoundingClientRect(), y = (e.clientY - r.top) / r.height;
    const src = drag && drag.src;
    if (tgt.type === 'array') return 'into';
    if (tgt.type === 'mode') return src && src.type === 'mode' ? (y < .5 ? 'before' : 'after') : 'into';
    if (tgt.type === 'power' && src && src.type === 'power') return y < .3 ? 'before' : y > .7 ? 'after' : 'into';
    if (tgt.type === 'power') return src && src.type === 'cat' ? (y < .25 ? 'before' : y > .75 ? 'after' : 'into') : 'into';
    return y < .3 ? 'before' : y > .7 ? 'after' : 'into';
  }
  function clearMarks() { document.querySelectorAll('.drop-before, .drop-after, .drop-into').forEach((el) => el.classList.remove('drop-before', 'drop-after', 'drop-into')); }
  function dragStart(e, src) {
    drag = { src, plan: null };
    e.dataTransfer.effectAllowed = src.type === 'cat' ? 'copy' : 'move';
    try { e.dataTransfer.setData('text/plain', src.name || src.id); } catch (err) {}
    e.currentTarget.classList.add('dragging');
    document.body.classList.add('is-dragging');
    if (src.type === 'cat' && src.kind === 'gear') document.body.classList.add('drag-gear');
    // A compact drag image (the name in a small label) instead of a picture of the whole row, which the system
    // draws above everything and would cover the hint.
    try {
      const nm = src.name || (src.type === 'power' ? nodeName({ type: 'power', p: S.powers.find((p) => p.uid === src.id) || {} }) : e.currentTarget.textContent.trim().split('\n')[0]).slice(0, 40);
      const ghost = h('div', { class: 'drag-ghost' }, nm);
      document.body.append(ghost);
      e.dataTransfer.setDragImage(ghost, -8, -8);
      setTimeout(() => ghost.remove(), 0);
    } catch (err) {}
  }
  function dragEnd(e) {
    if (e && e.currentTarget) e.currentTarget.classList.remove('dragging');
    drag = null; clearMarks(); dragHint.hidden = true; document.body.classList.remove('is-dragging', 'drag-gear');
  }
  function dragOver(e, tgt) {
    if (!drag) return;
    const zone = zoneOf(e, tgt), plan = dropPlan(drag.src, tgt, zone);
    clearMarks();
    if (!plan) { dragHint.hidden = true; return; }
    e.preventDefault(); e.stopPropagation();
    e.dataTransfer.dropEffect = drag.src.type === 'cat' ? 'copy' : 'move';
    drag.plan = plan;
    (tgt ? e.currentTarget : e.currentTarget.querySelector('.tn-end') || e.currentTarget).classList.add('drop-' + zone);
    dragHint.textContent = plan.label; dragHint.hidden = false;
    // above and to the right of the pointer, where the drag image (below and to the right) can't cover it
    const hb = dragHint.getBoundingClientRect();
    dragHint.style.left = Math.min(e.clientX + 12, innerWidth - hb.width - 8) + 'px';
    dragHint.style.top = Math.max(8, e.clientY - hb.height - 12) + 'px';
  }
  function dragLeave(e) { if (e.currentTarget.contains(e.relatedTarget)) return; e.currentTarget.classList.remove('drop-before', 'drop-after', 'drop-into'); }
  // Dropping on the editor in the middle: into the power it shows, or, over one of its array's modes, into that
  // mode. Works for an effect from the catalog and for anything the outline would take into a power.
  function edDropTarget(e, p) {
    const mode = e.target.closest && e.target.closest('.ed-mode[data-mode]');
    return { el: mode || e.currentTarget, tgt: mode ? { type: 'mode', id: mode.dataset.mode } : p ? { type: 'power', id: p.uid } : null };
  }
  function edDragOver(e, p) {
    if (!drag) return;
    const { el, tgt } = edDropTarget(e, p), plan = dropPlan(drag.src, tgt, 'into');
    clearMarks();
    if (!plan) { dragHint.hidden = true; return; }
    e.preventDefault(); e.stopPropagation();
    e.dataTransfer.dropEffect = drag.src.type === 'cat' ? 'copy' : 'move';
    drag.plan = plan;
    el.classList.add('drop-into');
    dragHint.textContent = plan.label; dragHint.hidden = false;
    const hb = dragHint.getBoundingClientRect();
    dragHint.style.left = Math.min(e.clientX + 12, innerWidth - hb.width - 8) + 'px';
    dragHint.style.top = Math.max(8, e.clientY - hb.height - 12) + 'px';
  }
  function edDrop(e, p) {
    if (!drag) return;
    const { tgt } = edDropTarget(e, p), plan = dropPlan(drag.src, tgt, 'into');
    e.preventDefault(); e.stopPropagation();
    dragEnd();
    if (!plan) return;
    const next = plan.go();
    if (next) { flashNode(next.type, next.id); if (next.type === 'effect') selectNode('effect', next.id); else if (next.type === 'power') selectNode('power', next.id); }
    commit();
  }
  function dropOn(e, tgt) {
    if (!drag) return;
    const plan = dropPlan(drag.src, tgt, zoneOf(e, tgt));
    e.preventDefault(); e.stopPropagation();
    dragEnd();
    if (!plan) return;
    const next = plan.go();
    if (next) { selectNode(next.type, next.id); flashNode(next.type, next.id); }
    commit();
  }

  // ------------------------------------------------------------ the Powers workspace
  // An outline on the left (power › effects, arrays › modes › effects) and an editor for the selected item on
  // the right; both scroll on their own. The catalog takes the editor's place while you add a power.
  // ui.pwNode = { type: 'power' | 'array' | 'mode' | 'effect', id }
  function findNode(n) {
    if (!n) return null;
    for (const p of S.powers) {
      if (n.type === 'power' && p.uid === n.id) return { type: 'power', p };
      if (n.type === 'effect') { const e = p.effects.find((x) => x.uid === n.id); if (e) return { type: 'effect', p, e }; }
      for (const arr of p.arrays || []) {
        if (n.type === 'array' && arr.uid === n.id) return { type: 'array', p, arr };
        if (n.type === 'mode') { const m = arr.modes.find((x) => x.uid === n.id); if (m) return { type: 'mode', p, arr, m }; }
      }
    }
    return null;
  }
  // The row of something just added or dropped flashes once in the outline.
  let flashKey = null;
  const flashNode = (type, id) => { flashKey = { k: type + ':' + id, t: Date.now() }; };
  const selectNode = (type, id) => { ui.pwNode = { type, id }; ui.pwRule = null; edFocus = { type, id }; };
  // Renaming a power in the outline: one click on its name turns the name into a text box. Enter or clicking
  // away keeps the new name; Esc puts the old one back.
  let renaming = null;   // { uid, was } while a power's name is being edited in the outline
  function startRename(p) {
    selectNode('power', p.uid); renaming = { uid: p.uid, was: p.name || '' }; commit();
    const f = document.querySelector(`[data-k="tn-rn-${p.uid}"]`); if (f) { f.focus(); f.select(); }
  }
  function endRename(p, keep) {
    if (!renaming || renaming.uid !== p.uid) return;
    if (!keep) p.name = renaming.was;
    renaming = null; commit();
    const r = document.querySelector(`[data-k="tn:power:${p.uid}"]`); if (r) r.focus({ preventScroll: true });
  }
  // the name as a text box, sized to the row; typing changes the power's name as you go
  const renameBox = (p) => h('input', { class: 'tn-rn', 'data-k': 'tn-rn-' + p.uid, value: p.name || '', placeholder: 'Unnamed power', 'aria-label': 'Power name', draggable: 'false',
    onclick: (e) => e.stopPropagation(), onmousedown: (e) => e.stopPropagation(), ondragstart: (e) => { e.preventDefault(); e.stopPropagation(); },
    oninput: (e) => { p.name = e.target.value; const ed = document.querySelector(`[data-k="pw-n-${p.uid}"]`); if (ed) ed.value = p.name; },
    onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); endRename(p, true); } else if (e.key === 'Escape') { e.preventDefault(); endRename(p, false); } },
    onblur: () => { if (renaming && renaming.uid === p.uid) endRename(p, true); } });
  // (In a narrow window, this is the power builder's list of powers instead: js/mm/bench.js.)
  function viewPowers(ctx) {
    if (SHELL.compact()) return h('div', {}, MMBENCH.list);
    const { t, d } = ctx;
    let node = findNode(ui.pwNode);
    if (!node && S.powers.length) { ui.pwNode = { type: 'power', id: S.powers[0].uid }; node = findNode(ui.pwNode); }
    const adding = false;   // the catalog has its own column now; nothing is hidden while adding
    // tree rows, in display order (for the arrow keys)
    const rows = [], order = [];
    const fxType = (e) => 'type-' + R.EFF[e.eff].type;
    const row = (type, id, depth, opts) => {
      const on = !adding && ui.pwNode && ui.pwNode.type === type && ui.pwNode.id === id;
      order.push({ type, id, depth, power: opts.power });
      const flash = flashKey && flashKey.k === type + ':' + id && Date.now() - flashKey.t < 900;
      const editing = type === 'power' && renaming && renaming.uid === id;
      rows.push(h('div', { class: `tn tn-${type}` + (on ? ' sel' : '') + (flash ? ' flash' : '') + (editing ? ' renaming' : '') + (opts.cls ? ' ' + opts.cls : ''), role: 'treeitem', 'aria-level': depth + 1, 'aria-selected': on ? 'true' : 'false',
        'aria-expanded': opts.open == null ? null : opts.open ? 'true' : 'false', tabindex: on ? '0' : '-1', 'data-k': `tn:${type}:${id}`, style: `--d:${depth}`,
        onclick: () => { selectNode(type, id); commit(); }, onkeydown: (e) => treeKey(e, type, id),
        draggable: editing ? 'false' : 'true', ondragstart: (e) => dragStart(e, { type, id }), ondragend: dragEnd,
        ondragover: (e) => dragOver(e, { type, id }), ondragleave: dragLeave, ondrop: (e) => dropOn(e, { type, id }) },
        opts.open == null ? h('span', { class: 'tn-car' }) : h('span', { class: 'tn-car', onclick: (e) => { e.stopPropagation(); toggleTree(opts.power); } }, opts.open ? '▾' : '▸'),
        opts.lead || h('span'), h('span', { class: 'tn-l' }, opts.label), opts.warn ? h('span', { class: 'w', title: opts.warn }, '⚠') : h('span'), h('span', { class: 'tn-c' + (opts.worth ? ' worth' : ''), title: opts.costTitle || null }, opts.cost),
        // every row has its quick remove button (Ctrl+Z brings it back)
        xBtn(type, id, type === 'mode' ? 'mode and its effects' : type === 'array' ? 'array and every effect in it' : type)));
    };
    const warnText = (list) => list.length ? list.map((w) => w.text).join('\n') : null;
    // the hero's powers first, then their equipment under its own heading (bought with equipment points)
    const treePower = (p) => {
      const pc = R.powerCost(p), closed = ui.treeClosed && ui.treeClosed[p.uid];
      const nameEl = renaming && renaming.uid === p.uid ? renameBox(p)
        : h('b', { class: 'tn-name', title: 'Click to rename', onclick: (e) => { e.stopPropagation(); startRename(p); } }, p.name || 'Unnamed power');
      row('power', p.uid, 0, { power: p.uid, open: !closed, label: nameEl, cost: pc.total, cls: p.equip ? 'eq' + (p.vehicle ? ' eq-veh' : p.hq ? ' eq-hq' : '') : '',
        lead: p.equip ? eqIcon(p.vehicle ? 'vehicle' : p.hq ? 'hq' : 'item') : null, warn: warnText(issuesFor((w) => w.power === p.uid))});
      if (closed) return;
      const fxRow = (e, depth, cls, worth) => row('effect', e.uid, depth, { power: p.uid, cls: (cls || '') + ' ' + fxType(e), lead: h('span', { class: 'tn-dot' }),
        label: e.label ? [h('span', {}, e.label), h('small', {}, ` ${effName(e)} ${R.effRank(e)}`)] : `${effName(e)} ${R.effRank(e)}`,
        cost: pc.effects[e.uid].total, worth, costTitle: worth ? 'What this effect is worth; an alternate mode costs only its flat price' : null, warn: warnText(issuesFor((w) => w.effect === e.uid))});
      for (const e of p.effects) if (!R.arrayOf(p, e)) fxRow(e, 1);
      (p.arrays || []).forEach((arr, ai) => {
        const ac = arrClass(ai), cost = arr.modes.reduce((n, m) => n + pc.modes[m.uid].cost, 0);
        row('array', arr.uid, 1, { power: p.uid, cls: ac, lead: h('span', { class: 'tn-tag' }, arrName(p, ai)), label: h('small', {}, `pick one${arr.dynamic ? ' · dynamic' : ''}`), cost });
        const cur = R.activeMode(arr);
        arr.modes.forEach((m, i) => {
          row('mode', m.uid, 2, { power: p.uid, cls: ac + ' in-arr',
            lead: h('span', { class: 'tn-radio' + (m === cur ? ' on' : ''), title: m === cur ? 'In use on the sheet' : 'Use this mode on the sheet', role: 'radio', 'aria-checked': m === cur ? 'true' : 'false',
              onclick: (e) => { e.stopPropagation(); arr.active = i === 0 ? null : m.uid; commit(); } }),
            label: [h('span', {}, R.modeLabel(p, m)), h('small', {}, i === 0 ? ' primary' : '')], cost: pc.modes[m.uid].cost, warn: warnText(issuesFor((w) => w.mode === m.uid)) });
          for (const e of R.modeEffects(p, m)) fxRow(e, 3, ac + ' in-arr', i > 0);
        });
      });
    };
    S.powers.filter((p) => !p.equip).forEach(treePower);
    const nPowerRows = rows.length;   // (the rows after this are the Equipment part, laid out apart: see the tree below)
    // The Powers heading, like Equipment's below: its name and what the powers cost
    const pwHead = h('div', { class: 'tn-sec tn-sec-pw', role: 'presentation' },
      h('div', { class: 'tn-sec-top' }, h('span', { class: 'tn-sec-t' }, 'Powers'),
        h('span', { class: 'tn-sec-n', title: 'Character points spent on powers' }, `${t.pw} ${t.pw === 1 ? 'pt' : 'pts'}`)));
    const ep = t.ep, gear = S.powers.filter((p) => p.equip);
    // The Equipment heading: its points as a small pill, and a row of three add buttons under it
    rows.push(h('div', { class: 'tn-sec' + (ep.used > ep.have ? ' over' : ''), role: 'presentation' },
      h('div', { class: 'tn-sec-top' }, h('span', { class: 'tn-sec-t' }, 'Equipment'),
        h('span', { class: 'tn-sec-n', title: 'Equipment points: 5 per rank of the Equipment advantage (Advantages tab)' }, `${ep.used} / ${ep.have} ep`)),
      h('div', { class: 'tn-sec-add' },
        h('button', { type: 'button', class: 'tn-add', title: 'Weapons, armor and gear from the catalog (it shows equipment now)', onclick: () => { ui.pwCat = 'Equipment'; ui.pwQ = ''; commit(); const q = document.querySelector('#app .pw-cat input'); if (q) q.focus(); } }, eqIcon('item'), 'Item'),
        h('button', { type: 'button', class: 'tn-add', title: 'A vehicle of your own design', onclick: () => addEquipment('vehicle') }, eqIcon('vehicle'), 'Vehicle'),
        h('button', { type: 'button', class: 'tn-add', title: 'A headquarters of your own design', onclick: () => addEquipment('hq') }, eqIcon('hq'), 'HQ'))));
    gear.forEach(treePower);
    if (!gear.length) rows.push(h('p', { class: 'tn-sec-empty muted small' }, ep.have ? `${ep.have} equipment points to spend.` : 'Take the Equipment advantage for 5 equipment points per rank.'));
    function toggleTree(pid) { ui.treeClosed = ui.treeClosed || {}; ui.treeClosed[pid] = !ui.treeClosed[pid]; commit(); }
    function treeKey(e, type, id) {
      const i = order.findIndex((x) => x.type === type && x.id === id), k = e.key;
      const go = (j) => { const n = order[j]; if (!n) return; selectNode(n.type, n.id); commit(); CORE.focusSmooth(document.querySelector(`[data-k="tn:${n.type}:${n.id}"]`)); };
      if (k === 'ArrowDown') { e.preventDefault(); go(i + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); go(i - 1); }
      else if (k === 'Home') { e.preventDefault(); go(0); }
      else if (k === 'End') { e.preventDefault(); go(order.length - 1); }
      else if (k === 'ArrowLeft') { e.preventDefault(); if (type === 'power' && !(ui.treeClosed || {})[id]) toggleTree(id); else go(order.findIndex((x) => x.type === 'power' && x.id === order[i].power)); }
      else if (k === 'ArrowRight' && type === 'power' && (ui.treeClosed || {})[id]) { e.preventDefault(); toggleTree(id); }
      else if (k === 'F2') {   // rename: a power's name right here in the outline; anything else's field in the editor
        e.preventDefault();
        if (type === 'power') { const p = S.powers.find((x) => x.uid === id); if (p) startRename(p); return; }
        const f = document.querySelector(`[data-k="${type === 'power' ? 'pw-n-' : type === 'mode' ? 'mo-n-' : 'ef-l-'}${id}"]`);
        if (f) { f.focus(); f.select(); }
      } else if (k === 'Delete') { e.preventDefault(); deleteNode(type, id); }
    }
    // Dropping on the empty space below the outline adds a new power (from the catalog) or moves a power to the end.
    const tree = h('div', { class: 'pw-tree', role: 'tree', 'aria-label': 'Powers', 'data-scroll': 'pw-tree',
      ondragover: (e) => { if (e.target === e.currentTarget || e.target.classList.contains('tn-end')) dragOver(e, null); },
      ondragleave: dragLeave, ondrop: (e) => { if (e.target === e.currentTarget || e.target.classList.contains('tn-end')) dropOn(e, null); } },
      // Two parts: the powers, then Equipment. Equipment takes at least the bottom quarter of the outline, so its
      // heading rests a quarter of the way up; it rises when its items need more room and is pushed down (the
      // outline scrolling) by a long list of powers. The space between is the powers' drop zone (.tn-end).
      h('div', { class: 'tn-part tn-part-pw', role: 'none' }, pwHead,
        nPowerRows ? rows.slice(0, nPowerRows) : h('p', { class: 'muted small', style: 'padding:10px' }, 'No powers yet. Drop an effect here to start a new power.'),
        h('div', { class: 'tn-end' })),
      h('div', { class: 'tn-part tn-part-eq', role: 'none',
        ondragover: (e) => dragOver(e, { type: 'equip' }), ondragleave: dragLeave, ondrop: (e) => dropOn(e, { type: 'equip' }) }, rows.slice(nPowerRows)));
    // the editor takes drops too: an effect dragged from the catalog (or the outline) goes into the power it shows
    const edP = node && node.p;
    const editor = h('div', { class: 'pw-ed', ondragover: (e) => edDragOver(e, edP), ondrop: (e) => edDrop(e, edP),
      ondragleave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) { clearMarks(); dragHint.hidden = true; } } }, node ? powerEditor(node.p, d) : null);
    const catalog = h('div', { class: 'pw-cat' },
      h('div', { class: 'pw-cat-grip', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Catalog width', title: 'Drag to resize the catalog · double-click to reset',
        onpointerdown: dragCatWidth, ondblclick: () => { delete ui.pwCatW; commit(); } }),
      powerCatalog(catalogItems()));
    return h('div', { class: 'fill-pane' },
      h('div', { class: 'pw-work', style: ui.pwCatW ? `--cat-w: ${ui.pwCatW}px` : null }, tree, editor, catalog));
  }

  // Delete in the outline. Ctrl+Z brings anything back; only removing a whole power, or a mode that still has
  // effects in it, asks first.
  // The × that removes a power, array, mode or effect: one look everywhere on the Powers tab (hidden until you
  // point at its row or tile, grey, then red under the pointer).
  const xBtn = (type, id, what) => h('button', { type: 'button', class: 'tn-x', title: `Remove this ${what} (Ctrl+Z to undo)`, 'aria-label': `Remove ${what}`, draggable: 'false',
    onmousedown: CORE.noFocus, onclick: (e) => { e.stopPropagation(); deleteNode(type, id); } }, '×');
  // Remove anything in the outline: a power, an effect, an array (with every effect in it) or an array mode (with
  // its effects). No confirmation: Ctrl+Z brings it back. Used by every × on the Powers tab and the Delete key.
  function deleteNode(type, id) {
    const n = findNode({ type, id }); if (!n) return;
    if (type === 'power') { S.powers.splice(S.powers.indexOf(n.p), 1); ui.pwNode = null; }
    else if (type === 'effect') { const done = detachEffect(n.e); done(); }
    else if (type === 'array') {
      const inIt = new Set(n.arr.modes.map((m) => m.uid));
      n.p.effects = n.p.effects.filter((e) => !inIt.has(e.mode));
      n.p.arrays.splice(n.p.arrays.indexOf(n.arr), 1);
      if (!n.p.effects.length) S.powers.splice(S.powers.indexOf(n.p), 1);
    }
    else if (type === 'mode') {
      const fx = R.modeEffects(n.p, n.m);
      n.p.effects = n.p.effects.filter((e) => !fx.includes(e));
      n.arr.modes.splice(n.arr.modes.indexOf(n.m), 1); if (n.arr.active === n.m.uid) n.arr.active = null;
      if (n.arr.modes.length < 2) breakUpArray(n.p, n.arr);
      if (!n.p.effects.length) S.powers.splice(S.powers.indexOf(n.p), 1);
    }
    if (ui.pwNode && findNode(ui.pwNode) == null) ui.pwNode = S.powers.includes(n.p) ? { type: 'power', id: n.p.uid } : null;
    commit();
    const sel = ui.pwNode && document.querySelector(`[data-k="tn:${ui.pwNode.type}:${ui.pwNode.id}"]`); CORE.focusSmooth(sel);
  }

  // ------------------------------------------------------------ the editor beside the outline
  // One editor per power, in two halves. The top half is the power: its name, cost and flaws on a strip, then
  // everything in it (the effects that always work, then each array with its modes) as one-line rows. The
  // selected effect's row opens into its full editor. The bottom half shows the full rules text of whatever
  // was clicked last: an effect, an extra or flaw, an array, or the power's Activation or Removable flaw.
  // A bar between the halves drags to resize them (ui.pwSplit, the rules half's share of the height).
  // Picking an effect, array or mode in the outline opens its power and scrolls to it (edFocus).
  // What the rules half shows: ui.pwRule when something was clicked in the editor, otherwise the selection.
  //   { kind: 'effect', id } | { kind: 'mod', id: effect uid, i: modifier index } | { kind: 'array', id }
  //   | { kind: 'activation' | 'removable', id: power uid }
  // Where the rules go:
  //   'tile'   an open effect carries its own rules box on its right (a collapsed row has none), and so does
  //            each array's header. In use.
  //   'side'   one rules panel to the right of the effects, following what was clicked.
  //   'bottom' one rules panel under the effects, in a half you resize by dragging its title bar.
  // 'side' and 'bottom' are kept to try again later.
  const RULES_AT = 'tile';
  // A click on something with rules. Per tile: an effect's box shows the effect and all its extras and flaws, the
  // one picked marked and scrolled to (ui.pwFxRule: effect uid → modifier index); the power's box shows Activation
  // or Removable (ui.pwFlawRule).
  const showRule = (r) => {
    if (RULES_AT === 'tile') {
      if (r.kind === 'mod' || r.kind === 'effect') { const m = ui.pwFxRule = ui.pwFxRule || {}; if (r.kind === 'mod') { m[r.id] = r.i; modRuleDue = { id: r.id, i: r.i }; } else delete m[r.id]; }
      else if (r.kind === 'activation' || r.kind === 'removable') ui.pwFlawRule = r.kind;
    } else ui.pwRule = r;
    commit();
  };
  const fxRuleIndex = (uid) => { const i = (ui.pwFxRule || {})[uid]; return i == null ? null : i; };
  const flawRule = () => (ui.pwFlawRule === 'removable' ? 'removable' : 'activation');
  // ------------------------------------------------------------ vehicles and headquarters (p.221–229)
  // A vehicle's and a headquarters' own traits, in a panel under the item's summary; what each part costs shows
  // beside it, in equipment points.
  const epts = (n) => `${n} ep`;
  function vehicleTraitsPanel(p) {
    const v = p.vehicle, t = R.vehicleTraits(v), z = t.base;
    const feats = v.features || (v.features = []);
    return h('div', { class: 'eq-traits' },
      h('label', { class: 'eq-f' }, h('span', {}, 'Size'), sel('v-sz-' + p.uid, z.id, R.VEHICLE_SIZES.map((x) => [x.id, `${x.name} (${x.eg})`]), (val) => { const nz = R.VEHICLE_SIZES.find((x) => x.id === val); v.str = Math.max(int(v.str), nz.str); v.tough = Math.max(int(v.tough), nz.tough); v.size = val; v.def = Math.min(int(v.def), -nz.def); }, { 'aria-label': 'Vehicle size' }), h('small', {}, epts(t.size))),
      h('label', { class: 'eq-f' }, h('span', {}, 'Strength'), stepper('v-st-' + p.uid, Math.max(int(v.str), z.str), (val) => v.str = val, z.str, 40, 'Strength'), h('small', {}, `base ${z.str} · ${epts(t.str)}`)),
      h('label', { class: 'eq-f' }, h('span', {}, 'Toughness'), stepper('v-to-' + p.uid, Math.max(int(v.tough), z.tough), (val) => v.tough = val, z.tough, 40, 'Toughness'), h('small', {}, `base ${z.tough} · ${epts(t.tough)}`)),
      h('label', { class: 'eq-f' }, h('span', {}, 'Defense'), z.def ? stepper('v-df-' + p.uid, int(v.def), (val) => v.def = val, 0, -z.def, 'Defense penalty bought off') : h('b', {}, '0'),
        h('small', {}, z.def ? `size penalty ${z.def}, ${int(v.def)} bought off · ${epts(t.def)}` : 'no size penalty')),
      h('div', { class: 'eq-feats' }, h('span', { class: 'eq-fl' }, `Features · ${epts(t.feats)}`),
        R.VEHICLE_FEATURES.map((f) => check(`v-ft-${p.uid}-${f}`, feats.includes(f), (on) => { const i = feats.indexOf(f); if (on && i < 0) feats.push(f); if (!on && i >= 0) feats.splice(i, 1); }, f))));
  }
  function hqTraitsPanel(p) {
    const q = p.hq, t = R.hqTraits(q, p.effects.length), z = t.base;
    const feats = q.features || (q.features = []);
    const custom = feats.filter((f) => !R.HQ_FEATURES.includes(f));
    return h('div', { class: 'eq-traits' },
      h('label', { class: 'eq-f' }, h('span', {}, 'Size'), sel('q-sz-' + p.uid, z.id, R.HQ_SIZES.map((x) => [x.id, `${x.id} (${x.eg})`]), (val) => q.size = val, { 'aria-label': 'Headquarters size' }), h('small', {}, `${t.size < 0 ? '' : '+'}${t.size} ep`)),
      h('label', { class: 'eq-f' }, h('span', {}, 'Toughness'), stepper('q-to-' + p.uid, Math.max(6, int(q.tough) || 6), (val) => q.tough = val, 6, 40, 'Toughness'), h('small', {}, `+2 per point · ${epts(t.tough)}`)),
      h('div', { class: 'eq-feats' }, h('span', { class: 'eq-fl' }, `Features · ${epts(feats.length)}${p.effects.length ? ` (+${p.effects.length} for its effects)` : ''}`),
        R.HQ_FEATURES.map((f) => check(`q-ft-${p.uid}-${f}`, feats.includes(f), (on) => { const i = feats.indexOf(f); if (on && i < 0) feats.push(f); if (!on && i >= 0) feats.splice(i, 1); }, f)),
        custom.map((f) => check(`q-fc-${p.uid}-${f}`, true, (on) => { if (!on) feats.splice(feats.indexOf(f), 1); }, f)),
        h('input', { class: 'eq-add', placeholder: '+ another feature', 'aria-label': 'Add another feature', onkeydown: (e) => { if (e.key === 'Enter' && e.target.value.trim()) { feats.push(e.target.value.trim()); commit(); } } })));
  }
  function powerEditor(p, d) {
    const pc = R.powerCost(p), pi = S.powers.indexOf(p), act = int(p.activation) > 0, iss = issuesFor((w) => w.power === p.uid && !w.effect && !w.mode);
    const loose = p.effects.filter((e) => !R.arrayOf(p, e)), arrays = p.arrays || [];
    // the flaws' names show their rules when there's a rules panel; with rules on the tiles they're plain labels
    const ruleBtn = (kind, label, title) => RULES_AT === 'tile' ? h('span', { class: 'pw-flaw-l', title: title.replace(/: show its rules$/, '') }, label) : h('button', { type: 'button', class: 'rule-link' + (isRule(kind, p.uid) ? ' on' : ''), title, onclick: () => showRule({ kind, id: p.uid }) }, label);
    // The power's header: its name and total, what's in it as it reads on the sheet, then one bar with the power's
    // buttons that add to it (an effect, an array) on the left and its own flaws on the right.
    const topKids = [
      h('div', { class: 'ed-head pw-head' }, h('input', { class: 'ed-name', 'data-k': 'pw-n-' + p.uid, value: p.name || '', placeholder: 'Unnamed power', 'aria-label': 'Power name', title: 'Rename this power', oninput: (e) => { p.name = e.target.value; commit(); } }),
        h('span', { class: 'grow' }), h('span', { class: 'pp', title: (pc.removable || pc.activation) ? `effects ${pc.subtotal}${pc.removable ? ` – ${pc.removable} removable` : ''}${pc.activation ? ` – ${pc.activation} activation` : ''} = ${pts(pc.total)}` : null },
          pc.total, h('small', {}, p.equip ? (pc.total === 1 ? ' equipment point' : ' equipment points') : pc.total === 1 ? ' point' : ' points')), xBtn('power', p.uid, p.equip ? 'item' : 'power')),
      p.effects.length ? h('div', { class: 'ed-sum', title: 'Everything in this power, as it reads on the sheet' }, powerSummary(p))
        : h('div', { class: 'ed-sum' }, p.vehicle || p.hq ? '' : 'Nothing in this power yet.'),
      p.vehicle ? vehicleTraitsPanel(p) : p.hq ? hqTraitsPanel(p) : null,
      iss.length ? inlineIssues(iss) : null,
      h('div', { class: 'pw-bar' },
      h('div', { class: 'pw-adders' },
        effectPicker(p, null),
        h('button', { class: 'btn', title: 'An array: several modes, one in use at a time (p.188)', onclick: () => { const arr = newArray(p); selectNode('array', arr.uid); commit(); } }, '+ Add an array')),
      // the power's own flaws, on one line; each name shows its rules below (equipment has none: it's bought with
      // equipment points, already cheaper than powers)
      p.equip ? h('div', { class: 'pw-flaws muted small' }, p.hq ? 'Each effect here is a feature: 1 equipment point.' : p.vehicle ? 'Its speed and any weapons or systems are its effects.' : 'Paid for with equipment points.') : h('div', { class: 'pw-flaws' },
        h('span', { class: 'pw-flaw' }, ruleBtn('activation', 'Activation', 'Activation flaw (p.197): show its rules'),
          sel('pw-a-' + p.uid, String(int(p.activation)), [['0', 'None'], ['1', 'Move action (–1)'], ['2', 'Standard action (–2)']], (v) => p.activation = int(v), { 'aria-label': 'Activation' }),
          act ? check('pw-on-' + p.uid, p.on !== false, (v) => p.on = v, 'Activated now') : null),
        h('span', { class: 'pw-flaw' }, ruleBtn('removable', 'Removable', 'Removable flaw (p.201): show its rules'),
          sel('pw-r-' + p.uid, String(int(p.removable)), [['0', 'No'], ['1', 'Removable (–1 per 5)'], ['2', 'Easily removable (–2 per 5)']], (v) => p.removable = int(v), { 'aria-label': 'Removable' }),
          int(p.removable) ? check('pw-i-' + p.uid, p.indestructible, (v) => p.indestructible = v, 'Indestructible (+1)') : null),
        (pc.removable || pc.activation) ? h('span', { class: 'muted small' }, `effects ${pc.subtotal}${pc.removable ? ` – ${pc.removable}` : ''}${pc.activation ? ` – ${pc.activation}` : ''} = ${pts(pc.total)}`) : null))];
    // (the power's strip has no rules box of its own; flawRules(p) can put one back on its right)
    const top = h('div', { class: 'ed-top' }, topKids);
    const fx = (e) => renderEffect(p, e, pc, d);
    const body = h('div', { class: 'ed-body', 'data-scroll': 'pw-ed:' + p.uid },
      h('div', { class: 'ed-sec' }, h('h3', {}, p.vehicle ? 'Speed and systems' : p.hq ? 'Effects (features)' : 'Effects'), h('span', { class: 'muted small' }, arrays.length ? 'These always work, alongside the arrays below.' : 'Everything here works at once.'),
        p.effects.length ? h('span', { class: 'ed-hint' }, RULES_AT === 'tile' ? 'Click a row to edit it and read its rules' : RULES_AT === 'side' ? 'Click a row to edit it · its rules show on the right' : 'Click a row to edit it · its rules show below') : null),
      loose.length ? h('div', { class: 'ed-list' }, loose.map(fx))
        : !arrays.length ? h('p', { class: 'muted small', style: 'margin:0' }, 'No effects yet. Add one with “+ Add an effect” above, or drag one from the catalog onto this power in the outline.') : null,
      arrays.map((arr, ai) => arraySection(p, arr, ai, pc, fx)),
      h('div', { class: 'ed-foot' },
        h('button', { class: 'btn small', disabled: pi === 0, onclick: () => { S.powers.splice(pi - 1, 0, S.powers.splice(pi, 1)[0]); commit(); } }, '↑ Move up'),
        h('button', { class: 'btn small', disabled: pi === S.powers.length - 1, onclick: () => { S.powers.splice(pi + 1, 0, S.powers.splice(pi, 1)[0]); commit(); } }, '↓ Move down'),
));
    const share = Math.min(.8, Math.max(.15, +ui.pwSplit || .45));
    // the rules half's title bar is also the handle that resizes it
    const bar = h('div', { class: 'rp-bar', role: 'separator', 'aria-orientation': 'horizontal', 'aria-label': 'Rules: drag to resize', title: 'Drag to resize · double-click to reset',
      onpointerdown: dragSplit, ondblclick: () => { ui.pwSplit = .45; commit(); } }, h('span', { class: 'rp-grip', 'aria-hidden': 'true' }), h('h2', {}, 'Rules'));
    if (RULES_AT === 'tile') return [h('div', { class: 'ed-upper tile' }, top, body)];
    if (RULES_AT === 'bottom') return [h('div', { class: 'ed-upper' }, top, body), h('div', { class: 'ed-rules', style: `flex-basis:${(share * 100).toFixed(1)}%` }, bar, rulesPane(p))];
    // beside: the effects on the left half, the rules on the right, each scrolling on its own
    return [h('div', { class: 'ed-upper side' }, top,
      h('div', { class: 'ed-cols' }, body,
        h('div', { class: 'ed-side' }, h('div', { class: 'rp-bar side' }, h('h2', {}, 'Rules')), rulesPane(p))))];
  }
  // Dragging the border between the editor and the catalog: the catalog's width follows the pointer (the editor
  // keeping at least 22rem, the catalog at least 15rem), then is remembered on release (ui.pwCatW).
  function dragCatWidth(ev) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const grip = ev.currentTarget, work = grip.closest('.pw-work'), cat = grip.parentElement, ed = work && work.querySelector(':scope > .pw-ed');
    if (!work || !ed) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const x0 = ev.clientX, w0 = cat.getBoundingClientRect().width, max = w0 + ed.getBoundingClientRect().width - 22 * rem, min = 15 * rem;
    grip.setPointerCapture(ev.pointerId); grip.classList.add('dragging'); document.body.classList.add('col-resizing');
    let w = null;
    const move = (e) => { w = Math.round(Math.max(min, Math.min(Math.max(min, max), w0 - (e.clientX - x0)))); work.style.setProperty('--cat-w', w + 'px'); };
    const up = () => {
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
      grip.classList.remove('dragging'); document.body.classList.remove('col-resizing');
      if (w != null) { ui.pwCatW = w; commit(); }
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  }
  // Dragging the bar between the halves: resize live, then remember the share on release.
  function dragSplit(ev) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const bar = ev.currentTarget, ed = bar.closest('.pw-ed'), pane = bar.closest('.ed-rules');
    const box = ed.getBoundingClientRect();
    bar.setPointerCapture(ev.pointerId); bar.classList.add('dragging');
    let share = null;
    const move = (e) => { share = Math.min(.8, Math.max(.15, (box.bottom - e.clientY) / box.height)); pane.style.flexBasis = (share * 100).toFixed(1) + '%'; };
    const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.classList.remove('dragging'); if (share != null) { ui.pwSplit = +share.toFixed(3); commit(); } };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
  }
  // Which rule is on show: what was clicked in the editor, else what's selected (an effect, or an array or mode).
  function ruleFocus(p) {
    const r = ui.pwRule;
    if (r && r.kind === 'effect' && p.effects.some((e) => e.uid === r.id)) return r;
    if (r && r.kind === 'mod') { const e = p.effects.find((x) => x.uid === r.id); if (e && e.mods[r.i]) return r; }
    if (r && r.kind === 'array' && (p.arrays || []).some((a) => a.uid === r.id)) return r;
    if (r && (r.kind === 'activation' || r.kind === 'removable') && r.id === p.uid) return r;
    const n = findNode(ui.pwNode);
    if (n && n.p === p && n.type === 'effect') return { kind: 'effect', id: n.e.uid };
    if (n && n.p === p && (n.type === 'array' || n.type === 'mode')) return { kind: 'array', id: n.arr.uid };
    return null;
  }
  const isRule = (kind, id, i) => {
    if (RULES_AT === 'tile') return kind === 'mod' ? fxRuleIndex(id) === i : kind === 'activation' || kind === 'removable' ? flawRule() === kind : false;
    const p = (findNode(ui.pwNode) || {}).p, r = p && ruleFocus(p); return !!r && r.kind === kind && r.id === id && (i == null || r.i === i); };
  // The bottom half: the full rules text of what's in focus, word for word. Above the text, from the outside in:
  // where it sits (power › effect › extra or flaw, each a link), what kind of thing it is and its page, what this
  // hero has (so the rule reads against your own build), and, for an effect, the family of it and its extras and
  // flaws, so you can step between them. An effect's "Action • Range • Duration • Cost" line becomes a row of
  // tiles; what a general extra or flaw says about this effect in particular sits in its own box at the end.
  function rulesPane(p) {
    const r = ruleFocus(p);
    const key = r ? `${r.kind}:${r.id}:${r.i == null ? '' : r.i}` : 'none';
    const wrap = (cls, ...kids) => h('div', { class: 'rp-scroll ' + cls, 'data-scroll': 'pw-rules:' + key }, h('div', { class: 'rp-inner' }, kids));
    if (!r) {
      const tok = (cls, t) => h('span', { class: 'rp-tok ' + cls }, t);
      return wrap('rp-none', h('p', { class: 'rp-lead' }, 'Every part of a power has rules. Click one above to read them here, in full.'),
        h('ul', { class: 'rp-howto' },
          h('li', {}, tok('t-row', '▸ Effect'), h('span', {}, 'an effect row: what the effect does')),
          h('li', {}, tok('t-ext', '+ Extra'), tok('t-flaw', '− Flaw'), h('span', {}, 'a chip on a row: what it changes, and its cost')),
          h('li', {}, tok('t-arr', 'Array'), h('span', {}, 'an array’s header: how modes work')),
          h('li', {}, tok('t-pf', 'Activation'), tok('t-pf', 'Removable'), h('span', {}, 'the power’s own flaws, at the top'))));
    }
    // the last part is what's on show; earlier parts link back up when they have rules of their own
    const crumbs = (...parts) => h('nav', { class: 'rp-crumbs', 'aria-label': 'Where this is' }, parts.map((x, i) => [i ? h('span', { class: 'rp-sep', 'aria-hidden': 'true' }, '›') : null,
      x.go ? h('button', { type: 'button', class: 'rp-crumb', onclick: x.go }, x.t) : h('span', { class: 'rp-crumb' + (i === parts.length - 1 ? ' cur' : '') }, x.t)]));
    const title = (kind, name, page) => h('div', { class: 'rp-title' }, h('span', { class: 'rp-kind' }, kind), h('h3', {}, name), h('span', { class: 'grow' }), pg(page));
    const yours = (...kids) => h('div', { class: 'rp-yours' }, h('span', { class: 'rp-yl' }, 'On this hero'), h('span', { class: 'rp-yv' }, kids));
    const pwName = p.name || 'Unnamed power';
    const toPower = { t: pwName };
    // "Action: Free • Range: Personal • …" as tiles, then the rest of the text
    const textWithStats = (text) => {
      const blocks = String(text || '').split(/\n{2,}/), m = /^Action:/.test(blocks[0] || '') && blocks[0].split(' • ').map((x) => x.split(/:\s*/));
      if (!m || m.some((x) => x.length < 2)) return richRules(text);
      return [h('dl', { class: compact ? 'tr-stats' : 'rp-stats' }, m.map(([k, ...v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v.join(': '))))), richRules(blocks.slice(1).join('\n\n'))];
    };
    if (r.kind === 'effect' || r.kind === 'mod') {
      const e = p.effects.find((x) => x.uid === r.id), def = R.EFF[e.eff], pc = R.powerCost(p), c = pc.effects[e.uid], am = R.arrayOf(p, e);
      const where = am ? `${am.index ? 'alternate' : 'primary'} mode “${R.modeLabel(p, am.mode)}” of ${arrName(p, p.arrays.indexOf(am.arr)).toLowerCase()}` : 'always working';
      const family = e.mods.length ? h('div', { class: 'rp-family' },
        h('button', { type: 'button', class: 'rp-tab fx type-' + def.type + (r.kind === 'effect' ? ' on' : ''), onclick: () => showRule({ kind: 'effect', id: e.uid }) }, h('span', { class: 'tn-dot' }), effName(e)),
        h('span', { class: 'rp-branch', 'aria-hidden': 'true' }),
        h('span', { class: 'rp-fl' }, 'its extras & flaws'),
        e.mods.map((m, i) => { const md = R.modDef(e.eff, m); return md ? h('button', { type: 'button', class: 'rp-tab ' + (md.k === 'e' ? 'extra' : 'flaw') + (r.kind === 'mod' && r.i === i ? ' on' : ''), onclick: () => showRule({ kind: 'mod', id: e.uid, i }) },
          h('b', { 'aria-hidden': 'true' }, md.k === 'e' ? '+' : '−'), md.custom ? (m.label || 'Custom') : md.name) : null; })) : null;
      const effCrumb = { t: e.label || effName(e), go: r.kind === 'mod' ? () => showRule({ kind: 'effect', id: e.uid }) : null };
      if (r.kind === 'effect') {
        const text = e.eff === 'custom' ? (e.cfg.text || def.desc) : (effectText(e.eff) || def.desc);
        return wrap('k-effect type-' + def.type, crumbs(toPower, effCrumb),
          title(`${def.type} effect`, e.label ? `${e.label} (${effName(e)})` : effName(e), def.page),
          yours(h('b', {}, R.effectText(e, measCtx)), ` · ${pts(c.total)}${am && am.index > 0 ? ' worth' : ''} · ${where}`),
          family, textWithStats(text), brewNote(def.brewNote));
      }
      const m = e.mods[r.i], md = R.modDef(e.eff, m), isExtra = md.k === 'e';
      const name = md.custom ? (m.label || 'Custom modifier') : md.name;
      let main = null, note = null;
      if (md.custom) main = h('p', { class: 'rr-p' }, m.text ? h('span', { class: 'ut' }, m.text) : 'Your own modifier — note what it does, and agree the cost with your GM (most extras are +1 per rank, most flaws –1).');
      else {
        const t = modText(e.eff, md), cut = `\n\nWith ${def.name}: `, at = t.indexOf(cut);
        main = richRules(at < 0 ? t : t.slice(0, at));
        if (at >= 0) note = h('aside', { class: 'rp-note' }, h('div', { class: 'rp-nt' }, `With ${def.name}`), richRules(t.slice(at + cut.length)));
      }
      return wrap('k-' + (isExtra ? 'extra' : 'flaw'), crumbs(toPower, effCrumb, { t: name }),
        title(isExtra ? 'Extra' : 'Flaw', name, md.page),
        yours(h('b', {}, `${modCostText(md, m)}`), ` on ${e.label || effName(e)} · ${isExtra ? 'raises' : 'lowers'} its cost`),
        family, main, note);
    }
    if (r.kind === 'array') {
      const arr = p.arrays.find((a) => a.uid === r.id), ai = p.arrays.indexOf(arr), cur = R.activeMode(arr), pc = R.powerCost(p);
      return wrap('k-array ' + arrClass(ai), crumbs(toPower, { t: arrName(p, ai) }),
        title('Array', 'Alternate Effect', 188),
        yours(arr.modes.map((m, i) => [i ? h('span', { class: 'rp-or' }, 'or') : null, h('span', { class: m === cur ? 'rp-cur' : null }, `${R.modeLabel(p, m)} (${pts(pc.modes[m.uid].cost)})`)]),
          arr.dynamic ? ' · dynamic' : '', cur ? h('span', { class: 'muted' }, ` · in use: ${R.modeLabel(p, cur)}`) : null),
        richRules(full('powers', 'alternate-effect')));
    }
    const isAct = r.kind === 'activation', v = int(isAct ? p.activation : p.removable);
    const now = isAct ? ['None', 'Move action (–1)', 'Standard action (–2)'][v] : ['Not removable', 'Removable (–1 per 5 points)', 'Easily removable (–2 per 5 points)'][v];
    return wrap('k-flaw', crumbs(toPower, { t: isAct ? 'Activation' : 'Removable' }),
      title('Power flaw', isAct ? 'Activation' : 'Removable', isAct ? 197 : 201),
      yours(h('b', {}, now), ' · applies to the whole power'),
      richRules(full('powers', r.kind)));
  }
  // An array inside the power editor: its settings, then each mode (name, role, cost) with its effects in full.
  function arraySection(p, arr, ai, pc, fx) {
    const prim = arr.modes[0], pw = prim ? pc.modes[prim.uid].worth : 0, cur = R.activeMode(arr);
    const modes = arr.modes.map((m, i) => {
      const mc = pc.modes[m.uid], list = R.modeEffects(p, m), over = i > 0 && mc.worth > pw, iss = issuesFor((w) => w.mode === m.uid);
      return h('div', { class: 'ed-mode' + (m === cur ? ' cur' : ''), 'data-mode': m.uid },
        h('div', { class: 'mode-row' },
          h('span', { class: 'tn-radio' + (m === cur ? ' on' : ''), role: 'radio', 'aria-checked': m === cur ? 'true' : 'false', title: m === cur ? 'In use on the sheet' : 'Use this mode on the sheet', onclick: () => { arr.active = i === 0 ? null : m.uid; commit(); } }),
          h('input', { class: 'mode-name', 'data-k': 'mo-n-' + m.uid, value: m.name || '', placeholder: list.length > 1 ? 'Mode name, e.g. Fire' : R.modeLabel(p, m), 'aria-label': 'Mode name', oninput: (e) => { m.name = e.target.value; commit(); } }),
          h('span', { class: 'muted small' }, i === 0 ? 'primary' : `alternate ${i}`),
          h('span', { class: 'grow' }),
          h('b', { class: 'child-c' }, `${pts(mc.cost)}`),
          xBtn('mode', m.uid, 'mode and its effects')),
        // an alternate's worth against the primary, and the button to swap them, on a line of their own
        i ? h('div', { class: 'mode-sub' },
          h('span', { class: 'small' + (over ? ' over' : ' muted'), title: `An alternate can be worth up to the primary’s ${pts(pw)}` }, `worth ${mc.worth} of ${pw}`),
          h('button', { class: 'btn small', title: 'Make this the primary; the old primary becomes an alternate', onclick: () => { arr.modes.splice(i, 1); arr.modes.unshift(m); commit(); } }, 'Make primary')) : null,
        iss.length ? inlineIssues(iss) : null,
        list.length ? h('div', { class: 'ed-list' }, list.map(fx)) : null,
        h('div', { class: 'adders' }, effectPicker(p, m)));
    });
    // Clicking the header folds the array down to just its header, or opens it again (like an effect's row).
    const shut = !!(ui.arrShut || {})[arr.uid];
    // folded, the header still flags any warning inside it (its modes, or the effects in them)
    const modeIds = new Set(arr.modes.map((m) => m.uid)), effIds = new Set(p.effects.filter((e) => { const a = R.arrayOf(p, e); return a && a.arr === arr; }).map((e) => e.uid));
    const inside = shut ? issuesFor((w) => modeIds.has(w.mode) || effIds.has(w.effect)) : [];
    const head = h('div', { class: 'ed-head arr-head' + (isRule('array', arr.uid) ? ' rule-on' : ''), role: 'button', tabindex: '0', 'aria-expanded': shut ? 'false' : 'true',
        title: shut ? 'Show this array’s modes' : 'Fold this array up',
        onclick: (ev) => {
          if (ev.target.closest('input, select, button, label')) return;
          ui.arrShut = Object.assign({}, ui.arrShut, { [arr.uid]: !shut }); if (!ui.arrShut[arr.uid]) delete ui.arrShut[arr.uid];
          if (RULES_AT !== 'tile') showRule({ kind: 'array', id: arr.uid }); else commit();
        },
        onkeydown: (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === ev.currentTarget) { ev.preventDefault(); ev.currentTarget.click(); } } },
        h('span', { class: 'fx-car', 'aria-hidden': 'true' }, shut ? '▸' : '▾'),
        h('span', { class: 'sec-tag arr-tag' }, arrName(p, ai)), h('b', {}, `Pick one of ${arr.modes.length} modes`),
        inside.length ? h('span', { class: 'w', title: inside.map((w) => w.text).join('\n') }, '⚠') : null,
        h('span', { class: 'grow' }),
        // Dynamic: a sliding switch at the top right
        h('label', { class: 'pswitch arr-dyn', title: 'Dynamic array (p.189): split its points between modes to use several at once. The primary costs 1 point more and each alternate 2 points.' },
          h('input', { type: 'checkbox', role: 'switch', 'data-k': 'arr-dyn-' + arr.uid, checked: !!arr.dynamic, onchange: (e) => { arr.dynamic = e.target.checked; commit(); } }),
          h('span', { class: 'ptrack' }), h('span', { class: 'plabel' }, 'Dynamic')),
        h('span', { class: 'pp' }, arr.modes.reduce((n, m) => n + pc.modes[m.uid].cost, 0), h('small', {}, ' points')), xBtn('array', arr.uid, 'array and every effect in it'));
    // The header is the same folded or open; open, a drawer under it holds the rest (what slides open and shut,
    // foldArrays, the same way as an effect's).
    const top = RULES_AT === 'tile' ? h('div', { class: 'arr-top' }, h('div', { class: 'et-main' }, head)) : head;
    if (shut) return h('section', { class: 'ed-arr shut ' + arrClass(ai), 'data-sec': arr.uid }, top);
    return h('section', { class: 'ed-arr ' + arrClass(ai), 'data-sec': arr.uid },
      top,
      h('div', { class: 'arr-drawer' }, h('div', { class: 'arr-open' },
        RULES_AT === 'tile' ? h('p', { class: 'muted small arr-say' }, arr.dynamic ? 'Dynamic: split the points between modes to use several at once.' : 'Only one mode works at a time; switching is a free action.') : null,
        joined(modes, 'or'),
        h('div', { class: 'adders' },
          h('button', { class: 'btn', onclick: () => { const m = { uid: uid(), name: '' }; arr.modes.push(m); selectNode('mode', m.uid); commit(); } }, '+ Add another mode'),
          h('span', { class: 'grow' }),
          h('button', { class: 'btn small', title: 'Take every effect out of this array, so they all work together', onclick: () => { breakUpArray(p, arr); selectNode('power', p.uid); commit(); } }, 'Break up array')))));
  }
  // After a render: when an effect has just been opened, its tile grows from the height of its row to its full
  // size while its editor fades in; its rules text beside it comes down the same way.
  let grownFx = null;   // the effect whose tile was open at the last render
  let closing = null;   // just before a render: that tile's drawer and its height, in case the render closes it
  const noMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let arrsBefore = null; // just before a render: each array's element, height and whether it was folded
  let issuesBefore = null; // just before a render: the text of every warning list on the page
  function noteOpenEffect() {
    const tile = grownFx && document.querySelector(`#app .ed-body [data-effect="${grownFx}"].open`);
    const drawer = tile && tile.querySelector(':scope > .fx-drawer'), th = tile && tile.querySelector(':scope > .tr-head');
    closing = drawer ? { uid: grownFx, drawer, h: drawer.getBoundingClientRect().height, head: th, headBox: th && th.getBoundingClientRect(), tileBox: tile.getBoundingClientRect() } : null;
    arrsBefore = {};
    document.querySelectorAll('#app .ed-body .ed-arr[data-sec]').forEach((el) => {
      const d = el.querySelector(':scope > .arr-drawer');
      arrsBefore[el.dataset.sec] = { el, h: el.getBoundingClientRect().height, shut: el.classList.contains('shut'), drawer: d, y0: d ? d.offsetTop : 0 };
    });
    issuesBefore = new Set([...document.querySelectorAll('#app .inline-issues')].map((el) => el.textContent));
  }
  // After a render: a warning list rises in only when it's new, not every time the page is redrawn.
  function markNewIssues() {
    const was = issuesBefore; issuesBefore = null;
    document.querySelectorAll('#app .inline-issues').forEach((el) => { if (!was || !was.has(el.textContent)) el.classList.add('new'); });
  }
  // A closing box is stood in for, while it shrinks, by the open one from before the render (`old`; `real` is what
  // the render drew). Clicks on its header still count, so fast clicking never loses one: the real box goes back
  // first, then gets the click. Anything else on the stand-in is ignored. Returns the function that swaps back.
  function standIn(old, real, cancel) {
    let pressed = false, due = false;
    const back = () => {
      if (pressed) { due = true; return; }   // (a swap between press and release would eat the click)
      cancel(); if (old.isConnected) old.replaceWith(real);
    };
    old.addEventListener('pointerdown', () => {
      pressed = true;
      const up = () => { removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); setTimeout(() => { pressed = false; if (due) back(); }); };
      addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    });
    old.addEventListener('click', (ev) => {
      ev.stopPropagation(); ev.preventDefault();
      if (!ev.target.closest('.fx-line, .tr-head, .arr-head') || ev.target.closest('input, select, button, label, .fx-step')) return;
      const head = real.querySelector('.fx-line, .arr-head');
      pressed = false; back();
      if (head) head.click();
    }, true);
    real.replaceWith(old);
    return back;
  }
  // After a render: an array that was just folded or opened eases between its old and new height. Opening, its
  // contents fade in as it grows; folding, the open array (kept from before the render) shrinks to its header
  // with its contents fading, then the folded one takes its place.
  // Effect rows in a list line up: each list's names take the width of its longest (up to a cap, past which a
  // name ends in "…"), so the ranks and how each effect is used start at the same place on every row; a rank
  // that comes from the effect's options takes a rank box's width. (Rows laid out on two lines, beside the rules
  // or in an open tile, already line up.)
  // An open tile's rules header sits over its header line from where the rules column starts to just short of
  // the cost; the text before it (how it's used) is cut short so it never runs underneath.
  function placeRulesHead() {
    document.querySelectorAll('#app .ed-body .fx-row.open.with-rules').forEach((t) => {
      const th = t.querySelector(':scope > .tr-head'), line = t.querySelector(':scope > .fx-main > .fx-line'); if (!th || !line) return;
      const tb = t.getBoundingClientRect(), padL = tb.left + t.clientLeft, padR = padL + t.clientWidth, mid = padL + t.clientWidth / 2;
      const c = line.querySelector(':scope > .fx-c'), sub = line.querySelector('.fx-use');   // (how it's used: .fx-sub itself has no box)
      th.style.right = c ? Math.max(0, padR - c.getBoundingClientRect().left + 6) + 'px' : '';
      if (sub) sub.style.maxWidth = Math.max(0, mid - sub.getBoundingClientRect().left - 8) + 'px';
    });
  }
  function alignEffects() {
    const lists = new Set();
    document.querySelectorAll('#app .ed-body .fx-row').forEach((r) => { if (!r.closest('.ed-upper.side')) lists.add(r.parentElement); });
    const cap = 13 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const l of lists) {
      const rows = [...l.children].filter((r) => r.matches('.fx-row'));
      const names = rows.map((r) => r.querySelector(':scope > .fx-main > .fx-line > .fx-n')).filter(Boolean);
      const step = rows.map((r) => r.querySelector(':scope > .fx-main > .fx-line > .fx-step')).find(Boolean);
      // (each name's full text width, exact: an open row's name may be squeezed to fit, and its box would say less)
      const textW = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().width; };
      const w = Math.min(cap, Math.max(0, ...names.map(textW)));
      l.classList.add('fx-aligned');
      l.style.setProperty('--fx-nw', Math.ceil(w) + 'px');
      if (step) l.style.setProperty('--fx-rw', step.offsetWidth + 'px');
    }
  }
  // After a render: an array just folded or opened slides shut or open the same way as an effect (curtain, the
  // cap on its moving edge, what's below sliding with it; all moves and fades): opening, its drawer is revealed;
  // folding, its drawer from before the render shows under the folded header while the curtain covers it.
  // (Folded, an array's padding under its header matches the gap above its drawer when open, so the drawer starts
  // where the folded array's inside ends: one edge, `y0`, for both.)
  function foldArrays() {
    const was = arrsBefore; arrsBefore = null;
    if (!was || noMotion()) return;
    const { ease, ms } = REVEAL, timing = { duration: ms, easing: ease };
    document.querySelectorAll('#app .ed-body .ed-arr[data-sec]').forEach((el) => {
      const b = was[el.dataset.sec], shut = el.classList.contains('shut');
      if (!b || b.shut === shut || !el.animate) return;
      if (!shut) {
        const d = el.querySelector(':scope > .arr-drawer'); if (!d) return;
        const H = el.getBoundingClientRect().height - b.h; if (H <= 0) return;
        el.classList.add('growing');
        fadeDrawer(d, false);
        const a = curtain(el, d.offsetTop, H, true, timing).concat(slideBelow(el, -H, 0, timing));
        const done = () => el.classList.remove('growing'); a[0].finished.then(done, done);
        return;
      }
      const d = b.drawer, H = b.h - el.getBoundingClientRect().height; if (!d || H <= 0) return;
      el.classList.add('shutting');
      const ghost = drawerGhost(el, b.y0, H, d);
      fadeDrawer(d, true);
      const a = curtain(el, b.y0, H, false, timing).concat(slideBelow(el, H, 0, timing));
      const done = () => { ghost.remove(); el.classList.remove('shutting'); }; a[0].finished.then(done, done);
    });
  }
  // A drawer from before a render, shown (only to look at) in the space under a closed row's or array's header
  // while it slides shut: laid at y0 inside `row`, `h` tall, with the row's sides and background.
  function drawerGhost(row, y0, h, d) {
    const cs = getComputedStyle(row);
    d.querySelectorAll('[data-k]').forEach((x) => x.removeAttribute('data-k'));
    d.setAttribute('aria-hidden', 'true'); d.inert = true; d.classList.add('closing');
    const ghost = document.createElement('div'); ghost.className = 'fx-ghost';
    Object.assign(ghost.style, { top: y0 + 'px', height: h + 'px', left: -parseFloat(cs.borderLeftWidth) + 'px', right: -parseFloat(cs.borderRightWidth) + 'px',
      borderLeft: `${cs.borderLeftWidth} solid ${cs.borderLeftColor}`, borderRight: `${cs.borderRightWidth} solid ${cs.borderRightColor}`, background: cs.backgroundColor,
      paddingLeft: cs.paddingLeft, paddingRight: cs.paddingRight });
    ghost.append(d); row.append(ghost);
    return ghost;
  }
  // Opening and closing an effect. An open tile is its header with a drawer under it (the editor and its rules).
  // The drawer is laid out once, at its full size, and then only things that the screen's compositor can move on
  // its own are animated — moves and fades — so it runs at the display's full frame rate (a real change of
  // height has to be laid out and drawn afresh every frame, which the desktop app's webview does at a lower rate):
  //   · a curtain in the colour behind the tile covers the drawer from its moving bottom edge down, shrinking
  //     towards the tile's bottom as it opens (growing back as it shuts);
  //   · a small cap rides on that edge, drawing the tile's bottom border and rounded corners there;
  //   · what's below the tile slides with the edge (slideBelow), on the same curve, so they never part;
  //   · the drawer's contents fade, and the rules header fades in over the (unmoving) header line.
  let drawerAnims = new WeakMap();   // a drawer → its running animations, to stop them if it's replaced
  // The colour behind a tile (the editor's background, or an array's), for its curtain.
  function backdrop(el) {
    for (let p = el.parentElement; p; p = p.parentElement) { const c = getComputedStyle(p).backgroundColor; if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c; }
    return 'transparent';
  }
  // The curtain and cap over `tile` for an edge travelling between y0 (the header's bottom, from the tile's inner
  // top) and y0 + H. opening: the edge goes down; else up. Returns their animations; they remove themselves.
  function curtain(tile, y0, H, opening, timing) {
    const cs = getComputedStyle(tile), px = (v) => parseFloat(v) || 0;
    const bl = px(cs.borderLeftWidth), br = px(cs.borderRightWidth), bb = px(cs.borderBottomWidth), rad = px(cs.borderBottomLeftRadius);
    const body = document.createElement('i'), cap = document.createElement('i');
    body.className = 'fx-curtain'; cap.className = 'fx-cap';
    Object.assign(body.style, { left: -bl + 'px', right: -br + 'px', top: y0 + 'px', height: H + bb + 'px', background: backdrop(tile) });
    const capIn = Math.max(4, rad);
    Object.assign(cap.style, { left: -bl + 'px', right: -br + 'px', top: y0 - capIn + 'px', height: capIn + bb + 'px', borderRadius: `0 0 ${cs.borderBottomRightRadius} ${cs.borderBottomLeftRadius}`,
      borderLeft: `${bl}px solid ${cs.borderLeftColor}`, borderRight: `${br}px solid ${cs.borderRightColor}`, borderBottom: `${bb}px solid ${cs.borderBottomColor}` });
    tile.append(body, cap);
    const a = [
      body.animate(opening ? [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }] : [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], timing),
      cap.animate(opening ? [{ transform: 'none' }, { transform: `translateY(${H}px)` }] : [{ transform: `translateY(${H}px)` }, { transform: 'none' }], timing)];
    const gone = () => { body.remove(); cap.remove(); };
    a[0].finished.then(gone, gone);
    return a;
  }
  // The drawer's contents fading in (opening) or out.
  function fadeDrawer(drawer, closing) {
    const { ms } = REVEAL, inner = drawer.firstElementChild;
    if (!inner) return null;
    const fade = Math.max(120, Math.min(ms, ms * (closing ? 0.5 : 0.6)));
    return closing
      ? inner.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: fade, easing: 'ease-in', fill: 'forwards' })
      : inner.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: fade, easing: 'ease-out' });
  }
  // Where a tile's drawer starts, from the tile's inner top (just under its header).
  const drawerTop = (tile) => { const m = tile.querySelector(':scope > .fx-main'); return m ? m.offsetTop + m.offsetHeight : 0; };
  // A tile's look when closed and when open: the header's tint and the tile's border. (Read by switching its open
  // styling on or off for a moment; only colours are read, so nothing is laid out.)
  function tileLook(tile, open) {
    const was = tile.classList.contains('open'), line = tile.querySelector(':scope > .fx-main > .fx-line');
    tile.classList.toggle('open', open);
    const cs = getComputedStyle(tile), lc = line && getComputedStyle(line);
    const look = { tile: { borderTopColor: cs.borderTopColor, borderRightColor: cs.borderRightColor, borderBottomColor: cs.borderBottomColor, boxShadow: cs.boxShadow }, line: lc && { backgroundColor: lc.backgroundColor } };
    tile.classList.toggle('open', was);
    return look;
  }
  function easeTileLook(tile, opening) {
    const { ease, ms } = REVEAL, line = tile.querySelector(':scope > .fx-main > .fx-line');
    const open = tileLook(tile, true), shut = tileLook(tile, false), o = { duration: ms, easing: ease };
    tile.animate(opening ? [shut.tile, open.tile] : [open.tile, shut.tile], o);
    if (line && open.line) line.animate(opening ? [shut.line, open.line] : [open.line, shut.line], o);
  }
  // When an effect has just been closed: its drawer from before the render goes back under the (redrawn, closed)
  // row's header and slides shut there, then goes; the rules header (kept from before) fades away where it was,
  // and the extras' chips fade back in. The header is the real one, so it can be
  // clicked at once.
  function shrinkClosedEffect(c) {
    const row = document.querySelector(`#app .ed-body [data-effect="${c.uid}"]:not(.open)`);
    if (!row || !c.drawer.animate || noMotion()) return;
    const d = c.drawer, { ms } = REVEAL;
    (drawerAnims.get(d) || []).forEach((a) => a.cancel());
    for (const el of [d, c.head]) if (el) {
      el.querySelectorAll('[data-k]').forEach((x) => x.removeAttribute('data-k'));   // (only to look at now)
      el.setAttribute('aria-hidden', 'true'); el.inert = true;
    }
    // the drawer as it was, laid over the space under the closed row's header, with the tile's sides
    row.classList.add('shutting');   // (first: it's what the ghost and curtain are placed against)
    const y0 = drawerTop(row), { ease } = REVEAL, timing = { duration: ms, easing: ease };
    const ghost = drawerGhost(row, y0, c.h, d);
    easeTileLook(row, false);
    const mods = row.querySelector(':scope > .fx-main .fx-mods');
    if (mods) mods.animate([{ opacity: 0 }, { opacity: 1 }], { duration: Math.max(140, ms * 0.6), easing: 'ease-in' });
    if (c.head && c.headBox) {
      const r = row.getBoundingClientRect(), th = c.head;
      th.classList.add('tr-head-leaving');
      Object.assign(th.style, { left: (c.headBox.left - r.left - row.clientLeft) + 'px', top: (c.headBox.top - r.top - row.clientTop) + 'px', width: c.headBox.width + 'px', height: c.headBox.height + 'px' });
      row.append(th);
      const f = th.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(12px)' }], { duration: Math.max(120, ms * 0.45), easing: 'ease-in', fill: 'forwards' });
      const gone = () => th.remove(); f.finished.then(gone, gone);
    }
    fadeDrawer(d, true);
    const a = curtain(row, y0, c.h, false, timing).concat(slideBelow(row, c.h, 0, timing));
    drawerAnims.set(d, a);
    const done = () => { ghost.remove(); row.classList.remove('shutting'); };
    a[0].finished.then(done, done);
  }
  function growOpenEffect() {
    const n = ui.tab === 'powers' && ui.pwNode && ui.pwNode.type === 'effect' ? ui.pwNode.id : null;
    const was = grownFx; grownFx = n;
    const c = closing; closing = null;
    if (c && c.uid === was && was !== n && ui.tab === 'powers') shrinkClosedEffect(c);
    if (!n || n === was) return;
    const tile = document.querySelector(`#app .ed-body [data-effect="${n}"].open`);
    const drawer = tile && tile.querySelector(':scope > .fx-drawer');
    if (!drawer || !drawer.animate || noMotion()) return;
    const { ms } = REVEAL;
    easeTileLook(tile, true);
    // the header stays put: only the rules header fades in over it, and the extras' chips fade away
    const f = Math.max(140, ms * 0.6), th = tile.querySelector(':scope > .tr-head'), mods = tile.querySelector(':scope > .fx-main .fx-mods');
    if (th) th.animate([{ opacity: 0, transform: 'translateX(8px)' }, { opacity: 1, transform: 'none' }], { duration: f, easing: 'ease-out' });
    if (mods) mods.animate([{ opacity: 1, visibility: 'visible' }, { opacity: 0, visibility: 'visible' }], { duration: f * 0.7, easing: 'ease-out' });
    const H = drawer.getBoundingClientRect().height, { ease } = REVEAL, timing = { duration: ms, easing: ease };
    tile.classList.add('growing');
    fadeDrawer(drawer, false);
    const a = curtain(tile, drawerTop(tile), H, true, timing).concat(slideBelow(tile, -H, 0, timing));
    drawerAnims.set(drawer, a);
    const done = () => tile.classList.remove('growing');
    a[0].finished.then(done, done);
  }
  // How an effect opens and shuts, and what else moves the same way: the curve, and the length.
  const REVEAL = { ease: 'cubic-bezier(0, 1.087, .221, .926)', ms: 320 };

  // After a render: scroll the editor to what was just picked in the outline (or added), and flash it.
  let edFocus = null;
  function revealFocus() {
    const f = edFocus; edFocus = null;
    const box = f && document.querySelector('#app .ed-body'); if (!box) return;
    const el = f.type === 'effect' ? box.querySelector(`[data-effect="${f.id}"]`) : f.type === 'mode' ? box.querySelector(`[data-mode="${f.id}"]`) : f.type === 'array' ? box.querySelector(`[data-sec="${f.id}"]`) : null;
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // the shell puts the old scroll position back after rendering, so wait a frame before moving
    requestAnimationFrame(() => {
      if (!el) { box.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); return; }
      const y = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 10;
      box.scrollTo({ top: Math.max(0, y), behavior: calm ? 'auto' : 'smooth' });
      el.classList.remove('ed-flash'); void el.offsetWidth; el.classList.add('ed-flash');
    });
  }

  // The one-line summary under a power's name. Effects that work together are joined with "+"; each array is
  // a bracketed span whose modes are separated by "or", so "A + [B + C or D]" can't be misread as four effects.
  function powerSummary(p) {
    if (p.effects.length === 1) return R.powerLines(p, measCtx)[0].text;
    const txt = (e) => R.effectText(e, measCtx);
    const parts = p.effects.filter((e) => !R.arrayOf(p, e)).map(txt);
    (p.arrays || []).forEach((arr, ai) => {
      const modes = arr.modes.map((m) => ({ m, fx: R.modeEffects(p, m) })).filter((x) => x.fx.length);
      if (!modes.length) return;
      parts.push(h('span', { class: 'sum-arr ' + arrClass(ai), title: 'An array: one of these modes at a time' },
        modes.map((x, i) => [i ? h('span', { class: 'sum-or' }, 'or') : null,
          h('span', { class: 'sum-mode' }, x.m.name ? h('b', {}, x.m.name + ': ') : null, x.fx.map(txt).join(' + '))])));
    });
    return parts.map((x, i) => [i ? h('span', { class: 'sum-and' }, ' + ') : null, x]);
  }
  // Each array of a power has its own colour (cycling through four), used for its frame, its "or" dividers,
  // the effects inside it, its bracket in the summary line and its box on the sheet. Effects outside any
  // array use the "always working" slate (grp-and).
  const arrClass = (ai) => 'arr-c' + (Math.max(0, ai) % 4);
  // Puts a connector between items: 'and' (they work at the same time) or 'or' (only one at a time).
  // The same two marks are used in the summary line, the editor and the sheet.
  function joined(items, kind) {
    const out = [];
    // Effects that work together are joined by "+ and"; an array's modes (one or the other) are set apart by a divider.
    items.forEach((x, i) => { if (i) out.push(kind === 'or' ? h('div', { class: 'mode-divider', 'aria-hidden': 'true' }) : h('div', { class: 'join join-' + kind, 'aria-hidden': 'true' }, h('span', {}, '+ and'))); out.push(x); });
    return out;
  }

  // ------------------------------------------------------------ arrays (editor)
  function newArray(p) {
    const arr = { uid: uid(), dynamic: false, active: null, modes: [{ uid: uid(), name: '' }, { uid: uid(), name: '' }] };
    (p.arrays = p.arrays || []).push(arr);
    return arr;
  }
  // Every effect of the array works alongside the rest again.
  function breakUpArray(p, arr) {
    for (const e of p.effects) { const am = R.arrayOf(p, e); if (am && am.arr === arr) delete e.mode; }
    p.arrays.splice(p.arrays.indexOf(arr), 1);
  }
  // dest: '' (out of any array), 'new' (a new array, as its primary), 'alt:<array uid>' (a new alternate), or a mode uid.
  function moveEffect(p, e, dest) {
    p.arrays = p.arrays || [];
    if (!dest) delete e.mode;
    else if (dest === 'new') e.mode = newArray(p).modes[0].uid;
    else if (dest.startsWith('alt:')) { const arr = p.arrays.find((a) => a.uid === dest.slice(4)); const m = { uid: uid(), name: '' }; arr.modes.push(m); e.mode = m.uid; }
    else e.mode = dest;
  }
  const arrName = (p, ai) => (p.arrays.length > 1 ? `Array ${ai + 1}` : 'Array');
  function moveSelect(p, e) {
    const arrays = p.arrays || [], groups = { '': [['', 'Always working (not in an array)']] };
    arrays.forEach((arr, ai) => {
      groups[arrName(p, ai)] = arr.modes.map((m, i) => [m.uid, `${i ? 'Alternate ' + i : 'Primary'}: ${R.modeLabel(p, m)}`])
        .concat([['alt:' + arr.uid, '+ a new alternate, with just this effect']]);
    });
    groups['New'] = [['new', 'Start a new array, with this as its primary']];
    return h('span', { class: 'part-of' }, sel('ef-mode-' + e.uid, e.mode || '', groups, (v) => moveEffect(p, e, v), { 'aria-label': 'Part of' }), pg(188));
  }
  // ------------------------------------------------------------ searchable pickers
  // A button that opens into a search box over a ranked, grouped list (used for "add an effect" and
  // "add an extra or flaw"). Arrow keys move, Enter picks, Escape or a click elsewhere closes.
  // items: [{ id, name, cost, tag, desc, group, disabled, why, pinned }] — pinned items (like "Custom…")
  // always show at the end, whatever the search.
  let picker = null;          // { key, q, idx }
  function closePicker() {
    if (!picker) return;
    const key = picker.key; picker = null;
    const el = document.querySelector(`.picker[data-key="${key}"]`);
    if (!el) return;
    // (its button stays where it is; the drop-down just goes, and the button reads as closed again)
    const wrap = el.parentElement;
    if (wrap && wrap.classList.contains('pw-pick')) { wrap.classList.remove('open', 'up'); const b = wrap.querySelector('.pick-btn'); if (b) { b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); } }
    el.remove();
  }
  document.addEventListener('pointerdown', (e) => { if (picker && !(e.target.closest && e.target.closest('.picker, .pw-pick.open > .pick-btn'))) closePicker(); }, true);
  function searchPicker(key, label, getItems, onPick, placeholder) {
    const button = () => h('button', { class: 'btn pick-btn', 'aria-haspopup': 'listbox', onclick: () => {
      picker = { key, q: '', idx: 0, fresh: true }; render();
      const i = document.querySelector(`.picker[data-key="${key}"] input`); if (i) i.focus({ preventScroll: true });
    } }, label);
    // The search drops down under its button, over whatever is below, so nothing moves; while it's open, the
    // button closes it again. (Near the bottom of its panel it opens upward instead: placePickers.)
    const shut = () => h('button', { class: 'btn pick-btn on', 'aria-haspopup': 'listbox', 'aria-expanded': 'true', onclick: () => { picker = null; render(); } }, label);
    if (!picker || picker.key !== key) return h('span', { class: 'pw-pick' }, button());
    const q = picker.q.trim();
    const all = getItems();
    const ranked = all.filter((x) => !x.pinned).map((x, i) => ({ x, i, s: searchScore(q, x.name, x.desc, x.tag) })).filter((r) => r.s > 0);
    if (q) ranked.sort((a, b) => b.s - a.s || a.i - b.i);
    const list = ranked.map((r) => r.x).concat(all.filter((x) => x.pinned));
    const usable = list.filter((x) => !x.disabled);
    picker.idx = Math.max(0, Math.min(picker.idx, usable.length - 1));
    const active = usable[picker.idx];
    const pick = (x) => { if (x.disabled) return; picker = null; onPick(x.id); };
    let lastGroup = null;
    const rows = [];
    for (const x of list) {
      const grp = x.pinned ? '' : q ? null : x.group;
      if (grp != null && grp !== lastGroup) { if (grp) rows.push(h('li', { class: 'ep-group', role: 'presentation' }, grp)); lastGroup = grp; }
      const on = x === active;
      rows.push(h('li', { class: 'ep-item' + (on ? ' on' : '') + (x.disabled ? ' banned' : '') + (x.pinned ? ' pinned' : '') + (x.cls ? ' ' + x.cls : ''), role: 'option',
        'aria-selected': on ? 'true' : 'false', 'aria-disabled': x.disabled ? 'true' : null, 'data-pick': x.id, title: x.why || x.desc || null,
        onpointermove: (ev) => { if (x.disabled || !picker || picker.idx === usable.indexOf(x)) return; picker.idx = usable.indexOf(x);
          ev.currentTarget.parentNode.querySelectorAll('.ep-item').forEach((li) => li.classList.toggle('on', li === ev.currentTarget)); },
        onclick: () => pick(x) },
        h('span', { class: 'ep-name' }, x.name), h('span', { class: 'ep-cost' }, x.cost || ''),
        q && x.tag ? h('span', { class: 'ep-type' }, x.tag) : h('span'),
        x.desc ? h('span', { class: 'ep-desc' }, x.desc) : null));
    }
    const onKey = (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault(); picker.idx = (picker.idx + (ev.key === 'ArrowDown' ? 1 : -1) + usable.length) % Math.max(1, usable.length); render();
        const on = document.querySelector(`.picker[data-key="${key}"] .ep-item.on`); if (on) on.scrollIntoView({ block: 'nearest' });
      } else if (ev.key === 'Enter') { ev.preventDefault(); if (active) pick(active); }
      else if (ev.key === 'Escape') { ev.preventDefault(); picker = null; render(); }
    };
    // (it pops in only as it opens: each letter typed redraws it, and playing the animation again every time made
    // the search box look as if it had moved, so the page shifted to keep it still and jittered as you typed)
    const pop = picker.fresh; picker.fresh = false;
    return h('span', { class: 'pw-pick open' }, shut(), h('div', { class: 'picker' + (pop ? ' pop' : ''), 'data-key': key, 'data-float': '' },
      h('input', { type: 'search', 'data-k': 'pick-' + key, value: picker.q, placeholder: `${placeholder} (↑↓ to move, Enter to add, Esc to close)`, 'aria-label': placeholder,
        oninput: (ev) => { picker.q = ev.target.value; picker.idx = 0; render(); }, onkeydown: onKey }),
      h('ul', { role: 'listbox' }, rows.length ? rows : h('li', { class: 'ep-none' }, 'No matches.'))));
  }
  // An open search sits over the page (fixed to the window, so no box around it can cut it off: an open effect's
  // tile, or the power's strip, clip what spills out of them), lined up under its button. With too little room
  // below it in its scrolling panel (and more above), it opens upward instead, its search box at the bottom, next
  // to its button, and the list above it. It follows its button when the panel scrolls.
  function placePickers() {
    document.querySelectorAll('#app .pw-pick.open').forEach((w) => {
      const pk = w.querySelector('.picker'); if (!pk) return;
      const r = w.getBoundingClientRect();
      // (decided as it opens, and kept while you type: flipping as the list shrinks would move the search box)
      if (picker && !picker.dir) {
        let box = w.parentElement;
        while (box && box !== document.body && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
        const area = box && box !== document.body ? box.getBoundingClientRect() : { top: 0, bottom: innerHeight };
        const need = pk.offsetHeight + 8, below = area.bottom - r.bottom, above = r.top - area.top;
        picker.dir = below < need && above > below ? 'up' : 'down';
      }
      const up = !!picker && picker.dir === 'up', gap = 6;
      w.classList.toggle('up', up);
      pk.style.left = Math.max(8, Math.min(r.left, innerWidth - pk.offsetWidth - 8)) + 'px';
      pk.style.top = up ? '' : r.bottom + gap + 'px';
      pk.style.bottom = up ? innerHeight - r.top + gap + 'px' : '';
    });
  }
  document.addEventListener('scroll', () => { if (picker) placePickers(); }, true);
  addEventListener('resize', () => { if (picker) placePickers(); });
  function effectPicker(p, m) {
    const items = () => R.effectsList().map((e, i) => ({ e, i })).sort((a, b) => a.e.type.localeCompare(b.e.type) || a.i - b.i).map(({ e }) => ({
      id: e.id, name: e.name, cost: e.banned ? 'banned' : costLabel(e), tag: e.type, group: e.type + ' effects', desc: e.desc,
      disabled: !!e.banned, why: e.banned ? `Banned by ${rulesName()}` : null }));
    return searchPicker('eff-' + p.uid + (m ? '-' + m.uid : ''), m ? '+ Add an effect to this mode…' : '+ Add an effect', items,
      (id) => { const e = newEffect(id); if (m) e.mode = m.uid; p.effects.push(e); selectNode('effect', e.uid); flashNode('effect', e.uid); commit(); }, 'Search effects…');
  }

  // ------------------------------------------------------------ the effect editor
  // A header (effect, page, cost), a property grid of its settings, the rules text, then its options and its
  // extras & flaws as a list. Built to read well in the Powers workspace's middle column.
  // An effect: a one-line row (type colour, name, rank, how it's used, its extras and flaws, cost). Clicking the
  // row selects it, which opens its full editor underneath and shows its rules in the bottom half.
  function renderEffect(p, e, pc, d) {
    const def = R.EFF[e.eff], c = pc.effects[e.uid];
    const am = R.arrayOf(p, e), isAlt = am && am.index > 0;
    const on = R.uiActive(p, e);
    const toggle = !am && !int(p.activation) && R.isToggleable(e);
    const iss = issuesFor((w) => w.effect === e.uid);
    const open = ui.pwNode && ui.pwNode.type === 'effect' && ui.pwNode.id === e.uid;
    const rankBox = def.rankFrom === 'options' ? h('b', { class: 'fx-rk', title: 'Rank from its options' }, R.effRank(e))
      : h('span', { class: 'fx-step', onclick: (ev) => ev.stopPropagation() }, stepper('ef-r-' + e.uid, int(e.rank), (v) => e.rank = v, 0, def.maxRank || null, def.name + ' rank'));
    // its extras & flaws, as chips on a closed row (open, they fade away: they're listed in the editor then, and
    // their rules beside it); a click opens the effect with the rules scrolled to that one
    const chips = e.mods.map((m, i) => { const md = R.modDef(e.eff, m); return md ? h('button', { type: 'button', class: 'fx-mod ' + (md.k === 'e' ? 'extra' : 'flaw'), title: 'Open it, at the rules for this',
      onclick: (ev) => { ev.stopPropagation(); selectNode('effect', e.uid); edFocus = null; showRule({ kind: 'mod', id: e.uid, i }); } }, h('b', { 'aria-hidden': 'true' }, md.k === 'e' ? '+' : '−'), md.custom ? (m.label || 'Custom') : md.name) : null; });
    const head = h('div', { class: 'fx-line', role: 'button', tabindex: '0', 'aria-expanded': open ? 'true' : 'false',
      // (opened or closed where it is: the editor doesn't scroll to it, as it does for a pick in the outline, so
      // nothing above it moves out of sight; it just grows downward)
      onclick: (ev) => { if (ev.target.closest('input, select, button, label, .fx-step')) return; if (open) { selectNode('power', p.uid); ui.pwRule = { kind: 'effect', id: e.uid }; } else selectNode('effect', e.uid); edFocus = null; commit(); },
      onkeydown: (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === ev.currentTarget) { ev.preventDefault(); ev.currentTarget.click(); } } },
      h('span', { class: 'fx-car', 'aria-hidden': 'true' }, open ? '▾' : '▸'),
      h('span', { class: 'fx-n' }, e.label ? [e.label, h('small', {}, ' ' + effName(e))] : effName(e)),
      rankBox,
      // how it's used, and its extras & flaws: inline on a wide row, on a second line in a narrow one
      h('span', { class: 'fx-sub' }, h('span', { class: 'fx-use', title: effectParams(e) }, effectParams(e)),
        chips.some(Boolean) ? h('span', { class: 'fx-mods' }, chips) : null),
      on ? null : h('span', { class: 'chip off-chip', title: am ? 'Its mode isn’t the one in use on the sheet' : 'Switched off' }, am ? 'not in use' : 'off'),
      iss.length ? h('span', { class: 'w', title: iss.map((w) => w.text).join('\n') }, '⚠') : null,
      h('span', { class: 'grow' }),
      isRule('effect', e.uid) ? h('span', { class: 'rp-mark', title: RULES_AT === 'side' ? 'Its rules are showing on the right' : 'Its rules are showing below' }, RULES_AT === 'side' ? 'Rules →' : 'Rules ↓') : null,
      h('span', { class: 'fx-c', title: isAlt ? 'What it’s worth: an alternate mode only costs its flat price' : `${c.ratio}${c.flat ? ` ${sign(c.flat)} flat` : ''}` }, c.total, h('small', {}, isAlt ? ' worth' : (c.total === 1 ? ' pt' : ' pts'))),
      xBtn('effect', e.uid, 'effect'));
    const cls = `fx-row type-${def.type}` + (open ? ' open' : '') + (on ? '' : ' inactive') + (iss.length ? ' has-issue' : '') + (isRule('effect', e.uid) ? ' rule-on' : '');
    const tile = RULES_AT === 'tile';
    // a collapsed row is just the row; its rules box comes with the editor when it opens
    if (!open) return h('div', { class: cls, 'data-effect': e.uid }, h('div', { class: 'fx-main' }, head));
    const grid = [];
    const row = (k, v, title) => grid.push(h('div', { class: 'pg-k', title: title || null }, k), h('div', {}, v));
    row('Label', textIn('ef-l-' + e.uid, e.label, (v) => e.label = v, { placeholder: 'optional, e.g. Force Beams', class: 'cell-in', 'aria-label': 'Label' }));
    if (toggle) row('Active', check('ef-on-' + e.uid, e.on !== false, (v) => e.on = v, 'Switched on'), 'Switch off to see the sheet without it. Limit checks always try both.');
    for (const [k, v, t] of effectConfig(e, d)) row(k, v, t);
    for (const m of R.effectMeasures(e, measCtx)) row(m.label, m.value);
    row('Cost', h('span', {}, `${pts(c.total)}${isAlt ? ' worth' : ''} · ${c.ratio}${c.flat ? ` ${sign(c.flat)} flat` : ''}`, ' ', pg(def.page)));
    row('Part of', moveSelect(p, e), 'Always working, or one of this power’s array modes (you can also drag it in the outline)');
    // Open, the row keeps its header just as it was closed (nothing in it moves), with the rules' header laid over
    // its line where the rules column starts (placeRulesHead); under both is a drawer: the editor on the left, the
    // rules text on the right. The drawer slides open and shut (growOpenEffect).
    const rules = tile ? effectRules(p, e) : null, rulesHead = rules && rules.querySelector('.tr-head');
    if (rulesHead) rulesHead.remove();
    return h('div', { class: cls + (tile ? ' with-rules' : ''), 'data-effect': e.uid }, h('div', { class: 'fx-main' }, head), rulesHead,
      h('div', { class: 'fx-drawer' }, h('div', { class: 'fx-open' + (tile ? ' with-rules' : '') },
        h('div', { class: 'fx-body' },
          iss.length ? inlineIssues(iss) : null,
          h('div', { class: 'pg' }, grid),
          def.rankFrom || def.costFrom ? renderOptions(e) : null,
          renderMods(e)), rules)));
  }

  // ------------------------------------------------------------ rules boxes on the tiles (RULES_AT = 'tile')
  // A box on the right of a tile: a header with a small "Rules" label, optional tabs to switch what it shows and
  // (on an effect) the tile's × at the far right; then the text, word for word, with the page tucked into its top
  // corner. The header sits level with the tile's own header row; the text is as tall as the rest of the tile
  // beside it and scrolls inside.
  // onHead: what a click on the header does (not on its tabs or ×), e.g. closing an open effect.
  function ruleBox({ page, tabs, end, onHead }, ...kids) {
    return h('aside', { class: 'tr', 'aria-label': 'Rules' },
      h('div', { class: 'tr-head' + (onHead ? ' clickable' : ''), onclick: onHead ? (ev) => { if (!ev.target.closest('button, input, select, label')) onHead(); } : null },
        h('span', { class: 'tr-l' }, 'Rules'), tabs, h('span', { class: 'grow' }), end),
      h('div', { class: 'tr-body' }, h('div', { class: 'tr-in' }, page ? h('span', { class: 'tr-page' }, page) : null, kids)));
  }
  // "Action: Free • Range: Personal • …" as small tiles, then the rest of the text.
  // compact: one line of label · value pairs (for the small boxes on the tiles), so the text starts straight away.
  function rulesWithStats(text, compact) {
    const blocks = String(text || '').split(/\n{2,}/), m = /^Action:/.test(blocks[0] || '') && blocks[0].split(' • ').map((x) => x.split(/:\s*/));
    if (!m || m.some((x) => x.length < 2)) return richRules(text);
    return [h('dl', { class: compact ? 'tr-stats' : 'rp-stats' }, m.map(([k, ...v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v.join(': '))))), richRules(blocks.slice(1).join('\n\n'))];
  }
  // A modifier's text, and what a general extra or flaw says about this effect in particular, in its own box.
  function modRules(e, md, m) {
    if (md.custom) return h('p', { class: 'rr-p' }, m.text ? h('span', { class: 'ut' }, m.text) : 'Your own modifier — note what it does, and agree the cost with your GM (most extras are +1 per rank, most flaws –1).');
    const def = R.EFF[e.eff], t = modText(e.eff, md), cut = `\n\nWith ${def.name}: `, at = t.indexOf(cut);
    return [richRules(at < 0 ? t : t.slice(0, at)), at >= 0 ? h('aside', { class: 'rp-note' }, h('div', { class: 'rp-nt' }, `With ${def.name}`), richRules(t.slice(at + cut.length))) : null];
  }
  // An effect's box: each of its extras' and flaws' rules, each under its name and what it does to the cost, so
  // it's plain which added rules come from which; then the effect's own rules, under its name. The one last picked (in the editor's
  // list, or a chip on the closed row) is marked, and the box scrolls to it (revealModRule).
  function effectRules(p, e) {
    const def = R.EFF[e.eff], i = fxRuleIndex(e.uid);
    // clicking the header closes the effect, the same as clicking its own header row
    const onHead = () => { selectNode('power', p.uid); ui.pwRule = { kind: 'effect', id: e.uid }; commit(); };
    const secs = e.mods.map((m, j) => {
      const md = R.modDef(e.eff, m); if (!md) return null;
      const k = md.k === 'e' ? 'extra' : 'flaw';
      return h('section', { class: 'tr-sec ' + k + (j === i ? ' on' : ''), 'data-mod': j },
        h('div', { class: 'tr-sec-l' }, h('b', { 'aria-hidden': 'true' }, md.k === 'e' ? '+' : '−'), h('span', {}, md.custom ? (m.label || 'Custom') : md.name), md.page ? pg(md.page) : null),
        h('div', { class: 'tr-what ' + k }, `${md.k === 'e' ? 'Extra' : 'Flaw'} · ${modCostText(md, m)} · ${md.k === 'e' ? 'raises' : 'lowers'} the cost of ${e.label || effName(e)}`),
        modRules(e, md, m));
    });
    // (the extras and flaws first, then the effect's own rules under a line of their own)
    return ruleBox({ page: secs.some(Boolean) ? null : pg(def.page), tabs: null, end: null, onHead }, secs,
      secs.some(Boolean) ? h('div', { class: 'tr-sec fx-own' }, h('div', { class: 'tr-sec-l' }, h('span', { class: 'tn-dot' }), h('span', {}, effName(e)), pg(def.page))) : null,
      rulesWithStats(e.eff === 'custom' ? (e.cfg.text || def.desc) : (effectText(e.eff) || def.desc), true), brewNote(def.brewNote));
  }
  // After a render: an extra or flaw just picked has its rules scrolled into view in its effect's box.
  let modRuleDue = null;   // { id: effect uid, i: modifier index }
  function revealModRule() {
    const r = modRuleDue; modRuleDue = null; if (!r) return;
    const sec = document.querySelector(`#app .fx-row.open[data-effect="${r.id}"] .tr-sec[data-mod="${r.i}"]`), box = sec && sec.closest('.tr-in');
    if (!box) return;
    box.scrollTo({ top: Math.max(0, sec.offsetTop - 6), behavior: noMotion() ? 'auto' : 'smooth' });
    sec.classList.remove('flash'); void sec.offsetWidth; sec.classList.add('flash');
  }
  // The power strip's box: Activation or Removable, picked by the two labels on the strip or the tabs here.
  function flawRules(p) {
    const k = flawRule();
    const tabs = h('span', { class: 'tr-tabs' }, [['activation', 'Activation'], ['removable', 'Removable']].map(([id, l]) =>
      h('button', { type: 'button', class: 'rp-tab flaw' + (k === id ? ' on' : ''), onclick: () => showRule({ kind: id, id: p.uid }) }, l)));
    return ruleBox({ page: pg(k === 'activation' ? 197 : 201), tabs }, richRules(full('powers', k)));
  }

  function attackSkillSelect(e, k) {
    const kind = R.effRange(e, false, measCtx.str) === 'close' ? 'Close Combat' : 'Ranged Combat';
    const rows = S.skills.filter((s) => s.skill === kind && s.spec);
    return sel(k, e.cfg.skill || '', [['', rows.length ? '— none —' : `— add a ${kind} specialty on Skills —`]].concat(rows.map((s) => [R.skillLabel(s), `${R.skillLabel(s)} (+${int(s.ranks)})`])), (v) => e.cfg.skill = v,
      { title: 'Close/Ranged Combat specialty that applies to this attack (p.117, p.125)', 'aria-label': 'Attack skill' });
  }

  // The effect's own settings, as [label, control, tooltip] rows for the property grid.
  function effectConfig(e, d) {
    const def = R.EFF[e.eff], cfg = e.cfg, out = [];
    for (const u of def.ui || []) {
      if (u === 'defense') out.push(['Defense', sel('ef-def-' + e.uid, cfg.defense || 'Toughness', [['Toughness', 'Toughness'], ['Fortitude', 'Fortitude'], ['Will', 'Will']], (v) => cfg.defense = v)]);
      if (u === 'resist') out.push(['Resisted by', sel('ef-res-' + e.uid, cfg.resist, def.resistChoice.map((x) => [x, x]), (v) => cfg.resist = v)]);
      if (u === 'strength') out.push(['Strength', check('ef-str-' + e.uid, cfg.strength, (v) => cfg.strength = v, `Strength-based (+STR ${d.ab.STR == null ? '—' : d.ab.STR})`), 'Adds your Strength rank to the Damage rank (p.156)']);
      if (u === 'text' && e.eff === 'summon' && curRows.some((r) => r.slot && r.owner === S && r.slot.key === 'fx:' + e.uid)) out.push(['Minion', minionSelect('fx:' + e.uid)]);
      else if (u === 'text') out.push([def.textLabel || 'Notes', textIn('ef-t-' + e.uid, cfg.text, (v) => cfg.text = v, { class: 'cell-in' })]);
      if (u === 'attackSkill' && R.needsAttackCheck(e)) out.push(['Attack skill', attackSkillSelect(e, 'ef-sk-' + e.uid)]);
      if (u === 'conditions') {
        cfg.cond = cfg.cond || ['', '', ''];
        out.push(['Conditions', h('div', { class: 'cond-sels' }, D.AFFLICTION_CONDITIONS.map((list, i) => {
          const opts = list.map((x) => [x, x]); if (cfg.cond[i] && !list.includes(cfg.cond[i])) opts.unshift([cfg.cond[i], cfg.cond[i]]);
          return h('label', { class: 'inline' }, h('span', { class: 'deg-n' }, i + 1), sel(`ef-c${i}-${e.uid}`, cfg.cond[i], [['', `degree ${i + 1}…`]].concat(opts), (v) => cfg.cond[i] = v, { 'aria-label': `Degree ${i + 1} condition` }));
        })), 'The condition at each degree of failure']);
      }
      if (u === 'trait') {
        const groups = {
          '': [['', 'Choose a trait…']],
          Abilities: D.ABILITIES.map((a) => ['ab:' + a.id, `${a.name} (2/rank)`]),
          Defenses: D.DEFENSES.filter((x) => x.buy).map((x) => ['def:' + x.id, `${x.id} (1/rank)`]),
          Skills: Array.from(new Set(D.SKILLS.filter((s) => !s.spec).map((s) => s.id).concat(S.skills.filter((s) => s.spec).map(R.skillLabel)))).map((l) => ['skill:' + l, `${l} (1 per 2 ranks)`]),
          Advantages: D.ADVANTAGES.filter((a) => a.ranked).map((a) => ['adv:' + a.id, `${a.name} (1/rank)`]),
        };
        out.push(['Trait', sel('ef-tr-' + e.uid, cfg.trait, groups, (v) => cfg.trait = v), 'Toughness can’t be enhanced — use Protection.']);
      }
      if (u === 'custom') {
        out.push(['Base cost', numIn('ef-cb-' + e.uid, cfg.base, (v) => cfg.base = v), 'Character points per rank']);
        out.push(['Flat ±', numIn('ef-cf-' + e.uid, cfg.flat || 0, (v) => cfg.flat = v)]);
      }
    }
    if (def.cost === 'tier') out.push(['Scope', sel('ef-tier-' + e.uid, String(int(cfg.tier)), def.tiers.map((x, i) => [String(i), `${x.l} (${x.c}/rank)`]), (v) => cfg.tier = int(v))]);
    return out;
  }

  // Option-built effects (Senses, Immunity, Environment…): a list of what's included, and a picker to add more.
  function renderOptions(e) {
    const def = R.EFF[e.eff], cfg = e.cfg;
    cfg.options = cfg.options || [];
    const rows = cfg.options.map((o, i) => {
      const od = def.options.find((x) => x.id === o.id) || { l: o.id, r: 0 };
      const n = Math.max(1, int(o.n) || 1);
      const banned = !!od.banned;
      return h('div', { class: 'mod-r ' + (banned ? 'flaw' : 'extra') },
        h('div', { class: 'mod-l1' }, h('span', { class: 'mn' }, od.l),
          banned ? h('span', { class: 'chip house' }, 'banned') : null, od.rankCost != null ? h('span', { class: 'chip house' }, `${pts(od.rankCost)}/rank`) : null,
          h('span', { class: 'grow' }),
          h('span', { class: 'mc' }, od.r != null ? `${od.r * n} rank${od.r * n === 1 ? '' : 's'}` : `+${od.c}/rank`),
          h('button', { class: 'icon', 'aria-label': 'Remove option', title: 'Remove', onclick: () => { cfg.options.splice(i, 1); commit(); } }, '×')),
        od.rep || od.text ? h('div', { class: 'mod-l2' },
          od.rep ? h('label', { class: 'inline' }, '×', numIn(`op-n-${e.uid}-${i}`, n, (v) => o.n = Math.max(1, Math.min(od.max || 99, v)), { min: 1, style: 'width:52px' })) : null,
          od.text ? textIn(`op-t-${e.uid}-${i}`, o.text, (v) => o.text = v, { placeholder: od.text, class: 'cell-in' }) : null) : null);
    });
    const choices = def.options.map((o) => [o.id, `${o.l} — ${o.banned ? 'banned' : (o.r != null ? `${o.r} rank${o.r === 1 ? '' : 's'}` : `${o.c}/rank`) + (o.rankCost != null ? ` at ${pts(o.rankCost)}/rank` : '')}`, !!o.banned]);
    return h('div', { class: 'fx-part' },
      h('div', { class: 'ed-sec' }, h('h3', {}, def.costFrom ? 'Environments' : `${def.name} options`), h('span', { class: 'muted small' }, rows.length ? `${rows.length}` : 'none yet')),
      rows.length ? h('div', { class: 'mod-list' }, rows) : null,
      h('div', { class: 'adders' }, sel('op-add-' + e.uid, '', [['', def.costFrom ? '+ Add an environment…' : `+ Add a ${def.name} option…`]].concat(choices), (v) => { if (v) cfg.options.push({ id: v, n: 1, text: '' }); })));
  }

  // A modifier on only some of an effect's ranks (p.187), in words: what the effect does with it and without it,
  // e.g. "Damage 3 up close, Damage 2 at range". Nothing when it covers every rank.
  function partialSay(e, md, m, i, R_) {
    const on = int(m.to), name = effName(e);
    const strB = e.eff === 'damage' && (e.cfg || {}).strength, str = strB ? Math.max(0, int(measCtx.str)) : 0;
    // a range modifier: the two halves of the split, Strength included for Strength-based Damage (p.153)
    if (md.rng && !md.whole) {
      const reach = R.rangeReach(e, str);
      if (!reach) return null;
      const main = R.effRange(e, false, str), total = R_ + str, strOn = Math.min(int(m.str), str);
      const word = (r) => r === 'close' ? 'up close' : r === 'ranged' ? 'at range' : r === 'perception' ? 'at perception range' : r;
      const what = `On ${on > 0 && on < R_ ? on : R_} of ${R_} ranks${strB ? ` and ${strOn} of ${str} Strength` : ''}: `;
      return h('div', { class: 'mod-partial' }, h('b', {}, what), `${name} ${total} ${word(main)}, ${name} ${reach.rank} ${word(reach.range)}.`,
        strB && strOn < str ? h('span', { class: 'muted' }, ` Strength only adds to the ranks ${md.name} is bought for, so buy it for Strength ranks too for your full Strength ${word(md.rng > 0 ? reach.range : main)}.`) : null);
    }
    if (md.t !== 'r' || md.whole || !(on > 0 && on < R_)) return null;
    const off = R_ - on;
    const say = (t) => h('div', { class: 'mod-partial' }, h('b', {}, `On ${on} of ${R_} ranks: `), t);
    if (md.area) return say(`${name} ${on} as an area${m.text ? ` (${m.text})` : ''}, ${name} ${R_} against a single target.`);
    return say(`${on} rank${on === 1 ? ' has' : 's have'} ${md.name}; the other ${off} work${off === 1 ? 's' : ''} without it.`);
  }

  // Extras & flaws: one row each — name, cost and remove on the first line, its settings on the second, what it
  // does underneath — then quick-add buttons for this effect's own modifiers and a search for the general ones.
  function renderMods(e) {
    const def = R.EFF[e.eff], R_ = R.effRank(e);
    const rows = e.mods.map((m, i) => {
      const md = R.modDef(e.eff, m);
      const rm = h('button', { class: 'icon', title: 'Remove modifier', 'aria-label': 'Remove modifier', onclick: () => { e.mods.splice(i, 1); commit(); } }, '×');
      if (!md) return h('div', { class: 'mod-r' }, h('div', { class: 'mod-l1' }, h('span', { class: 'mn' }, `Unknown modifier ${m.id}`), h('span', { class: 'grow' }), rm));
      const k = `md-${e.uid}-${i}`;
      const settings = [
        md.custom ? [sel(k + '-ck', md.k, [['e', 'Extra'], ['f', 'Flaw']], (v) => m.ck = v, { 'aria-label': 'Extra or flaw' }),
          numIn(k + '-cc', Math.abs(md.c), (v) => m.cc = Math.max(0, v), { min: 0, style: 'width:52px', 'aria-label': 'Cost' }),
          sel(k + '-ct', md.t, [['r', 'per rank'], ['f', 'flat']], (v) => m.ct = v, { 'aria-label': 'Per rank or flat' })] : null,
        md.max ? h('label', { class: 'inline', title: 'Ranks of this modifier' }, '×', numIn(k + '-n', R.modApps(md, m), (v) => m.n = Math.max(1, v), { min: 1, max: md.max === 'rank' ? R_ : md.max, style: 'width:52px' })) : null,
        md.opts ? sel(k + '-o', String(int(m.opt)), md.opts.map((o, j) => [String(j), `${o.l} (${o.c < 0 ? '–' : '+'}${Math.abs(o.c)})`]), (v) => m.opt = int(v)) : null,
        md.pick ? sel(k + '-p', m.text || '', [['', md.id === 'area' ? 'shape…' : 'defense…']].concat(md.pick.map((x) => [x, x])), (v) => m.text = v) : null,
        md.t === 'r' && R_ > 1 && !md.whole ? h('label', { class: 'inline muted', title: 'Partial modifier (p.187): it can cover only some of the effect’s ranks; the rest work without it. Blank = all ranks.' }, 'on', numIn(k + '-to', m.to || '', (v) => m.to = v > 0 ? Math.min(v, R_) : null, { min: 1, max: R_, placeholder: 'all', style: 'width:52px' }), `of ${R_} ranks`) : null,
        // (Strength-based Damage: a range modifier can also be bought for the Strength ranks, p.153)
        md.rng && !md.whole && e.eff === 'damage' && (e.cfg || {}).strength && int(measCtx.str) > 0 ? h('label', { class: 'inline muted', title: 'Strength adds to a Strength-based Damage effect only on the ranks a modifier is bought for (p.153). Each Strength rank costs like a rank of the effect.' },
          '+', numIn(k + '-str', Math.min(int(m.str), int(measCtx.str)), (v) => m.str = Math.max(0, Math.min(v, int(measCtx.str))) || null, { min: 0, max: int(measCtx.str), style: 'width:52px', 'aria-label': 'Strength ranks' }), `of ${int(measCtx.str)} Strength`) : null,
        md.t === 'r' && md.whole && R_ > 1 ? h('span', { class: 'muted small', title: 'An on/off capability: it covers every rank of the effect, so it can’t be bought for only some ranks.' }, `all ${R_} ranks`) : null,
        !md.pick ? textIn(k + '-t', m.text, (v) => m.text = v, { placeholder: 'note', class: 'cell-in note-in', 'aria-label': 'Note' }) : null,
        partialSay(e, md, m, i, R_),
      ].flat().filter(Boolean);
      return h('div', { class: 'mod-r ' + (md.k === 'e' ? 'extra' : 'flaw') + (isRule('mod', e.uid, i) ? ' rule-on' : ''), title: 'Click to show its rules below',
        onclick: (ev) => { if (!ev.target.closest('input, select, button, textarea') && !isRule('mod', e.uid, i)) showRule({ kind: 'mod', id: e.uid, i }); } },
        h('div', { class: 'mod-l1' },
          md.custom ? textIn(k + '-l', m.label, (v) => m.label = v, { placeholder: md.k === 'f' ? 'Custom flaw name' : 'Custom extra name', class: 'cell-in', 'aria-label': 'Modifier name' }) : h('span', { class: 'mn' }, md.name),
          pg(md.page),
          R.effectCost(e).freeMod === i ? h('span', { class: 'chip house', title: 'Homebrew: this required flaw doesn’t lower the cost' }, 'required · no discount') : null,
          md.banned ? h('span', { class: 'chip house', title: md.brewNote || null }, `not allowed by ${rulesName()}`) : null,
          h('span', { class: 'grow' }), h('span', { class: 'mc' }, modCostText(md, m)), rm),
        settings.length ? h('div', { class: 'mod-l2' }, settings) : null);
    });
    const own = def.mods || [];
    const ownRow = own.length ? h('div', { class: 'own-mods' },
      h('span', { class: 'own-l' }, `${def.name}:`),
      own.map((md) => {
        const has = e.mods.some((m) => m.id === md.id);
        return h('button', { class: 'own-mod ' + (md.k === 'e' ? 'extra' : 'flaw') + (has ? ' on' : ''), disabled: has, title: `${modText(e.eff, md)}${has ? ' (added)' : ''}`,
          'aria-label': `${has ? 'Added' : 'Add'} ${md.name} ${md.k === 'e' ? 'extra' : 'flaw'}`,
          onclick: () => { e.mods.push({ id: md.id, n: 1, opt: 0, text: '', to: null }); commit(); } },
          h('span', { class: 'om-k' }, has ? '✓' : '+'), md.name, h('span', { class: 'om-c' }, modDefText(md)));
      })) : null;
    const items = () => R.generalMods().map((x) => ({
      id: x.id, name: x.name, cost: modDefText(x), tag: x.k === 'e' ? 'extra' : 'flaw', group: x.k === 'e' ? 'Extras' : 'Flaws', cls: x.k === 'e' ? 'is-extra' : 'is-flaw',
      desc: x.desc, disabled: !!x.banned, why: x.banned ? `Not allowed by ${rulesName()}${x.brewNote ? ' — ' + x.brewNote : ''}` : modText(e.eff, x) }))
      .sort((a, b) => (a.group === b.group ? 0 : a.group === 'Extras' ? -1 : 1))
      .concat([{ id: 'custom-mod', name: 'Custom extra or flaw…', cost: 'you set the cost', desc: 'Something not in the book — name it and set its cost.', pinned: true, cls: 'is-custom' }]);
    const addMod = (id) => { e.mods.push(id === 'custom-mod' ? { id, n: 1, opt: 0, text: '', to: null, label: '', ck: 'e', ct: 'r', cc: 1 } : { id, n: 1, opt: 0, text: '', to: null }); commit(); };
    return h('div', { class: 'fx-part' },
      h('div', { class: 'ed-sec' }, h('h3', {}, 'Extras & flaws'), h('span', { class: 'muted small' }, rows.length ? `${rows.length}` : 'none yet')),
      rows.length ? h('div', { class: 'mod-list' }, rows) : null,
      ownRow,
      h('div', { class: 'adders' }, searchPicker('mod-' + e.uid, '+ Add a general extra or flaw…', items, addMod, 'Search extras and flaws…')));
  }

  // ------------------------------------------------------------ Ctrl+K commands
  function mmCommands() {
    const out = [];
    if (SHELL.compact()) for (const x of sheetTabs(S, R.derive(S))) out.push({ group: 'Go to', name: x.label, desc: 'Sheet', run: () => goPage('sh:' + x.id) });
    MINION_PAGES.slice(SHELL.compact() ? 1 : 0).forEach(([id, l]) => out.push({ group: 'Go to', name: l, desc: SHELL.compact() ? 'Edit' : 'tab', run: () => goTab(id) }));
    if (minionRows(SHELL.rootOf(S)).length) out.push({ group: 'Go to', name: 'Minions', desc: 'tab', run: openMinions });
    out.push({ group: 'App', name: 'Copy as text', desc: 'stat block', run: () => copyText(statText(S, false), 'Stat block') },
      { group: 'App', name: 'Copy as Markdown', desc: 'stat block', run: () => copyText(statText(S, true), 'Stat block') });
    // Effects go into the power selected on the Powers tab (into its mode, if a mode or an effect in one is selected).
    const node = ui.tab === 'powers' && findNode(ui.pwNode);
    if (node) {
      const p = node.p, m = node.m || (node.e && node.e.mode ? (R.arrayOf(p, node.e) || {}).mode : null);
      const where = (p.name || 'this power') + (m ? ` › ${R.modeLabel(p, m)}` : '');
      for (const e of R.effectsList()) if (!e.banned) out.push({ group: `Add to ${where}`, name: e.name, desc: `effect · ${costLabel(e)}`,
        run: () => { const ne = newEffect(e.id); if (m) ne.mode = m.uid; p.effects.push(ne); selectNode('effect', ne.uid); flashNode('effect', ne.uid); MMBENCH.ask(); commit(); } });
    }
    for (const x of catalogItems()) if (!x.banned) out.push({ group: x.kind === 'gear' ? 'Add equipment' : 'Add a power', name: x.name, desc: x.kind === 'tpl' ? `sample power · ${x.cost}` : x.kind === 'gear' ? `${(x.tag || 'equipment').toLowerCase()} · ${x.cost}` : `${x.type.toLowerCase()} effect · ${x.cost}`,
      run: () => { ui.tab = 'powers'; MMBENCH.ask(); addPower(x.kind, x.id); } });
    for (const a of D.ADVANTAGES) if (a.multi || !S.advantages.some((y) => y.id === a.id)) out.push({ group: 'Add an advantage', name: a.name, desc: `${a.type}${a.ranked ? ', ranked' : ''}`,
      run: () => { ui.tab = 'advantages'; ui.advPane = 'mine'; addAdvantage(a); } });
    for (const sd of D.SKILLS.filter((x) => x.spec)) out.push({ group: 'Add a skill specialty', name: `${sd.id} specialty`, run: () => {
      const order = (n) => D.SKILLS.findIndex((x) => x.id === n), at = S.skills.findIndex((x) => order(x.skill) > order(sd.id));
      S.skills.splice(at < 0 ? S.skills.length : at, 0, { skill: sd.id, spec: '', ranks: 0 }); ui.tab = 'skills'; commit(); } });
    out.push({ group: 'Rules', name: 'Use the core rules', desc: S.rules ? '' : 'in use', run: () => { setCharRules(S, ''); commit(); } });
    for (const rs of R.ruleSets()) out.push({ group: 'Rules', name: `Use homebrew: ${rs.name}`, desc: S.rules === rs.id ? 'in use' : '', run: () => { setCharRules(S, rs.id); commit(); } });
    out.push({ group: 'Rules', name: 'Manage homebrew rules…', run: () => BREWUI.open(S.rules) });
    return out;
  }

  // Abilities and defenses, for the trait colours (js/shell.js colorTraits).
  const MM_TRAITS = D.ABILITIES.map((a) => ({ c: a.id, words: [a.name, a.id] })).concat(D.DEFENSES.map((df) => ({ c: df.id, words: [df.id] })));

  // ------------------------------------------------------------ the power builder for narrow windows (js/mm/bench.js)
  // What it needs from here. (Rules are given as what richRules and the like make.)
  let benchCtx = null;   // what renderChar last worked out about the open character
  MMBENCH.init({
    S: () => S, ui, commit, budgetOf, newEffect, gear: equipFromCatalog, newGear, eqIcon, goToIssue, rulesName,
    effectRules: (e) => { const def = R.EFF[e.eff]; return [rulesWithStats(e.eff === 'custom' ? (e.cfg.text || def.desc) : (effectText(e.eff) || def.desc), true), brewNote(def.brewNote)]; },
    modRules: (e, md, m) => [modRules(e, md, m), brewNote(md.brewNote)],
    flawRules: (k) => richRules(full('powers', k)),
    partialSay: (e, md, m, i, rank) => { const x = partialSay(e, md, m, i, rank); return x ? x.outerHTML : ''; },
    // The minion a Summon effect is for (minionSelect): null if it can't have one.
    minion: (e) => {
      const key = 'fx:' + e.uid, row = curRows.find((x) => x.slot && x.owner === S && x.slot.key === key);
      if (!row) return null;
      if (row.barred) return { barred: true };
      const made = curRows.filter((x) => x.kid && x.owner === S), kid = row.kid;
      return { value: kid ? kid.id : '', name: kid ? kidName(kid) : '', open: () => openAt(kid.id, kidPage()),
        options: [['', kid ? 'No minion' : 'Choose a minion…']].concat(made.map((x) => [x.kid.id, kidName(x.kid) + (x !== row && x.slot ? ` (${x.slot.from})` : '')]), [['+', '+ Create a new minion']]),
        choose: (v) => { if (v === '+') createMinion(row); else chooseMinion(row, v ? made.find((x) => x.kid.id === v).kid : null); } };
    },
  });

  SHELL.register({
    id: 'mmcc', short: 'MMCC', name: 'MMCC',
    blurb: 'Character points, power levels and a d20. Build heroes effect by effect, checked against every PL limit.',
    keys: KEYS,
    legacyHash: true, unnamed: 'Unnamed hero',
    blank, normalize,
    migrate: legacySheet,
    // Character files have no system tag: v2 sheets, or old v1 sheets from before the roster.
    // A character (or several, exported together) for these rules: no other system named (unless what's in it is
    // plainly this app's: see isHero), and at least one of a character's parts present.
    accepts: (data) => !MMBREW.accepts(data) && (!data.system || data.system === 'mmcc' || (Array.isArray(data.characters) ? data.characters.length > 0 && data.characters.every(isHero) : isHero(data)))
      && (Array.isArray(data.characters) || ['v', 'name', 'pl', 'budget', 'abilities', 'defenses', 'skills', 'advantages', 'powers'].some((k) => k in data)),
    // Homebrew rule files go to the rules store, not the character list.
    importOther: (data, text) => { if (!MMBREW.accepts(data)) return false; BREWUI.importText(text).then((rs) => { if (rs) BREWUI.open(rs.id); }); return true; },
    init: () => BREWUI.load(),
    homeActions: () => [SHELL.tbBtn('Homebrew rules…', () => BREWUI.open(), 'Make, import and export homebrew rules for your table', 'tb-roomy')],
    homeMenu: () => [['Homebrew rules…', () => BREWUI.open(), 'Make, import and export homebrew rules for your table']],
    // A copied hero's advantages and effects now name its copied minions (ids: old id → new; js/shell.js unpack).
    relink: (c, ids) => {
      for (const a of c.advantages) if (ids.has(a.minion)) a.minion = ids.get(a.minion);
      for (const p of c.powers) for (const e of p.effects) if (e.cfg && ids.has(e.cfg.minion)) e.cfg.minion = ids.get(e.cfg.minion);
    },
    fromImport: (data) => (data.v === 2 ? normalize(data) : migrateV1(data)),
    charName: (c) => c.name, setName: (c, n) => { c.name = n; },
    card: homeCard,
    // starting points for a new character: the book's archetypes (js/mm/archetypes.js)
    starters: () => (typeof MMARCH === 'undefined' ? [] : MMARCH.map((a) => ({ id: a.id, name: a.name, blurb: a.blurb, choices: a.choices, bookNote: a.bookNote, variants: a.variants, variantLabel: a.variantLabel,
      make: (v) => normalize(JSON.parse(JSON.stringify(a.sheets[v || ''] || Object.values(a.sheets)[0]))) }))),
    versionNote: (c) => { const t = R.totals(c); return `PL ${int(c.pl)} · ${t.total} / ${pts(budgetOf(c))}`; },
    // the character list's search also looks at the real name, team and rules; it can also sort by these
    searchText: (c) => [c.bio && c.bio.realName, c.bio && c.bio.group, c.rulesName].filter(Boolean).join(' '),
    sorts: [{ id: 'pl', label: 'Power level', key: (c) => int(c.pl), desc: true }, { id: 'points', label: 'Points spent', key: (c) => { try { return R.totals(c).total; } catch (e) { return 0; } }, desc: true }],
    // The character list's changes for several heroes at once (js/shell.js bulkBar). Each field shows the value
    // they share, or is blank when they differ; changing it sets it on all of them.
    bulk: (list, apply) => {
      const same = (f) => { const v = f(list[0]); return list.every((c) => f(c) === v) ? v : null; };
      const sets = R.ruleSets().slice().sort((a, b) => a.name.localeCompare(b.name));
      const rules = same((c) => c.rules || '');
      const ruleOpts = (rules == null ? [['__mixed', 'Mixed']] : []).concat([['', 'Core rules']], sets.map((x) => [x.id, x.name]));
      if (rules && !R.ruleSet(rules)) ruleOpts.push([rules, `${list[0].rulesName || rules} (not loaded)`]);
      const pl = same((c) => int(c.pl)), budget = same((c) => int(c.budget)), bonus = same((c) => Math.max(0, int(c.bonus)));
      const num = (k, label, v, min, set, title) => h('label', { class: 'bulk-f', title },
        h('span', {}, label),
        h('input', { type: 'number', min, 'data-k': 'bulk-' + k, value: v == null ? '' : v, placeholder: 'mixed', 'aria-label': label,
          onchange: (e) => { if (e.target.value === '') return; const n = Math.max(min, int(e.target.value)); apply((c) => set(c, n)); },
          onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } }));
      const hurt = list.some((c) => { const t = c.track || {}; return int(t.bruise) || int(t.injuries) || (t.cond && t.cond !== 'ok') || (t.conds || []).length; });
      return [
        h('label', { class: 'bulk-f', title: 'The rules these heroes are built with' }, h('span', {}, 'Rules'),
          h('select', { 'data-k': 'bulk-rules', 'aria-label': 'Rules', onchange: (e) => { if (e.target.value !== '__mixed') apply((c) => setCharRules(c, e.target.value)); } },
            ruleOpts.map(([v, l]) => h('option', { value: v, selected: v === (rules == null ? '__mixed' : rules) ? true : null }, l)))),
        num('pl', 'PL', pl, 1, (c, n) => { c.pl = n; c.budget = n * 15; }, 'Power level: sets the limits, and the budget to PL × 15'),
        num('budget', 'Budget', budget, 0, (c, n) => { c.budget = n; }, 'Character points to spend'),
        num('bonus', 'Bonus', bonus, 0, (c, n) => { c.bonus = n; }, 'Bonus character points earned in play, added to the budget'),
        h('button', { class: 'btn small', disabled: !hurt, title: 'Clear every damage penalty, injury and condition',
          onclick: () => apply((c) => { const t = c.track; t.bruise = 0; t.injuries = 0; t.cond = 'ok'; t.conds = []; }) }, 'Recover fully')];
    },
    title: (c) => { const n = c.name || 'Unnamed hero'; return `${n.length > 80 ? n.slice(0, 79) + '…' : n} · MMCC`; },
    onOpen: (c) => { if (!openTab) ui.shTab = ui.editFrom = null; Object.assign(ui, { tab: openTab || 'sheet', open: {}, addOpen: false, pwSel: null }); showDice(false); rolls = logs[c.id] || (logs[c.id] = []); drawDice(); openTab = null; },
    onBack: () => MMBENCH.back(),
    beforeRender: () => { MMBENCH.before(); hideTip(); noteOpenEffect(); noteBio(); },
    printView: () => printSheet(), printFit,   // (the printed sheet: js/shell.js preparePrint)
    saveUI: () => store.set(UISTORE, JSON.stringify(ui)),
    render: renderChar,
    afterScroll: () => { placePickers(); MMBENCH.after(benchCtx); },
    afterRender: () => { if (corePopEl && !document.querySelector(".core-info")) closeCorePop(); placeDice(); showMinionTab(); placePowerTiles(); revealFocus(); slideDrop(); alignEffects(); placeRulesHead(); growOpenEffect(); revealModRule(); foldArrays(); markNewIssues(); easeBio(); BIOARRANGE.apply(arrangeHost); },
    // Start-up warm-up (js/shell.js warmUp): draw every tab, and each side panel, once behind the loading screen,
    // so the first real visit to each is as quick as later ones. Puts the tab state back as it was afterwards.
    warm: async (show) => {
      const keep = JSON.stringify(ui);
      const steps = [['sheet', 'limits'], ['abilities', 'issues'], ['skills', 'limits'], ['advantages', 'limits'], ['powers', 'limits'], ['bio', 'limits'], ['sheet', 'limits']];
      try { for (let i = 0; i < steps.length; i++) { ui.tab = steps[i][0]; ui.insTab = steps[i][1]; await show(); } }
      finally { for (const k of Object.keys(ui)) delete ui[k]; Object.assign(ui, JSON.parse(keep)); }
    },
    commands: mmCommands, traits: MM_TRAITS,
  });
})();
