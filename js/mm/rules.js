// Rules engine: costs, derived traits, and power level checks.
/* eslint-disable */
var MMRULES = (function () {
  const D = (typeof MMDATA !== 'undefined') ? MMDATA : require('./data.js');
  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  const B = (typeof MMBREW !== 'undefined') ? MMBREW : require('./homebrew.js');
  // Homebrew rule sets (js/mm/homebrew.js) the person has loaded, compiled once each. A character names the one
  // it's built with (S.rules); without one, or when that set isn't loaded here, it uses the core rules.
  const BOOK_EFF = byId(D.EFFECTS), BOOK_GMOD = byId(D.GENERAL_MODS);
  let sets = {};           // id → compiled rule set
  let extraEff = {};       // effects added by any loaded set, so a sheet using them still costs out under other rules
  let EFF = BOOK_EFF, GMOD = BOOK_GMOD, brew = null, missing = null;
  let bookEff = BOOK_EFF;  // the core effects plus every loaded set's own effects
  function useRuleSets(list) {
    sets = {}; extraEff = {};
    for (const raw of list || []) {
      try { const c = B.compile(raw); sets[c.id] = c; for (const e of c.added) if (!BOOK_EFF[e.id] && !extraEff[e.id]) extraEff[e.id] = e; } catch (e) { console.error('Bad homebrew rules', e); }
    }
    bookEff = Object.assign({}, extraEff, BOOK_EFF);
    for (const c of Object.values(sets)) { c.EFF = Object.assign({}, extraEff, byId(c.EFFECTS)); c.GMOD = byId(c.GENERAL_MODS); }
  }
  const ruleSet = (id) => (id && sets[id]) || null;
  const ruleSets = () => Object.values(sets);
  // Pick the rules for this character (or a rule set id). Effects it uses that no loaded rule set knows get a
  // stand-in, so the sheet still opens and shows what's missing instead of breaking.
  function setRules(S) {
    const id = S && typeof S === 'object' ? S.rules : S;
    brew = ruleSet(id); missing = id && !brew ? id : null;
    EFF = brew ? brew.EFF : bookEff; GMOD = brew ? brew.GMOD : BOOK_GMOD;
    let own = false;
    for (const p of (S && typeof S === 'object' && S.powers) || []) for (const e of p.effects || []) {
      if (EFF[e.eff]) continue;
      if (!own) { EFF = Object.assign({}, EFF); own = true; }
      EFF[e.eff] = { id: e.eff, name: `Unknown effect (${e.eff})`, type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 1, page: null, unknown: true, ui: [],
        desc: 'This effect comes from homebrew rules that aren’t loaded here. Import those rules to see it properly; until then it’s costed at 1 point per rank.' };
    }
  }

  const ADV = byId(D.ADVANTAGES);
  const SKILL = byId(D.SKILLS);
  const RANGES = ['personal', 'close', 'ranged', 'perception'];
  const TOGGLE_DURS = ['sustained', 'continuous', 'concentration'];

  const int = (v) => { const n = parseInt(v, 10); return isNaN(n) ? 0 : n; };
  const moveOffset = (id) => (EFF[id] && EFF[id].speedOffset) || 0;
  const sign = (n) => (n >= 0 ? '+' : '') + n;

  // ------------------------------------------------------------ lookups
  function getMod(effId, modId) {
    const e = EFF[effId];
    return (e && e.mods && e.mods.find((m) => m.id === modId)) || GMOD[modId] || null;
  }
  // A modifier instance's definition. "custom-mod" is the player's own extra or flaw: its name, kind
  // (extra/flaw), pricing (per rank/flat) and cost live on the instance (m.label, m.ck, m.ct, m.cc).
  function modDef(effId, m) {
    if (m && m.id === 'custom-mod') {
      const flaw = m.ck === 'f', flat = m.ct === 'f', c = Math.max(0, int(m.cc == null ? 1 : m.cc));
      return { id: 'custom-mod', name: m.label || (flaw ? 'Custom flaw' : 'Custom extra'), k: flaw ? 'f' : 'e', t: flat ? 'f' : 'r', c: flaw ? -c : c, custom: true,
        desc: 'Your own modifier — describe what it does and agree the cost with your GM.' };
    }
    return getMod(effId, m && m.id);
  }
  function modOpt(def, m) { return def.opts ? def.opts[Math.min(int(m.opt), def.opts.length - 1)] : null; }
  function modCost(def, m) { const o = modOpt(def, m); return o ? o.c : def.c; }
  function modApps(def, m) { return def.max ? Math.max(1, int(m.n) || 1) : 1; }
  function hasMod(inst, id) { return (inst.mods || []).some((m) => m.id === id); }
  function findMod(inst, id) { return (inst.mods || []).find((m) => m.id === id); }
  function skillLabel(row) { return row.spec ? `${row.skill}: ${row.spec}` : row.skill; }

  function traitInfo(t) {
    if (!t) return null;
    const [kind, id] = [t.slice(0, t.indexOf(':')), t.slice(t.indexOf(':') + 1)];
    if (kind === 'ab') return { kind, id, cost: 2, label: (D.ABILITIES.find((a) => a.id === id) || {}).name || id };
    if (kind === 'def') return { kind, id, cost: 1, label: id };
    if (kind === 'skill') return { kind, id, cost: 0, label: id }; // 1 point per 2 ranks
    if (kind === 'adv') return { kind, id, cost: 1, label: (ADV[id] || {}).name || id };
    return null;
  }

  // ------------------------------------------------------------ effect parameters
  function effRank(inst) {
    const def = EFF[inst.eff];
    if (def && def.rankFrom === 'options') {
      return (inst.cfg && inst.cfg.options || []).reduce((t, o) => {
        const od = def.options.find((x) => x.id === o.id);
        return t + (od ? od.r : int(o.r)) * Math.max(1, int(o.n) || 1);
      }, 0);
    }
    return Math.max(0, int(inst.rank));
  }

  function baseCost(inst) {
    const def = EFF[inst.eff], cfg = inst.cfg || {};
    if (typeof def.cost === 'number') return def.cost;
    if (def.cost === 'trait') { const ti = traitInfo(cfg.trait); return ti ? ti.cost : 2; }
    if (def.cost === 'options') return (cfg.options || []).reduce((t, o) => t + ((def.options.find((x) => x.id === o.id) || {}).c || 0), 0);
    if (def.cost === 'tier') return def.tiers[Math.min(int(cfg.tier), def.tiers.length - 1)].c;
    if (def.cost === 'custom') return int(cfg.base);
    return 1;
  }

  function effDuration(inst) {
    let d = EFF[inst.eff].dur;
    for (const m of inst.mods || []) {
      const def = modDef(inst.eff, m); if (!def) continue;
      const o = modOpt(def, m);
      if (o && o.dur) d = o.dur; else if (def.dur) d = def.dur;
    }
    return d;
  }

  // A per-rank modifier on only some of the effect's ranks (p.187): those ranks have it, the rest don't.
  function partialRanks(inst, m, md) {
    const to = int(m.to);
    return md && md.t === 'r' && !md.whole && to > 0 && to < effRank(inst) ? to : 0;
  }
  // The Strength ranks a Strength-based Damage effect adds (`str` is the character's Strength; 0 for anything else).
  // A modifier on the Damage only helps the Strength ranks it's also bought for (p.153): a range modifier's
  // `m.str` is how many of them it covers, each costing like a rank of the effect.
  const strPart = (inst, str) => (inst.eff === 'damage' && (inst.cfg || {}).strength && str > 0 ? int(str) : 0);
  const strCover = (inst, m, md) => (md && md.t === 'r' && !md.whole && inst.eff === 'damage' && (inst.cfg || {}).strength ? Math.max(0, int(m.str)) : 0);
  // How many of the attack's ranks (the effect's, and Strength's when it's Strength-based) a modifier covers.
  const covered = (inst, m, md, str) => (partialRanks(inst, m, md) || effRank(inst)) + Math.min(strCover(inst, m, md), strPart(inst, str));
  // The effect's range at its full rank. A range modifier on only some ranks splits the effect in two (p.187):
  // Increased Range on 2 ranks of Damage 3 is Damage 3 close and Damage 2 at range, so its full-rank range is
  // still close; Reduced Range on 2 ranks is Damage 3 at the shorter range and Damage 1 at the normal one.
  // For Strength-based Damage the Strength ranks count too (`str`: the character's Strength). `all` counts
  // every range modifier as if it covered the whole effect.
  function effRange(inst, all, str) {
    const def = EFF[inst.eff];
    if (def.range === 'rank') return 'rank';
    let i = RANGES.indexOf(def.range);
    if (i === 0 && (hasMod(inst, 'attack') || hasMod(inst, 'affects-others') || (def.mods || []).some((x) => x.others && hasMod(inst, x.id)))) i = 1;
    if (i === 0) return 'personal';
    const total = effRank(inst) + strPart(inst, str);
    for (const m of inst.mods || []) {
      const md = modDef(inst.eff, m);
      if (md && md.rng && (all || md.rng < 0 || covered(inst, m, md, str) >= total)) i += md.rng * modApps(md, m);
    }
    return RANGES[Math.max(1, Math.min(3, i))];
  }
  // The other half of a split range: { range, rank } for how far the attack reaches, and at what rank (Strength
  // included when it's Strength-based and covered), or null.
  function rangeReach(inst, str) {
    const def = EFF[inst.eff];
    if (def.range === 'rank' || effRange(inst, false, str) === 'personal') return null;
    const total = effRank(inst) + strPart(inst, str);
    let i = RANGES.indexOf(effRange(inst, false, str)), rank = total, split = false;
    for (const m of inst.mods || []) {
      const md = modDef(inst.eff, m);
      if (!md || !md.rng) continue;
      const c = covered(inst, m, md, str);
      if (c >= total) continue;
      split = true;
      if (md.rng > 0) { i += md.rng * modApps(md, m); rank = Math.min(rank, c); }
      else { i -= md.rng * modApps(md, m); rank = Math.min(rank, total - c); }
    }
    const range = RANGES[Math.max(1, Math.min(3, i))];
    return split && range !== effRange(inst, false, str) && rank > 0 ? { range, rank } : null;
  }

  function effResist(inst) {
    const def = EFF[inst.eff], cfg = inst.cfg || {};
    let r = cfg.resist || def.resist || null;
    const atk = findMod(inst, 'attack'); if (atk) r = atk.text || 'Dodge';
    const alt = findMod(inst, 'alternate-resistance'); if (alt && alt.text) r = alt.text;
    return r;
  }

  function targetsOthers(inst) {
    const def = EFF[inst.eff];
    return (!!def.resist && def.range !== 'personal') || hasMod(inst, 'attack');
  }
  function isArea(inst) { return hasMod(inst, 'area'); }
  function needsAttackCheck(inst) {
    const r = effRange(inst);
    return targetsOthers(inst) && (r === 'close' || r === 'ranged') && !isArea(inst);
  }
  function isToggleable(inst) { return TOGGLE_DURS.includes(effDuration(inst)); }

  const STAT_EFFECTS = ['enhanced-trait', 'protection', 'growth', 'shrinking', 'elongation'];
  // An effect a rule set says you can't attack while using matters for limit checks too.
  function affectsStats(inst) { return STAT_EFFECTS.includes(inst.eff) || !!(EFF[inst.eff] && EFF[inst.eff].noAttacks); }

  // ------------------------------------------------------------ costs
  function costRatio(c) { return c >= 1 ? `${c}/rank` : `1 per ${2 - c} ranks`; }

  // Base cost of the k-th rank. Homebrew can give some options of an option-built effect (Movement, Senses…) their
  // own cost per rank: those ranks are counted first, cheapest first, and the rest cost the effect's base.
  function baseAt(inst) {
    const def = EFF[inst.eff], base = baseCost(inst);
    if (def.rankFrom === 'options' && (def.options || []).some((o) => o.rankCost != null)) {
      const steps = [];
      for (const o of (inst.cfg || {}).options || []) {
        const od = def.options.find((x) => x.id === o.id);
        if (od && od.rankCost != null) steps.push([od.rankCost, od.r * Math.max(1, int(o.n) || 1)]);
      }
      steps.sort((a, b) => a[0] - b[0]);
      const at = (k) => { for (const [c, n] of steps) { if (k <= n) return c; k -= n; } return base; };
      // (the ranks where the cost can change: just past each option's own ranks)
      let k = 1; at.cuts = steps.map(([, n]) => (k += n));
      return at;
    }
    const flatAt = () => base; flatAt.cuts = [];
    return flatAt;
  }
  // Homebrew can require a flaw that doesn't reduce the cost (a Limited flaw, or any flaw).
  function freeFlawIndex(inst) {
    const def = EFF[inst.eff];
    if (!def || !def.requiredFlaw) return -1;
    return (inst.mods || []).findIndex((m) => { const md = modDef(inst.eff, m); return md && md.k === 'f' && (def.requiredFlaw === 'any' || m.id === def.requiredFlaw); });
  }

  function effectCost(inst) {
    const R = effRank(inst), base = baseCost(inst), bAt = baseAt(inst);
    const perRank = [], flat = [];
    const free = freeFlawIndex(inst);
    for (const [mi, m] of (inst.mods || []).entries()) {
      const def = modDef(inst.eff, m); if (!def) continue;
      const c = modCost(def, m) * (modApps(def, m) - (mi === free ? 1 : 0));
      if (def.t === 'r') perRank.push({ c, to: m.to && !def.whole ? int(m.to) : null }); else flat.push(c); // whole: never partial
      if (strCover(inst, m, def)) flat.push(c * strCover(inst, m, def));   // (the Strength ranks it's bought for, p.153)
    }
    if (EFF[inst.eff].cost === 'custom') flat.push(int((inst.cfg || {}).flat));
    let cost = 0;
    const cAt = (k) => bAt(k) + perRank.reduce((t, p) => t + (p.to == null || k <= p.to ? p.c : 0), 0);
    // The cost per rank only changes where a partial modifier stops (rank `to` + 1) or a homebrew option's own
    // ranks run out (bAt.cuts), so the ranks are counted in runs between those points rather than one by one
    // (a rank in the millions would otherwise take millions of steps). Runs at the same cost are counted
    // together, so "1 per 2 ranks" rounds up once over the whole run.
    const cuts = [...new Set([R + 1].concat(perRank.filter((p) => p.to != null && p.to >= 1 && p.to < R).map((p) => p.to + 1), (bAt.cuts || []).filter((k) => k > 1 && k <= R)))].sort((a, b) => a - b);
    let i = 1, runC = null, runN = 0;
    const flush = () => { if (runN) cost += runC >= 1 ? runC * runN : Math.ceil(runN / (2 - runC)); runN = 0; };
    for (const end of cuts) {
      if (end <= i) continue;
      const c = cAt(i);
      if (c !== runC) { flush(); runC = c; }
      runN += end - i; i = end;
    }
    flush();
    const flatTotal = flat.reduce((a, b) => a + b, 0);
    let total = R > 0 ? cost + flatTotal : 0;
    if (R > 0 && total < 1) total = 1;
    const full = cAt(1);
    const partial = perRank.some((p) => p.to != null && p.to < R) || (R > 1 && bAt(1) !== bAt(R));
    return { total, rank: R, perRankCost: full, ratio: costRatio(full) + (partial ? '*' : ''), flat: flatTotal, base, freeMod: free };
  }

  // ------------------------------------------------------------ arrays (p.188–189)
  // A power's effects either all work together, or sit in one of the power's arrays. An array is a list
  // of modes, one in use at a time: the first is the primary, the rest are Alternate Effects. A mode can
  // hold several effects that work together, and an alternate's effects together may be worth no more
  // than the primary's. Each alternate costs 1 point (2 in a dynamic array, whose primary costs 1 more).
  //   power.arrays: [{ uid, dynamic, active: mode uid | null, modes: [{ uid, name }] }]
  //   effect.mode:  the uid of the mode it belongs to (none: it works alongside everything else)
  // Returns { arr, mode, index } for an effect in an array, or null.
  function arrayOf(power, e) {
    if (!e.mode || !power.arrays) return null;
    for (const arr of power.arrays) {
      const index = arr.modes.findIndex((m) => m.uid === e.mode);
      if (index >= 0) return { arr, mode: arr.modes[index], index };
    }
    return null;
  }
  const modeEffects = (power, mode) => power.effects.filter((e) => e.mode === mode.uid);
  const activeMode = (arr) => (arr.active && arr.modes.find((m) => m.uid === arr.active)) || arr.modes[0];
  // A mode's own name, or the names of what's in it.
  function modeLabel(power, mode) {
    if (mode.name) return mode.name;
    const fx = modeEffects(power, mode);
    return fx.length ? fx.map((e) => e.label || (EFF[e.eff] ? EFF[e.eff].name : e.eff)).join(' + ') : 'Unnamed Alternate Power';
  }
  // Saves from before multi-effect modes: an alternate pointed at its primary with effect.alt, and the
  // primary held the array's active choice and Dynamic flag. Safe to run on new saves (does nothing).
  function migratePower(p) {
    const uid = () => 'm' + Math.random().toString(36).slice(2, 10);
    p.effects = p.effects || [];
    p.arrays = Array.isArray(p.arrays) ? p.arrays : [];
    const prims = p.effects.filter((e) => !e.alt && p.effects.some((x) => x !== e && x.alt === e.uid));
    for (const pe of prims) {
      const arr = { uid: uid(), dynamic: !!pe.dynamic, active: null, modes: [] };
      for (const e of [pe].concat(p.effects.filter((x) => x !== pe && x.alt === pe.uid))) {
        const m = { uid: uid(), name: '' };
        arr.modes.push(m); e.mode = m.uid;
        if (pe.active === e.uid && e !== pe) arr.active = m.uid;
      }
      p.arrays.push(arr);
    }
    for (const e of p.effects) { delete e.alt; delete e.active; delete e.dynamic; }
    // An effect whose mode has gone works alongside the rest again.
    for (const e of p.effects) if (e.mode && !arrayOf(p, e)) delete e.mode;
    return p;
  }

  // ------------------------------------------------------------ equipment (Gadgets & Gear, p.212–229)
  // Equipment is bought with equipment points (5 per rank of the Equipment advantage), not character points.
  // An item of equipment is a power marked `equip`; a vehicle or a headquarters is one with a `vehicle` or `hq`
  // block of traits as well. Their effects are the item's own (a vehicle's speed and guns), so they don't count
  // as the hero's: own(p) is false for them.
  const own = (p) => !p.vehicle && !p.hq;
  const VEHICLE_SIZES = [
    { id: 'M', name: 'Medium', cost: 0, str: 0, tough: 5, def: 0, eg: 'motorcycle' }, { id: 'L', name: 'Large', cost: 1, str: 4, tough: 7, def: -1, eg: 'car, small truck' },
    { id: 'H', name: 'Huge', cost: 2, str: 8, tough: 9, def: -2, eg: 'limo, SUV, tank' }, { id: 'G', name: 'Gargantuan', cost: 3, str: 12, tough: 11, def: -4, eg: 'semi, yacht, private jet' },
    { id: 'C', name: 'Colossal', cost: 4, str: 16, tough: 13, def: -8, eg: 'passenger jet' }, { id: 'A', name: 'Awesome', cost: 5, str: 20, tough: 15, def: -12, eg: 'space transport' }];
  const VEHICLE_FEATURES = ['Alarm', 'Caltrops', 'Hidden Compartments', 'Navigation System', 'Oil Slick', 'Remote Control'];
  const HQ_SIZES = [
    { id: 'Miniscule', cost: -4, eg: 'room' }, { id: 'Fine', cost: -3, eg: 'loft' }, { id: 'Diminutive', cost: -2, eg: 'apartment' }, { id: 'Tiny', cost: -1, eg: 'townhouse' },
    { id: 'Small', cost: 0, eg: 'house' }, { id: 'Medium', cost: 1, eg: 'warehouse' }, { id: 'Large', cost: 2, eg: 'mansion, cave complex' }, { id: 'Huge', cost: 3, eg: 'castle' },
    { id: 'Gargantuan', cost: 4, eg: 'skyscraper' }, { id: 'Colossal', cost: 5, eg: 'city block, private estate' }, { id: 'Awesome', cost: 6, eg: 'small town, sprawling installation' }];
  const HQ_FEATURES = ['Combat Simulator', 'Communications', 'Computer', 'Concealed', 'Deathtraps', 'Defense System', 'Dimensional Portal', 'Dock', 'Dual Size',
    'Fire Prevention System', 'Garage', 'Grounds', 'Gym', 'Hangar', 'Holding Cells', 'Infirmary', 'Isolated', 'Laboratory', 'Library', 'Living Space', 'Personnel',
    'Power System', 'Sealed', 'Security System', 'Self-Repairing', 'Workshop'];
  const vSize = (v) => VEHICLE_SIZES.find((x) => x.id === (v && v.size)) || VEHICLE_SIZES[0];
  const hSize = (q) => HQ_SIZES.find((x) => x.id === (q && q.size)) || HQ_SIZES[4];
  // What a vehicle's own traits cost (its speed, weapons and other effects are costed like powers, on top):
  // size, Strength and Toughness above its size's base, Defense penalty bought off, and features.
  function vehicleTraits(v) {
    const z = vSize(v), str = Math.max(0, int(v.str) - z.str), tough = Math.max(0, int(v.tough) - z.tough);
    const def = Math.min(Math.max(0, int(v.def)), -z.def), feats = (v.features || []).filter(Boolean).length;
    return { size: z.cost, str, tough, def, feats, total: z.cost + str + tough + def + feats, base: z };
  }
  // A headquarters: size (Small costs 0, smaller gives points back), +2 Toughness over 6 per point, and 1 point
  // per feature (an effect given to the headquarters is a feature too).
  function hqTraits(q, effects) {
    const z = hSize(q), tough = Math.ceil(Math.max(0, int(q.tough) - 6) / 2), feats = (q.features || []).filter(Boolean).length + (effects || 0);
    return { size: z.cost, tough, feats, total: Math.max(0, z.cost + tough + feats), base: z };
  }
  function equipmentPoints(S) {
    const have = (S.advantages || []).filter((a) => a.id === 'equipment').reduce((t, a) => t + 5 * Math.max(1, int(a.ranks)), 0);
    const used = S.powers.filter((p) => p.equip).reduce((t, p) => t + powerCost(p).total, 0);
    return { have, used, left: have - used };
  }

  function powerCost(power) {
    if (power.hq) {   // (its effects are features, a point each, whatever they'd cost as powers)
      const q = hqTraits(power.hq, power.effects.length), effects = {};
      for (const e of power.effects) effects[e.uid] = effectCost(e);
      // (an array's no use there, as each effect's a point anyway, but if there is one, its modes still need to be here)
      const modes = {};
      for (const arr of power.arrays || []) arr.modes.forEach((m, i) => { modes[m.uid] = { worth: modeEffects(power, m).reduce((t, e) => t + effects[e.uid].total, 0), cost: 0, primary: i === 0 }; });
      return { total: q.total, subtotal: q.total, removable: 0, activation: 0, effects, modes, hq: q };
    }
    const effects = {}, modes = {};
    let subtotal = power.vehicle ? vehicleTraits(power.vehicle).total : 0;
    for (const e of power.effects) {
      const c = effectCost(e); effects[e.uid] = c;
      if (!arrayOf(power, e)) subtotal += c.total;
    }
    for (const arr of power.arrays || []) {
      arr.modes.forEach((m, i) => {
        const fx = modeEffects(power, m);
        const worth = fx.reduce((t, e) => t + effects[e.uid].total, 0);
        const cost = i === 0 ? worth + (arr.dynamic ? 1 : 0) : fx.length ? (arr.dynamic ? 2 : 1) : 0;
        modes[m.uid] = { worth, cost, primary: i === 0 };
        subtotal += cost;
      });
    }
    let removable = 0;
    if (int(power.removable) > 0 && subtotal > 0) {
      removable = Math.ceil(subtotal / 5) * int(power.removable) - (power.indestructible ? 1 : 0);
      removable = Math.max(0, removable);
    }
    const activation = int(power.activation);
    let total = subtotal - removable - activation;
    if (subtotal > 0 && total < 1) total = 1;
    return { total, subtotal, removable, activation, effects, modes };
  }

  function totals(S) {
    setRules(S);
    const ab = D.ABILITIES.reduce((t, a) => t + (S.absent && S.absent[a.id] ? -10 : 2 * int(S.abilities[a.id])), 0);
    const def = D.DEFENSES.reduce((t, d) => t + (d.buy ? int(S.defenses[d.id]) : 0), 0);
    const skRanks = S.skills.reduce((t, s) => t + int(s.ranks), 0);
    const sk = Math.ceil(skRanks / 2);
    const adv = S.advantages.reduce((t, a) => t + (ADV[a.id] && ADV[a.id].ranked ? Math.max(1, int(a.ranks)) : 1), 0);
    const pw = S.powers.reduce((t, p) => t + (p.equip ? 0 : powerCost(p).total), 0);   // (equipment is paid in equipment points)
    return { ab, def, sk, skRanks, adv, pw, total: ab + def + sk + adv + pw, ep: equipmentPoints(S) };
  }

  // ------------------------------------------------------------ activity (UI state)
  function uiActive(power, inst) {
    if (int(power.activation) > 0 && power.on === false) return false;
    const am = arrayOf(power, inst);
    if (am && activeMode(am.arr) !== am.mode) return false;
    if (isToggleable(inst) && inst.on === false) return false;
    return true;
  }

  // ------------------------------------------------------------ derived traits
  function derive(S, isActive) {
    setRules(S);
    isActive = isActive || uiActive;
    const stat = {}; // key -> { v, src: [label, value][] }
    const add = (k, v, label) => { if (!v) return; (stat[k] = stat[k] || { v: 0, src: [] }); stat[k].v += v; stat[k].src.push([label, v]); };
    const sv = (k) => (stat[k] ? stat[k].v : 0);
    const absent = S.absent || {};
    const moves = [], notes = [];
    let noAttack = null;   // an active effect you can't attack while using (homebrew)

    // advantage ranks (sheet + Enhanced advantages)
    const advR = {};
    for (const a of S.advantages) {
      const d = ADV[a.id]; if (!d) continue;
      advR[a.id] = (advR[a.id] || 0) + (d.ranked ? Math.max(1, int(a.ranks)) : 1);
    }

    for (const p of S.powers.filter(own)) {
      for (const e of p.effects) {
        if (!isActive(p, e)) continue;
        const r = effRank(e), cfg = e.cfg || {};
        const label = p.effects.length > 1 ? `${p.name || 'Power'} (${EFF[e.eff].name})` : (p.name || EFF[e.eff].name);
        if (EFF[e.eff].noAttacks) noAttack = noAttack || label;
        switch (e.eff) {
          case 'enhanced-trait': {
            const ti = traitInfo(cfg.trait); if (!ti) break;
            // Ranks under a Limited flaw only work in that one circumstance, so they don't raise the trait for
            // everything else: Enhanced Strength "Limited to Lifting" (the book's Paragon, Powerhouse, Warrior)
            // adds to lifting only, not to damage, Athletics or the PL limits. (Limited on only some ranks: those.)
            const lim = (e.mods || []).find((m) => m.id === 'limited');
            const limR = lim ? Math.min(r, lim.to ? int(lim.to) : r) : 0;
            if (limR && ti.kind === 'ab' && ti.id === 'STR' && /lift/i.test(lim.text || '')) add('lift', limR, label);
            if (ti.kind === 'adv') advR[ti.id] = (advR[ti.id] || 0) + r - limR; // grants applied below
            add(cfg.trait, r - limR, label);
            break;
          }
          case 'protection': add('def:Toughness', r, label); break;
          case 'growth':
            add('ab:STR', r, label);
            if (absent.STA) add('def:Toughness', r, label); else add('ab:STA', r, label);
            add('skill:Intimidation', Math.floor(r / 2), label);
            add('skill:Stealth', -r, label);
            add('def:Dodge', -Math.ceil(r / 2), label); add('def:Parry', -Math.ceil(r / 2), label);
            add('size', Math.floor(r / 4), label); add('speed', Math.floor(r / 8), label);
            break;
          case 'shrinking': {
            const sz = Math.floor(r / 4);
            add('size', -sz, label);
            if (!hasMod(e, 'normal-str')) {
              add('ab:STR', -sz, label); add('speed', -Math.floor(sz / 2), label);
              add('skill:Intimidation', -Math.floor(r / 2), label);
            }
            add('def:Dodge', Math.floor(r / 2), label); add('def:Parry', Math.floor(r / 2), label);
            add('skill:Stealth', r, label);
            break;
          }
          case 'speed': moves.push({ mode: 'Ground', rank: r + moveOffset('speed'), src: label, speed: true }); break;
          case 'flight': moves.push({ mode: 'Flight', rank: r + moveOffset('flight'), src: label, speed: true }); break;
          case 'swimming': moves.push({ mode: 'Swimming', rank: r - 2 + moveOffset('swimming'), src: label, speed: true }); break;
          case 'burrowing': moves.push({ mode: 'Burrowing', rank: r - 5 + moveOffset('burrowing'), src: label, speed: true }); break;
          case 'leaping': moves.push({ mode: 'Leaping', rank: r - 2 + moveOffset('leaping'), src: label, distance: true }); break;
          case 'teleport': moves.push({ mode: 'Teleport', rank: r + moveOffset('teleport'), src: label, distance: true }); break;
          case 'elongation': add('grab', r, label); break;
          case 'power-lifting': add('lift', r, label); break;
          case 'quickness': add('quickness', r, label); break;
        }
      }
    }

    // advantage grants
    for (const id in advR) {
      const d = ADV[id]; if (!d || !d.grants) continue;
      for (const g in d.grants) {
        const key = g === 'toughness' ? 'def:Toughness' : g;
        add(key, d.grants[g] * advR[id], `${d.name} ${d.ranked ? advR[id] : ''}`.trim());
      }
    }

    // abilities
    const ab = {}, abSrc = {};
    for (const a of D.ABILITIES) {
      if (absent[a.id]) { ab[a.id] = null; continue; }
      ab[a.id] = int(S.abilities[a.id]) + sv('ab:' + a.id);
      abSrc[a.id] = [['Purchased', int(S.abilities[a.id])]].concat(stat['ab:' + a.id] ? stat['ab:' + a.id].src : []);
    }

    // defenses
    const defs = {}, defSrc = {};
    for (const d of D.DEFENSES) {
      let base = ab[d.ab];
      let missing = base == null;
      if (d.id === 'Toughness') { missing = false; base = base == null ? 0 : base; }
      if (d.id === 'Will' && (absent.INT || absent.PRE || absent.AWE)) missing = true;
      if (missing) { defs[d.id] = null; defSrc[d.id] = []; continue; }
      const bought = d.buy ? int(S.defenses[d.id]) : 0;
      defs[d.id] = base + bought + sv('def:' + d.id);
      defSrc[d.id] = [[d.ab, base]].concat(bought ? [['Bought', bought]] : [], stat['def:' + d.id] ? stat['def:' + d.id].src : []);
    }

    // skills
    const skills = [];
    const rowFor = (label) => S.skills.find((r) => skillLabel(r) === label);
    for (const row of S.skills) {
      const sd = SKILL[row.skill]; if (!sd) continue;
      const label = skillLabel(row);
      const abv = ab[sd.ab];
      const bonus = sv('skill:' + label);
      skills.push({ label, ab: sd.ab, ranks: int(row.ranks), bonus, total: (abv == null ? 0 : abv) + int(row.ranks) + bonus,
        src: [[sd.ab, abv == null ? 0 : abv], ['Ranks', int(row.ranks)]].concat(stat['skill:' + label] ? stat['skill:' + label].src : []) });
    }
    // untrained skills (no row) still count toward the PL skill limit
    const untrained = [];
    for (const sd of D.SKILLS) {
      if (S.skills.some((r) => r.skill === sd.id)) continue;
      const abv = ab[sd.ab];
      untrained.push({ label: sd.id, ab: sd.ab, ranks: 0, bonus: sv('skill:' + sd.id), total: (abv == null ? 0 : abv) + sv('skill:' + sd.id), untrained: true,
        src: [[sd.ab, abv == null ? 0 : abv]].concat(stat['skill:' + sd.id] ? stat['skill:' + sd.id].src : []) });
    }
    const skillAttackBonus = (label) => { const r = label && rowFor(label); return r ? int(r.ranks) + sv('skill:' + label) : 0; };

    const closeAttack = sv('closeAttack'), rangedAttack = sv('rangedAttack');
    const initiative = (ab.AGL == null ? 0 : ab.AGL) + sv('initiative');

    // attacks
    const attacks = [];
    if (ab.FGT != null && ab.STR != null) {
      const sk = skillAttackBonus('Close Combat: Unarmed');
      attacks.push({ key: 'unarmed', name: 'Unarmed', range: 'close', check: true,
        attack: ab.FGT + closeAttack + sk, rank: ab.STR, resist: 'Toughness', dc: 15 + ab.STR, effect: 'Damage',
        atkSrc: [['FGT', ab.FGT]].concat(closeAttack ? [['Close Attack', closeAttack]] : [], sk ? [['Close Combat: Unarmed', sk]] : []),
        rankSrc: abSrc.STR.length > 1 ? abSrc.STR.map(([l, v]) => [l === 'Purchased' ? 'STR (purchased)' : l, v]) : [['STR', ab.STR]] });
    }
    for (const p of S.powers.filter(own)) {
      for (const e of p.effects) {
        if (!isActive(p, e) || !targetsOthers(e)) continue;
        const def = EFF[e.eff], cfg = e.cfg || {};
        // (an effect whose range is split, p.187, is two attacks: its full rank, and its lower rank further away)
        const atkFor = (range) => {
          let attack = null, atkSrc = [];
          if (targetsOthers(e) && (range === 'close' || range === 'ranged') && !isArea(e)) {
            const close = range === 'close';
            const abv = close ? ab.FGT : ab.DEX;
            const advB = close ? closeAttack : rangedAttack;
            const sk = skillAttackBonus(cfg.skill);
            let acc = 0;
            for (const m of e.mods || []) { const md = modDef(e.eff, m); if (md && md.acc) acc += md.acc * modApps(md, m); }
            if (abv != null) {
              attack = abv + advB + sk + acc;
              atkSrc = [[close ? 'FGT' : 'DEX', abv]].concat(advB ? [[close ? 'Close Attack' : 'Ranged Attack', advB]] : [], sk ? [[cfg.skill, sk]] : [], acc ? [['Accurate/Inaccurate', acc]] : []);
            }
          }
          return { attack, atkSrc, check: targetsOthers(e) && (range === 'close' || range === 'ranged') && !isArea(e) };
        };
        const resist = effResist(e);
        const str = e.eff === 'damage' && cfg.strength && ab.STR != null ? ab.STR : 0;
        // (rank: the attack's whole rank, Strength included; at a split range only the ranks that reach count)
        const add = (key, range, rank, part) => {
          const { attack, atkSrc, check } = atkFor(range);
          const own = Math.min(effRank(e), rank - (str > 0 ? Math.max(0, rank - effRank(e)) : 0)), fromStr = rank - own;
          let rankSrc = [[def.name, own]];
          if (e.eff === 'damage' && cfg.strength && ab.STR != null && (fromStr || !part)) rankSrc = rankSrc.concat([['Strength', part ? fromStr : ab.STR]]);
          attacks.push({ key, uid: e.uid, power: p.uid, name: (p.name || def.name) + (part ? ` (${range === 'perception' ? 'perception range' : range})` : ''), effect: def.name, range, check, area: isArea(e), part,
            attack, rank, resist, dc: def.dc != null ? def.dc + rank : (hasMod(e, 'attack') ? 10 + rank : null), atkSrc, rankSrc });
        };
        add(e.uid, effRange(e, false, str), effRank(e) + (e.eff === 'damage' && cfg.strength && ab.STR != null ? ab.STR : 0), null);
        const reach = rangeReach(e, str);
        if (reach) add(e.uid + ':reach', reach.range, reach.rank, 'reach');
      }
    }

    // Grab (p.248): a close attack check (Close Combat: Unarmed doesn't apply to grabs, p.117), then the
    // target resists your Strength — or Dexterity with Grabbing Finesse — plus grab bonuses such as
    // Elongation (+1 per rank, "limited by PL", p.158). Treated as an attack + effect pair.
    const finesse = !!advR['grabbing-finesse'];
    const grabAb = finesse ? ab.DEX : ab.STR;
    // A Close Combat: Grab specialty trains the grab attack itself.
    const grabBonus = sv('grab'), grabSk = skillAttackBonus('Close Combat: Grab');
    if ((grabBonus || finesse || rowFor('Close Combat: Grab')) && ab.FGT != null && grabAb != null) {
      attacks.push({ key: 'grab', name: 'Grab', effect: 'Grab', range: 'close', check: true,
        attack: ab.FGT + closeAttack + grabSk, rank: grabAb + grabBonus, resist: 'Strength or Dodge', dc: 10 + grabAb + grabBonus,
        atkSrc: [['FGT', ab.FGT]].concat(closeAttack ? [['Close Attack', closeAttack]] : [], grabSk ? [['Close Combat: Grab', grabSk]] : []),
        rankSrc: [[finesse ? 'DEX (Grabbing Finesse)' : 'STR', grabAb]].concat(stat.grab ? stat.grab.src : []) });
    }

    // Deflect (p.157): its rank replaces an active defense, and "Deflect modifiers are limited by power
    // level". We hold it to the same cap as Dodge/Parry: Deflect (+2 per Accurate rank) + Toughness ≤ 2 × PL.
    const deflects = [];
    for (const p of S.powers.filter(own)) {
      for (const e of p.effects) {
        if (e.eff !== 'deflect' || !isActive(p, e)) continue;
        let acc = 0;
        for (const m of e.mods || []) { const md = modDef(e.eff, m); if (md && md.acc) acc += md.acc * modApps(md, m); }
        deflects.push({ uid: e.uid, name: p.name || 'Deflect', value: effRank(e) + acc, src: [['Deflect', effRank(e)]].concat(acc ? [['Accurate', acc]] : []) });
      }
    }

    // movement summary
    const speedBonus = sv('speed');
    const speedTable = brew && brew.speed;
    if (!moves.some((m) => m.mode === 'Ground') && (speedBonus || speedTable)) moves.unshift({ mode: 'Ground', rank: 0, src: 'base speed', speed: true });
    for (const m of moves) if (m.mode === 'Ground' && speedBonus) { m.rank += speedBonus; m.src += ` ${sign(speedBonus)} size`; }
    if (speedTable) for (const m of moves) if (m.speed) m.table = speedTable.at(m.rank);

    // Homebrew: no attacking while some effect is active
    if (noAttack) for (const a of attacks) a.blocked = noAttack;

    // Homebrew Impervious-style effects: damage of this rank or less doesn't affect the chosen defense
    const imperv = {};
    for (const p of S.powers.filter(own)) for (const e of p.effects) {
      if (!EFF[e.eff] || !EFF[e.eff].impervious || !isActive(p, e)) continue;
      const k = (e.cfg && e.cfg.defense) || 'Toughness';
      imperv[k] = Math.max(imperv[k] || 0, effRank(e));
    }

    return { ab, abSrc, defs, defSrc, skills, untrained, initiative, initSrc: [['AGL', ab.AGL == null ? 0 : ab.AGL]].concat(stat.initiative ? stat.initiative.src : []),
      attacks, deflects, imperv, closeAttack, rangedAttack, moves, size: -2 + sv('size'), grab: grabBonus, lift: sv('lift'), quickness: sv('quickness'), advR, stat };
  }

  // ------------------------------------------------------------ power level limits
  function violations(S, d) {
    const pl = int(S.pl), out = [];
    const v = (x) => (x == null ? 0 : x);
    const pair = (a, b) => {
      const t = v(d.defs[a]) + v(d.defs[b]);
      out.push({ key: `${a}+${b}`, group: 'defense', label: `${a} + ${b}`, value: t, max: 2 * pl,
        detail: `${a} ${v(d.defs[a])} + ${b} ${v(d.defs[b])} = ${t}`, limitText: `2 × PL = ${2 * pl}`,
        parts: [{ label: a, value: v(d.defs[a]), src: d.defSrc[a] || [] }, { label: b, value: v(d.defs[b]), src: d.defSrc[b] || [] }] });
    };
    pair('Parry', 'Toughness'); pair('Dodge', 'Toughness'); pair('Fortitude', 'Will');
    for (const s of d.skills.concat(d.untrained)) {
      out.push({ key: 'skill:' + s.label, group: 'skill', label: s.label + (s.untrained ? ' (untrained)' : ''), value: s.total, max: pl + 10,
        detail: `${s.label} ${sign(s.total)}`, limitText: `PL + 10 = ${pl + 10}`, parts: [{ src: s.src || [] }] });
    }
    for (const a of d.attacks) {
      if (a.blocked) continue;
      if (a.check) {
        if (a.attack == null) continue;
        out.push({ key: 'atk:' + a.key, group: 'attack', label: a.name, value: a.attack + a.rank, max: 2 * pl, attackUid: a.uid,
          detail: `attack ${sign(a.attack)} + ${a.effect} ${a.rank} = ${a.attack + a.rank}`, limitText: `2 × PL = ${2 * pl}`,
          parts: [{ label: 'Attack', value: sign(a.attack), src: a.atkSrc || [] }, { label: a.effect, value: a.rank, src: a.rankSrc || [] }] });
      } else {
        out.push({ key: 'atk:' + a.key, group: 'attack', label: a.name, value: a.rank, max: pl, attackUid: a.uid,
          detail: `${a.effect} rank ${a.rank} (${a.area ? 'area' : 'perception'} — no attack check)`, limitText: `PL = ${pl}`,
          parts: [{ label: a.effect, value: a.rank, src: a.rankSrc || [] }] });
      }
    }
    for (const df of d.deflects || []) {
      const t = v(d.defs.Toughness);
      out.push({ key: 'deflect:' + df.uid, group: 'defense', label: `${df.name} (Deflect) + Toughness`, value: df.value + t, max: 2 * pl,
        detail: `Deflect ${df.value} + Toughness ${t} = ${df.value + t}`, limitText: `2 × PL = ${2 * pl}, as for Dodge/Parry`,
        parts: [{ label: 'Deflect', value: df.value, src: df.src || [] }, { label: 'Toughness', value: t, src: d.defSrc.Toughness || [] }] });
    }
    return out;
  }

  // Build the switchable pieces of the sheet: toggles (on/off) and arrays (one member at a time).
  function switches(S) {
    const toggles = [], arrays = [];
    for (const p of S.powers.filter(own)) {
      const act = int(p.activation) > 0;
      if (act) toggles.push({ id: 'pw:' + p.uid, label: p.name || 'Power', power: p.uid, all: true });
      for (const arr of p.arrays || []) {
        const ms = arr.modes.map((m) => ({ m, fx: modeEffects(p, m) })).filter((x) => x.fx.length);
        if (ms.some((x) => x.fx.some((e) => affectsStats(e) || targetsOthers(e))))
          arrays.push({ id: 'ar:' + arr.uid, power: p.uid, members: ms.map(({ m, fx }) => ({ uid: m.uid, effects: fx.map((e) => e.uid), label: (p.name || 'Power') + ' → ' + modeLabel(p, m) })) });
      }
      for (const e of p.effects) {
        if (!arrayOf(p, e) && !act && isToggleable(e) && affectsStats(e)) {
          toggles.push({ id: 'ef:' + e.uid, label: p.effects.length > 1 ? `${p.name || 'Power'} (${e.label || EFF[e.eff].name})` : (p.name || EFF[e.eff].name), effect: e.uid });
        }
      }
    }
    return { toggles, arrays };
  }

  function scenarioActive(S, sc, sw) {
    const onT = new Set(sc.toggles), choice = sc.arrays; // arrays: id -> uid|null
    const arrIds = new Set(sw.arrays.map((a) => a.id));
    return (p, e) => {
      if (int(p.activation) > 0 && !onT.has('pw:' + p.uid)) return false;
      const am = arrayOf(p, e);
      if (am) {
        if (!arrIds.has('ar:' + am.arr.uid)) return true; // irrelevant array
        return choice['ar:' + am.arr.uid] === am.mode.uid;
      }
      if (sw.toggles.some((t) => t.id === 'ef:' + e.uid)) return onT.has('ef:' + e.uid);
      return true;
    };
  }

  function* enumerate(sw) {
    const T = sw.toggles, A = sw.arrays;
    const size = Math.pow(2, T.length) * A.reduce((t, a) => t * (a.members.length + 1), 1);
    if (size <= 4096) {
      const rec = function* (ti, ai, toggles, arrays) {
        if (ti < T.length) {
          yield* rec(ti + 1, ai, toggles, arrays);
          yield* rec(ti + 1, ai, toggles.concat(T[ti].id), arrays);
        } else if (ai < A.length) {
          for (const choice of [null].concat(A[ai].members.map((m) => m.uid)))
            yield* rec(ti, ai + 1, toggles, Object.assign({}, arrays, { [A[ai].id]: choice }));
        } else yield { toggles, arrays };
      };
      yield* rec(0, 0, [], {});
    } else {
      // too many combinations: everything off, everything on (per array member), and each switch alone
      const allT = T.map((t) => t.id);
      yield { toggles: [], arrays: {} };
      for (const t of allT) yield { toggles: [t], arrays: {} };
      const maxLen = Math.max(1, ...A.map((a) => a.members.length));
      for (let i = 0; i < maxLen; i++) {
        const arrays = {}; A.forEach((a) => { arrays[a.id] = a.members[Math.min(i, a.members.length - 1)].uid; });
        yield { toggles: allT, arrays };
      }
      for (const a of A) for (const mbr of a.members) yield { toggles: [], arrays: { [a.id]: mbr.uid } };
    }
  }

  // Checks every combination of on/off powers and array choices, reporting each limit that can be
  // broken along with the smallest set of active powers that breaks it.
  function checkLimits(S) {
    setRules(S);
    const sw = switches(S);
    const found = {};
    let count = 0;
    for (const sc of enumerate(sw)) {
      count++;
      const d = derive(S, scenarioActive(S, sc, sw));
      for (const v of violations(S, d)) {
        if (v.value <= v.max) continue;
        const parts = sc.toggles.map((id) => sw.toggles.find((t) => t.id === id).label);
        for (const aid in sc.arrays) {
          const uid = sc.arrays[aid]; if (!uid) continue;
          const mbr = sw.arrays.find((x) => x.id === aid).members.find((mm) => mm.uid === uid);
          if (mbr.effects.includes(v.attackUid)) continue; // the attack itself being in use isn't a condition
          parts.push(mbr.label);
        }
        const prev = found[v.key];
        const better = !prev || parts.length < prev.when.length || (parts.length === prev.when.length && v.value - v.max > prev.over);
        if (better) found[v.key] = Object.assign({}, v, { when: parts, over: v.value - v.max });
      }
    }
    return { list: Object.values(found).sort((a, b) => a.when.length - b.when.length), scenarios: count, switches: sw };
  }

  // ------------------------------------------------------------ other rule checks
  function validate(S) {
    setRules(S);
    // Each issue is { text, tab, power?, effect?, adv? } so the sheet can point at the thing to fix.
    // toString() returns the text, so issues still work anywhere a plain message is expected.
    const w = [], pl = int(S.pl);
    const add = (text, ref) => w.push(Object.assign({ text, toString() { return text; } }, ref || {}));
    const absent = S.absent || {};
    brewChecks(S, add);
    // advantages
    const seen = {};
    for (const [ai, a] of S.advantages.entries()) {
      const A = { tab: 'advantages', adv: ai };
      const d = ADV[a.id]; if (!d) { add(`Unknown advantage "${a.id}".`, A); continue; }
      const key = a.id + '|' + (d.multi ? (a.detail || '').toLowerCase() : '');
      // (each Minion is its own follower, chosen on the advantage, so any number is fine)
      if (seen[key] && a.id !== 'minion') add(`${d.name}${d.multi && a.detail ? ` (${a.detail})` : ''} is taken more than once${d.ranked ? ' — add ranks instead' : ''}.`, A);
      seen[key] = true;
      if (d.ranked) {
        const max = d.max === 'halfPL' ? Math.floor(pl / 2) : d.max;
        if (max && int(a.ranks) > max) add(`${d.name} ${a.ranks} exceeds its maximum of ${max}${d.max === 'halfPL' ? ' (half the series PL)' : ''} (p.${d.page}).`, A);
      }
      if (d.detail && !a.detail && d.multi) add(`${d.name}: choose the ${d.detail.toLowerCase()} it applies to.`, A);
    }
    for (const d of D.DEFENSES) if (d.buy && int(S.defenses[d.id]) > 0 && absent[d.ab]) add(`${d.id} has bought ranks but ${d.ab} is absent (no ${d.id} defense).`, { tab: 'abilities' });
    // equipment: what it costs has to fit in the Equipment advantage's points
    const ep = equipmentPoints(S);
    if (ep.used > ep.have) add(ep.have ? `Equipment costs ${ep.used} equipment points but the Equipment advantage gives ${ep.have} (${Math.ceil(ep.used / 5)} rank${Math.ceil(ep.used / 5) === 1 ? '' : 's'} would cover it).`
      : `This hero has equipment (${ep.used} equipment points) but no ranks of the Equipment advantage to pay for it: ${Math.ceil(ep.used / 5)} rank${Math.ceil(ep.used / 5) === 1 ? '' : 's'} would cover it.`, { tab: 'advantages' });
    // powers
    for (const p of S.powers) {
      const pc = powerCost(p);
      const pname = p.name || 'Unnamed power';
      if (!p.effects.length) add(`${pname} has no effects.`, { tab: 'powers', power: p.uid });
      for (const e of p.effects) {
        const E = { tab: 'powers', power: p.uid, effect: e.uid };
        const def = EFF[e.eff]; if (!def) { add(`${pname}: unknown effect "${e.eff}".`, E); continue; }
        const R = effRank(e), cfg = e.cfg || {};
        const where = `${pname} (${def.name})`;
        if (R === 0) add(`${where} has rank 0${def.rankFrom === 'options' ? ' — pick some options' : ''}.`, E);
        if (def.maxRank && R > def.maxRank) add(`${where}: maximum rank is ${def.maxRank} (p.${def.page}).`, E);
        if (e.eff === 'enhanced-trait') {
          if (!cfg.trait) add(`${where}: choose which trait it enhances.`, E);
          const ti = traitInfo(cfg.trait);
          if (ti && ti.kind === 'ab' && absent[ti.id]) add(`${where}: can’t enhance an absent ability.`, E);
        }
        if (def.cost === 'options' && baseCost(e) === 0) add(`${where}: choose at least one environment option.`, E);
        for (const m of e.mods || []) {
          const md = modDef(e.eff, m); if (!md) continue;
          const n = modApps(md, m);
          if (md.max === 'rank' && n > R) add(`${where}: ${md.name} ${n} can’t exceed the effect rank (${R}).`, E);
          if (md.t === 'f' && md.k === 'f' && md.max === 'rank' && n > R) {} // covered above
          if (typeof md.max === 'number' && n > md.max) add(`${where}: ${md.name} allows at most ${md.max}.`, E);
          if (m.to && !md.whole && int(m.to) > R) add(`${where}: ${md.name} applies to ${m.to} ranks but the effect only has ${R}.`, E);
          if (md.pick && !m.text && md.id !== 'limited') add(`${where}: ${md.name} — choose ${md.id === 'area' ? 'a shape' : 'a defense'}.`, E);
        }
        if (hasMod(e, 'redirect') && !hasMod(e, 'reflect')) add(`${where}: Redirect requires Reflect.`, E);
        if (hasMod(e, 'redirect-i') && !hasMod(e, 'reflect-i')) add(`${where}: Redirect requires Reflect.`, E);
        if (hasMod(e, 'atomic') && R < 20) add(`${where}: Atomic needs Shrinking 20.`, E);
        if (hasMod(e, 'absent-str') && R !== 1) add(`${where}: Absent Strength only applies to Insubstantial 1.`, E);
        if (def.range === 'personal' && (hasMod(e, 'increased-range') || hasMod(e, 'area')) && effRange(e) === 'personal')
          add(`${where}: a personal effect needs Affects Others or Attack before range or area modifiers apply.`, E);
        if (arrayOf(p, e) && effDuration(e) === 'permanent') add(`${where}: permanent effects can’t be in an array (p.189).`, E);
      }
      for (const arr of p.arrays || []) {
        const prim = arr.modes[0]; if (!prim) continue;
        const pw = pc.modes[prim.uid].worth;
        arr.modes.forEach((m, i) => {
          const fx = modeEffects(p, m), M = { tab: 'powers', power: p.uid, mode: m.uid };
          const name = `${pname} (${modeLabel(p, m)})`;
          if (!fx.length) add(`${pname}: ${i === 0 ? 'the array’s primary' : 'an alternate'} has no effects yet.`, M);
          else if (i > 0 && pc.modes[m.uid].worth > pw) add(`${name}: an Alternate Effect can be worth at most as much as the primary (${pc.modes[m.uid].worth} > ${pw}, p.189).`, M);
        });
        if (arr.modes.length < 2) add(`${pname}: its array has no Alternate Effects yet.`, { tab: 'powers', power: p.uid });
      }
    }
    // skills: an odd number of ranks leaves one rank already paid for (1 point buys 2 ranks, p.113)
    const skRanks = (S.skills || []).reduce((n, s) => n + int(s.ranks), 0);
    if (skRanks % 2 === 1) add(`Skills: one rank is already paid for. ${skRanks} ranks cost ${Math.ceil(skRanks / 2)} points, the same as ${skRanks + 1}, so you can add one more rank anywhere at no cost.`, { tab: 'skills' });
    return w;
  }

  // ------------------------------------------------------------ stat-block text (book style)
  const capW = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // ------------------------------------------------------------ measurements (p.11)
  // Rank –5..30 of the Measurements Table; beyond that each rank doubles.
  const MEAS = {
    mass: ['1.5 lb.', '3 lbs.', '6 lbs.', '12 lbs.', '25 lbs.', '50 lbs.', '100 lbs.', '200 lbs.', '400 lbs.', '800 lbs.', '1,600 lbs.', '3,200 lbs.', '3 tons', '6 tons', '12 tons',
      '25 tons', '50 tons', '100 tons', '200 tons', '400 tons', '800 tons', '1,600 tons', '3.2 ktons', '6 ktons', '12 ktons', '25 ktons', '50 ktons', '100 ktons', '200 ktons', '400 ktons',
      '800 ktons', '1,600 ktons', '3,200 ktons', '6,400 ktons', '12,500 ktons', '25,000 ktons'],
    time: ['1/8 second', '1/4 second', '1/2 second', '1 second', '3 seconds', '6 seconds', '12 seconds', '30 seconds', '1 minute', '2 minutes', '4 minutes', '8 minutes', '15 minutes',
      '30 minutes', '1 hour', '2 hours', '4 hours', '8 hours', '16 hours', '1 day', '2 days', '4 days', '1 week', '2 weeks', '1 month', '2 months', '4 months', '8 months', '1.5 years',
      '3 years', '6 years', '12 years', '25 years', '50 years', '100 years', '200 years'],
    distance: ['6 inches', '1 foot', '3 feet', '6 feet', '15 feet', '30 feet', '60 feet', '120 feet', '250 feet', '500 feet', '900 feet', '1,800 feet', '1/2 mile', '1 mile', '2 miles',
      '4 miles', '8 miles', '16 miles', '30 miles', '60 miles', '120 miles', '250 miles', '500 miles', '1,000 miles', '2,000 miles', '4,000 miles', '8,000 miles', '16,000 miles',
      '32,000 miles', '64,000 miles', '125,000 miles', '250,000 miles', '500,000 miles', '1 million miles', '2 million miles', '4 million miles'],
    volume: ['1/32 cft.', '1/16 cft.', '1/8 cft.', '1/4 cft.', '1/2 cft.', '1 cft.', '2 cft.', '4 cft.', '8 cft.', '15 cft.', '30 cft.', '60 cft.', '125 cft.', '250 cft.', '500 cft.',
      '1,000 cft.', '2,000 cft.', '4,000 cft.', '8,000 cft.', '15,000 cft.', '32,000 cft.', '65,000 cft.', '125,000 cft.', '250,000 cft.', '500,000 cft.', '1 million cft.', '2 million cft.',
      '4 million cft.', '8 million cft.', '15 million cft.', '32 million cft.', '65 million cft.', '125 million cft.', '250 million cft.', '500 million cft.', '1 billion cft.'],
  };
  function measure(kind, rank) {
    const r = Math.round(rank), list = MEAS[kind];
    if (r < -5) return `less than ${list[0]}`;
    if (r <= 30) return list[r + 5];
    return `${list[35]} × ${Math.pow(2, r - 30).toLocaleString()}`;
  }
  // Speed rank → miles per hour (distance rank = speed + 9, the time rank of an hour).
  function mph(speed) {
    const r = speed + 9;
    if (r >= 8) return measure('distance', r).replace(/ miles?$/, '') + ' MPH';
    if (r === 7) return '1/2 MPH';
    return 'under 1/2 MPH';
  }
  function speedMeasure(rank, label) {
    if (brew && brew.speed) { const t = brew.speed.at(rank); return { label, value: `speed rank ${rank} · ${t.battle.toLocaleString()} ft/turn in battle, up to ${t.max.toLocaleString()} ft`, short: `${t.battle.toLocaleString()} ft/turn` }; }
    return { label, value: `speed rank ${rank} · ${measure('distance', rank)} per move action, ${mph(rank)}`, short: mph(rank) };
  }
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // What an effect's rank means in the world: distances, masses, times, sizes…
  // ctx: { size } — the character's current size rank (Elongation is measured from it).
  function effectMeasures(e, ctx) {
    const def = EFF[e.eff], R = effRank(e), out = [], size = ctx && ctx.size != null ? ctx.size : -2;
    const apps = (id) => { const m = findMod(e, id); return m ? modApps(getMod(e.eff, id), m) : 0; };
    switch (e.eff) {
      case 'elongation': out.push({ label: 'Reach', value: `${measure('distance', R + size)} (rank ${R} + size rank ${String(size).replace("-", "–")})`, short: measure('distance', R + size) }); break;
      case 'leaping': out.push({ label: 'Standing jump', value: `${measure('distance', R - 2)} (distance rank ${R - 2})`, short: measure('distance', R - 2) }); break;
      case 'speed': out.push(speedMeasure(R + moveOffset('speed'), 'Ground speed')); break;
      case 'flight': out.push(speedMeasure(R + moveOffset('flight'), 'Flight speed')); break;
      case 'swimming': out.push(speedMeasure(R - 2 + moveOffset('swimming'), 'Water speed')); break;
      case 'burrowing': out.push(speedMeasure(R - 5, 'Through soil'), { label: 'Through clay / rock', value: `speed rank ${R - 6} / ${R - 7}` }); break;
      case 'teleport': {
        out.push({ label: 'Teleport', value: `${measure('distance', R)} per move action (distance rank ${R})`, short: measure('distance', R) });
        if (findMod(e, 'extended-t')) out.push({ label: 'Extended', value: `${measure('distance', R + 8)} with two move actions` });
        out.push({ label: 'Can carry', value: measure('mass', apps('increased-mass')) });
        break;
      }
      case 'remote-sensing': out.push({ label: 'Range', value: `${measure('distance', R)} (distance rank ${R})`, short: measure('distance', R) }); break;
      case 'environment': out.push({ label: 'Radius', value: `${measure('distance', R - 1)} (distance rank ${R - 1})`, short: `${measure('distance', R - 1)} radius` }); break;
      case 'move-object': out.push({ label: 'Lifts', value: `${measure('mass', R)} (Strength ${R} for lifting)`, short: measure('mass', R) }); break;
      case 'power-lifting': out.push({ label: 'Lifting bonus', value: `+${R} Strength for lifting and carrying` }); break;
      case 'transform': out.push({ label: 'Mass affected', value: `${measure('mass', R - 6 + apps('increased-mass'))} (mass rank ${R - 6 + apps('increased-mass')})`, short: measure('mass', R - 6 + apps('increased-mass')) }); break;
      case 'create': out.push({ label: 'Objects', value: `up to ${measure('volume', R)} (volume rank ${R}), Toughness ${R}, about ${measure('mass', R)}`, short: measure('volume', R) }); break;
      case 'immortality': out.push({ label: 'Returns from death', value: R >= 20 ? 'at the start of each round' : `after ${measure('time', 19 - R)} (time rank ${19 - R})`, short: R >= 20 ? 'every round' : measure('time', 19 - R) }); break;
      case 'regeneration': {
        const every = R ? 10 / R : null;
        out.push({ label: 'Recovers', value: R ? `${plural(R, 'condition')} per minute — ${R >= 10 ? `${Math.round(R / 10 * 10) / 10} per round` : `one every ${Math.round(every * 10) / 10} rounds`}` : '—' });
        break;
      }
      case 'quickness': out.push({ label: 'Routine tasks', value: `${R} time ranks faster — an hour-long task takes ${measure('time', 9 - R)}`, short: `hour → ${measure('time', 9 - R)}` }); break;
      case 'growth': {
        const sz = -2 + Math.floor(R / 4);
        out.push({ label: 'Size', value: `size rank ${sz}, about ${measure('distance', sz)} tall · +${R} STR & STA, –${Math.ceil(R / 2)} Dodge & Parry, –${R} Stealth, +${Math.floor(R / 2)} Intimidation${R >= 8 ? `, +${Math.floor(R / 8)} Speed` : ''}`, short: `${measure('distance', sz)} tall` });
        break;
      }
      case 'shrinking': {
        const steps = Math.floor(R / 4), sz = -2 - steps;
        out.push({ label: 'Size', value: `size rank ${sz}, about ${measure('distance', sz)} tall · –${steps} STR, –${Math.floor(steps / 2)} speed, +${Math.floor(R / 2)} Dodge & Parry, +${R} Stealth, –${Math.floor(R / 2)} Intimidation`, short: `${measure('distance', sz)} tall` });
        break;
      }
      case 'summon': out.push({ label: 'Minion budget', value: `${R * 15} character points, up to PL ${R}`, short: `${R * 15}-point minion` }); break;
      case 'variable': out.push({ label: 'Pool', value: `${R * 5} character points to assign` , short: `${R * 5} points` }); break;
      case 'communication': { const c = ['', 'within 100 feet', 'within 1 mile', 'statewide (or a small country)', 'anywhere on Earth', 'effectively anywhere']; out.push({ label: 'Range', value: c[Math.max(1, Math.min(5, R))], short: c[Math.max(1, Math.min(5, R))].split(' (')[0] }); break; }
    }
    // Range of ranged effects (p.183): short/medium/long, doubled per Extended Range.
    const str = ctx && ctx.str, range = effRange(e, false, str), reach = rangeReach(e, str);
    const rangedAt = range === 'ranged' ? R : reach && reach.range === 'ranged' ? reach.rank : 0;
    if (rangedAt > 0 && !findMod(e, 'area')) {
      const k = Math.pow(2, apps('extended-range')), f = (n) => `${(n * rangedAt * k).toLocaleString()} ft`;
      out.push({ label: 'Range', value: `${range === 'ranged' ? '' : `at rank ${rangedAt}: `}${f(25)} short · ${f(50)} medium (–2) · ${f(100)} long (–5)` });
    }
    if (range === 'close' && apps('reach')) out.push({ label: 'Reach', value: `${5 * apps('reach')} feet` });
    // Area size (p.190): each extra application moves the distance rank up by one.
    const area = findMod(e, 'area');
    if (area) {
      const n = Math.max(1, modApps(GMOD.area, area)) - 1, shape = area.text || 'Burst';
      const d = (r) => measure('distance', r);
      const shapes = {
        Burst: `${d(n)} radius sphere`, Cloud: `${d(n - 1)} radius cloud (lingers a round)`, Cone: `${d(n + 1)} long, wide and high cone`,
        Cylinder: `${d(n)} radius and height cylinder`, Line: `${d(n)} long, 6 feet wide line`, Shapeable: `${measure('volume', n + 5)} shaped as you like`, Perception: 'everyone who perceives it',
      };
      out.push({ label: shape + ' area', value: shapes[shape] || shapes.Burst });
    }
    return out;
  }

  const SKIP_IN_TEXT = ['increased-range', 'reduced-range', 'area', 'alternate-resistance', 'attack'];
  function effectText(e, ctx) {
    const def = EFF[e.eff], cfg = e.cfg || {}, R = effRank(e);
    // equipment the book prices as a package (pepper spray, a bulletproof vest…) reads as the book gives it
    if (e.eff === 'custom' && cfg.pkg && cfg.text) return cfg.text;
    const pre = [];
    const range = effRange(e, false, ctx && ctx.str);
    if (def.range !== 'rank' && range !== def.range && range !== 'personal') pre.push(range === 'perception' ? 'Perception Ranged' : capW(range));
    const area = findMod(e, 'area');
    if (area) pre.push(((area.text || '') + ' Area').trim() + (modApps(GMOD.area, area) > 1 ? ` ${modApps(GMOD.area, area)}` : ''));
    let name = def.name;
    if (e.eff === 'enhanced-trait') { const ti = traitInfo(cfg.trait); name = 'Enhanced ' + (ti ? ti.label : 'Trait'); }
    if (e.eff === 'custom') name = 'Custom Effect';
    const paren = [];
    const head = effectMeasures(e, ctx).find((x) => x.short);
    if (head) paren.push(head.short);
    if (def.rankFrom === 'options' || def.costFrom === 'options') {
      for (const o of cfg.options || []) {
        const od = def.options.find((x) => x.id === o.id); if (!od) continue;
        const n = Math.max(1, int(o.n) || 1);
        paren.push(od.l.replace(/\s*\(.*\)$/, (mm) => (od.rep ? '' : mm)) + (od.rep && n > 1 ? ` ${n}` : '') + (o.text ? ` [${o.text}]` : ''));
      }
    }
    const reach = rangeReach(e, ctx && ctx.str);
    if (reach) paren.push(`${reach.range === 'perception' ? 'perception range' : reach.range} at rank ${reach.rank}`);
    const resist = effResist(e);
    if (targetsOthers(e) && resist && resist !== def.resist) paren.push(`Resisted by ${resist}`);
    else if (def.resistChoice) paren.push(`Resisted by ${resist}`);
    if (e.eff === 'affliction' && cfg.cond) { const c = cfg.cond.filter((x) => x && x !== '—'); if (c.length) paren.push(c.map(capW).join(', ')); }
    if ((def.ui || []).includes('defense')) paren.push(cfg.defense || 'Toughness');
    if (def.cost === 'tier') paren.push(def.tiers[Math.min(int(cfg.tier), def.tiers.length - 1)].l);
    if (cfg.text) paren.push(cfg.text);
    const mods = [];
    if (cfg.strength) mods.push('Strength-based');
    if (findMod(e, 'attack')) mods.push('Attack');
    for (const m of e.mods || []) {
      if (SKIP_IN_TEXT.includes(m.id)) continue;
      const md = modDef(e.eff, m); if (!md) continue;
      const o = modOpt(md, m), n = modApps(md, m);
      let s = md.name;
      if (md.max && n > 1) s += ` ${n}`;
      if (m.to && !md.whole && int(m.to) < R) s += ` ${m.to}`;
      const extra = [o && md.opts.length > 1 ? o.l : null, m.text || null].filter(Boolean);
      if (extra.length) s += ` (${extra.join(', ')})`;
      mods.push(s);
    }
    return [pre.join(' '), name, R].filter((x) => x !== '').join(' ') + (paren.length ? ` (${paren.join('; ')})` : '') + (mods.length ? ', ' + mods.join(', ') : '');
  }
  const ptsP = (n) => `${n} point${Math.abs(n) === 1 ? '' : 's'}`;
  // Returns lines: [{ text, indent }]
  function powerLines(p, ctx) {
    const pc = powerCost(p), out = [];
    // equipment reads in equipment points; a vehicle or a headquarters leads with its traits
    const pts = p.equip ? (n) => `${n} equipment point${Math.abs(n) === 1 ? '' : 's'}` : ptsP;
    if (p.vehicle || p.hq) {
      const tr = p.vehicle ? (() => { const v = p.vehicle, t = vehicleTraits(v); return [`Size ${t.base.name}`, `Strength ${Math.max(int(v.str), t.base.str)}`, `Defense ${t.base.def + Math.min(int(v.def), -t.base.def)}`, `Toughness ${Math.max(int(v.tough), t.base.tough)}`].concat((v.features || []).length ? [`Features: ${v.features.join(', ')}`] : []).join(', '); })()
        : (() => { const q = p.hq, t = hqTraits(q, p.effects.length); return [`Size ${t.base.id}`, `Toughness ${Math.max(6, int(q.tough) || 6)}`].concat((q.features || []).length ? [`Features: ${q.features.join(', ')}`] : []).join(', '); })();
      out.push({ name: p.name || (p.vehicle ? 'Vehicle' : 'Headquarters'), text: `${tr} • ${pts(pc.total)}`, indent: 0, head: true });
      for (const e of p.effects) if (!arrayOf(p, e)) out.push({ name: e.label || '', text: effectText(e, ctx), indent: 1 });
      return out;
    }
    const flaws = [];
    if (int(p.activation)) flaws.push(`Activation (${int(p.activation) === 1 ? 'move' : 'standard'} action, –${int(p.activation)} point${int(p.activation) > 1 ? 's' : ''})`);
    if (pc.removable) flaws.push(`${int(p.removable) === 2 ? 'Easily ' : ''}Removable${p.indestructible ? ', Indestructible' : ''} (–${pc.removable} points)`);
    const single = p.effects.length === 1 && !flaws.length;
    if (single) {
      const e = p.effects[0];
      out.push({ name: p.name || EFF[e.eff].name, text: `${effectText(e, ctx)} • ${pts(pc.total)}`, indent: 0 });
      return out;
    }
    out.push({ name: p.name || 'Power', text: (flaws.length ? flaws.join(', ') + ' • ' : '') + pts(pc.total), indent: 0, head: true });
    // Effects that work together first, then each array: the primary's effects, then each alternate on
    // one line (its effects joined, as in the book: "• Alternate Effect: A, B • 1 point").
    for (const e of p.effects) if (!arrayOf(p, e)) out.push({ name: e.label || '', text: `${effectText(e, ctx)} • ${pts(pc.effects[e.uid].total)}`, indent: 1 });
    for (const arr of p.arrays || []) arr.modes.forEach((m, i) => {
      const fx = modeEffects(p, m); if (!fx.length) return;
      const dyn = arr.dynamic ? ' (Dynamic)' : '';
      if (i === 0) {
        fx.forEach((e, j) => out.push({ name: e.label || (j === 0 && m.name ? m.name : ''),
          text: `${effectText(e, ctx)} • ${pts(pc.effects[e.uid].total + (j === 0 && arr.dynamic ? 1 : 0))}${j === 0 ? dyn : ''}`, indent: 1 }));
      } else {
        const one = fx.length === 1;
        out.push({ name: m.name || (one ? fx[0].label || '' : ''), text: `${fx.map((e) => (!one && e.label ? e.label + ': ' : '') + effectText(e, ctx)).join(', ')} • ${pts(pc.modes[m.uid].cost)}${dyn}`, indent: 2, alt: true });
      }
    });
    return out;
  }
  function advantageText(a) {
    const d = ADV[a.id]; if (!d) return a.id;
    return d.name + (d.ranked && Math.max(1, int(a.ranks)) > 1 ? ` ${Math.max(1, int(a.ranks))}` : '') + (a.detail ? ` (${a.detail})` : '');
  }

  // ------------------------------------------------------------ homebrew checks
  function brewChecks(S, add) {
    const rules = brew ? `“${brew.name}”` : 'the core rules';
    if (missing) add(`This character is built with homebrew rules (${S.rulesName || missing}) that aren’t loaded here — import them, or switch to another set of rules.`, { tab: 'sheet', rules: true });
    for (const p of S.powers) {
      const pname = p.name || 'Unnamed power';
      for (const e of p.effects) {
        const def = EFF[e.eff]; if (!def) continue;
        const where = `${pname} (${def.name})`, cfg = e.cfg || {}, E = { tab: 'powers', power: p.uid, effect: e.uid };
        if (def.unknown) { add(`${where}: this effect isn’t in ${rules}.`, E); continue; }
        if (def.brewOnly && !(brew && brew.added.some((x) => x.id === def.id))) add(`${where}: ${def.name} is a homebrew effect from “${def.brewOnly}”, not part of ${rules}.`, E);
        if (def.banned) add(`${where}: ${def.name} is banned under ${rules}.`, E);
        for (const o of cfg.options || []) {
          const od = (def.options || []).find((x) => x.id === o.id);
          if (od && od.banned) add(`${where}: ${od.l} is banned under ${rules}.`, E);
        }
        if (def.requiredFlaw && freeFlawIndex(e) < 0)
          add(`${where}: ${rules} require ${def.requiredFlaw === 'limited' ? 'a Limited flaw' : 'a flaw agreed with the GM'} (it doesn’t lower the cost).`, E);
        for (const m of e.mods || []) {
          const md = modDef(e.eff, m);
          if (md && md.banned) add(`${where}: ${md.name} isn’t allowed under ${rules}${md.brewNote ? ` — ${md.brewNote}` : '.'}`, E);
        }
      }
    }
    if (brew && brew.speed && brew.speed.maxRank != null) {
      const d = derive(S);
      for (const m of d.moves) if (m.speed && m.rank > brew.speed.maxRank) add(`${m.mode} speed rank ${m.rank}: ${rules} don’t go above speed rank ${brew.speed.maxRank}.`, { tab: 'powers' });
    }
  }

  // ------------------------------------------------------------ attack maneuvers (p.249–250)
  // An attack with maneuvers in use. on: [{ id: 'accurate' | 'power' | 'allout' | 'defensive', n: the most to trade }];
  // defs: the hero's active defenses (Dodge and Parry; null if absent). What's gained is always the same number as
  // what's given up, so each trade is only as big as both sides allow, all the maneuvers in use taken together:
  //   - an attack bonus never drops below +0 or more than doubles
  //   - an effect never drops below +0 or more than doubles
  //   - neither active defense drops below +0 or more than doubles
  // Power and Defensive Attack don't apply to an effect with no resistance check, and none to one with no attack
  // check. Gives the attack as changed, and how much each maneuver that applies trades ({ id: n }).
  function maneuverAttack(a, on, defs) {
    const trades = {};
    if (!a.check || a.attack == null) return { attack: a, trades };
    const atk = Math.max(0, a.attack), eff = Math.max(0, a.rank), real = (defs || []).filter((v) => typeof v === 'number');
    const def = real.length ? Math.max(0, Math.min(...real)) : 0;
    let up = 0, down = 0, rank = 0;
    for (const { id, n } of on) {
      const gains = id === 'accurate' || id === 'allout';
      if (!gains && !a.resist) continue;
      const k = Math.max(0, Math.min(int(n), atk - (gains ? up : down), id === 'accurate' || id === 'power' ? eff : def));
      if (!k) continue;
      trades[id] = k;
      if (gains) up += k; else down += k;
      if (id === 'accurate') rank -= k; else if (id === 'power') rank += k;
    }
    return { attack: Object.assign({}, a, { attack: a.attack + up - down, rank: a.rank + rank, dc: a.dc != null ? a.dc + rank : a.dc }), trades };
  }
  // What they do to Dodge and Parry (a number to add): as much as the most any of these attacks can trade.
  function maneuverDefense(attacks, on, defs) {
    let k = 0;
    for (const { id } of on) {
      if (id !== 'allout' && id !== 'defensive') continue;
      const most = Math.max(0, ...attacks.filter((a) => !a.blocked).map((a) => maneuverAttack(a, on, defs).trades[id] || 0));
      k += id === 'allout' ? -most : most;
    }
    return k;
  }

  return { maneuverAttack, maneuverDefense, get EFF() { return EFF; }, get GMOD() { return GMOD; }, get brew() { return brew; }, get missingRules() { return missing; }, setRules, useRuleSets, ruleSet, ruleSets,
    effectsList: () => Object.values(EFF).filter((e) => !e.unknown && (!e.brewOnly || (brew && brew.added.some((x) => x.id === e.id)))), generalMods: () => Object.values(GMOD),
    ADV, SKILL, int, sign, modDef, effectText, effectMeasures, measure, mph, powerLines, advantageText, getMod, modOpt, modCost, modApps, hasMod, skillLabel, traitInfo,
    effRank, baseCost, effDuration, effRange, rangeReach, effResist, targetsOthers, needsAttackCheck, isToggleable, affectsStats,
    effectCost, powerCost, totals, equipmentPoints, vehicleTraits, hqTraits, VEHICLE_SIZES, VEHICLE_FEATURES, HQ_SIZES, HQ_FEATURES, arrayOf, modeEffects, activeMode, modeLabel, migratePower, uiActive, derive, violations, checkLimits, validate, costRatio };
})();
if (typeof module !== 'undefined') module.exports = MMRULES;
