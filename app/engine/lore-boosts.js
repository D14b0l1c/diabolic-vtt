"use strict";
// Diabolic VTT - lore boosts: what a hero earns by studying a campaign's books. A campaign that has them ships
// content/lore-boosts.json; a campaign without the file has no lore boosts and nothing here runs.
// Pure: no I/O, no dice, no clock. The table (engine/lore-play.js) rolls, writes the sheet and talks to the players.
//
//   { version: 1, title, ready: { books, more: [{ level, books }] }, practice: { dc }, mastery: { dc },
//     limits: { abilityPoints, abilityPointsEarly: { belowLevel, most }, abilityScore, skills },
//     instead: { name, words, gives: [effect] },          what a hero gets when a limit stops a skill or an ability point
//     books: [{ book, boost, study: { skills: [...], dc }, stages: [{ stage, name, words, gives: [effect] }] }] }
//
// A shelf book has the stages "understood", "practiced" and "mastered", earned in that order: the first by the book's own
// study roll, the next two by a roll against practice.dc and mastery.dc, each after one more long rest. A roll that fails
// is never the end: the next try, after a long rest, succeeds without a roll. A book with the single stage "read" has no roll.
//
// An effect is one of:
//   { kind: "skill", skill }  { kind: "skill", from: "rolled" }  { kind: "skill", choose: [...] }    kept for good
//   { kind: "ability", choose: ["int", "wis"] }                    +1 to one of them, the player picks; kept for good
//   { kind: "spell", spell, name, uses: "long-rest" | "at-will", minLevel?, how }                     while the book is ready
//   { kind: "attack", name, feet, dice: { level: dice }, type, uses: "at-will", how }                 while the book is ready
//   (a spell may carry action: what it costs when the rulebooks at the table do not list it; "minute": not in a fight)
//   { kind: "power", name, action, uses: n | { level: n }, how }     a button with a counter; the table applies it by hand
//   { kind: "advantage", on, uses? }       switched on by hand for a check; with uses, that many times a day
//   { kind: "advantage", roll, always: true }   every asked roll whose name holds these words, with no button
// What a hero has is kept on its sheet (sheet.lore): { rests, ready: [book ids], books: { id: { stage, wait?, missed?,
// skill?, got: [{ s, i, as }], owed: [{ s, i }] } } }. stage: how many stages are earned; got: what each kept-for-good
// effect became ("skill:History", "ability:int" or "instead"); owed: a choice the player still has to make.

const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const ABIL_NAMES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
const SKILLS = { Acrobatics: "dex", "Animal Handling": "wis", Arcana: "int", Athletics: "str", Deception: "cha", History: "int", Insight: "wis", Intimidation: "cha", Investigation: "int",
  Medicine: "wis", Nature: "int", Perception: "wis", Performance: "cha", Persuasion: "cha", Religion: "int", "Sleight of Hand": "dex", Stealth: "dex", Survival: "wis" };
const KINDS = ["skill", "ability", "spell", "attack", "power", "advantage"];
const SHELF = ["understood", "practiced", "mastered"];
const ACTIONS = { action: "action", bonus: "bonus", reaction: "reaction", none: "free", minute: "free" };
const DICE = /^[1-9]\d?d(4|6|8|10|12)$/;
const TYPES = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const LABELS = { read: "Study this book", understood: "Study this book", practiced: "Practice what you learned", mastered: "Master it" };
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const or = list => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " or " + list[list.length - 1]);
const clone = v => JSON.parse(JSON.stringify(v));

// ----- the campaign's file -----
// a number, or { level: number } read at the hero's level
function byLevel(v, level) {
  if (!isObj(v)) return v;
  let out; for (const k of Object.keys(v).map(Number).sort((a, b) => a - b)) if (level >= k) out = v[k];
  return out;
}
function effect(e, where, skills) {
  const bad = m => { throw new Error(where + ": " + m); };
  if (!isObj(e) || !KINDS.includes(e.kind)) bad("an effect needs a kind, one of " + KINDS.join(", "));
  const how = text(e.how, 600);
  if (e.kind === "skill") {
    if (e.from === "rolled") { if (!skills.length) bad("\"rolled\" needs a study roll"); return { kind: "skill", from: "rolled" }; }
    const list = e.skill !== undefined ? [e.skill] : e.choose;
    if (!Array.isArray(list) || !list.length || list.some(s => !Object.hasOwn(SKILLS, s))) bad("a skill effect names a skill, a list to choose from, or from \"rolled\"");
    return e.skill !== undefined ? { kind: "skill", skill: e.skill } : { kind: "skill", choose: [...new Set(list)] };
  }
  if (e.kind === "ability") {
    if (!Array.isArray(e.choose) || !e.choose.length || e.choose.some(a => !ABIL.includes(a))) bad("an ability effect lists the abilities to choose from");
    return { kind: "ability", choose: [...new Set(e.choose)] };
  }
  if (e.kind === "spell") {
    if (typeof e.spell !== "string" || !/^[a-z][a-z0-9-]{1,59}$/.test(e.spell)) bad("a spell effect needs the spell's id");
    if (e.uses !== "long-rest" && e.uses !== "at-will") bad("a spell's uses are \"long-rest\" or \"at-will\"");
    if (e.minLevel !== undefined && !whole(e.minLevel, 1, 20)) bad("minLevel is a level from 1 to 20");
    if (e.action !== undefined && !Object.hasOwn(ACTIONS, e.action)) bad("a spell's action is one of " + Object.keys(ACTIONS).join(", "));
    return { kind: "spell", spell: e.spell, name: text(e.name, 60) || e.spell, uses: e.uses, ...(e.minLevel > 1 ? { minLevel: e.minLevel } : {}), ...(e.action ? { action: e.action } : {}), how };
  }
  if (e.kind === "attack") {
    if (!text(e.name, 60)) bad("an attack needs a name");
    if (!isObj(e.dice) || !Object.keys(e.dice).length || Object.entries(e.dice).some(([k, d]) => !whole(Number(k), 1, 20) || typeof d !== "string" || !DICE.test(d))) bad("an attack's dice are { level: \"1d10\" }");
    if (!TYPES.includes(e.type)) bad("an attack needs a damage type");
    if (!whole(e.feet, 5, 600)) bad("an attack needs its reach in feet");
    return { kind: "attack", name: text(e.name, 60), feet: e.feet, dice: { ...e.dice }, type: e.type, uses: "at-will", how };
  }
  if (e.kind === "power") {
    if (!text(e.name, 60) || !how) bad("a power needs a name and how it is used");
    if (!Object.hasOwn(ACTIONS, e.action)) bad("a power's action is one of " + Object.keys(ACTIONS).join(", "));
    const uses = e.uses === undefined ? 1 : e.uses;
    if (!(whole(uses, 1, 9) || (isObj(uses) && Object.keys(uses).length && Object.entries(uses).every(([k, n]) => whole(Number(k), 1, 20) && whole(n, 1, 9))))) bad("a power's uses are a number or { level: number }");
    return { kind: "power", name: text(e.name, 60), action: e.action, uses: isObj(uses) ? { ...uses } : uses, how };
  }
  if (e.always === true) {
    if (!text(e.roll, 60)) bad("an advantage that is always on names its roll");
    return { kind: "advantage", roll: text(e.roll, 60).toLowerCase(), always: true };
  }
  if (!text(e.on, 160)) bad("an advantage says what it is for");
  if (e.uses !== undefined && !whole(e.uses, 1, 9)) bad("an advantage's uses are a number");
  return { kind: "advantage", on: text(e.on, 160), ...(e.uses ? { uses: e.uses } : {}) };
}
function stage(s, where, skills) {
  if (!isObj(s) || !text(s.name, 80) || !text(s.words, 500)) throw new Error(where + ": a stage needs a name and its words");
  if (!Array.isArray(s.gives) || !s.gives.length || s.gives.length > 8) throw new Error(where + ": a stage gives 1 to 8 effects");
  return { stage: s.stage, name: text(s.name, 80), words: text(s.words, 500), gives: s.gives.map((e, i) => effect(e, where + ", effect " + (i + 1), skills)) };
}
// The file as the table uses it: { data, problems }. A book that cannot be read is left out and said; data is null when
// the file itself cannot be used.
function load(raw) {
  const problems = [];
  if (!isObj(raw) || raw.version !== 1 || !Array.isArray(raw.books)) return { data: null, problems: ["lore-boosts.json needs version 1 and a list of books"] };
  const dc = (o, d) => (isObj(o) && whole(o.dc, 1, 30) ? o.dc : d), lim = isObj(raw.limits) ? raw.limits : {}, early = isObj(lim.abilityPointsEarly) ? lim.abilityPointsEarly : null;
  const ready = isObj(raw.ready) && whole(raw.ready.books, 1, 30) ? { books: raw.ready.books, more: (Array.isArray(raw.ready.more) ? raw.ready.more : []).filter(m => isObj(m) && whole(m.level, 1, 20) && whole(m.books, 1, 30)).map(m => ({ level: m.level, books: m.books })) } : { books: 2, more: [] };
  const data = { title: text(raw.title, 40) || "Lore", ready, practice: { dc: dc(raw.practice, 12) }, mastery: { dc: dc(raw.mastery, 15) },
    limits: { abilityPoints: whole(lim.abilityPoints, 0, 30) ? lim.abilityPoints : 99, abilityPointsEarly: early && whole(early.belowLevel, 2, 20) && whole(early.most, 0, 30) ? { belowLevel: early.belowLevel, most: early.most } : null,
      abilityScore: whole(lim.abilityScore, 1, 30) ? lim.abilityScore : 20, skills: whole(lim.skills, 0, 30) ? lim.skills : 99 },
    instead: null, books: [] };
  if (raw.instead !== undefined) {
    try {
      if (!isObj(raw.instead) || !text(raw.instead.name, 60) || !text(raw.instead.words, 300)) throw new Error("\"instead\" needs a name and its words");
      data.instead = { name: text(raw.instead.name, 60), words: text(raw.instead.words, 300), gives: (Array.isArray(raw.instead.gives) ? raw.instead.gives : []).map((e, i) => effect(e, "instead, effect " + (i + 1), [])) };
      if (data.instead.gives.some(e => e.kind === "skill" || e.kind === "ability")) throw new Error("\"instead\" cannot give a skill or an ability point");
    } catch (e) { problems.push(e.message); data.instead = null; }
  }
  const seen = new Set();
  raw.books.slice(0, 200).forEach((b, n) => {
    const where = "book " + (n + 1) + (isObj(b) && text(b.book, 80) ? " (" + text(b.book, 80) + ")" : "");
    try {
      if (!isObj(b) || !text(b.book, 120) || !text(b.boost, 80)) throw new Error(where + ": a book needs its title and the boost's name");
      const id = slug(b.book);
      if (!id || seen.has(id)) throw new Error(where + ": the same book twice");
      if (!Array.isArray(b.stages) || !b.stages.length) throw new Error(where + ": no stages");
      const names = b.stages.map(s => isObj(s) && s.stage), shelf = names.length === 3 && SHELF.every((s, i) => names[i] === s);
      if (!shelf && !(names.length === 1 && names[0] === "read")) throw new Error(where + ": the stages are understood, practiced, mastered, or the single stage read");
      let study = null;
      if (shelf) {
        const s = b.study;
        if (!isObj(s) || !Array.isArray(s.skills) || !s.skills.length || s.skills.some(k => !Object.hasOwn(SKILLS, k)) || !whole(s.dc, 1, 30)) throw new Error(where + ": the study roll needs known skills and a number to beat");
        study = { skills: [...new Set(s.skills)], dc: s.dc };
      }
      const stages = b.stages.map((s, i) => stage(s, where + ", stage " + names[i], study ? study.skills : []));
      seen.add(id);
      data.books.push({ id, book: text(b.book, 120), boost: text(b.boost, 80), ...(study ? { study } : {}), stages });
    } catch (e) { problems.push(e.message); }
  });
  return { data, problems };
}

// ----- a hero's record (sheet.lore) -----
const idOk = k => typeof k === "string" && /^[a-z0-9-]{1,60}$/.test(k);
// a choice of a book: the effect it is about, when the file has it and it is a skill or an ability point; else null
const choiceOf = (book, o) => { const e = book && isObj(o) ? ((book.stages[o.s] || {}).gives || [])[o.i] : null; return e && (e.kind === "skill" || e.kind === "ability") ? e : null; };
// data: the campaign's file when one is loaded; a choice that waits for something the file does not have is dropped
function clean(v, data) {
  if (!isObj(v)) return undefined;
  const out = { rests: whole(v.rests, 0, 100000) ? v.rests : 0, ready: [], books: {} };
  for (const [k, b] of Object.entries(isObj(v.books) ? v.books : {}).slice(0, 200)) {
    if (!idOk(k) || !isObj(b)) continue;
    const pair = x => isObj(x) && whole(x.s, 0, 2) && whole(x.i, 0, 7);
    const got = (Array.isArray(b.got) ? b.got : []).filter(x => pair(x) && typeof x.as === "string" && /^(instead|declined|skill:[A-Za-z ]{1,20}|ability:(str|dex|con|int|wis|cha))$/.test(x.as)).slice(0, 24).map(x => ({ s: x.s, i: x.i, as: x.as }));
    const known = data ? bookOf(data, k) : null;
    const owed = (Array.isArray(b.owed) ? b.owed : []).filter(pair).filter(x => !data || !!choiceOf(known, x)).slice(0, 24).map(x => ({ s: x.s, i: x.i }));
    out.books[k] = { stage: whole(b.stage, 0, 3) ? b.stage : 0, ...(whole(b.wait, 0, 100001) ? { wait: b.wait } : {}), ...(b.missed === true ? { missed: true } : {}),
      ...(typeof b.skill === "string" && Object.hasOwn(SKILLS, b.skill) ? { skill: b.skill } : {}), ...(got.length ? { got } : {}), ...(owed.length ? { owed } : {}) };
  }
  out.ready = [...new Set((Array.isArray(v.ready) ? v.ready : []).filter(k => idOk(k) && out.books[k] && out.books[k].stage > 0))].slice(0, 30);
  // what a boost wrote on a hand-filled sheet (an ability score as it stood after the point): kept through a late save
  const wrote = isObj(v.wrote) ? Object.fromEntries(ABIL.filter(k => whole(v.wrote[k], 1, 30)).map(k => [k, v.wrote[k]])) : {};
  if (Object.keys(wrote).length) out.wrote = wrote;
  return Object.keys(out.books).length || out.rests ? out : undefined;
}
// the part of a saved sheet this module owns (cleanSheet): { lore } or {}
const sheetFields = (a, data) => { const lore = clean(a && a.lore, data); return lore ? { lore } : {}; };
// a saved sheet never changes the record: it changes only through the lore actions (putSheet)
// (a sheet new to the game, such as a saved hero loaded into it, brings what it earned: no choice still waits on it, and
// no more books are ready than the hero has places for)
function keep(next, old, data) {
  if (old && old.id) { if (old.lore) next.lore = clone(old.lore); else delete next.lore; return next; }
  const lore = clean(next.lore, data);
  if (!lore) { delete next.lore; return next; }
  for (const b of Object.values(lore.books)) delete b.owed;
  lore.ready = data ? lore.ready.filter(k => bookOf(data, k)).slice(0, slots(data, Number.isInteger(next.level) ? next.level : 1)) : [];
  next.lore = lore;
  return next;
}
const blank = () => ({ rests: 0, ready: [], books: {} });
const recordOf = lore => clean(lore) || blank();
const bookOf = (data, id) => (data ? data.books.find(b => b.id === id) || null : null);
const byTitle = (data, title) => (data ? data.books.find(b => b.book.toLowerCase() === String(title || "").trim().toLowerCase()) || null : null);
const slots = (data, level) => data.ready.more.reduce((n, m) => (level >= m.level ? Math.max(n, m.books) : n), data.ready.books);
const lasting = e => e.kind === "skill" || e.kind === "ability" || e.always === true;
// a book takes one of the ready places only when something it has given works only while it is ready
const needsReady = (book, rec) => book.stages.slice(0, rec ? rec.stage : 0).some(s => s.gives.some(e => !lasting(e)));

// Where a hero stands with a book: { stage, next, label, can, sure, off, dc, skills }. next: the stage to earn (null: all
// earned); can: the button works now; sure: it succeeds without a roll; off: why not, in plain words.
function status(data, lore, id) {
  const book = bookOf(data, id), all = recordOf(lore), rec = all.books[id] || { stage: 0 };
  if (!book) return null;
  const next = book.stages[rec.stage] || null;
  if (!next) return { stage: rec.stage, next: null, label: "", can: false, sure: false, off: "", dc: 0, skills: [] };
  const label = LABELS[next.stage], waited = all.rests >= (rec.wait || 0);
  if (next.stage === "read") return { stage: rec.stage, next, label, can: true, sure: true, off: "", dc: 0, skills: [] };
  const dc = next.stage === "understood" ? book.study.dc : next.stage === "practiced" ? data.practice.dc : data.mastery.dc;
  const off = waited ? "" : rec.missed ? "Not yet. Try again after a long rest." : next.stage === "practiced" ? "Sleep first. After a long rest you can practice what you learned." : "Sleep first. After a long rest you can try to master it.";
  return { stage: rec.stage, next, label, can: waited, sure: waited && !!rec.missed, off, dc, skills: book.study.skills };
}
// The skill a hero studies with: the best bonus among the book's skills, and of equals one the hero is not yet trained in.
// bonus(skill) and trained(skill) come from the sheet.
function studySkill(book, bonus, trained) {
  return book.study.skills.map((s, i) => ({ s, i, b: bonus(s), t: trained(s) ? 1 : 0 })).sort((a, b) => b.b - a.b || a.t - b.t || a.i - b.i)[0].s;
}

// hero: { level, score(ability), trained(skill) }. What a kept-for-good effect may still become for this hero:
// { options: [values], instead: true when a limit or the sheet leaves nothing }.
function optionsFor(data, lore, book, e, rec, hero) {
  const all = recordOf(lore), got = Object.values(all.books).flatMap(b => b.got || []);
  if (e.kind === "skill") {
    if (got.filter(g => g.as.startsWith("skill:")).length >= data.limits.skills) return { options: [], instead: true };
    // "rolled": the skill the study was rolled with, and nothing else when the hero already has it (the notes give the
    // campaign's instead then); a stage given with no roll leaves the book's skills to choose from
    const list = e.skill ? [e.skill] : e.choose ? e.choose : rec && rec.skill ? [rec.skill] : book.study ? book.study.skills : [];
    const options = list.filter(s => !hero.trained(s));
    return { options, instead: !options.length };
  }
  const points = got.filter(g => g.as.startsWith("ability:")).length, early = data.limits.abilityPointsEarly;
  if (points >= data.limits.abilityPoints || (early && hero.level < early.belowLevel && points >= early.most)) return { options: [], instead: true };
  const options = (Array.isArray(e.choose) ? e.choose : []).filter(a => hero.score(a) < data.limits.abilityScore);
  return { options, instead: !options.length };
}
// The choices of a book are settled as far as they can be without the player: a skill with one answer is given, a limit
// turns a reward into the campaign's "instead", and an ability point always waits for the player's pick.
// Answers { lore, writes: [{ kind: "skill", skill } | { kind: "ability", ability }], instead: n, asks: n }.
function settle(data, lore, id, hero) {
  const all = recordOf(lore), book = bookOf(data, id), rec = all.books[id], writes = [];
  let instead = 0;
  if (!book || !rec) return { lore: all, writes, instead, asks: 0 };
  const left = [];
  for (const o of rec.owed || []) {
    const e = ((book.stages[o.s] || {}).gives || [])[o.i];
    if (!e || !(e.kind === "skill" || e.kind === "ability")) continue;
    const can = optionsFor(data, all, book, e, rec, hero);
    if (can.instead) { rec.got = [...(rec.got || []), { s: o.s, i: o.i, as: "instead" }]; instead++; }
    else if (e.kind === "skill" && can.options.length === 1) { rec.got = [...(rec.got || []), { s: o.s, i: o.i, as: "skill:" + can.options[0] }]; writes.push({ kind: "skill", skill: can.options[0] }); }
    else left.push(o);
  }
  if (left.length) rec.owed = left; else delete rec.owed;
  return { lore: all, writes, instead, asks: left.length };
}
// A stage is earned (passed) or missed. skill: the skill rolled with. Answers { lore, earned: the stage or null }.
function resolve(data, lore, id, { passed, skill, level }) {
  const all = recordOf(lore), book = bookOf(data, id);
  if (!book) throw new Error("That book has nothing to study.");
  const rec = all.books[id] = all.books[id] || { stage: 0 }, next = book.stages[rec.stage];
  if (!next) throw new Error("You have already learned everything this book teaches.");
  if (skill && Object.hasOwn(SKILLS, skill) && !rec.skill) rec.skill = skill;
  if (!passed) { rec.missed = true; rec.wait = all.rests + 1; return { lore: all, earned: null }; }
  const s = rec.stage;
  rec.stage = s + 1; delete rec.missed;
  if (book.stages[rec.stage]) rec.wait = all.rests + 1; else delete rec.wait;
  const owed = next.gives.map((e, i) => ({ e, i })).filter(x => x.e.kind === "skill" || x.e.kind === "ability").filter(x => !(rec.got || []).some(g => g.s === s && g.i === x.i)).map(x => ({ s, i: x.i }));
  if (owed.length) rec.owed = [...(rec.owed || []), ...owed];
  // a free place takes the book at once
  if (needsReady(book, rec) && !all.ready.includes(id) && all.ready.length < slots(data, level || 1)) all.ready.push(id);
  return { lore: all, earned: next };
}
// The player's pick for a choice that waits. Answers { lore, write }.
// o.decline: the player wants none of it (it is not asked again); o.dm: the DM may give what was declined after all.
function choose(data, lore, id, s, i, value, hero, o = {}) {
  const all = recordOf(lore), book = bookOf(data, id), rec = all.books[id];
  let at = rec ? (rec.owed || []).findIndex(x => x.s === s && x.i === i) : -1;
  if (rec && at < 0 && o.dm && !o.decline && (rec.got || []).some(g => g.s === s && g.i === i && g.as === "declined") && rec.stage > s) {
    rec.got = rec.got.filter(g => !(g.s === s && g.i === i)); rec.owed = [...(rec.owed || []), { s, i }]; at = rec.owed.length - 1;
  }
  const e = at >= 0 ? choiceOf(book, { s, i }) : null;
  if (!e) throw new Error("There is nothing to choose there.");
  const can = optionsFor(data, all, book, e, rec, hero);
  rec.owed = rec.owed.filter((_, n) => n !== at); if (!rec.owed.length) delete rec.owed;
  if (o.decline) { rec.got = [...(rec.got || []), { s, i, as: "declined" }]; return { lore: all, write: null, instead: false, declined: true }; }
  if (can.instead) { rec.got = [...(rec.got || []), { s, i, as: "instead" }]; return { lore: all, write: null, instead: true }; }
  if (!can.options.includes(value)) throw new Error("Choose one from the list.");
  rec.got = [...(rec.got || []), { s, i, as: e.kind + ":" + value }];
  return { lore: all, write: e.kind === "skill" ? { kind: "skill", skill: value } : { kind: "ability", ability: value }, instead: false };
}
// A book is made ready, or put away. swap: the ready book that makes room. Throws in plain words.
function setReady(data, lore, id, { level, off, swap }) {
  const all = recordOf(lore), book = bookOf(data, id), rec = all.books[id];
  if (!book || !rec || !rec.stage) throw new Error("Study this book first.");
  if (off) { all.ready = all.ready.filter(k => k !== id); return all; }
  if (all.ready.includes(id)) return all;
  if (!needsReady(book, rec)) throw new Error("This book's boost always works. It does not need to be ready.");
  const max = slots(data, level || 1);
  if (all.ready.length >= max) {
    if (!swap || !all.ready.includes(swap)) throw new Error(`You can keep ${max} books ready at a time. Choose one to put away first.`);
    all.ready = all.ready.filter(k => k !== swap);
  }
  all.ready.push(id);
  return all;
}
const rested = lore => { const all = recordOf(lore); all.rests++; return all; };

// ----- what the hero has now -----
const usesOf = (e, level) => (e.kind === "power" ? byLevel(e.uses, level) || 1 : e.uses === "at-will" ? 0 : e.kind === "advantage" ? e.uses || 0 : 1);
const diceOf = (e, level) => byLevel(e.dice, level) || Object.values(e.dice)[0];
// Every effect of the stages earned: [{ book, boost, s, i, effect, on }]. on: it works now (kept for good, or its book is ready).
function effects(data, lore) {
  const all = recordOf(lore), out = [];
  if (!data) return out;
  for (const book of data.books) {
    const rec = all.books[book.id]; if (!rec || !rec.stage) continue;
    book.stages.slice(0, rec.stage).forEach((st, s) => st.gives.forEach((effect, i) => out.push({ book, s, i, effect, on: lasting(effect) || all.ready.includes(book.id) })));
  }
  return out;
}
const insteadCount = lore => Object.values(recordOf(lore).books).flatMap(b => b.got || []).filter(g => g.as === "instead").length;
// The buttons of a hero's card, in the shape the table's own powers take (engine/play-powers.js, a campaign's buttons):
// { key, kind, label, hint, cost, source, max (0: no counter), off?, ... }. A spell learned from two books is one button.
function buttons(data, lore, hero) {
  const out = [], seen = new Set(), level = hero.level || 1;
  const add = b => { if (!seen.has(b.key)) { seen.add(b.key); out.push(b); } };
  for (const x of effects(data, lore)) {
    const e = x.effect, source = x.book.boost;
    if (!x.on || lasting(e)) continue;
    if (e.kind === "spell") add({ key: "lore:spell:" + e.spell, kind: "spell", spell: e.spell, name: e.name, label: "Cast " + e.name, hint: e.how, cost: "action", source, book: x.book.id, max: usesOf(e, level), say: e.how, ...(e.action ? { action: e.action } : {}),
      ...(e.minLevel && level < e.minLevel ? { off: `You can cast this at level ${e.minLevel}.` } : {}) });
    if (e.kind === "attack") add({ key: "lore:attack:" + slug(e.name), kind: "strike", name: e.name, label: "Cast " + e.name, hint: e.how, cost: "action", source, book: x.book.id, max: 0, feet: e.feet, dice: diceOf(e, level), type: e.type });
    if (e.kind === "power") add({ key: "lore:power:" + slug(e.name), kind: "note", name: e.name, label: e.name, hint: e.how, cost: ACTIONS[e.action], source, book: x.book.id, max: usesOf(e, level), say: e.how });
    if (e.kind === "advantage") add({ key: "lore:edge:" + x.book.id, kind: "edge", name: source, label: source + ": roll with advantage", hint: "For " + e.on, cost: "free", source, book: x.book.id, max: usesOf(e, level) });
  }
  if (data && data.instead && insteadCount(lore) > 0) for (const e of data.instead.gives) {
    if (e.kind === "advantage" && !e.always) add({ key: "lore:instead", kind: "edge", name: data.instead.name, label: data.instead.name + ": roll with advantage", hint: "For " + e.on, cost: "free", source: data.instead.name, max: usesOf(e, level) });
    if (e.kind === "power") add({ key: "lore:instead", kind: "note", name: e.name, label: e.name, hint: e.how, cost: ACTIONS[e.action], source: data.instead.name, max: usesOf(e, level), say: e.how });
  }
  return out;
}
// the asked rolls a hero always has advantage on: the words to look for in the roll's name
const edges = (data, lore) => effects(data, lore).filter(x => x.on && x.effect.kind === "advantage" && x.effect.always).map(x => x.effect.roll);
const edgeOn = (data, lore, label) => { const t = String(label || "").toLowerCase(); return edges(data, lore).some(w => t.includes(w)); };

// ----- what the players read -----
const sign = n => (n >= 0 ? "+" : "") + n;
// What was just earned, as a pop-up: { title, lines: [...] }. picked: got entries of that stage, to say what they became.
function told(data, book, st, o = {}) {
  const lines = [st.words];
  for (const e of st.gives) {
    if (e.kind === "spell" || e.kind === "attack" || e.kind === "power") lines.push(`How to use it: press My moves, then ${e.kind === "power" ? e.name : "Cast " + e.name}.` + (e.kind === "spell" && e.minLevel > 1 && (o.level || 1) < e.minLevel ? ` It wakes up when you reach level ${e.minLevel}.` : ""));
    if (e.kind === "advantage" && !e.always) lines.push("How to use it: before such a roll, press My moves and then the advantage button. You then roll two dice and keep the higher one.");
  }
  if (o.ready === false) lines.push(`You can keep ${o.slots} books ready at a time, and you already have ${o.slots}. Open Lore on your hero's sheet to swap one.`);
  if (o.ready === true) lines.push("This book is now ready: its powers work.");
  return { title: st.stage === "read" ? book.boost : `${book.boost}: ${st.name}`, lines };
}
// One hero's Lore list. held(book) says whether the hero has the book in hand (it can be studied only then).
// hero: { level, score, trained, bonus(skill) }.
function view(data, lore, hero, held) {
  if (!data) return null;
  const all = recordOf(lore), level = hero.level || 1, max = slots(data, level), books = [];
  for (const book of data.books) {
    const rec = all.books[book.id], has = !!held(book);
    if (!rec && !has) continue;
    const st = status(data, all, book.id), need = needsReady(book, rec), choices = [];
    for (const o of (rec && rec.owed) || []) {
      const e = choiceOf(book, o); if (!e) continue;
      const can = optionsFor(data, all, book, e, rec, hero);
      choices.push({ stage: o.s, index: o.i, kind: e.kind, ask: e.kind === "ability" ? "Which one gets +1?" : "Which skill do you want to know well?",
        options: can.instead ? [] : can.options.map(v => ({ value: v, label: e.kind === "ability" ? `${ABIL_NAMES[v]} (now ${hero.score(v)})` : v })) });
    }
    const skill = st.next && st.skills.length ? studySkill(book, hero.bonus, hero.trained) : "";
    books.push({ id: book.id, book: book.book, boost: book.boost, stage: st.stage, of: book.stages.length, held: has,
      earned: book.stages.slice(0, st.stage).map((s, n) => ({ name: s.name, words: s.words, became: ((rec && rec.got) || []).filter(g => g.s === n).map(g => (g.as === "declined" ? "" : g.as === "instead" ? (data.instead ? data.instead.name : "") : g.as.startsWith("ability:") ? "+1 " + ABIL_NAMES[g.as.slice(8)] : g.as.slice(6))).filter(Boolean) })),
      ...(need ? { ready: all.ready.includes(book.id) } : {}),
      ...(st.next ? { next: { label: st.label, name: st.next.name, can: st.can && has, sure: st.sure, off: !has ? "A hero needs the book in hand to study it." : st.off,
        ...(st.dc && !st.sure ? { roll: `${skill} ${sign(hero.bonus(skill))}, ${st.dc} or more` } : {}) } } : {}),
      ...(choices.length ? { choices } : {}) });
  }
  const instead = data.instead && insteadCount(all) > 0 ? { name: data.instead.name, words: data.instead.words } : null;
  return { title: data.title, slots: max, ready: all.ready.length, books, ...(instead ? { instead } : {}) };
}

// ----- a sheet saved from an older copy of itself -----
// The numbers a boost wrote on a hand-filled sheet (lore.wrote: an ability score as it stood after its point) are put back
// when a player's save still carries the number from before, and so is a skill a boost gave; a sheet with a build keeps
// the features a boost added (their ids start with "lore-"). Only a save made from an older copy (stale) is mended: a
// fresh save carries what its player typed, and that is never changed here. dm: the DM's own save is taken as it is.
function mergeSave(raw, stored, dm, stale) {
  if (!isObj(raw) || !isObj(stored) || !stored.lore || dm || !stale) return raw;
  const out = { ...raw }, wrote = (stored.lore.wrote || {});
  if (raw.build != null && isObj(raw.build) && isObj(stored.build)) {
    const mine = (stored.build.features || []).filter(f => isObj(f) && typeof f.id === "string" && f.id.startsWith("lore-")), have = new Set((Array.isArray(raw.build.features) ? raw.build.features : []).map(f => isObj(f) && f.id));
    const missing = mine.filter(f => !have.has(f.id));
    if (missing.length) out.build = { ...raw.build, features: [...(Array.isArray(raw.build.features) ? raw.build.features : []), ...clone(missing)] };
    return out;
  }
  if (raw.build == null && isObj(raw.abil) && isObj(stored.abil)) {
    const abil = { ...raw.abil };
    for (const k of Object.keys(wrote)) if (Number(stored.abil[k]) === wrote[k] && Number(abil[k]) === wrote[k] - 1) abil[k] = wrote[k];
    out.abil = abil;
    const skills = { ...(isObj(raw.skills) ? raw.skills : {}) };
    for (const g of Object.values(recordOf(stored.lore).books).flatMap(b => b.got || [])) if (g.as.startsWith("skill:")) { const k = g.as.slice(6); if (Number((stored.skills || {})[k]) >= 1 && !(Number(skills[k]) >= 1)) skills[k] = Number(stored.skills[k]); }
    out.skills = skills;
  }
  return out;
}

// The readable name of one of these buttons' counters ("lore:spell:misty-step": "Misty Step"), for a list of what a rest
// gave back; "" for a key that is not one of these.
function titleOf(data, key) {
  const m = /^lore:(spell|attack|power|edge|instead)(?::(.+))?$/.exec(String(key || "")); if (!m) return "";
  const [, kind, id] = m, all = data ? data.books.flatMap(b => b.stages.flatMap(s => s.gives.map(e => ({ b, e })))) : [];
  if (kind === "instead") return data && data.instead ? data.instead.name : "Lore";
  if (kind === "edge") { const b = data && bookOf(data, id); return b ? b.boost : "Lore"; }
  const hit = all.find(x => (kind === "spell" ? x.e.kind === "spell" && x.e.spell === id : x.e.kind === (kind === "attack" ? "attack" : "power") && slug(x.e.name) === id));
  return hit ? hit.e.name : String(id || "").split("-").filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
}

module.exports = Object.freeze({ ABIL, ABIL_NAMES, SKILLS, KINDS, SHELF, ACTIONS, LABELS, slug, load, clean, sheetFields, keep, recordOf, bookOf, byTitle, slots, needsReady, lasting, status, studySkill, optionsFor,
  settle, resolve, choose, setReady, rested, effects, buttons, edges, edgeOn, told, view, mergeSave, usesOf, diceOf, titleOf, choiceOf });
