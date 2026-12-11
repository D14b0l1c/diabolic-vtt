"use strict";
// Diabolic VTT - a lair's counterplay checklist for the DM: the steps the heroes complete one at a time to blunt the lair's
// monsters (three furnace seals, three circuit switches, three jars and then the pot...). The campaign defines the steps in
// content/counterplay.json; this keeps which are done for the lair's current visit. It applies no rule: what completing the
// counterplay does is shown to the DM from the campaign's own words, and the DM applies it. Pure: no server, no DOM.
//
//   content/counterplay.json  { version: 1, lairs: { "<room name>": { title, steps: [{ id, label, after?: [ids], round?: true }],
//                                 complete?: [[ids], ...], counted?: [ids], noun?, done? } } }
//     after     the steps that must be done before this one can be ticked (the bridle after the three plaques)
//     round     a step that holds for one round of the room's fight only (one Ghoul distracted this round)
//     complete  each list is one way to complete the counterplay (all three threads, or the music box); none: never complete
//     counted   the steps counted in "n of m" (the first way to complete it, or else every step that is not a round step)
//     done      what completing it does, in the campaign's words, shown to the DM
//   stored (state.counterplay[room])  { visit, steps: { id: true | round } }: kept for one visit; a new visit starts fresh.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.LairCounterplay = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const ID = /^[a-z0-9][a-z0-9-]{0,39}$/, text = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n) : "";
  const fail = m => { throw new Error(m); };

  // The campaign's definitions, checked; a lair that does not hold together is left out (the rest still work).
  function definitions(raw) {
    const out = {};
    if (!raw || raw.version !== 1 || !raw.lairs || typeof raw.lairs !== "object") return out;
    for (const [room, d] of Object.entries(raw.lairs)) {
      if (!d || !Array.isArray(d.steps) || !d.steps.length || d.steps.length > 12) continue;
      const steps = d.steps.map(s => ({ id: s && ID.test(s.id) ? s.id : "", label: text(s && s.label, 80), ...(s && s.round === true ? { round: true } : {}),
        after: Array.isArray(s && s.after) ? s.after.filter(x => typeof x === "string") : [] }));
      const ids = steps.map(s => s.id);
      if (steps.some(s => !s.id || !s.label || s.after.some(a => !ids.includes(a) || a === s.id)) || new Set(ids).size !== ids.length) continue;
      const complete = (Array.isArray(d.complete) ? d.complete : []).filter(w => Array.isArray(w) && w.length && w.every(x => ids.includes(x)));
      const counted = Array.isArray(d.counted) && d.counted.every(x => ids.includes(x)) ? d.counted : complete.length ? complete[0] : steps.filter(s => !s.round).map(s => s.id);
      out[text(room, 120)] = { title: text(d.title, 80) || "Counterplay", steps, complete, counted, noun: text(d.noun, 30) || "done", done: text(d.done, 600) };
    }
    return out;
  }

  // the steps done now: a round step only in the round it was ticked
  function doneNow(def, stored, { visit, round }) {
    const st = stored && stored.visit === visit && stored.steps ? stored.steps : {}, out = {};
    for (const s of def.steps) out[s.id] = s.round ? Number.isInteger(round) && st[s.id] === round : st[s.id] === true;
    return out;
  }

  // What the DM's box shows.
  function view(def, stored, ctx) {
    const d = doneNow(def, stored, ctx), complete = def.complete.some(w => w.every(id => d[id]));
    return { title: def.title, noun: def.noun, complete, done: def.done, count: def.counted.filter(id => d[id]).length, of: def.counted.length,
      steps: def.steps.map(s => ({ id: s.id, label: s.label, done: d[s.id], locked: !d[s.id] && s.after.some(a => !d[a]), ...(s.round ? { round: true } : {}) })) };
  }

  // The DM ticks a step on or off; answers the stored state to keep. A step waits for its "after" steps; a round step needs
  // a fight under way in the room.
  function set(def, stored, id, on, { visit, round }) {
    const s = def.steps.find(x => x.id === id);
    if (!s) fail("That step is not in this lair's counterplay.");
    const st = stored && stored.visit === visit && stored.steps ? { ...stored.steps } : {};
    if (on) {
      const d = doneNow(def, { visit, steps: st }, { visit, round });
      if (s.after.some(a => !d[a])) fail("Complete " + s.after.filter(a => !d[a]).map(a => def.steps.find(x => x.id === a).label).join(", ") + " first.");
      if (s.round && !Number.isInteger(round)) fail("That step holds for one round: start the fight first.");
      st[id] = s.round ? round : true;
    } else delete st[id];
    return { visit, steps: st };
  }

  return Object.freeze({ definitions, view, set });
});
