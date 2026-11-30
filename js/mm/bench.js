// The power builder for narrow windows (phones and tablets). Wider windows have the outline, editor and catalog side
// by side instead (js/mm/app.js viewPowers).
//
//   • The list of powers is the Powers tab's page. Opening one slides its board in over the app: everything in the
//     power, a block each.
//   • The panel rises over the board (on a tablet, it's beside it). Tapping something on the board opens everything
//     about it there, in one scroll. It's the only one: long lists and details are pages inside it.
//   • The bar along the bottom is always the same: Points and Checks (which open in the panel), Add Effect, Undo
//     and Redo.
//
// Unlike the rest of the app, it isn't built anew for each change. It's one layer over the page (#bench), with the
// list a box that's put back into each new page, and both are changed in place (js/motion.js), so that things move
// to where they go rather than jump there. So nothing here keeps hold of part of a character: undo replaces all of
// it, and everything's looked up by id each time. What a button does is in its data-a ("action|value"), and what a
// field changes is in its data-i.
/* eslint-disable */
var MMBENCH = (function () {
  const { h, int, uid, searchScore } = CORE, R = MMRULES, D = MMDATA, { EASE, calm, morph, update, settled, afterDrawn } = MOTION;
  let host = null;   // what it needs of the app (js/mm/app.js benchHost)
  let S = null;      // the open character
  let calc = null;   // what the rules say about it now (recalc)

  const clone = (x) => JSON.parse(JSON.stringify(x)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pts = (n) => `${n} ${n === 1 ? 'pt' : 'pts'}`, signed = (n) => (n < 0 ? '−' : '+') + Math.abs(n);
  const money = (p, n) => (p && p.equip ? `${n} ep` : pts(n));   // (equipment has points of its own)
  const html = (nodes) => [nodes].flat(Infinity).filter(Boolean).map((n) => (n.nodeType === 1 ? n.outerHTML : esc(n.nodeType ? n.data : n))).join('');

  // ------------------------------------------------------------ what's open
  // pid: the open power (none: the list). sel: what's selected in it, { t: power | array | mode | effect, id }.
  // open: the panel, 'shut' | 'half' | 'full'. pages: what's open inside it, over what's selected; Back takes off
  // the last. view: what the bar opened in it (points, checks; find is Add Effect's). saved: the panel before that.
  // swipe: the power in the list whose delete button is showing. folds: which rules are unfolded.
  const u = { char: null };
  function reset(id) { Object.assign(u, { char: id, pid: null, sel: null, open: 'shut', pages: [], grp: {}, find: null, view: null, saved: null, optq: '', modq: '', swipe: null, folds: {} }); }
  reset(null);
  const inView = () => !!(u.find || u.view);
  function enter(view, find) { if (!inView()) u.saved = { open: u.open, pages: u.pages }; u.view = view; u.find = find || null; u.pages = []; u.open = find ? 'full' : 'half'; }
  function leave() { const b = u.saved || { open: 'shut', pages: [] }; u.view = u.find = u.saved = null; u.open = b.open; u.pages = b.pages; }
  // Pages that need the room open full screen; leaving them puts the panel back as it was.
  function unpage() { const w = u.pages.find((x) => x.was); u.pages = []; if (w) u.open = w.was; }
  function pick(t, id) {
    u.sel = { t, id: id || u.pid }; u.pages = []; u.find = u.view = u.saved = null; u.optq = u.modq = '';
    host.ui.pwNode = { type: t, id: u.sel.id };   // (a wider window shows the same thing)
  }

  // ------------------------------------------------------------ looking things up
  const P = () => S.powers.find((p) => p.uid === u.pid), E = (id) => P().effects.find((e) => e.uid === id), A = (id) => (P().arrays || []).find((a) => a.uid === id);
  const arrOfMode = (id) => (P().arrays || []).find((a) => a.modes.some((m) => m.uid === id)), M = (id) => { const a = arrOfMode(id); return a && a.modes.find((m) => m.uid === id); };
  const found = (s) => s && P() && (s.t === 'power' ? P() : s.t === 'effect' ? E(s.id) : s.t === 'array' ? A(s.id) : M(s.id));
  const effName = (e) => (e.eff === 'custom' ? 'Custom Effect' : R.EFF[e.eff] ? R.EFF[e.eff].name : e.eff), title = (e) => e.label || effName(e);
  const powerName = (p) => (p.name || '').trim() || (p.effects.length ? title(p.effects[0]) : p.equip ? 'Unnamed item' : 'Unnamed power');
  const settingsName = (p) => `${(p.name || '').trim() || (p.equip ? 'Unnamed item' : 'Unnamed power')} settings`;
  const arrName = (p, a) => (p.arrays.length > 1 ? `Array ${p.arrays.indexOf(a) + 1}` : 'Array');
  const modeName = (p, m) => (R.modeEffects(p, m).length ? R.modeLabel(p, m) : m.name || 'Empty mode');
  const modPrice = (md, m) => { const c = R.modCost(md, m) * R.modApps(md, m); return md.t === 'r' ? `${signed(c)} per rank` : `${signed(c)} flat`; };
  const defPrice = (md) => { const c = md.opts ? md.opts.map((o) => o.c) : [md.c], a = Math.min(...c), b = Math.max(...c); return `${a === b ? signed(a) : `${signed(a)} to ${signed(b)}`} ${md.t === 'r' ? 'per rank' : md.max ? 'each' : 'flat'}`; };
  const effPrice = (d) => (typeof d.cost === 'number' ? `${d.cost} per rank` : d.cost === 'trait' ? 'as trait' : d.cost === 'tier' ? `${d.tiers[0].c}–${d.tiers[d.tiers.length - 1].c} per rank` : d.cost === 'options' ? '1–2 per rank' : 'you set it');
  // What an effect adds to its power's cost. In an array, its mode pays, once.
  function costLine(p, e, pc) {
    const am = R.arrayOf(p, e), w = pc.effects[e.uid].total;
    if (!am || am.index === 0) return money(p, w);
    return R.modeEffects(p, am.arr.modes[am.index]).length === 1 ? money(p, pc.modes[e.mode].cost) : `worth ${w}`;
  }
  const typeOf = (p) => (p.effects.length && R.EFF[p.effects[0].eff] ? R.EFF[p.effects[0].eff].type : 'General');

  // ------------------------------------------------------------ warnings
  // When a limit is broken. (The rules leave out the attack's own array mode, as it's always in use when the attack
  // is, but only one mode works at a time, so it's named here.)
  function whenText(v) {
    const on = v.when.length ? `${v.when.join(' + ')} ${v.when.length > 1 ? 'are' : 'is'} active` : '';
    for (const p of S.powers) {
      const e = v.attackUid && p.effects.find((x) => x.uid === v.attackUid), am = e && R.arrayOf(p, e);
      if (am) return `Only while the ${R.modeLabel(p, am.arr.modes[am.index])} mode is in use${on ? ` and ${on}` : ''}.`;
    }
    return on ? `Only while ${on}.` : 'Always, even with switchable powers off.';
  }
  // A warning: what to do first (do), then why, and any other way to fix it. (text is the rules' own wording.)
  const its = (n) => n + (/s$/i.test(n) ? '’' : '’s');
  function limitWarning(v) {
    const e = v.attackUid && S.powers.flatMap((p) => p.effects).find((x) => x.uid === v.attackUid), n = v.over, name = e ? title(e) : v.label, pl = int(S.pl);
    const val = (x) => (x.value == null ? 0 : x.value), w = { text: `${v.label}: ${v.detail}`, when: whenText(v), effect: v.attackUid, limit: true };
    const limit = v.group === 'skill' ? `${v.max}, your power level plus 10` : v.max === 2 * pl ? `${v.max}, twice your power level` : `${v.max}, your power level`;
    if (v.group === 'skill') return Object.assign(w, { tab: 'skills', do: `Lower the ${v.label.replace(' (untrained)', '')} bonus from ${signed(v.value)} to ${signed(v.max)}`, why: `The limit is ${limit}.` });
    if (v.group === 'defense') return Object.assign(w, { tab: 'abilities', do: `Lower ${v.parts[0].label} or ${v.parts[1].label} by ${n}${n > 1 ? ' in total' : ''}`, why: `${v.parts[0].label} (${val(v.parts[0])}) and ${v.parts[1].label} (${val(v.parts[1])}) add up to ${v.value}. The limit is ${limit}.` });
    const last = v.parts[v.parts.length - 1], rank = last.value, to = rank - n;
    // (only where the effect's own rank is all of it: not with Strength added, say, or a range that covers some ranks)
    const simple = e && int(e.rank) === rank && R.effRank(e) === rank && R.EFF[e.eff].rankFrom !== 'options' && to >= 1 && !(e.cfg || {}).strength && !e.mods.some((m) => int(m.to) > 0);
    if (v.parts.length === 1) return Object.assign(w, { do: simple ? `Lower ${its(name)} rank from ${rank} to ${to}` : `Lower ${its(name)} ${last.label} by ${n}`, why: `It doesn’t need an attack roll, so its limit is ${limit}.${simple ? '' : ` Its ${last.label} is ${rank} now.`}` });
    const atk = parseInt(String(v.parts[0].value).replace('–', '-').replace('−', '-'), 10);
    const sum = `Its attack bonus (${signed(atk)}) and ${simple ? 'rank' : last.label} (${rank}) add up to ${v.value}. The limit is ${limit}.`;
    return Object.assign(w, simple ? { do: `Lower ${its(name)} rank from ${rank} to ${to}`, why: `${sum}${atk >= n ? ` You could lower its attack bonus by ${n} instead.` : ''}` }
      : { do: `Lower ${its(name)} attack bonus or ${last.label} by ${n}${n > 1 ? ' in total' : ''}`, why: sum });
  }
  // The rules' other messages (R.validate), in the same way. One that isn't here, such as homebrew's, is shown as it is.
  function ruleWarning(i) {
    const t = i.text, p = S.powers.find((x) => x.uid === i.power), e = p && p.effects.find((x) => x.uid === i.effect), a = p && (p.arrays || []).find((x) => x.modes.some((m) => m.uid === i.mode)), m = a && a.modes.find((x) => x.uid === i.mode);
    const en = e ? title(e) : '', pn = p ? p.name || 'Unnamed power' : '', say = (what, why) => Object.assign({}, i, { text: t, do: what, why });
    let x;
    const is = (re) => { x = t.match(re); return x; };
    if (e) {
      if (is(/ has rank 0( — pick some options)?\.$/)) return x[1] ? say(`Choose options for ${en}`, 'It has no ranks until you choose some.') : say(`Raise ${en} to at least rank 1`, 'It’s rank 0 now.');
      if (is(/: maximum rank is (\d+) (\(p\.\d+\))\.$/)) return say(`Lower ${en} to rank ${x[1]}`, `That’s the highest rank it can have ${x[2]}.`);
      if (is(/: choose which trait it enhances\.$/)) return say(`Choose a trait for ${en}`, 'It needs a trait to enhance.');
      if (is(/: can’t enhance an absent ability\.$/)) return say(`Choose a different trait for ${en}`, 'An absent ability can’t be enhanced.');
      if (is(/: choose at least one environment option\.$/)) return say(`Choose an environment for ${en}`, 'It needs at least one.');
      if (is(/\): (.+) (\d+) can’t exceed the effect rank \((\d+)\)\.$/)) return say(`Lower ${x[1]} from ${x[2]} to ${x[3]}`, `On ${en}. It can’t be higher than the effect’s rank, ${x[3]}.`);
      if (is(/\): (.+) allows at most (\d+)\.$/)) return say(`Lower ${x[1]} to ${x[2]}`, `On ${en}. ${x[2]} is the most you can have.`);
      if (is(/\): (.+) applies to (\d+) ranks but the effect only has (\d+)\.$/)) return say(`Lower the ranks ${x[1]} covers from ${x[2]} to ${x[3]}`, `${en} only has ${x[3]} ${x[3] === '1' ? 'rank' : 'ranks'}.`);
      if (is(/\): (.+) — choose (a shape|a defense)\.$/)) return say(`Choose ${x[2]} for ${x[1]}`, `On ${en}. Tap ${x[1]} to choose one.`);
      if (is(/: Redirect requires Reflect\.$/)) return say(`Add Reflect to ${en}`, 'Redirect needs it. You could remove Redirect instead.');
      if (is(/: Atomic needs Shrinking 20\.$/)) return say(`Raise ${en} to rank 20`, 'Atomic needs Shrinking 20. You could remove Atomic instead.');
      if (is(/: Absent Strength only applies to Insubstantial 1\.$/)) return say(`Change ${en} to rank 1`, 'Absent Strength only applies to Insubstantial 1. You could remove Absent Strength instead.');
      if (is(/: a personal effect needs Affects Others or Attack before range or area modifiers apply\.$/)) return say(`Add Affects Others or Attack to ${en}`, 'A personal effect needs one of them before range or area modifiers apply. You could remove the range or area modifier instead.');
      if (is(/: permanent effects can’t be in an array (\(p\.\d+\))\.$/)) return say(`Move ${en} out of its array`, `Permanent effects can’t be in an array ${x[1]}.`);
      if (is(/: unknown effect "(.+)"\.$/)) return say('Delete an unknown effect', `The app doesn’t recognize “${x[1]}”.`);
    }
    if (m) {
      const k = a.modes.indexOf(m);
      if (is(/ has no effects yet\.$|have no effects yet\.$/)) return say(k ? `Add an effect to alternate ${k}` : 'Add an effect to the first mode', 'This mode is empty. You could delete it instead.');
      if (is(/: an Alternate Effect can be worth at most as much as the primary \((\d+) > (\d+), (p\.\d+)\)\.$/)) return say(`Lower ${its(modeName(p, m))} worth from ${x[1]} to ${x[2]} points`, `An alternate mode can’t be worth more than the first mode (${x[3]}). You could raise the first mode instead.`);
    }
    if (p && is(/ has no effects\.$/)) return say(`Add an effect to ${pn}`, 'It doesn’t have any yet.');
    if (p && is(/: its array has no Alternate Effects yet\.$/)) return say('Add another mode to the array', `The array in ${pn} only has one mode.`);
    if (is(/^Unknown advantage "(.+)"\.$/)) return say('Remove an unknown advantage', `The app doesn’t recognize “${x[1]}”.`);
    if (is(/^(.+) is taken more than once( — add ranks instead)?\.$/)) return say(`Take ${x[1]} only once`, x[2] ? 'Add ranks to it instead.' : 'It’s there more than once.');
    if (is(/^(.+) (\d+) exceeds its maximum of (\d+)( \(half the series PL\))? (\(p\.\d+\))\.$/)) return say(`Lower ${x[1]} from ${x[2]} to ${x[3]}`, `${x[4] ? 'It can’t be more than half your power level' : `${x[3]} is the most ranks it can have`} ${x[5]}.`);
    if (is(/^(.+): choose the (.+) it applies to\.$/)) return say(`Choose the ${x[2]} for ${x[1]}`, 'Each time you take it, it applies to a different one.');
    if (is(/^(.+) has bought ranks but (.+) is absent \(no .+ defense\)\.$/)) return say(`Remove the ranks in ${x[1]}`, `${x[2]} is absent, so there’s no ${x[1]} defense.`);
    if (is(/^Equipment costs (\d+) equipment points but the Equipment advantage gives (\d+) \((\d+) ranks? would cover it\)\.$/)) return say(`Raise the Equipment advantage to rank ${x[3]}`, `Your equipment costs ${x[1]} equipment points, and you have ${x[2]}. You could remove some equipment instead.`);
    if (is(/^This hero has equipment \((\d+) equipment points\) but no ranks of the Equipment advantage to pay for it: (\d+) ranks? would cover it\.$/)) return say(`Take the Equipment advantage at rank ${x[2]}`, `Your equipment costs ${x[1]} equipment points, and you have none. You could remove the equipment instead.`);
    if (is(/^Skills: one rank is already paid for\. (\d+) ranks cost (\d+) points, the same as (\d+),/)) return say('Add 1 free skill rank', `${x[1]} ranks cost ${x[2]} points, and so do ${x[3]}. You can add one more to any skill at no cost.`);
    return say(t, '');
  }
  // (The app has just worked these out when it's redrawn: ctx. Otherwise, such as partway through a drag, it's done
  // here. Broken limits come first.)
  function recalc(ctx) {
    R.setRules(S);
    const d = ctx ? ctx.d : R.derive(S), lim = ctx ? ctx.lim : R.checkLimits(S), warn = ctx ? ctx.warn : R.validate(S);
    calc = { d, t: ctx ? ctx.t : R.totals(S), ctx: { size: d.size, str: d.ab.STR }, issues: lim.list.map(limitWarning).concat(warn.map(ruleWarning)), budget: host.budgetOf(S) };
  }
  const issuesOf = (t, id) => calc.issues.filter((i) => i[t] === id);
  const own = (p) => calc.issues.filter((i) => i.power === p.uid && !i.effect && !i.mode);
  const powerIssues = (p) => calc.issues.filter((i) => i.power === p.uid || p.effects.some((e) => e.uid === i.effect));
  const ownerOf = (i) => S.powers.find((p) => p.uid === i.power || p.effects.some((e) => e.uid === i.effect));

  // ------------------------------------------------------------ pieces
  const ICON = { back: 'M15 5l-7 7 7 7', undo: 'M9 14L4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11', redo: 'M15 14l5-5-5-5M20 9H9.500a5.500 5.500 0 0 0 0 11H13', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', go: 'M9 6l6 6-6 6', points: 'M4 19h16M7 19v-5M12 19V9M17 19V5' };
  const svg = (n) => `<svg class="b-i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`, go = svg('go').replace('b-i', 'b-i b-go');
  const ib = (a, icon, label, cls, off) => `<button type="button" class="b-ib ${cls || ''}" data-a="${esc(a)}" aria-label="${esc(label)}" title="${esc(label)}"${off ? ' disabled' : ''}>${svg(icon)}</button>`;
  const btn = (a, l, cls, off, m) => `<button type="button" class="b-btn ${cls || ''}" data-a="${esc(a)}"${off ? ' disabled' : ''}${m ? ` data-m="${esc(m)}"` : ''}>${esc(l)}</button>`;
  const pills = (a, list, cur) => `<div class="b-chips">${list.map(([v, l]) => `<button type="button" class="b-chip" data-a="${esc(`${a}|${v}`)}" aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</div>`;
  const seg = (a, list, cur) => pills(a, list, cur).replace('b-chips', 'b-seg');   // (in one row, which scrolls)
  const step = (a, v, label, min, max) => `<span class="b-step"><button type="button" data-a="${esc(a)}|-1" aria-label="Lower ${esc(label)}"${v <= min ? ' disabled' : ''}>−</button><output>${v}</output><button type="button" data-a="${esc(a)}|1" aria-label="Raise ${esc(label)}"${max != null && v >= max ? ' disabled' : ''}>+</button></span>`;
  // (data-k: what the field is, so that typing in it is one step to undo, js/shell.js record)
  const fid = (k) => `bn-${k}`, fk = (k) => `data-i="${esc(k)}" data-k="bn:${u.sel ? u.sel.id : ''}:${esc(k)}"`;
  const text = (k, label, v, ph) => `<label class="b-f" for="${fid(k)}"><span>${esc(label)}</span><input class="b-in" id="${fid(k)}" ${fk(k)} value="${esc(v)}" placeholder="${esc(ph || '')}" autocomplete="off"></label>`;
  // (no data-k: a search changes nothing, so what's added from it is a step of its own)
  const search = (k, label, v) => text(k, label, v).replace(/ data-k="[^"]*"/, '').replace('class="b-in"', 'class="b-in" type="search" autocapitalize="none" spellcheck="false" enterkeyhint="search"');
  const opt = (v, l, cur, off) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(l)}</option>`;
  const select = (k, label, cur, list) => `<label class="b-f" for="${fid(k)}"><span>${esc(label)}</span><select class="b-in" id="${fid(k)}" ${fk(k)}>${list.map((x) => (x.g ? `<optgroup label="${esc(x.g)}">${x.l.map((o) => opt(o[0], o[1], cur)).join('')}</optgroup>` : opt(x[0], x[1], cur))).join('')}</select></label>`;
  const check = (k, label, on, m) => `<label class="b-ck" for="${fid(k)}"${m ? ` data-m="${m}"` : ''}><input type="checkbox" id="${fid(k)}" ${fk(k)}${on ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  const slider = (k, v, min, max, label) => `<input type="range" class="b-range" id="${fid(k)}" ${fk(k)} min="${min}" max="${max}" value="${v}" aria-label="${esc(label)}">`;
  const line = (label, what) => `<div class="b-line"><span>${label}</span>${what}</div>`;
  // A row that opens something, with a button at its end. m: its name for js/motion.js.
  const row = (m, a, name, price, end, cls) => `<div class="b-r ${cls || ''}" data-m="${esc(m)}">${a ? `<button type="button" class="b-rb" data-a="${esc(a)}">` : '<div class="b-rb">'}<span class="b-x">${name}</span>${price ? `<span class="b-c">${price}</span>` : ''}${a ? `${end ? '' : go}</button>` : '</div>'}${end || ''}</div>`;
  const rows = (l) => `<div class="b-rows" data-m="rows">${l.join('')}</div>`;
  const added = '<span class="b-c b-added">Added</span>';
  // Properties, as a small table. A value with several parts ("250 ft short · 500 ft medium") gets a line for each.
  const props = (l) => (l.length ? `<dl class="b-props" data-m="props">${l.map(([k, v]) => `<div data-m="${esc(k)}"><dt>${esc(k)}</dt><dd>${v.split(' · ').map((x) => `<span>${esc(x)}</span>`).join('')}</dd></div>`).join('')}</dl>` : '');
  // Rules that fold away. (what: their HTML, made only when they're open)
  function fold(k, name, what, open) {
    const id = `${u.sel ? u.sel.id : ''}:${k}`, on = id in u.folds ? u.folds[id] : !!open;
    return `<div class="b-fold" data-m="fold:${esc(k)}"><button type="button" data-a="fold|${esc(id)}|${on ? '' : 1}" aria-expanded="${on}">${svg('go')}<span>${esc(name)}</span></button>${on ? `<div class="b-rt" data-m="text">${what()}</div>` : ''}</div>`;
  }
  // (what to do, why, then when it applies; on a block there's only room for what to do)
  const warnHtml = (i) => `<b>${esc(i.do)}</b>${i.why ? `<span>${esc(i.why)}</span>` : ''}${i.when ? `<span class="b-wh">${esc(i.when)}</span>` : ''}`;
  const warns = (l) => l.map((i, n) => `<div class="b-warn${i.limit ? '' : ' rule'}" data-m="w${n}">${warnHtml(i)}</div>`).join('');
  const todo = (l) => (l.length ? `<small class="b-w" data-m="w">${esc(l[0].do)}${l.length > 1 ? ` (and ${l.length - 1} more)` : ''}</small>` : '');
  const parts = (l) => l.filter(Boolean).map(([n, what, m]) => `<section class="b-part" data-m="${esc(m || n)}"><h2>${esc(n)}</h2>${what}</section>`).join('');
  // Names for a list whose things have none of their own: what each is, and which one of those it is.
  const names = (list, of) => { const n = {}; return list.map((x) => { const k = of(x); n[k] = (n[k] || 0) + 1; return `${k}#${n[k]}`; }); };

  // ------------------------------------------------------------ extras and flaws
  // Which part of the scene each one changes: you, the path to the target, or the impact. The rest are Other, and an
  // effect's own come first, in a group of their own.
  const AT = {};   // which part of the scene each changes (a first draft)
  'increased-action check-required concentration distracting fades feedback innate noticeable permanent reaction side-effect subtle sustained increased-duration tiring triggered uncontrolled unreliable'.split(' ').forEach((k) => { AT[k] = 'You'; });
  'accurate dimensional diminished-range extended-range grab-based homing inaccurate increased-range indirect reach reduced-range ricochet sense-dependent'.split(' ').forEach((k) => { AT[k] = 'Path'; });
  'affects-corporeal affects-insubstantial affects-objects affects-others alternate-resistance area contagious impervious increased-mass incurable insidious multiattack penetrating precise resistible reversible secondary-effect selective sleep split'.split(' ').forEach((k) => { AT[k] = 'Impact'; });
  function modsFor(e) {
    const mine = (R.EFF[e.eff].mods || []).map((md) => ({ md, g: 'own' })), ids = new Set(mine.map((x) => x.md.id));
    return mine.concat(R.generalMods().filter((md) => !ids.has(md.id)).map((md) => ({ md, g: AT[md.id] || 'Other' })));
  }
  function addMod(e, id, kind) {
    const m = { id, n: 1, opt: 0, text: '', to: null };
    if (id === 'custom-mod') Object.assign(m, { label: '', ck: kind || 'e', ct: 'r', cc: 1 });
    change(() => { e.mods.push(m); });
    const md = R.modDef(e.eff, m);
    toast(`Added ${md.name}`);
    if (!(md.pick || md.opts || md.custom)) return false;
    unpage(); u.pages = [{ t: 'mod', i: e.mods.length - 1, id }];   // (it needs a choice, so that's next)
    return true;
  }
  const modRules = (e, md, m) => html(host.modRules(e, md, m || {}));

  // ------------------------------------------------------------ the panel: everything about what's selected
  const costEq = (e) => { const c = R.effectCost(e); return `<div class="b-eq">${c.ratio}${c.flat ? `, ${signed(c.flat)} flat` : ''} at rank ${c.rank} = <b>${money(P(), c.total)}</b></div>`; };
  // Each is a list of [name, what's in it]. (Warnings come after the rank buttons, so they don't move them.)
  const PARTS = {
    effect(e) {
      const p = P(), def = R.EFF[e.eff], am = R.arrayOf(p, e), sib = p.effects.filter((x) => (x.mode || '') === (e.mode || '')), i = sib.indexOf(e), byOpts = def.rankFrom === 'options';
      const where = [['', 'Always on']].concat((p.arrays || []).map((a) => ({ g: arrName(p, a), l: a.modes.map((m, k) => [m.uid, `${k ? 'Alternate ' + k : 'First'}: ${modeName(p, m)}`]).concat([['alt:' + a.uid, 'A new mode']]) })), p.hq ? [] : [['new', 'A new array, as its first mode']]);
      const ws = warns(issuesOf('effect', e.uid)), note = def.banned ? `<p class="b-hint b-bad" data-m="ban">This effect isn’t allowed by ${esc(host.rulesName())}.</p>` : '';
      return [byOpts ? ['Options', costEq(e) + note + ws + options(e)]
        : ['Rank', line(esc(effName(e)), step('rank', int(e.rank), 'rank', 0, def.maxRank)) + costEq(e) + note + ws + props(R.effectMeasures(e, calc.ctx).map((m) => [m.label, m.value]))],
      !byOpts && def.costFrom ? ['Environments', options(e)] : null,
      ['Extras', modPart(e, 'e')], ['Flaws', modPart(e, 'f')],
      ['Settings', text('label', 'Name', e.label, effName(e)) + (!am && !int(p.activation) && R.isToggleable(e) ? check('on', 'Switched on', e.on !== false, 'on') : '') + config(e)
        + select('place', 'Part of', e.mode || '', where) + (am ? btn('sel|mode|' + e.mode, 'Change this mode', '', false, 'mode') : '')],
      ['Rules', fold('effect', effName(e), () => html(host.effectRules(e)))
        + names(e.mods, (m) => m.id).map((k, n) => { const m = e.mods[n], md = R.modDef(e.eff, m); return md ? fold(k, `${md.k === 'e' ? 'Extra' : 'Flaw'}: ${md.name}`, () => modRules(e, md, m)) : ''; }).join('')],
      ['Move or delete', `<div class="b-chips">${btn('shift|-1', 'Move up', '', i <= 0)}${btn('shift|1', 'Move down', '', i >= sib.length - 1)}${btn('dup', 'Duplicate')}${btn('del', 'Delete effect', 'bad')}</div>`]];
    },
    power(p) {
      const c = R.powerCost(p), list = S.powers.filter((x) => !x.equip === !p.equip), i = list.indexOf(p), what = p.vehicle ? 'vehicle' : p.hq ? 'headquarters' : p.equip ? 'item' : 'power';
      return [['Name', text('pname', `${what[0].toUpperCase()}${what.slice(1)} name`, p.name, p.equip ? 'Unnamed item' : 'Unnamed power') + warns(own(p))],
        p.vehicle ? ['Vehicle', vehicle(p)] : p.hq ? ['Headquarters', hq(p)] : null,
        p.equip ? null : ['Power-wide flaws', `<h3>Activation</h3>${pills('activation', [[0, 'None'], [1, 'Move action (−1)'], [2, 'Standard action (−2)']], int(p.activation))}${int(p.activation) ? check('pon', 'Activated now', p.on !== false, 'pon') : ''}`
          + `<h3>Removable</h3>${pills('removable', [[0, 'No'], [1, 'Removable (−1 per 5)'], [2, 'Easily removable (−2 per 5)']], int(p.removable))}${int(p.removable) ? check('indes', 'Indestructible (+1)', p.indestructible, 'indes') : ''}`
          + `<div class="b-eq">Effects ${c.subtotal}${c.removable ? ` − ${c.removable} removable` : ''}${c.activation ? ` − ${c.activation} activation` : ''} = <b>${pts(c.total)}</b></div>`],
        p.equip ? null : ['Rules', fold('activation', 'Activation', () => html(host.flawRules('activation'))) + fold('removable', 'Removable', () => html(host.flawRules('removable')))],
        ['Move or delete', `<div class="b-chips">${btn('pshift|-1', 'Move up', '', !i)}${btn('pshift|1', 'Move down', '', i === list.length - 1)}${btn('pdel', `Delete ${what}`, 'bad')}</div>`]];
    },
    array(a) {
      const pc = R.powerCost(P()), cur = R.activeMode(a);
      return [['Modes', rows(a.modes.map((m, k) => row('mode:' + m.uid, 'sel|mode|' + m.uid, `${esc(modeName(P(), m))}<small>${k ? 'Alternate ' + k : 'First mode'}${m === cur ? ', in use' : ''}</small>`, money(P(), pc.modes[m.uid].cost)))) + btn('addmode|' + a.uid, '+ Add an empty mode')],
        ['Settings', check('dynamic', 'Dynamic: share points between modes', a.dynamic) + '<p class="b-hint">Dynamic adds 1 point to the first mode, and each alternate with an effect costs 2 instead of 1.</p>'],
        ['Rules', fold('array', 'Arrays', () => html(host.flawRules('array')))],
        ['Break up or delete', `<div class="b-chips">${btn('break', 'Break up array')}${btn('adel', 'Delete array', 'bad')}</div>`]];
    },
    mode(m) {
      const p = P(), a = arrOfMode(m.uid), i = a.modes.indexOf(m), pc = R.powerCost(p), fx = R.modeEffects(p, m), cur = R.activeMode(a) === m;
      return [['Mode', text('mname', 'Mode name', m.name, modeName(p, m)) + `<div class="b-eq">${i ? `Worth <b>${pc.modes[m.uid].worth}</b> of the first mode’s ${pc.modes[a.modes[0].uid].worth}. Costs <b>${money(p, pc.modes[m.uid].cost)}</b>.` : `First mode. Costs <b>${money(p, pc.modes[m.uid].cost)}</b>.`}</div>${warns(issuesOf('mode', m.uid))}${btn('use', cur ? 'In use on the Sheet' : 'Use on the Sheet', '', cur)}`],
        ['Effects', rows(fx.map((e) => row('fx:' + e.uid, 'sel|effect|' + e.uid, esc(title(e)), `worth ${pc.effects[e.uid].total}`))) + btn('find|' + m.uid, '+ Add an effect')],
        ['Rules', fold('array', 'Arrays', () => html(host.flawRules('array')))],
        ['Move or delete', `<div class="b-chips">${btn('mfirst', 'Make it first', '', !i)}${btn('mshift|-1', 'Move up', '', !i)}${btn('mshift|1', 'Move down', '', i === a.modes.length - 1)}${btn('mdel', 'Delete mode', 'bad')}</div>`]];
    },
  };
  // An effect's own settings.
  function config(e) {
    const def = R.EFF[e.eff], c = e.cfg, out = [], L = (l) => l.map((x) => [x, x]);
    for (const k of def.ui || []) {
      if (k === 'defense') out.push(select('cfg-defense', 'Defense', c.defense || 'Toughness', L(['Toughness', 'Fortitude', 'Will'])));
      if (k === 'resist') out.push(select('cfg-resist', 'Resisted by', c.resist, L(def.resistChoice)));
      if (k === 'strength') out.push(check('cfg-strength', `Strength-based (adds Strength ${calc.ctx.str == null ? '—' : calc.ctx.str})`, c.strength));
      const kid = k === 'text' && e.eff === 'summon' ? host.minion(e) : null;
      if (kid) out.push(kid.barred ? '<p class="b-hint">Minions can’t have minions of their own.</p>' : select('minion', 'Minion', kid.value, kid.options) + (kid.value ? btn('minion', `Open ${kid.name}`, '', false, 'minion') : ''));
      else if (k === 'text') out.push(text('cfg-text', def.textLabel || 'Notes', c.text));
      if (k === 'attackSkill' && R.needsAttackCheck(e)) {
        const kind = R.effRange(e, false, calc.ctx.str) === 'close' ? 'Close Combat' : 'Ranged Combat', list = S.skills.filter((s) => s.skill === kind && s.spec);
        out.push(select('cfg-skill', 'Attack skill', c.skill || '', [['', list.length ? 'None' : `None (add a ${kind} specialty on Skills)`]].concat(list.map((s) => [R.skillLabel(s), `${R.skillLabel(s)} (+${int(s.ranks)})`]))));
      }
      if (k === 'conditions') D.AFFLICTION_CONDITIONS.forEach((l, i) => { const cur = (c.cond || [])[i] || ''; out.push(select('cond-' + i, `Condition, degree ${i + 1}`, cur, [['', 'Choose…']].concat(L(cur && !l.includes(cur) ? [cur].concat(l) : l)))); });
      if (k === 'trait') out.push(select('cfg-trait', 'Trait', c.trait || '', [['', 'Choose a trait…'], { g: 'Abilities', l: D.ABILITIES.map((a) => ['ab:' + a.id, `${a.name} (2 per rank)`]) }, { g: 'Defenses', l: D.DEFENSES.filter((x) => x.buy).map((x) => ['def:' + x.id, `${x.id} (1 per rank)`]) },
        { g: 'Skills', l: [...new Set(D.SKILLS.filter((s) => !s.spec).map((s) => s.id).concat(S.skills.filter((s) => s.spec).map(R.skillLabel)))].map((l) => ['skill:' + l, `${l} (1 per 2 ranks)`]) }, { g: 'Advantages', l: D.ADVANTAGES.filter((a) => a.ranked).map((a) => ['adv:' + a.id, `${a.name} (1 per rank)`]) }]));
      if (k === 'custom') out.push(line('Points per rank', step('cfgn|base', int(c.base), 'points per rank', 0)) + line('Flat points', step('cfgn|flat', int(c.flat), 'flat points', -99)));
    }
    if (def.cost === 'tier') out.push(select('cfg-tier', 'Scope', int(c.tier), def.tiers.map((x, i) => [i, `${x.l} (${x.c} per rank)`])));
    return out.join('');
  }
  // Effects made of options, such as Senses: what's chosen. (The rest are on a page of their own.)
  const optPrice = (o, n) => (o.r != null ? `${o.r * n} ${o.r * n === 1 ? 'rank' : 'ranks'}` : `+${o.c} per rank`) + (o.rankCost != null ? ` at ${pts(o.rankCost)} each` : '');
  function options(e) {
    const def = R.EFF[e.eff], list = e.cfg.options || [], ks = names(list, (o) => o.id);
    const one = (o, i) => {
      const od = def.options.find((x) => x.id === o.id) || { l: o.id, r: 0 }, n = Math.max(1, int(o.n));
      return `<div class="b-r b-opt" data-m="opt:${esc(ks[i])}"><div class="b-rb"><div class="b-line"><b>${esc(od.l)}</b><span class="b-c">${od.banned ? 'Not allowed' : optPrice(od, n)}</span></div>${od.rep ? step('optn|' + i, n, od.l, 1, od.max || 99) : ''}${od.text ? `<input class="b-in" id="${fid('optt-' + ks[i].replace(/\W/g, '-'))}" ${fk('optt-' + i)} value="${esc(o.text)}" placeholder="${esc(od.text)}" aria-label="${esc(od.l)}: ${esc(od.text)}" autocomplete="off">` : ''}</div>${ib('optdel|' + i, 'x', 'Remove ' + od.l, 'rm')}</div>`;
    };
    return (list.length ? rows(list.map(one)) : '<p class="b-hint" data-m="none">Nothing chosen yet.</p>') + btn('page|addopt', `+ Add an option (${def.options.length} to choose from)`);
  }
  function optRows(e) {
    const q = u.optq.trim().toLowerCase(), l = R.EFF[e.eff].options.filter((o) => o.l.toLowerCase().includes(q)), has = (id) => (e.cfg.options || []).some((o) => o.id === id);
    return l.length ? rows(l.map((o) => row('o:' + o.id, o.banned ? null : 'optadd|' + o.id, `${esc(o.l)}${has(o.id) ? '<small>Chosen</small>' : ''}`, o.banned ? 'Not allowed' : optPrice(o, 1), o.banned ? ' ' : ib('optadd|' + o.id, 'plus', 'Add ' + o.l)))) : '<p class="b-hint" data-m="none">No options match.</p>';
  }
  // An effect's extras or flaws. (Those it could have are on a page of their own.)
  function modPart(e, k) {
    const ks = names(e.mods, (m) => m.id), on = e.mods.map((m, i) => ({ m, i, md: R.modDef(e.eff, m) }));
    const list = on.filter((x) => (x.md ? x.md.k === k : k === 'e')).map(({ m, i, md }) => row('mod:' + ks[i], md ? `page|mod|${i}|${m.id}` : null, md ? `<b>${esc(md.name)}</b>${modSub(e, m, md, i)}` : `Unknown modifier ${esc(m.id)}`, md ? modPrice(md, m) : '', ib('moddel|' + i, 'x', 'Remove ' + (md ? md.name : m.id), 'rm')));
    return (list.length ? rows(list) : '') + btn('page|addmod|' + k, k === 'e' ? '+ Add an extra' : '+ Add a flaw');
  }
  function modSub(e, m, md, i) {
    const r = R.effRank(e), bits = [];
    if (md.banned) return `<small class="b-bad">Not allowed by ${esc(host.rulesName())}</small>`;
    if (md.pick && !m.text) return '<small class="b-bad">Needs a choice</small>';
    if (R.effectCost(e).freeMod === i) bits.push('required, so no discount');
    if (m.text) bits.push(m.text);
    if (md.opts) bits.push(md.opts[Math.min(int(m.opt), md.opts.length - 1)].l);
    if (md.max && R.modApps(md, m) > 1) bits.push('×' + R.modApps(md, m));
    if (md.t === 'r' && !md.whole && int(m.to) > 0 && int(m.to) < r) bits.push(`on ${int(m.to)} of ${r} ranks`);
    return bits.length ? `<small>${esc(bits.join(', '))}</small>` : '';
  }
  function modList(e, k) {
    const q = u.modq.trim(), all = modsFor(e).filter((x) => x.md.k === k), groups = ['own', 'You', 'Path', 'Impact', 'Other'].filter((g) => g === 'Other' || all.some((x) => x.g === g)), g = groups.includes(u.grp[k]) ? u.grp[k] : groups[0];
    const l = q ? all.map((x) => ({ x, s: searchScore(q, x.md.name, x.md.desc) })).filter((y) => y.s).sort((a, b) => b.s - a.s).map((y) => y.x) : all.filter((x) => x.g === g);
    const mine = `Your own ${k === 'e' ? 'extra' : 'flaw'}`, has = (md) => e.mods.some((m) => m.id === md.id);
    const list = l.map(({ md }) => row('add:' + md.id, 'page|look|' + md.id, esc(md.name) + (md.banned ? `<small class="b-bad">Not allowed by ${esc(host.rulesName())}</small>` : ''), defPrice(md), has(md) ? added : ib('modadd|' + md.id, 'plus', 'Add ' + md.name, '', md.banned)));
    if (q || g === 'Other') list.push(row('add:custom', `modadd|custom-mod|${k}`, mine, 'you set the cost', ib(`modadd|custom-mod|${k}`, 'plus', 'Add ' + mine.toLowerCase())));
    return (q ? '' : seg('grp|' + k, groups.map((x) => [x, x === 'own' ? 'For ' + effName(e) : x]), g)) + rows(list);
  }
  // A vehicle's or headquarters' own traits (bought with equipment points).
  const feats = (k, all, on) => `<h3>Features</h3><div class="b-feats">${all.map((f) => check(`${k}:${f}`, f, on.includes(f))).join('')}</div>`;
  function vehicle(p) {
    const v = p.vehicle, t = R.vehicleTraits(v), z = t.base;
    return select('v-size', 'Size', z.id, R.VEHICLE_SIZES.map((x) => [x.id, `${x.name} (${x.eg})`]))
      + line(`Strength <small>base ${z.str}, ${t.str} ep</small>`, step('vnum|str', Math.max(int(v.str), z.str), 'Strength', z.str, 40)) + line(`Toughness <small>base ${z.tough}, ${t.tough} ep</small>`, step('vnum|tough', Math.max(int(v.tough), z.tough), 'Toughness', z.tough, 40))
      + (z.def ? line(`Defense <small>size penalty ${z.def}, ${int(v.def)} bought off, ${t.def} ep</small>`, step('vnum|def', int(v.def), 'Defense penalty bought off', 0, -z.def)) : '')
      + feats('v-ft', R.VEHICLE_FEATURES, v.features || []);
  }
  function hq(p) {
    const q = p.hq, t = R.hqTraits(q, p.effects.length), list = q.features || [];
    return select('q-size', 'Size', t.base.id, R.HQ_SIZES.map((x) => [x.id, `${x.id} (${x.eg})`])) + line(`Toughness <small>${t.tough} ep</small>`, step('qtough', Math.max(6, int(q.tough) || 6), 'Toughness', 6, 40))
      + feats('q-ft', R.HQ_FEATURES.concat(list.filter((f) => !R.HQ_FEATURES.includes(f))), list) + text('q-new', 'Another feature', '', 'Type one, then press Enter') + '<p class="b-hint">Each effect here is a feature too: 1 equipment point, whatever it costs as a power.</p>';
  }

  // ------------------------------------------------------------ pages inside the panel: [title, what's in it]
  const PAGE = {
    addmod: (pg) => [pg.k === 'e' ? 'Add an extra' : 'Add a flaw', search('modq', pg.k === 'e' ? 'Search extras' : 'Search flaws', u.modq) + modList(found(u.sel), pg.k)],
    addopt: () => ['Add an option', search('optq', 'Search options', u.optq) + optRows(found(u.sel))],
    mod(pg) {
      const e = found(u.sel), m = e.mods[pg.i], md = R.modDef(e.eff, m), kind = md.k === 'e' ? 'extra' : 'flaw';
      const r = R.effRank(e), part = md.t === 'r' && !md.whole && r > 1, to = int(m.to) > 0 && int(m.to) < r ? int(m.to) : r, str = md.rng && !md.whole && e.eff === 'damage' && e.cfg.strength && int(calc.ctx.str) > 0 ? int(calc.ctx.str) : 0;
      return [md.name, `<div class="b-line"><b>${modPrice(md, m)}</b>${btn('moddel|' + pg.i, `Remove ${kind}`, 'bad')}</div>`
        + (md.custom ? text('m-label', 'Name', m.label) + pills('mset|ck', [['e', 'Extra'], ['f', 'Flaw']], m.ck) + pills('mset|ct', [['r', 'Per rank'], ['f', 'Flat']], m.ct) + line('Points', step('mnum|cc', Math.abs(md.c), 'points', 0)) : '')
        + (md.opts ? `<h3>Type</h3>${pills('mset|opt', md.opts.map((o, i) => [i, `${o.l} (${signed(o.c)})`]), Math.min(int(m.opt), md.opts.length - 1))}` : '')
        + (md.pick ? `<h3>${md.id === 'area' ? 'Shape' : 'Defense'}</h3>${pills('mset|text', md.pick.map((x) => [x, x]), m.text)}${m.text ? '' : '<div class="b-warn rule" data-m="choose"><b>Choose one</b></div>'}` : '')
        + (md.max ? line('How many', step('mnum|n', R.modApps(md, m), 'how many', 1, md.max === 'rank' ? Math.max(1, r) : md.max)) : '')
        + (part ? `<div class="b-line"><span>Ranks it covers</span><b>${to === r ? `All ${r}` : `${to} of ${r}`}</b></div>${slider('m-to', to, 1, r, 'Ranks it covers')}${host.partialSay(e, md, m, pg.i, r)}` : md.t === 'r' && md.whole && r > 1 ? `<p class="b-hint">Covers all ${r} ranks.</p>` : '')
        + (str ? line(`Strength ranks it covers (of ${str})`, step('mnum|str', Math.min(int(m.str), str), 'Strength ranks', 0, str)) : '')
        + (md.pick ? '' : text('m-text', 'Note', m.text)) + costEq(e) + (md.custom ? '' : fold('page:' + md.id, 'Rules', () => modRules(e, md, m), true))];
    },
    look(pg) {
      const e = found(u.sel), md = (modsFor(e).find((x) => x.md.id === pg.id) || {}).md;
      if (!md) return ['', ''];
      const has = e.mods.some((m) => m.id === md.id);
      return [md.name, `<p class="b-hint">${md.k === 'e' ? 'Extra' : 'Flaw'}, ${defPrice(md)}</p>${btn('modadd|' + md.id, md.banned ? `Not allowed by ${host.rulesName()}` : has ? 'Already added' : 'Add to ' + title(e), 'pri', has || md.banned)}<div class="b-rt">${modRules(e, md)}</div>`];
    },
    item(pg) {
      const x = catalog().find((y) => y.kind === pg.kind && y.id === pg.id);
      if (!x) return ['', ''];
      const folds = [...new Set(x.fx.map((e) => e.eff))];
      return [x.n, dests(x) + btn(`add|${x.kind}|${x.id}`, x.banned ? `Not allowed by ${host.rulesName()}` : 'Add ' + x.n, 'pri', x.banned) + `<p class="b-hint">${esc(x.kind === 'eff' ? `${x.t}, ${x.c}` : x.more)}</p>`
        + (x.kind === 'eff' ? `<div class="b-rt">${html(host.effectRules(x.fx[0]))}</div>` : folds.map((id, i) => fold('item:' + id, R.EFF[id].name, () => html(host.effectRules(x.fx.find((e) => e.eff === id))), !i)).join(''))];
    },
  };

  // ------------------------------------------------------------ Add Effect
  function dests(x) {
    const gear = x ? x.kind === 'gear' : u.find.kind === 'gear';
    if (gear) return '<p class="b-hint" data-m="to">This is added to your equipment.</p>';
    if (!u.pid) return '<p class="b-hint" data-m="to">This makes a new power.</p>';
    const p = P(), l = [['', p.equip ? 'Part of this' : 'Always on']];
    (p.arrays || []).forEach((a) => {
      a.modes.forEach((m) => { if (m.uid === u.find.mode) l.push([m.uid, 'In ' + modeName(p, m)]); });
      l.push(['alt:' + a.uid, p.arrays.length > 1 ? `New mode, ${arrName(p, a)}` : 'New mode in the array']);
    });
    if (!p.hq) l.push(['new', 'New array']);
    l.push(['power', 'New power']);
    return `<div class="b-f" data-m="to"><span>Add it as</span>${seg('dest', l, u.find.dest)}</div>`;
  }
  // Everything that can be added: effects, sample powers, and ready-made equipment.
  function catalog() {
    const why = (fx) => fx.some((e) => R.EFF[e.eff].banned);
    const list = R.effectsList().map((d) => ({ kind: 'eff', id: d.id, n: d.name, sub: d.type, c: effPrice(d), t: d.type, more: d.type + ' ' + d.desc, get fx() { return [host.newEffect(d.id)]; }, banned: !!d.banned }));
    for (const t of D.TEMPLATES) { const at = t.desc.split('•')[0].trim(); list.push({ kind: 'tpl', id: t.id, n: t.name, sub: 'Sample: ' + at, c: '', t: R.EFF[t.effects[0].eff].type, more: t.desc, get fx() { return t.effects.map((x) => host.newEffect(x.eff, x)); }, banned: why(t.effects) }); }
    for (const t of D.EQUIPMENT) { let made = null; const it = () => made || (made = host.gear(t)); list.push({ kind: 'gear', id: t.id, n: t.name, sub: t.cat, get c() { return `${R.powerCost(it()).total} ep`; }, t: 'Gear', more: t.desc || t.cat, get fx() { return it().effects; }, make: it }); }
    return list;
  }
  function results() {
    const f = u.find, q = f.q.trim();
    const l = catalog().filter((x) => (f.kind === 'all' ? x.kind !== 'gear' : x.kind === f.kind)).map((x) => ({ x, s: searchScore(q, x.n, x.more, x.sub) })).filter((y) => y.s);
    if (q) l.sort((a, b) => b.s - a.s);
    const mods = q && f.kind !== 'gear' ? D.GENERAL_MODS.filter((md) => q.toLowerCase().split(/\s+/).some((w) => w.length > 2 && md.name.toLowerCase().startsWith(w))).slice(0, 3).map((md) => md.name) : [];
    return (mods.length ? `<p class="b-eq" data-m="mods">${esc(mods.join(', '))}: to add an extra or flaw, tap an effect, then “Add an extra” or “Add a flaw”.</p>` : '')
      + (l.length ? rows(l.map(({ x }) => row(`${x.kind}:${x.id}`, `page|item|${x.kind}|${x.id}`, `<span class="b-n"><i class="b-dot t-${x.t}"></i>${esc(x.n)}</span><small>${esc(x.sub)}${x.banned ? ` · not allowed by ${esc(host.rulesName())}` : ''}</small>`, x.c, ib(`add|${x.kind}|${x.id}`, 'plus', 'Add ' + x.n, '', x.banned))))
        : mods.length ? '' : '<p class="b-hint" data-m="none">Nothing matches. Try a shorter word.</p>');
  }
  const findPage = () => search('q', u.find.kind === 'gear' ? 'Search equipment' : 'Search effects and samples', u.find.q) + dests() + seg('kind', [['all', 'All'], ['eff', 'Effects'], ['tpl', 'Samples'], ['gear', 'Equipment']], u.find.kind) + results();
  function openFind(dest, kind) { enter(null, { q: '', kind: kind || 'all', dest: u.pid ? dest || '' : 'power', mode: dest && !/^(alt:|new|power)/.test(dest) ? dest : null }); u.swipe = null; }
  function newArray(p) { const a = { uid: uid(), dynamic: false, active: null, modes: [{ uid: uid(), name: '' }, { uid: uid(), name: '' }] }; (p.arrays = p.arrays || []).push(a); return a; }
  // dest: '' (always on), 'new' (a new array's first mode), 'alt:<array>' (a new mode), or a mode.
  function place(p, e, dest) {
    if (!dest) delete e.mode;
    else if (dest === 'new') e.mode = newArray(p).modes[0].uid;
    else if (dest.startsWith('alt:')) { const m = { uid: uid(), name: '' }; p.arrays.find((a) => a.uid === dest.slice(4)).modes.push(m); e.mode = m.uid; }
    else e.mode = dest;
  }
  // A new power (or item), open, with its first effect (or else its settings) in the panel.
  function openNew(p) {
    change(() => { S.powers.push(R.migratePower(p)); });
    u.pid = p.uid;
    if (p.effects.length && !p.vehicle && !p.hq) pick('effect', p.effects[0].uid); else pick('power');
    u.open = 'half';
    toast('Added ' + powerName(p));
  }

  // ------------------------------------------------------------ Points and Checks
  // A limit's gauge: its total against its limit, the bar in its parts, what each part is, and how much room is
  // left. segs: [value, colour]; names: [colour, name, value]. Over the limit, a line marks where the limit is.
  function gauge(v, segs, names) {
    // (a negative part takes its length off the others, so the bar is as long as the total)
    let debt = segs.reduce((n, x) => n - Math.min(0, x[0]), 0);
    segs = segs.map(([n, c]) => { const cut = Math.min(Math.max(0, n), debt); debt -= cut; return [Math.max(0, n) - cut, c]; });
    const scale = Math.max(v.max, v.value, 1), room = v.max - v.value;
    return `<div class="b-ga ${room < 0 ? 'over' : room <= 1 ? 'near' : ''}" data-m="g:${esc(v.key)}"><div class="b-ga-t"><b>${esc(v.label)}</b><span class="b-room">${room < 0 ? `${-room} over` : room ? `${room} spare` : 'at limit'}</span><span class="b-num"><b>${v.value}</b> / ${v.max}</span></div>`
      + `<div class="b-ga-b" aria-hidden="true">${segs.map(([n, c]) => `<i class="k-${esc(c)}" style="width:${100 * n / scale}%"></i>`).join('')}<u style="left:${Math.min(100, 100 * v.max / scale)}%"></u></div>`
      + `<div class="b-ga-n">${names.map(([c, n, x]) => `<span><span class="k-${esc(c)}">${esc(n)}</span> ${esc(x)}</span>`).join('')}</div></div>`;
  }
  const VIEW = {
    points() {
      const t = calc.t, left = calc.budget - t.total, all = Math.max(calc.budget, t.total, 1), ep = t.ep;
      const list = (equip) => S.powers.filter((p) => !p.equip === !equip).map((p) => row('p:' + p.uid, 'power|' + p.uid, esc(powerName(p)) + (p.uid === u.pid ? '<small>Open now</small>' : ''), money(p, R.powerCost(p).total)));
      const gear = list(true);
      return ['Points', parts([['Where they go', `<div class="b-eq"><b>${t.total} of ${calc.budget} points spent.</b> ${left < 0 ? `${pts(-left)} over.` : left ? `${pts(left)} left.` : 'None left.'}</div><div>${[['Abilities', t.ab], ['Defenses', t.def], ['Skills', t.sk], ['Advantages', t.adv], ['Powers', t.pw]].map(([n, v]) => `<div class="b-pb"><span>${n}</span><span class="b-bg" aria-hidden="true"><i style="width:${clamp(100 * v / all, 0, 100)}%"></i></span><b class="b-num">${v}</b></div>`).join('')}</div>`],
        ['Go to a power', list(false).length ? rows(list(false)) : '<p class="b-hint">No powers yet.</p>'],
        gear.length || ep.have ? ['Equipment', `<div class="b-eq"><b>${ep.used} of ${ep.have} equipment points used.</b></div>${gear.length ? rows(gear) : ''}`] : null])];
    },
    // Warnings, if there are any, then the gauges: how close everything is to its power level limit.
    checks() {
      const l = calc.issues, d = calc.d, pl = int(S.pl), num = (x) => (typeof x === 'number' ? x : 0), sg = (x) => (x == null ? '—' : signed(x)), viol = R.violations(S, d), of = (g) => viol.filter((v) => v.group === g);
      const list = l.map((i, n) => { const p = ownerOf(i); return row('warn' + n, p || i.tab ? `goto|${n}` : null, `${warnHtml(i)}${p ? `<span class="b-wh">In ${esc(powerName(p))}</span>` : ''}`, '', '', i.limit ? 'lim' : 'rule'); });
      const defs = of('defense').map((v) => gauge(v, v.parts.map((x) => [num(x.value), x.label]), v.parts.map((x) => [x.label, x.label, x.value == null ? '—' : x.value])));
      const atks = of('attack').map((v) => {
        const a = d.attacks.find((x) => 'atk:' + x.key === v.key), dc = a.dc != null ? ` · DC ${a.dc}` : '';
        return a.check ? gauge(v, [[a.attack, 'atk'], [a.rank, 'eff']], [['atk', 'Attack', signed(a.attack)], ['eff', a.effect, a.rank + dc]]) : gauge(v, [[a.rank, 'eff']], [['eff', a.effect, `${a.rank}${dc} · ${a.area ? 'area' : 'perception'}, no attack roll`]]);
      }).concat(d.attacks.filter((a) => a.blocked).map((a) => `<p class="b-hint" data-m="blocked:${esc(a.key)}">${esc(a.name)}: can’t attack while ${esc(a.blocked)} is active.</p>`));
      // (every trained skill, and untrained ones close to the limit; the closest first)
      const skills = of('skill').filter((v) => { const k = d.skills.find((x) => 'skill:' + x.label === v.key); return (k && k.ranks > 0) || v.value >= v.max - 2; }).sort((x, y) => (y.value - y.max) - (x.value - x.max)).map((v) => {
        const k = d.skills.concat(d.untrained).find((x) => 'skill:' + x.label === v.key) || {};
        return gauge(v, [[v.value, 'sk']], [['', k.ab, `${sg(d.ab[k.ab])}${k.ranks ? ` + ${k.ranks} ${k.ranks > 1 ? 'ranks' : 'rank'}` : ' (untrained)'}${k.bonus ? ` ${signed(k.bonus)} from advantages/powers` : ''}`]]);
      });
      const sec = (n, note, l2) => [n, `<p class="b-hint">${note}</p><div class="b-gs" data-m="gs">${l2.join('')}</div>`];
      return ['Checks', parts([l.length ? [`${l.length} ${l.length === 1 ? 'warning' : 'warnings'}`, `<div class="b-rows b-wl" data-m="rows">${list.join('')}</div>`, 'warnings'] : null, sec('Defenses', `Each pair can total up to ${2 * pl} (2 × PL).`, defs),
        atks.length ? sec('Attacks & effects', `Attack plus rank can total up to ${2 * pl} (2 × PL). With no attack roll, rank can be up to ${pl} (PL). These use what’s active now.`, atks) : null,
        sec('Skills', `Each bonus can be up to ${pl + 10} (PL + 10).`, skills.length ? skills : ['<p class="b-hint" data-m="none">No trained skills yet.</p>'])])];
    },
  };

  // ------------------------------------------------------------ the list and the board
  // (data-d: it can be picked up and moved, as "kind|id")
  function listHtml() {
    const t = calc.t, ep = t.ep, gear = S.powers.filter((p) => p.equip), mine = S.powers.filter((p) => !p.equip);
    const one = (p) => `<div class="b-sw${u.swipe === p.uid ? ' open' : ''}" data-m="@p:${p.uid}" data-sw="${p.uid}" data-d="power|${p.uid}"><button type="button" class="b-del" data-a="swdel|${p.uid}" aria-label="Delete ${esc(powerName(p))}">${svg('x')}</button>`
      + `<button type="button" class="b-blk t-${typeOf(p)}" data-a="power|${p.uid}">${p.equip ? html(host.eqIcon(p.vehicle ? 'vehicle' : p.hq ? 'hq' : 'item')) : '<i class="b-dot b-sq"></i>'}<b>${esc(powerName(p))}</b><span class="b-num">${money(p, R.powerCost(p).total)}</span><small>${esc(p.effects.map(title).join(', ') || (p.vehicle ? 'A vehicle' : p.hq ? 'A headquarters' : 'No effects yet'))}</small>${todo(powerIssues(p))}</button></div>`;
    return `<div class="b-lab"><span>Powers</span><span>${pts(t.pw)}</span></div>${mine.map(one).join('')}${mine.length ? '' : '<p class="b-hint" data-m="none">No powers yet.</p>'}<button type="button" class="b-add" data-m="new" data-a="find">+ New power</button>`
      + `<div class="b-lab${ep.used > ep.have ? ' over' : ''}" data-m="eqh"><span>Equipment</span><span>${ep.used} / ${ep.have} ep</span></div>${gear.map(one).join('')}${gear.length || ep.have ? '' : '<p class="b-hint" data-m="noeq">Take the Equipment advantage for 5 equipment points per rank.</p>'}`
      + `<div class="b-chips" data-m="eqadd">${btn('find||gear', '+ Gear')}${btn('newgear|vehicle', '+ Vehicle')}${btn('newgear|hq', '+ Headquarters')}</div>`;
  }
  // (outlined on the board only while the panel's about it)
  const isSel = (t, id) => u.open !== 'shut' && !inView() && !!u.sel && u.sel.t === t && u.sel.id === id;
  // (Warnings wait until anything being moved is put down, as their coming and going would move what's around it.)
  function block(p, e, pc, tag) {
    const am = R.arrayOf(p, e), off = !R.uiActive(p, e) && !am;
    return `<button type="button" class="b-blk t-${(R.EFF[e.eff] || {}).type}${off ? ' off' : ''}" data-m="@e:${e.uid}" data-d="effect|${e.uid}" data-a="sel|effect|${e.uid}" aria-pressed="${isSel('effect', e.uid)}"><i class="b-dot"></i><b>${esc(title(e))}</b><span class="b-num">${costLine(p, e, pc)}</span><small>${off ? 'Off · ' : ''}${tag ? esc(tag) + ' · ' : ''}${esc(R.effectText(e, calc.ctx))}</small>${held ? '' : todo(issuesOf('effect', e.uid))}</button>`;
  }
  const slim = (a, on, name, cost, sub, ws, m, d) => `<button type="button" class="b-blk slim" data-m="${m}"${d ? ` data-d="${d}"` : ''} data-a="${a}" aria-pressed="${on}"><i class="b-dot b-sq"></i><b>${esc(name)}</b><span class="b-num">${cost}</span>${sub ? `<small>${esc(sub)}</small>` : ''}${todo(ws)}</button>`;
  function boardHtml() {
    const p = P(), pc = R.powerCost(p), loose = p.effects.filter((e) => !R.arrayOf(p, e));
    const flaws = [int(p.activation) ? `Activation${p.on === false ? ' (off now)' : ''}` : '', int(p.removable) ? (int(p.removable) > 1 ? 'Easily removable' : 'Removable') : ''].filter(Boolean).join(', ');
    let out = slim('sel|power|' + p.uid, isSel('power', p.uid), settingsName(p), money(p, pc.total), p.vehicle || p.hq ? 'Name, size, traits and features' : p.equip ? 'Name and order' : flaws || 'Name, power-wide flaws and order', own(p), 'set');
    out += `<div class="b-lab" data-m="lab">${p.vehicle ? 'Speed and systems' : p.hq ? 'Effects (features)' : 'Always on'}</div>${loose.map((e) => block(p, e, pc)).join('')}<button type="button" class="b-add" data-m="add" data-z="loose" data-a="find|">+ Add an effect</button>`;
    for (const a of p.arrays || []) {
      const cur = R.activeMode(a);
      out += `<div class="b-arr" data-m="a:${a.uid}">${slim('sel|array|' + a.uid, isSel('array', a.uid), `${arrName(p, a)}: one mode at a time`, money(p, a.modes.reduce((n, m) => n + pc.modes[m.uid].cost, 0)), a.dynamic ? 'Dynamic' : '', [], 'head')}`;
      a.modes.forEach((m, i) => {
        // (a mode with one effect, and nothing else to say, is just that effect)
        const fx = R.modeEffects(p, m), ws = held ? [] : issuesOf('mode', m.uid), tag = `${i ? `Alternate ${i}` : 'First'}${m === cur ? ', in use' : ''}`, box = fx.length !== 1 || m.name || ws.length || isSel('mode', m.uid);
        out += `<div class="b-mode${box ? ' box' : ''}" data-m="@m:${m.uid}" data-mode="${m.uid}">${box ? slim('sel|mode|' + m.uid, isSel('mode', m.uid), modeName(p, m), money(p, pc.modes[m.uid].cost), `${tag}${i ? `, worth ${pc.modes[m.uid].worth} of ${pc.modes[a.modes[0].uid].worth}` : ''}`, ws, 'head', 'mode|' + m.uid) : ''}${fx.map((e) => block(p, e, pc, box ? '' : tag)).join('')}${fx.length ? '' : `<button type="button" class="b-add" data-m="fill" data-z="mode|${m.uid}" data-a="find|${m.uid}">+ Add an effect</button>`}</div>`;
      });
      out += `<button type="button" class="b-add" data-m="more" data-z="array|${a.uid}" data-a="find|alt:${a.uid}">+ Add a mode</button></div>`;
    }
    return out + (p.hq ? '' : '<button type="button" class="b-add" data-m="start" data-z="new" data-a="find|new">+ Start an array</button>');   // (a headquarters' effects are a point each anyway)
  }
  // What the panel's showing: { key, deep (how many pages in), title, sub, body }.
  function panel() {
    const pg = u.pages[u.pages.length - 1], base = u.find ? 'find' : u.view || (u.sel ? `${u.sel.t}:${u.sel.id}` : '');
    const selName = () => { const x = found(u.sel); return u.sel.t === 'effect' ? title(x) : u.sel.t === 'power' ? settingsName(x) : u.sel.t === 'array' ? arrName(P(), x) : modeName(P(), x); };
    const pgear = u.find && (pg && pg.t === 'item' ? pg.kind : u.find.kind) === 'gear', who = pgear ? 'Equipment' : u.pid ? powerName(P()) : 'New power', make = (key, name, sub, body) => ({ base, key: `${base}/${key}`, deep: u.pages.length, title: name, sub, body });
    if (pg) { const [n, body] = PAGE[pg.t](pg); return make(u.pages.map((x) => `${x.t}:${x.k || ''}${x.kind || ''}${x.id || ''}${x.i == null ? '' : x.i}`).join('/'), n, u.find ? who : selName(), body); }
    if (u.find) return make('', pgear ? 'Add equipment' : 'Add Effect', who, findPage());
    if (u.view) { const [n, body] = VIEW[u.view](); return make('', n, S.name || 'Unnamed hero', body); }
    const x = found(u.sel), p = P(), pc = R.powerCost(p);
    const sub = u.sel.t === 'effect' ? `${effName(x)}, ${costLine(p, x, pc)}` : u.sel.t === 'power' ? money(p, pc.total) : u.sel.t === 'array' ? `One mode at a time, ${money(p, x.modes.reduce((n, m) => n + pc.modes[m.uid].cost, 0))}` : money(p, pc.modes[x.uid].cost);
    return make('', selName(), sub, parts(PARTS[u.sel.t](x)));
  }

  // ------------------------------------------------------------ the layer
  const el = (cls, tag, props) => h(tag || 'div', Object.assign({ class: cls }, props || {}));
  const list = el('b-list'), board = el('b-board', 'div', { tabindex: '-1' }), pane = el('b-pane'), bar = el('b-bar', 'header'), screen = el('b-screen', 'section', { 'aria-label': 'Power' });
  const views = el('b-views'), acts = el('b-acts'), grip = el('b-grip', 'button', { type: 'button' }), tray = el('b-tray', 'section', { 'aria-label': 'Settings' }), edgeEl = (cls) => el(`edge ${cls}`, 'div', { 'aria-hidden': 'true' }), fade = edgeEl('bottom b-fade'), above = edgeEl('top'), below = edgeEl('bottom');
  const stage = el('b-stage'), tools = el('b-tools', 'nav', { 'aria-label': 'This character' }), note = el('b-toast', 'div', { role: 'status' }), root = h('div', { id: 'bench', class: 'bn no-print' });
  // (What scrolls has a box inside it, with its background. The desktop app's webview draws text too heavily on a
  // layer that's see-through where the text is, and a scrolling box's own background isn't on the layer that scrolls.)
  board.append(pane); screen.append(bar, board, above, below); tray.append(grip, views, acts); stage.append(tray, fade); root.append(screen, stage, note, tools);
  const app = () => document.getElementById('app'), side = () => !SHELL.phone();   // (side: the panel's beside the board)
  let shown = false;   // whether it's in use at all

  let noteT = 0;
  function toast(t) {
    morph(note, `<span>${esc(t)}</span><button type="button" data-a="undo">Undo</button>`);
    note.classList.add('on');
    clearTimeout(noteT); noteT = setTimeout(() => note.classList.remove('on'), 5000);
  }
  const hush = () => { clearTimeout(noteT); note.classList.remove('on'); };

  // ------------------------------------------------------------ the power's screen slides in, and the app out a little
  // It can be turned back partway. `at`: how far in it is (0 to 1), when it's still.
  const PAN = { duration: 430, easing: EASE, fill: 'both' };
  let slid = { at: 0, anims: [], to: 0 };
  function pan(to, now) {
    if (to === slid.to && !now) return;
    const a = app(), from = slid.anims.length ? clamp(1 - new DOMMatrix(getComputedStyle(screen).transform).m41 / (screen.offsetWidth || 1), 0, 1) : slid.at, was = slid.anims;
    const settle = () => { slid.anims.forEach((x) => x.cancel()); slid = { at: to, anims: [], to }; screen.classList.toggle('on', !!to); a.style.visibility = to ? 'hidden' : ''; if (!to) pane.replaceChildren(); };
    root.classList.toggle('in', !!to); a.inert = !!to;
    a.style.visibility = ''; screen.classList.add('on');
    if (now || calm()) { slid.anims = was; settle(); return; }
    const anims = [screen.animate([{ transform: `translateX(${100 * (1 - from)}%)` }, { transform: `translateX(${100 * (1 - to)}%)` }], PAN), a.animate([{ transform: `translateX(${-30 * from}%)` }, { transform: `translateX(${-30 * to}%)` }], PAN)];
    was.forEach((x) => x.cancel());
    if (!was.length) afterDrawn(anims);
    slid = { at: from, anims, to };
    anims[0].onfinish = () => { if (slid.anims === anims) settle(); };
  }

  // ------------------------------------------------------------ the panel slides, at one size
  // It's as big as the larger of where it's from and where it's going until it gets there. How much of it shows is
  // in px (its height, or on a tablet its width): `at` when it's still, and worked out while it's moving or held.
  const SLIDE = { duration: 400, easing: EASE, fill: 'both' };
  let tr = { at: 0, anim: null, held: null, to: 0 };
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const size = (open) => (open === 'shut' ? 0 : side() ? tray.offsetWidth : open === 'full' ? stage.clientHeight : Math.min(23 * rem(), 0.58 * (innerHeight - 7 * rem()), stage.clientHeight));
  const part = () => { if (!tr.anim && !tr.held) return tr.at; const m = new DOMMatrix(getComputedStyle(tray).transform); return (side() ? tray.offsetWidth : tray.offsetHeight) - (side() ? m.m41 : m.m42); };
  const away = (total, px) => (side() ? `translateX(${total - px}px)` : `translateY(${total - px}px)`);
  const scroller = () => { const v = views.querySelector(':scope > .b-view:not([data-out])'); return v && v.lastElementChild; };
  function setHeight(px) {
    if (side()) { tray.style.height = ''; return; }
    // (being taller can leave less to scroll, which would move what's in it: it's eased there instead)
    const b = scroller(), y = b ? b.scrollTop : 0;
    tray.style.height = `${px}px`;
    const d = b ? y - b.scrollTop : 0;
    if (d > 0 && !calm()) for (const x of b.children) x.animate([{ transform: `translateY(${-d}px)` }, { transform: 'none' }], { duration: SLIDE.duration, easing: EASE });
  }
  function slide(now) {
    const to = size(u.open), from = part();
    if (!now && !tr.held && to === (tr.anim ? tr.to : tr.at)) return;
    const old = tr.anim;
    const settle = () => {
      if (tr.anim) tr.anim.cancel();
      tr = { at: to, anim: null, held: null, to };
      tray.style.transform = ''; tray.style.visibility = to ? 'visible' : '';
      setHeight(to);
      if (!to) { views.replaceChildren(); last = null; }
      root.style.setProperty('--b-pad', `${!side() && u.open === 'half' ? to : 0}px`);
      edge();
    };
    if (now || calm()) { settle(); return; }
    const total = side() ? tray.offsetWidth : Math.max(from, to);
    if (!side()) setHeight(total);
    tray.style.visibility = 'visible';
    if (to > from && u.open === 'half' && !side()) root.style.setProperty('--b-pad', `${to}px`);   // (room to scroll the board clear of it)
    const anim = tray.animate([{ transform: away(total, from) }, { transform: away(total, to) }], SLIDE);
    if (old) old.cancel();
    for (const x of fade.getAnimations()) if (x.constructor === Animation) x.cancel();
    const all = [anim];
    if (side()) all.push(fade.animate([{ transform: away(total, from) }, { transform: away(total, to) }], Object.assign({}, SLIDE, { fill: 'backwards' })));   // (its fade goes with it)
    if (!old && !tr.held) afterDrawn(all);
    tray.style.transform = '';
    tr = { at: from, anim, held: null, to };
    anim.onfinish = () => { if (tr.anim === anim) update(board, settle); };
  }
  // There's a gradient wherever there's more to scroll to (as in the rest of the app: js/edges.js).
  function edge() {
    const b = scroller(), more = (x) => x.scrollHeight - x.clientHeight - x.scrollTop > 12;
    fade.classList.toggle('on', u.open !== 'shut' && !!b && more(b));
    if (b) b.previousElementSibling.classList.toggle('on', b.scrollTop > 12);
    above.classList.toggle('on', board.scrollTop > 12); below.classList.toggle('on', more(board));
  }
  for (const x of [views, board]) x.addEventListener('scroll', edge, { capture: true, passive: true });
  // (what's in them can change size a little at a time)
  const grown = new ResizeObserver(edge);
  grown.observe(pane);
  new ResizeObserver(() => { if (shown && !tr.anim && !tr.held) slide(true); }).observe(stage);

  // Its handle: drag it to any size, or tap it to switch between half and full.
  grip.addEventListener('pointerdown', (e) => {
    if (e.button || side()) return;
    tr.held = { y: e.clientY, from: part(), moved: false, seen: [] };
    grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener('pointermove', (e) => {
    const g = tr.held; if (!g) return;
    const dy = e.clientY - g.y, all = stage.clientHeight;
    if (!g.moved) {
      if (Math.abs(dy) < 6) return;
      g.moved = true;
      tray.style.transform = away(all, g.from);
      if (tr.anim) { tr.anim.cancel(); tr.anim = null; }
      setHeight(all);
    }
    tray.style.transform = away(all, clamp(g.from - dy, 0, all));
    g.seen.push([e.timeStamp, e.clientY]); while (g.seen.length > 2 && e.timeStamp - g.seen[0][0] > 100) g.seen.shift();
  });
  const letGo = (e) => {
    const g = tr.held; if (!g) return;
    if (!g.moved) { tr.held = null; return; }
    grip._dragged = true; setTimeout(() => { grip._dragged = false; }, 80);
    if (e.type === 'pointerup') {
      const a = g.seen[0], b = g.seen[g.seen.length - 1], v = b[0] > a[0] && e.timeStamp - b[0] < 60 ? (a[1] - b[1]) / (b[0] - a[0]) : 0;
      const px = part() + v * 160, half = size('half'), full = size('full');   // (where a flick would take it)
      const to = u.find ? (px < full * 0.7 ? 'shut' : 'full') : px > (half + full) / 2 ? 'full' : px > half / 2 ? 'half' : 'shut';
      if (to === 'shut') ACT.close(); else u.open = to;
    }
    draw({ show: true });
  };
  grip.addEventListener('pointerup', letGo); grip.addEventListener('pointercancel', letGo);

  // ------------------------------------------------------------ what's in the panel
  // Each thing it shows is a view of its own, with its own scroll. One page in, a view comes in from the right; back
  // out, it goes the same way; and something else altogether fades in over the last.
  let last = null;   // what it's showing (see panel)
  const tops = {};   // how far down each view was, for coming back to it
  function show(v) {
    const body = `<div class="b-head${v.deep ? ' sub' : ''}">${v.deep ? ib('back', 'back', 'Back') : ''}<div><b>${esc(v.title)}</b>${v.sub ? `<small>${esc(v.sub)}</small>` : ''}</div></div><div class="edge top" aria-hidden="true"></div><div class="b-body"><div class="b-pane">${v.body}</div></div>`;
    const cur = views.querySelector(':scope > .b-view:not([data-out])');
    if (cur && last && last.key === v.key) { update(cur, () => morph(cur, body)); last = v; return; }
    const next = el('b-view');
    if (cur) tops[last.key] = cur.lastElementChild.scrollTop;
    morph(next, body);
    next.children[1]._own = true;   // (edge() turns it on and off)
    grown.observe(next.lastElementChild.firstElementChild);
    for (const x of views.querySelectorAll(':scope > [data-out]')) x.remove();
    views.append(next);
    const same = cur && last.base === v.base, way = same ? Math.sign(v.deep - last.deep) : 0;
    if (way < 0 || (last && v.key === last.from)) next.lastElementChild.scrollTop = tops[v.key] || 0;
    if (cur) {
      const at = getComputedStyle(cur), from = { transform: at.transform, opacity: at.opacity };
      cur.getAnimations().forEach((a) => a.cancel());
      cur.setAttribute('data-out', ''); cur.inert = true;
      for (const x of cur.querySelectorAll('[id]')) x.removeAttribute('id');
      if (calm() || !tr.to) cur.remove();
      else {
        const time = { duration: way ? 340 : 220, easing: EASE, fill: 'both' };
        if (way < 0) views.append(cur);   // (going back, the page that's leaving is on top)
        const a = cur.animate([from, way ? { transform: `translateX(${way > 0 ? -25 : 100}%)`, opacity: 1 } : { transform: 'none', opacity: 0 }], time);
        const b = next.animate([way ? { transform: `translateX(${way > 0 ? 100 : -25}%)` } : { transform: 'translateY(0.75rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], Object.assign({}, time, { fill: 'backwards' }));
        afterDrawn([a, b]);
        a.onfinish = () => cur.remove();
      }
    }
    last = v;
  }

  // ------------------------------------------------------------ drawing
  // Put right anything that's gone (after an undo, say).
  function mend() {
    if (u.pid && !P()) { Object.assign(u, { pid: null, sel: null, pages: [], find: null, view: null, saved: null, open: 'shut' }); return; }
    if (!u.pid) { if (!inView()) u.open = 'shut'; u.pages = u.find ? u.pages.filter((x) => x.t === 'item') : []; }
    const ok = (x) => {
      if (x.t === 'item') return !!u.find;
      const e = u.sel && u.sel.t === 'effect' && found(u.sel);
      if (!e) return false;
      if (x.t === 'mod') { const m = e.mods[x.i]; return !!m && m.id === x.id && !!R.modDef(e.eff, m); }
      return x.t !== 'addopt' || !!R.EFF[e.eff].options;
    };
    if (u.pid && !found(u.sel)) {
      const keep = { view: u.view, find: u.find, open: u.open, pages: u.pages };
      pick('power');
      if (keep.view || keep.find) Object.assign(u, keep, { saved: { open: 'shut', pages: [] } }); else u.open = 'shut';
    }
    const trim = (o) => { const good = o.pages.filter(ok); if (good.length !== o.pages.length) { const w = o.pages.find((x) => x.was); if (w && !good.some((x) => x.was)) o.open = w.was; o.pages = good; } };
    trim(u); if (u.saved) { const f = u.find; u.find = null; trim(u.saved); u.find = f; }
    if (u.find && u.pid) {
      if (u.find.mode && !M(u.find.mode)) u.find.mode = null;
      const d = u.find.dest; if (d.startsWith('alt:') ? !A(d.slice(4)) : d && d !== 'new' && d !== 'power' && !M(d)) u.find.dest = '';
    }
    if (u.swipe && !S.powers.some((p) => p.uid === u.swipe)) u.swipe = null;
  }
  // o.ctx: what the app's just worked out. o.show: bring what's selected into view on the board. o.now: no moving
  // into place (it's only just appeared).
  function draw(o) {
    o = o || {};
    mend(); recalc(o.ctx);
    const go2 = o.now ? (r, f) => f() : update;
    go2(list, () => morph(list, listHtml()));
    if (u.pid) {
      const p = P();
      morph(bar, `${ib('home', 'back', 'Back to your powers')}<span class="b-t">${esc(powerName(p))}</span><span class="b-m"><b>${money(p, R.powerCost(p).total)}</b><span class="${calc.t.total > calc.budget ? 'over' : ''}">${calc.t.total} / ${calc.budget}</span></span>`);
      if (board.dataset.p !== p.uid || !pane.firstChild) { board.dataset.p = p.uid; pane.replaceChildren(); board.scrollTop = 0; morph(pane, boardHtml()); } else go2(board, () => morph(pane, boardHtml()));
    }
    const n = calc.issues.length, used = clamp(calc.budget > 0 ? calc.t.total / calc.budget : calc.t.total > 0 ? 1 : 0, 0, 1), tool = (a, icon, l, more) => `<button type="button" data-a="${a}"${more || ''}>${icon}<span>${l}</span></button>`;
    // (the ring on Checks: how much of the budget is used. Green up to 60%, then through yellow and orange to red.)
    morph(tools, tool('view|points', svg('points'), 'Points', ` aria-pressed="${u.view === 'points'}"`)
      + tool('view|checks', `<svg class="b-ring" viewBox="0 0 24 24" aria-hidden="true" style="--used:${used.toFixed(4)}"><circle cx="12" cy="12" r="9"/><circle class="on" cx="12" cy="12" r="9" pathLength="100"/></svg>`, `Checks<b class="b-badge${n ? ' on' : ''}" aria-hidden="true">${n || ''}</b>`, ` aria-pressed="${u.view === 'checks'}" title="${calc.t.total} of ${calc.budget} points used" aria-label="Checks: ${n} ${n === 1 ? 'warning' : 'warnings'}. ${calc.t.total} of ${calc.budget} points used."`)
      + tool('find', svg('plus'), 'Add Effect', ' class="plus"') + tool('undo', svg('undo'), 'Undo', SHELL.canUndo() ? '' : ' disabled') + tool('redo', svg('redo'), 'Redo', SHELL.canRedo() ? '' : ' disabled'));
    tray.inert = u.open === 'shut';   // (on its way out, what's in it may be about something that's gone)
    if (u.open !== 'shut') {
      show(panel());
      morph(acts, (side() || u.find ? '' : u.open === 'full' ? ib('size|half', 'down', 'Shrink panel') : ib('size|full', 'up', 'Make panel full screen')) + ib('close', 'x', 'Close'));
      grip.setAttribute('aria-label', u.find || u.open === 'full' ? 'Panel handle: tap or drag down' : 'Panel handle: tap or drag up for full screen');
    }
    pan(u.pid ? 1 : 0, o.now);
    slide(o.now);
    edge();
    if (o.show && u.pid) {
      const x = board.querySelector('[aria-pressed="true"]');
      if (x) {
        const see = board.clientHeight - (!side() && u.open === 'half' ? size('half') : 0);
        const y = settled(board, () => {   // (where it'll be, not where it is on its way there)
          let top = 0; for (let n = x; n && n !== board; n = n.offsetParent) top += n.offsetTop;
          const end = top + x.offsetHeight;
          return top - 8 < board.scrollTop || end - top + 16 > see ? top - 8 : end + 8 > board.scrollTop + see ? end + 8 - see : null;
        });
        if (y != null) board.scrollTo({ top: y, behavior: calm() ? 'auto' : 'smooth' });
      }
    }
    if (u.focus) { const f = u.focus; u.focus = null; const x = root.querySelector(f); if (x) x.focus({ preventScroll: true }); }
    past();
  }

  // ------------------------------------------------------------ the browser's Back button closes the open power
  let pushed = false, leaving = false;   // leaving: it's on its way back from the history entry below
  function past() {
    if (u.pid && !pushed && !leaving) { pushed = true; history.pushState({ bench: true }, '', location.href); }
    else if (!u.pid && pushed) { pushed = false; leaving = true; history.back(); }
  }
  // (js/shell.js popstate) True if that's what it was for.
  function back() {
    if (leaving) { leaving = false; if (shown) past(); return true; }
    if (!pushed) return false;
    pushed = false;
    if (u.pid) { ACT.home(); if (shown) draw(); }
    return true;
  }

  // ------------------------------------------------------------ what each button does
  let dirty = false;
  function change(fn) { fn(); dirty = true; }
  const modNow = () => found(u.sel).mods[u.pages[u.pages.length - 1].i];
  const sibs = (p, e) => p.effects.filter((x) => (x.mode || '') === (e.mode || ''));
  function dropMode(p, m) { const a = p.arrays.find((x) => x.modes.includes(m)); a.modes.splice(a.modes.indexOf(m), 1); if (a.active === m.uid) a.active = null; if (!a.modes.length) p.arrays.splice(p.arrays.indexOf(a), 1); }
  const ACT = {
    power(id) { u.pid = id; u.swipe = null; u.open = 'shut'; pick('power'); },
    home() { Object.assign(u, { pid: null, sel: null, find: null, view: null, saved: null, pages: [], open: 'shut' }); },
    undo() { hush(); SHELL.undo(); return { drawn: true }; }, redo() { hush(); SHELL.redo(); return { drawn: true }; },
    sel(t, id) { const same = isSel(t, id) && !u.pages.length && (side() || u.open === 'half'); pick(t, id); u.open = same ? 'shut' : 'half'; return { show: true }; },
    view(v) { u.swipe = null; if (u.view === v) leave(); else enter(v); return { show: true }; },
    goto(n) {
      const i = calc.issues[+n], p = ownerOf(i);
      if (!p) { ACT.home(); dirty = false; host.goToIssue(i); return { drawn: true }; }
      u.pid = p.uid; u.swipe = null;
      if (p.effects.some((e) => e.uid === i.effect)) pick('effect', i.effect); else if (i.mode && M(i.mode)) pick('mode', i.mode); else pick('power');
      u.open = 'half'; return { show: true };
    },
    size(v) { u.open = v; return { show: true }; },
    back() { const x = u.pages.pop(); if (x && x.was) u.open = x.was; return { show: true }; },
    close() { if (inView()) { leave(); return { show: true }; } u.open = 'shut'; unpage(); u.open = 'shut'; },
    page(t, a, b) {
      if (t === 'addmod' || t === 'addopt') { u.modq = u.optq = ''; u.pages.push({ t, k: a, was: u.open }); u.open = 'full'; }
      else u.pages.push(t === 'mod' ? { t, i: +a, id: b } : t === 'look' ? { t, id: a } : { t, kind: a, id: b });
    },
    fold(id, on) { u.folds[id] = !!on; },
    find(dest, kind) { openFind(dest, kind); u.focus = SHELL.phone() && matchMedia('(pointer: coarse)').matches ? null : '#bn-q'; },
    dest(v) { u.find.dest = v || ''; }, kind(v) { u.find.kind = v; }, grp(k, g) { u.grp[k] = g; },
    add(kind, id) {
      const x = catalog().find((y) => y.kind === kind && y.id === id), dest = u.find.dest;
      if (kind === 'gear') { openNew(x.make()); return { show: true }; }
      const fx = x.fx, name = kind === 'tpl' ? x.n : '';
      if (!u.pid || dest === 'power') { openNew({ uid: uid(), name, effects: fx, arrays: [] }); return { show: true }; }
      change(() => { const p = P(); p.effects.push(...fx); place(p, fx[0], dest); fx.slice(1).forEach((e) => { if (fx[0].mode) e.mode = fx[0].mode; }); });
      pick('effect', fx[0].uid); u.open = 'half'; toast('Added ' + x.n);
      return { show: true };
    },
    newgear(kind) { openNew(host.newGear(kind)); return { show: true }; },
    minion() { const m = host.minion(found(u.sel)); if (m && m.value) { const open = m.open; ACT.home(); open(); return { drawn: true }; } },
    rank(d) { const e = found(u.sel); change(() => { e.rank = clamp(int(e.rank) + +d, 0, R.EFF[e.eff].maxRank || 999); }); },
    modadd(id, k) { const e = found(u.sel), deep = u.pages.length > 1; if (!addMod(e, id, k) && deep) u.pages.pop(); },
    moddel(i) { const e = found(u.sel), md = R.modDef(e.eff, e.mods[+i]); change(() => { e.mods.splice(+i, 1); }); if (u.pages.length) unpage(); toast(`Removed ${md ? md.name : 'modifier'}`); },
    mset(k, v) { const m = modNow(); change(() => { m[k] = k === 'opt' ? +v : v; }); },
    mnum(k, d) { const m = modNow(), e = found(u.sel), md = R.modDef(e.eff, m); change(() => { m[k] = k === 'n' ? clamp(R.modApps(md, m) + +d, 1, md.max === 'rank' ? Math.max(1, R.effRank(e)) : md.max) : k === 'cc' ? Math.max(0, Math.abs(md.c) + +d) : clamp(int(m.str) + +d, 0, int(calc.ctx.str)) || null; }); },
    cfgn(k, d) { const c = found(u.sel).cfg; change(() => { c[k] = k === 'base' ? Math.max(0, int(c[k]) + +d) : int(c[k]) + +d; }); },
    optadd(id) { const e = found(u.sel), od = R.EFF[e.eff].options.find((o) => o.id === id); change(() => { const all = e.cfg.options = e.cfg.options || [], o = all.find((x) => x.id === id); if (o && od.rep) o.n = Math.min(od.max || 99, Math.max(1, int(o.n)) + 1); else all.push({ id, n: 1, text: '' }); }); toast('Added ' + od.l); },
    optn(i, d) { const e = found(u.sel), o = e.cfg.options[+i], od = R.EFF[e.eff].options.find((x) => x.id === o.id); change(() => { o.n = clamp(Math.max(1, int(o.n)) + +d, 1, od.max || 99); }); },
    optdel(i) { const e = found(u.sel), od = R.EFF[e.eff].options.find((o) => o.id === e.cfg.options[+i].id); change(() => { e.cfg.options.splice(+i, 1); }); toast(`Removed ${od ? od.l : 'option'}`); },
    vnum(k, d) { const v = P().vehicle, z = R.vehicleTraits(v).base; change(() => { v[k] = k === 'def' ? clamp(int(v.def) + +d, 0, -z.def) : clamp(Math.max(int(v[k]), z[k]) + +d, z[k], 40); }); },
    qtough(d) { const q = P().hq; change(() => { q.tough = clamp(Math.max(6, int(q.tough) || 6) + +d, 6, 40); }); },
    activation(v) { change(() => { P().activation = +v; }); }, removable(v) { change(() => { P().removable = +v; }); },
    use() { const m = found(u.sel), a = arrOfMode(m.uid); change(() => { a.active = m === a.modes[0] ? null : m.uid; }); },
    shift(d) { const p = P(), e = found(u.sel), l = sibs(p, e), o = l[l.indexOf(e) + +d]; if (o) change(() => { const i = p.effects.indexOf(e), j = p.effects.indexOf(o); p.effects[i] = o; p.effects[j] = e; }); return { show: true }; },
    dup() {
      const p = P(), e = found(u.sel), n = Object.assign(clone(e), { uid: uid() });
      if (n.cfg) delete n.cfg.minion;   // (a minion is only chosen once)
      change(() => { p.effects.splice(p.effects.indexOf(e) + 1, 0, n); if (e.mode) { const a = arrOfMode(e.mode), m = { uid: uid(), name: '' }; a.modes.splice(a.modes.findIndex((x) => x.uid === e.mode) + 1, 0, m); n.mode = m.uid; } });
      pick('effect', n.uid); toast(e.mode ? 'Copied as a new mode' : `Copied ${title(e)}`); return { show: true };
    },
    del() { const p = P(), e = found(u.sel), n = title(e); change(() => { p.effects.splice(p.effects.indexOf(e), 1); }); pick('power'); u.open = 'shut'; toast('Deleted ' + n); },
    pshift(d) { const p = P(), l = S.powers.filter((x) => !x.equip === !p.equip), o = l[l.indexOf(p) + +d]; if (o) { change(() => { const i = S.powers.indexOf(p), j = S.powers.indexOf(o); S.powers[i] = o; S.powers[j] = p; }); toast('Moved ' + powerName(p)); } },
    pdel() { const p = P(), n = powerName(p); change(() => { S.powers.splice(S.powers.indexOf(p), 1); }); ACT.home(); toast('Deleted ' + n); },
    swdel(id) { const p = S.powers.find((x) => x.uid === id), n = powerName(p); u.swipe = null; change(() => { S.powers.splice(S.powers.indexOf(p), 1); }); toast('Deleted ' + n); },
    addmode(id) { change(() => { A(id).modes.push({ uid: uid(), name: '' }); }); toast('Added a mode'); },
    break() { const p = P(), a = found(u.sel), ids = new Set(a.modes.map((m) => m.uid)); change(() => { p.effects.forEach((e) => { if (ids.has(e.mode)) delete e.mode; }); p.arrays.splice(p.arrays.indexOf(a), 1); }); pick('power'); u.open = 'shut'; toast('Broke up the array'); },
    adel() { const p = P(), a = found(u.sel), ids = new Set(a.modes.map((m) => m.uid)); change(() => { p.effects = p.effects.filter((e) => !ids.has(e.mode)); p.arrays.splice(p.arrays.indexOf(a), 1); }); pick('power'); u.open = 'shut'; toast('Deleted the array'); },
    mfirst() { const m = found(u.sel), a = arrOfMode(m.uid); change(() => { a.modes.splice(a.modes.indexOf(m), 1); a.modes.unshift(m); }); return { show: true }; },
    mshift(d) { const m = found(u.sel), a = arrOfMode(m.uid), i = a.modes.indexOf(m), j = i + +d; if (j >= 0 && j < a.modes.length) change(() => { a.modes.splice(j, 0, a.modes.splice(i, 1)[0]); }); return { show: true }; },
    mdel() { const p = P(), m = found(u.sel); change(() => { p.effects = p.effects.filter((e) => e.mode !== m.uid); dropMode(p, m); }); pick('power'); u.open = 'shut'; toast('Deleted the mode'); },
  };
  // Does something, then saves (which redraws the app, and this: after()), or just draws this.
  let next = null;   // how to draw it, for after()
  function act(name, args) {
    dirty = false;
    const o = ACT[name](...args) || {};
    finish(o);
  }
  function finish(o) {
    if (o.drawn) return;
    if (dirty) { dirty = false; next = o; host.commit(); } else draw(o);
  }
  // Fields. (A slider being dragged is only saved once it's let go, so that's one step to undo.)
  function input(k, f, done) {
    const v = f.type === 'checkbox' ? f.checked : f.value, x = found(u.sel), c = x && x.cfg, set = (fn) => { change(fn); finish({}); };
    if (k === 'q') { u.find.q = v; draw(); }
    else if (k === 'modq') { u.modq = v; draw(); }
    else if (k === 'optq') { u.optq = v; draw(); }
    else if (k === 'm-to') { const m = modNow(), to = +v >= R.effRank(x) ? null : +v; m.to = to; if (done) { dirty = true; finish({}); } else draw(); }
    else if (k === 'q-new') { /* (added with Enter, below) */ }
    else if (f.type !== 'checkbox' && f.nodeName !== 'SELECT' && done) { /* (it was saved as it was typed) */ }
    else if (k === 'label') set(() => { x.label = v; });
    else if (k === 'pname' || k === 'mname') set(() => { x.name = v; });
    else if (k === 'm-text' || k === 'm-label') set(() => { modNow()[k.slice(2)] = v; });
    else if (k.startsWith('optt-')) set(() => { c.options[+k.slice(5)].text = v; });
    else if (k === 'cfg-text') set(() => { c.text = v; });
    else if (f.type !== 'checkbox' && f.nodeName !== 'SELECT') return;
    else if (f.nodeName === 'SELECT' && !done) return;
    else if (f.type === 'checkbox' && !done) return;
    else if (k === 'on' || k === 'pon') set(() => { x.on = v; });
    else if (k === 'indes') set(() => { x.indestructible = v; });
    else if (k === 'dynamic') set(() => { x.dynamic = v; });
    else if (k === 'place') { change(() => { place(P(), x, v); }); finish({ show: true }); }
    else if (k === 'minion') { const m = host.minion(x); if (m) { m.choose(v); dirty = true; finish({}); } }
    else if (k === 'v-size') set(() => { const z = R.VEHICLE_SIZES.find((s) => s.id === v), t = x.vehicle; t.str = Math.max(int(t.str), z.str); t.tough = Math.max(int(t.tough), z.tough); t.size = v; t.def = Math.min(int(t.def), -z.def); });
    else if (k === 'q-size') set(() => { x.hq.size = v; });
    else if (/^[vq]-ft:/.test(k)) set(() => { const o = x.vehicle || x.hq, l = o.features = o.features || [], n = k.slice(5), i = l.indexOf(n); if (v && i < 0) l.push(n); if (!v && i >= 0) l.splice(i, 1); });
    else if (k.startsWith('cond-')) set(() => { (c.cond = c.cond || ['', '', ''])[+k.slice(5)] = v; });
    else if (k.startsWith('cfg-')) set(() => { c[k.slice(4)] = k === 'cfg-tier' ? +v : v; });
  }
  for (const box of [root, list]) {
    for (const type of ['input', 'change']) box.addEventListener(type, (e) => { if (e.target.dataset.i) input(e.target.dataset.i, e.target, type === 'change'); });
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]');
      if (quiet) { quiet = false; return; }   // (the end of a swipe or a drag, not a tap)
      if (u.swipe && !(b && b.classList.contains('b-del'))) { const on = e.target.closest('.b-sw'); openRow(null); if (on) return; }   // (a tap on any power puts its delete button away)
      if (e.target.closest('.b-grip')) { if (!grip._dragged && !side()) { if (u.find) ACT.close(); else u.open = u.open === 'full' ? 'half' : 'full'; draw({ show: true }); } return; }
      if (!b || b.disabled) return;
      const [a, ...args] = b.dataset.a.split('|');
      act(a, args);
    });
  }
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.dataset || e.target.dataset.i !== 'q-new' || !e.target.value.trim()) return;
    const v = e.target.value.trim(); e.target.value = '';
    change(() => { const q = P().hq, l = q.features = q.features || []; if (!l.includes(v)) l.push(v); }); finish({});
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !shown || e.defaultPrevented || [...document.querySelectorAll('.ask-wrap, .palette-wrap, .brew-wrap, .art-menu')].some((x) => x.getClientRects().length)) return;   // (it's for what's open over it)
    if (held) { drop(false); e.preventDefault(); }
    else if (u.swipe) { openRow(null); e.preventDefault(); }
    else if (u.open !== 'shut') { e.preventDefault(); act(u.pages.length ? 'back' : 'close', []); }
    else if (u.pid) { e.preventDefault(); act('home', []); }
  });

  // ------------------------------------------------------------ swiping a power in the list
  // Left shows its delete button, and right puts it away.
  let sw = null, quiet = false;
  const hushClick = () => { quiet = true; setTimeout(() => { quiet = false; }, 80); };
  function openRow(id) { u.swipe = id; for (const x of list.querySelectorAll('.b-sw')) x.classList.toggle('open', x.dataset.sw === id); }
  list.addEventListener('pointerdown', (e) => {
    quiet = false; if (e.button || sw) return;
    const r = e.target.closest('.b-sw'), b = r && e.target.closest('.b-blk');
    if (b) sw = { id: e.pointerId, r, b, x: e.clientX, y: e.clientY, w: 4.5 * rem(), from: u.swipe === r.dataset.sw ? -1 : 0, on: false, at: 0, seen: [] };
  });
  addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.on) {
      if (held || (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx))) { sw = null; return; }   // (it's scrolling, or being moved)
      if (Math.abs(dx) < 8) return;
      sw.on = true; sw.x = e.clientX;   // (it starts from here, so it doesn't jump)
      try { sw.b.setPointerCapture(e.pointerId); } catch (err) {}
      if (u.swipe && u.swipe !== sw.r.dataset.sw) openRow(null);
      sw.b._own = sw.r._own = true; sw.r.classList.add('moving');
    }
    const at = sw.from * sw.w + e.clientX - sw.x;
    sw.at = at < -sw.w ? -sw.w + (at + sw.w) * 0.2 : Math.min(0, at);   // (past the button, it resists)
    sw.b.style.transform = `translateX(${sw.at}px)`;
    sw.seen.push([e.timeStamp, e.clientX]); while (sw.seen.length > 2 && e.timeStamp - sw.seen[0][0] > 100) sw.seen.shift();
  });
  const swEnd = (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const g = sw; sw = null; if (!g.on) return;
    const a = g.seen[0], b = g.seen[g.seen.length - 1], v = b && b[0] > a[0] && e.timeStamp - b[0] < 60 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;   // (a flick counts, however short)
    void g.b.offsetWidth; g.r.classList.remove('moving');
    openRow((e.type === 'pointercancel' ? g.from : Math.abs(v) > 0.3 ? v < 0 : g.at < -g.w / 2) ? g.r.dataset.sw : null);
    g.b.style.transform = ''; g.b._own = g.r._own = false;
    if (e.type === 'pointerup') hushClick();
  };
  addEventListener('pointerup', swEnd); addEventListener('pointercancel', swEnd);

  // ------------------------------------------------------------ picking things up and moving them
  // Hold one for a moment and it lifts: a copy of it follows the finger, and it moves through the list or board as
  // you go, with everything making room. Each place is worked out afresh from how things were, so nothing's left
  // behind along the way, and it's only saved once it's put down.
  const LIFT = 350;
  let press = null, held = null;
  function lift() {
    const { box, b, x, y, id } = press, r = b.getBoundingClientRect(), ghost = b.cloneNode(true), [kind, what] = b.dataset.d.split('|');
    press = null; sw = null; openRow(null);
    for (const n of [ghost, ...ghost.querySelectorAll('[id], [data-m]')]) { n.removeAttribute('id'); n.removeAttribute('data-m'); n.removeAttribute('data-d'); }
    const wrap = h('div', { class: 'bn b-ghost no-print', 'aria-hidden': 'true', style: `left:${r.left}px;top:${r.top}px;width:${r.width}px` }, ghost);
    document.body.append(wrap);
    if (!calm()) wrap.animate([{ transform: 'none' }, { transform: 'scale(1.03)' }], { duration: 160, easing: EASE, fill: 'forwards', composite: 'add' });
    held = { box, kind, what, id, wrap, x, y, top: r.top, left: r.left, cy: y, before: JSON.stringify(S.powers), plan: '', raf: 0 };
    if (navigator.vibrate) try { navigator.vibrate(10); } catch (err) {}
    mark();
    if (u.open === 'half' && kind !== 'power' && !side()) { u.open = 'shut'; draw(); mark(); }   // (out of the way)
    const scroll = () => {   // (near an end of the list, it scrolls)
      if (!held) return;
      const s = held.kind === 'power' ? list.closest('[data-scroll]') || list : board, v = s.getBoundingClientRect(), by = held.cy < v.top + 56 ? -8 : held.cy > Math.min(v.bottom, tools.getBoundingClientRect().top) - 56 ? 8 : 0;
      if (by) { const was = s.scrollTop; s.scrollTop += by; if (s.scrollTop !== was) aim(); }
      held.raf = requestAnimationFrame(scroll);
    };
    scroll();
  }
  const selOf = () => `[data-d="${held.kind}|${held.what}"]`;
  function mark() { for (const x of document.querySelectorAll('.b-lifted')) x.classList.remove('b-lifted'); const x = held && held.box.querySelector(selOf()); if (x) (held.kind === 'mode' ? x.closest('.b-mode') : x).classList.add('b-lifted'); }
  // Where it would go, as "before|after target" or a place to put things (data-z).
  function aim() {
    const mid = held.top + (held.cy - held.y) + held.wrap.offsetHeight / 2, me = held.box.querySelector(selOf()), mine = me && (held.kind === 'mode' ? me.closest('.b-mode') : me);
    let best = null;
    const unit = (x) => { const m = x.closest('.b-mode'); return m && !m.classList.contains('box') ? m : x; };
    for (const x of held.box.querySelectorAll(held.kind === 'power' ? '[data-d]' : '[data-d], [data-z]')) {
      if (x.closest('[data-gone]')) continue;
      const box = x.dataset.z ? x : unit(x), r = box.getBoundingClientRect(), d = mid < r.top ? r.top - mid : mid > r.bottom ? mid - r.bottom : 0;
      if (!best || d < best.d) best = { d, x, r, me: x === me || (mine && mine.contains(x)) };
    }
    if (!best || best.me) return;
    const plan = best.x.dataset.z ? `in|${best.x.dataset.z}` : `${mid < (best.r.top + best.r.bottom) / 2 ? 'before' : 'after'}|${best.x.dataset.d}`;
    if (plan === held.plan) return;
    const now = JSON.parse(held.before);
    if (!(held.kind === 'power' ? movePower : movePart)(now, plan.split('|'))) return;
    held.plan = plan;
    S.powers.splice(0, S.powers.length, ...now);
    draw(); mark();
  }
  function movePower(powers, [side2, kind, id]) {
    const p = powers.find((x) => x.uid === held.what), t = powers.find((x) => x.uid === id);
    if (!t || t === p || !t.equip !== !p.equip) return false;
    powers.splice(powers.indexOf(p), 1);
    powers.splice(powers.indexOf(t) + (side2 === 'after' ? 1 : 0), 0, p);
    return true;
  }
  function movePart(powers, [where, kind, id]) {
    const p = powers.find((x) => x.uid === u.pid), arrays = p.arrays = p.arrays || [], modeOf = (m) => { for (const a of arrays) { const x = a.modes.find((y) => y.uid === m); if (x) return { a, m: x }; } return null; };
    const inMode = (m) => p.effects.filter((e) => e.mode === m.uid), tidy = (m) => { const at = m && modeOf(m); if (at && !inMode(at.m).length && !at.m.name) dropMode(p, at.m); };
    if (held.kind === 'mode') {   // a whole mode: next to another mode
      const me = modeOf(held.what), t = where === 'in' ? null : kind === 'mode' ? modeOf(id) : modeOf((p.effects.find((e) => e.uid === id) || {}).mode);
      const last2 = where === 'in' && kind === 'array' && arrays.find((a) => a.uid === id);
      if (!me || (!t && !last2) || (t && t.m === me.m)) return false;
      me.a.modes.splice(me.a.modes.indexOf(me.m), 1);
      if (me.a.active === me.m.uid) me.a.active = null;
      if (t) t.a.modes.splice(t.a.modes.indexOf(t.m) + (where === 'after' ? 1 : 0), 0, me.m); else last2.modes.push(me.m);
      if (!me.a.modes.length) arrays.splice(arrays.indexOf(me.a), 1);
      return true;
    }
    const e = p.effects.find((x) => x.uid === held.what), from = e && e.mode, put = (x, after) => { p.effects.splice(p.effects.indexOf(e), 1); p.effects.splice(p.effects.indexOf(x) + (after ? 1 : 0), 0, e); };
    if (!e) return false;
    // (the mode it's in goes with it, if it's all that's there, so it keeps its name)
    const take = () => { const at = from && modeOf(from); if (at && inMode(at.m).length === 1) { at.a.modes.splice(at.a.modes.indexOf(at.m), 1); if (at.a.active === at.m.uid) at.a.active = null; if (!at.a.modes.length) arrays.splice(arrays.indexOf(at.a), 1); return at.m; } const m = { uid: held.mode || (held.mode = uid()), name: '' }; e.mode = m.uid; return m; };
    if (where === 'in') {
      if (kind === 'loose') { delete e.mode; p.effects.splice(p.effects.indexOf(e), 1); p.effects.push(e); tidy(from); return true; }
      if (kind === 'mode') { if (!modeOf(id)) return false; e.mode = id; if (from !== id) tidy(from); return true; }
      if (kind === 'array') { const a = arrays.find((x) => x.uid === id); if (!a) return false; const m = take(); a.modes.push(m); if (!arrays.includes(a)) arrays.push(a); return true; }
      return false;
    }
    const t = kind === 'effect' ? p.effects.find((x) => x.uid === id) : null, at = kind === 'mode' ? modeOf(id) : t && t.mode ? modeOf(t.mode) : null;
    if (kind === 'effect' && (!t || t === e)) return false;
    if (t && !at) { delete e.mode; put(t, where === 'after'); tidy(from); return true; }                       // next to one that's always on
    if (t && (inMode(at.m).length > 1 || t.mode === from)) { e.mode = at.m.uid; put(t, where === 'after'); if (from !== at.m.uid) tidy(from); return true; }   // in a mode with several
    if (!at) return false;
    const m = take();                                                                                       // a mode of its own, next to another
    if (m === at.m) return false;
    at.a.modes.splice(at.a.modes.indexOf(at.m) + (where === 'after' ? 1 : 0), 0, m);
    return true;
  }
  function drop(ok) {
    const g = held; if (!g) return;
    held = null; cancelAnimationFrame(g.raf);
    const moved = ok && JSON.stringify(S.powers) !== g.before;
    if (!moved) { S.powers.splice(0, S.powers.length, ...JSON.parse(g.before)); draw(); } else { dirty = true; finish({}); }
    // the copy goes to where it's been put, and then it's the real one again
    held = g; const x = g.box.querySelector(selOf()); held = null;
    const done = () => { g.wrap.remove(); mark(); };
    if (!x || calm()) { done(); return; }
    const to = settled(g.box, () => x.getBoundingClientRect());   // (its place may still be on the move)
    const at = g.wrap.getBoundingClientRect();
    g.wrap.getAnimations().forEach((a) => a.cancel());
    g.wrap.style.transform = ''; g.wrap.style.left = `${to.left}px`; g.wrap.style.top = `${to.top}px`;
    g.wrap.animate([{ transform: `translate(${at.left - to.left}px, ${at.top - to.top}px) scale(1.03)` }, { transform: 'none' }], { duration: 260, easing: EASE, fill: 'both' }).onfinish = done;
  }
  for (const box of [list, board]) {
    box.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-d]');
      if (e.button || !b || held || e.target.closest('.b-del')) return;
      press = { box, b, x: e.clientX, y: e.clientY, id: e.pointerId, t: setTimeout(() => { if (press && press.b.isConnected) lift(); }, LIFT) };
    });
    box.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-d]')) { e.preventDefault(); e.keepTouch = true; } });   // (holding one isn't asking for a menu; keepTouch: js/dev-touch.js)
    box.addEventListener('dragstart', (e) => e.preventDefault());
  }
  const unpress = () => { if (press) { clearTimeout(press.t); press = null; } };
  addEventListener('pointermove', (e) => {
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) unpress();
    if (!held || e.pointerId !== held.id) return;
    held.cy = e.clientY;
    held.wrap.style.transform = `translateY(${e.clientY - held.y}px)`;
    aim();
  });
  // (once something's lifted, the finger moves it, and doesn't scroll)
  document.addEventListener('touchmove', (e) => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener('pointerup', (e) => { unpress(); if (held && e.pointerId === held.id) { hushClick(); drop(true); } });
  addEventListener('pointercancel', (e) => { unpress(); if (held && e.pointerId === held.id) drop(false); });

  // ------------------------------------------------------------ joining up with the app
  let asked = false;
  // Open what's selected for the outline (ui.pwNode), the next time the app's drawn.
  const ask = () => { asked = true; };
  function off(now) {
    if (!shown) return;
    shown = false;
    if (held) drop(false);
    unpress(); hush();
    const p = pushed;
    Object.assign(u, { pid: null, sel: null, find: null, view: null, saved: null, pages: [], open: 'shut', swipe: null });
    if (p) { pushed = false; if (S && location.hash) { leaving = true; history.back(); } }
    document.body.classList.remove('benching'); root.classList.remove('on');
    pan(0, true); slide(now);
  }
  // After the app's drawn a character: ctx, what it's worked out.
  function after(ctx) {
    seen = true;
    const c = host.S(), want = !!c && SHELL.compact() && host.ui.tab === 'powers';
    if (!want) { off(!SHELL.compact()); asked = false; return; }
    if (!root.isConnected) document.body.append(root);
    S = c;
    const first = !shown, other = u.char !== S.id;
    if (other) { if (held) drop(false); reset(S.id); for (const k in tops) delete tops[k]; hush(); }
    shown = true;
    document.body.classList.add('benching');
    if (first) { root.classList.add('on'); }
    const o = next || {}; next = null;
    if (asked) {
      asked = false;
      const n = host.ui.pwNode, p = n && S.powers.find((x) => x.uid === n.id || x.effects.some((e) => e.uid === n.id) || (x.arrays || []).some((a) => a.uid === n.id || a.modes.some((m) => m.uid === n.id)));
      if (p) { u.pid = p.uid; pick(n.type, n.id); u.open = n.type === 'power' ? 'shut' : 'half'; o.show = true; }
    }
    draw(Object.assign({ now: (first || other) && !u.pid, ctx }, o));
  }
  // Before the app's drawn. If it's not a character (so after() isn't called), there's nothing here to show.
  let seen = false;
  function before() { seen = false; Promise.resolve().then(() => { if (!seen) off(true); }); }

  return { init: (x) => { host = x; }, list, ask, before, after, back, isOpen: () => shown && !!u.pid, _: { u, act, draw, get calc() { return calc; }, get S() { return S; }, root, tr: () => tr, slid: () => slid } };
})();
