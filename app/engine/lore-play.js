"use strict";
// Diabolic VTT - lore boosts at the table (engine/lore-boosts.js holds the rules): the campaign's content/lore-boosts.json
// read from the disk, the study roll, what a boost writes on the hero's sheet, the buttons of the hero's card and what each
// screen is told. The table's own functions are handed in (api), as for engine/play-powers.js.
//   api: state(), read(rel), roll, d20Plus, chat, bonus(sh, ability, skill), trained(sh, skill), mode(sh, ability, skill),
//        grow(sh, raw), hasBook(sh, title), inFight(sh), mine(a, who, sh), refusal, spell(id), hasOutcome(id), uses(sh, key, max),
//        warn(text)
// A hero's record is sheet.lore. The actions (a player for its own hero, the DM for anyone):
//   loreStudy { heroId, book }                       the next stage of a book the hero has in hand
//   loreChoose { heroId, book, stage, index, value } a choice that waits (which ability, which skill)
//   loreReady { heroId, book, off?, swap? }          a book is made ready or put away (swap: the ready book that makes room)
//   loreSet { heroId, book, stage }                  the DM alone: the stages a hero has of a book, set by hand
const Lore = require("./lore-boosts.js");

function create(api) {
  const S = () => api.state();
  let cache = { at: 0, key: "", data: null };
  // the campaign's file, read again after a moment; a file that cannot be used is said once and leaves the campaign without
  function data() {
    const now = Date.now(), key = api.root();
    if (cache.key === key && now - cache.at < 3000) return cache.data;
    let found = null;
    try {
      const text = api.read("content/lore-boosts.json");
      if (text) { const got = Lore.load(JSON.parse(text)); found = got.data; if (cache.key !== key || !cache.said) for (const p of got.problems) api.warn("content/lore-boosts.json: " + p); }
    } catch (e) { if (cache.key !== key || !cache.said) api.warn("content/lore-boosts.json was not used: " + e.message); }
    cache = { at: now, key, data: found, said: true };
    return found;
  }
  const level = sh => (Number.isInteger(sh.level) ? Math.min(20, Math.max(1, sh.level)) : 1);
  const hero = sh => ({ level: level(sh), score: a => Number((sh.abil || {})[a]) || 10, trained: s => api.trained(sh, s), bonus: s => api.bonus(sh, Lore.SKILLS[s], s) });
  const touch = sh => { sh.rev = (sh.rev || 0) + 1; };
  const mod = n => Math.floor(((Number(n) || 10) - 10) / 2);
  // the modifier knowledge magic is cast with: the best of Intelligence, Wisdom and Charisma
  const castMod = sh => Math.max(...["int", "wis", "cha"].map(k => mod((sh.abil || {})[k])));
  const prof = sh => 2 + Math.floor((level(sh) - 1) / 4);

  // what a boost writes on the sheet: a skill the hero is trained in from now on, or one more point of an ability
  function write(sh, w, book) {
    const built = sh.build != null && typeof sh.build === "object", raw = JSON.parse(JSON.stringify(sh));
    if (built) {
      const features = Array.isArray(raw.build.features) ? raw.build.features : [], n = features.filter(f => f && typeof f.id === "string" && f.id.startsWith("lore-")).length + 1;
      const made = w.kind === "skill" ? { id: "lore-" + n + "-skill", name: "Lore: " + w.skill, note: "From " + book.book, proficiencies: { skills: [w.skill] } }
        : { id: "lore-" + n + "-" + w.ability, name: "Lore: +1 " + Lore.ABIL_NAMES[w.ability], note: "From " + book.book, abilityBonus: { [w.ability]: 1 } };
      raw.build.features = [...features, { ...made, added: true, source: "added" }];
    } else if (w.kind === "skill") raw.skills = { ...(raw.skills || {}), [w.skill]: Math.max(1, Number((raw.skills || {})[w.skill]) || 0) };
    else {
      const next = Math.min(30, (Number((raw.abil || {})[w.ability]) || 10) + 1);
      raw.abil = { ...(raw.abil || {}), [w.ability]: next };
      raw.lore = { ...raw.lore, wrote: { ...((raw.lore || {}).wrote || {}), [w.ability]: next } };
    }
    api.grow(sh, raw);
    return w.kind === "skill" ? `${sh.name} now knows ${w.skill} well.` : `${sh.name} gains +1 ${Lore.ABIL_NAMES[w.ability]}.`;
  }
  // the choices of a book that need no player are made, and written
  function settle(sh, d, book) {
    const r = Lore.settle(d, sh.lore, book.id, hero(sh)), said = [];
    sh.lore = r.lore; touch(sh);
    for (const w of r.writes) { try { said.push(write(sh, w, book)); } catch (e) { api.warn("lore boost: " + (w.skill || w.ability) + " was not written on " + sh.name + ": " + e.message); } }
    if (r.instead && d.instead) said.push(`A limit was reached, so ${sh.name} gets ${d.instead.name} instead. ${d.instead.words}`);
    return said;
  }
  const say = text => api.chat({ sys: true, text });

  function act(a, { dm, who }) {
    const d = data();
    if (!d) throw new Error("This campaign has no lore boosts.");
    const sh = S().sheets.find(x => x.id === a.heroId && !x.role);
    if (!sh) throw new Error("Pick one of the heroes.");
    if (!dm && !api.mine(a, who, sh)) throw api.refusal(403, "NOT_YOUR_CHARACTER", "You can only study with your own hero.");
    const book = Lore.bookOf(d, a.book) || Lore.byTitle(d, a.book);
    if (!book) throw new Error("That book has nothing to study.");
    if (a.type === "loreSet") {
      if (!dm) throw api.refusal(403, "DM_REQUIRED", "Only the DM can set a hero's stages by hand.");
      const all = Lore.recordOf(sh.lore), to = Math.min(book.stages.length, Math.max(0, Math.round(Number(a.stage)) || 0)), rec = all.books[book.id] || { stage: 0 };
      if (to < rec.stage) { // taken back: the record only; what was written on the sheet is the DM's to change there
        // (what a stage already became stays on record, so giving the stage again gives nothing twice)
        rec.stage = to; rec.owed = (rec.owed || []).filter(o => o.s < to); if (!rec.owed.length) delete rec.owed; delete rec.missed; delete rec.wait;
        if (to === 0 && !(rec.got || []).length) delete all.books[book.id]; else all.books[book.id] = rec;
        all.ready = all.ready.filter(k => all.books[k] && all.books[k].stage > 0);
        sh.lore = Lore.clean(all); if (!sh.lore) delete sh.lore; touch(sh);
      } else for (let n = rec.stage; n < to; n++) { sh.lore = Lore.resolve(d, sh.lore, book.id, { passed: true, level: level(sh) }).lore; settle(sh, d, book); }
      say(`📖 The DM sets ${sh.name}'s lore of ${book.book}: ${to} of ${book.stages.length}.`);
      return {};
    }
    if (!dm && Number.isFinite(sh.hpMax) && Number(sh.hp) <= 0) return { message: `${sh.name} is at 0 hit points and cannot do that now.` };
    if (a.type === "loreChoose") {
      if (!dm && api.inFight(sh)) return { message: "You can choose when the fight is over." };
      const r = Lore.choose(d, sh.lore, book.id, Number(a.stage), Number(a.index), a.value, hero(sh), { decline: a.decline === true, dm });
      if (r.declined) { sh.lore = r.lore; touch(sh); return { message: "No thanks: nothing was changed.", pop: { title: book.boost, lines: ["No thanks: nothing was changed.", "If you change your mind, ask your DM."] } }; }
      // the record and the sheet change together: when the sheet cannot be written, nothing is recorded
      const before = sh.lore;
      let line = "";
      sh.lore = r.lore;
      try { line = r.write ? write(sh, r.write, book) : d.instead && r.instead ? `A limit was reached, so ${sh.name} gets ${d.instead.name} instead. ${d.instead.words}` : ""; }
      catch (e) { sh.lore = before; throw e; }
      touch(sh);
      if (line) say("📖 " + line);
      const built = sh.build != null && typeof sh.build === "object", k = r.write && r.write.ability;
      const lines = [line, k ? (built ? "Everything that uses that ability is worked out again on your sheet." : `Your ${Lore.ABIL_NAMES[k]} is now ${Number((sh.abil || {})[k]) || 10}. Numbers you typed yourself stay as you typed them.`) : r.write ? `You add your proficiency bonus to ${r.write.skill} rolls from now on.` : ""].filter(Boolean);
      return { message: line, pop: { title: book.boost, lines } };
    }
    if (a.type === "loreReady") {
      if (!dm && api.inFight(sh)) return { message: "You can change your ready books when the fight is over." };
      const before = Lore.recordOf(sh.lore).ready.includes(book.id), swap = typeof a.swap === "string" ? Lore.bookOf(d, a.swap) || Lore.byTitle(d, a.swap) : null;
      // a book whose once-a-day power is spent stays where it is until the night, so that swapping cannot give it twice
      const leaving = a.off === true ? book : !before && swap && Lore.recordOf(sh.lore).ready.includes(swap.id) && Lore.recordOf(sh.lore).ready.length >= Lore.slots(d, level(sh)) ? swap : null;
      if (!dm && leaving && buttons(sh).some(b => b.book === leaving.id && b.max > 0 && api.uses(sh, b.key, b.max).left < b.max)) {
        const no = "You used this book's power today. Swap after a long rest.";
        return { message: no, pop: { title: leaving.boost, lines: [no] } };
      }
      sh.lore = Lore.setReady(d, sh.lore, book.id, { level: level(sh), off: a.off === true, swap: swap ? swap.id : undefined });
      touch(sh);
      const now = sh.lore.ready.includes(book.id);
      const message = now === before ? "" : now ? `${book.book} is ready: its powers work now.` : `${book.book} is put away. Its powers wait until it is ready again.`;
      return { message, ...(message ? { pop: { title: book.boost, lines: [message, now ? "A power you already used today stays used until you sleep." : ""].filter(Boolean) } } : {}) };
    }
    if (a.type !== "loreStudy") throw new Error("That cannot be done with a book.");
    if (!dm && api.inFight(sh)) return { message: "You can study when the fight is over." };
    if (!dm && !api.hasBook(sh, book.book)) return { message: "Your hero needs the book in hand to study it." };
    const st = Lore.status(d, sh.lore, book.id);
    if (!st.next) return { message: "You have already learned everything this book teaches." };
    if (!st.can) return { message: st.off, pop: { title: book.book, lines: [st.off] } };
    let passed = true, skill = "", rolled = null;
    if (!st.sure) {
      skill = Lore.studySkill(book, s => api.bonus(sh, Lore.SKILLS[s], s), s => api.trained(sh, s));
      const ability = Lore.SKILLS[skill];
      rolled = api.roll(api.d20Plus(api.bonus(sh, ability, skill)), api.mode(sh, ability, skill, st.label));
      api.chat({ who, roll: rolled, label: `${sh.name}: ${skill} to ${st.next.stage === "understood" ? "study" : st.next.stage === "practiced" ? "practice" : "master"} ${book.book} (${st.dc} or more)` });
      passed = rolled.total >= st.dc;
    }
    const out = Lore.resolve(d, sh.lore, book.id, { passed, skill, level: level(sh) });
    sh.lore = out.lore; touch(sh);
    if (!passed) {
      say(`📖 ${sh.name} studies ${book.book}, but it does not come together yet.`);
      const lines = [`You rolled ${rolled.total} with ${skill}. You needed ${st.dc} or more.`, "Not yet. Try again after a long rest.", "Next time it will work for sure, with no roll."];
      return { message: lines.join(" "), passed: false, pop: { title: book.book, lines } };
    }
    const wrote = settle(sh, d, book), ready = Lore.needsReady(book, sh.lore.books[book.id]) ? sh.lore.ready.includes(book.id) : undefined;
    say(`📖 ${sh.name} ${out.earned.stage === "read" ? "has read" : out.earned.stage === "understood" ? "understands" : out.earned.stage === "practiced" ? "has practiced" : "has mastered"} ${book.book} and earns ${out.earned.name}.`);
    const pop = Lore.told(d, book, out.earned, { level: level(sh), ready, slots: Lore.slots(d, level(sh)) });
    pop.lines = [rolled ? `You rolled ${rolled.total} with ${skill}. You needed ${st.dc} or more. You did it!` : st.dc ? "This time it works with no roll. You did it!" : "", ...pop.lines, ...wrote].filter(Boolean);
    return { message: pop.lines.join(" "), passed: true, pop };
  }

  // ----- what the hero's card and rolls take from it -----
  function buttons(sh) {
    const d = data();
    if (!d || !sh || sh.role || !sh.lore) return [];
    return Lore.buttons(d, sh.lore, hero(sh)).map(b => {
      if (b.kind === "strike") return { ...b, bonus: prof(sh) + castMod(sh) };
      if (b.kind !== "spell") return b;
      // what it costs: as the rulebooks at the table say, else as the campaign's file says
      const def = api.spell(b.spell) || {}, time = String(def.castingTime || "").toLowerCase();
      const cost = time ? (time.includes("bonus") ? "bonus" : time.includes("reaction") ? "reaction" : "action") : b.action && b.action !== "minute" ? Lore.ACTIONS[b.action] : "action";
      // a spell that takes minutes is not for a fight
      const slow = (/minute|hour/.test(time) || (!time && b.action === "minute")) && api.inFight(sh) ? { off: "Use this outside a fight." } : {};
      // a spell the table has no outcome for is said and counted, and applied by hand
      if (!api.hasOutcome(b.spell)) return { ...b, kind: "note", name: b.name, label: "Cast " + b.name, cost, ...slow };
      if (slow.off) return { ...b, name: def.name || b.name, cost, ...slow };
      return { ...b, name: def.name || b.name, cost, concentration: def.concentration === true || /concentration/i.test(String(def.duration || "")) };
    });
  }
  const edge = (sh, label) => { const d = data(); return !!d && !!sh && !!sh.lore && Lore.edgeOn(d, sh.lore, label); };
  function rested(sh) { if (sh && sh.lore && data()) sh.lore = Lore.rested(sh.lore); }

  // ----- what a screen is told: { lore: { heroes: { id: view } } }, or {} -----
  // mine(sh): this screen plays that hero (its buttons work); all: every hero is listed (the DM)
  // Whatever a hero's record holds, the screens are still told everything else: a hero whose list cannot be drawn is left
  // out and said once.
  const warned = new Set();
  function shown(mine, all) {
    const heroes = {};
    try {
      const d = data();
      if (!d) return {};
      for (const sh of S().sheets) {
        if (sh.role || !(all || mine(sh))) continue;
        try {
          const v = Lore.view(d, sh.lore, hero(sh), book => api.hasBook(sh, book.book));
          if (!v || !v.books.length) continue;
          const counted = buttons(sh).filter(b => b.max !== 0).map(b => ({ label: b.label, max: b.max || 1, left: Math.max(0, api.uses(sh, b.key, b.max || 1).left), ...(b.off ? { off: b.off } : {}) }));
          heroes[sh.id] = { ...v, ...(counted.length ? { counted } : {}), ...(mine(sh) ? { mine: true } : {}), ...(api.inFight(sh) ? { fight: true } : {}) };
        } catch (e) { if (!warned.has(sh.id)) { warned.add(sh.id); api.warn("lore boosts: " + sh.name + "'s list was left out: " + e.message); } }
      }
    } catch (e) { if (!warned.has("*")) { warned.add("*"); api.warn("lore boosts were left out of the screens: " + e.message); } return {}; }
    return Object.keys(heroes).length ? { lore: { heroes } } : {};
  }
  // the readable name of one of these counters (a button's key without "power:"), "" for any other key
  const title = key => Lore.titleOf(data(), String(key || "").replace(/^power:/, ""));
  return { data, act, buttons, edge, rested, shown, title };
}

module.exports = { create };
