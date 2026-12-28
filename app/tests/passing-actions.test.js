// Run from repository root: node --test app/tests/passing-actions.test.js
// Which actions leave nothing for good (engine/passing-actions.js): each is one of the server's actions, and none gives, takes or ends
// anything that a hero or the story keeps.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PASSING } = require("../engine/passing-actions.js");

test("only actions that exist, and no reward, spending, rest, level, death or removal of a hero is among them", () => {
  const known = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, "../../docs/engineering/storage-writes.json"), "utf8")).actions).flat();
  assert.deepEqual([...PASSING].filter(a => !known.includes(a)), []);
  const lasting = ["partyXp", "partyCoins", "partyLoot", "partyTake", "partySplit", "partyPurse", "partyPut", "grant", "grantTake", "thingTake", "npcDo", "npcReply", "levelMine", "levelUp", "sheetRest", "sheetDelete", "sheetHp", "sheetHeal", "castSpell", "effectUse", "essenceAdd", "essenceUse",
    "candyUse", "candyGive", "candyFeed", "encounterHP", "encounterRespond", "monsterCombatResolve", "initEnd", "removeDefeated", "heroFell", "heroRevive", "heroLoad", "heroRemove", "campaignReset", "exploreDo", "storyAnswer", "finale", "doorTry", "fightDo", "loreStudy", "forgetExploration", "kick", "remove"];
  assert.deepEqual(lasting.filter(a => !known.includes(a)), []);
  assert.deepEqual(lasting.filter(a => PASSING.has(a)), []);
});
