// Diabolic VTT - guided exploration: what the table offers the heroes of an area when no DM is there (server.js "guided
// exploration"; client/fight.js draws the offer where every other question to a player is drawn).
// A player picks what the hero does, never a skill: each action is one roll of its skill, which settles every clue of the
// room written for that skill (content/room-checks.json). Nothing here rolls dice, reads files or knows a campaign: the
// server gives it the room's rows and what has been tried, and it answers what to offer and what a roll settles.
//   a room's record: { id, level, numbers: { table: { easy, normal, difficult }, words: { easy, medium, hard } } }: the
//   numbers every hero faces there, fixed from the group's average level when the area is first entered.
//   what was tried: { "<room>|<label>": { tried: [hero ids], by?: hero id } } (a success is the whole group's).
"use strict";

// The actions a player is offered, in the order they are listed. always: on every offer.
const ACTIONS = Object.freeze([
  { key: "look", skill: "Perception", ability: "wis", label: "Look around", sub: "I look and listen for danger.", always: true },
  { key: "search", skill: "Investigation", ability: "int", label: "Search something", sub: "I look closely for hidden clues.", always: true },
  { key: "read", skill: "Insight", ability: "wis", label: "Read the room", sub: "I try to understand how someone feels." },
  { key: "sneak", skill: "Stealth", ability: "dex", label: "Sneak in", sub: "I enter without making noise." },
  { key: "magic", skill: "Arcana", ability: "int", label: "Check for magic", sub: "I look for signs of magic." },
  { key: "tracks", skill: "Survival", ability: "wis", label: "Look for tracks", sub: "I look for tracks and signs of movement." },
  { key: "nature", skill: "Nature", ability: "int", label: "Examine nature", sub: "I examine plants, creatures or natural dangers." },
  { key: "lore", skill: "History", ability: "int", label: "Remember the lore", sub: "I try to remember what I know about this place." },
  { key: "sacred", skill: "Religion", ability: "int", label: "Examine sacred symbols", sub: "I look for sacred symbols and their meaning." }
].map(Object.freeze));
// Every other skill a room may have a clue for: offered under "More actions" only where the room has one.
const OTHER = Object.freeze({
  Athletics: ["str", "Use your strength", "I push, pull, climb or lift."], Acrobatics: ["dex", "Balance or tumble", "I move with care and skill."],
  "Sleight of Hand": ["dex", "Use quick fingers", "I work at something small and tricky."], Medicine: ["wis", "Look for wounds or sickness", "I check who or what is hurt."],
  "Animal Handling": ["wis", "Calm an animal", "I speak softly and move slowly."], Performance: ["cha", "Put on a show", "I sing, play or act."],
  Persuasion: ["cha", "Ask nicely", "I use kind and honest words."], Deception: ["cha", "Try a trick", "I say something that is not quite so."],
  Intimidation: ["cha", "Look fierce", "I stand tall and speak firmly."]
});
// a clue with no skill is tried with the action of its ability
const BY_ABILITY = Object.freeze({ str: "Athletics", dex: "Acrobatics", con: "Athletics", int: "Investigation", wis: "Perception", cha: "Persuasion" });
const actionOf = skill => {
  const a = ACTIONS.find(a => a.skill === skill);
  if (a) return a;
  const o = OTHER[skill];
  return o ? { key: "skill:" + skill, skill, ability: o[0], label: o[1], sub: o[2] } : null;
};

// The number to reach where the campaign wrote none, by the group's average level.
const TABLE = Object.freeze([[4, 8, 10, 13], [10, 10, 12, 15], [16, 12, 14, 17], [20, 13, 15, 18]]);
function difficulty(level, grade = "normal") {
  const L = Math.max(1, Math.min(20, Math.round(Number(level)) || 1)), row = TABLE.find(r => L <= r[0]);
  return row[{ easy: 1, normal: 2, difficult: 3 }[grade] || 2];
}
// The numbers of an area, fixed when it is first entered: the table above for what has no number of its own, and the
// campaign's words (easy, medium, hard) as the table has always read them.
function numbers(level) {
  const L = Math.max(1, Math.min(20, Math.round(Number(level)) || 1));
  return { table: { easy: difficulty(L, "easy"), normal: difficulty(L, "normal"), difficult: difficulty(L, "difficult") },
    words: { easy: 10 + Math.floor(L / 4), medium: 12 + Math.floor(L / 3), hard: 14 + Math.floor(L / 2) } };
}
// what a written clue asks for: its own number, its word, or null (a number only a creature gives: not a search's)
const dcOf = (c, nums) => (Number.isInteger(c.dc) ? c.dc : nums && Object.hasOwn(nums.words, c.dc) ? nums.words[c.dc] : null);

// The clues of a room a search may settle: checks, not left to an object or a puzzle of their own ("search": false).
const clues = rows => (Array.isArray(rows) ? rows : []).filter(c => c && c.kind === "check" && c.search !== false && typeof c.label === "string");
const skillsOf = c => (Array.isArray(c.skills) && c.skills.length ? c.skills : [BY_ABILITY[c.ability] || "Investigation"]);
const keyOf = (room, c) => room + "|" + c.label;
// the clues this hero may still try with this skill: not found by anybody, not tried by this hero, with a number to reach
function open(rows, skill, { room, done, heroId, nums }) {
  return clues(rows).filter(c => {
    const was = (done || {})[keyOf(room, c)] || {};
    return skillsOf(c).includes(skill) && !was.by && !(was.tried || []).includes(heroId) && dcOf(c, nums) !== null;
  });
}
// One roll against the clues it may settle: each is tried once by this hero, whichever skill was used. bonusOf(c): what is
// added to the die for that clue when it differs from the roll's own (a clue with no skill is a plain ability check).
function settle(rows, skill, roll, ctx) {
  const done = { ...(ctx.done || {}) }, found = [], missed = [];
  for (const c of open(rows, skill, ctx)) {
    const key = keyOf(ctx.room, c), was = done[key] || { tried: [] }, total = typeof ctx.totalFor === "function" ? ctx.totalFor(c, roll) : roll;
    const ok = total >= dcOf(c, ctx.nums);
    done[key] = { tried: [...(was.tried || []), ctx.heroId], ...(ok ? { by: ctx.heroId } : {}) };
    (ok ? found : missed).push(c);
  }
  return { done, found, missed };
}
// The rolls a room recommends by name: a clue the campaign gave a name for the players ("ask", a few plain words such as
// "Look at the road sign") is offered as a button of its own while this hero may still try it. At most three.
function named(rows, ctx) {
  return clues(rows).filter(c => {
    const was = (ctx.done || {})[keyOf(ctx.room, c)] || {};
    return typeof c.ask === "string" && c.ask.trim() && !was.by && !(was.tried || []).includes(ctx.heroId) && dcOf(c, ctx.nums) !== null;
  }).slice(0, 3);
}
// What a found clue tells the players: its own words for them ("say"). A clue with none is named by what the players were
// offered to try ("ask") or, once found, by its own name; its trigger and success line are the DM's notes and are never read
// out where no DM is there to turn them into words.
const FOUND = "You find something useful.";
function told(c) {
  const name = typeof c.ask === "string" && c.ask.trim() ? "" : String(c.label || "").trim().replace(/[.!?:]+$/, "");
  const text = typeof c.say === "string" && c.say.trim() ? c.say.trim().slice(0, 400) : name ? "You find: " + name.charAt(0).toLowerCase() + name.slice(1) : FOUND;
  return /[.!?…]["'”’)]*\s*$/.test(text) ? text : text + ".";
}

// What a hero is offered in a room. ctx: { room, done, heroId, nums, social, unseen, tracks, used: [skills this hero has
// rolled here with no clue to try] }. Answers { main: at most five buttons, more: the rest }: Look around and Search
// something always; then up to two that belong to this room, the ones with a clue still to try first; "More actions"
// when there are others. Each button: { key, skill, ability, label, sub, clues }.
const MAX = 5;
function offer(rows, ctx) {
  const count = skill => open(rows, skill, ctx).length, every = clues(rows).flatMap(skillsOf);
  const row = a => ({ key: a.key, skill: a.skill, ability: a.ability, label: a.label, sub: a.sub, clues: count(a.skill) });
  const always = ACTIONS.filter(a => a.always).map(row);
  const applies = a => a.key === "read" ? !!ctx.social || every.includes(a.skill) : a.key === "sneak" ? !!ctx.unseen
    : a.key === "tracks" ? !!ctx.tracks || every.includes(a.skill) : every.includes(a.skill);
  // one this hero has nothing left to try with, or that the group has settled, is not offered again
  const live = b => b.clues > 0 || (b.key === "sneak" ? !!ctx.unseen : !(ctx.used || []).includes(b.skill) && !settledAll(rows, b.skill, ctx));
  const settledAll = (rows, skill, ctx) => { const mine = clues(rows).filter(c => skillsOf(c).includes(skill) && dcOf(c, ctx.nums) !== null); return mine.length > 0 && mine.every(c => ((ctx.done || {})[keyOf(ctx.room, c)] || {}).by); };
  const context = ACTIONS.filter(a => !a.always && applies(a)).map(row).filter(live);
  const ranked = context.map((b, i) => ({ b, i })).sort((x, y) => (y.b.clues > 0) - (x.b.clues > 0) || y.b.clues - x.b.clues || x.i - y.i).map(x => x.b);
  const others = [...new Set(every)].filter(s => OTHER[s]).map(s => row(actionOf(s))).filter(b => b.clues > 0);
  const rest = [...ranked.slice(2), ...others];
  return { main: [...always, ...ranked.slice(0, 2)], more: rest };
}
// the buttons of the offer as a screen is sent them: never more than five
function buttons(o, more) {
  const b = x => ({ key: x.key, label: x.label, sub: x.sub });
  if (more) return [...o.more.map(b), { key: "back", label: "Back", sub: "" }];
  return [...o.main.map(b), ...(o.more.length ? [{ key: "more", label: "More actions", sub: "" }] : [])].slice(0, MAX);
}

// Which way something lies from a hero, in a word: positions as fractions of the map, wide and high in squares.
function direction(from, to, cols = 1, rows = 1) {
  const dx = (to.x - from.x) * cols, dy = (to.y - from.y) * rows;
  if (Math.hypot(dx, dy) < 1.5) return "right beside you";
  const a = Math.atan2(-dy, dx) * 180 / Math.PI, names = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"];
  return "to the " + names[((Math.round(a / 45) % 8) + 8) % 8];
}
// "2 creatures to the north, 1 to the east"
function count(list) {
  const by = new Map();
  for (const way of list) by.set(way, (by.get(way) || 0) + 1);
  return [...by].map(([way, n], i) => `${n}${i ? "" : n === 1 ? " creature" : " creatures"} ${way}`).join(", ");
}
// A line that asks the players to tell the table something ("Say what your hero looks like..."): there is nobody to tell.
const TABLE_TALK = /^(Say|Tell|Describe) (what|how|who|where)\b/;
const aloud = text => (!String(text || "").split(/\n\s*\n|(?<=[.!?…])\s+/).some(s => TABLE_TALK.test(s.trim())) ? String(text || "") : aloudOnly(text));
const aloudOnly = text => String(text || "").split(/\n\s*\n/).map(p => (p.match(/[^.!?…]+[.!?…]+["'”’)]*|[^.!?…]+$/g) || []).map(s => s.trim()).filter(s => s && !TABLE_TALK.test(s)).join(" ")).filter(Boolean).join("\n\n");
// The first sentence or two of a room's line for the players.
function describe(text) {
  const parts = String(text || "").trim().match(/[^.!?…]+[.!?…]+["'”’)]*/g);
  const told = (parts || []).map(s => s.trim()).filter(s => !/^What\b[^.!]*\?$/.test(s) && !TABLE_TALK.test(s)); // a question to the table is the table's own to ask
  return !told.length ? String(text || "").trim().slice(0, 300) : told.slice(0, 2).map(s => s.trim()).join(" ").slice(0, 400);
}
// What a roll with no clue behind it says when it does not reach the number: nothing about what may have been missed.
const MISS = Object.freeze({ Perception: "You don't notice anything.", Investigation: "You search carefully but find nothing this time.", Insight: "You cannot tell what they are feeling.",
  Arcana: "You are not sure whether magic is at work here.", Survival: "You cannot make out any tracks.", Nature: "Nothing here tells you more.", History: "You cannot remember anything about this place.",
  Religion: "The symbols mean nothing to you yet." });
const miss = skill => MISS[skill] || "It does not work this time.";
// A hero who has already done this here and has nothing left to try.
const AGAIN = Object.freeze({ Perception: "You look around again but notice nothing new.", Investigation: "You have already searched here.", Insight: "You have already read the room.",
  Arcana: "You have already checked for magic here.", Survival: "You have already looked for tracks here.", Nature: "You have already examined what grows and lives here.",
  History: "You have already thought back on this place.", Religion: "You have already studied the symbols here." });
const again = (skill, friend) => (AGAIN[skill] || "You have already tried that here.") + (friend && skill !== "Perception" ? " A friend can still try." : "");

module.exports = Object.freeze({ ACTIONS, OTHER, MAX, actionOf, difficulty, numbers, dcOf, clues, skillsOf, keyOf, open, settle, told, FOUND, aloud, named, offer, buttons, direction, count, describe, miss, again });
