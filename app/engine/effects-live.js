"use strict";
// Which effect definitions (effects.js) the tabletop runs in play, and the words for the others. Pure.
// What the tabletop applies in play. Anything else is refused when the effect is put on, so nothing sits on a token doing nothing.
const LIVE = { add: ["attack", "saves", "abilityChecks", "initiative", "ac", "speed"], bound: ["ac", "speed"],
  events: ["short-rest", "long-rest", "encounter-end", "death", "campaign-end", "dismiss", "concentration-end"] };
const EVENT_WORDS = { "short-rest": "a short rest", "long-rest": "a long rest", "encounter-end": "the end of the fight", death: "death",
  "campaign-end": "the end of the campaign", dismiss: "the DM takes it off", "concentration-end": "the end of its source's concentration", unequip: "unequipping" };
// The words that refuse a definition the tabletop cannot run in play, or null.
function notLive(d) {
  for (const ev of [...d.removeOn, ...(d.duration.kind === "event" ? [d.duration.event] : [])])
    if (!LIVE.events.includes(ev)) return `The tabletop does not end effects on ${EVENT_WORDS[ev]} yet.`;
  // limited uses (effectSpend): a bonus die for one roll, or a use that gives a spell or ability the DM rules on. Never a
  // passive number: that would count on every roll while uses are left, or never while none are.
  if (d.resource) {
    for (const o of d.operations) {
      if (o.kind === "bonus-die" || (o.kind === "grant" && ["spell", "ability"].includes(o.category))) continue;
      return `An effect with limited uses holds bonus dice ("bonus-die") and uses that give a spell or ability ("grant") only: "${o.kind}${o.stat ? " " + o.stat : o.category ? " " + o.category : ""}" would be a lasting modifier. Put that on as an effect without uses.`;
    }
    return null;
  }
  for (const o of d.operations) {
    if (o.kind === "roll-mode") continue;
    if (o.kind === "add" && LIVE.add.includes(o.stat)) continue;
    if (["set", "minimum", "maximum"].includes(o.kind) && LIVE.bound.includes(o.stat)) continue;
    return `The tabletop does not apply "${o.kind}${o.stat ? " " + o.stat : o.damage ? " " + o.damage : o.category ? " " + o.category : ""}" in play yet. ` +
      "It applies advantage and disadvantage, additions to attack rolls, saving throws, ability checks and initiative, and AC and speed.";
  }
  return null;
}
module.exports = { LIVE, EVENT_WORDS, notLive };
