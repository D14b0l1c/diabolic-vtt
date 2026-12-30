"use strict";
// What a thing gives or takes, as data: the `effects` list that an entry of any kind in a collection may have, and the two links between
// entries (docs/import-formats.md, "Effects"). A list for the tables, for lists and for whoever runs the table; the tabletop's own ledger
// (effects.js) plays a smaller part of it, in the same words. No campaign is named here. Pure.
//   check(data)            what is wrong with effects, partOf and replaces: [{ path, message }]
//   of(kind, data)         the effects of an entry: its own list, an effect's operations, or the benefits a feat gives in stages
//   rows(kind, data)       the same as the rows of definition_effects and the tables under it (storage/sqlite/details.js)
//   links(data)            the entries it belongs to and stands for: [{ ref, relation, path }]
const Effects = require("./effects.js");
const DAMAGE = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]; // (as in homebrew-fields.js, which the browser's engine leaves out)

const SAVES = ["str", "dex", "con", "int", "wis", "cha"], STAT = "stat", ROLL = "roll";
// The operations, and the field that says what each is about. The first eight are those of effects.js.
const OPERATIONS = Object.freeze({ add: STAT, minimum: STAT, maximum: STAT, set: STAT, "roll-mode": ROLL, "bonus-die": ROLL, defense: "damage", grant: "id",
  reroll: ROLL, damage: "damage", heal: null, "temporary-hp": null, "reduce-damage": "damage", condition: "id", "end-condition": "id", "condition-immunity": "id", other: null });
const NEEDS_NONE = ["heal", "temporary-hp", "other", "reduce-damage"], CATEGORIES = ["spell", "ability", "condition", "skill", "feat", "choice"];
const MODES = { "roll-mode": ["advantage", "disadvantage"], defense: ["resistance", "immunity", "vulnerability"] };
const ACTIONS = ["none", "action", "bonus action", "reaction", "minute"], STACKS = ["cumulative", "unique", "replace"];
const DURATIONS = ["instant", "permanent", "rounds", "event", "turn"], EVENTS = [...Effects.EVENTS, "used"];
const FIELDS = ["kind", "name", "stage", "level", "target", "stat", "roll", "damage", "category", "id", "choose", "mode", "value", "dice", "times", "plus", "levels", "action", "range", "uses", "recharge", "charges", "save",
  "duration", "concentration", "usedUp", "stack", "lowest", "highest", "when", "text", "from"];
const LINES = ["name", "stage", "target", "times", "plus", "recharge", "when", "from"], LIMITS = { effects: 60, levels: 20, subjects: 20, line: 300, text: 2000 };
const DICE = /^(\d{1,2}d\d{1,3}|\d{1,3})([+-](\d{1,2}d\d{1,3}|\d{1,3})){0,3}$/, WORD = /^[a-z0-9][a-z0-9.:-]{0,119}$/;

const record = v => v !== null && typeof v === "object" && !Array.isArray(v), list = v => v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];
const line = v => typeof v === "string" && v.trim() && !v.includes("\0") && v.length <= LIMITS.text ? v.trim() : null;
const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max ? v : null;
const oneOf = (v, known) => known.includes(v) ? v : null;
const subjectsOf = e => { const field = OPERATIONS[e.kind]; return field ? [...new Set(list(e[field] ?? (e.kind === "bonus-die" ? e.rolls : null)))] : []; };
const SUBJECT = { add: v => STATS.has(v), defense: v => v === "all" || DAMAGE.includes(v) }, STATS = new Set([...Effects.STATS, "hp", "reactions"]);
for (const k of ["minimum", "maximum", "set"]) SUBJECT[k] = SUBJECT.add;
for (const k of ["damage", "reduce-damage"]) SUBJECT[k] = SUBJECT.defense;
const fits = (kind, v) => typeof v === "string" && (SUBJECT[kind] ? SUBJECT[kind](v) : WORD.test(v));

// Every fault of one effect, in words for the person who wrote it.
function faults(e, say) {
  if (!record(e)) return say("", "An effect is an object with a kind.");
  if (!Object.hasOwn(OPERATIONS, e.kind)) return say("/kind", `"kind" must be one of: ${Object.keys(OPERATIONS).join(", ")}.`);
  const has = k => e[k] !== undefined && e[k] !== null, field = OPERATIONS[e.kind], about = subjectsOf(e);
  for (const k of Object.keys(e)) if (!FIELDS.includes(k) && !(e.kind === "bonus-die" && ["die", "rolls"].includes(k))) say("/" + k, `An effect has no field "${k.slice(0, 40)}".`);
  if (field && !about.length && !NEEDS_NONE.includes(e.kind)) say("/" + field, `"${field}" says what it is about, and is missing.`);
  if (about.length > LIMITS.subjects || about.some(v => !fits(e.kind, v))) say("/" + field, `"${field}" is not something this effect can be about.`);
  for (const k of LINES) if (has(k) && (!line(e[k]) || e[k].length > LIMITS.line)) say("/" + k, `"${k}" must be a line of at most ${LIMITS.line} characters.`);
  if (has("text") && !line(e.text)) say("/text", `"text" must be text of at most ${LIMITS.text} characters.`);
  if (e.kind === "other" && !line(e.text)) say("/text", "An effect that no other kind fits says in \"text\" what it does.");
  const number = (k, min, max) => { if (has(k) && whole(e[k], min, max) === null) say("/" + k, `"${k}" must be a whole number from ${min} to ${max}.`); };
  number("level", 0, 20); number("value", -1000, 1000); number("choose", 1, 20); number("range", 0, 10000); number("uses", 1, 1000); number("charges", 1, 100); number("lowest", -100, 1000); number("highest", -100, 1000);
  const pick = (k, known) => { if (has(k) && !known.includes(e[k])) say("/" + k, `"${k}" must be one of: ${known.join(", ")}.`); };
  pick("action", ACTIONS); pick("stack", STACKS);
  if (MODES[e.kind] && !MODES[e.kind].includes(e.mode)) say("/mode", `"mode" must be one of: ${MODES[e.kind].join(", ")}.`);
  if (e.kind === "grant" && !CATEGORIES.includes(e.category)) say("/category", `"category" must be one of: ${CATEGORIES.join(", ")}.`);
  for (const k of ["concentration", "usedUp"]) if (has(k) && typeof e[k] !== "boolean") say("/" + k, `"${k}" must be true or false.`);
  if (has("dice") && !(typeof e.dice === "string" && DICE.test(e.dice))) say("/dice", '"dice" must be dice such as 2d6 or 1d8+2.');
  if (has("save") && !(record(e.save) && SAVES.includes(e.save.ability) && (e.save.dc === undefined || whole(e.save.dc, 1, 40) !== null || line(e.save.dc)) && (e.save.half === undefined || typeof e.save.half === "boolean")))
    say("/save", '"save" must be an ability, a difficulty and whether half of it stays, such as {"ability":"dex","dc":15,"half":true}.');
  if (has("duration") && !duration(e.duration)) say("/duration", '"duration" must be such as {"kind":"rounds","rounds":10}, {"kind":"event","event":"long-rest"} or {"kind":"permanent"}.');
  if (has("levels") && !(Array.isArray(e.levels) && e.levels.length <= LIMITS.levels && e.levels.every((l, i) => stage(l) && (!i || l.level > e.levels[i - 1].level)))) say("/levels", '"levels" must be a list by rising level, such as [{"level":5,"dice":"2d6"}].');
}
const STAGED = ["level", "value", "dice", "uses", "range", "targets", "text"];
const stage = l => record(l) && Object.keys(l).every(k => STAGED.includes(k)) && whole(l.level, 1, 20) !== null && (l.value === undefined || whole(l.value, -1000, 1000) !== null) && (l.dice === undefined || typeof l.dice === "string" && DICE.test(l.dice))
  && ["uses", "range", "targets"].every(k => l[k] === undefined || whole(l[k], 0, 10000) !== null) && (l.text === undefined || !!line(l.text));
function duration(d) {
  if (!record(d) || !DURATIONS.includes(d.kind)) return null;
  if (d.kind === "rounds") return whole(d.rounds, 1, 100000) === null ? null : { kind: d.kind, rounds: d.rounds, event: null };
  if (d.kind === "event") return EVENTS.includes(d.event) ? { kind: d.kind, rounds: null, event: d.event } : null;
  if (d.kind === "turn") return ["start", "end"].includes(d.at) && ["source", "target"].includes(d.of) ? { kind: d.kind, rounds: null, event: d.at + " of the next turn of the " + d.of } : null;
  return { kind: d.kind, rounds: null, event: null };
}

const KEY = /^[a-z0-9-]{1,80}:[a-z-]{1,20}:[a-z0-9][a-z0-9-]{0,79}$/, LINKS = { partOf: "part-of", replaces: "replaces" };
const links = data => Object.entries(LINKS).flatMap(([field, relation]) => { const many = Array.isArray(data?.[field]); return list(data?.[field]).map((ref, i) => ({ ref, relation, path: "/data/" + field + (many ? "/" + i : "") })); }).filter(l => typeof l.ref === "string" && KEY.test(l.ref));
function check(data) {
  const out = [];
  for (const field of Object.keys(LINKS)) if (data[field] !== undefined && data[field] !== null && !(list(data[field]).length <= 20 && list(data[field]).every(v => typeof v === "string" && KEY.test(v)))) out.push({ path: "/data/" + field, message: `"${field}" must be the key of an entry, or a list of them.` });
  if (data.effects === undefined || data.effects === null) return out;
  if (!Array.isArray(data.effects) || data.effects.length > LIMITS.effects) return [...out, { path: "/data/effects", message: `"effects" must be a list of at most ${LIMITS.effects}.` }];
  data.effects.forEach((e, i) => faults(e, (at, message) => out.push({ path: `/data/effects/${i}${at}`, message })));
  return out;
}

// ---------- the benefits of a feat that come in stages ----------
// stages: [{ stage, name, gives: [{ kind: ability | skill | spell | attack | advantage | power, ... }] }], as a campaign's lore-boosts.json has them
const slug = v => String(v).toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const ACTION = { none: "none", action: "action", bonus: "bonus action", reaction: "reaction", minute: "minute" };
function fromStages(stages, skills = []) {
  return list(stages).filter(record).flatMap(s => list(s.gives).filter(record).map(g => {
    const from = { name: line(g.name) ?? line(s.name) ?? undefined, stage: line(s.stage) ?? undefined }, rest = { ...(g.how && { text: g.how }), ...(ACTION[g.action] && { action: ACTION[g.action] }), ...(g.minLevel && { level: g.minLevel }) };
    const uses = record(g.uses) ? { uses: g.uses[1], recharge: "long rest", levels: Object.entries(g.uses).filter(([l]) => l !== "1").map(([l, n]) => ({ level: Number(l), uses: n })) } : g.uses === "long-rest" ? { uses: 1, recharge: "long rest" } : g.uses === "at-will" ? { recharge: "at will" } : Number.isInteger(g.uses) ? { uses: g.uses, recharge: "long rest" } : {};
    switch (g.kind) {
      case "ability": return { ...from, kind: "add", stat: list(g.choose).map(a => "ability." + a), choose: 1, value: 1, highest: 20, duration: { kind: "permanent" }, stack: "cumulative" };
      case "skill": return { ...from, kind: "grant", category: "skill", id: (g.skill ? [g.skill] : g.choose ?? skills).map(slug), ...(g.skill ? {} : { choose: 1 }), duration: { kind: "permanent" } };
      case "spell": return { ...from, kind: "grant", category: "spell", id: g.spell, ...uses, ...rest };
      case "attack": { const [[, dice], ...more] = Object.entries(record(g.dice) ? g.dice : { 1: g.dice }); return { ...from, kind: "damage", damage: g.type, dice, levels: more.map(([l, d]) => ({ level: Number(l), dice: d })), range: g.feet, ...uses, ...rest }; }
      case "advantage": return { ...from, kind: "roll-mode", roll: "check", mode: "advantage", when: line(g.on) ?? line(g.roll) ?? undefined, ...uses };
      case "power": return { ...from, kind: "grant", category: "ability", id: slug(g.name), ...uses, ...rest };
      default: return null;
    }
  })).filter(Boolean);
}

const of = (kind, data) => !record(data) ? [] : Array.isArray(data.effects) ? data.effects
  : kind === "effect" ? list(data.operations).filter(record).map(o => ({ ...(o.kind === "bonus-die" ? { kind: o.kind, roll: o.rolls, dice: "1" + o.die } : o), duration: data.duration ?? { kind: "permanent" }, stack: data.stack ?? "cumulative", ...(record(data.resource) && { uses: data.resource.max, recharge: data.resource.recovery }) }))
  : kind === "feat" ? fromStages(data.stages, list(data.study?.skills)) : [];

// A value that its column does not take leaves the column empty; an effect of a kind nobody knows has no row.
const flag = v => typeof v === "boolean" ? Number(v) : null;
function rows(kind, data) {
  return of(kind, data).filter(e => record(e) && Object.hasOwn(OPERATIONS, e.kind)).slice(0, LIMITS.effects).flatMap((e, position) => {
    const s = record(e.save) ? e.save : {}, d = duration(e.duration), dice = typeof e.dice === "string" && DICE.test(e.dice) ? e.dice : null;
    const row = { operation: e.kind, name: line(e.name), stage: line(e.stage), min_level: whole(e.level, 0, 20), target: line(e.target), category: e.kind === "grant" ? oneOf(e.category, CATEGORIES) : null, choose: whole(e.choose, 1, 20), mode: MODES[e.kind] ? oneOf(e.mode, MODES[e.kind]) : null,
      amount: whole(e.value, -1000, 1000), dice, dice_times: line(e.times), plus: line(e.plus), action: oneOf(e.action, ACTIONS), range_feet: whole(e.range, 0, 10000), uses: whole(e.uses, 1, 1000), recharge: line(e.recharge), charges: whole(e.charges, 1, 100),
      save: oneOf(s.ability, SAVES), save_dc: whole(s.dc, 1, 40), save_dc_rule: line(s.dc), save_half: flag(s.half), duration_kind: d?.kind ?? null, rounds: d?.rounds ?? null, event: d?.event ?? null, concentration: flag(e.concentration), used_up: flag(e.usedUp), stacks: oneOf(e.stack, STACKS),
      lowest: whole(e.lowest, -100, 1000), highest: whole(e.highest, -100, 1000), applies_when: line(e.when), words: line(e.text), source_file: line(e.from) ?? line(data.from) };
    return [["definition_effects", row], ...subjectsOf(e).filter(v => fits(e.kind, v)).slice(0, LIMITS.subjects).map(subject => ["definition_effect_subjects", { position, subject }]),
      ...(Array.isArray(e.levels) && e.levels.every(stage) ? e.levels : []).filter((l, i, all) => all.findIndex(x => x.level === l.level) === i).slice(0, LIMITS.levels).map(l => ["definition_effect_levels", { position, level: l.level, amount: l.value ?? null, dice: l.dice ?? null, uses: l.uses ?? null, range_feet: l.range ?? null, targets: l.targets ?? null, words: line(l.text) }])];
  });
}

module.exports = { OPERATIONS, CATEGORIES, ACTIONS, STACKS, DURATIONS, FIELDS, LIMITS, TABLES: ["definition_effects", "definition_effect_subjects", "definition_effect_levels"], check, of, rows, links, fromStages, slug };
