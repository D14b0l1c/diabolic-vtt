// Diabolic VTT - sneaking between players (server.js "sneaking between players"; client/sneak.js).
// A hero who hides or turns invisible wears a cloak: one record per hero, kept in state.cloaks by sheet id.
//   { id, hidden, invisible, dc, map, x, y, seen: [viewer sheet ids], lost: [viewer sheet ids], clear: [viewer sheet ids] }
// dc: what a viewer's Wisdom (Perception) roll must reach: the hider's Stealth total, or 10 + their Stealth bonus for a hero
// who is invisible without hiding. Each other hero is judged alone: seen (the roll reached it), lost (it did not), or
// neither yet (the roll is still being asked for: until then they keep seeing the hero). clear: viewers a spell shows an
// invisible hero to outright. Nothing here rolls dice or knows the table: the server asks, rolls and filters.
"use strict";

// How long a player has to press "Roll to notice" before the table rolls for them.
const NOTICE_MS = 25000;
// How far a Look around reaches, as for monsters lying in wait.
const SEARCH_FEET = 60;

const without = (list, id) => (list || []).filter(x => x !== id);
function fresh(id, { hidden, invisible, dc, map, x, y }) {
  return { id, hidden: !!hidden, invisible: !!invisible, dc: Math.round(Number(dc)) || 10, map, x, y, seen: [], lost: [], clear: [] };
}
// What one viewer's screen is sent of a cloaked hero: "clear" (the token, as ever), "marker" (someone is here, on that
// square, and no more) or "none". senses: { all: sees everything as it is, aware: knows where it is without a roll }.
function status(rec, viewerId, senses = {}) {
  if (!rec || senses.all) return "clear";
  const seen = (rec.seen || []).includes(viewerId), lost = (rec.lost || []).includes(viewerId);
  if (lost && !seen && !senses.aware) return "none";
  if (!rec.invisible || (rec.clear || []).includes(viewerId)) return "clear";
  return seen || senses.aware ? "marker" : "clear"; // not rolled yet: they watched it happen
}
// A screen that plays no hero (a shared picture of the table): only what some hero has plainly spotted.
const table = rec => (!rec ? "clear" : (rec.seen || []).length && !rec.invisible ? "clear" : "none");
// Has this viewer been judged (rolled, or rolled for)?
const judged = (rec, viewerId) => (rec.seen || []).includes(viewerId) || (rec.lost || []).includes(viewerId);
// A roll is in: the viewer notices at the number or above (a tie goes to the one looking, as for monsters).
function settle(rec, viewerId, total) {
  const ok = Number(total) >= rec.dc;
  rec.seen = without(rec.seen, viewerId); rec.lost = without(rec.lost, viewerId);
  (ok ? rec.seen : rec.lost).push(viewerId);
  return ok;
}
// Noticed without a roll (a sense, a spell). outright: an invisible hero is shown whole to this viewer.
function grant(rec, viewerId, outright) {
  rec.lost = without(rec.lost, viewerId);
  if (!rec.seen.includes(viewerId)) rec.seen.push(viewerId);
  if (outright && !(rec.clear = rec.clear || []).includes(viewerId)) rec.clear.push(viewerId);
}
// The hero stands somewhere else now. An invisible hero that moves has to be found again; a hidden one that was spotted
// stays spotted. Answers whether anybody lost track.
function moved(rec, x, y) {
  if (rec.x === x && rec.y === y) return false;
  rec.x = x; rec.y = y;
  if (!rec.invisible || !rec.seen.length) return false;
  const keep = rec.seen.filter(id => (rec.clear || []).includes(id)), drop = rec.seen.filter(id => !keep.includes(id));
  rec.seen = keep; rec.lost = [...new Set([...rec.lost, ...drop])];
  return drop.length > 0;
}
// What the hider's own player is reminded of, in one line.
function reminder(rec) {
  if (!rec) return "";
  if (rec.hidden && rec.invisible) return "You are hidden and invisible. Attacking or casting a harmful spell gives you away.";
  if (rec.hidden) return "You are hidden. Attacking, casting a harmful spell or calling the others gives you away.";
  return "You are invisible. Others can still roll to tell where you are. Most invisibility ends when you attack.";
}
const badge = rec => (!rec ? "" : rec.hidden && rec.invisible ? "Hidden · Invisible" : rec.hidden ? "Hidden" : "Invisible");
// The buttons of a hero's card that belong under "Sneak".
const SNEAK_KEYS = ["trick:hide", "trick:unhide", "power:vanish", "power:camouflage", "power:empty-body", "power:shadows"];
const SNEAK_SPELLS = ["invisibility", "greater-invisibility", "mislead", "etherealness", "pass-without-trace"];
function groupOf(key, group) {
  const k = String(key);
  if (SNEAK_KEYS.includes(k)) return "sneak";
  const spell = /^(?:spell|cast|magic):([a-z0-9-]+)/.exec(k);
  return spell && SNEAK_SPELLS.includes(spell[1]) ? "sneak" : group;
}
// The question a hero is asked on reaching a way out with friends near: how to leave.
function exitOptions(preferred) {
  const pick = preferred === "quiet" ? "quiet" : "ask";
  return [{ key: "ask", label: "Ask the others to come", sub: "They choose to join or stay" }, { key: "quiet", label: "Go alone, quietly", sub: "Nobody is told" }, { key: "stay", label: "Stay here", sub: "" }]
    .map(o => (o.key === pick ? { ...o, pick: true } : o));
}

// Every way a hero goes out of sight that the table knows, by name. kind: "hidden" and "invisible" start the roll to notice;
// "bonus" changes the number to reach; "sense" lets a viewer notice without a roll.
const NOTICE = "d20 + Wisdom (Perception)";
const TRIGGERS = Object.freeze([
  { name: "Sneak (before a fight)", kind: "hidden", others: NOTICE + " against the Stealth roll", ends: "attacking, a harmful spell, Stop hiding, calling the others to come along" },
  { name: "Hide (in a fight, the action)", kind: "hidden", others: NOTICE + " against the Stealth roll", ends: "attacking, a monster's turn that finds them, Stop hiding, the end of the fight" },
  { name: "Hide as a quick extra (Cunning Action)", kind: "hidden", others: NOTICE + " against the Stealth roll", ends: "as Hide" },
  { name: "Vanish", kind: "hidden", others: NOTICE + " against 10 + Stealth bonus", ends: "as Hide" },
  { name: "Sneaking when a fight starts", kind: "hidden", others: "nothing new: the rolls already made stand", ends: "as Hide" },
  { name: "Invisibility (spell)", kind: "invisible", others: NOTICE + " against 10 + Stealth bonus (the Stealth roll when also hiding)", ends: "the hero's attack, lost concentration, the end of the fight" },
  { name: "Greater Invisibility (spell)", kind: "invisible", others: NOTICE + " against 10 + Stealth bonus", ends: "lost concentration, the end of the fight" },
  { name: "Mislead (spell)", kind: "invisible", others: NOTICE + " against 10 + Stealth bonus", ends: "the hero's attack, lost concentration, the end of the fight" },
  { name: "Etherealness (spell)", kind: "invisible", others: NOTICE + " against 10 + Stealth bonus", ends: "the end of the fight" },
  { name: "Empty Body", kind: "invisible", others: NOTICE + " against 10 + Stealth bonus", ends: "its ten rounds, the end of the fight" },
  { name: "One with Shadows", kind: "invisible", others: NOTICE + " against 10 + Stealth bonus", ends: "its ten rounds, the end of the fight" },
  { name: "The Invisible condition put on a hero's token by hand", kind: "invisible", others: NOTICE + " against 10 + Stealth bonus", ends: "taking the condition off" },
  { name: "Pass without Trace", kind: "bonus", others: "the number to reach is 10 higher", ends: "the end of the fight or lost concentration" },
  { name: "Camouflage (Hide in Plain Sight)", kind: "bonus", others: "the number to reach is 10 higher", ends: "the end of the fight" },
  { name: "Meld into Stone", kind: "bonus", others: "the number to reach is 20 higher", ends: "the end of the fight" },
  { name: "Disguise Self, Seeming, Fog Cloud", kind: "bonus", others: "the number to reach is 5 higher", ends: "the end of the fight" },
  { name: "Supreme Sneak, Reliable Talent", kind: "bonus", others: "a better Stealth roll", ends: "never" },
  { name: "True Seeing", kind: "sense", others: "no roll: sees hidden and invisible heroes as they are", ends: "a long rest" },
  { name: "See Invisibility", kind: "sense", others: "no roll: shows the hidden and invisible heroes within 60 feet when it is cast", ends: "the hero hiding or vanishing anew" },
  { name: "Spells that look for what is near (Detect Magic, Find Traps and the like)", kind: "sense", others: "no roll: a hidden hero in their reach is spotted, an invisible one is marked", ends: "the hero hiding anew or moving" },
  { name: "Blindsense", kind: "sense", others: "no roll within 10 feet", ends: "stepping farther away" },
  { name: "Feral Senses", kind: "sense", others: "no roll within 30 feet", ends: "stepping farther away" }
]);

module.exports = Object.freeze({ NOTICE_MS, SEARCH_FEET, TRIGGERS, SNEAK_KEYS, fresh, status, table, judged, settle, grant, moved, reminder, badge, groupOf, exitOptions });
