"use strict";
// Diabolic VTT - the campaign ledger: what a night of the campaign must not lose track of, kept on the campaign object
// (state.campaign) and changed only through these functions. Pure: no server, no DOM; the server checks who may act.
//
//   essences  one entry per Essence the party earned: its type, who holds it and what became of it.
//             bottled   a filled vial; it counts towards the summoning while it exists, whoever carries it
//             absorbed  a hero took the power into themself; it never becomes a bottle again
//             destroyed a vial that was smashed or sacrificed; kept in the record, never used again
//             faded     an absorbed power that ended (the hero died, or the villain fell)
//   candy     every Trick-or-Treat roll: hero, where it came from, the d4 (odd: Trick, even: Treat; none for the hidden
//             opening reward, always a Treat), the d20 and the effect it gives from the campaign's candy table. Treats are
//             the hero's own; Tricks are one shared ledger against every later monster. A death clears that hero's Treats.
//   fallen    the heroes whose death is confirmed, until they are brought back
//   finale    the end of the night: summoned (the Fifth Toll rang; the five summoning types are frozen), then
//             victory, midnight (the clock struck with too few types) or defeat
//
// The campaign notes stay the rules; this keeps the state the DM rules on. Every refusal is an Error with words for the DM.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CampaignLedger = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const SUMMON = 5, ROUNDS = 10, MAX_ENTRIES = 200, MAX_LOG = 300;
  const STATUSES = Object.freeze(["bottled", "absorbed", "destroyed", "faded"]);
  const OUTCOMES = Object.freeze(["victory", "midnight", "defeat"]);
  const text = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n) : "";
  const fail = m => { throw new Error(m); };

  // A game saved before the ledger has only the tracker's list of bottled types: each becomes one bottle nobody holds yet.
  function essences(c) {
    if (Array.isArray(c.essenceLedger)) return c.essenceLedger;
    const before = Array.isArray(c.essences) ? [...new Set(c.essences.map(t => text(t, 40)).filter(Boolean))] : [];
    return (c.essenceLedger = before.map((type, i) => ({ id: "earlier-" + (i + 1), type, status: "bottled", holder: null, at: 0 })));
  }
  // the distinct types among the filled vials that exist now, whoever holds them (the summoning count; it can go down)
  function bottledTypes(c) { return [...new Set(essences(c).filter(e => e.status === "bottled").map(e => e.type))].sort(); }
  // the distinct types one hero has absorbed and still has (the hero's corruption count)
  function absorbedTypes(c, heroId) { return [...new Set(essences(c).filter(e => e.status === "absorbed" && e.holder === heroId).map(e => e.type))].sort(); }
  const rolls = c => Array.isArray(c.candyLog) ? c.candyLog : (c.candyLog = []);
  // the hero's Treats still in force (a Treat lost at death no longer counts)
  function treats(c, heroId) { return rolls(c).filter(r => r.kind === "treat" && r.heroId === heroId && !r.lost); }
  function candy(c, heroId) { return treats(c, heroId).length; }
  // signed totals by what they change: { str: 2, ac: 1, ... }
  function totals(list) { const t = {}; for (const r of list) if (r.stat) t[r.stat] = (t[r.stat] || 0) + r.delta; return t; }
  function treatTotals(c, heroId) { return totals(treats(c, heroId)); }
  function trickTotals(c) { return totals(rolls(c).filter(r => r.kind === "trick")); }
  const summoned = c => !!(c.finale && c.finale.types);
  const over = c => !!(c.finale && OUTCOMES.includes(c.finale.stage));
  const open = c => { if (over(c)) fail("The night is over. Reset the campaign to play again."); };

  // The tracker's list of unique bottled types follows the ledger, and the highest count reached never goes down
  // (clues and milestone levels are awarded once).
  function sync(c) {
    const now = bottledTypes(c);
    c.essences = now;
    c.essenceHigh = Math.min(SUMMON, Math.max(Number(c.essenceHigh) || 0, now.length));
    return c;
  }

  // A new Essence: bottled (holder optional, a hero carries it) or absorbed by a hero who does not have that type yet.
  function addEssence(c, { type, status, holder }, { id, at, types, heroes }) {
    open(c);
    const t = text(type, 40);
    if (!t || (Array.isArray(types) && !types.includes(t))) fail("Pick an Essence type of this campaign.");
    if (!["bottled", "absorbed"].includes(status)) fail("A new Essence is bottled or absorbed.");
    if (holder != null && !(heroes || []).includes(holder)) fail("Pick one of the heroes.");
    if (status === "absorbed" && holder == null) fail("Say which hero absorbed it.");
    if (status === "absorbed" && absorbedTypes(c, holder).includes(t)) fail("That hero has already absorbed this type. Choose another collector, or bottle it.");
    if (holder != null && c.fallen && c.fallen[holder]) fail("That hero is dead.");
    if (essences(c).length >= MAX_ENTRIES) fail("The ledger is full.");
    const e = { id, type: t, status, holder: holder ?? null, at };
    essences(c).push(e); sync(c);
    return e;
  }

  // A bottle is handed to another hero (or set down: holder null), smashed or sacrificed (destroyed). An absorbed power can
  // only fade; nothing comes back once it is destroyed or faded.
  function changeEssence(c, id, { status, holder }, { heroes }) {
    open(c);
    const e = essences(c).find(x => x.id === id);
    if (!e) fail("That Essence is not in the ledger.");
    if (holder !== undefined) {
      if (e.status !== "bottled") fail("Only a bottle can change hands.");
      if (holder !== null && !(heroes || []).includes(holder)) fail("Pick one of the heroes.");
      if (holder !== null && c.fallen && c.fallen[holder]) fail("That hero is dead.");
      e.holder = holder;
    }
    if (status !== undefined && status !== e.status) {
      const allowed = { bottled: ["destroyed"], absorbed: ["faded"] }[e.status] || [];
      if (!allowed.includes(status)) fail(`A ${e.status} Essence cannot become ${status}.`);
      e.status = status;
    }
    sync(c);
    return e;
  }

  // One Trick-or-Treat roll, resolved on the campaign's candy table: { treats: [{ lo, hi, name, stat, delta }], tricks: [...] }.
  // A d4 of 1 or 3 is a Trick, 2 or 4 a Treat; no d4 (the hidden opening reward) is a Treat. A row with stat "random" (Rotten
  // Trick) takes the d6: 1 STR, 2 DEX, 3 CON, 4 INT, 5 WIS, 6 CHA, recorded once.
  const D6 = ["str", "dex", "con", "int", "wis", "cha"];
  function candyRoll(c, { heroId, d4, d20, d6, source }, { id, at, heroes, table }) {
    open(c);
    if (!(heroes || []).includes(heroId)) fail("Pick one of the heroes.");
    if (c.fallen && c.fallen[heroId]) fail("That hero is dead.");
    const die = (v, n) => Number.isInteger(v) && v >= 1 && v <= n;
    if (d4 != null && !die(d4, 4)) fail("A d4 roll is 1 to 4.");
    if (!die(d20, 20)) fail("A d20 roll is 1 to 20.");
    const kind = d4 != null && d4 % 2 === 1 ? "trick" : "treat";
    const row = ((table && table[kind + "s"]) || []).find(r => d20 >= r.lo && d20 <= r.hi);
    if (!row) fail("The campaign has no candy table for this roll.");
    let stat = row.stat || null;
    if (stat === "random") { if (!die(d6, 6)) fail("Rotten Trick: roll a d6 for the ability."); stat = D6[d6 - 1]; }
    const entry = { id, heroId, source: text(source, 40) || "roll", ...(d4 != null ? { d4 } : {}), d20, ...(row.stat === "random" ? { d6 } : {}),
      kind, name: text(row.name, 60), stat, delta: Number(row.delta) || 0, at };
    const log = rolls(c); log.push(entry); if (log.length > MAX_LOG) log.splice(0, log.length - MAX_LOG);
    return entry;
  }

  // Confirmed death: the hero's candy and absorbed powers are gone; bottles stay (the DM hands them on).
  function fall(c, heroId, { at, heroes, id }) {
    open(c);
    if (!(heroes || []).includes(heroId)) fail("Pick one of the heroes.");
    if (c.fallen && c.fallen[heroId]) fail("That hero is already recorded as dead.");
    const lost = { candy: candy(c, heroId), powers: absorbedTypes(c, heroId) };
    for (const r of treats(c, heroId)) r.lost = true;
    for (const e of essences(c)) if (e.status === "absorbed" && e.holder === heroId) e.status = "faded";
    (c.fallen = c.fallen || {})[heroId] = { at };
    sync(c);
    return lost;
  }

  // Brought back. Alistair's price is one filled bottle (any type, a spare included), and only before the summoning;
  // revival by ordinary magic names no bottle. Lost candy and powers do not come back.
  function revive(c, heroId, { bottleId }) {
    open(c);
    if (!(c.fallen && c.fallen[heroId])) fail("That hero is not recorded as dead.");
    let bottle = null;
    if (bottleId != null) {
      if (summoned(c)) fail("No bottle can be sacrificed once the villain is summoned.");
      bottle = essences(c).find(x => x.id === bottleId);
      if (!bottle || bottle.status !== "bottled") fail("Pick a filled bottle to sacrifice.");
      bottle.status = "destroyed";
    }
    delete c.fallen[heroId];
    sync(c);
    return { bottle };
  }

  // The Fifth Toll: exactly five distinct bottled types, chosen by the party when there are more. They are frozen for the
  // final fight; the bottles stay with the heroes. The clock reads midnight; the monster level and trust are kept as they are.
  function toll(c, { types }, { at, level }) {
    open(c);
    if (summoned(c)) fail("The Fifth Toll has already rung.");
    const have = bottledTypes(c);
    if (have.length < SUMMON) fail(`The summoning needs ${SUMMON} different bottled Essences; the party has ${have.length}.`);
    let pick = Array.isArray(types) && types.length ? [...new Set(types.map(t => text(t, 40)))] : have.length === SUMMON ? have : null;
    if (!pick) fail(`The party has ${have.length} types bottled: choose the five for the summoning.`);
    if (pick.length !== SUMMON || pick.some(t => !have.includes(t))) fail(`Choose exactly ${SUMMON} different types that are bottled now.`);
    c.finale = { stage: "summoned", types: pick.sort(), at, trust: Number(c.trust) || 0, level };
    c.round = ROUNDS;
    return c.finale;
  }

  // How the night ends, confirmed by the DM: victory once the villain is down; midnight when the clock has struck with
  // fewer than five types and nothing was summoned; defeat in the final fight, or when every hero is dead.
  function finish(c, outcome, { at, villainDown, allFallen }) {
    open(c);
    if (!OUTCOMES.includes(outcome)) fail("Unknown ending.");
    if (outcome === "victory" && !(summoned(c) && villainDown)) fail("Victory comes when the summoned villain is down.");
    if (outcome === "midnight" && (summoned(c) || (Number(c.round) || 0) < ROUNDS)) fail("The midnight failure comes when the clock strikes midnight with no summoning.");
    if (outcome === "midnight" && bottledTypes(c).length >= SUMMON) fail("The party has five types: ring the Fifth Toll instead.");
    if (outcome === "defeat" && !(summoned(c) || allFallen)) fail("Defeat comes in the final fight, or when every hero is dead.");
    if (outcome === "victory") for (const e of essences(c)) if (e.status === "absorbed") e.status = "faded";
    c.finale = { ...(c.finale || {}), stage: outcome, endedAt: at };
    if (outcome === "midnight") c.round = ROUNDS;
    sync(c);
    return c.finale;
  }

  // What a player's screen is told: the ending's stage, and for each hero the player plays its candy, absorbed powers and
  // the bottles it carries. Never trust, the other heroes' powers or the summoning types before the toll is announced.
  function playerView(c, heroIds) {
    const mine = {};
    for (const id of heroIds) mine[id] = {
      candy: candy(c, id), treats: treatTotals(c, id), absorbed: absorbedTypes(c, id),
      bottles: essences(c).filter(e => e.status === "bottled" && e.holder === id).map(e => e.type).sort(),
      ...(c.fallen && c.fallen[id] ? { fallen: true } : {})
    };
    const tricks = trickTotals(c);
    return { ...(Object.keys(tricks).length ? { tricks } : {}), ...(c.finale ? { finale: { stage: c.finale.stage, at: c.finale.at, ...(c.finale.types ? { types: c.finale.types } : {}) } } : {}), heroes: mine };
  }

  return Object.freeze({ SUMMON, ROUNDS, STATUSES, OUTCOMES, bottledTypes, absorbedTypes, candy, treats, treatTotals, trickTotals, summoned, over, sync, addEssence, changeEssence, candyRoll, fall, revive, toll, finish, playerView });
});
