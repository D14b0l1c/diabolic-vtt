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
//             opening reward, always a Treat), the d20 and the effect it gives from the campaign's candy table. A rolled
//             candy is a held item (state "held", holder: the hero carrying it) that does nothing until it is used:
//             a Trick is crushed (state "used", crushedIn: the encounters begun so far) and joins the one shared Tricks
//             ledger, on every eligible monster of LATER encounters only (an encounter is a fight begun on an initiative
//             tracker, numbered by encounterBegins); a Treat is eaten (state "used", eater) and its effect goes to the eater.
//             A held candy can be handed to another hero. Candy of Restoration is never eaten: it is fed to a hero at 0 hit
//             points (the server checks the hit points and gives them back). A death clears the Treats that hero has eaten;
//             the candy the hero still holds stays with them, and the DM can hand it to a living hero.
//             (Owner approved recommendation, 2026-12-11: held candy is recoverable at death; Restoration is refused to a
//             hero above 0 hit points.)
//   fallen    the heroes whose death is confirmed, until they are brought back
//   finale    the end of the night: summoned (the Fifth Toll rang; the five summoning types are frozen), then
//             victory, midnight (the clock struck with too few types), defeat, or dawn (the villain still stood when the
//             twelfth final round ended)
//   dawn      after the toll, the final rounds completed (finale.dawn, 0 to 12): the mansion moves 30 minutes at the end of
//             each, from midnight to dawn at 6:00 AM. Counted from the summoning room's initiative (a round reached that
//             was not reached before) or stepped by the DM; the signals at 1, 2, 3, 4 and 5 AM and the last round are told once
//             (finale.signals). Midnight itself restores nothing.
//
// The campaign notes stay the rules; this keeps the state the DM rules on. Every refusal is an Error with words for the DM.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CampaignLedger = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const SUMMON = 5, ROUNDS = 10, DAWN = 12, MAX_ENTRIES = 200, MAX_LOG = 300;
  const STATUSES = Object.freeze(["bottled", "absorbed", "destroyed", "faded"]);
  const OUTCOMES = Object.freeze(["victory", "midnight", "defeat", "dawn"]);
  // completed final rounds -> what the mansion shows then (said once, in this order)
  const SIGNALS = Object.freeze({ 2: "The candles in the hall flicker.", 4: "The portraits on the walls tremble.", 6: "Voices echo through the mansion.",
    8: "The colour of the windows begins to change.", 10: "Dawn is approaching.", 11: "The final round begins: defeat the villain before dawn." });
  // the mansion's time after n completed final rounds: "12:00 AM" ... "6:00 AM"
  const dawnTime = n => { const m = 30 * Math.min(DAWN, Math.max(0, Number(n) || 0)), h = Math.floor(m / 60); return `${h === 0 ? 12 : h}:${String(m % 60).padStart(2, "0")} AM`; };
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
  // A game saved before candy was held kept every roll as applied at once: each such roll is migrated as used (a Treat eaten
  // by the hero who rolled it, a Trick crushed before any encounter, so it is on every encounter, as it was).
  function rolls(c) {
    if (!Array.isArray(c.candyLog)) c.candyLog = [];
    for (const r of c.candyLog) if (r && !r.state) {
      r.state = "used"; r.holder = null;
      if (r.kind === "trick") r.crushedIn = -1; else r.eater = r.heroId;
    }
    return c.candyLog;
  }
  // a saved game's campaign made current (the server runs it when a game is loaded or restored)
  function migrate(c) { if (Array.isArray(c.candyLog)) rolls(c); return c; }
  const isRestore = r => !!(r && r.restore);
  // the Treats a hero has eaten and still has (a Treat lost at death no longer counts; Restoration is spent, not kept)
  function treats(c, heroId) { return rolls(c).filter(r => r.kind === "treat" && r.state === "used" && r.eater === heroId && !r.lost && !isRestore(r)); }
  function candy(c, heroId) { return treats(c, heroId).length; }
  // what a hero carries and has not used: the hero's candy inventory, in the order rolled
  function inventory(c, heroId) { return rolls(c).filter(r => r.state === "held" && r.holder === heroId); }
  // signed totals by what they change: { str: 2, ac: 1, ... }
  function totals(list) { const t = {}; for (const r of list) if (r.stat) t[r.stat] = (t[r.stat] || 0) + r.delta; return t; }
  function treatTotals(c, heroId) { return totals(treats(c, heroId)); }
  // the crushed Tricks; with an encounter number, only those crushed before that encounter began (the ones on its monsters)
  function crushed(c, encounter) {
    return rolls(c).filter(r => r.kind === "trick" && r.state === "used" && (encounter == null || (Number(r.crushedIn) || 0) < encounter));
  }
  function trickTotals(c, encounter) { return totals(crushed(c, encounter)); }
  // A fight begins on an initiative tracker: the next encounter number. Tricks crushed from now on wait for the one after.
  function encounterBegins(c) { c.encounters = (Number(c.encounters) || 0) + 1; return c.encounters; }
  // Crushed Tricks not on the monsters of a fight still running (encounters: the numbers of the running fights; a fight with
  // no number began before encounters were counted and counts as 0)
  function tricksWaiting(c, encounters) {
    const running = (encounters || []).map(n => Number.isInteger(n) ? n : 0);
    if (!running.length) return [];
    const first = Math.min(...running);
    return crushed(c).filter(r => (Number(r.crushedIn) || 0) >= first);
  }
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
    const name = text(row.name, 60), restore = kind === "treat" && (row.restore === true || (!row.stat && /restoration/i.test(name)));
    const entry = { id, heroId, source: text(source, 40) || "roll", ...(d4 != null ? { d4 } : {}), d20, ...(row.stat === "random" ? { d6 } : {}),
      kind, name, stat, delta: Number(row.delta) || 0, ...(restore ? { restore: true } : {}), at, state: "held", holder: heroId };
    const log = rolls(c); log.push(entry);
    // the oldest rolls make room, never a candy still held
    for (let i = 0; log.length > MAX_LOG && i < log.length;) if (log[i].state === "held") i++; else log.splice(i, 1);
    return entry;
  }

  // the held candy one hero may act on now
  function heldBy(c, id, heroId, heroes) {
    open(c);
    if (!(heroes || []).includes(heroId)) fail("Pick one of the heroes.");
    const r = rolls(c).find(x => x.id === id);
    if (!r) fail("That candy is not in the ledger.");
    if (r.state !== "held") fail(`${r.name} has already been ${r.kind === "trick" ? "crushed" : "eaten"}.`);
    if (r.holder !== heroId) fail(`${r.name} is not in that hero's inventory.`);
    return r;
  }
  // A hero uses a held candy: a Trick is crushed (no target; on the monsters of later encounters only), a Treat is eaten
  // (its effect goes to the eater). Candy of Restoration is fed to a hero at 0 hit points instead (feedRestoration).
  function useCandy(c, id, { heroId }, { at, heroes }) {
    const r = heldBy(c, id, heroId, heroes);
    if (c.fallen && c.fallen[heroId]) fail("That hero is dead.");
    if (isRestore(r)) fail("Candy of Restoration works only on a hero at 0 hit points: feed it to a downed hero within 5 feet.");
    r.state = "used"; r.usedAt = at; r.holder = null; r.onSheet = true; // the game counts it (candy-effects.js); not so for candy used before it did
    if (r.kind === "trick") { r.crushedBy = heroId; r.crushedIn = Number(c.encounters) || 0; }
    else r.eater = heroId;
    return r;
  }
  // A held candy handed to another living hero. The giver is alive, unless the DM hands on what a dead hero carried (dm).
  function giveCandy(c, id, { heroId, to }, { heroes, dm }) {
    const r = heldBy(c, id, heroId, heroes);
    if (c.fallen && c.fallen[heroId] && !dm) fail("That hero is dead.");
    if (!(heroes || []).includes(to)) fail("Pick the hero who takes it.");
    if (to === heroId) fail("That hero already holds it.");
    if (c.fallen && c.fallen[to]) fail("A dead hero cannot take candy.");
    r.holder = to;
    return r;
  }
  // Candy of Restoration fed to a downed hero (the server has checked the hit points are 0): spent, the hero is restored.
  function feedRestoration(c, id, { heroId, to }, { at, heroes }) {
    const r = heldBy(c, id, heroId, heroes);
    if (c.fallen && c.fallen[heroId]) fail("That hero is dead.");
    if (!isRestore(r)) fail("Only Candy of Restoration is fed to a downed hero.");
    if (!(heroes || []).includes(to)) fail("Pick the downed hero.");
    if (c.fallen && c.fallen[to]) fail("That hero is dead: Restoration works on a hero at 0 hit points, not on the dead.");
    r.state = "used"; r.usedAt = at; r.holder = null; r.eater = to; r.fedBy = heroId;
    return r;
  }

  // Confirmed death: the Treats the hero has eaten and its absorbed powers are gone; bottles and the candy it still holds stay
  // (the DM hands them on).
  function fall(c, heroId, { at, heroes, id }) {
    open(c);
    if (!(heroes || []).includes(heroId)) fail("Pick one of the heroes.");
    if (c.fallen && c.fallen[heroId]) fail("That hero is already recorded as dead.");
    const lost = { candy: candy(c, heroId), powers: absorbedTypes(c, heroId), held: inventory(c, heroId).length };
    for (const r of treats(c, heroId)) r.lost = true;
    for (const e of essences(c)) if (e.status === "absorbed" && e.holder === heroId) e.status = "faded";
    (c.fallen = c.fallen || {})[heroId] = { at };
    sync(c);
    return lost;
  }

  // Brought back. Alistair's price is one filled bottle (any type, a spare included), and only before the summoning;
  // revival by ordinary magic names no bottle. Lost candy and powers do not come back; candy still held is usable again.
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

  // The dawn countdown after the toll. round: the summoning room's initiative has reached this round, so round - 1 final
  // rounds are complete (never fewer than already counted: a reset tracker, Previous then Next or a reroll count nothing
  // twice). step: the DM's correction, +1 or -1. While the villain is down the countdown stands still. Answers what changed:
  // { done, signals: [completed rounds whose signal is told now], dawn: true when the twelfth round ended the night }.
  function dawnAdvance(c, { round, step, villainDown, at }) {
    const f = c.finale;
    if (!f || f.stage !== "summoned") { if (step !== undefined) fail(over(c) ? "The night is over." : "The dawn countdown starts with the Fifth Toll."); return null; }
    const was = Number(f.dawn) || 0;
    let done = was;
    if (step !== undefined) {
      if (step !== 1 && step !== -1) fail("Step the countdown by one round.");
      if (villainDown) fail("The villain is down: confirm the victory.");
      if (step < 0 && was <= 0) fail("No final round has been completed yet.");
      done = was + step;
    } else if (!villainDown && Number.isInteger(round)) done = Math.max(was, Math.min(DAWN, round - 1));
    done = Math.min(DAWN, Math.max(0, done));
    if (done === was) return { done, signals: [], dawn: false };
    f.dawn = done;
    const told = Array.isArray(f.signals) ? f.signals : (f.signals = []), signals = [];
    for (const r of Object.keys(SIGNALS).map(Number)) if (r <= done && !told.includes(r)) { told.push(r); signals.push(r); }
    const dawn = done >= DAWN;
    if (dawn) { c.finale = { ...f, stage: "dawn", endedAt: at }; sync(c); }
    return { done, signals, dawn };
  }
  function dawnView(c) {
    const f = c.finale;
    if (!f || !f.types || !["summoned", "dawn"].includes(f.stage)) return null;
    const done = Number(f.dawn) || 0;
    return { done, of: DAWN, time: dawnTime(done), left: DAWN - done };
  }

  // How the night ends, confirmed by the DM: victory once the villain is down; midnight when the clock has struck with
  // fewer than five types and nothing was summoned; defeat in the final fight, or when every hero is dead.
  function finish(c, outcome, { at, villainDown, allFallen }) {
    open(c);
    if (!OUTCOMES.includes(outcome)) fail("Unknown ending.");
    if (outcome === "dawn") fail("Dawn comes by itself when the twelfth final round ends.");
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

  // { name: how many } of a list of candy rolls
  // A hero uses a bottle: the Essence goes into the hero, who has its power from then on, and the bottle is gone (it no
  // longer counts as bottled). The bottle is the hero's own or carried by nobody; a hero has each type once.
  // What stands in the way of that use, for the bottle e and the hero: { no: why it is refused } or { last: true } (the
  // party's only bottle of its kind: the player is warned first) or {}. A hero takes one Essence into itself, no more; in the
  // night's last two rounds the only bottle of a kind is kept for the summoning.
  function useLimits(c, e, heroId) {
    if (absorbedTypes(c, heroId).includes(e.type)) return { no: "Your hero already has this power. Store it instead." };
    if (absorbedTypes(c, heroId).length) return { no: "Your hero already holds the power of one Essence, and a hero can hold only one. Store this bottle for the party." };
    const last = essences(c).filter(x => x.status === "bottled" && x.type === e.type).length === 1;
    if (last && (Number(c.round) || 0) >= ROUNDS - 1 && !summoned(c)) return { no: "Midnight is near, and this is the party's only bottle of its kind. It is kept for the summoning." };
    return last ? { last: true } : {};
  }
  function absorbBottle(c, id, { heroId }, { heroes }) {
    open(c);
    const e = essences(c).find(x => x.id === id);
    if (!e || e.status !== "bottled") fail("That bottle is gone.");
    if (!(heroes || []).includes(heroId)) fail("Pick one of the heroes.");
    if (e.holder && e.holder !== heroId) fail("Another hero carries that bottle.");
    if (c.fallen && c.fallen[heroId]) fail("That hero is dead.");
    const limit = useLimits(c, e, heroId); if (limit.no) fail(limit.no);
    e.status = "absorbed"; e.holder = heroId; sync(c);
    return e;
  }
  function names(list) { const n = {}; for (const r of list) n[r.name] = (n[r.name] || 0) + 1; return n; }
  // Every Essence the party was awarded, in the order earned: what every player may know of it (its type, what became of
  // it, who carries or absorbed it). Never its powers: the server adds a hero's own buff for the player of that hero.
  function found(c) { return essences(c).map(e => ({ id: e.id, type: e.type, status: e.status, holder: e.holder, at: e.at || 0 })); }
  // The latest candy rolls, as everyone heard them in chat: for the card shown on every screen when one is rolled.
  // gone: its hero no longer holds it (used, or given to another hero), so its card offers nothing to press.
  function recentCandy(c, n = 40) {
    return rolls(c).slice(-n).map(r => ({ id: r.id, heroId: r.heroId, source: r.source, kind: r.kind, name: r.name, stat: r.stat, delta: r.delta,
      ...(r.d4 != null ? { d4: r.d4 } : {}), d20: r.d20, ...(r.d6 != null ? { d6: r.d6 } : {}),
      ...(r.restore ? { restore: true } : {}), ...(r.state !== "held" || r.holder !== r.heroId ? { gone: true } : {}), at: r.at || 0 }));
  }

  // What a player's screen is told: the ending's stage, and for each hero the player plays its candy, absorbed powers and
  // the bottles it carries. Never trust, the other heroes' powers or the summoning types before the toll is announced.
  // A held candy as its holder's player sees it.
  const heldView = r => ({ id: r.id, kind: r.kind, name: r.name, stat: r.stat, delta: r.delta, ...(r.restore ? { restore: true } : {}), at: r.at || 0 });
  function playerView(c, heroIds, { encounters } = {}) {
    const mine = {};
    for (const id of heroIds) mine[id] = {
      candy: candy(c, id), treats: treatTotals(c, id), absorbed: absorbedTypes(c, id),
      bottles: essences(c).filter(e => e.status === "bottled" && e.holder === id).map(e => e.type).sort(),
      treatNames: names(treats(c, id)), held: inventory(c, id).map(heldView),
      ...(c.fallen && c.fallen[id] ? { fallen: true } : {})
    };
    const tricks = trickTotals(c), dawn = dawnView(c), waiting = names(tricksWaiting(c, encounters));
    return { ...(Object.keys(tricks).length ? { tricks } : {}), trickNames: names(crushed(c)), ...(Object.keys(waiting).length ? { tricksWaiting: waiting } : {}),
      ...(c.finale ? { finale: { stage: c.finale.stage, at: c.finale.at, ...(c.finale.types ? { types: c.finale.types } : {}), ...(dawn ? { dawn } : {}) } } : {}),
      heroes: mine, found: found(c), recentCandy: recentCandy(c) };
  }

  return Object.freeze({ SUMMON, ROUNDS, DAWN, SIGNALS, STATUSES, OUTCOMES, dawnTime, dawnAdvance, dawnView, found, recentCandy, bottledTypes, absorbedTypes, candy, treats, inventory, treatTotals, trickTotals, tricksWaiting, encounterBegins, summoned, over, sync, addEssence, changeEssence, absorbBottle, useLimits, candyRoll, useCandy, migrate, giveCandy, feedRestoration, fall, revive, toll, finish, playerView });
});
