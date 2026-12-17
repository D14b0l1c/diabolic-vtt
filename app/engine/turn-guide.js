"use strict";
// What a hero has left to do in a fight, for the turn helper (client/turn-helper.js). A guide and never a rule: nothing here
// stops a roll or a move, and what is marked can be unmarked by the player or the DM.
// It is kept on the hero's own line of the initiative order: entry.did { action, bonus, reaction }, each with how it was used
// ("attack", "dash", "spell" or "hand": tapped). So it is saved with the fight and goes with it. The server takes it off when that
// hero's turn starts (initStep and initDrop); the movement is counted by engine/combat-movement.js.
// Pure: no I/O, no clock.
const PARTS = Object.freeze(["action", "bonus", "reaction"]);
const HOW = Object.freeze(["attack", "dash", "spell", "hand"]);

const entryOf = (it, tokenIds) => (it && !it.waiting && Array.isArray(it.order) ? it.order.find(o => tokenIds.includes(o.tokenId)) || null : null);
const isUp = (it, entry) => !!entry && !it.waiting && it.order[it.turn] === entry;
// Marks a part as used (how) or as available again (how null). True when something changed.
function mark(entry, part, how) {
  if (!entry || !PARTS.includes(part)) return false;
  const did = { ...entry.did }, now = how ? (HOW.includes(how) ? how : "hand") : null;
  if (!!did[part] === !!now) return false; // already so: the first reason stays
  if (now) did[part] = now; else delete did[part];
  if (Object.keys(did).length) entry.did = did; else delete entry.did;
  return true;
}
// The rolls that surely take the hero's action on its own turn: an attack roll, and the damage of a cantrip the target saves
// against ("<hero>: Sacred Flame damage (radiant; Dex save, DC 13)"), which has no attack roll. Answers the hero's name, or null.
function savedAgainst(label) {
  const m = /^(.+?): .+ damage \((?:[^()]*; )?(?:Str|Dex|Con|Int|Wis|Cha) save, DC \d+\)$/.exec(String(label || ""));
  return m ? m[1] : null;
}
// The trackers as the turn helper needs them: one row for each hero in a fight. can: what the hero is kept from by its state.
// more(sheet, token, up): { stuck, move } from the server: the condition that takes its actions away, and its movement.
function rows(state, more) {
  const out = [];
  for (const [map, it] of Object.entries((state && state.init) || {})) {
    if (!it || it.waiting || !Array.isArray(it.order)) continue;
    for (const o of it.order) {
      const token = (state.tokens || []).find(t => t.id === o.tokenId && t.map === map), sheet = token && token.sheetId && (state.sheets || []).find(s => s.id === token.sheetId && !s.role);
      if (!sheet) continue;
      const up = isUp(it, o), did = o.did || {};
      out.push({ map, sheetId: sheet.id, tokenId: token.id, up, ...Object.fromEntries(PARTS.map(p => [p, did[p] || ""])), ...more(sheet, token, up) });
    }
  }
  return out;
}
module.exports = { PARTS, HOW, entryOf, isUp, mark, savedAgainst, rows };
