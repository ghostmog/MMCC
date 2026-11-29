// Homebrew rules: a game group's changes to the core rules, kept as plain JSON so they can be saved, shared and
// imported as files. Nothing here is built in: the published app ships with no homebrew at all, and each person
// keeps their own rule sets (the homebrew/ folder in the desktop app, or this browser's storage).
//
// A rule set file looks like this (every part is optional):
//   {
//     "format": "mmcc-homebrew", "version": 1, "id": "…", "name": "My table", "description": "…",
//     "effects": {                       // changes to core effects, by effect id
//       "flight": { "cost": 3, "note": "…", "speedOffset": -5 },
//       "summon": { "banned": true },
//       "immortality": { "requiredFlaw": "limited" },   // or "any": a flaw that doesn't lower the cost
//       "insubstantial": { "noAttacks": true },          // can't attack while it's active
//       "movement": { "options": { "time1": { "banned": true }, "wall1": { "rankCost": 1 } } }
//     },
//     "modifiers": {                     // changes to general extras & flaws, by modifier id
//       "impervious": { "banned": true, "note": "Use the Impervious effect instead." },
//       "penetrating": { "desc": "…", "max": 99, "opts": [{ "l": "Penetrating", "c": 1 }] }
//     },
//     "newEffects": [                    // effects that aren't in the core rules
//       { "id": "hb-impervious", "name": "Impervious", "type": "Defense", "cost": 4, "action": "none",
//         "range": "personal", "dur": "permanent", "desc": "…", "defenseChoice": true, "impervious": true }
//     ],
//     "speed": { "note": "…", "maxRank": 10, "rows": [{ "rank": 0, "battle": 30, "max": 45, "mph": 2, "mphMax": 20, "label": "…" }] },
//     "damage": { "mode": "injuries", "note": "…",
//       "statuses": [{ "id": "ko", "label": "Knocked out", "sev": "ko", "note": "…" }],
//       "chart": [{ "deg": 4, "status": "ko", "result": "…" }],
//       "dying": { "status": "dying", "dcBase": 10, "dieAt": 4, "stableAt": 2, "deadStatus": "dead", "stableStatus": "ko", "note": "…" } },
//     "notes": [{ "title": "…", "text": "…" }]
//   }
/* eslint-disable */
var MMBREW = (function () {
  const D = (typeof MMDATA !== 'undefined') ? MMDATA : require('./data.js');
  const FORMAT = 'mmcc-homebrew';
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const num = (v, d) => { const n = Number(v); return v === '' || v == null || !isFinite(n) ? d : n; };
  const str = (v) => (v == null ? '' : String(v));
  const bool = (v) => v === true;
  const newId = () => 'hb' + Math.random().toString(36).slice(2, 10);
  const slug = (s) => str(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

  const EFFECT_TYPES = ['Attack', 'Control', 'Defense', 'General', 'Movement', 'Sensory'];
  const ACTIONS = ['standard', 'move', 'free', 'reaction', 'none'];
  const RANGES = ['personal', 'close', 'ranged', 'perception', 'rank'];
  const DURATIONS = ['instant', 'concentration', 'sustained', 'continuous', 'permanent'];
  const SEVERITIES = ['ok', 'ko', 'dying', 'dead'];
  // The movement effects whose speed (or distance) rank a rule set can shift.
  const MOVE_EFFECTS = ['speed', 'flight', 'swimming', 'burrowing', 'leaping', 'teleport'];

  // (early versions gave the format other names, all ending the same way)
  const accepts = (data) => isObj(data) && (data.format === FORMAT || (typeof data.format === 'string' && /^[a-z0-9-]+-homebrew$/.test(data.format)));

  function blank(name) {
    return { format: FORMAT, version: 1, id: newId(), name: name || 'New homebrew rules', description: '',
      effects: {}, modifiers: {}, newEffects: [], speed: null, damage: null, notes: [] };
  }

  // ------------------------------------------------------------ normalize: anything in, a clean rule set out
  // Unknown fields are dropped and every value is checked, so a hand-edited file can't break the app.
  function normalize(raw) {
    raw = isObj(raw) ? raw : {};
    const rs = blank();
    rs.id = str(raw.id).trim() || newId();
    rs.name = str(raw.name).trim() || 'Homebrew rules';
    rs.description = str(raw.description);
    const bookEff = Object.fromEntries(D.EFFECTS.map((e) => [e.id, e]));
    for (const [id, p] of Object.entries(isObj(raw.effects) ? raw.effects : {})) {
      if (!bookEff[id] || !isObj(p)) continue;
      const def = bookEff[id], o = {};
      if (typeof def.cost === 'number' && num(p.cost, null) != null) o.cost = Math.max(0, Math.round(num(p.cost, 0)));
      if (bool(p.banned)) o.banned = true;
      if (str(p.note).trim()) o.note = str(p.note);
      if (p.requiredFlaw === 'limited' || p.requiredFlaw === 'any') o.requiredFlaw = p.requiredFlaw;
      if (bool(p.noAttacks)) o.noAttacks = true;
      if (MOVE_EFFECTS.includes(id) && num(p.speedOffset, 0)) o.speedOffset = Math.round(num(p.speedOffset, 0));
      if (isObj(p.options) && def.options) {
        const opts = {};
        for (const [oid, op] of Object.entries(p.options)) {
          if (!def.options.some((x) => x.id === oid) || !isObj(op)) continue;
          const oo = {};
          if (bool(op.banned)) oo.banned = true;
          if (def.rankFrom === 'options' && op.rankCost != null && op.rankCost !== '') oo.rankCost = Math.max(0, Math.round(num(op.rankCost, 0)));
          if (Object.keys(oo).length) opts[oid] = oo;
        }
        if (Object.keys(opts).length) o.options = opts;
      }
      if (Object.keys(o).length) rs.effects[id] = o;
    }
    const bookMod = Object.fromEntries(D.GENERAL_MODS.map((m) => [m.id, m]));
    for (const [id, p] of Object.entries(isObj(raw.modifiers) ? raw.modifiers : {})) {
      if (!bookMod[id] || !isObj(p)) continue;
      const o = {};
      if (bool(p.banned)) o.banned = true;
      if (str(p.note).trim()) o.note = str(p.note);
      if (str(p.desc).trim()) o.desc = str(p.desc);
      if (p.max === 'rank' || (p.max != null && p.max !== '' && num(p.max, 0) > 0)) o.max = p.max === 'rank' ? 'rank' : Math.round(num(p.max, 1));
      if (Array.isArray(p.opts) && p.opts.length) {
        const opts = p.opts.filter(isObj).map((x) => ({ l: str(x.l) || 'Option', c: Math.round(num(x.c, 1)) }));
        if (opts.length) o.opts = opts;
      }
      if (Object.keys(o).length) rs.modifiers[id] = o;
    }
    const taken = new Set(D.EFFECTS.map((e) => e.id));
    for (const e of Array.isArray(raw.newEffects) ? raw.newEffects : []) {
      if (!isObj(e)) continue;
      let id = str(e.id).trim() || 'hb-' + (slug(e.name) || newId());
      while (taken.has(id)) id = id + '-2';
      taken.add(id);
      rs.newEffects.push({
        id, name: str(e.name).trim() || 'New effect',
        type: EFFECT_TYPES.includes(e.type) ? e.type : 'General',
        cost: Math.max(0, Math.round(num(e.cost, 1))),
        action: ACTIONS.includes(e.action) ? e.action : 'standard',
        range: RANGES.includes(e.range) ? e.range : 'personal',
        dur: DURATIONS.includes(e.dur) ? e.dur : 'instant',
        resist: str(e.resist).trim(),
        desc: str(e.desc),
        defenseChoice: bool(e.defenseChoice), impervious: bool(e.impervious),
      });
    }
    if (isObj(raw.speed)) {
      const rows = (Array.isArray(raw.speed.rows) ? raw.speed.rows : []).filter(isObj).map((r) => ({
        rank: Math.round(num(r.rank, 0)), battle: Math.max(0, num(r.battle, 0)), max: r.max == null || r.max === '' ? null : Math.max(0, num(r.max, 0)),
        mph: r.mph == null || r.mph === '' ? null : num(r.mph, 0), mphMax: r.mphMax == null || r.mphMax === '' ? null : num(r.mphMax, 0), label: str(r.label),
      })).sort((a, b) => a.rank - b.rank).filter((r, i, a) => !i || a[i - 1].rank !== r.rank);
      rs.speed = { note: str(raw.speed.note), maxRank: raw.speed.maxRank == null || raw.speed.maxRank === '' ? null : Math.round(num(raw.speed.maxRank, 0)), rows };
    }
    if (isObj(raw.damage)) {
      const d = raw.damage;
      const statuses = [];
      for (const s of Array.isArray(d.statuses) ? d.statuses : []) {
        if (!isObj(s)) continue;
        let id = str(s.id).trim() || slug(s.label) || newId();
        if (id === 'ok' || statuses.some((x) => x.id === id)) continue;
        statuses.push({ id, label: str(s.label).trim() || id, sev: SEVERITIES.includes(s.sev) && s.sev !== 'ok' ? s.sev : 'ko', note: str(s.note) });
      }
      const known = new Set(statuses.map((s) => s.id));
      const chart = (Array.isArray(d.chart) ? d.chart : []).filter(isObj).map((r) => ({
        deg: Math.max(0, Math.round(num(r.deg, 0))), status: known.has(r.status) ? r.status : '', result: str(r.result),
      })).sort((a, b) => a.deg - b.deg).filter((r, i, a) => !i || a[i - 1].deg !== r.deg);
      let dying = null;
      if (isObj(d.dying) && known.has(d.dying.status)) {
        dying = { status: d.dying.status, dcBase: Math.round(num(d.dying.dcBase, 10)), dieAt: Math.max(1, Math.round(num(d.dying.dieAt, 4))),
          stableAt: Math.max(1, Math.round(num(d.dying.stableAt, 2))), deadStatus: known.has(d.dying.deadStatus) ? d.dying.deadStatus : '',
          stableStatus: known.has(d.dying.stableStatus) ? d.dying.stableStatus : '', note: str(d.dying.note) };
      }
      rs.damage = { mode: 'injuries', note: str(d.note), statuses, chart, dying };
    }
    for (const n of Array.isArray(raw.notes) ? raw.notes : []) {
      if (isObj(n) && (str(n.title).trim() || str(n.text).trim())) rs.notes.push({ title: str(n.title), text: str(n.text) });
    }
    return rs;
  }

  // ------------------------------------------------------------ compile: the rule set applied to the core data
  // Returns copies of the effect and modifier lists with the changes written in (book data is never touched),
  // plus the speed table and damage track ready to use.
  function compile(raw) {
    const rs = normalize(raw);
    const EFFECTS = copy(D.EFFECTS);
    for (const def of EFFECTS) {
      const p = rs.effects[def.id]; if (!p) continue;
      if (p.cost != null) def.cost = p.cost;
      if (p.banned) def.banned = true;
      if (p.note) def.brewNote = p.note;
      if (p.requiredFlaw) def.requiredFlaw = p.requiredFlaw;
      if (p.noAttacks) def.noAttacks = true;
      if (p.speedOffset) def.speedOffset = p.speedOffset;
      for (const [oid, op] of Object.entries(p.options || {})) {
        const od = def.options.find((x) => x.id === oid); if (!od) continue;
        if (op.banned) od.banned = true;
        if (op.rankCost != null) od.rankCost = op.rankCost;
      }
    }
    const added = rs.newEffects.map(effectDef(rs));
    const at = EFFECTS.findIndex((e) => e.id === 'custom');
    EFFECTS.splice(at < 0 ? EFFECTS.length : at, 0, ...added);
    const GENERAL_MODS = copy(D.GENERAL_MODS);
    for (const md of GENERAL_MODS) {
      const p = rs.modifiers[md.id]; if (!p) continue;
      if (p.banned) md.banned = true;
      if (p.note) md.brewNote = p.note;
      if (p.desc) md.desc = p.desc;
      if (p.max != null) md.max = p.max;
      if (p.opts) md.opts = p.opts;
    }
    let speed = null;
    if (rs.speed && rs.speed.rows.length) {
      const rows = rs.speed.rows, lo = rows[0].rank, hi = rows[rows.length - 1].rank;
      speed = { note: rs.speed.note, maxRank: rs.speed.maxRank, rows,
        at(rank) {
          const r = Math.max(lo, Math.min(hi, Math.round(rank)));
          let row = rows[0]; for (const x of rows) if (x.rank <= r) row = x;
          return { rank: r, battle: row.battle, max: row.max == null ? row.battle : row.max, mph: row.mph, mphX: row.mphMax, label: row.label };
        } };
    }
    let damage = null;
    if (rs.damage) {
      const dm = rs.damage, byId = Object.fromEntries(dm.statuses.map((s) => [s.id, s]));
      // Statuses in order of how bad they are: "ok" first, then the order they're listed in.
      const order = ['ok'].concat(dm.statuses.map((s) => s.id));
      damage = Object.assign({}, dm, {
        order, byId,
        label: (id) => id === 'ok' || !byId[id] ? 'Up and fighting' : byId[id].label,
        sev: (id) => id === 'ok' || !byId[id] ? 'ok' : byId[id].sev,
        rank: (id) => Math.max(0, order.indexOf(id)),
        // The status a hit with this many degrees of failure leaves you in (the worst chart row it reaches).
        statusFor(deg) { let s = 'ok'; for (const r of dm.chart) if (r.deg <= deg && r.status) s = r.status; return s; },
        resultFor(deg) { let res = ''; for (const r of dm.chart) if (r.deg <= deg) res = r.result; return res; },
      });
    }
    return { id: rs.id, name: rs.name, rs, EFFECTS, GENERAL_MODS, added, speed, damage, notes: rs.notes };
  }
  const effectDef = (rs) => (e) => ({
    id: e.id, name: e.name, type: e.type, action: e.action, range: e.range, dur: e.dur, cost: e.cost, page: null,
    resist: e.resist || null, desc: e.desc || 'A homebrew effect.', brewOnly: rs.name, impervious: e.impervious || undefined,
    ui: e.defenseChoice || e.impervious ? ['defense'] : [], brewNote: `Homebrew effect from “${rs.name}”.`,
  });

  // ------------------------------------------------------------ describe: a plain-language list of the changes
  function describe(raw) {
    const rs = normalize(raw), out = [];
    const eff = Object.fromEntries(D.EFFECTS.map((e) => [e.id, e])), mod = Object.fromEntries(D.GENERAL_MODS.map((m) => [m.id, m]));
    for (const [id, p] of Object.entries(rs.effects)) {
      const def = eff[id], bits = [];
      if (p.banned) bits.push('banned');
      if (p.cost != null) bits.push(`${p.cost} per rank (core ${def.cost})`);
      if (p.requiredFlaw) bits.push(p.requiredFlaw === 'limited' ? 'needs a Limited flaw that doesn’t lower the cost' : 'needs a flaw that doesn’t lower the cost');
      if (p.noAttacks) bits.push('no attacking while active');
      if (p.speedOffset) bits.push(`speed rank ${p.speedOffset > 0 ? '+' : ''}${p.speedOffset}`);
      for (const [oid, op] of Object.entries(p.options || {})) {
        const od = def.options.find((x) => x.id === oid);
        if (op.banned) bits.push(`${od.l} banned`);
        if (op.rankCost != null) bits.push(`${od.l} ${op.rankCost} per rank`);
      }
      if (p.note && !bits.length) bits.push('note');
      out.push(`${def.name}: ${bits.join(', ')}`);
    }
    for (const [id, p] of Object.entries(rs.modifiers)) {
      const bits = [];
      if (p.banned) bits.push('not allowed');
      if (p.desc) bits.push('reworded');
      if (p.max != null) bits.push(`up to ${p.max}`);
      if (p.opts) bits.push(`${p.opts.length} cost option${p.opts.length === 1 ? '' : 's'}`);
      if (p.note && !bits.length) bits.push('note');
      out.push(`${mod[id].name}: ${bits.join(', ')}`);
    }
    for (const e of rs.newEffects) out.push(`New effect: ${e.name} (${e.cost} per rank)`);
    if (rs.speed && rs.speed.rows.length) out.push(`Speed table: ${rs.speed.rows.length} ranks`);
    if (rs.damage) out.push(`Injury track: ${rs.damage.chart.length} chart rows`);
    if (rs.notes.length) out.push(`${rs.notes.length} rule note${rs.notes.length === 1 ? '' : 's'}`);
    return out;
  }

  return { FORMAT, accepts, blank, normalize, compile, describe, newId, EFFECT_TYPES, ACTIONS, RANGES, DURATIONS, SEVERITIES, MOVE_EFFECTS };
})();
if (typeof module !== 'undefined') module.exports = MMBREW;
