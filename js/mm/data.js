// Rules database: Open Game Content (see LICENSE.txt).
// Page numbers are the printed page numbers in the core rulebook.
/* eslint-disable */
var MMDATA = (function () {

  const ABILITIES = [
    { id: 'STR', name: 'Strength' }, { id: 'STA', name: 'Stamina' },
    { id: 'AGL', name: 'Agility' },  { id: 'DEX', name: 'Dexterity' },
    { id: 'FGT', name: 'Fighting' }, { id: 'INT', name: 'Intellect' },
    { id: 'AWE', name: 'Awareness' },{ id: 'PRE', name: 'Presence' },
  ];

  // buy: whether ranks can be bought directly (Toughness can't, p.111)
  const DEFENSES = [
    { id: 'Parry', ab: 'FGT', buy: true },
    { id: 'Dodge', ab: 'AGL', buy: true },
    { id: 'Toughness', ab: 'STA', buy: false },
    { id: 'Fortitude', ab: 'STA', buy: true },
    { id: 'Will', ab: 'AWE', buy: true },
  ];

  // spec: skill needs a specialty (one row per specialty)
  const SKILLS = [
    { id: 'Acrobatics', ab: 'AGL' }, { id: 'Athletics', ab: 'STR' },
    { id: 'Close Combat', ab: 'FGT', spec: true, ex: ['Unarmed', 'Swords', 'Knives', 'Staffs', 'Whips', 'Improvised Weapons'] },
    { id: 'Deception', ab: 'PRE' },
    { id: 'Expertise', ab: 'INT', spec: true, ex: ['Business', 'Civics', 'Current Events', 'Magic', 'Popular Culture', 'Science', 'Streetwise', 'Tactics', 'Theology & Philosophy', 'Criminal', 'Medicine', 'Military', 'Art', 'History', 'Law'] },
    { id: 'Insight', ab: 'AWE' }, { id: 'Intimidation', ab: 'PRE' }, { id: 'Investigation', ab: 'INT' },
    { id: 'Perception', ab: 'AWE' }, { id: 'Persuasion', ab: 'PRE' },
    { id: 'Ranged Combat', ab: 'DEX', spec: true, ex: ['Guns', 'Throwing', 'Bows', 'Thrown Weapons', 'Energy Blast'] },
    { id: 'Sleight of Hand', ab: 'DEX' }, { id: 'Stealth', ab: 'AGL' }, { id: 'Technology', ab: 'INT' },
    { id: 'Treatment', ab: 'INT' }, { id: 'Vehicles', ab: 'DEX' },
  ];

  // ---------------------------------------------------------------- ADVANTAGES (ch.5)
  // ranked: can take ranks; max: max ranks (number or 'halfPL'); multi: can be taken
  // several times with different details; detail: what the detail field is for;
  // grants: per-rank bonuses fed into the rest of the sheet.
  const ADVANTAGES = [
    // Combat
    { id: 'accurate-attack', name: 'Accurate Attack', type: 'Combat', page: 131, desc: 'Trade up to –5 effect DC for up to +5 attack bonus.' },
    { id: 'all-out-attack', name: 'All-out Attack', type: 'Combat', page: 131, desc: 'Trade up to –5 active defenses for up to +5 attack bonus.' },
    { id: 'chokehold', name: 'Chokehold', type: 'Combat', page: 134, desc: 'Suffocate an opponent you have successfully grabbed and restrained.' },
    { id: 'close-attack', name: 'Close Attack', type: 'Combat', ranked: true, page: 134, desc: '+1 bonus to close attack checks per rank. Total attack bonus is still limited by power level.', grants: { closeAttack: 1 } },
    { id: 'defensive-attack', name: 'Defensive Attack', type: 'Combat', page: 134, desc: 'Trade up to –5 attack bonus for up to +5 to Dodge and Parry.' },
    { id: 'defensive-roll', name: 'Defensive Roll', type: 'Combat', ranked: true, page: 135, desc: '+1 Toughness per rank as an active defense (lost when vulnerable or defenseless). Total Toughness is still limited by power level.', grants: { toughness: 1 } },
    { id: 'evasion', name: 'Evasion', type: 'Combat', ranked: true, max: 2, page: 135, desc: '+2 circumstance bonus (+5 at rank 2) to Dodge checks against area effects.' },
    { id: 'fast-grab', name: 'Fast Grab', type: 'Combat', page: 136, desc: 'Make a free grab check after hitting with an unarmed attack.' },
    { id: 'favored-environment', name: 'Favored Environment', type: 'Combat', multi: true, detail: 'Environment', suggest: ['In the air', 'Underwater', 'In space', 'Extreme heat', 'Extreme cold', 'Jungle', 'Urban'], page: 136, desc: '+2 circumstance bonus to attack or active defenses in your favored environment (not limited by PL).' },
    { id: 'grabbing-finesse', name: 'Grabbing Finesse', type: 'Combat', page: 136, desc: 'Use Dexterity instead of Strength for grab attacks; not vulnerable while grabbing.' },
    { id: 'improved-aim', name: 'Improved Aim', type: 'Combat', page: 136, desc: 'Double circumstance bonuses for aiming (+10 close/adjacent, +5 ranged).' },
    { id: 'improved-critical', name: 'Improved Critical', type: 'Combat', ranked: true, max: 4, multi: true, detail: 'Attack', page: 136, desc: '+1 critical threat range with one attack per rank (max threat range 16–20).' },
    { id: 'improved-defense', name: 'Improved Defense', type: 'Combat', page: 136, desc: '+2 circumstance bonus to active defenses when you take the defend action.' },
    { id: 'improved-disarm', name: 'Improved Disarm', type: 'Combat', page: 136, desc: 'No penalty to disarm; opponent can’t disarm you in return.' },
    { id: 'improved-grab', name: 'Improved Grab', type: 'Combat', page: 137, desc: 'Grab with one arm; not vulnerable while grabbing.' },
    { id: 'improved-hold', name: 'Improved Hold', type: 'Combat', page: 137, desc: 'Opponents you grab get –5 to escape.' },
    { id: 'improved-initiative', name: 'Improved Initiative', type: 'Combat', ranked: true, page: 137, desc: '+4 bonus to initiative checks per rank.', grants: { initiative: 4 } },
    { id: 'improved-smash', name: 'Improved Smash', type: 'Combat', page: 137, desc: 'No penalty to attack checks to hit held objects.' },
    { id: 'improved-trip', name: 'Improved Trip', type: 'Combat', page: 137, desc: 'No penalty to trip; you choose which skill your opponent defends with.' },
    { id: 'improvised-weapon', name: 'Improvised Weapon', type: 'Combat', ranked: true, page: 137, desc: 'Use Close Combat: Unarmed with improvised weapons; each rank after the first adds +1 damage with them (limited by PL).' },
    { id: 'move-by-action', name: 'Move-by Action', type: 'Combat', page: 139, desc: 'Move both before and after your standard action.' },
    { id: 'power-attack', name: 'Power Attack', type: 'Combat', page: 139, desc: 'Trade up to –5 attack bonus for up to +5 effect bonus.' },
    { id: 'precise-attack', name: 'Precise Attack', type: 'Combat', ranked: true, max: 4, detail: 'Close/Ranged + Cover/Concealment', page: 139, desc: 'Ignore cover or concealment penalties with close or ranged attacks; one combination per rank.' },
    { id: 'prone-fighting', name: 'Prone Fighting', type: 'Combat', page: 139, desc: 'No penalties for fighting while prone.' },
    { id: 'quick-draw', name: 'Quick Draw', type: 'Combat', page: 139, desc: 'Draw a weapon as a free action.' },
    { id: 'ranged-attack', name: 'Ranged Attack', type: 'Combat', ranked: true, page: 139, desc: '+1 bonus to ranged attack checks per rank. Total attack bonus is still limited by power level.', grants: { rangedAttack: 1 } },
    { id: 'redirect', name: 'Redirect', type: 'Combat', page: 139, desc: 'Use Deception to redirect a missed attack at another adjacent target.' },
    { id: 'set-up', name: 'Set-up', type: 'Combat', ranked: true, page: 140, desc: 'Transfer the benefit of a combat interaction skill use to one ally per rank.' },
    { id: 'takedown', name: 'Takedown', type: 'Combat', ranked: true, max: 2, page: 140, desc: 'Free extra attack when you incapacitate a minion (rank 2: non-adjacent minions).' },
    { id: 'throwing-mastery', name: 'Throwing Mastery', type: 'Combat', ranked: true, page: 140, desc: '+1 damage per rank with thrown weapons (limited by PL); throw harmless objects as weapons.' },
    { id: 'uncanny-dodge', name: 'Uncanny Dodge', type: 'Combat', page: 141, desc: 'Not vulnerable when surprised or caught off-guard.' },
    { id: 'weapon-bind', name: 'Weapon Bind', type: 'Combat', page: 141, desc: 'Free disarm attempt when you successfully defend against a close weapon attack.' },
    { id: 'weapon-break', name: 'Weapon Break', type: 'Combat', page: 141, desc: 'Free smash attack when you successfully defend against a close weapon attack.' },
    // Fortune
    { id: 'beginners-luck', name: 'Beginner’s Luck', type: 'Fortune', page: 134, desc: 'Spend a victory point to gain 5 temporary ranks in a skill (with 4 or fewer ranks).' },
    { id: 'inspire', name: 'Inspire', type: 'Fortune', ranked: true, max: 5, page: 137, desc: 'Spend a victory point to grant allies +1 circumstance bonus per rank (ignores PL).' },
    { id: 'leadership', name: 'Leadership', type: 'Fortune', page: 138, desc: 'Spend a victory point to remove dazed, fatigued, or stunned from an ally.' },
    { id: 'luck', name: 'Luck', type: 'Fortune', ranked: true, max: 'halfPL', page: 139, desc: 'Re-roll a die roll once per rank per session. Maximum rank is half the series PL.' },
    { id: 'seize-initiative', name: 'Seize Initiative', type: 'Fortune', page: 139, desc: 'Spend a victory point to go first in initiative order.' },
    { id: 'ultimate-effort', name: 'Ultimate Effort', type: 'Fortune', multi: true, detail: 'Check', suggest: ['Ultimate Aim', 'Ultimate Resistance (Toughness)', 'Ultimate Resistance (Will)', 'Ultimate Skill'], page: 140, desc: 'Spend a victory point to treat a specific check as a roll of 20.' },
    // General
    { id: 'assessment', name: 'Assessment', type: 'General', page: 132, desc: 'Use Insight to learn an opponent’s combat bonuses.' },
    { id: 'benefit', name: 'Benefit', type: 'General', ranked: true, multi: true, detail: 'Benefit', suggest: ['Alternate Identity', 'Ambidexterity', 'Cipher', 'Diplomatic Immunity', 'Security Clearance', 'Status', 'Wealth'], page: 134, desc: 'A significant perquisite or fringe benefit (e.g. Wealth 1–5, Security Clearance).' },
    { id: 'diehard', name: 'Diehard', type: 'General', page: 135, desc: 'Automatically stabilize when dying.' },
    { id: 'eidetic-memory', name: 'Eidetic Memory', type: 'General', page: 135, desc: 'Total recall; +5 circumstance bonus to remember things; Expertise as if trained.' },
    { id: 'equipment', name: 'Equipment', type: 'General', ranked: true, page: 135, desc: '5 points of equipment (incl. vehicles and headquarters) per rank.' },
    { id: 'extraordinary-effort', name: 'Extraordinary Effort', type: 'General', page: 135, desc: 'Gain two benefits when using extra effort (at double the cost).' },
    { id: 'fearless', name: 'Fearless', type: 'General', page: 136, desc: 'Immune to fear effects.' },
    { id: 'great-endurance', name: 'Great Endurance', type: 'General', page: 136, desc: '+5 on checks involving endurance (fatigue, breath, hunger, heat/cold, suffocation).' },
    { id: 'instant-up', name: 'Instant Up', type: 'General', page: 138, desc: 'Stand from prone as a free action.' },
    { id: 'interpose', name: 'Interpose', type: 'General', page: 138, desc: 'Take an attack meant for an ally within your movement range.' },
    { id: 'minion', name: 'Minion', type: 'General', ranked: true, multi: true, detail: 'Minion', page: 139, desc: 'Gain a follower or minion with (15 × rank) character points.' },
    { id: 'second-chance', name: 'Second Chance', type: 'General', multi: true, detail: 'Hazard', suggest: ['Falling', 'Being tripped', 'Traps', 'Mind control', 'Technology checks'], page: 139, desc: 'Re-roll a failed check against a specific hazard once.' },
    { id: 'sidekick', name: 'Sidekick', type: 'General', ranked: true, page: 140, desc: 'Gain a sidekick with (5 × rank) character points.' },
    { id: 'teamwork', name: 'Teamwork', type: 'General', page: 140, desc: '+5 bonus to support team checks, aid, and team attacks.' },
    { id: 'trance', name: 'Trance', type: 'General', page: 140, desc: 'Enter a deathlike trance that slows bodily functions.' },
    // Skill
    { id: 'agile-feint', name: 'Agile Feint', type: 'Skill', page: 131, desc: 'Feint using Acrobatics or movement speed rank.' },
    { id: 'animal-empathy', name: 'Animal Empathy', type: 'Skill', page: 131, desc: 'Use interaction skills normally with animals.' },
    { id: 'artificer', name: 'Artificer', type: 'Skill', page: 131, desc: 'Use Expertise: Magic to create temporary magical devices.' },
    { id: 'attractive', name: 'Attractive', type: 'Skill', ranked: true, max: 2, page: 132, desc: '+2 (rank 2: +5) circumstance bonus to Deception/Persuasion based on looks. Not counted against PL.' },
    { id: 'connected', name: 'Connected', type: 'Skill', page: 134, desc: 'Call in assistance or favors with a Persuasion check.' },
    { id: 'contacts', name: 'Contacts', type: 'Skill', page: 134, desc: 'Make an initial Investigation check to gather information in one minute.' },
    { id: 'daze', name: 'Daze', type: 'Skill', multi: true, detail: 'Skill', suggest: ['Deception', 'Intimidation'], page: 134, desc: 'Use Deception or Intimidation to daze an opponent. Take twice to have both.' },
    { id: 'fascinate', name: 'Fascinate', type: 'Skill', multi: true, detail: 'Skill', suggest: ['Deception', 'Intimidation', 'Persuasion'], page: 136, desc: 'Use an interaction skill to entrance others.' },
    { id: 'favored-foe', name: 'Favored Foe', type: 'Skill', multi: true, detail: 'Foe', suggest: ['Aliens', 'Animals', 'Constructs', 'Mutants', 'Undead', 'Soldiers', 'Police'], page: 136, desc: '+2 circumstance bonus to Deception, Intimidation, Insight and Perception against a type of opponent.' },
    { id: 'hide-in-plain-sight', name: 'Hide in Plain Sight', type: 'Skill', page: 136, desc: 'Hide while observed without needing a diversion.' },
    { id: 'improvised-tools', name: 'Improvised Tools', type: 'Skill', page: 137, desc: 'No penalty for using skills without proper tools.' },
    { id: 'inventor', name: 'Inventor', type: 'Skill', page: 138, desc: 'Use Technology to create temporary devices.' },
    { id: 'jack-of-all-trades', name: 'Jack-of-all-trades', type: 'Skill', page: 138, desc: 'Use any skill untrained.' },
    { id: 'languages', name: 'Languages', type: 'Skill', ranked: true, detail: 'Languages', page: 138, desc: 'Speak and understand additional languages (1 at rank 1, doubling each rank).' },
    { id: 'ritualist', name: 'Ritualist', type: 'Skill', page: 139, desc: 'Use Expertise: Magic to create and perform rituals.' },
    { id: 'skill-mastery', name: 'Skill Mastery', type: 'Skill', multi: true, detail: 'Skill', suggest: 'skills', page: 140, desc: 'Make routine checks with one skill under any conditions.' },
    { id: 'startle', name: 'Startle', type: 'Skill', page: 140, desc: 'Use Intimidation to feint in combat.' },
    { id: 'taunt', name: 'Taunt', type: 'Skill', page: 140, desc: 'Use Deception to demoralize in combat.' },
    { id: 'tracking', name: 'Tracking', type: 'Skill', page: 140, desc: 'Use Perception to follow tracks.' },
    { id: 'well-informed', name: 'Well-informed', type: 'Skill', page: 141, desc: 'Immediate Investigation or Persuasion check to know something about a subject.' },
  ];

  // ---------------------------------------------------------------- MODIFIERS (ch.6 p.187–203)
  // k: 'e' extra / 'f' flaw.  t: 'r' per-rank / 'f' flat.  c: cost per application.
  // max: number of applications allowed (1 if omitted, 'rank' = up to effect rank).
  // opts: alternative costs [{l, c}].  pick: list to choose from (stored as m.text).
  // dur: duration it sets.  rng: range steps (+ up, – down).  attack: makes a personal effect an attack.
  const GENERAL_MODS = [
    // Extras
    { id: 'accurate', name: 'Accurate', k: 'e', t: 'f', c: 1, max: 'rank', page: 188, desc: '+2 to attack checks per rank (limited by PL).', acc: 2 },
    { id: 'affects-corporeal', name: 'Affects Corporeal', k: 'e', t: 'f', c: 1, max: 'rank', page: 188, desc: 'Effect works on corporeal beings while you are incorporeal, at rank equal to this extra.' },
    { id: 'affects-insubstantial', name: 'Affects Insubstantial', k: 'e', t: 'f', opts: [{ l: 'Half rank', c: 1 }, { l: 'Full rank', c: 2 }], page: 188, desc: 'Effect works on insubstantial targets.' },
    { id: 'affects-objects', name: 'Affects Objects', k: 'e', t: 'r', opts: [{ l: 'Objects and creatures', c: 1 }, { l: 'Objects only', c: 0 }], page: 188, desc: 'Fortitude-resisted effect works on objects.' },
    { id: 'affects-others', name: 'Affects Others', k: 'e', t: 'r', opts: [{ l: 'You and others', c: 1 }, { l: 'Others only', c: 0 }], others: true, page: 188, desc: 'Personal effect can be granted to others by touch.' },
    { id: 'alternate-resistance', name: 'Alternate Resistance', k: 'e', t: 'r', opts: [{ l: 'Easier to fail', c: 1 }, { l: 'Equivalent', c: 0 }], pick: ['Dodge', 'Fortitude', 'Parry', 'Toughness', 'Will'], altResist: true, page: 190, desc: 'Effect is resisted by a different defense.' },
    { id: 'area', name: 'Area', k: 'e', t: 'r', c: 1, max: 20, pick: ['Burst', 'Cloud', 'Cone', 'Cylinder', 'Line', 'Perception', 'Shapeable'], area: true, page: 190, desc: 'Effect fills an area; no attack check, targets get a Dodge check for half effect. Extra ranks enlarge the area.' },
    { id: 'attack', name: 'Attack', k: 'e', t: 'r', c: 0, pick: ['Dodge', 'Fortitude', 'Will'], attack: true, page: 192, desc: 'Personal effect becomes a close-range attack on others.' },
    { id: 'contagious', name: 'Contagious', k: 'e', t: 'r', c: 1, page: 192, desc: 'Effect spreads to anyone who touches the target.' },
    { id: 'dimensional', name: 'Dimensional', k: 'e', t: 'f', c: 1, max: 3, page: 192, desc: 'Works on targets in other dimensions (1: one, 2: related group, 3: any).' },
    { id: 'extended-range', name: 'Extended Range', k: 'e', t: 'f', c: 1, max: 'rank', page: 192, desc: 'Doubles a ranged effect’s range categories per rank.' },
    { id: 'feature-extra', name: 'Feature', k: 'e', t: 'f', c: 1, max: 'rank', page: 192, desc: 'Adds a minor capability or benefit to the effect.' },
    { id: 'homing', name: 'Homing', k: 'e', t: 'f', c: 1, max: 'rank', page: 193, desc: 'Ranged attack gets an extra attack check on following rounds per rank.' },
    { id: 'impervious', name: 'Impervious', k: 'e', t: 'r', c: 1, page: 193, desc: 'Defense ignores effects with rank ≤ half the Impervious rank (rounded up).' },
    { id: 'increased-duration', name: 'Increased Duration', k: 'e', t: 'r', c: 1, opts: [{ l: 'Instant → Concentration', c: 1, dur: 'concentration' }, { l: 'Sustained → Continuous', c: 1, dur: 'continuous' }], page: 193, desc: 'Improves the effect’s duration.' },
    { id: 'increased-mass', name: 'Increased Mass', k: 'e', t: 'f', c: 1, max: 'rank', page: 193, desc: '+1 mass rank carried or affected per rank.' },
    { id: 'increased-range', name: 'Increased Range', k: 'e', t: 'r', c: 1, max: 2, rng: 1, page: 193, desc: 'Close → ranged (1 rank), ranged → perception (1 rank). Close → perception is 2 ranks.' },
    { id: 'incurable', name: 'Incurable', k: 'e', t: 'f', c: 1, page: 193, desc: 'Healing and Regeneration cannot remove the effect’s results.' },
    { id: 'indirect', name: 'Indirect', k: 'e', t: 'f', c: 1, max: 4, page: 193, desc: 'Effect can originate from a point other than you (1–4 ranks of flexibility).' },
    { id: 'innate', name: 'Innate', k: 'e', t: 'f', c: 1, page: 194, desc: 'Effect cannot be Nullified.' },
    { id: 'insidious', name: 'Insidious', k: 'e', t: 'f', c: 1, page: 194, desc: 'The result of the effect is hard to detect.' },
    { id: 'multiattack', name: 'Multiattack', k: 'e', t: 'r', c: 1, page: 195, desc: 'Hit several targets or one target multiple times (DC bonus is not limited by PL).' },
    { id: 'penetrating', name: 'Penetrating', k: 'e', t: 'f', c: 1, max: 'rank', page: 195, desc: 'Overcomes Impervious resistance up to this rank.' },
    { id: 'precise', name: 'Precise', k: 'e', t: 'f', c: 1, page: 195, desc: 'Effect can perform delicate, precise tasks.' },
    { id: 'reach', name: 'Reach', k: 'e', t: 'f', c: 1, max: 'rank', page: 195, desc: 'Close effect reaches 5 feet further per rank.' },
    { id: 'reaction', name: 'Reaction', k: 'e', t: 'r', opts: [{ l: 'From free action', c: 1 }, { l: 'From standard action', c: 3 }], page: 195, desc: 'Effect works automatically as a reaction to a trigger.' },
    { id: 'reversible', name: 'Reversible', k: 'e', t: 'f', c: 1, page: 196, desc: 'Remove the effect’s results at will as a free action.' },
    { id: 'ricochet', name: 'Ricochet', k: 'e', t: 'f', c: 1, max: 'rank', page: 196, desc: 'Bounce the attack off surfaces once per rank.' },
    { id: 'secondary-effect', name: 'Secondary Effect', k: 'e', t: 'r', c: 1, page: 196, desc: 'Instant effect hits the target again the following round.' },
    { id: 'selective', name: 'Selective', k: 'e', t: 'r', c: 1, page: 196, desc: 'Choose who is affected (mostly for area effects).' },
    { id: 'sleep', name: 'Sleep', k: 'e', t: 'r', c: 0, page: 196, desc: 'Targets are left asleep instead of incapacitated.' },
    { id: 'split', name: 'Split', k: 'e', t: 'f', c: 1, max: 'rank', page: 196, desc: 'Split the effect’s ranks between an extra target per rank.' },
    { id: 'subtle', name: 'Subtle', k: 'e', t: 'f', opts: [{ l: 'Hard to notice', c: 1 }, { l: 'Undetectable', c: 2 }], page: 196, desc: 'Effect is less noticeable or undetectable.' },
    { id: 'sustained', name: 'Sustained', k: 'e', t: 'r', c: 0, dur: 'sustained', page: 196, desc: 'Permanent effect becomes sustained: can be switched off and boosted with extra effort.' },
    { id: 'triggered', name: 'Triggered', k: 'e', t: 'f', c: 1, max: 'rank', page: 196, desc: 'Instant effect can be set to go off later; one use per rank.' },
    { id: 'variable-descriptor', name: 'Variable Descriptor', k: 'e', t: 'f', opts: [{ l: 'Closely related group', c: 1 }, { l: 'Broad group', c: 2 }], page: 197, desc: 'Change the effect’s descriptors at will.' },
    // Flaws
    { id: 'check-required', name: 'Check Required', k: 'f', t: 'f', c: -1, max: 'rank', page: 198, desc: 'Must succeed on a check (DC 10, +1 per extra rank) to use the effect.' },
    { id: 'concentration', name: 'Concentration', k: 'f', t: 'r', c: -1, dur: 'concentration', page: 199, desc: 'Sustained effect requires a standard action each turn.' },
    { id: 'diminished-range', name: 'Diminished Range', k: 'f', t: 'f', c: -1, max: 3, page: 199, desc: 'Reduces short/medium/long ranges (max 3 ranks).' },
    { id: 'distracting', name: 'Distracting', k: 'f', t: 'r', c: -1, page: 199, desc: 'You are vulnerable while using the effect.' },
    { id: 'fades', name: 'Fades', k: 'f', t: 'r', c: -1, page: 199, desc: 'Effect loses 1 rank per use (or per round).' },
    { id: 'feedback', name: 'Feedback', k: 'f', t: 'r', c: -1, page: 200, desc: 'You take damage when the effect’s manifestation is damaged.' },
    { id: 'grab-based', name: 'Grab-Based', k: 'f', t: 'r', c: -1, page: 200, desc: 'Requires a successful grab to use.' },
    { id: 'inaccurate', name: 'Inaccurate', k: 'f', t: 'f', c: -1, max: 'rank', page: 200, desc: '–2 to attack checks per rank.', acc: -2 },
    { id: 'increased-action', name: 'Increased Action', k: 'f', t: 'r', c: -1, max: 3, page: 200, desc: 'Using the effect takes a longer action (–1 per step).' },
    { id: 'limited', name: 'Limited', k: 'f', t: 'r', c: -1, max: 3, page: 200, desc: 'Effect loses about half its usefulness (describe the limit).' },
    { id: 'noticeable', name: 'Noticeable', k: 'f', t: 'f', c: -1, page: 200, desc: 'Continuous or permanent effect is noticeable.' },
    { id: 'permanent', name: 'Permanent', k: 'f', t: 'r', c: -1, dur: 'permanent', page: 200, desc: 'Continuous effect becomes permanent; can’t be turned off or boosted with extra effort.' },
    { id: 'quirk', name: 'Quirk', k: 'f', t: 'f', c: -1, max: 'rank', page: 200, desc: 'A minor nuisance attached to the effect.' },
    { id: 'reduced-range', name: 'Reduced Range', k: 'f', t: 'r', c: -1, max: 2, rng: -1, page: 201, desc: 'Effect’s range drops one step per rank.' },
    { id: 'resistible', name: 'Resistible', k: 'f', t: 'r', c: -1, pick: ['Dodge', 'Fortitude', 'Toughness', 'Will'], page: 202, desc: 'Effect gains a resistance check.' },
    { id: 'sense-dependent', name: 'Sense-Dependent', k: 'f', t: 'r', c: -1, page: 202, desc: 'Target must perceive the effect for it to work.' },
    { id: 'side-effect', name: 'Side Effect', k: 'f', t: 'r', opts: [{ l: 'On failure', c: -1 }, { l: 'Always', c: -2 }], page: 202, desc: 'Failing (or using) the effect causes a problem for you.' },
    { id: 'tiring', name: 'Tiring', k: 'f', t: 'r', c: -1, page: 202, desc: 'Using the effect causes a level of fatigue.' },
    { id: 'uncontrolled', name: 'Uncontrolled', k: 'f', t: 'r', c: -1, page: 203, desc: 'The GM controls when and how the effect works.' },
    { id: 'unreliable', name: 'Unreliable', k: 'f', t: 'r', c: -1, page: 203, desc: 'Effect only works on an 11+ (or 5 uses).' },
  ];

  // ---------------------------------------------------------------- EFFECT OPTIONS
  const AFFLICTION_CONDITIONS = [
    ['dazed', 'entranced', 'fatigued', 'hindered', 'impaired', 'vulnerable'],
    ['compelled', 'defenseless', 'disabled', 'exhausted', 'immobile', 'prone', 'stunned'],
    ['asleep', 'controlled', 'incapacitated', 'paralyzed', 'transformed', 'unaware'],
  ];

  const IMMUNITY_OPTS = [
    { id: 'aging', l: 'Aging', r: 1 }, { id: 'disease', l: 'Disease', r: 1 }, { id: 'poison', l: 'Poison', r: 1 },
    { id: 'env', l: 'Environmental condition', r: 1, text: 'cold, heat, high pressure, radiation or vacuum' },
    { id: 'suff1', l: 'Suffocation (one type)', r: 1, text: 'e.g. breathe underwater' },
    { id: 'starve', l: 'Starvation & thirst', r: 1 }, { id: 'sleep', l: 'Need for sleep', r: 1 },
    { id: 'rare', l: 'Rare descriptor', r: 1, text: 'e.g. own powers' },
    { id: 'crit', l: 'Critical hits', r: 2 }, { id: 'suff', l: 'Suffocation (all)', r: 2 },
    { id: 'uncommon', l: 'Uncommon descriptor', r: 2, text: 'e.g. chemical, gravitic' },
    { id: 'alteration', l: 'Alteration effects', r: 5 }, { id: 'sensory', l: 'Sensory Afflictions', r: 5 },
    { id: 'emotion', l: 'Emotion effects', r: 5 }, { id: 'entrap', l: 'Entrapment (grabs, snares, bonds)', r: 5 },
    { id: 'fatigue', l: 'Fatigue effects', r: 5 }, { id: 'interaction', l: 'Interaction skills', r: 5 },
    { id: 'damage-desc', l: 'Damage of one descriptor', r: 5, text: 'e.g. fire, bullets, cold' },
    { id: 'common', l: 'Common descriptor (all effects)', r: 10, text: 'e.g. fire, cold, electricity' },
    { id: 'life', l: 'Life Support', r: 10 },
    { id: 'very-common', l: 'Very common descriptor', r: 20, text: 'e.g. bludgeoning, energy' },
    { id: 'fort-effects', l: 'All Fortitude effects', r: 30 }, { id: 'will-effects', l: 'All Will effects', r: 30 },
    { id: 'tough-effects', l: 'All Toughness effects', r: 80 },
  ];

  const SENSES_OPTS = [
    { id: 'accurate1', l: 'Accurate (one sense)', r: 2, text: 'sense' }, { id: 'accurate', l: 'Accurate (sense type)', r: 4, text: 'sense type' },
    { id: 'acute1', l: 'Acute (one sense)', r: 1, text: 'sense' }, { id: 'acute', l: 'Acute (sense type)', r: 2, text: 'sense type' },
    { id: 'analytical1', l: 'Analytical (one sense)', r: 1, text: 'sense' }, { id: 'analytical', l: 'Analytical (sense type)', r: 2, text: 'sense type' },
    { id: 'awareness', l: 'Awareness', r: 1, text: 'descriptor, e.g. magic' }, { id: 'comm-link', l: 'Communication Link', r: 1, text: 'with whom' },
    { id: 'counters-conc', l: 'Counters Concealment (one descriptor)', r: 2, text: 'descriptor' }, { id: 'counters-all', l: 'Counters Concealment (all)', r: 5 },
    { id: 'counters-ill', l: 'Counters Illusion', r: 2 }, { id: 'danger', l: 'Danger Sense', r: 1 }, { id: 'darkvision', l: 'Darkvision', r: 2 },
    { id: 'detect', l: 'Detect (touch)', r: 1, text: 'what' }, { id: 'detect-r', l: 'Detect (ranged)', r: 2, text: 'what' },
    { id: 'direction', l: 'Direction Sense', r: 1 }, { id: 'distance', l: 'Distance Sense', r: 1 },
    { id: 'extended', l: 'Extended (×10 range per rank)', r: 1, text: 'sense', rep: true },
    { id: 'infravision', l: 'Infravision', r: 1 }, { id: 'low-light', l: 'Low-Light Vision', r: 1 },
    { id: 'micro', l: 'Microscopic Vision (1 dust … 4 atomic)', r: 1, rep: true, max: 4 },
    { id: 'penetrates', l: 'Penetrates Concealment', r: 4, text: 'sense' },
    { id: 'postcog', l: 'Postcognition', r: 4 }, { id: 'postcog-l', l: 'Postcognition (past lives only)', r: 2 }, { id: 'precog', l: 'Precognition', r: 4 },
    { id: 'radio', l: 'Radio', r: 1 }, { id: 'radius1', l: 'Radius (one sense)', r: 1, text: 'sense' }, { id: 'radius', l: 'Radius (sense type)', r: 2, text: 'sense type' },
    { id: 'ranged', l: 'Ranged', r: 1, text: 'sense' }, { id: 'rapid1', l: 'Rapid (one sense, ×10 per rank)', r: 1, text: 'sense', rep: true },
    { id: 'rapid', l: 'Rapid (sense type, ×10 per 2 ranks)', r: 2, text: 'sense type', rep: true },
    { id: 'time', l: 'Time Sense', r: 1 }, { id: 'tracking', l: 'Tracking (speed –1)', r: 1, text: 'sense' }, { id: 'tracking2', l: 'Tracking (full speed)', r: 2, text: 'sense' },
    { id: 'ultra-hearing', l: 'Ultra-Hearing', r: 1 }, { id: 'ultravision', l: 'Ultravision', r: 1 },
  ];

  const MOVEMENT_OPTS = [
    { id: 'dim1', l: 'Dimension Travel (one dimension)', r: 1 }, { id: 'dim2', l: 'Dimension Travel (related group)', r: 2 }, { id: 'dim3', l: 'Dimension Travel (any)', r: 3 },
    { id: 'env-adapt', l: 'Environmental Adaptation', r: 1, text: 'environment' },
    { id: 'perm1', l: 'Permeate (speed –2)', r: 1 }, { id: 'perm2', l: 'Permeate (speed –1)', r: 2 }, { id: 'perm3', l: 'Permeate (full speed)', r: 3 },
    { id: 'safe-fall', l: 'Safe Fall', r: 1 }, { id: 'slithering', l: 'Slithering', r: 1 },
    { id: 'space1', l: 'Space Travel (planets)', r: 1 }, { id: 'space2', l: 'Space Travel (star systems)', r: 2 }, { id: 'space3', l: 'Space Travel (galaxies)', r: 3 },
    { id: 'sure-footed', l: 'Sure-Footed (per rank)', r: 1, rep: true }, { id: 'swinging', l: 'Swinging', r: 1 },
    { id: 'time1', l: 'Time Travel (one fixed point)', r: 1 }, { id: 'time2', l: 'Time Travel (past or future)', r: 2 }, { id: 'time3', l: 'Time Travel (any time)', r: 3 },
    { id: 'trackless', l: 'Trackless (per sense type)', r: 1, rep: true, text: 'sense type' },
    { id: 'wall1', l: 'Wall-crawling (speed –1)', r: 1 }, { id: 'wall2', l: 'Wall-crawling (full speed)', r: 2 },
    { id: 'water1', l: 'Water-Walking', r: 1 }, { id: 'water2', l: 'Water-Walking (can lie prone)', r: 2 },
  ];

  const COMPREHEND_OPTS = [
    { id: 'animals1', l: 'Animals (speak to or understand)', r: 1 }, { id: 'animals2', l: 'Animals (both)', r: 2 },
    { id: 'lang1', l: 'Languages (speak or understand)', r: 1 }, { id: 'lang2', l: 'Languages (both)', r: 2 },
    { id: 'lang3', l: 'Languages (everyone understands you)', r: 3 }, { id: 'read', l: 'Read comprehended languages', r: 1 },
    { id: 'machines', l: 'Machines', r: 2 }, { id: 'objects', l: 'Objects', r: 2 }, { id: 'plants', l: 'Plants', r: 2 },
    { id: 'spirits1', l: 'Spirits (perceive)', r: 1 }, { id: 'spirits2', l: 'Spirits (be understood)', r: 2 },
  ];

  const CONCEALMENT_OPTS = [
    { id: 'vis1', l: 'One visual sense (e.g. normal sight)', r: 2, text: 'sense' }, { id: 'vis', l: 'All visual senses', r: 4 },
    { id: 'aud1', l: 'One auditory sense', r: 1, text: 'sense' }, { id: 'aud', l: 'All auditory senses', r: 2 },
    { id: 'olf1', l: 'One olfactory sense', r: 1, text: 'sense' }, { id: 'olf', l: 'All olfactory senses', r: 2 },
    { id: 'rad1', l: 'One radio sense', r: 1, text: 'sense' }, { id: 'rad', l: 'All radio senses', r: 2 },
    { id: 'men1', l: 'One mental sense', r: 1, text: 'sense' }, { id: 'men', l: 'All mental senses', r: 2 },
    { id: 'spc1', l: 'One special sense', r: 1, text: 'sense' }, { id: 'spc', l: 'All special senses', r: 2 },
  ];

  // Environment: options contribute cost per rank, not ranks
  const ENVIRONMENT_OPTS = [
    { id: 'cold1', l: 'Cold (intense)', c: 1 }, { id: 'cold2', l: 'Cold (extreme)', c: 2 },
    { id: 'heat1', l: 'Heat (intense)', c: 1 }, { id: 'heat2', l: 'Heat (extreme)', c: 2 },
    { id: 'impede1', l: 'Impede Movement (–1 speed)', c: 1 }, { id: 'impede2', l: 'Impede Movement (–2 speed)', c: 2 },
    { id: 'light1', l: 'Light (reduce darkness)', c: 1 }, { id: 'light2', l: 'Light (bright as day)', c: 2 },
    { id: 'vis1', l: 'Visibility (–2 Perception)', c: 1 }, { id: 'vis2', l: 'Visibility (–5 Perception)', c: 2 },
  ];

  const SENSE_TIERS = [
    { l: '1 sense type', c: 1 }, { l: '2 sense types (or visual)', c: 2 }, { l: '3 sense types', c: 3 },
    { l: '4 sense types', c: 4 }, { l: 'All sense types', c: 5 },
  ];

  // ---------------------------------------------------------------- EFFECTS
  // range: personal|close|ranged|perception|rank. dur: instant|sustained|continuous|concentration|permanent.
  // resist: defense used to resist (effects that target others are PL-limited).
  // dc: base DC (rank + dc). ui: special config controls. mods: effect-specific modifiers.
  const m = (id, name, k, t, c, desc, extra) => Object.assign({ id, name, k, t, c, desc }, extra || {});

  const EFFECTS = [
    { id: 'affliction', name: 'Affliction', type: 'Attack', action: 'standard', range: 'close', dur: 'instant', resist: 'Fortitude', resistChoice: ['Fortitude', 'Will'], dc: 10, cost: 1, page: 149, ui: ['resist', 'conditions', 'attackSkill'],
      desc: 'Impose conditions by degree of failure (resist Fortitude or Will, DC 10 + rank).',
      mods: [
        m('concentration-x', 'Concentration', 'e', 'r', 1, 'Keep forcing new resistance checks with a standard action each turn.'),
        m('cumulative', 'Cumulative', 'e', 'r', 1, 'Further degrees add to existing ones.'),
        m('extra-condition', 'Extra Condition', 'e', 'r', 1, 'Impose an additional condition per degree.', { max: 3 }),
        m('progressive', 'Progressive', 'e', 'r', 2, 'Failed checks to recover worsen the condition by a degree.'),
        m('instant-recovery', 'Instant Recovery', 'f', 'r', -1, 'Target recovers automatically at the end of the round the duration ends.'),
        m('limited-degree', 'Limited Degree', 'f', 'r', -1, 'Limited to two degrees (one degree with 2 applications).', { max: 2 }),
      ] },
    { id: 'burrowing', name: 'Burrowing', type: 'Movement', action: 'free', range: 'personal', dur: 'sustained', cost: 1, page: 151,
      desc: 'Burrow through soil at speed rank – 5 (–1 more for clay, –2 more for rock).',
      mods: [m('penetrating-b', 'Penetrating', 'e', 'r', 1, 'Dig through Impervious materials.'), m('ranged-b', 'Ranged', 'e', 'r', 1, 'Create tunnels at a distance or grant Burrowing at range.', { max: 2 }), m('limited-b', 'Limited', 'f', 'r', -1, 'Only certain materials.')] },
    { id: 'communication', name: 'Communication', type: 'Sensory', action: 'free', range: 'rank', dur: 'sustained', cost: 4, page: 151, maxRank: 5, ui: ['text'], textLabel: 'Medium',
      desc: 'Communicate over distance: 1 within 100 ft, 2 within a mile, 3 statewide, 4 worldwide, 5 anywhere.',
      mods: [m('area-c', 'Area', 'e', 'r', 1, 'Broadcast to every receiver in range.'), m('rapid', 'Rapid', 'e', 'f', 1, '10× faster communication per rank.', { max: 'rank' }), m('selective-c', 'Selective', 'e', 'r', 1, 'Choose receivers within an Area broadcast.'), m('limited-c', 'Limited', 'f', 'r', -1, 'Only members of a particular group.')] },
    { id: 'comprehend', name: 'Comprehend', type: 'Sensory', action: 'none', range: 'personal', dur: 'permanent', cost: 2, page: 152, rankFrom: 'options', options: COMPREHEND_OPTS,
      desc: 'Understand animals, languages, machines, objects, plants, or spirits.',
      mods: [m('type', 'Type', 'f', 'r', -1, 'Only a broad type of subject (–2 for a narrow type).', { opts: [{ l: 'Broad type', c: -1 }, { l: 'Narrow type', c: -2 }] })] },
    { id: 'concealment', name: 'Concealment', type: 'Sensory', action: 'free', range: 'personal', dur: 'sustained', cost: 2, page: 153, rankFrom: 'options', options: CONCEALMENT_OPTS,
      desc: 'Total concealment from chosen senses (visual senses cost double; tactile is not possible).',
      mods: [
        m('precise-c', 'Precise', 'e', 'f', 1, 'Vary concealment at will.'),
        m('blending', 'Blending', 'f', 'r', -1, 'Only works while moving at ground speed –1 or slower.'),
        m('partial', 'Partial', 'f', 'r', -1, 'Partial rather than total concealment.'),
        m('passive', 'Passive', 'f', 'r', -1, 'Ends when you make an attack or effect check.'),
      ] },
    { id: 'create', name: 'Create', type: 'Control', action: 'standard', range: 'ranged', dur: 'sustained', cost: 2, page: 154,
      desc: 'Form solid objects with volume rank and Toughness equal to rank.',
      mods: [
        m('continuous-cr', 'Continuous', 'e', 'r', 1, 'Objects remain until destroyed or dismissed.', { dur: 'continuous' }),
        m('impervious-cr', 'Impervious', 'e', 'r', 1, 'Objects have Impervious Toughness.'),
        m('innate-cr', 'Innate', 'e', 'f', 1, 'Continuous/permanent objects cannot be nullified.'),
        m('movable', 'Movable', 'e', 'r', 1, 'Move objects with Move Object at your Create rank.'),
        m('precise-cr', 'Precise', 'e', 'f', 1, 'Detailed objects with moving parts.'),
        m('selective-cr', 'Selective', 'e', 'r', 1, 'Objects can be selectively solid or transparent to attacks.'),
        m('stationary', 'Stationary', 'e', 'r', 0, 'Objects hang immobile in the air.'),
        m('tether', 'Tether', 'e', 'f', 1, 'Move your objects with your own Strength.'),
        m('permanent-cr', 'Permanent', 'f', 'r', 0, 'Objects last until destroyed; can’t be dismissed or repaired.', { dur: 'permanent' }),
        m('proportional', 'Proportional', 'f', 'r', -1, 'Volume + Toughness together equal rank.'),
      ] },
    { id: 'damage', name: 'Damage', type: 'Attack', action: 'standard', range: 'close', dur: 'instant', resist: 'Toughness', dc: 15, cost: 1, page: 156, ui: ['strength', 'attackSkill'],
      desc: 'Inflict damage (Toughness vs. DC 15 + rank). Can be Strength-based, adding your Strength.' },
    { id: 'deflect', name: 'Deflect', type: 'Defense', action: 'standard', range: 'ranged', dur: 'instant', cost: 1, page: 157,
      desc: 'Use your Deflect rank in place of an active defense to defend others at range.',
      mods: [m('reflect', 'Reflect', 'e', 'r', 1, 'Reflect deflected attacks back at the attacker.'), m('redirect', 'Redirect', 'e', 'r', 1, 'Redirect deflected attacks at any target (requires Reflect).')] },
    { id: 'elongation', name: 'Elongation', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 1, page: 158,
      desc: 'Stretch your body; +1 to grab checks per rank (limited by PL).' },
    { id: 'enhanced-trait', name: 'Enhanced Trait', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 'trait', page: 158, ui: ['trait'],
      desc: 'Increase one trait by the effect rank. Costs the same as the trait. Still subject to PL limits.',
      mods: [
        m('limited-et', 'Limited', 'f', 'r', -1, 'Only in certain circumstances (night, angry, underwater…).'),
        m('permanent-et', 'Permanent', 'e', 'r', 0, 'Always on; can’t be boosted with extra effort.', { dur: 'permanent' }),
        m('reduced-trait', 'Reduced Trait', 'f', 'f', -1, 'Another trait is lowered while this is active (–points equal to the lowered trait).', { max: 99 }),
      ] },
    { id: 'environment', name: 'Environment', type: 'Control', action: 'standard', range: 'rank', dur: 'sustained', cost: 'options', page: 159, costFrom: 'options', options: ENVIRONMENT_OPTS,
      desc: 'Alter the environment in a 30 ft. radius (+1 distance rank per rank). Cost per rank = the options you can use at once.',
      mods: [m('selective-env', 'Selective', 'e', 'r', 1, 'Vary or mix environments within the area.')] },
    { id: 'extra-limbs', name: 'Extra Limbs', type: 'General', action: 'none', range: 'personal', dur: 'permanent', cost: 1, page: 160,
      desc: 'One extra manipulative limb per rank. Benefits of Improved Grab.',
      mods: [m('continuous-el', 'Continuous', 'e', 'r', 1, 'Can be turned on and off at will.', { dur: 'continuous' }), m('projection', 'Projection', 'e', 'r', 1, 'Limbs are projections; harm to them has no effect.'), m('sustained-el', 'Sustained', 'e', 'r', 0, 'Limbs can be formed and dismissed.', { dur: 'sustained' }), m('distracting-el', 'Distracting', 'f', 'r', -1, 'Vulnerable while using extra limbs.')] },
    { id: 'feature', name: 'Feature', type: 'General', action: 'none', range: 'personal', dur: 'permanent', cost: 1, page: 160, ui: ['text'], textLabel: 'Features',
      desc: 'Minor features with an occasional game effect, one per rank (e.g. Quick Change, Iron Stomach).' },
    { id: 'flight', name: 'Flight', type: 'Movement', action: 'free', range: 'personal', dur: 'sustained', cost: 2, page: 161,
      desc: 'Fly with a speed rank equal to effect rank.',
      mods: [
        m('aquatic', 'Aquatic', 'e', 'f', 1, 'Move underwater at Flight rank –2.'),
        m('continuous-f', 'Continuous', 'e', 'r', 1, 'Keeps working when you can’t sustain it.', { dur: 'continuous' }),
        m('gliding', 'Gliding', 'f', 'r', -1, 'Glide on wind currents only.'),
        m('levitation', 'Levitation', 'f', 'r', -1, 'Only move straight up and down.'),
        m('platform', 'Platform', 'f', 'r', -1, 'Requires a platform you can be knocked off.'),
        m('wings', 'Wings', 'f', 'r', -1, 'Can’t fly when restrained or bound.'),
      ] },
    { id: 'growth', name: 'Growth', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 2, page: 162,
      desc: 'Per rank: +1 Str, +1 Sta, –1 Stealth. Per 2 ranks: +1 Intimidation, –1 Dodge & Parry (rounded up). Per 4: +1 size. Per 8: +1 speed. Restricted by PL limits.',
      mods: [m('permanent-g', 'Permanent', 'e', 'r', 0, 'Always grown (giant-sized characters).', { dur: 'permanent' })] },
    { id: 'healing', name: 'Healing', type: 'General', action: 'standard', range: 'close', dur: 'instant', cost: 2, page: 162,
      desc: 'Heal damage conditions with a DC 10 Healing check.',
      mods: [
        m('action-h', 'Action', 'e', 'r', 1, 'Heal with a lesser action.'), m('energizing', 'Energizing', 'e', 'r', 1, 'Also heal fatigued/exhausted (you take them on).'),
        m('persistent-h', 'Persistent', 'e', 'f', 1, 'Heal Incurable effects.'), m('restorative', 'Restorative', 'e', 'r', 1, 'Restore points lost to Weaken.'),
        m('resurrection', 'Resurrection', 'e', 'r', 1, 'Restore life to the recently dead.'), m('stabilize', 'Stabilize', 'e', 'f', 1, 'Automatically stabilize the dying.'),
        m('empathic', 'Empathic', 'f', 'r', -1, 'You take on conditions you cure.'), m('temporary', 'Temporary', 'f', 'r', -1, 'Healing lasts one hour.'),
      ] },
    { id: 'illusion', name: 'Illusion', type: 'Control', action: 'standard', range: 'perception', dur: 'sustained', resist: 'Insight', dc: 10, cost: 'tier', tiers: SENSE_TIERS, page: 163,
      desc: 'Create false sensory impressions (1–5 points per rank by sense types; visual counts as 2).',
      mods: [m('independent', 'Independent', 'e', 'r', 1, 'Active illusions only need a free action.'), m('one-subject', 'Limited to One Subject', 'f', 'r', -1, 'Only one subject perceives the illusion.')] },
    { id: 'immortality', name: 'Immortality', type: 'Defense', action: 'none', range: 'personal', dur: 'permanent', cost: 2, page: 164,
      desc: 'Return to life after time rank (19 – rank).' },
    { id: 'immunity', name: 'Immunity', type: 'Defense', action: 'none', range: 'personal', dur: 'permanent', cost: 1, page: 165, rankFrom: 'options', options: IMMUNITY_OPTS,
      desc: 'Automatically succeed on resistance checks against chosen effects.',
      mods: [m('reflect-i', 'Reflect', 'e', 'r', 1, 'Reflect attacks you are immune to.'), m('redirect-i', 'Redirect', 'e', 'r', 1, 'Redirect attacks you are immune to (requires Reflect).'), m('half', 'Limited to Half Effect', 'f', 'r', -1, 'Suffer half effect instead of none.')] },
    { id: 'insubstantial', name: 'Insubstantial', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 5, page: 166, maxRank: 4,
      desc: 'Rank 1 fluid, 2 gaseous, 3 energy, 4 incorporeal.',
      mods: [
        m('continuous-in', 'Continuous', 'e', 'r', 1, 'Stay insubstantial until you choose otherwise.', { dur: 'continuous' }),
        m('precise-in', 'Precise', 'e', 'f', 1, 'Make parts of your body insubstantial.'),
        m('progressive-in', 'Progressive', 'e', 'r', 0, 'Assume lower-ranked forms in order.'),
        m('reaction-in', 'Reaction', 'e', 'r', 1, 'Switch forms reflexively.'),
        m('permanent-in', 'Permanent', 'e', 'r', 0, 'Always insubstantial.', { dur: 'permanent' }),
        m('absent-str', 'Absent Strength', 'f', 'f', -1, 'Rank 1 only: no effective Strength in fluid form.'),
      ] },
    { id: 'leaping', name: 'Leaping', type: 'Movement', action: 'free', range: 'personal', dur: 'instant', cost: 1, page: 167,
      desc: 'Leap a distance rank of effect rank – 2.',
      mods: [m('acro-check', 'Acrobatics Check Required', 'f', 'r', -1, 'DC 10 Acrobatics check to use ranks.'), m('full-power', 'Full Power', 'f', 'f', -1, 'Only leap your maximum distance.')] },
    { id: 'luck-control', name: 'Luck Control', type: 'Control', action: 'reaction', range: 'perception', dur: 'instant', cost: 3, page: 167,
      desc: 'Use victory points or Luck on others; one capability per rank.',
      mods: [m('luck-x', 'Luck', 'e', 'f', 1, 'Each rank gives a rank of the Luck advantage.', { max: 20 }), m('action-lc', 'Action', 'f', 'r', -1, 'Only usable on your turn.'), m('ranged-lc', 'Ranged', 'f', 'r', -1, 'Requires an attack check.')] },
    { id: 'mind-reading', name: 'Mind Reading', type: 'Sensory', action: 'standard', range: 'perception', dur: 'sustained', resist: 'Will', cost: 2, page: 169, ui: ['attackSkill'],
      desc: 'Read minds with an opposed check vs. Will (surface thoughts → subconscious).',
      mods: [
        m('cumulative-mr', 'Cumulative', 'e', 'r', 1, 'Degrees of contact accumulate.'), m('effortless-mr', 'Effortless', 'e', 'r', 1, 'Retry without extra effort.'),
        m('sensory-link', 'Sensory Link', 'e', 'r', 1, 'Perceive through the subject’s senses.'),
        m('close-mr', 'Close', 'f', 'r', -1, 'Requires touch (applied to Ranged Mind Reading).', { rng: -1 }),
        m('ranged-mr', 'Ranged', 'f', 'r', -1, 'Requires a ranged attack check.', { rng: -1 }),
        m('lim-lang', 'Limited by Language', 'f', 'r', -1, 'Must share a language.'), m('lim-emo', 'Limited to Emotions', 'f', 'r', -1, 'Emotions only.'),
        m('lim-link', 'Limited to Sensory Link', 'f', 'r', -1, 'Senses only, no thoughts.'), m('lim-surface', 'Limited to Surface Thoughts', 'f', 'r', -1, 'No deeper contact.'),
      ] },
    { id: 'morph', name: 'Morph', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 5, page: 170, maxRank: 4, ui: ['text'], textLabel: 'Forms',
      desc: 'Change appearance; +20 Deception to disguise. Rank 1 one form … rank 4 any form of your mass.',
      mods: [m('metamorph', 'Metamorph', 'e', 'f', 1, 'An alternate set of traits per rank.', { max: 20 })] },
    { id: 'move-object', name: 'Move Object', type: 'Control', action: 'standard', range: 'ranged', dur: 'sustained', resist: 'Strength', cost: 2, page: 171, ui: ['attackSkill'],
      desc: 'Move objects with effective Strength equal to rank. Can disarm, grab, and trip.',
      mods: [
        m('continuous-mo', 'Continuous', 'e', 'r', 1, 'Not disrupted when you can’t maintain it.', { dur: 'continuous' }),
        m('damaging', 'Damaging', 'e', 'r', 1, 'Inflict damage like Strength.'),
        m('improv-mo', 'Improvised Weapon / Throwing Mastery', 'e', 'f', 1, '+1 damage with objects per rank.', { max: 20 }),
        m('perception-mo', 'Perception', 'e', 'r', 1, 'Affect anything you accurately perceive.', { rng: 1 }),
        m('close-mo', 'Close', 'f', 'r', -1, 'Only objects you touch (GM discretion).', { rng: -1 }),
        m('limited-dir', 'Limited Direction', 'f', 'r', -1, 'Only move objects in one direction.'),
        m('limited-mat', 'Limited Material', 'f', 'r', -1, 'Only one type of material (–2 if very rare).', { opts: [{ l: 'Material', c: -1 }, { l: 'Very limited material', c: -2 }] }),
      ] },
    { id: 'movement', name: 'Movement', type: 'Movement', action: 'free', range: 'personal', dur: 'sustained', cost: 2, page: 172, rankFrom: 'options', options: MOVEMENT_OPTS,
      desc: 'Special modes of movement, one option per rank.' },
    { id: 'nullify', name: 'Nullify', type: 'Attack', action: 'standard', range: 'ranged', dur: 'instant', resist: 'Will', cost: 1, page: 173, ui: ['text', 'attackSkill'], textLabel: 'Descriptor',
      desc: 'Counter effects of a descriptor: opposed check vs. effect rank or Will.',
      mods: [
        m('broad', 'Broad', 'e', 'r', 1, 'Counter a broad descriptor (magic, mutant…).'), m('concentration-n', 'Concentration', 'e', 'r', 1, 'Suppress while you concentrate.'),
        m('simultaneous-n', 'Simultaneous', 'e', 'r', 1, 'Counter all effects of the descriptor at once.'), m('effortless-n', 'Effortless', 'e', 'r', 1, 'Retry without extra effort.'),
        m('randomize', 'Randomize', 'e', 'r', 0, 'Effects go out of control instead of turning off.'), m('sustained-n', 'Sustained', 'e', 'r', 1, 'Concentration suppression costs only a free action.'),
      ] },
    { id: 'power-lifting', name: 'Power-Lifting', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 1, page: 175,
      desc: '+1 Strength per rank for lifting and carrying only (Enhanced Strength, Limited to Lifting).' },
    { id: 'protection', name: 'Protection', type: 'Defense', action: 'none', range: 'personal', dur: 'permanent', cost: 1, page: 174,
      desc: '+1 Toughness per rank.',
      mods: [m('sustained-p', 'Sustained', 'e', 'r', 0, 'Can be turned on and off and boosted with extra effort (e.g. force field).', { dur: 'sustained' })] },
    { id: 'quickness', name: 'Quickness', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 1, page: 174,
      desc: 'Perform routine tasks faster: subtract rank from the time rank.',
      mods: [m('one-type', 'Limited to One Type', 'f', 'r', -1, 'Physical or mental tasks only.'), m('one-task', 'Limited to One Task', 'f', 'r', -2, 'Only one particular task.')] },
    { id: 'regeneration', name: 'Regeneration', type: 'Defense', action: 'none', range: 'personal', dur: 'permanent', cost: 1, page: 175,
      desc: 'Recover damage conditions equal to rank each minute.',
      mods: [m('persistent-r', 'Persistent', 'e', 'r', 1, 'Regenerate Incurable damage.'), m('source', 'Source', 'f', 'r', -1, 'Only works with access to a source.')] },
    { id: 'remote-sensing', name: 'Remote Sensing', type: 'Sensory', action: 'free', range: 'rank', dur: 'sustained', cost: 'tier', tiers: SENSE_TIERS, page: 175,
      desc: 'Displace senses up to 60 ft. (+1 distance rank per rank). 1–5 points per rank by sense types.',
      mods: [m('no-conduit', 'No Conduit', 'e', 'r', 1, 'Sensory attacks at the location don’t affect you.'), m('simultaneous-rs', 'Simultaneous', 'e', 'r', 1, 'Use normal senses at the same time.'), m('medium-rs', 'Medium', 'f', 'r', -1, 'Requires a medium (mirrors, flames…).')] },
    { id: 'senses', name: 'Senses', type: 'Sensory', action: 'none', range: 'personal', dur: 'permanent', cost: 1, page: 176, rankFrom: 'options', options: SENSES_OPTS,
      desc: 'Improved or additional senses.' },
    { id: 'shrinking', name: 'Shrinking', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 2, page: 180,
      desc: 'Per 4 ranks: –1 size and –1 Str (–1 speed per 2 size). Per rank: +1 Stealth. Per 2 ranks: +1 Dodge & Parry, –1 Intimidation. Restricted by PL limits.',
      mods: [m('atomic', 'Atomic', 'e', 'f', 1, 'At rank 20, slip between atoms.'), m('normal-str', 'Normal Strength', 'e', 'r', 1, 'Keep full Strength, speed, and Intimidation.')] },
    { id: 'speed', name: 'Speed', type: 'Movement', action: 'free', range: 'personal', dur: 'sustained', cost: 1, page: 180,
      desc: 'Ground speed rank equal to effect rank.' },
    { id: 'summon', name: 'Summon', type: 'Control', action: 'standard', range: 'close', dur: 'sustained', cost: 2, page: 180, ui: ['text'], textLabel: 'Minion',
      desc: 'Summon a minion with (rank × 15) character points.',
      mods: [
        m('active', 'Active', 'e', 'r', 1, 'Minions aren’t dazed.'), m('controlled', 'Controlled', 'e', 'r', 1, 'Minions are controlled.'),
        m('heroic', 'Heroic', 'e', 'r', 2, 'Summons aren’t minions.'), m('horde', 'Horde', 'e', 'r', 1, 'Summon all your minions at once.'),
        m('mental-link', 'Mental Link', 'e', 'f', 1, 'Telepathic link with minions.'), m('multiple-minions', 'Multiple Minions', 'e', 'r', 2, 'Doubles the number of minions per rank.', { max: 10 }),
        m('sacrifice', 'Sacrifice', 'e', 'f', 1, 'Shift an effect onto a minion with a victory point.'),
        m('variable-type', 'Variable Type', 'e', 'r', 1, 'Summon different minions of a type.', { opts: [{ l: 'General type', c: 1 }, { l: 'Broad type', c: 2 }] }),
        m('attitude', 'Attitude', 'f', 'r', -1, 'Minions are indifferent or unfriendly.', { opts: [{ l: 'Indifferent', c: -1 }, { l: 'Unfriendly', c: -2 }] }),
      ] },
    { id: 'swimming', name: 'Swimming', type: 'Movement', action: 'free', range: 'personal', dur: 'sustained', cost: 1, page: 183,
      desc: 'Water speed rank equal to effect rank – 2.' },
    { id: 'teleport', name: 'Teleport', type: 'Movement', action: 'move', range: 'rank', dur: 'instant', cost: 2, page: 183,
      desc: 'Teleport a distance rank equal to effect rank as a move action.',
      mods: [
        m('accurate-t', 'Accurate', 'e', 'r', 1, 'Teleport to described destinations.'), m('change-dir', 'Change Direction', 'e', 'f', 1, 'Change orientation after teleporting.'),
        m('change-vel', 'Change Velocity', 'e', 'f', 1, 'Arrive at rest.'), m('easy', 'Easy', 'e', 'r', 1, 'Not dazed/vulnerable after extended teleports.'),
        m('extended-t', 'Extended', 'e', 'r', 1, 'Two move actions for distance rank +8.'), m('portal', 'Portal', 'e', 'r', 2, 'Open a portal others can use.'),
        m('turnabout', 'Turnabout', 'e', 'f', 1, 'Teleport, act, and teleport back.'), m('limited-ext', 'Limited to Extended', 'f', 'r', -1, 'Only extended teleports.'),
        m('medium-t', 'Medium', 'f', 'r', -1, 'Requires a medium.'),
      ] },
    { id: 'transform', name: 'Transform', type: 'Control', action: 'standard', range: 'close', dur: 'sustained', cost: 'tier', page: 184,
      tiers: [{ l: 'One thing into one thing', c: 2 }, { l: 'Broad group ↔ one result', c: 3 }, { l: 'Broad group into broad group', c: 4 }, { l: 'Anything into anything', c: 5 }],
      desc: 'Change objects into other objects (mass rank = rank – 6).' },
    { id: 'variable', name: 'Variable', type: 'General', action: 'standard', range: 'personal', dur: 'sustained', cost: 7, page: 184, ui: ['text'], textLabel: 'Descriptor',
      desc: '(rank × 5) character points to allocate to effects within its descriptor.',
      mods: [
        m('action-v', 'Action', 'e', 'r', 1, 'Reconfigure faster.', { opts: [{ l: 'Move action', c: 1 }, { l: 'Free action', c: 2 }, { l: 'Reaction', c: 3 }] }),
        m('slow', 'Slow', 'f', 'r', -1, 'Reconfigure only outside action time.'),
      ] },
    { id: 'weaken', name: 'Weaken', type: 'Attack', action: 'standard', range: 'close', dur: 'instant', resist: 'Fortitude', resistChoice: ['Fortitude', 'Will'], dc: 10, cost: 1, page: 186, ui: ['resist', 'text', 'attackSkill'], textLabel: 'Trait',
      desc: 'Temporarily drain character points from a trait (Fortitude or Will vs. DC 10 + rank).',
      mods: [
        m('broad-w', 'Broad', 'e', 'r', 1, 'Weaken any of a broad set of traits.'), m('concentration-w', 'Concentration', 'e', 'r', 1, 'Keep forcing new checks each turn.'),
        m('progressive-w', 'Progressive', 'e', 'r', 2, 'Weakens each round until resisted.'), m('simultaneous-w', 'Simultaneous', 'e', 'r', 1, 'Weaken all traits of a Broad set at once.'),
      ] },
    { id: 'custom', name: 'Custom Effect', type: 'General', action: 'free', range: 'personal', dur: 'sustained', cost: 'custom', page: null, ui: ['custom', 'text'], textLabel: 'Description',
      desc: 'Anything not in the database: enter the base cost per rank yourself.' },
  ];

  // ---------------------------------------------------------------- SAMPLE POWERS (pre-built effect combos)
  const TEMPLATES = [
    { id: 't-blast', name: 'Blast', page: 151, desc: 'Ranged Damage • 2 points per rank', effects: [{ eff: 'damage', mods: [['increased-range', 1]] }] },
    { id: 't-dazzle', name: 'Dazzle', page: 155, desc: 'Ranged, Cumulative Affliction, Limited to One Sense • 2 points per rank', effects: [{ eff: 'affliction', cfg: { cond: ['impaired', 'disabled', 'unaware'] }, mods: [['increased-range', 1], ['cumulative', 1], ['limited', 1, 0, 'One sense']] }] },
    { id: 't-duplication', name: 'Duplication', page: 156, desc: 'Summon Duplicate, Active • 3 points per rank', effects: [{ eff: 'summon', text: 'Duplicate of yourself', mods: [['active', 1]] }] },
    { id: 't-element-control', name: 'Element Control', page: 157, desc: 'Perception Ranged Move Object, Limited to Element • 2 points per rank', effects: [{ eff: 'move-object', mods: [['perception-mo', 1], ['limited', 1, 0, 'Element']] }] },
    { id: 't-energy-absorption', name: 'Energy Absorption', page: 159, desc: 'Enhanced Trait, Fades, Reaction • as base trait', effects: [{ eff: 'enhanced-trait', cfg: { trait: 'ab:STR' }, mods: [['fades', 1], ['reaction', 1, 0]] }] },
    { id: 't-energy-aura', name: 'Energy Aura', page: 159, desc: 'Damage, Reaction • 4 points per rank', effects: [{ eff: 'damage', mods: [['reaction', 1, 1]] }] },
    { id: 't-energy-control', name: 'Energy Control', page: 159, desc: 'Ranged Damage • 2 points per rank (add Alternate Effects)', effects: [{ eff: 'damage', mods: [['increased-range', 1]] }] },
    { id: 't-force-field', name: 'Force Field', page: 161, desc: 'Protection, Sustained • 1 point per rank', effects: [{ eff: 'protection', mods: [['sustained-p', 1]] }] },
    { id: 't-invisibility', name: 'Invisibility', page: 166, desc: 'Visual Concealment • 4 points (normal sight) or 8 points (all visual)', effects: [{ eff: 'concealment', cfg: { options: [{ id: 'vis1', n: 1, text: 'normal sight' }] } }] },
    { id: 't-magic', name: 'Magic', page: 168, desc: 'Ranged Damage • 2 points per rank (spells as Alternate Effects)', effects: [{ eff: 'damage', mods: [['increased-range', 1]] }] },
    { id: 't-mental-blast', name: 'Mental Blast', page: 168, desc: 'Perception Ranged Damage, Resisted by Will • 4 points per rank', effects: [{ eff: 'damage', mods: [['increased-range', 2], ['alternate-resistance', 1, 0, 'Will']] }] },
    { id: 't-mimic', name: 'Mimic', page: 169, desc: 'Variable, Move Action • 8 points per rank', effects: [{ eff: 'variable', text: 'Traits of a perceived subject', mods: [['action-v', 1, 0]] }] },
    { id: 't-mind-control', name: 'Mind Control', page: 169, desc: 'Perception Ranged, Cumulative Affliction, Resisted by Will • 4 points per rank', effects: [{ eff: 'affliction', cfg: { resist: 'Will', cond: ['dazed', 'compelled', 'controlled'] }, mods: [['increased-range', 2], ['cumulative', 1]] }] },
    { id: 't-shapeshift', name: 'Shapeshift', page: 180, desc: 'Variable (assumed forms), Move Action • 8 points per rank', effects: [{ eff: 'variable', text: 'Physical traits of assumed forms', mods: [['action-v', 1, 0]] }] },
    { id: 't-sleep', name: 'Sleep', page: 181, desc: 'Ranged Affliction, Resisted by Fortitude • 2 points per rank', effects: [{ eff: 'affliction', cfg: { resist: 'Fortitude', cond: ['fatigued', 'exhausted', 'asleep'] }, mods: [['increased-range', 1]] }] },
    { id: 't-snare', name: 'Snare', page: 182, desc: 'Ranged, Cumulative Affliction, Extra Condition, Resisted by Dodge, Limited Degree • 3 points per rank', effects: [{ eff: 'affliction', cfg: { cond: ['hindered + vulnerable', 'defenseless + immobile', '—'] }, mods: [['increased-range', 1], ['cumulative', 1], ['extra-condition', 1], ['limited-degree', 1], ['alternate-resistance', 1, 1, 'Dodge']] }] },
    { id: 't-strike', name: 'Strike', page: 182, desc: 'Damage (usually Strength-based) • 1 point per rank', effects: [{ eff: 'damage', cfg: { strength: true } }] },
    { id: 't-suffocation', name: 'Suffocation', page: 183, desc: 'Ranged, Progressive Affliction, Resisted by Fortitude • 4 points per rank', effects: [{ eff: 'affliction', cfg: { resist: 'Fortitude', cond: ['dazed', 'stunned', 'incapacitated'] }, mods: [['increased-range', 1], ['progressive', 1]] }] },
    { id: 't-super-speed', name: 'Super-Speed', page: 183, desc: 'Enhanced Initiative, Quickness, Speed • 3 points per rank', effects: [{ eff: 'enhanced-trait', cfg: { trait: 'adv:improved-initiative' } }, { eff: 'quickness' }, { eff: 'speed' }] },
  ];

  // ---------------------------------------------------------------- EQUIPMENT (Gadgets & Gear, p.212–229)
  // Ready-made equipment, bought with equipment points. `cost` is the book's price, checked against what the
  // effects cost out to (tests/rules.test.js). Items whose game effect is a whole package (pepper spray, smoke
  // grenades…) are a Custom Effect priced as the book gives them, with the book's description.
  const F = (name, cost, desc) => ({ id: 'q-' + name.toLowerCase().replace(/[^a-z]+/g, '-'), name, cat: 'General', cost: cost || 1, desc, effects: [{ eff: 'feature', rank: cost || 1, text: desc }] });
  const W = (cat, name, cost, effects, desc) => ({ id: 'q-' + name.toLowerCase().replace(/[^a-z]+/g, '-'), name, cat, cost, desc, effects });
  const crit = { eff: 'feature', rank: 1, text: 'Improved Critical (19-20)' };
  const pkg = (rank, text) => ({ eff: 'custom', rank, cfg: { base: 1, pkg: true }, text });
  const EQUIPMENT = [
    // general equipment (p.214–215): a 1-point Feature each, unless noted
    F('Audio Recorder', 1, 'Records up to eight hours of audio.'), F('Camera', 1, 'Digital or film still camera.'), F('Cell Phone', 1, 'Handheld phone; +1 point for computer capabilities.'),
    F('Commlink', 1, 'Button-sized radio, about a mile’s range.'), F('Computer', 1, 'Desktop or laptop with standard peripherals.'), F('Video Camera', 2, 'Records video and audio.'),
    F('Handcuffs', 1, 'Steel cuffs: Toughness 9, DC 20 to escape.'), F('Lock Release Gun', 1, 'Opens ordinary mechanical locks as a routine check.'), F('Restraints', 1, 'Plastic restraints: Toughness 5, DC 20 to escape.'),
    F('Binoculars', 1, '+5 to visual Perception at a distance.'), F('Concealable Microphone', 1, 'Tiny bug, about a mile’s range.'), F('Mini-Tracer', 1, 'Tiny radio tracer, about 2 miles’ range.'),
    F('Night Vision Goggles', 1, 'Darkvision, –2 to Perception while worn.'), F('Parabolic Microphone', 1, '+5 to listening Perception at a distance.'),
    F('Camo Clothing', 1, '+5 to Stealth in its environment.'), F('Flash Goggles', 1, '+5 to resist bright-light visual Dazzle.'), F('Flashlight', 1, 'Negates darkness penalties in its beam.'),
    F('Fire Extinguisher', 1, 'Puts out a 10-ft. fire as a move action, twice.'), F('Gas Mask', 1, 'Immune to eye and lung irritants for 12 hours.'), F('GPS', 1, '+5 to navigate outdoors.'),
    F('Multi-tool', 1, 'Lessens the penalty for working without tools to –2.'), F('Rebreather', 1, 'Two minutes of air.'), F('SCUBA Gear', 1, 'Two hours of air underwater.'),
    // melee weapons (p.216)
    W('Melee weapons', 'Brass Knuckles', 1, [{ eff: 'damage', rank: 1, cfg: { strength: true }, text: 'bludgeoning' }]),
    W('Melee weapons', 'Club', 2, [{ eff: 'damage', rank: 2, cfg: { strength: true }, text: 'bludgeoning' }]),
    W('Melee weapons', 'Knife', 2, [{ eff: 'damage', rank: 1, cfg: { strength: true }, text: 'piercing' }, crit]),
    W('Melee weapons', 'Pepper Spray', 2, [pkg(2, 'Close Visual Dazzle 4, chemical')]),
    W('Melee weapons', 'Stun Gun', 5, [{ eff: 'affliction', rank: 5, cfg: { resist: 'Fortitude', cond: ['dazed', 'stunned', 'incapacitated'] }, text: 'electrical' }]),
    W('Melee weapons', 'Battleaxe', 3, [{ eff: 'damage', rank: 3, cfg: { strength: true }, text: 'slashing' }]),
    W('Melee weapons', 'Sword', 4, [{ eff: 'damage', rank: 3, cfg: { strength: true }, text: 'slashing' }, crit]),
    W('Melee weapons', 'Spear', 4, [{ eff: 'damage', rank: 3, cfg: { strength: true }, text: 'piercing' }, crit]),
    W('Melee weapons', 'Warhammer', 3, [{ eff: 'damage', rank: 3, cfg: { strength: true }, text: 'bludgeoning' }]),
    W('Melee weapons', 'Chain', 6, [{ eff: 'damage', rank: 2, cfg: { strength: true }, mods: [['reach', 2]] }, { eff: 'feature', rank: 2, text: 'Improved Grab, Improved Trip' }]),
    W('Melee weapons', 'Chainsaw', 6, [{ eff: 'damage', rank: 6, text: 'slashing' }]),
    W('Melee weapons', 'Nunchaku', 3, [{ eff: 'damage', rank: 2, cfg: { strength: true }, text: 'bludgeoning' }, crit]),
    W('Melee weapons', 'Whip', 5, [{ eff: 'feature', rank: 5, text: 'Improved Grab, Improved Trip, Reach 3' }]),
    // ranged weapons (p.218)
    ...[['Holdout Pistol', 2, 4], ['Light Pistol', 3, 6], ['Heavy Pistol', 4, 8], ['Shotgun', 5, 10], ['Bow', 3, 6], ['Blaster Pistol', 5, 10], ['Blaster Rifle', 8, 16]]
      .map(([n, r, c]) => W(n.startsWith('Blaster') ? 'Energy weapons' : 'Projectile weapons', n, c, [{ eff: 'damage', rank: r, mods: [['increased-range', 1]] }])),
    ...[['Machine Pistol', 3, 9], ['Submachine Gun', 4, 12], ['Assault Rifle', 5, 15]].map(([n, r, c]) => W('Projectile weapons', n, c, [{ eff: 'damage', rank: r, mods: [['increased-range', 1], ['multiattack', 1]] }])),
    W('Projectile weapons', 'Sniper Rifle', 11, [{ eff: 'damage', rank: 5, mods: [['increased-range', 1]] }, crit]),
    W('Projectile weapons', 'Crossbow', 7, [{ eff: 'damage', rank: 3, mods: [['increased-range', 1]] }, crit]),
    W('Energy weapons', 'Taser', 10, [{ eff: 'affliction', rank: 5, cfg: { resist: 'Fortitude', cond: ['dazed', 'stunned', 'incapacitated'] }, mods: [['increased-range', 1]], text: 'electrical' }]),
    W('Heavy weapons', 'Flamethrower', 13, [{ eff: 'damage', rank: 6, mods: [['area', 1, 0, 'Cone']], text: 'fire' }, { eff: 'feature', rank: 1, text: 'Line Area instead (alternate setting)' }]),
    W('Heavy weapons', 'Grenade Launcher', 15, [{ eff: 'damage', rank: 5, mods: [['increased-range', 1], ['area', 1, 0, 'Burst']] }]),
    W('Heavy weapons', 'Rocket Launcher', 27, [{ eff: 'damage', rank: 10, mods: [['increased-range', 1], ['area', 1, 0, 'Burst', 7]], text: 'explosive' }]),
    W('Thrown weapons', 'Bolos', 6, [pkg(6, 'Ranged Snare 3')]),
    W('Thrown weapons', 'Boomerang', 2, [{ eff: 'damage', rank: 1, cfg: { strength: true }, mods: [['increased-range', 1]] }]),
    W('Thrown weapons', 'Javelin', 4, [{ eff: 'damage', rank: 2, cfg: { strength: true }, mods: [['increased-range', 1]] }]),
    W('Thrown weapons', 'Shuriken', 3, [{ eff: 'damage', rank: 1, mods: [['increased-range', 1], ['multiattack', 1]] }]),
    ...['Laser Sight (Accurate 1)', 'Stun Ammo (nonlethal)', 'Suppressor (Subtle 1)', 'Targeting Scope (Improved Aim)'].map((n) => Object.assign(F(n.split(' (')[0], 1, n), { cat: 'Weapon accessories' })),
    // grenades and explosives (p.219)
    W('Grenades & explosives', 'Fragmentation Grenade', 15, [{ eff: 'damage', rank: 5, mods: [['increased-range', 1], ['area', 1, 0, 'Burst']] }]),
    W('Grenades & explosives', 'Smoke Grenade', 12, [pkg(12, 'Ranged Cloud Area Concealment Attack 4 (visual)')]),
    W('Grenades & explosives', 'Flash-bang Grenade', 16, [pkg(16, 'Ranged Burst Area Dazzle 4 (visual and auditory)')]),
    W('Grenades & explosives', 'Sleep Gas Grenade', 12, [pkg(12, 'Ranged Cloud Area Sleep 4')]),
    W('Grenades & explosives', 'Tear Gas Grenade', 16, [pkg(16, 'Ranged Cloud Area Affliction 4 (dazed and vision impaired, stunned and vision disabled, incapacitated)')]),
    W('Grenades & explosives', 'Dynamite', 15, [{ eff: 'damage', rank: 5, mods: [['increased-range', 1], ['area', 1, 0, 'Burst']], text: 'one stick; each doubling +1 rank' }]),
    W('Grenades & explosives', 'Plastic Explosive', 30, [{ eff: 'damage', rank: 10, mods: [['increased-range', 1], ['area', 1, 0, 'Burst']], text: '1-lb. block; each doubling +1 rank' }]),
    // armor and shields (p.220)
    ...[['Leather', 1], ['Chain-mail', 3], ['Plate-mail', 5], ['Full-plate', 6]].map(([n, r]) => W('Armor', n, r, [{ eff: 'protection', rank: r }])),
    W('Armor', 'Undercover Shirt', 2, [pkg(2, 'Protection 2, Limited to Ballistic, Subtle')]),
    W('Armor', 'Bulletproof Vest', 3, [pkg(3, 'Protection 4, Limited to Ballistic, Subtle')]),
    ...[['Small Shield', 1], ['Medium Shield', 2], ['Large Shield', 3]].map(([n, r]) => W('Armor', n, 2 * r, [{ eff: 'enhanced-trait', rank: r, cfg: { trait: 'def:Dodge' } }, { eff: 'enhanced-trait', rank: r, cfg: { trait: 'def:Parry' } }], `+${r} to Dodge and Parry`)),
    // vehicles (p.224): size, Strength, Toughness and speed from the book's table (their weapons, for military ones, aren't included)
    ...[['Motorcycle', 'M', 1, 'speed', 6, 8], ['Car', 'L', 5, 'speed', 5, 8], ['Police Cruiser', 'L', 6, 'speed', 6, 9], ['Limousine', 'H', 8, 'speed', 5, 9], ['Truck', 'H', 9, 'speed', 5, 9],
      ['Armored Car', 'H', 8, 'speed', 5, 12], ['Bus', 'G', 12, 'speed', 5, 11], ['Semi', 'G', 13, 'speed', 5, 11], ['Jet-Ski', 'M', 1, 'swimming', 5, 7], ['Speedboat', 'L', 6, 'swimming', 6, 7],
      ['Yacht', 'H', 10, 'swimming', 5, 9], ['Helicopter', 'H', 8, 'flight', 7, 9], ['Private Jet', 'G', 12, 'flight', 8, 11], ['Jumbo-jet', 'C', 16, 'flight', 7, 13]]
      .map(([n, size, str, mv, sp, tough]) => ({ id: 'q-' + n.toLowerCase().replace(/[^a-z]+/g, '-'), name: n, cat: 'Vehicles', kind: 'vehicle', vehicle: { size, str, tough, def: 0, features: [] }, effects: [{ eff: mv, rank: sp }] })),
    // headquarters (p.229)
    ...[['Abandoned Warehouse', 'Medium', 8, 'Communications, Computer, Concealed, Garage, Gym, Living Space, Power System, Security System'],
      ['Sanctum Sanctorum', 'Huge', 10, 'Concealed, Dual Size, Laboratory, Library, Living Space, Security System, Workshop'],
      ['Sea-Base', 'Gargantuan', 14, 'Communications, Computer, Concealed, Dock, Fire Prevention System, Isolated, Living Space, Power System, Security System'],
      ['Skyscraper', 'Large', 10, 'Communications, Computer, Defense System, Fire Prevention System, Gym, Hangar, Infirmary, Laboratory, Library, Living Space, Power System, Security System, Workshop'],
      ['Stately Manor', 'Huge', 10, 'Communications, Computer, Concealed, Dock, Garage, Gym, Hangar, Infirmary, Laboratory, Library, Living Space, Power System, Security System, Workshop'],
      ['Underground Lair', 'Huge', 14, 'Communications, Computer, Concealed, Defense System, Garage, Holding Cells, Isolated, Laboratory, Library, Living Space, Power System, Security System'],
      ['Urban Fortress', 'Large', 12, 'Combat Simulator, Communications, Computer, Concealed, Defense System, Fire Prevention System, Garage, Gym, Holding Cells, Infirmary, Living Space, Power System, Security System, Workshop']]
      .map(([n, size, tough, f]) => ({ id: 'q-' + n.toLowerCase().replace(/[^a-z]+/g, '-'), name: n, cat: 'Headquarters', kind: 'hq', hq: { size, tough, features: f.split(', ') }, effects: [] })),
  ];

  // Partial modifiers (p.187) let a per-rank modifier cover only some ranks — sensible for things like
  // Area, Increased Range, Impervious or Limited, where "this much of the effect" has a meaning. Most other
  // modifiers are on/off capabilities (Reflect, Redirect, Sustained, Selective…): partial ranks of them do
  // nothing useful, so they always apply to the whole effect. `whole: true` marks those.
  const PARTIAL_OK = new Set(['affects-others', 'area', 'impervious', 'increased-range', 'multiattack', 'limited', 'reduced-range',
    'damaging', 'perception-mo', 'close-mo', 'limited-dir', 'limited-mat', 'limited-et', 'limited-b', 'limited-c', 'source', 'impervious-cr', 'ranged-b']);
  for (const md of GENERAL_MODS) if (md.t === 'r' && !PARTIAL_OK.has(md.id)) md.whole = true;
  for (const e of EFFECTS) for (const md of e.mods || []) if (md.t === 'r' && !PARTIAL_OK.has(md.id)) md.whole = true;

  return { ABILITIES, DEFENSES, SKILLS, ADVANTAGES, GENERAL_MODS, EFFECTS, TEMPLATES, EQUIPMENT, AFFLICTION_CONDITIONS };
})();
if (typeof module !== 'undefined') module.exports = MMDATA;
