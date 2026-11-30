// Run with: node tests/rules.test.js
const assert = require('assert');
const R = require('../js/mm/rules.js');

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok -', name); };
const base = (o) => Object.assign({
  pl: 10, budget: 150,
  abilities: { STR: 0, STA: 0, AGL: 0, DEX: 0, FGT: 0, INT: 0, AWE: 0, PRE: 0 }, absent: {},
  defenses: { Dodge: 0, Parry: 0, Fortitude: 0, Toughness: 0, Will: 0 },
  skills: [], advantages: [], powers: [],
}, o);
let uid = 0;
const fx = (eff, rank, extra) => Object.assign({ uid: 'e' + (++uid), eff, rank, mods: [], cfg: {} }, extra || {});

// --- Battlesuit archetype (p.35): Abilities 30 + Powers 84 + Advantages 8 + Skills 12 + Defenses 16 = 150
const enhStr = fx('enhanced-trait', 12, { cfg: { trait: 'ab:STR' } });
const beams = fx('damage', 12, { label: 'Force Beams', alt: enhStr.uid, mods: [{ id: 'increased-range', n: 1 }] });
const battlesuit = base({
  abilities: { STR: 0, STA: 1, AGL: 1, DEX: 2, FGT: 4, INT: 5, AWE: 2, PRE: 0 },
  defenses: { Dodge: 5, Parry: 0, Fortitude: 5, Toughness: 0, Will: 6 },
  advantages: [{ id: 'accurate-attack' }, { id: 'improvised-tools' }, { id: 'inventor' }, { id: 'ranged-attack', ranks: 4 }, { id: 'second-chance', detail: 'Technology checks' }],
  skills: [{ skill: 'Expertise', spec: 'Science', ranks: 5 }, { skill: 'Insight', ranks: 4 }, { skill: 'Perception', ranks: 3 }, { skill: 'Persuasion', ranks: 4 }, { skill: 'Technology', ranks: 8 }],
  // Written in the old save format (effect.alt) to check that it migrates.
  powers: [R.migratePower({ uid: 'p1', name: 'Battlesuit', removable: 1, effects: [
    fx('protection', 11, { mods: [{ id: 'impervious', n: 1 }] }),
    fx('flight', 8),
    fx('communication', 2),
    fx('immunity', 0, { cfg: { options: [{ id: 'life' }] } }),
    fx('senses', 0, { cfg: { options: [{ id: 'accurate1', text: 'radio' }, { id: 'extended', n: 3 }, { id: 'radio' }, { id: 'darkvision' }, { id: 'direction' }, { id: 'distance' }, { id: 'infravision' }, { id: 'time' }] } }),
    enhStr, beams,
    fx('enhanced-trait', 2, { cfg: { trait: 'def:Dodge' } }),
    fx('enhanced-trait', 4, { cfg: { trait: 'ab:FGT' } }),
    fx('enhanced-trait', 2, { cfg: { trait: 'adv:ranged-attack' } }),
  ] })],
});

test('Battlesuit power costs 84 after Removable (–21)', () => {
  const pc = R.powerCost(battlesuit.powers[0]);
  assert.strictEqual(pc.subtotal, 105);
  assert.strictEqual(pc.removable, 21);
  assert.strictEqual(pc.total, 84);
});
test('Battlesuit totals 150', () => {
  const t = R.totals(battlesuit);
  assert.deepStrictEqual([t.ab, t.pw, t.adv, t.sk, t.def, t.total], [30, 84, 8, 12, 16, 150]);
});
test('Battlesuit derived traits match the book', () => {
  const d = R.derive(battlesuit);
  assert.strictEqual(d.ab.STR, 12); assert.strictEqual(d.ab.FGT, 8);
  assert.deepStrictEqual(d.defs, { Dodge: 8, Parry: 8, Fortitude: 6, Toughness: 12, Will: 8 });
  assert.strictEqual(d.initiative, 1);
  const unarmed = d.attacks.find((a) => a.key === 'unarmed');
  assert.strictEqual(unarmed.attack, 8); assert.strictEqual(unarmed.rank, 12);
});
test('Battlesuit Force Beams: +8 attack, Damage 12 when the array is switched to it', () => {
  const sw = JSON.parse(JSON.stringify(battlesuit));
  const arr = sw.powers[0].arrays[0];
  arr.active = sw.powers[0].effects.find((e) => e.uid === beams.uid).mode;
  const d = R.derive(sw);
  const fb = d.attacks.find((a) => a.uid === beams.uid);
  assert.strictEqual(fb.attack, 8); assert.strictEqual(fb.rank, 12); assert.strictEqual(fb.range, 'ranged');
  assert.strictEqual(d.ab.STR, 0);
});
test('Old saves migrate to one array: Enhanced Strength primary, Force Beams alternate', () => {
  const p = battlesuit.powers[0];
  assert.strictEqual(p.arrays.length, 1);
  const [prim, alt] = p.arrays[0].modes;
  assert.deepStrictEqual(R.modeEffects(p, prim).map((e) => e.uid), [enhStr.uid]);
  assert.deepStrictEqual(R.modeEffects(p, alt).map((e) => e.uid), [beams.uid]);
  assert.ok(p.effects.every((e) => e.alt === undefined && e.active === undefined));
  assert.strictEqual(p.effects.filter((e) => e.mode).length, 2);
  // Running it again changes nothing.
  const again = R.migratePower(JSON.parse(JSON.stringify(p)));
  assert.deepStrictEqual(again, JSON.parse(JSON.stringify(p)));
});
test('Battlesuit is within every PL 10 limit in every combination', () => {
  const res = R.checkLimits(battlesuit);
  assert.deepStrictEqual(res.list, []);
  assert.ok(res.scenarios > 1);
});

// --- Construct archetype (p.36): Abilities 54 + Powers 67 + Advantages 6 + Skills 9 + Defenses 14 = 150
const construct = base({
  abilities: { STR: 11, STA: 0, AGL: 3, DEX: 3, FGT: 9, INT: 5, AWE: 1, PRE: 0 }, absent: { STA: true },
  defenses: { Dodge: 6, Parry: 0, Fortitude: 0, Toughness: 0, Will: 8 },
  advantages: [{ id: 'eidetic-memory' }, { id: 'ranged-attack', ranks: 5 }],
  skills: [{ skill: 'Investigation', ranks: 2 }, { skill: 'Perception', ranks: 5 }, { skill: 'Persuasion', ranks: 4 }, { skill: 'Technology', ranks: 5 }, { skill: 'Vehicles', ranks: 2 }],
  powers: [
    { uid: 'c1', name: 'Armored', effects: [fx('protection', 11, { mods: [{ id: 'impervious', n: 1, to: 6 }] })] },
    { uid: 'c2', name: 'Unliving', effects: [fx('immunity', 0, { cfg: { options: [{ id: 'fort-effects' }] } })] },
    { uid: 'c3', name: 'Soldier', effects: [fx('damage', 10, { mods: [{ id: 'increased-range', n: 1 }] })] },
  ],
});
test('Construct: partial Impervious (6 of 11 ranks) costs 17', () => {
  assert.strictEqual(R.powerCost(construct.powers[0]).total, 17);
});
test('Construct totals 150 with absent Stamina (–10)', () => {
  const t = R.totals(construct);
  assert.deepStrictEqual([t.ab, t.pw, t.adv, t.sk, t.def, t.total], [54, 67, 6, 9, 14, 150]);
  const d = R.derive(construct);
  assert.strictEqual(d.defs.Fortitude, null); assert.strictEqual(d.defs.Toughness, 11);
  assert.strictEqual(d.attacks.find((a) => a.name === 'Soldier').attack, 8);
});

// --- Fractional costs (p.187): Protection +1 Impervious –3 Limited = 1 point per 3 ranks
test('Fractional cost: Impervious Protection Limited (–3) is 1 per 3 ranks', () => {
  const c = R.effectCost(fx('protection', 9, { mods: [{ id: 'impervious', n: 1 }, { id: 'limited', n: 3 }] }));
  assert.strictEqual(c.ratio, '1 per 3 ranks'); assert.strictEqual(c.total, 3);
});
// --- Sample powers cost what the book says
test('Sample power costs per rank', () => {
  const D = require('../js/mm/data.js');
  const expect = { 't-blast': 2, 't-dazzle': 2, 't-duplication': 3, 't-element-control': 2, 't-energy-aura': 4, 't-mental-blast': 4,
    't-mimic': 8, 't-mind-control': 4, 't-shapeshift': 8, 't-sleep': 2, 't-snare': 3, 't-strike': 1, 't-suffocation': 4, 't-force-field': 1 };
  for (const t of D.TEMPLATES) {
    if (!(t.id in expect)) continue;
    const e = t.effects[0];
    const inst = { uid: 'x', eff: e.eff, rank: 10, cfg: e.cfg || {}, mods: (e.mods || []).map(([id, n, opt, text]) => ({ id, n, opt, text })) };
    assert.strictEqual(R.effectCost(inst).perRankCost, expect[t.id], t.name);
  }
});

// --- Growth only breaks the limit while it is active
test('Growth: Strength damage limit is flagged only while Growth is active', () => {
  const s = base({ abilities: { STR: 8, STA: 4, AGL: 0, DEX: 0, FGT: 8, INT: 0, AWE: 0, PRE: 0 },
    powers: [{ uid: 'g', name: 'Growth', effects: [fx('growth', 6)] }] });
  const res = R.checkLimits(s);
  const v = res.list.find((x) => x.key === 'atk:unarmed');
  assert.ok(v, 'unarmed attack violation expected');
  assert.deepStrictEqual(v.when, ['Growth']);
  assert.strictEqual(v.value, 22);
  // with Growth switched off the sheet itself looks fine
  s.powers[0].effects[0].on = false;
  const d = R.derive(s);
  assert.strictEqual(d.attacks.find((a) => a.key === 'unarmed').rank, 8);
});
test('Permanent Growth is always on, so its violation is unconditional', () => {
  const s = base({ abilities: { STR: 8, STA: 4, AGL: 0, DEX: 0, FGT: 8, INT: 0, AWE: 0, PRE: 0 },
    powers: [{ uid: 'g', name: 'Giant', effects: [fx('growth', 6, { mods: [{ id: 'permanent-g', n: 1 }] })] }] });
  const v = R.checkLimits(s).list.find((x) => x.key === 'atk:unarmed');
  assert.deepStrictEqual(v.when, []);
});
test('Defensive Roll and Close Attack feed Toughness and attacks', () => {
  const s = base({ abilities: { STR: 4, STA: 2, AGL: 6, DEX: 0, FGT: 6, INT: 0, AWE: 0, PRE: 0 },
    advantages: [{ id: 'defensive-roll', ranks: 3 }, { id: 'close-attack', ranks: 2 }],
    skills: [{ skill: 'Close Combat', spec: 'Unarmed', ranks: 4 }] });
  const d = R.derive(s);
  assert.strictEqual(d.defs.Toughness, 5);
  assert.strictEqual(d.attacks.find((a) => a.key === 'unarmed').attack, 12);
});
test('Perception-range attacks are limited to PL', () => {
  const s = base({ powers: [{ uid: 'm', name: 'Mind Control', effects: [fx('affliction', 11, { cfg: { resist: 'Will' }, mods: [{ id: 'increased-range', n: 2 }] })] }] });
  const v = R.checkLimits(s).list.find((x) => x.group === 'attack');
  assert.ok(v); assert.strictEqual(v.max, 10); assert.strictEqual(v.value, 11);
});
test('Shrinking raises Dodge/Parry and Stealth toward their limits', () => {
  const s = base({ abilities: { STR: 0, STA: 0, AGL: 10, DEX: 0, FGT: 0, INT: 0, AWE: 0, PRE: 0 },
    defenses: { Dodge: 4, Parry: 0, Fortitude: 0, Toughness: 0, Will: 0 },
    powers: [{ uid: 's', name: 'Shrink', effects: [fx('shrinking', 12)] }, { uid: 't', name: 'Armor', effects: [fx('protection', 4)] }] });
  const res = R.checkLimits(s);
  const dt = res.list.find((x) => x.key === 'Dodge+Toughness');
  assert.ok(dt); assert.deepStrictEqual(dt.when, ['Shrink']); // 10+4+6 dodge + 4 toughness = 24
  assert.ok(res.list.find((x) => x.key === 'skill:Stealth')); // 10 + 12 = 22 > 20
});

test('Elongation grab bonus is limited with the grab attack, only while stretched', () => {
  const s = base({ abilities: { STR: 8, STA: 0, AGL: 0, DEX: 0, FGT: 8, INT: 0, AWE: 0, PRE: 0 },
    skills: [{ skill: 'Close Combat', spec: 'Unarmed', ranks: 4 }],
    powers: [{ uid: 'el', name: 'Stretch', effects: [fx('elongation', 6)] }] });
  const d = R.derive(s);
  const grab = d.attacks.find((a) => a.key === 'grab');
  assert.strictEqual(grab.attack, 8); // Close Combat: Unarmed doesn't apply to grabs
  assert.strictEqual(grab.rank, 14);
  const v = R.checkLimits(s).list.find((x) => x.key === 'atk:grab');
  assert.ok(v); assert.strictEqual(v.value, 22); assert.deepStrictEqual(v.when, ['Stretch']);
});
test('Grabbing Finesse grabs with Dexterity', () => {
  const s = base({ abilities: { STR: 2, STA: 0, AGL: 0, DEX: 7, FGT: 6, INT: 0, AWE: 0, PRE: 0 }, advantages: [{ id: 'grabbing-finesse' }] });
  assert.strictEqual(R.derive(s).attacks.find((a) => a.key === 'grab').rank, 7);
});
test('Deflect (+Accurate) is capped like an active defense with Toughness', () => {
  const s = base({ abilities: { STR: 0, STA: 7, AGL: 0, DEX: 0, FGT: 0, INT: 0, AWE: 0, PRE: 0 },
    powers: [{ uid: 'df', name: 'Shield', effects: [fx('deflect', 12, { mods: [{ id: 'accurate', n: 1 }] })] }] });
  const v = R.checkLimits(s).list.find((x) => x.key.startsWith('deflect:'));
  assert.ok(v); assert.strictEqual(v.value, 21); // Deflect 12 + Accurate 2 + Toughness 7
  s.abilities.STA = 6; // exactly 20 is allowed
  assert.ok(!R.checkLimits(s).list.find((x) => x.key.startsWith('deflect:')));
});

// --- Homebrew rule sets (js/mm/homebrew.js). A made-up sample, built the way a table's own file would be.
const B = require('../js/mm/homebrew.js');
const SAMPLE = {
  format: 'mmcc-homebrew', version: 1, id: 'sample', name: 'Sample table',
  effects: {
    flight: { cost: 3, speedOffset: -5 }, teleport: { cost: 4 }, regeneration: { cost: 3 },
    summon: { banned: true }, immortality: { requiredFlaw: 'limited' }, insubstantial: { noAttacks: true },
    immunity: { options: { crit: { banned: true } } },
    movement: { options: { time3: { banned: true }, wall2: { rankCost: 1 } } },
    damage: { cost: 'lots' }, nonsense: { cost: 1 },        // ignored: not a number, not an effect
  },
  modifiers: { impervious: { banned: true, note: 'use the Hardened effect' }, penetrating: { max: 99, opts: [{ l: 'Pen', c: 1 }, { l: 'Pen+', c: 3 }] } },
  newEffects: [{ id: 'hardened', name: 'Hardened', type: 'Defense', cost: 4, action: 'none', range: 'personal', dur: 'permanent', impervious: true, defenseChoice: true }],
  speed: { maxRank: 6, rows: [{ rank: -5, battle: 0 }, { rank: 0, battle: 30, max: 45 }, { rank: 1, battle: 40, max: 60 }, { rank: 2, battle: 50, max: 120 }] },
  damage: { statuses: [{ id: 'down', label: 'Down', sev: 'ko' }], chart: [{ deg: 3, status: 'down', result: 'Out.' }] },
};
R.useRuleSets([SAMPLE]);
const hb = (o) => base(Object.assign({ rules: 'sample' }, o));
test('Homebrew: a file is cleaned up — bad values and unknown ids are dropped', () => {
  const n = B.normalize(SAMPLE);
  assert.ok(!n.effects.damage); assert.ok(!n.effects.nonsense);
  assert.strictEqual(B.normalize({}).name, 'Homebrew rules');
  assert.ok(B.accepts(SAMPLE) && !B.accepts({ v: 2, name: 'Hero' }));
});
test('Homebrew: cost changes apply; core costs without the rules', () => {
  const s = hb({ powers: [{ uid: 'f', name: 'Fly', effects: [fx('flight', 5)] }, { uid: 't', name: 'Port', effects: [fx('teleport', 5)] }, { uid: 'r', name: 'Regen', effects: [fx('regeneration', 5)] }] });
  assert.strictEqual(R.totals(s).pw, 15 + 20 + 15);
  s.rules = null; assert.strictEqual(R.totals(s).pw, 10 + 10 + 5);
});
test('Homebrew: an option with its own rank cost is counted first', () => {
  const s = hb({ powers: [{ uid: 'm', name: 'Moves', effects: [fx('movement', 0, { cfg: { options: [{ id: 'wall2' }, { id: 'safe-fall' }] } })] }] });
  assert.strictEqual(R.totals(s).pw, 2 * 1 + 1 * 2);
});
test('Homebrew: a required Limited flaw doesn’t lower the cost; a second one does', () => {
  const s = hb({ powers: [{ uid: 'i', name: 'Undying', effects: [fx('immortality', 2)] }] });
  assert.strictEqual(R.totals(s).pw, 4);
  assert.ok(R.validate(s).some((w) => /Limited flaw/.test(w)));
  s.powers[0].effects[0].mods = [{ id: 'limited', n: 1, text: 'beheading' }];
  assert.strictEqual(R.totals(s).pw, 4);
  assert.ok(!R.validate(s).some((w) => /Limited flaw/.test(w)));
  s.powers[0].effects[0].mods[0].n = 2;
  assert.strictEqual(R.totals(s).pw, 2);
});
test('Homebrew: banned effects, options and modifiers are flagged', () => {
  const s = hb({ powers: [{ uid: 's', name: 'Pals', effects: [fx('summon', 3)] },
    { uid: 'm', name: 'Trip', effects: [fx('movement', 0, { cfg: { options: [{ id: 'time3' }] } })] },
    { uid: 'c', name: 'Tough', effects: [fx('immunity', 0, { cfg: { options: [{ id: 'crit' }] } })] },
    { uid: 'p', name: 'Armor', effects: [fx('protection', 5, { mods: [{ id: 'impervious', n: 1 }] })] }] });
  const w = R.validate(s).join('\n');
  assert.ok(/Summon is banned/.test(w)); assert.ok(/Time Travel.*banned/.test(w)); assert.ok(/Critical hits is banned/.test(w));
  assert.ok(/Impervious isn’t allowed.*Hardened/.test(w));
  s.rules = null; assert.ok(!/banned/.test(R.validate(s).join('\n')));
});
test('Homebrew: a new Impervious-style effect costs its rate and protects the chosen defense', () => {
  const s = hb({ powers: [{ uid: 'i', name: 'Hard', effects: [fx('hardened', 5, { cfg: { defense: 'Will' } })] }] });
  assert.strictEqual(R.powerCost(s.powers[0]).total, 20);
  assert.strictEqual(R.derive(s).imperv.Will, 5);
  s.rules = null;   // still costs out under the core rules, and says where it's from
  assert.strictEqual(R.powerCost(s.powers[0]).total, 20);
  assert.ok(R.validate(s).some((w) => /homebrew effect from “Sample table”/.test(w)));
});
test('Homebrew: modifier cost options and rank caps', () => {
  R.setRules('sample');
  const c = R.effectCost(fx('damage', 4, { mods: [{ id: 'penetrating', n: 6, opt: 1 }] }));
  assert.strictEqual(c.total, 4 + 18);
  R.setRules(null);
});
test('Homebrew: speed offsets and the speed table', () => {
  const s = hb({ powers: [{ uid: 'f', name: 'Fly', effects: [fx('flight', 7)] }] });
  const d = R.derive(s);
  const fl = d.moves.find((m) => m.mode === 'Flight');
  assert.strictEqual(fl.rank, 2); assert.strictEqual(fl.table.battle, 50); assert.strictEqual(fl.table.max, 120);
  assert.strictEqual(d.moves.find((m) => m.mode === 'Ground').table.battle, 30);
  s.powers[0].effects[0].rank = 12;
  assert.ok(R.validate(s).some((w) => /above speed rank 6/.test(w)));
});
test('Homebrew: no attacking while an effect is active — limit checks skip that combination', () => {
  const s = hb({ abilities: { STR: 12, STA: 0, AGL: 0, DEX: 0, FGT: 10, INT: 0, AWE: 0, PRE: 0 },
    powers: [{ uid: 'g', name: 'Ghost', effects: [fx('insubstantial', 4)] }] });
  const d = R.derive(s);
  assert.ok(d.attacks.find((a) => a.key === 'unarmed').blocked);
  const v = R.checkLimits(s).list.find((x) => x.key === 'atk:unarmed');
  assert.ok(v, 'still over the limit while solid'); assert.deepStrictEqual(v.when, []);
});
test('Homebrew: the injury chart gives the worst status a hit reaches', () => {
  const dm = B.compile(SAMPLE).damage;
  assert.strictEqual(dm.statusFor(2), 'ok'); assert.strictEqual(dm.statusFor(5), 'down'); assert.strictEqual(dm.label('down'), 'Down');
});
test('Missing rule sets and unknown effects don’t break the sheet', () => {
  const s = base({ rules: 'not-here', rulesName: 'Their table', powers: [{ uid: 'x', name: 'Odd', effects: [fx('zap-ray', 3)] }] });
  assert.strictEqual(R.totals(s).pw, 3);
  const w = R.validate(s).join('\n');
  assert.ok(/Their table.*aren’t loaded/.test(w)); assert.ok(/isn’t in the core rules/.test(w));
});

test('effect measurements follow the Measurements Table (p.11)', () => {
  R.setRules(null);
  const m = (eff, rank, extra, ctx) => R.effectMeasures(fx(eff, rank, extra), ctx)[0].short;
  assert.strictEqual(m('elongation', 3, null, { size: -2 }), '60 feet');      // rank + size rank (–2)
  assert.strictEqual(m('elongation', 3, null, { size: 0 }), '250 feet');      // bigger with Growth
  assert.strictEqual(m('leaping', 1), '15 feet');                             // rank – 2
  assert.strictEqual(m('flight', 7), '250 MPH');
  assert.strictEqual(m('burrowing', 6), '4 MPH');                             // speed rank – 5
  assert.strictEqual(m('swimming', 8), '120 MPH');                            // speed rank – 2
  assert.strictEqual(m('teleport', 11), '8 miles');
  assert.strictEqual(m('transform', 20), '400 tons');                         // mass rank – 6
  assert.strictEqual(m('immortality', 11), '30 minutes');                     // time rank 19 – rank
  assert.strictEqual(m('shrinking', 12), '6 inches tall');
  assert.strictEqual(R.effectText(fx('leaping', 9)), 'Leaping 9 (1/2 mile)');
});

test('on/off modifiers cover the whole effect; partial modifiers still work (p.187)', () => {
  R.setRules(null);
  const cost = (e) => R.effectCost(e).total;
  // Reflect is a capability: a stale "only 3 ranks" setting is ignored and every rank pays +1.
  assert.strictEqual(cost(fx('deflect', 8, { mods: [{ id: 'reflect', n: 1, to: 3 }] })), 16);
  // Area can be partial: Damage 7 with Area on 4 ranks = 4 × 2 + 3 × 1 = 11 (the Caliber example).
  assert.strictEqual(cost(fx('damage', 7, { mods: [{ id: 'area', n: 1, text: 'Burst', to: 4 }] })), 11);
});

test('custom extras and flaws carry their own name, kind and cost', () => {
  R.setRules(null);
  const e = fx('damage', 5, { mods: [{ id: 'custom-mod', label: 'Glowing', ck: 'e', ct: 'r', cc: 1 }, { id: 'custom-mod', label: 'Loud', ck: 'f', ct: 'f', cc: 2 }] });
  assert.strictEqual(R.effectCost(e).total, 5 * 2 - 2);
  assert.ok(/Glowing/.test(R.effectText(e)) && /Loud/.test(R.effectText(e)));
});


// --- Arrays whose modes hold several effects (p.188: an Alternate Effect can be a set of linked effects)
const mm = (eff, rank, mode, extra) => fx(eff, rank, Object.assign({ mode }, extra || {}));
const groupPower = () => ({ uid: 'gp', name: 'Elemental Control', arrays: [{ uid: 'a1', dynamic: false, active: null, modes: [{ uid: 'fire', name: 'Fire' }, { uid: 'ice', name: 'Ice' }] }], effects: [
  fx('protection', 4),
  mm('damage', 8, 'fire', { mods: [{ id: 'increased-range', n: 1 }] }), // 16
  mm('flight', 2, 'fire'),                                             // 4  → primary worth 20
  mm('affliction', 8, 'ice', { cfg: { resist: 'Fortitude', cond: ['hindered', 'immobile', 'paralyzed'] } }), // 8
  mm('damage', 8, 'ice'),                                              // 8  → worth 16
] });
test('A multi-effect alternate costs 1 point; the primary costs its effects; outside effects add on', () => {
  const pc = R.powerCost(groupPower());
  assert.deepStrictEqual([pc.modes.fire.worth, pc.modes.fire.cost, pc.modes.ice.worth, pc.modes.ice.cost], [20, 20, 16, 1]);
  assert.strictEqual(pc.total, 4 + 20 + 1);
});
test('Dynamic arrays: +1 on the primary, 2 points per alternate', () => {
  const p = groupPower(); p.arrays[0].dynamic = true;
  const pc = R.powerCost(p);
  assert.strictEqual(pc.total, 4 + 21 + 2);
});
test('Every effect of the mode in use is active, and nothing from the others', () => {
  const p = groupPower();
  const on = () => p.effects.map((e) => R.uiActive(p, e));
  assert.deepStrictEqual(on(), [true, true, true, false, false]);
  p.arrays[0].active = 'ice';
  assert.deepStrictEqual(on(), [true, false, false, true, true]);
});
test('An alternate worth more than the primary is flagged', () => {
  const p = groupPower(); p.effects[4].rank = 13; // ice worth 21 > 20
  const w = R.validate(base({ powers: [p] }));
  assert.ok(w.some((x) => /Ice.*at most as much as the primary \(21 > 20/.test(x.text)), w.map(String).join('\n'));
  p.effects[4].rank = 12;
  assert.ok(!R.validate(base({ powers: [p] })).some((x) => /at most as much/.test(x.text)));
});
test('Limit checks try each mode as a whole', () => {
  const sw = R.checkLimits(base({ powers: [groupPower()] })).switches;
  assert.strictEqual(sw.arrays.length, 1);
  assert.deepStrictEqual(sw.arrays[0].members.map((m) => m.effects.length), [2, 2]);
});
test('The stat block lists the primary’s effects, then each alternate on one line', () => {
  const lines = R.powerLines(groupPower(), {});
  assert.strictEqual(lines.length, 1 + 1 + 2 + 1);
  const alt = lines[lines.length - 1];
  assert.ok(alt.alt && alt.indent === 2 && alt.name === 'Ice' && /Affliction 8.*, Damage 8.* • 1 point$/.test(alt.text), alt.text);
});

// Cost is worked out in runs of ranks, not rank by rank: a huge rank (typed or pasted) used to freeze the app.
test('A rank in the billions costs out at once', () => {
  const t0 = Date.now();
  const c = R.effectCost(fx('damage', 1e9));
  assert.strictEqual(c.total, 1e9);
  assert.ok(Date.now() - t0 < 200, `took ${Date.now() - t0}ms`);
});
test('Partial extras and "1 per 2 ranks" cost the same in runs', () => {
  // Area on the first 5 of 10 ranks: 5 × 2 + 5 × 1
  assert.strictEqual(R.effectCost(fx('damage', 10, { mods: [{ id: 'area', n: 1, pick: 'Burst', to: 5 }] })).total, 15);
  // Limited: 1 per 2 ranks, rounded up once over all 7 ranks
  assert.strictEqual(R.effectCost(fx('damage', 7, { mods: [{ id: 'limited', n: 1 }] })).total, 4);
  // both: ranks 1–3 at 1 each, ranks 4–7 at 1 per 2
  assert.strictEqual(R.effectCost(fx('damage', 7, { mods: [{ id: 'limited', n: 1 }, { id: 'area', n: 1, pick: 'Burst', to: 3 }] })).total, 5);
});

// Every ready-made item of equipment costs what the book says (the app builds them the same way: rank, modifiers
// as [id, n, opt, text, to], the rest in cfg).
test('Equipment catalog items cost their book price', () => {
  const D = require('../js/mm/data.js');
  const build = (pe) => Object.assign({ uid: 'q' + (++uid), eff: pe.eff, rank: pe.rank || 1, cfg: Object.assign({}, pe.cfg || {}) },
    { mods: (pe.mods || []).map(([id, n, opt, text, to]) => Object.assign({ id, n: n || 1, opt: opt || 0, text: text || '' }, to ? { to } : {})) });
  const off = [];
  for (const item of D.EQUIPMENT.filter((x) => x.cost != null)) {
    const p = R.migratePower({ uid: 'p', name: item.name, equip: true, effects: item.effects.map(build) });
    const c = R.powerCost(p).total;
    if (c !== item.cost) off.push(`${item.name}: ${c} (book ${item.cost})`);
  }
  assert.deepStrictEqual(off, []);
});
test('Equipment is paid from the Equipment advantage, not character points; a vehicle’s effects aren’t the hero’s', () => {
  const S = base({ advantages: [{ id: 'equipment', ranks: 2 }], powers: [
    R.migratePower({ uid: 'g', name: 'Light Pistol', equip: true, effects: [fx('damage', 3, { mods: [{ id: 'increased-range', n: 1 }] })] }),
    R.migratePower({ uid: 'v', name: 'Car', equip: true, vehicle: { size: 'L', str: 5, tough: 8, def: 0, features: [] }, effects: [fx('damage', 4, { mods: [{ id: 'increased-range', n: 1 }] })] })] });
  const t = R.totals(S);
  assert.strictEqual(t.pw, 0); assert.strictEqual(t.adv, 2);
  assert.deepStrictEqual([t.ep.have, t.ep.used], [10, 6 + (1 + 1 + 1) + 8]);
  assert.deepStrictEqual(R.derive(S).attacks.map((a) => a.name).filter((x) => x !== 'Unarmed'), ['Light Pistol']);
});
test('Headquarters: size, +2 Toughness per point, a point per feature', () => {
  const q = R.hqTraits({ size: 'Medium', tough: 8, features: ['Communications', 'Computer', 'Concealed', 'Garage', 'Gym', 'Living Space', 'Power System', 'Security System'] });
  assert.strictEqual(q.total, 10);   // Abandoned Warehouse, p.229
});

// The archetypes (js/mm/archetypes.js, built by tools/mkarch.js from the book) cost what the book says, category by
// category. The Gadgeteer is a point under: its Force Shield Belt's Removable rounds up under the rules text (–5),
// where the book's sample uses –4.
test('Archetypes match the book’s point totals', () => {
  const A = require('../js/mm/archetypes.js'), off = [];
  for (const a of A) for (const [v, S] of Object.entries(a.sheets)) {
    const t = R.totals(JSON.parse(JSON.stringify(S))), got = [t.ab, t.pw, t.adv, t.sk, t.def];
    const want = a.id === 'gadgeteer' ? [48, 41, 16, 22, 22] : a.book;
    if (got.join() !== want.join()) off.push(`${a.name}${v ? ' / ' + v : ''}: ${got} (book ${a.book})`);
  }
  assert.deepStrictEqual(off, []);
  assert.strictEqual(A.length, 15);
});

// Every archetype is within its power level's limits and has nothing to fix, as a hero starting from one expects.
test('Archetypes are within the PL limits, with no rule issues', () => {
  const A = require('../js/mm/archetypes.js'), off = [];
  for (const a of A) for (const [v, S] of Object.entries(a.sheets)) {
    const c = JSON.parse(JSON.stringify(S)), lim = R.checkLimits(c), w = R.validate(c);
    for (const x of lim.list.concat(w)) off.push(`${a.name}${v ? ' / ' + v : ''}: ${x.text || x}`);
  }
  assert.deepStrictEqual(off, []);
});

// Enhanced Strength, Limited to Lifting (the Paragon, p.43): only for lifting, not damage or the PL limits.
test('Enhanced Strength limited to lifting adds to lifting only', () => {
  const hero = base({ abilities: { STR: 2, STA: 0, AGL: 0, DEX: 0, FGT: 8, INT: 0, AWE: 0, PRE: 0 }, powers: [R.migratePower({ uid: 'ps', name: 'Super-Strength', effects: [
    fx('enhanced-trait', 10, { cfg: { trait: 'ab:STR' } }), fx('enhanced-trait', 2, { cfg: { trait: 'ab:STR' }, mods: [{ id: 'limited', n: 1, text: 'Lifting' }] })] })] });
  const d = R.derive(hero);
  assert.strictEqual(d.ab.STR, 12);
  assert.strictEqual(d.lift, 2);
  assert.strictEqual(R.checkLimits(hero).list.length, 0);   // Unarmed +8, Damage 12: right at the limit of 20
});

// Partial modifiers (p.187): Increased Range on 2 ranks of Damage 3 is Damage 3 close and Damage 2 at range.
test('Increased Range on some ranks splits the range', () => {
  const dmg = fx('damage', 3, { mods: [{ id: 'increased-range', n: 1, to: 2 }] });
  assert.strictEqual(R.effRange(dmg), 'close');
  assert.deepStrictEqual(R.rangeReach(dmg), { range: 'ranged', rank: 2 });
  const whole = fx('damage', 3, { mods: [{ id: 'increased-range', n: 1 }] });
  assert.strictEqual(R.effRange(whole), 'ranged'); assert.strictEqual(R.rangeReach(whole), null);
  const reduced = fx('damage', 3, { mods: [{ id: 'increased-range', n: 1 }, { id: 'reduced-range', n: 1, to: 2 }] });
  assert.strictEqual(R.effRange(reduced), 'close');
  assert.deepStrictEqual(R.rangeReach(reduced), { range: 'ranged', rank: 1 });
  const hero = base({ abilities: { STR: 0, STA: 0, AGL: 0, DEX: 4, FGT: 6, INT: 0, AWE: 0, PRE: 0 }, powers: [R.migratePower({ uid: 'pp', name: 'Punch', effects: [dmg] })] });
  const atk = R.derive(hero).attacks.filter((a) => a.uid === dmg.uid);
  assert.deepStrictEqual(atk.map((a) => [a.range, a.rank, a.attack]), [['close', 3, 6], ['ranged', 2, 4]]);
  assert.ok(R.effectText(dmg, { size: -2 }).includes('ranged at rank 2'));
});

// Strength and Damage (p.153): Strength adds to a Strength-based Damage effect only on the ranks a modifier is
// bought for. The book's daggers are Strength-based Damage 2, Ranged 5: Ranged on the 2 Damage ranks and 3 of
// Strength's.
test('Increased Range on Strength-based Damage covers only the Strength ranks it pays for', () => {
  const thrown = fx('damage', 2, { cfg: { strength: true }, mods: [{ id: 'increased-range', n: 1 }] });
  assert.strictEqual(R.effRange(thrown, false, 4), 'close');
  assert.deepStrictEqual(R.rangeReach(thrown, 4), { range: 'ranged', rank: 2 });
  const daggers = fx('damage', 2, { cfg: { strength: true }, mods: [{ id: 'increased-range', n: 1, str: 3 }] });
  assert.strictEqual(R.effectCost(daggers).total, 7);
  assert.deepStrictEqual(R.rangeReach(daggers, 4), { range: 'ranged', rank: 5 });
  assert.strictEqual(R.effRange(daggers, false, 3), 'ranged');   // (all of a Strength of 3 is covered)
  assert.strictEqual(R.rangeReach(daggers, 3), null);
  const hero = base({ abilities: { STR: 4, STA: 0, AGL: 0, DEX: 2, FGT: 3, INT: 0, AWE: 0, PRE: 0 }, powers: [R.migratePower({ uid: 'pd', name: 'Daggers', effects: [daggers] })] });
  const atk = R.derive(hero).attacks.filter((a) => a.uid === daggers.uid);
  assert.deepStrictEqual(atk.map((a) => [a.range, a.rank]), [['close', 6], ['ranged', 5]]);
  // (not Strength-based: unchanged)
  assert.strictEqual(R.effRange(fx('damage', 2, { mods: [{ id: 'increased-range', n: 1 }] }), false, 4), 'ranged');
});

// --- attack maneuvers (p.249–250)
const atk = (attack, rank, o) => Object.assign({ check: true, attack, rank, resist: 'Toughness', dc: 15 + rank }, o);
const mnv = (a, on, defs = [10, 10]) => { const r = R.maneuverAttack(a, Object.entries(on).map(([id, n]) => ({ id, n })), defs); return [r.attack.attack, r.attack.rank, r.attack.dc, r.trades]; };
test('Maneuvers: each trades the same number both ways', () => {
  assert.deepStrictEqual(mnv(atk(8, 12), { accurate: 5 }), [13, 7, 22, { accurate: 5 }]);
  assert.deepStrictEqual(mnv(atk(8, 12), { power: 5 }), [3, 17, 32, { power: 5 }]);
  assert.deepStrictEqual(mnv(atk(8, 12), { allout: 5 }), [13, 12, 27, { allout: 5 }]);
  assert.deepStrictEqual(mnv(atk(8, 12), { defensive: 2 }), [6, 12, 27, { defensive: 2 }]);
  assert.deepStrictEqual(mnv(atk(8, 12), {}), [8, 12, 27, {}]);
});
test('Maneuvers together never take an attack bonus below +0 or past double', () => {
  assert.deepStrictEqual(mnv(atk(4, 8), { power: 5, defensive: 5 }), [0, 12, 27, { power: 4 }]);
  assert.deepStrictEqual(mnv(atk(8, 8), { power: 5, defensive: 5 }), [0, 13, 28, { power: 5, defensive: 3 }]);
  assert.deepStrictEqual(mnv(atk(4, 8), { accurate: 5, allout: 5 }), [8, 4, 19, { accurate: 4 }]);
  for (let a = -2; a <= 12; a++) for (let r = 0; r <= 12; r++) for (let d = 0; d <= 6; d++) {
    for (const ae of ['accurate', 'power']) for (const ad of ['allout', 'defensive']) {
      const [at, rank, , t] = mnv(atk(a, r), { [ae]: 5, [ad]: 5 }, [d, 10]);
      if (a >= 0) assert.ok(at >= 0 && at <= 2 * a, `${ae}+${ad}: attack ${a} became ${at}`); else assert.strictEqual(at, a);
      assert.ok(rank >= 0 && rank <= 2 * r, `${ae}+${ad}: rank ${r} became ${rank}`);
      assert.ok((t[ad] || 0) <= d, `${ad} traded ${t[ad]} with a defense of ${d}`);
    }
  }
});
test('Maneuvers stay within the active defenses and the effect', () => {
  assert.deepStrictEqual(mnv(atk(8, 3), { power: 5 }), [5, 6, 21, { power: 3 }]);          // an effect no more than doubles
  assert.deepStrictEqual(mnv(atk(8, 3), { accurate: 5 }), [11, 0, 15, { accurate: 3 }]);   // or drops below +0
  assert.deepStrictEqual(mnv(atk(8, 8), { allout: 5 }, [1, 8]), [9, 8, 23, { allout: 1 }]);
  assert.deepStrictEqual(mnv(atk(8, 8), { defensive: 5 }, [8, 2]), [6, 8, 23, { defensive: 2 }]);
  assert.deepStrictEqual(mnv(atk(8, 8), { allout: 5 }, [null, 3]), [11, 8, 23, { allout: 3 }]);   // (an absent one doesn't count)
});
test('Power and Defensive Attack need a resistance check; every maneuver needs an attack check', () => {
  assert.deepStrictEqual(mnv(atk(8, 8, { resist: null }), { power: 5, defensive: 5 }), [8, 8, 23, {}]);
  assert.deepStrictEqual(mnv(atk(8, 8, { resist: null }), { accurate: 2, allout: 2 }), [12, 6, 21, { accurate: 2, allout: 2 }]);
  assert.deepStrictEqual(mnv(atk(null, 8, { check: false }), { accurate: 5, allout: 5 }), [null, 8, 23, {}]);
});
test('Dodge and Parry change by as much as an attack can really trade', () => {
  const on = (id) => [{ id, n: 5 }];
  assert.strictEqual(R.maneuverDefense([atk(2, 8), atk(3, 8)], on('defensive'), [10, 10]), 3);
  assert.strictEqual(R.maneuverDefense([atk(8, 8)], on('allout'), [2, 6]), -2);
  assert.strictEqual(R.maneuverDefense([atk(8, 8, { resist: null })], on('defensive'), [10, 10]), 0);
  assert.strictEqual(R.maneuverDefense([atk(8, 8, { blocked: 'x' })], on('allout'), [10, 10]), 0);
  assert.strictEqual(R.maneuverDefense([], on('allout'), [10, 10]), 0);
  assert.strictEqual(R.maneuverDefense([atk(8, 8)], on('power'), [10, 10]), 0);
});

test('Minion can be taken any number of times, and needs no detail; Sidekick only once', () => {
  const issues = (...ids) => R.validate(base({ advantages: ids.map((id, i) => ({ id, ranks: 1, detail: '', uid: 'a' + i })) })).map((w) => w.text).filter((t) => /Minion|Sidekick/.test(t));
  assert.deepStrictEqual(issues('minion', 'minion', 'minion'), []);
  assert.deepStrictEqual(issues('sidekick'), []);
  assert.ok(/Sidekick is taken more than once/.test(issues('sidekick', 'sidekick').join()));
});

test('A headquarters with an array in it costs the same, and can still be checked', () => {
  const arrays = [{ uid: 'a', modes: [{ uid: 'm1', name: '' }, { uid: 'm2', name: '' }] }];
  const hq = (more) => ({ uid: 'hq', name: 'Base', equip: true, hq: { size: 'Small', tough: 6, features: [] }, effects: [Object.assign(fx('damage', 5), more && { mode: 'm1' })], arrays: more ? arrays : [] });
  assert.strictEqual(R.powerCost(hq(true)).total, R.powerCost(hq(false)).total);
  assert.strictEqual(R.powerCost(hq(true)).modes.m2.cost, 0);
  const s = base({ powers: [hq(true)] });
  assert.ok(Array.isArray(R.validate(s)) && R.checkLimits(s).list);
});

console.log(`\n${n} tests passed`);
