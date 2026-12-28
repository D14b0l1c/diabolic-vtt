"use strict";
// A game with one of everything that the rows know (storage/game-rows.js), and what spoils it at random. Not a test file.
const HALL = "/content/hall.png", CAVE = "/content/cave.png", copyOf = v => JSON.parse(JSON.stringify(v));
// One of everything the rows know. Written by hand, in the shape the server writes it
const abil = { str: 8, dex: 14, con: 12, int: 17, wis: 10, cha: 11 }, saves = { str: false, dex: false, con: false, int: true, wis: true, cha: false };
const game = () => ({
  map: HALL, laterField: { kept: "elsewhere" },
  sheets: [
    { id: "wiz", name: "Ember", race: "Elf", cls: "Wizard 5 / Cleric 1", level: 6, hp: 20, hpMax: 31, temp: 4, ac: 12, speed: 30, xp: 6500, insp: true, abil, saves, skills: { arcana: 2, stealth: 0 }, classes: [{ classId: "wizard", level: 5 }, { classId: "cleric", level: 1 }], owner: "Player One",
      room: HALL, rev: 7, death: { s: 0, f: 1 }, conditions: "tired", token: "/uploads/e.png", coins: { gp: 12, cp: 3 }, carried: [{ name: "Silver Horn", qty: 2, note: "cold" }, { name: "Odd Lamp", qty: 1, entry: { id: "custom:item:lamp", kind: "item" } }],
      build: { version: 1, ruleset: "5e-2014", subclasses: { wizard: "evocation" }, equipment: ["dagger", { id: "chain-shirt", equipped: true, note: "too big" }, { id: "wand-of-magic-missiles", attuned: true, charges: { max: 7, recovery: "dawn" } }, { id: "rope", quantity: 3 }, { id: "no-such-thing" }, { id: "home-blade", name: "Home Blade" }],
        custom: { weapons: [{ id: "home-blade", name: "Home Blade" }] }, inventoryNotes: "A jar of moths", spells: [{ id: "shield", classId: "wizard", prepared: true }, { id: "light", classId: "wizard" }, { id: "bless", classId: "cleric", source: "domain" }] },
      play: { used: { "slot:1": 2, "feature:arcane-recovery": 1 }, tempers: 1 } },
    { id: "oak", name: "Oak", race: "Dwarf", cls: "Fighter", level: 3, hp: 28, hpMax: 28, ac: 17, owner: "Player Two", inventory: "A rope that is too short\nTwo candles", spells: "Once a day: light", laterField: [1, { deep: null }] },
    { id: "wolf", name: "Snow", race: "Wolf", role: "npc", companionOf: "oak", hp: 9, hpMax: 11 },
    { id: "guide", name: "Guide", race: "Human", role: "npc", hp: 4, hpMax: 4 },
    { id: "captain", name: "The one in front", race: "Hobgoblin", role: "monster", cls: "Fighter 4", level: 4, hp: 40, hpMax: 40, ac: 18 }
  ],
  tokens: [
    { id: "t-wiz", sheetId: "wiz", name: "Ember", kind: "player", owner: "Player One", map: HALL, x: 0.25, y: 0.5, size: 1, hidden: false, url: "/uploads/e.png", conds: [], fly: 10 },
    { id: "t-oak", sheetId: "oak", name: "Oak", kind: "player", owner: "Player Two", map: HALL, x: 0.3, y: 0.5, size: 1, hidden: false, url: "", conds: ["prone"] },
    { id: "t-captain", sheetId: "captain", name: "The one in front", kind: "monster", map: HALL, x: 0.6, y: 0.5, size: 1, hidden: false, url: "", conds: [] },
    { id: "t-rat", name: "Giant Rat 3", kind: "monster", map: HALL, x: 0.7, y: 0.5, size: 0.5, hidden: false, url: "", hp: 3, hpMax: 7, ac: 12, conds: ["exhaustion 2", "poisoned"] },
    { id: "t-lurker", name: "Shape", kind: "monster", form: { creature: "Mire Lurker", tag: "small" }, map: HALL, x: 0.9, y: 0.9, size: 2, hidden: true, url: "", hp: 30, hpMax: 30, ac: 14, conds: [] },
    { id: "t-smith", name: "The Smith", kind: "npc", map: CAVE, x: 0.1, y: 0.1, size: 1, hidden: false, url: "", conds: [] }
  ],
  init: { [HALL]: { encounter: 4, round: 2, turn: 1, waiting: false, monsterTurnFirst: "kept", order: [
    { id: "o-1", tokenId: "t-wiz", name: "Ember", value: 17, mod: 2, die: 15, hero: true, hidden: false, did: { action: true } }, { id: "o-2", tokenId: "t-lurker", name: "Shape", value: 12.5, mod: 0, die: 12, hero: false, hidden: true },
    { id: "o-3", tokenId: "t-rat", name: "Giant Rat 3", value: 9, mod: 1, die: 8, hero: false, hidden: false }, { id: "o-4", tokenId: "t-gone", name: "Somebody who left", value: 1, mod: 0, die: 1, hero: false, hidden: false, pending: true }] } },
  party: { items: [{ id: "p-1", name: "Sealed Letter", qty: 1, note: "from the queen" }, { id: "p-2", name: "Tent", qty: 1, shown: true }], coins: { gp: 5 }, stash: { pp: 2 } },
  things: { "d-key": { map: HALL, x: 0.4, y: 0.4, kind: "item", ref: "Iron Key", name: "Iron Key" }, "d-gem": { map: CAVE, x: 0.1, y: 0.4, kind: "item", ref: "Gem", name: "Gem", hidden: true }, "d-lost": { map: HALL, x: 0, y: 0, kind: "item", name: "Bell", holder: "wiz" }, "d-book": { map: HALL, x: 0, y: 0, kind: "book", name: "A Book" } },
  fightUses: { wiz: { "slot:1": 1, "feature:x": 2 }, nobody: { a: 1 } },
  effects: { ledger: { version: 1, effects: [
    { instanceId: "fx-1", targetId: "sheet:oak", sourceId: "sheet:wiz", clock: "main", appliedAt: 3, expiresAt: 13, link: "bless-1", definition: { id: "bless", name: "Bless", stack: "highest", duration: { kind: "rounds", rounds: 10 }, operations: [] } },
    { instanceId: "fx-2", targetId: "token:t-rat", sourceId: "token:t-lurker", remaining: 2, note: { secret: true }, definition: { id: "rot", name: "Slow Rot", operations: [] } },
    { instanceId: "fx-3", targetId: "sheet:oak", sourceId: "token:t-lurker", note: { secret: true }, definition: { id: "mark", name: "Unseen Mark", operations: [] } }], ended: [] },
  clocks: { main: { map: HALL, clock: 5, round: 2 } }, concentration: { version: 1, by: { "sheet:wiz": { id: "bless-1", creature: "sheet:wiz", name: "Bless", visibility: "public", since: 3 } } } }
});

// Answers a function that gives a copy of a value with random damage, the same for the same seed
function spoiler(seed) {
  const random = () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }, any = list => list[Math.floor(random() * list.length)];
  const JUNK = [null, 0, -1, 1.5, "", [], {}, "x", "\u0000a", "\ud800", true, false, [null], [1], { a: null }, 1e300, "sheet:wiz", "?0", [{}], { id: "wiz" }, { gp: -1 }, "__proto__"];
  const spoil = v => {
    if (random() < 0.03) return any(JUNK);
    if (Array.isArray(v)) { const out = v.map(spoil); if (out.length && random() < 0.1) out.push(any(out)); return out; }
    return v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(() => random() > 0.01).map(([k, x]) => [random() < 0.005 ? any(["", "x", "\u0000a", "__proto__", "?1"]) : k, spoil(x)])) : v;
  };
  return spoil;
}

module.exports = { HALL, CAVE, abil, saves, copyOf, game, spoiler };
