"use strict";
// Diabolic VTT - the night that plays by itself with no DM: what a campaign with a Devil's Die says about it
// (content/no-dm-night.json), made safe to use, and the small decisions the server asks for. Pure: no server, no DOM.
//
//   host      who speaks to the heroes in the hall (their words open as a card on every hero's screen)
//   hall      the name of the map the night starts on and comes back to
//   die       where the heroes gather to roll: x and y as fractions of the hall's picture, a title and a note for the pin
//   bottle    the save that bottles an Essence after a cleared lair: { ability, dc }; without it an Essence is simply bottled
//   opening   the host's first words · clues: five texts, one for each new count of different bottled Essences
//   hours     what the hall shows when the clock reaches a count of finished rounds: { "2": "...", ... }
//   words     short lines the table reads: now (what to do next), welcome, won, lost, bottled, absorbed, revived, toll, midnight
//   endings   the host's last words for each way the night can end: victory, midnight, dawn, defeat
//   hints     what the host tells a group about the lair behind its door, when he trusts the heroes: { lair: [one, two] }
//   aid       who helps in the final fight and in a lair a hero enters alone: { host: { ... }, companion: { name, ... } }
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NightRun = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const FILE = "content/no-dm-night.json";
  const text = (v, n = 3000) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, n) : "");
  const unit = v => (typeof v === "number" && v >= 0 && v <= 1 ? v : 0.5);
  const NOW = { wait: "Wait in the hall for the others to come back.", gather: "Gather every hero around the die to roll it.", lair: "Defeat the monsters of this lair.", leave: "The lair is quiet. Leave by the way out to go back to the hall.",
    summon: "You have five different Essences. Gather every hero around the altar when you are ready.", finale: "Defeat the master of the house before dawn.", over: "The night is over." };
  const WORDS = { welcome: "Welcome back.", won: "The lair is quiet. Its Essence is yours: leave by the way out.", lost: "The lair keeps its Essence this time.",
    bottled: "{hero} seals the {essence} in a vial. Different kinds bottled: {count} of 5.", absorbed: "The {essence} slips past the vial and sinks into {hero}: it is absorbed, not bottled.",
    revived: "A vial of {essence} is given up, and {hero} returns to life.", unrevived: "{hero} cannot be brought back without a bottled Essence to give up.",
    level: "Every hero gains a level.", rest: "The heroes catch their breath: a short rest.", toll: "", midnight: "",
    torch: "{heroes} cannot see in the dark here and light a torch. It can be put out again.", twist: "The lair has a twist: {twist}", trap: "A trap springs: {trap}!",
    wiped: "Every hero in the lair is down. The creatures let them lie, and they are carried back to the hall.", woke: "{hero} wakes in the hall with 1 hit point.",
    claimed: "No hero is left alive. The house keeps them all.", shortRest: "A short rest comes after a cleared lair, by itself.",
    longRest: "A long rest belongs before the first door of the night, once. The night has begun.",
    hint: "A word of advice before you go: {hint}" };
  const AID = { host: { ends: "{host} speaks a word, and {hero} is no longer {condition}.", light: "{host} tears the curtain from a window: light finds {villain}. Radiant damage is doubled this round!",
      joins: "The binding weakens, and {host} steps forward to help.", blast: "{host} is forced to raise a hand against {hero}.", falls: "{host} collapses." },
    companion: { name: "", guard: "{name} darts between {hero} and the blow: {hero} is still standing, with 1 hit point. {name} is gone.", shield: "{name} throws itself in the way: {hero} takes {amount} less damage." } };
  const ENDINGS = ["victory", "midnight", "dawn", "defeat"];

  function normalize(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.version !== 1) throw new Error("version must be 1");
    const die = raw.die && typeof raw.die === "object" ? raw.die : {}, bottle = raw.bottle && typeof raw.bottle === "object" ? raw.bottle : null;
    const words = raw.words && typeof raw.words === "object" ? raw.words : {}, now = words.now && typeof words.now === "object" ? words.now : {};
    const hours = {};
    for (const [k, v] of Object.entries(raw.hours && typeof raw.hours === "object" ? raw.hours : {})) if (/^\d{1,2}$/.test(k) && text(v, 400)) hours[Number(k)] = text(v, 400);
    const endings = {};
    for (const k of ENDINGS) endings[k] = text((raw.endings || {})[k]);
    const dc = bottle && Number.isInteger(bottle.dc) && bottle.dc >= 1 && bottle.dc <= 30 ? bottle.dc : null;
    return {
      host: text(raw.host, 60) || "The house", hall: text(raw.hall, 80),
      die: { x: unit(die.x), y: unit(die.y), title: text(die.title, 60) || "The die", note: text(die.note, 2000) },
      bottle: dc ? { ability: ["str", "dex", "con", "int", "wis", "cha"].includes(bottle.ability) ? bottle.ability : "wis", dc } : null,
      opening: text(raw.opening), clues: [0, 1, 2, 3, 4].map(i => text((Array.isArray(raw.clues) ? raw.clues : [])[i])), hours,
      words: { ...Object.fromEntries(Object.keys(WORDS).map(k => [k, text(words[k]) || WORDS[k]])), now: Object.fromEntries(Object.keys(NOW).map(k => [k, text(now[k], 300) || NOW[k]])) },
      endings,
      hints: Object.fromEntries(Object.entries(raw.hints && typeof raw.hints === "object" ? raw.hints : {}).filter(([k, v]) => text(k, 80) && Array.isArray(v)).map(([k, v]) => [text(k, 80), v.map(x => text(x, 300)).filter(Boolean).slice(0, 2)])),
      aid: { host: Object.fromEntries(Object.keys(AID.host).map(k => [k, text(((raw.aid || {}).host || {})[k], 400) || AID.host[k]])),
        companion: Object.fromEntries(Object.keys(AID.companion).map(k => [k, text(((raw.aid || {}).companion || {})[k], 400) || AID.companion[k]])) },
    };
  }
  // a line with its names filled in: "{hero} seals the {essence}..."
  const fill = (line, names) => String(line).replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(names, k) ? String(names[k]) : m));
  // a token stands at the die: within two squares of it, whichever way (cols: the map's squares across; rows follow its shape)
  function near(token, die, cols, rows) {
    if (!token || !Number.isFinite(token.x) || !Number.isFinite(token.y)) return false;
    return Math.max(Math.abs(token.x - die.x) * cols, Math.abs(token.y - die.y) * (rows || cols)) <= 2.5;
  }
  // who tries to bottle an Essence: of the heroes who may, the one with the best save; the first of equals
  function collector(heroes) {
    return heroes.reduce((best, h) => (!best || h.bonus > best.bonus ? h : best), null);
  }
  // the bottle given up to bring a hero back: a spare of a kind the party has twice when there is one, otherwise the newest
  function sacrifice(bottles) {
    const count = {}; for (const b of bottles) count[b.type] = (count[b.type] || 0) + 1;
    const spare = bottles.filter(b => count[b.type] > 1);
    return (spare.length ? spare : bottles).reduce((last, b) => (!last || (b.at || 0) >= (last.at || 0) ? b : last), null);
  }
  // how far the host goes with the heroes, from the trust he has in them (-10 to 10): the hints he gives a group before a
  // lair, and what he does in the final fight (from: "start", or "half" once the villain is under half his health; blasts:
  // the rounds in which he is made to strike a hero instead, after which he collapses)
  function trust(score) {
    const n = Math.max(-10, Math.min(10, Math.round(Number(score) || 0)));
    return n >= 6 ? { tier: "devoted", hints: 2, from: "start", blasts: 0 } : n >= 3 ? { tier: "trusted", hints: 1, from: "start", blasts: 0 }
      : n >= -2 ? { tier: "neutral", hints: 0, from: "half", blasts: 0 } : n >= -5 ? { tier: "distrustful", hints: 0, from: "", blasts: 1 } : { tier: "hostile", hints: 0, from: "", blasts: 2 };
  }
  // the groups that go through the doors: heroes by the group number each has chosen, in the order of the numbers
  function groups(heroes, teamOf) {
    const by = new Map();
    for (const id of heroes) { const k = teamOf(id); if (!by.has(k)) by.set(k, []); by.get(k).push(id); }
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([g, ids]) => ({ g, heroes: ids }));
  }
  return Object.freeze({ FILE, normalize, fill, near, collector, sacrifice, trust, groups });
});
