// Builds js/mm/archetypes.js from the book's PL10 archetypes (ch.2) and checks each
// against the book's point totals, printing one line per build. Run: node tools/mkarch.js
const fs = require('fs'), P = require('path').resolve(__dirname, '..');
const R = require(P + '/js/mm/rules.js');
let n = 0; const id = (p) => p + (++n).toString(36);
const fx = (eff, rank, o = {}) => ({ uid: id('e'), eff, rank, mods: (o.mods || []).map(([mid, k, opt, text, to]) => Object.assign({ id: mid, n: k || 1, opt: opt || 0, text: text || '' }, to ? { to } : {})), cfg: o.cfg || {}, label: o.label || '', ...(o.alt ? { alt: o.alt } : {}) });
const pkg = (rank, text, label) => fx('custom', rank, { cfg: { base: 1, pkg: true, text }, label });
const feat = (rank, text, label) => fx('feature', rank, { cfg: { text }, label });
const pw = (name, effects, o = {}) => R.migratePower(Object.assign({ uid: id('p'), name, effects }, o));
const arr = (primary, alts) => { const p = primary; return [p].concat(alts.map((a) => Object.assign(a, { alt: p.uid }))); };
const ab = (STR, AGL, FGT, AWE, STA, DEX, INT, PRE) => ({ STR, AGL, FGT, AWE, STA, DEX, INT, PRE });
const adv = (list) => list.map((x) => typeof x === 'string' ? { id: x, ranks: 1, detail: '' } : { id: x[0], ranks: x[1] || 1, detail: x[2] || '' });
const sk = (list) => list.map(([skill, ranks, spec]) => ({ skill, spec: spec || '', ranks }));
const A = [];
const def = (o) => A.push(o);

def({ id: 'battlesuit', name: 'Battlesuit', blurb: 'A brilliant mind in powered armor: tough, flying and armed with force beams.', book: [30, 84, 8, 12, 16], defs: { Dodge: 8, Parry: 8, Fortitude: 6, Will: 8 },
  abilities: ab(0, 1, 4, 2, 1, 2, 5, 0),
  powers: () => { const str = fx('enhanced-trait', 12, { cfg: { trait: 'ab:STR' }, label: 'Servo Motors' }); return [pw('Battlesuit', [
    fx('protection', 11, { mods: [['impervious', 1]], label: 'Armor' }), fx('flight', 8, { label: 'Boot Jets' }), fx('communication', 2, { cfg: { text: 'Radio' }, label: 'Comm System' }),
    fx('immunity', 0, { cfg: { options: [{ id: 'life' }] }, label: 'Life Support System' }),
    fx('senses', 0, { cfg: { options: [{ id: 'accurate1', text: 'radio' }, { id: 'extended', n: 3 }, { id: 'radio' }, { id: 'darkvision' }, { id: 'direction' }, { id: 'distance' }, { id: 'infravision' }, { id: 'time' }, { id: 'ultra-hearing' }] }, label: 'Sensors' }),
    ...arr(str, [fx('damage', 12, { mods: [['increased-range', 1]], label: 'Force Beams' })]),
    fx('enhanced-trait', 2, { cfg: { trait: 'def:Dodge' }, label: 'Tactical Computer' }), fx('enhanced-trait', 4, { cfg: { trait: 'ab:FGT' } }), fx('enhanced-trait', 2, { cfg: { trait: 'adv:ranged-attack' } })], { removable: 1 })]; },
  advantages: adv(['accurate-attack', 'improvised-tools', 'inventor', ['ranged-attack', 4], ['second-chance', 1, 'Technology checks']]),
  skills: sk([['Expertise', 5, 'Science'], ['Insight', 4], ['Perception', 3], ['Persuasion', 4], ['Technology', 8]]),
  choices: 'Expertise: Business, Engineering or Science.' });

const constructOpts = { Soldier: () => fx('damage', 10, { mods: [['increased-range', 1]], label: 'Built-in Weapon' }), Elemental: () => fx('damage', 10, { mods: [['increased-range', 1]], label: 'Elemental Control' }),
  'Undead Revenant': () => [fx('immortality', 5), fx('regeneration', 10)], Wraith: () => fx('insubstantial', 4) };
def({ id: 'construct', name: 'Construct', blurb: 'An artificial being: robot, golem or revenant. Strong, armored, and immune to what troubles the living.', book: [54, 67, 6, 9, 14], defs: { Dodge: 9, Parry: 9, Will: 9 },
  abilities: ab(11, 3, 9, 1, 0, 3, 5, 0), absent: { STA: true },
  variants: Object.keys(constructOpts), variantLabel: 'Option',
  powers: (v) => [pw('Armored', [fx('protection', 11, { mods: [['impervious', 1, 0, '', 6]] })]), pw('Unliving', [fx('immunity', 0, { cfg: { options: [{ id: 'fort-effects' }] } })]),
    pw(v || 'Soldier', [].concat(constructOpts[v || 'Soldier']()))],
  advantages: adv(['eidetic-memory', ['ranged-attack', 5]]),
  skills: sk([['Investigation', 2], ['Perception', 5], ['Persuasion', 4], ['Technology', 5], ['Vehicles', 2]]) });

def({ id: 'crime-fighter', name: 'Crime Fighter', blurb: 'No powers, just training, gadgets and a utility belt. Fights crime from the shadows.', book: [84, 0, 12, 39, 15], defs: { Dodge: 12, Parry: 12, Fortitude: 6, Will: 10 },
  abilities: ab(3, 6, 12, 4, 3, 6, 4, 4),
  powers: () => { const fb = pkg(12, 'Ranged Burst Area Dazzle 3 (visual and auditory)', 'Flash-Bangs'); return [
    pw('Commlink', [feat(1, 'Commlink')], { equip: true }), pw('Costume', [fx('protection', 2)], { equip: true }),
    pw('Grapple Gun', [fx('movement', 0, { cfg: { options: [{ id: 'swinging' }] } })], { equip: true }),
    pw('Utility Belt', arr(fb, [pkg(4, 'Ranged Cloud Area Concealment Attack 4 (visual)', 'Smoke Pellets'), pkg(4, 'Ranged Cloud Area Affliction 4 (Fortitude; dazed, stunned, asleep)', 'Sleep Gas Pellets'),
      pkg(4, 'Strength-based Damage 1, Ranged 4', 'Boomerangs')]), { equip: true })]; },
  advantages: adv([['defensive-roll', 3], ['equipment', 4], 'uncanny-dodge', 'agile-feint', 'assessment', 'power-attack', ['takedown', 1]]),
  skills: sk([['Acrobatics', 6], ['Athletics', 6], ['Close Combat', 2, 'Unarmed'], ['Deception', 6], ['Expertise', 4, 'Streetwise'], ['Insight', 6], ['Intimidation', 8], ['Investigation', 8], ['Perception', 6],
    ['Ranged Combat', 8, 'Thrown'], ['Sleight of Hand', 4], ['Stealth', 8], ['Technology', 2], ['Vehicles', 4]]),
  choices: 'Four optional advantages (here Agile Feint, Assessment, Power Attack, Takedown); the book lists more, and Gimmick, Sentinel and Vehicle options.' });

def({ id: 'energy-controller', name: 'Energy Controller', blurb: 'Commands one kind of energy: blasts, flight, a force field and an aura of power.', book: [36, 79, 5, 15, 15], defs: { Dodge: 8, Parry: 4, Fortitude: 7, Will: 8 },
  abilities: ab(1, 4, 4, 2, 2, 3, 0, 2),
  powers: () => { const ec = fx('damage', 12, { mods: [['increased-range', 1]] }); return [
    pw('Energy Aura', [fx('damage', 3, { mods: [['reaction', 1, 1]] })]),
    pw('Energy Control', arr(ec, [fx('damage', 8, { mods: [['increased-range', 1], ['area', 1, 0, 'Burst']], label: 'Energy Burst' }), fx('move-object', 12, { label: 'Energy Grip' }),
      fx('affliction', 12, { cfg: { resist: 'Fortitude', cond: ['impaired', 'disabled', 'unaware'] }, mods: [['increased-range', 1]], label: 'Dazzling Flash' })])),
    pw('Energy Immunity', [fx('immunity', 0, { cfg: { options: [{ id: 'damage-desc', text: 'own energy type' }] } })]),
    pw('Flight', [fx('flight', 7)]), pw('Force Field', [fx('protection', 10, { mods: [['impervious', 1], ['sustained-p', 1]] })]), pw('Quick Change', [feat(1, 'Transform into costume as a free action')])]; },
  advantages: adv(['accurate-attack', 'all-out-attack', 'power-attack', ['precise-attack', 1, 'Ranged; Cover'], 'taunt']),
  skills: sk([['Acrobatics', 6], ['Deception', 7], ['Insight', 4], ['Perception', 4], ['Persuasion', 4], ['Ranged Combat', 5, 'Energy Control']]),
  choices: 'The kind of energy, and three Alternate Effects of Energy Control (here a burst, a grip and a dazzle).' });

def({ id: 'gadgeteer', name: 'Gadgeteer', blurb: 'A genius inventor with a blaster, a force-shield belt and a jetpack.', book: [48, 42, 16, 22, 22], defs: { Dodge: 8, Parry: 8, Fortitude: 7, Will: 10 }, bookNote: 'Force Shield Belt’s Removable: the rules round up (–5), the book’s sample uses –4.',
  abilities: ab(0, 2, 4, 5, 0, 3, 10, 0),
  powers: () => { const bl = fx('damage', 12, { mods: [['increased-range', 1]] }); return [
    pw('Blaster', arr(bl, [fx('affliction', 12, { cfg: { resist: 'Fortitude', cond: ['impaired', 'disabled', 'unaware'] }, mods: [['increased-range', 1], ['cumulative', 1], ['limited', 1, 0, 'One Sense']], label: 'Dazzle' })]), { removable: 2 }),
    pw('Force Shield Belt', [fx('protection', 10, { mods: [['impervious', 1], ['sustained-p', 1], ['precise', 1]] })], { removable: 1 }),
    pw('Jetpack', [fx('flight', 5)], { removable: 1 }), pw('Quick-Thinking', [fx('quickness', 4, { mods: [['limited', 1, 0, 'Mental Tasks']] })])]; },
  advantages: adv(['beginners-luck', ['defensive-roll', 2], 'eidetic-memory', ['improved-initiative', 1], 'improvised-tools', ['inspire', 2], 'inventor', ['luck', 1], ['ranged-attack', 5], ['skill-mastery', 1, 'Technology']]),
  skills: sk([['Expertise', 5, 'Engineering'], ['Expertise', 10, 'Science'], ['Insight', 5], ['Investigation', 4], ['Perception', 5], ['Technology', 10], ['Vehicles', 5]]) });

def({ id: 'martial-artist', name: 'Martial Artist', blurb: 'A master of unarmed combat: fast, precise and very hard to hit.', book: [70, 0, 31, 30, 19], defs: { Dodge: 13, Parry: 13, Fortitude: 11, Will: 9 },
  abilities: ab(4, 6, 13, 5, 3, 4, 0, 0), powers: () => [],
  advantages: adv(['accurate-attack', 'agile-feint', 'all-out-attack', 'assessment', 'chokehold', ['daze', 1, 'Intimidation'], 'defensive-attack', ['defensive-roll', 4], ['evasion', 1], ['improved-critical', 1, 'Unarmed'], 'improved-defense',
    'improved-disarm', 'improved-grab', ['improved-initiative', 1], 'improved-smash', 'improved-trip', 'instant-up', 'move-by-action', 'power-attack', ['precise-attack', 1, 'Close, Concealment'], 'prone-fighting', 'redirect',
    'seize-initiative', ['skill-mastery', 1, 'Acrobatics'], ['takedown', 1], 'trance', 'uncanny-dodge', 'weapon-break']),
  skills: sk([['Acrobatics', 10], ['Athletics', 10], ['Close Combat', 3, 'Unarmed'], ['Expertise', 5, 'Philosophy'], ['Insight', 8], ['Intimidation', 8], ['Perception', 8], ['Stealth', 8]]) });

def({ id: 'mimic', name: 'Mimic', blurb: 'Copies the powers and skills of whoever they touch.', book: [32, 84, 1, 12, 21], defs: { Dodge: 8, Parry: 8, Fortitude: 8, Will: 8 },
  abilities: ab(1, 1, 8, 1, 1, 1, 1, 2),
  powers: () => [pw('Mimic', [fx('variable', 12, { cfg: { text: 'Duplicating a subject’s traits' }, mods: [['action-v', 1, 0], ['increased-duration', 1, 1], ['limited', 1, 0, 'One Subject'], ['resistible', 1, 0, 'Dodge']] })])],
  advantages: adv(['assessment']), skills: sk([['Deception', 6], ['Expertise', 4, 'Pop Culture'], ['Insight', 8], ['Perception', 6]]) });

def({ id: 'mystic', name: 'Mystic', blurb: 'A sorcerer: astral projection, mystic senses and a repertoire of spells.', book: [42, 64, 8, 14, 22], defs: { Dodge: 8, Parry: 6, Fortitude: 6, Will: 13 },
  abilities: ab(0, 1, 4, 6, 0, 3, 3, 4),
  powers: () => { const ap = fx('remote-sensing', 10, { cfg: { tier: 2, text: 'Visual, auditory, mental; physical body is defenseless' }, mods: [['subtle', 1, 1]] }); const sc = fx('damage', 12, { mods: [['increased-range', 1]], label: 'Mystic Blast' }); return [
    // (the book's alternate here is two effects at once: Levitation and Mystic Shield, in one mode)
    (() => { const m1 = id('m'), m2 = id('m'); ap.mode = m1; const lev = Object.assign(fx('flight', 4, { label: 'Levitation' }), { mode: m2 }), sh = Object.assign(fx('protection', 12, { mods: [['impervious', 1], ['sustained-p', 1]], label: 'Mystic Shield' }), { mode: m2 });
      return R.migratePower({ uid: id('p'), name: 'Astral Projection', effects: [ap, lev, sh], arrays: [{ uid: id('a'), dynamic: false, active: m2, modes: [{ uid: m1, name: 'Astral Projection' }, { uid: m2, name: 'Levitation and Mystic Shield' }] }] }); })(),
    pw('Mystic Senses', [fx('senses', 0, { cfg: { options: [{ id: 'awareness', text: 'Magic' }, { id: 'radius1', text: 'Magical Awareness' }] } })]),
    pw('Spellcasting', arr(sc, [fx('affliction', 12, { cfg: { resist: 'Will', cond: ['dazed', 'stunned', 'incapacitated'] }, mods: [['increased-range', 1]], label: 'Binding Spell' }), fx('move-object', 12, { label: 'Eldritch Hand' }),
      fx('illusion', 6, { cfg: { tier: 2 }, label: 'Glamour' }), fx('teleport', 6, { label: 'Gateway' }), fx('nullify', 12, { label: 'Dispel' })]))]; },   // (Nullify is ranged already: +8 attack + 12 = the PL 10 limit)
  advantages: adv(['fearless', ['ranged-attack', 5], 'ritualist', 'trance']),
  skills: sk([['Expertise', 10, 'Magic'], ['Insight', 6], ['Intimidation', 4], ['Perception', 4], ['Sleight of Hand', 4]]),
  choices: 'Five spells as Alternate Effects of Spellcasting (here a binding, a hand, a glamour, a gateway and a dispel).' });

def({ id: 'paragon', name: 'Paragon', blurb: 'The classic flying brick: super-strong, nearly invulnerable, and fast.', book: [36, 84, 1, 17, 12], defs: { Dodge: 8, Parry: 8, Fortitude: 12, Will: 8 },
  abilities: ab(2, 3, 8, 1, 2, 1, 0, 1),
  powers: () => [pw('Flight', [fx('flight', 9)]),
    pw('Invulnerability', [fx('enhanced-trait', 10, { cfg: { trait: 'ab:STA' } }), fx('immunity', 0, { cfg: { options: [{ id: 'life' }] } }), pkg(12, 'Impervious Toughness 12', 'Impervious')]),
    pw('Super-Speed', [fx('quickness', 2)]),
    pw('Super-Strength', [fx('enhanced-trait', 10, { cfg: { trait: 'ab:STR' } }), fx('enhanced-trait', 2, { cfg: { trait: 'ab:STR' }, mods: [['limited', 1, 0, 'Lifting']], label: 'Lifting' })])],
  advantages: adv(['power-attack']), skills: sk([['Expertise', 7, 'Current Events'], ['Insight', 6], ['Perception', 8], ['Persuasion', 6], ['Ranged Combat', 7, 'Throwing']]) });

def({ id: 'powerhouse', name: 'Powerhouse', blurb: 'Raw strength and endurance: leaps, shockwaves and shrugging off almost anything.', book: [36, 85, 3, 16, 10], defs: { Dodge: 6, Parry: 6, Fortitude: 14, Will: 6 },
  abilities: ab(4, 1, 6, 1, 4, 1, 0, 1),
  powers: () => { const sw = fx('damage', 10, { mods: [['area', 1, 0, 'Burst'], ['limited', 1, 0, 'Both on the ground']] }); return [
    pw('Shockwave', arr(sw, [pkg(10, 'Burst Area Affliction 10 (Fortitude; vulnerable, defenseless), Instant Recovery, Limited Degree, Limited to the ground', 'Groundstrike')])),
    pw('Leaping', [fx('leaping', 10)]),
    pw('Super-Stamina', [fx('enhanced-trait', 10, { cfg: { trait: 'ab:STA' } }), pkg(12, 'Immunity 12 (cold and heat damage, fatigue, pressure)', 'Immunity'), pkg(12, 'Impervious Toughness 12', 'Impervious')]),
    pw('Super-Strength', [fx('enhanced-trait', 8, { cfg: { trait: 'ab:STR' } }), fx('enhanced-trait', 4, { cfg: { trait: 'ab:STR' }, mods: [['limited', 1, 0, 'Lifting']], label: 'Lifting' })])]; },
  advantages: adv(['all-out-attack', 'power-attack', ['ultimate-effort', 1, 'Toughness checks']]),
  skills: sk([['Close Combat', 2, 'Unarmed'], ['Expertise', 6, 'Construction'], ['Insight', 5], ['Intimidation', 7], ['Perception', 5], ['Ranged Combat', 7, 'Throwing']]) });

def({ id: 'psychic', name: 'Psychic', blurb: 'Telepathy and telekinesis: reads minds, moves objects and blasts with thought.', book: [32, 78, 1, 12, 26], defs: { Dodge: 8, Parry: 8, Fortitude: 6, Will: 13 },
  bookNote: 'Will: the book lists 14 but its defense points pay for 13. Telepathic Illusion: the book adds Selective, which would make it worth 24 points, more than the 20-point Telepathy it’s an Alternate Effect of (p.189), so it’s built without it.',
  abilities: ab(0, 1, 2, 6, 0, 2, 2, 3),
  powers: () => { const mr = fx('mind-reading', 5); const com = fx('communication', 2, { cfg: { text: 'Mental' }, mods: [['area-c', 1]] }); return [
    pw('Mental Awareness', [fx('senses', 0, { cfg: { options: [{ id: 'awareness', text: 'Mental' }, { id: 'radius1', text: 'Mental' }] } })]),
    pw('Telekinesis', [fx('move-object', 8, { mods: [['accurate', 4]] })]), pw('Telekinetic Field', [fx('protection', 12, { mods: [['impervious', 1], ['sustained-p', 1]] })]),
    pw('Telekinetic Levitation', [fx('flight', 5)]),
    // (the book's Telepathy is Mind Reading Linked to Mental Communication: both are its primary, worth 20)
    (() => { const t = pw('Telepathy', arr(mr, [fx('illusion', 4, { cfg: { tier: 4 }, label: 'Telepathic Illusion' }),
      fx('damage', 5, { mods: [['increased-range', 2], ['alternate-resistance', 1, 0, 'Will']], label: 'Mental Blast' })]).concat([Object.assign(com, { mode: undefined })]));
      com.mode = mr.mode; return t; })()]; },
  advantages: adv([['ultimate-effort', 1, 'Will defense']]), skills: sk([['Expertise', 6, 'Psychology'], ['Insight', 6], ['Perception', 4], ['Persuasion', 8]]),
  choices: 'Mind Control (Affliction 5, Cumulative, Perception Range) can replace the Telepathic Illusion.' });

def({ id: 'shapeshifter', name: 'Shapeshifter', blurb: 'Takes any shape: animal, monster or anyone else.', book: [38, 72, 5, 13, 22], defs: { Dodge: 8, Parry: 8, Fortitude: 8, Will: 10 },
  abilities: ab(1, 2, 6, 2, 2, 2, 1, 3),
  powers: () => [pw('Shapeshift', [fx('variable', 9, { cfg: { text: 'Assuming different shapes' }, mods: [['action-v', 1, 0]] })])],
  advantages: adv([['defensive-roll', 3], 'move-by-action', 'taunt']), skills: sk([['Close Combat', 4, 'Unarmed'], ['Deception', 6], ['Expertise', 4, 'Zoology'], ['Perception', 6], ['Stealth', 6]]) });

def({ id: 'speedster', name: 'Speedster', blurb: 'Faster than anything: a blur of attacks, running on water and up walls.', book: [36, 67, 5, 25, 17], defs: { Dodge: 15, Parry: 15, Fortitude: 10, Will: 10 },
  bookNote: 'Improved Initiative 3 comes from the Super-Speed power (Enhanced Initiative), as the book’s point totals count it.',
  abilities: ab(2, 4, 4, 1, 2, 3, 0, 2),
  powers: () => { const fa = fx('damage', 3, { cfg: { strength: true }, mods: [['multiattack', 1], ['selective', 1]] }); return [
    pw('Fast Attack', arr(fa, [fx('damage', 3, { cfg: { strength: true }, mods: [['area', 1, 0, 'Burst'], ['selective', 1]], label: 'Whirlwind' })]).concat([feat(4, 'Multiattack and Selective also cover the 2 ranks of Strength (Damage 5 in all)', 'on 5 Damage')])),
    pw('Fast Defense', [fx('enhanced-trait', 11, { cfg: { trait: 'def:Dodge' } }), fx('enhanced-trait', 11, { cfg: { trait: 'def:Parry' } })]),
    pw('Super-Speed', [fx('enhanced-trait', 3, { cfg: { trait: 'adv:improved-initiative' } }), fx('quickness', 10), fx('speed', 15)]),
    pw('Run on Water', [fx('movement', 0, { cfg: { options: [{ id: 'water1' }] }, mods: [['limited', 1, 0, 'While moving']] })]),
    pw('Run up Walls', [fx('movement', 0, { cfg: { options: [{ id: 'wall2' }] }, mods: [['limited', 1, 0, 'While moving']] })])]; },
  advantages: adv([['defensive-roll', 3], 'instant-up', 'move-by-action']),
  skills: sk([['Acrobatics', 4], ['Athletics', 8], ['Close Combat', 6, 'Unarmed'], ['Deception', 6], ['Expertise', 6, 'Science'], ['Perception', 8], ['Ranged Combat', 6, 'Thrown'], ['Technology', 6]]) });

const warriorOpts = { Leaping: () => [fx('leaping', 10)], Fast: () => [fx('quickness', 5), fx('speed', 5)], 'Wind-Riding': () => [fx('flight', 5)],
  Aquatic: () => [fx('immunity', 0, { cfg: { options: [{ id: 'suff1', text: 'drowning' }] } }), fx('swimming', 6), fx('movement', 0, { cfg: { options: [{ id: 'env-adapt', text: 'aquatic' }] } }), fx('senses', 0, { cfg: { options: [{ id: 'low-light' }] } })],
  'Super-Senses': () => [fx('senses', 0, { cfg: { options: [{ id: 'accurate1', text: 'hearing' }, { id: 'analytical1', text: 'hearing' }, { id: 'danger' }, { id: 'extended', text: 'hearing' }, { id: 'extended', text: 'vision' }, { id: 'counters-ill', text: 'hearing' }, { id: 'tracking', text: 'vision' }, { id: 'ultra-hearing' }] } })] };
def({ id: 'warrior', name: 'Warrior', blurb: 'A mighty fighter from a warrior culture: strong, skilled and fearless.', book: [94, 12, 14, 18, 12], defs: { Dodge: 10, Parry: 10, Fortitude: 10, Will: 10 },
  abilities: ab(10, 6, 10, 4, 8, 4, 1, 4), variants: Object.keys(warriorOpts), variantLabel: 'Power',
  powers: (v) => [pw('Super-Strength', [fx('enhanced-trait', 2, { cfg: { trait: 'ab:STR' }, mods: [['limited', 1, 0, 'Lifting']] })]), pw(v || 'Leaping', warriorOpts[v || 'Leaping']())],
  advantages: adv(['agile-feint', ['defensive-roll', 2], 'move-by-action', 'power-attack', ['ranged-attack', 4], ['takedown', 1], 'accurate-attack', 'all-out-attack', 'fearless', 'tracking']),
  skills: sk([['Acrobatics', 6], ['Athletics', 5], ['Expertise', 4, 'Tactics'], ['Insight', 6], ['Intimidation', 5], ['Perception', 6], ['Stealth', 4]]),
  choices: 'Four optional advantages (here Accurate Attack, All-out Attack, Fearless, Tracking); Strong Warrior and Weapon Warrior options.' });

def({ id: 'weapon-master', name: 'Weapon Master', blurb: 'An expert with a chosen weapon, plus a motorcycle and a couple of edges.', book: [50, 10, 17, 45, 28], defs: { Dodge: 12, Parry: 14, Fortitude: 8, Will: 9 },
  abilities: ab(3, 5, 7, 1, 2, 5, 0, 2),
  powers: () => [pw('Healing Factor', [fx('regeneration', 5)]), pw('Urban Acrobat', [fx('leaping', 1), fx('movement', 0, { cfg: { options: [{ id: 'safe-fall' }, { id: 'swinging' }] } })]),
    pw('Sword', [fx('damage', 2, { cfg: { strength: true } }), feat(13, 'Multiattack 5, Penetrating 5, Improved Defense, Improved Disarm, Improved Smash', 'Mastery')], { equip: true }),
    pw('Motorcycle', [fx('speed', 6)], { equip: true, vehicle: { size: 'M', str: 1, tough: 8, def: 0, features: [] } })],
  advantages: adv([['defensive-roll', 4], ['equipment', 5], ['evasion', 1], ['improved-critical', 1, 'Sword'], 'accurate-attack', 'agile-feint', 'assessment', ['improved-initiative', 1], 'power-attack', ['takedown', 1]]),
  skills: sk([['Acrobatics', 8], ['Athletics', 8], ['Close Combat', 6, 'Sword'], ['Deception', 8], ['Expertise', 6, 'Streetwise'], ['Expertise', 8, 'Weapons'], ['Intimidation', 6], ['Investigation', 6], ['Perception', 8],
    ['Ranged Combat', 8, 'Thrown'], ['Sleight of Hand', 6], ['Stealth', 8], ['Vehicles', 4]]),
  choices: 'Two powers (here Healing Factor and Urban Acrobat), the weapon (here a sword: bow, daggers, gun or whip instead), and six optional advantages.' });

// ---- build, check against the book, write
const out = [], report = [];
for (const a of A) for (const v of (a.variants || [null])) {
  const S = { v: 2, name: a.name, pl: 10, budget: 150, abilities: a.abilities, absent: a.absent || {}, defenses: { Dodge: 0, Parry: 0, Fortitude: 0, Toughness: 0, Will: 0 }, skills: a.skills, advantages: a.advantages, powers: a.powers(v), track: { bruise: 0, conds: [] } };
  const d0 = R.derive(S);
  for (const [k, total] of Object.entries(a.defs)) S.defenses[k] = Math.max(0, total - (d0.defs[k] || 0));
  const t = R.totals(S), got = [t.ab, t.pw, t.adv, t.sk, t.def];
  const ok = got.every((x, i) => x === a.book[i]);
  report.push(`${ok ? 'ok ' : 'OFF'} ${a.name}${v ? ' / ' + v : ''}: ${got.join(' ')} = ${t.total}   book ${a.book.join(' ')}   ep ${t.ep.used}/${t.ep.have}`);
  if (!v || v === a.variants[0]) out.push({ id: a.id, name: a.name, book: a.book, blurb: a.blurb, choices: a.choices || '', bookNote: a.bookNote || '', variants: a.variants || null, variantLabel: a.variantLabel || null,
    sheets: Object.fromEntries((a.variants || [null]).map((vv) => { const SS = { v: 2, name: a.name, pl: 10, budget: 150, abilities: a.abilities, absent: a.absent || {}, defenses: Object.assign({}, S.defenses), skills: a.skills, advantages: a.advantages, powers: a.powers(vv), track: { bruise: 0, conds: [] } };
      const dd = R.derive(SS); for (const [k, total] of Object.entries(a.defs)) SS.defenses[k] = Math.max(0, total - (dd.defs[k] || 0) + SS.defenses[k]); return [vv || '', SS]; })) });
}
console.log(report.join('\n'));
fs.writeFileSync(P + '/js/mm/archetypes.js', `// The core rulebook's power level 10 archetypes (Chapter 2), ready to start a hero from.
// Generated from the book's stat blocks and checked against its point totals (see tests/rules.test.js; rebuild with tools/mkarch.js). Where
// the book has the player choose (a power, advantages, alternate effects), the first or most typical choice is
// filled in and \`choices\` says what else the book offers. \`sheets\` holds one character per variant ('' when
// there are none), in the app's save format.
/* eslint-disable */
var MMARCH = ${JSON.stringify(out)};
if (typeof module !== 'undefined') module.exports = MMARCH;
`);
