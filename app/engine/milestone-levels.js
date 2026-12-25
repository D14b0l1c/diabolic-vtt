"use strict";
// Milestone levels: the levels a campaign gives for what the party achieves, worked out from the campaign's own data
// (content/map-things.json, engine/map-things.js) so that a table with no DM still levels up.
//   every thing a quest counts ("quests": [{ "counts": [name] }], the things the party is sent to recover): one level when
//     the party holds it
//   every creature a step of the ending waits to see beaten ("ending": { "steps": [{ "id", "defeated": name }] }): one level
//     when it is beaten (or that step of the ending is done)
// Each is given once: state.milestones { done: [id], auto?: true } keeps the ones given (auto: the DM asked for them to be
// given by themselves while a DM is at the table). A level given is a level owed to each hero (sheet.levelsOwed,
// engine/party-ledger.js xpView): the hero's own player takes it on the level-up screen and makes the choices.
// Pure: no I/O, no clock, no randomness. Nothing here names a campaign.
const key = s => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);

// The milestones of a campaign: [{ id, kind: "held" | "beaten", name, step? }], each id once.
function list(things) {
  const out = [], add = m => { if (key(m.name) && !out.some(x => x.id === m.id)) out.push(m); };
  for (const q of Array.isArray(things && things.quests) ? things.quests : []) for (const name of Array.isArray(q && q.counts) ? q.counts : []) if (typeof name === "string") add({ id: "held:" + key(name), kind: "held", name });
  for (const s of isObj(things && things.ending) && Array.isArray(things.ending.steps) ? things.ending.steps : []) if (isObj(s) && typeof s.defeated === "string") add({ id: "beaten:" + key(s.defeated), kind: "beaten", name: s.defeated, step: s.id });
  return out;
}
const clean = raw => ({ done: [...new Set((isObj(raw) && Array.isArray(raw.done) ? raw.done : []).filter(x => typeof x === "string" && x.length <= 140))].slice(0, 200), ...(isObj(raw) && raw.auto === true ? { auto: true } : {}), ...(isObj(raw) && raw.hand === true && raw.auto !== true ? { hand: true } : {}) }); // hand: the DM switched it off on purpose and gives every level by hand
// The milestones reached now that were never given. facts: { held(name), beaten(name), stepDone(id) }.
function due(milestones, record, facts) {
  const done = new Set(clean(record).done);
  return milestones.filter(m => !done.has(m.id) && (m.kind === "held" ? !!facts.held(m.name) : !!facts.beaten(m.name) || (m.step !== undefined && !!facts.stepDone(m.step))));
}
// One level owed to every hero that can still gain one. The sheets are changed; answers the heroes who got it.
function award(sheets) {
  const got = [];
  for (const sh of Array.isArray(sheets) ? sheets : []) {
    if (!isObj(sh) || sh.role) continue;
    const level = Number.isInteger(sh.level) ? sh.level : 1, owed = Number.isInteger(sh.levelsOwed) && sh.levelsOwed > 0 ? sh.levelsOwed : 0;
    if (level + owed >= 20) continue;
    sh.levelsOwed = owed + 1; sh.rev = (sh.rev || 0) + 1; got.push(sh);
  }
  return got;
}
const words = m => (m.kind === "held" ? "The party has the " + m.name : m.name + " is beaten");

module.exports = Object.freeze({ list, clean, due, award, words });
