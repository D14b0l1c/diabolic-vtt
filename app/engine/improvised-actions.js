// Diabolic VTT - improvised actions ("Try Something Cool"): the rules of a ruling, with no table around them.
// 2014 rules (SRD 5.1): "Improvising an Action" lets a creature do what no listed action covers, the GM says whether it can be
// done and what roll it takes. This file says what such a ruling is made of (an ability check, an attack, a saving throw or a
// contest; a DC; a cost; what happens on a success and on a failure), checks one somebody wrote, offers the rulings the things
// on a map allow, and finds which of them a player's own words mean. It never makes up a ruling by itself: words it cannot
// match stay open until a DM rules or the player picks a ruling that exists. Nothing here asks an outside service.
// Used by the server (engine/improvised-play.js) and by the pages (/engine/improvised-actions.js). Guide: docs/improvised-actions.md
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ImprovisedActions = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const USABLE = 60; // things of a drawn room that can be used, at most
  const VERSION = 1;
  // SRD 5.1 p. 77, "Typical Difficulty Classes"
  const GRADES = Object.freeze({ "very-easy": 5, easy: 10, medium: 15, hard: 20, "very-hard": 25, "nearly-impossible": 30 });
  const GRADE_NAMES = Object.freeze({ "very-easy": "Very easy", easy: "Easy", medium: "Medium", hard: "Hard", "very-hard": "Very hard", "nearly-impossible": "Nearly impossible" });
  const ABILITIES = Object.freeze({ str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" });
  const SKILLS = Object.freeze({ Acrobatics: "dex", "Animal Handling": "wis", Arcana: "int", Athletics: "str", Deception: "cha", History: "int", Insight: "wis", Intimidation: "cha", Investigation: "int", Medicine: "wis", Nature: "int", Perception: "wis", Performance: "cha", Persuasion: "cha", Religion: "int", "Sleight of Hand": "dex", Stealth: "dex", Survival: "wis" });
  const KINDS = Object.freeze({ check: "Ability or skill check", contest: "Contest (the creature resists)", attack: "Attack roll", save: "The creature makes a saving throw", none: "No roll" });
  const COSTS = Object.freeze({ action: "Action", bonus: "Bonus action", reaction: "Reaction", movement: "Movement", attack: "One attack of the Attack action" });
  const TARGETS = Object.freeze({ creature: "Creature", object: "Object", terrain: "Terrain", self: "The hero" });
  const REPEATS = Object.freeze({ once: "Once", encounter: "Once per encounter", repeat: "Repeatable" });
  const MODES = Object.freeze({ normal: "Normal", adv: "Advantage", dis: "Disadvantage" });
  const EFFECTS = Object.freeze({ damage: "Damage", push: "Push away", move: "The hero moves there", condition: "A condition", fall: "A fall", shaky: "Its next attack has disadvantage", opening: "The next attack on it has advantage", spot: "Change the thing on the map", tell: "Something else" });
  const DAMAGE = Object.freeze(["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]);
  const CONDITIONS = Object.freeze(["blinded", "charmed", "deafened", "frightened", "grappled", "incapacitated", "invisible", "paralyzed", "petrified", "poisoned", "prone", "restrained", "stunned", "unconscious"]);
  // what a rule for play without a DM may put on a creature: the rest is what spells and class features are for
  const PLAIN_CONDITIONS = Object.freeze(["prone", "grappled", "restrained", "blinded", "deafened"]);
  const DEFAULTS = Object.freeze({
    on: true, suggestions: true, freeText: true,
    approval: "custom",     // while a DM is there: "custom" only words without a ruling, "always" every one, "never" none
    dmless: "rules",        // with no DM: "rules" authored and supported rulings, "off" nothing
    autoSuccess: false,     // a ruling without a roll
    reuse: "object",        // "object": each thing by its own limit, "free": things can be used again and again
    classProtection: true,  // class features and spells are not given away
    drawn: true,            // what is drawn in a room of the Map Builder can be used without the DM placing it again
    nearMiss: false,        // a check missed by little half works, where the ruling says how
    without: Object.freeze([]), // built-in rulings that are not offered, by id
    grades: GRADES
  });
  const CHOICES = Object.freeze({ approval: ["custom", "always", "never"], dmless: ["rules", "off"], reuse: ["object", "free"] });

  const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);
  const text = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  const whole = (v, lo, hi) => { const n = Number(v); return v !== "" && v !== null && v !== undefined && Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : null; };
  const idOf = v => text(v, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  const DICE = /^(\d{1,2})d(4|6|8|10|12|20)([+-]\d{1,2})?$/;

  // ----- settings -----
  // the parts of a settings object that are understood; what is missing is left out, so three layers can be laid over each other
  function readSettings(raw) {
    const out = {};
    if (!isObject(raw)) return out;
    for (const k of ["on", "suggestions", "freeText", "autoSuccess", "classProtection", "nearMiss", "drawn"]) if (typeof raw[k] === "boolean") out[k] = raw[k];
    for (const [k, list] of Object.entries(CHOICES)) if (list.includes(raw[k])) out[k] = raw[k];
    if (Array.isArray(raw.without)) out.without = [...new Set(raw.without.map(idOf).filter(Boolean))].slice(0, 40); // built-in rulings the DM took away
    if (isObject(raw.grades)) { const g = {}; for (const k of Object.keys(GRADES)) { const n = whole(raw.grades[k], 1, 40); if (n !== null) g[k] = n; } if (Object.keys(g).length) out.grades = g; }
    return out;
  }
  function settingsOf(...layers) {
    const out = { ...DEFAULTS, without: [], grades: { ...GRADES } };
    for (const l of layers) { const s = readSettings(l); Object.assign(out, s, { grades: { ...out.grades, ...(s.grades || {}) } }); }
    return out;
  }

  // ----- a ruling -----
  function readEffect(raw, say) {
    if (!isObject(raw) || !Object.hasOwn(EFFECTS, raw.do)) return say("an effect it does not know");
    const to = raw.to === "self" ? "self" : raw.to === "area" ? "area" : "target", out = { do: raw.do };
    if (raw.do === "damage") {
      const danger = Object.hasOwn(DANGER, raw.dice) ? raw.dice : null, dice = String(raw.dice ?? "").replace(/\s+/g, "").toLowerCase();
      if (!danger && !DICE.test(dice)) return say("damage without dice, for example 2d6");
      if (raw.type !== undefined && raw.type !== "" && !DAMAGE.includes(raw.type)) return say("a kind of damage it does not know");
      Object.assign(out, { dice: danger || dice, type: raw.type || "bludgeoning", to });
      if (raw.half === true) out.half = true;
    } else if (raw.do === "push") out.feet = Math.max(5, Math.round((whole(raw.feet, 5, 60) ?? 5) / 5) * 5);
    else if (raw.do === "condition") {
      if (!CONDITIONS.includes(raw.cond)) return say("a condition it does not know");
      Object.assign(out, { cond: raw.cond, to }); const r = whole(raw.rounds, 1, 100); if (r) out.rounds = r;
    } else if (raw.do === "fall") Object.assign(out, { feet: whole(raw.feet, 0, 1000) ?? 10, to });
    else if (raw.do === "shaky" || raw.do === "opening") out.to = "target";
    else if (raw.do === "spot") { out.now = text(raw.now, 80); if (raw.stays === true) out.stays = true; }
    else if (raw.do === "tell") { out.text = text(raw.text, 300); if (!out.text) return say("an effect without words"); }
    return out;
  }
  // Reads a ruling somebody wrote: { action, errors }. errors in plain words; action is null while one of them matters.
  function readAction(raw, settings = DEFAULTS) {
    const errors = [], bad = m => { errors.push(m); return null; };
    if (!isObject(raw)) return { action: null, errors: ["This is not a ruling."] };
    const name = text(raw.name, 80), out = { id: idOf(raw.id || raw.name), name };
    if (!name || !out.id) bad("It needs a name.");
    if (raw.say) out.say = text(raw.say, 200);
    const words = (Array.isArray(raw.words) ? raw.words : String(raw.words ?? "").split(",")).map(w => text(w, 40).toLowerCase()).filter(Boolean).slice(0, 20);
    if (words.length) out.words = words;
    out.kind = Object.hasOwn(KINDS, raw.kind) ? raw.kind : "check";
    const skill = Object.keys(SKILLS).find(s => s.toLowerCase() === String(raw.skill ?? "").toLowerCase());
    if (raw.skill && !skill) bad("There is no skill of that name.");
    if (skill) out.skill = skill;
    out.ability = Object.hasOwn(ABILITIES, raw.ability) ? raw.ability : skill ? SKILLS[skill] : "";
    if (out.kind === "check" || out.kind === "contest") { if (!out.ability) bad("Choose the ability or the skill to roll."); }
    else { delete out.skill; delete out.ability; }
    if (out.kind === "check" || out.kind === "save") {
      if (Object.hasOwn(GRADES, raw.dc)) out.dc = raw.dc;
      else if (raw.dc === "hero" && out.kind === "save") out.dc = "hero";
      else { const n = whole(raw.dc, 1, 40); if (n === null) out.dc = "medium"; else out.dc = n; }
    }
    if (out.kind === "save") { out.save = Object.hasOwn(ABILITIES, raw.save) ? raw.save : ""; if (!out.save) bad("Choose the saving throw the creature makes."); }
    if (out.kind === "contest") { const vs = (Array.isArray(raw.vs) ? raw.vs : [raw.vs]).filter(s => Object.hasOwn(SKILLS, s)).slice(0, 3); out.vs = vs.length ? vs : ["Athletics", "Acrobatics"]; }
    if (out.kind === "attack") { out.ability = raw.ability === "dex" ? "dex" : "str"; out.trained = raw.trained === true; }
    if (out.kind === "none" && !settings.autoSuccess) bad("A ruling without a roll is switched off in the settings.");
    out.mode = Object.hasOwn(MODES, raw.mode) ? raw.mode : "normal";
    out.cost = Object.hasOwn(COSTS, raw.cost) ? raw.cost : "action";
    const feet = whole(raw.feet, 0, 300); if (feet) out.feet = feet; // the movement it takes as well (or alone, with cost "movement")
    if (out.cost === "movement" && !out.feet) out.feet = 5;
    out.target = Object.hasOwn(TARGETS, raw.target) ? raw.target : "creature";
    out.range = whole(raw.range, 0, 600) ?? 5;
    const maxSize = whole(raw.bigger, 0, 5); if (maxSize !== null) out.bigger = maxSize; // how many sizes larger the creature may be
    const list = (v, where) => (Array.isArray(v) ? v : []).slice(0, 8).map(e => readEffect(e, m => bad(`${where} has ${m}.`))).filter(Boolean);
    out.success = list(raw.success, "A success"); out.failure = list(raw.failure, "A failure");
    if (isObject(raw.partial)) { const effects = list(raw.partial.effects, "The half success"); if (effects.length) out.partial = { within: whole(raw.partial.within, 1, 10) ?? 4, effects }; }
    if (!out.success.length) bad("Say what a success does.");
    const area = whole(raw.area, 5, 60); if (area) out.area = area;
    if (Object.hasOwn(ABILITIES, raw.areaSave)) out.areaSave = raw.areaSave;
    const everyone = [...out.success, ...out.failure, ...(out.partial ? out.partial.effects : [])];
    if (everyone.some(e => e.to === "area")) { out.area = out.area || 5; out.areaSave = out.areaSave || "dex"; out.areaDc = whole(raw.areaDc, 1, 40) ?? 12; }
    if (out.target !== "creature" && (out.kind === "contest" || out.kind === "save" || out.kind === "attack")) { if (out.target === "self") bad("Nobody can resist a thing the hero does to themself."); else out.target = "creature"; }
    if (out.target === "self" && everyone.some(e => e.to === "target" || e.do === "push")) bad("This ruling has no target, so nothing can happen to one.");
    out.repeat = Object.hasOwn(REPEATS, raw.repeat) ? raw.repeat : "repeat";
    if (Object.hasOwn(THINGS, raw.thing)) out.thing = raw.thing; // only next to a thing of this kind
    if (raw.source) out.source = text(raw.source, 80);
    const over = classPower(out); if (over && settings.classProtection) out.guarded = over;
    return { action: errors.length ? null : out, errors };
  }
  const dcOf = (action, settings = DEFAULTS, heroDc = 13) => (action.dc === "hero" ? heroDc : typeof action.dc === "number" ? action.dc : ({ ...GRADES, ...(settings.grades || {}) })[action.dc] ?? 15);

  // ----- how much a dangerous thing hurts (SRD 5.1 p. 196, "Damage Severity by Level") -----
  const DANGER = Object.freeze({ setback: ["1d10", "2d10", "4d10", "10d10"], dangerous: ["2d10", "4d10", "10d10", "18d10"], deadly: ["4d10", "10d10", "18d10", "24d10"] });
  const dangerDice = (word, level) => (DANGER[word] ? DANGER[word][level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0] : word);
  // falling: 1d6 for each full 10 feet, 20d6 at most
  const fallDice = feet => Math.min(20, Math.floor(Math.max(0, feet) / 10));
  // SRD 5.1 p. 85, a long jump: the Strength score in feet after a run of 10 feet, half of it standing
  const jumpFeet = (strength, run) => Math.max(0, Math.floor(run ? strength : strength / 2));

  // ----- what class features and spells are for -----
  // words that ask for one of them, what it is, and whether a hero who has it finds it with the other moves
  const POWERS = [[/\bsneak attack|backstab/, "Sneak Attack", "a rogue"], [/\bflurry|stunning (strike|fist|blow)|\bstun(s|ned|ning)?\b/, "stunning", "a monk"], [/\brage|rages|raging\b|\bberserk/, "Rage", "a barbarian"], [/\bsmite/, "Divine Smite", "a paladin"],
    [/\baction surge/, "Action Surge", "a fighter"], [/\bwild ?shape|turn into an? (animal|beast|bear|wolf|bird|rat|cat)/, "Wild Shape", "a druid"], [/\bturn (the )?undead/, "Turn Undead", "a cleric"],
    [/\b(cast|spell|magic missile|fireball|teleport|heal(s|ing)? (him|her|them|my|the)|resurrect|polymorph)\b/, "a spell", "a spellcaster"], [/\bparaly[sz]e|\bpetrify|turn (it|him|her|them) to stone|\bmind control|\bdominate|\bcharm(s|ed)? (it|him|her|them)|\bhypnoti[sz]e/, "that", "a spellcaster"],
    [/\b(become|turn|go|goes) invisible|\binvisibility\b/, "invisibility", "a spellcaster"], [/\binstant(ly)? kill|kill (it|him|her|them) (instantly|outright|in one)|\bcut (off )?(its|his|her|their) head|\bbehead|\bsnap (its|his|her|their) neck/, "an instant kill", ""]];
  function wordsOfPower(said) { const s = ` ${String(said || "").toLowerCase()} `, hit = POWERS.find(([re]) => re.test(s)); return hit ? { power: hit[1], of: hit[2] } : null; }
  // a ruling that would give such a thing away: the reason in words, or ""
  function classPower(action) {
    const all = [...(action.success || []), ...((action.partial && action.partial.effects) || [])], cond = all.find(e => e.do === "condition" && e.to !== "self" && !PLAIN_CONDITIONS.includes(e.cond));
    if (cond) return `It makes a creature ${cond.cond}, which is what spells and class features do.`;
    const gift = all.find(e => e.do === "condition" && e.to === "self" && e.cond === "invisible"); if (gift) return "It makes the hero invisible, which is what a spell does.";
    if (action.cost === "bonus" && all.some(e => e.do === "damage")) return "It is an attack as a bonus action, which is what class features give.";
    return "";
  }

  // ----- things on a map -----
  // Each kind: what it is called, what a DM fills in about it, and the rulings it allows. A ruling made here is a ruling like any
  // other: it goes through readAction, and the DM can change its numbers on the thing itself (dc, feet, dice).
  // feet: a drop's height, a gap's width, or how far a swing carries. to: where a swing or a leap ends.
  const move = { do: "move" }, tell = t => ({ do: "tell", text: t });
  const THINGS = Object.freeze({
    swing: { name: "Something to swing from", hint: "A chandelier, a rope, a vine, a chain", feet: "How far it carries, in feet", feetIs: 20, dcIs: 15, to: true, words: ["chandelier", "rope", "vine", "chain", "swing", "beam", "curtain"],
      actions: s => [{ id: "swing", name: `Swing from the ${s.word}`, say: "Swing across and land where you want to be", words: ["swing", "leap", "fly", "grab"], kind: "check", skill: "Acrobatics", dc: s.dc, cost: "action", target: "terrain", range: 5, success: [move], failure: [tell("The grip slips, and the hero stays where they are.")], partial: { within: 4, effects: [move, { do: "condition", cond: "prone", to: "self", rounds: 100 }] }, repeat: s.repeat || "repeat" },
        { id: "swing-kick", name: `Swing from the ${s.word} and kick`, say: "Swing at an enemy and knock it over", words: ["swing", "kick", "knock"], kind: "contest", skill: "Acrobatics", vs: ["Athletics", "Acrobatics"], cost: "action", target: "creature", range: s.feet, bigger: 1, success: [move, { do: "condition", cond: "prone", to: "target", rounds: 100 }], failure: [tell("It sidesteps, and the swing comes to nothing.")], repeat: s.repeat || "repeat" }] },
    ledge: { name: "A drop", hint: "A balcony, a railing, a cliff, a pit", feet: "How deep it is, in feet", feetIs: 10, dcIs: 15, to: true, words: ["ledge", "railing", "balcony", "cliff", "edge", "pit", "over", "off"],
      actions: s => [{ id: "push-over", name: `Push it over the ${s.word}`, say: `A fall of ${s.feet} feet`, words: ["push", "shove", "kick", "throw", "knock", "tackle", "displace"], kind: "contest", skill: "Athletics", vs: ["Athletics", "Acrobatics"], cost: "attack", target: "creature", range: 5, bigger: 1, near: 5, success: [{ do: "fall", feet: s.feet, to: "target" }], failure: [], repeat: "repeat" }] },
    fire: { name: "Fire in something", hint: "A brazier, a cauldron, a fireplace, a lantern", dcIs: 12, dice: "setback", type: "fire", words: ["brazier", "fire", "coals", "cauldron", "lantern", "embers", "torch"],
      actions: s => [{ id: "knock-over", name: `Knock over the ${s.word}`, say: "Fire over whoever stands next to it", words: ["knock", "tip", "kick", "push", "throw", "spill"], kind: "check", skill: "Athletics", dc: s.dc, cost: "action", target: "object", range: 5, area: 5, areaSave: "dex", areaDc: s.saveDc || 12, success: [{ do: "damage", dice: s.dice || "setback", type: s.type || "fire", to: "area", half: true }, { do: "spot", now: "knocked over" }], failure: [tell("It rocks, and stays standing.")], repeat: "once" }] },
    overhead: { name: "Something that can fall", hint: "A chandelier's rope, a hanging load, a loose shelf, an icicle", dcIs: 15, dice: "setback", type: "bludgeoning", words: ["drop", "chandelier", "load", "shelf", "icicle", "ceiling", "crate", "statue", "cut"],
      actions: s => [{ id: "bring-down", name: `Bring down the ${s.word}`, say: "It falls on whoever is under it", words: ["drop", "cut", "bring", "topple", "pull", "collapse", "shoot"], kind: "check", skill: "Athletics", dc: s.dc, cost: "action", target: "object", range: 5, area: 5, areaSave: "dex", areaDc: s.saveDc || 12, success: [{ do: "damage", dice: s.dice || "setback", type: s.type || "bludgeoning", to: "area", half: true }, { do: "spot", now: "fallen" }], failure: [tell("It creaks, and holds.")], repeat: "once" }] },
    gap: { name: "A gap to jump", hint: "A broken bridge, a stream, a chasm", feet: "How wide it is, in feet", feetIs: 10, dcIs: 10, drop: true, to: true, words: ["gap", "bridge", "stream", "chasm", "leap", "jump", "hole"],
      actions: s => [{ id: "leap", name: `Leap the ${s.word}`, say: `${s.feet} feet across`, words: ["leap", "jump", "vault", "hop"], kind: "check", skill: "Athletics", dc: s.dc, jump: s.feet, cost: "movement", feet: s.feet, target: "terrain", range: 5, success: [move], failure: s.drop ? [{ do: "fall", feet: s.drop, to: "self" }] : [tell("The hero stops at the edge just in time.")], repeat: "repeat" }] },
    slippery: { name: "Something slippery or loose", hint: "A barrel of oil, marbles, ice, a rug", dcIs: 12, words: ["oil", "barrel", "marbles", "ice", "rug", "carpet", "grease", "slip"],
      actions: s => [{ id: "trip", name: `Make them slip on the ${s.word}`, say: "Who fails to keep their feet falls over", words: ["trip", "slip", "pull", "spill", "yank", "roll", "tip"], kind: "check", skill: "Sleight of Hand", dc: s.dc, cost: "action", target: "object", range: 5, area: 5, areaSave: "dex", areaDc: s.saveDc || 12, success: [{ do: "condition", cond: "prone", to: "area", rounds: 100 }, { do: "spot", now: "used up" }], failure: [tell("Nothing gives.")], repeat: "once" }] },
    net: { name: "Something to throw over a creature", hint: "A curtain, a net, a tapestry, a tablecloth", dcIs: 12, words: ["curtain", "net", "tapestry", "tablecloth", "sheet", "blanket", "cloak"],
      actions: s => [{ id: "cover", name: `Throw the ${s.word} over it`, say: "It cannot see until it gets free", words: ["throw", "wrap", "cover", "tangle", "pull"], kind: "save", save: "dex", dc: s.dc, cost: "action", target: "creature", range: 5, bigger: 1, near: 10, success: [{ do: "condition", cond: "blinded", to: "target", rounds: 1 }, { do: "spot", now: "pulled down" }], failure: [{ do: "spot", now: "pulled down" }], repeat: "once" }] },
    noise: { name: "Something loud or odd", hint: "A bell, a gong, a stack of pans, a stuffed bear", dcIs: 13, words: ["bell", "gong", "pans", "noise", "music", "organ", "distract"],
      actions: s => [{ id: "distract", name: `Use the ${s.word} to distract them`, say: "Its next attack is shaky", words: ["distract", "ring", "bang", "noise", "trick", "confuse"], kind: "contest", skill: "Deception", vs: ["Insight"], cost: "action", target: "creature", range: 60, success: [{ do: "shaky" }], failure: [tell("It does not look away for a moment.")], repeat: s.repeat || "encounter" }] },
    custom: { name: "Something else", hint: "Write your own ruling for it", dcIs: 15, words: [], actions: () => [] }
  });
  const THING_NAMES = Object.freeze(Object.fromEntries(Object.entries(THINGS).map(([k, t]) => [k, t.name])));
  // Reads a thing somebody put on a map: { thing, errors }. x and y are shares of the picture, like a token's.
  function readThing(raw, settings = DEFAULTS) {
    const errors = [];
    if (!isObject(raw)) return { thing: null, errors: ["This is not a thing on a map."] };
    const kind = Object.hasOwn(THINGS, raw.kind) ? raw.kind : null, t = kind && THINGS[kind];
    if (!kind) return { thing: null, errors: ["Choose what kind of thing it is."] };
    const point = (p, what) => { const x = Number(p && p.x), y = Number(p && p.y); if (p && p.x !== null && p.y !== null && Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1) return { x, y }; if (what) errors.push(what); return null; };
    const name = text(raw.name, 60), at = point(raw, "It has no place on the map.");
    if (!name) errors.push("It needs a name.");
    const out = { id: idOf(raw.id) || "", kind, name, ...(at || {}) };
    const to = t.to && raw.to && point(raw.to); if (to) out.to = to;
    const feet = t.feet && whole(raw.feet, 5, 1000); if (t.feet) out.feet = feet || t.feetIs;
    const dc = whole(raw.dc, 1, 40); if (dc !== null) out.dc = dc;
    const saveDc = whole(raw.saveDc, 1, 40); if (saveDc !== null) out.saveDc = saveDc;
    const dice = String(raw.dice ?? "").replace(/\s+/g, "").toLowerCase();
    if (dice && t.dice) { if (DICE.test(dice) || Object.hasOwn(DANGER, dice)) out.dice = dice; else errors.push("Its damage is not dice, for example 2d6."); }
    if (DAMAGE.includes(raw.type) && t.dice) out.type = raw.type;
    const drop = t.drop && whole(raw.drop, 0, 1000); if (drop) out.drop = drop;
    if (Object.hasOwn(REPEATS, raw.repeat)) out.repeat = raw.repeat;
    if (raw.hidden === true) out.hidden = true; // only the DM knows it is there
    if (kind === "custom" || (Array.isArray(raw.actions) && raw.actions.length)) {
      const list = (Array.isArray(raw.actions) ? raw.actions : []).slice(0, 4).map(a => readAction(a, settings));
      for (const r of list) errors.push(...r.errors);
      out.actions = list.map(r => r.action).filter(Boolean);
      if (kind === "custom" && !out.actions.length && !errors.length) errors.push("Write what can be done with it.");
    }
    return { thing: errors.length ? null : out, errors };
  }
  // what the name of a thing sounds like inside a sentence: "the big chandelier" and "Big chandelier" both read "big chandelier"
  const wordOf = name => { const n = name.replace(/^(the|a|an)\s+/i, ""); return /^[A-Z][a-z]/.test(n) && !/ [A-Z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n; };
  // the rulings one thing allows: its own ones too. key: "thing:<thing id>:<action id>"
  function actionsOfThing(thing, settings = DEFAULTS) {
    const t = THINGS[thing.kind], s = { ...thing, word: wordOf(thing.name), dc: thing.dc ?? t.dcIs, feet: thing.feet ?? t.feetIs };
    const made = t.actions(s).map(a => { const r = readAction(a, settings).action; if (r && a.near) r.near = a.near; if (r && a.jump) r.jump = a.jump; return r; }).filter(Boolean);
    return [...made, ...(thing.actions || [])].map(a => ({ ...a, key: `thing:${thing.id}:${a.id}`, thingId: thing.id, repeat: settings.reuse === "free" ? "repeat" : a.repeat }));
  }

  // ----- what always can be tried, in any room -----
  const BUILT = Object.freeze([
    { id: "push-away", name: "Push it back", say: "5 feet away from you, over an edge if there is one", words: ["push", "shove", "kick", "back", "away", "tackle", "charge", "bash", "edge", "ledge"], kind: "contest", skill: "Athletics", vs: ["Athletics", "Acrobatics"], cost: "attack", target: "creature", range: 5, bigger: 1, success: [{ do: "push", feet: 5 }], failure: [], repeat: "repeat" },
    { id: "distract", name: "Distract it", say: "Its next attack is shaky", words: ["distract", "trick", "fool", "feint", "bluff", "look", "behind", "pretend", "confuse", "insult", "taunt", "joke", "sing", "dance"], kind: "contest", skill: "Deception", vs: ["Insight"], cost: "action", target: "creature", range: 30, success: [{ do: "shaky" }], failure: [tell("It is not fooled.")], repeat: "repeat" },
    { id: "dirt", name: "Throw dirt in its eyes", say: "Its next attack is shaky", words: ["dirt", "sand", "snow", "dust", "eyes", "blind", "flour", "ash", "drink", "face"], kind: "save", save: "dex", dc: "hero", cost: "action", target: "creature", range: 5, success: [{ do: "shaky" }], failure: [tell("It turns its head away in time.")], repeat: "encounter" },
    { id: "throw", name: "Throw what is at hand", say: "A chair, a mug, a rock: 1d4 damage", words: ["throw", "hurl", "toss", "chair", "mug", "bottle", "rock", "stone", "plate", "stool", "book", "snowball"], kind: "attack", ability: "str", cost: "attack", target: "creature", range: 20, success: [{ do: "damage", dice: "1d4", type: "bludgeoning", to: "target" }], failure: [], repeat: "repeat" }
  ].map(a => Object.freeze({ ...readAction(a).action, key: "built:" + a.id })));

  // ----- a player's own words -----
  const STOP = new Set("a an the i im i'm my me we to of at on in into onto and or with from for it its it's he she his her him them they their this that is are be will want try trying can could would like then so while up down out as by off over then there where near next some".split(" "));
  const stem = w => { const x = w.replace(/(ing|ings|ed|es|s|ly)$/, ""); return x.length >= 3 ? x.replace(/(.)\1$/, "$1") : w; };
  const wordsIn = s => String(s || "").toLowerCase().replace(/[^a-z' ]+/g, " ").split(/\s+/).filter(w => w && !STOP.has(w)).map(stem);
  // Which of the rulings on offer a player's words may mean, best first: [{ key, score }]. Words of the thing count more than the
  // verb alone. An empty list means: nobody wrote a ruling for that.
  function match(said, rulings, things = []) {
    const words = new Set(wordsIn(said));
    if (!words.size) return [];
    const thingWords = new Map(things.map(t => [t.id, new Set([...wordsIn(t.name), ...(THINGS[t.kind] ? THINGS[t.kind].words : []).map(stem)])]));
    const own = new Map(things.map(t => [t.id, new Set(wordsIn(t.name))]));
    const out = [];
    for (const r of rulings) {
      const verbs = new Set([...(r.words || []).flatMap(wordsIn), ...wordsIn(r.name)]);
      let score = 0, named = 0;
      for (const w of words) { if (verbs.has(w)) score += 2; if (r.thingId) { if ((own.get(r.thingId) || new Set()).has(w)) named += 3; else if ((thingWords.get(r.thingId) || new Set()).has(w)) named += 1; } }
      score += named;
      if (score >= 2) out.push({ key: r.key, score });
    }
    return out.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  }
  // The first proposal a DM is shown for words nobody has a ruling for: the skill the words sound like, a medium DC, one action,
  // and nothing on a success but what the player said. The DM changes what they like; without a DM it is never used.
  const SOUNDS = [["Acrobatics", /\b(swing|tumbl|balanc|flip|slid|roll|somersault|cartwheel|dodg|land)/], ["Athletics", /\b(jump|leap|climb|push|shov|lift|break|smash|swim|throw|pull|drag|kick|tackl|topple|bash|vault|force)/], ["Sleight of Hand", /\b(steal|snatch|grab|palm|pocket|untie|swap|trip|cut)/],
    ["Stealth", /\b(sneak|hide|creep|quiet)/], ["Deception", /\b(trick|lie|bluff|distract|pretend|disguis|fool|feint|fake)/], ["Intimidation", /\b(scare|threat|roar|frighten|intimidat|yell|shout)/], ["Performance", /\b(sing|dance|play|perform|joke|juggl)/], ["Persuasion", /\b(convinc|persuad|beg|ask|bargain|offer|calm)/],
    ["Animal Handling", /\b(ride|tame|pet|horse|dog|wolf|reindeer)/], ["Arcana", /\b(magic|rune|spell|portal|enchant)/], ["Investigation", /\b(search|examin|figure|lever|mechanism|puzzle|weak spot)/], ["Perception", /\b(look|listen|spot|smell|notice)/], ["Medicine", /\b(bandag|wound|heal|treat)/]];
  function propose(said, targetKind = "creature") {
    const s = " " + String(said || "").toLowerCase(), hit = SOUNDS.find(([, re]) => re.test(s)), skill = hit ? hit[0] : "Athletics";
    const target = targetKind === "self" ? "self" : targetKind, resist = target === "creature" && /\b(push|shov|kick|tackl|trip|knock|grab|pull|throw|displac)/.test(s) && !/\bthrow (a|an|the|my|some)\b/.test(s);
    const effects = [];
    if (target === "creature") {
      if (/\b(ledge|edge|railing|balcony|cliff|off the|over the)/.test(s) && resist) effects.push({ do: "push", feet: 5 });
      else if (/\b(trip|knock|topple|prone|over)/.test(s)) effects.push({ do: "condition", cond: "prone", to: "target", rounds: 100 });
      else if (resist) effects.push({ do: "push", feet: 5 });
      else if (/\b(distract|trick|fool|scare|blind|dirt|sand)/.test(s)) effects.push({ do: "shaky" });
    }
    if (!effects.length) effects.push(tell("It works."));
    return { id: "asked", name: text(said, 80) || "Something cool", kind: resist ? "contest" : "check", skill, ...(resist ? { vs: ["Athletics", "Acrobatics"] } : { dc: "medium" }), mode: "normal", cost: "action", target: target === "creature" ? "creature" : target, range: target === "creature" ? 30 : 5, success: effects, failure: [], repeat: "once" };
  }

  // ----- chances: what a DM reads while choosing the numbers -----
  // the exact chance that 1d20 (one, the better or the worse of two) plus a bonus reaches a DC
  function chance(bonus, dc, mode) {
    const p = Math.max(0, Math.min(20, 21 - (dc - bonus))) / 20;
    return mode === "adv" ? 1 - (1 - p) ** 2 : mode === "dis" ? p * p : p;
  }
  // a contest: the higher total wins, a tie changes nothing (SRD 5.1 p. 77)
  function contestChance(bonus, theirs, mode) {
    let won = 0;
    for (let d = 1; d <= 20; d++) won += (chance(bonus, d + theirs + 1, mode)) / 20;
    return won;
  }
  // an attack: a 20 always hits, a 1 never does
  function attackChance(bonus, ac, mode) {
    const p = Math.max(1, Math.min(19, 21 - (ac - bonus))) / 20;
    return mode === "adv" ? 1 - (1 - p) ** 2 : mode === "dis" ? p * p : p;
  }
  const average = dice => { const m = DICE.exec(dice); return m ? m[1] * (Number(m[2]) + 1) / 2 + Number(m[3] || 0) : 0; };

  // ----- in words -----
  function effectWords(e, level) {
    const who = e.to === "self" ? "the hero" : e.to === "area" ? "each creature there" : "the target";
    if (e.do === "damage") return `${dangerDice(e.dice, level || 1)} ${e.type} damage to ${who}${e.half ? " (half on a save)" : ""}`;
    if (e.do === "push") return `push the target ${e.feet} feet away`;
    if (e.do === "move") return "the hero gets there";
    if (e.do === "condition") return `${who} ${e.to === "area" ? "may be" : "is"} ${e.cond}${e.rounds && e.rounds < 100 ? ` for ${e.rounds} round${e.rounds > 1 ? "s" : ""}` : ""}`;
    if (e.do === "fall") return `${who} falls${e.feet ? ` ${e.feet} feet` : ""}`;
    if (e.do === "shaky") return "the target's next attack has disadvantage";
    if (e.do === "opening") return "the next attack on the target has advantage";
    if (e.do === "spot") return `it is ${e.now || "used"}`;
    return e.text || "";
  }
  const listWords = (list, level) => { const t = (list || []).map(e => effectWords(e, level)).filter(Boolean).join(", "); return t ? t[0].toUpperCase() + t.slice(1) : ""; };
  function rollWords(a, settings, heroDc) {
    const two = a.mode === "adv" ? ", advantage" : a.mode === "dis" ? ", disadvantage" : "", what = a.skill || ABILITIES[a.ability] || "";
    if (a.kind === "check") return `${what}, DC ${dcOf(a, settings, heroDc)}${two}`;
    if (a.kind === "contest") return `${what} against its ${a.vs.join(" or ")}${two}`;
    if (a.kind === "attack") return `Attack roll against its armor${two}`;
    if (a.kind === "save") return `It makes a ${ABILITIES[a.save]} save, DC ${dcOf(a, settings, heroDc)}`;
    return "No roll";
  }
  const costWords = a => (a.cost === "movement" ? `${a.feet} feet of movement` : (a.cost === "attack" ? "1 attack" : `1 ${COSTS[a.cost].toLowerCase()}`) + (a.feet ? ` and ${a.feet} feet of movement` : ""));
  // what a player reads before pressing: the roll, the cost, a success, a failure
  function describe(a, settings = DEFAULTS, opt = {}) {
    return { roll: rollWords(a, settings, opt.heroDc), cost: costWords(a), success: listWords(a.success, opt.level), failure: listWords(a.failure, opt.level) || (a.cost === "movement" ? "The movement is spent" : `The ${a.cost === "attack" ? "attack" : a.cost === "bonus" ? "bonus action" : a.cost} is lost`),
      ...(settings.nearMiss && a.partial ? { partial: `Missed by ${a.partial.within} or less: ${listWords(a.partial.effects, opt.level).toLowerCase()}` } : {}), limit: a.repeat === "once" ? "Once" : a.repeat === "encounter" ? "Once per fight" : "" };
  }

  // ----- a campaign's file: content/improvised-actions.json -----
  // { version: 1, settings?, actions?: [ruling], things?: { "<map name>": [thing] } }. What is broken is left out and said.
  // ----- a ruling as text, one line for each part, as somebody types it in a homebrew form or file -----
  //   Roll: Acrobatics, DC 15 | Athletics against Insight | Dexterity save, DC 13 | Strength attack      (with advantage, with disadvantage)
  //   Costs: 1 action | a bonus action | a reaction | one attack | 10 feet of movement      On: creature within 5 feet | object | terrain | hero
  //   Works, Fails: 2d6 fire damage; push 10 feet; prone; hero falls 10 feet; shaky; opening; any other words are told      Often: once | once per encounter | repeatable
  const COST_WORDS = { action: "1 action", bonus: "a bonus action", reaction: "a reaction", attack: "one attack" }, OFTEN = { once: "once", encounter: "once per encounter", repeat: "repeatable" };
  const abilityOf = w => Object.keys(ABILITIES).find(k => k === w.toLowerCase() || ABILITIES[k].toLowerCase() === w.toLowerCase()), skillOf = w => Object.keys(SKILLS).find(s => s.toLowerCase() === w.trim().toLowerCase());
  function effectText(e) {
    const hero = e.to === "self" ? "hero " : "";
    if (e.do === "damage") return `${hero}${e.dice} ${e.type} damage${e.to === "area" ? " to everyone near" + (e.half ? ", half on a save" : "") : ""}`;
    if (e.do === "push") return `push ${e.feet} feet`; if (e.do === "condition") return `${hero}${e.cond}${e.rounds ? ` for ${e.rounds} rounds` : ""}${e.to === "area" ? " to everyone near" : ""}`;
    return e.do === "fall" ? `${hero}falls ${e.feet} feet` : e.do === "tell" ? e.text : e.do;
  }
  function effectFrom(x) {
    const hero = /^hero\s+/i.test(x), near = /\s+to everyone near(, half on a save)?$/i.exec(x), to = hero ? "self" : near ? "area" : "target"; let t = x.replace(/^hero\s+/i, ""); if (near) t = t.slice(0, near.index - (x.length - t.length)); let m;
    if ((m = /^(\S+) ([a-z]+) damage$/i.exec(t)) && DAMAGE.includes(m[2].toLowerCase())) return { do: "damage", dice: m[1], type: m[2].toLowerCase(), to, ...(near && near[1] ? { half: true } : {}) };
    if ((m = /^push(?:ed)? (\d{1,2}) (?:feet|ft)$/i.exec(t))) return { do: "push", feet: Number(m[1]) }; if ((m = /^falls? (\d{1,4}) (?:feet|ft)$/i.exec(t))) return { do: "fall", feet: Number(m[1]), to };
    if ((m = /^([a-z]+)(?: for (\d{1,3}) rounds?)?$/i.exec(t)) && CONDITIONS.includes(m[1].toLowerCase())) return { do: "condition", cond: m[1].toLowerCase(), to, ...(m[2] ? { rounds: Number(m[2]) } : {}) };
    return /^(shaky|opening|move)$/i.test(t) ? { do: t.toLowerCase() } : { do: "tell", text: x };
  }
  function actionText(a) {
    const roll = a.kind === "check" ? `${a.skill || ABILITIES[a.ability]}, DC ${a.dc}` : a.kind === "contest" ? `${a.skill || ABILITIES[a.ability]} against ${a.vs.join(" or ")}` : a.kind === "save" ? `${ABILITIES[a.save]} save, DC ${a.dc}` : a.kind === "attack" ? `${ABILITIES[a.ability]} attack` : "none";
    const text = [`Roll: ${roll}${a.mode === "adv" ? ", with advantage" : a.mode === "dis" ? ", with disadvantage" : ""}`, `Costs: ${a.cost === "movement" ? `${a.feet} feet of movement` : COST_WORDS[a.cost] + (a.feet ? `, ${a.feet} feet of movement` : "")}`, `On: ${a.target === "self" ? "hero" : `${a.target} within ${a.range} feet`}`,
      `Works: ${a.success.map(effectText).join("; ")}`, ...(a.failure.length ? [`Fails: ${a.failure.map(effectText).join("; ")}`] : []), `Often: ${OFTEN[a.repeat]}`, ...(a.words ? [`Words: ${a.words.join(", ")}`] : [])].join("\n");
    // what these lines cannot say is written as a file has it, so that nothing is lost
    const plain = ({ id, name, say, guarded, source, key, ...r }) => JSON.stringify(Object.keys(r).sort().map(k => [k, r[k]])); let back = null; try { back = actionFrom(text, a.name).action; } catch { /* then as JSON */ }
    const { id, guarded, key, ...rest } = a; return back && plain(back) === plain(a) ? text : JSON.stringify(rest);
  }
  // { action, errors }, as readAction
  function actionFrom(value, name = "Ruling") {
    const s = String(value ?? "").trim(); if (s.startsWith("{")) { let v; try { v = JSON.parse(s); } catch { return { action: null, errors: ["This ruling cannot be read."] }; } return readAction({ ...v, name }, { ...DEFAULTS, autoSuccess: true }); }
    const raw = { name, kind: "check" }, errors = [];
    for (const l of s.split(/\n| \| /).map(x => x.trim()).filter(Boolean)) {
      const m = /^(roll|costs?|on|works|fails|often|words)\s*:\s*(.+)$/i.exec(l); if (!m) { errors.push(`"${l.slice(0, 60)}" is not a line of a ruling. Begin it with Roll, Costs, On, Works, Fails, Often or Words.`); continue; }
      const key = m[1].toLowerCase(), v = m[2].trim();
      if (key === "roll") {
        const t = v.replace(/,?\s*with (dis)?advantage$/i, (_, d) => { raw.mode = d ? "dis" : "adv"; return ""; }), dc = /,?\s*DC\s*([a-z-]+|\d{1,2})$/i.exec(t), what = (dc ? t.slice(0, dc.index) : t).trim(); let k;
        if (dc) raw.dc = /^\d/.test(dc[1]) ? Number(dc[1]) : dc[1].toLowerCase();
        if (/^none$/i.test(what)) raw.kind = "none"; else if ((k = /^(\w+) save$/i.exec(what)) && abilityOf(k[1])) Object.assign(raw, { kind: "save", save: abilityOf(k[1]) }); else if ((k = /^(\w+) attack$/i.exec(what)) && abilityOf(k[1])) Object.assign(raw, { kind: "attack", ability: abilityOf(k[1]) });
        else { const [mine, theirs] = what.split(/\s+against\s+/i), skill = skillOf(mine), ability = skill ? null : abilityOf(mine.trim()); if (skill) raw.skill = skill; else if (ability) raw.ability = ability; else errors.push(`"${mine.slice(0, 40)}" is not a skill or an ability.`);
          if (theirs) { raw.kind = "contest"; raw.vs = theirs.split(/\s+or\s+|,/i).map(x => skillOf(x) || (errors.push(`"${x.trim().slice(0, 40)}" is not a skill.`), "")); } }
      } else if (key.startsWith("cost")) {
        const f = /(\d{1,3}) (?:feet|ft)/i.exec(v); if (f) raw.feet = Number(f[1]);
        raw.cost = /bonus/i.test(v) ? "bonus" : /reaction/i.test(v) ? "reaction" : /attack/i.test(v) ? "attack" : /action/i.test(v) ? "action" : f ? "movement" : (errors.push(`"${v.slice(0, 40)}" is not a cost, such as 1 action.`), "action");
      } else if (key === "on") {
        const w = v.toLowerCase(), r = /(\d{1,3}) (?:feet|ft)/.exec(w); raw.target = /^hero|^self/.test(w) ? "self" : ["object", "terrain", "creature"].find(x => w.includes(x)) || (errors.push(`"${v.slice(0, 40)}" is not a creature, an object, terrain or the hero.`), "creature"); if (r) raw.range = Number(r[1]);
      } else if (key === "often") raw.repeat = /encounter|fight/i.test(v) ? "encounter" : /^once/i.test(v) ? "once" : /repeat|always|any/i.test(v) ? "repeat" : (errors.push(`"${v.slice(0, 40)}" is not once, once per encounter or repeatable.`), "repeat");
      else if (key === "words") raw.words = v; else raw[key === "works" ? "success" : "failure"] = v.split(";").map(x => x.trim()).filter(Boolean).map(effectFrom);
    }
    const r = readAction(raw, { ...DEFAULTS, autoSuccess: true }); return { action: errors.length ? null : r.action, errors: [...errors, ...r.errors] };
  }

  // ----- things that are drawn -----
  // What a picture on a drawn room can be used for, by its name alone, and only where that is plain; everything else is scenery.
  const DRAWN = Object.entries({ swing: "chandelier mast vine vines", fire: "brazier torch lantern lamp candle candles candelabra candlestick campfire bonfire", overhead: "bookshelf bookcase shelf shelves cupboard wardrobe statue icicle icicles stalactite stalactites",
    slippery: "rug carpet barrel keg marbles", net: "net curtain curtains tapestry tablecloth", noise: "bell gong organ piano drum" }).flatMap(([kind, words]) => words.split(" ").map(w => [w, kind]));
  const LITTLE_FIRE = /\b(torch|lantern|lamp|candles?|candelabra|candlestick)\b/i;
  function kindOfName(name) { const words = String(name || "").toLowerCase().split(/[^a-z]+/); const hit = DRAWN.find(([w]) => words.includes(w)); return hit ? hit[1] : null; }
  // the list a room's setup carries (engine/map-configuration.js "usable"): [{ id, kind, name, x, y }]
  function readUsable(raw) {
    if (!Array.isArray(raw) || raw.length > USABLE) throw new TypeError("usable must be a list of at most " + USABLE + " things");
    const ids = new Set();
    return raw.map(u => {
      if (!isObject(u) || Object.keys(u).some(k => !["id", "kind", "name", "x", "y"].includes(k))) throw new TypeError("usable: a thing has an id, a kind, a name and a place");
      if (typeof u.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(u.id) || ids.has(u.id)) throw new TypeError("usable: invalid or duplicate id"); ids.add(u.id);
      if (!Object.hasOwn(THINGS, u.kind) || u.kind === "custom") throw new TypeError("usable: unknown kind");
      if (typeof u.name !== "string" || u.name !== text(u.name, 60) || !u.name || /[<>]/.test(u.name)) throw new TypeError("usable: a name is 1 to 60 characters on one line");
      if (![u.x, u.y].every(n => typeof n === "number" && n >= 0 && n <= 1)) throw new RangeError("usable: the place is outside the map");
      return { id: u.id, kind: u.kind, name: u.name, x: u.x, y: u.y };
    });
  }
  const drawnThing = u => { const r = readThing({ ...u, ...(u.kind === "fire" && LITTLE_FIRE.test(u.name) ? { dice: "1d4" } : {}) }); return r.thing ? { ...r.thing, drawn: true } : null; };

  function readFile(raw) {
    const errors = [], out = { version: VERSION, settings: {}, actions: [], things: {} };
    if (raw === null || raw === undefined) return { data: out, errors };
    if (!isObject(raw) || raw.version !== VERSION) return { data: out, errors: ["The improvised actions of this campaign cannot be read: it is not version 1."] };
    out.settings = readSettings(raw.settings);
    const s = settingsOf(out.settings), seen = new Set();
    for (const a of (Array.isArray(raw.actions) ? raw.actions : []).slice(0, 200)) {
      const r = readAction(a, s); if (!r.action) { errors.push(`${text(a && a.name, 60) || "A ruling"}: ${r.errors.join(" ")}`); continue; }
      if (seen.has(r.action.id)) { errors.push(`${r.action.name}: there are two of it.`); continue; } seen.add(r.action.id); out.actions.push(r.action);
    }
    for (const [map, list] of Object.entries(isObject(raw.things) ? raw.things : {}).slice(0, 500)) {
      const kept = [], ids = new Set();
      for (const t of (Array.isArray(list) ? list : []).slice(0, 60)) {
        if (isObject(t) && t.gone === true) { const id = idOf(t.id); if (id && !ids.has(id)) { ids.add(id); kept.push({ id, gone: true }); } continue; } // drawn in the room, and not to be used
        const r = readThing(t, s); if (!r.thing) { errors.push(`${map}, ${text(t && t.name, 60) || "a thing"}: ${r.errors.join(" ")}`); continue; }
        let id = r.thing.id || idOf(r.thing.name) || "thing"; for (let n = 2; ids.has(id); n++) id = `${(r.thing.id || idOf(r.thing.name)).slice(0, 55)}-${n}`;
        ids.add(id); kept.push({ ...r.thing, id });
      }
      if (kept.length) out.things[text(map, 200)] = kept;
    }
    return { data: out, errors };
  }

  return Object.freeze({ VERSION, GRADES, GRADE_NAMES, ABILITIES, SKILLS, KINDS, COSTS, TARGETS, REPEATS, MODES, EFFECTS, DAMAGE, CONDITIONS, PLAIN_CONDITIONS, DEFAULTS, THINGS, THING_NAMES, BUILT, DANGER,
    readSettings, settingsOf, readAction, readThing, readFile, kindOfName, readUsable, drawnThing, USABLE, actionText, actionFrom, actionsOfThing, match, propose, wordsOfPower, classPower, dcOf, dangerDice, fallDice, jumpFeet, chance, contestChance, attackChance, average, describe, effectWords, rollWords, costWords, idOf });
});
