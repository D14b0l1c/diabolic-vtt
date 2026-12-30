// Diabolic VTT - what the guided builder (builder.js) expects around it, for a page with no game: the Character Builder page
// (characters.html, docs/character-builder.md). In a game the same names are app.js, sheet.js and player.js with the server
// behind them; here a saved character goes to the server's saved heroes or to this browser's shelf (characters.js), and the option lists are the free rules
// plus the entries added in this browser. Loaded before builder.js.
"use strict";
const $ = q => document.querySelector(q);
const me = { name: "", role: "player" }, isDM = () => false;
const state = { sheets: [] };          // the sheets on the shelf, as builder.js looks them up
const newId = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const addSheetOnce = () => {};
let switchHero = () => {}, heroPic = () => "";
function toast(text, cls) {
  const t = $("#toast"); t.textContent = text; t.className = cls || ""; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 4200);
}
const answer = (status, message) => new Response(status === 204 ? null : JSON.stringify({ error: { message } }), { status });
const refusalText = async r => { try { return (await r.json()).error.message; } catch { return "That did not work. Try again."; } };

// The option lists, worked out here from the free rules (/srd/) with the server's own catalog code.
const BuilderLists = (() => {
  const FILES = ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"];
  let srd = null, own = null, catalog = null, loading = null;
  const Rules = () => DiabolicEngine.rulesCatalog;
  const build = () => { catalog = Rules().createRulesCatalog({ srd, custom: own }); };
  function ready() {
    if (!loading) loading = (async () => {
      const files = await Promise.all(FILES.map(async f => { const r = await fetch("/srd/" + f + ".json"); if (!r.ok) throw new Error("The rules lists did not load."); return r.json(); }));
      srd = Object.fromEntries(FILES.map((f, i) => [f, files[i]]));
      own = Rules().cleanStored(await HeroShelf.own().catch(() => [])); build();
    })().catch(e => { loading = null; throw e; });
    return loading;
  }
  return {
    ready,
    options: async kind => { await ready(); return catalog.list(kind, { text: "own" }); },
    entry: async id => { await ready(); const e = catalog.get(id); if (!e) throw new Error("No such entry"); return e; },
    add: async raw => { await ready(); const next = structuredClone(own); Rules().customAdd(next, raw, { dm: true, who: "You" }); await HeroShelf.putOwn(next); own = next; build(); },
    // what the rules engine reads (build-sheet.js catalogsFor), as the server puts it together
    catalogs: () => { const B = DiabolicEngine.buildSheet; return B.catalogsFor(srd, B.EXTRA_KINDS.flatMap(k => catalog.list(k, { text: "own" })).filter(o => o.source !== "srd")); },
  };
})();

// A sheet as it is kept on the shelf: its numbers worked out from its build, and the entries it uses written into it.
// Throws, in words for the person, when the build cannot be read.
function shelfSheet(raw) {
  const s = HeroShelf.tidy(raw);
  if (!s.build) return s;
  const { buildSheet, heroFile } = DiabolicEngine, lists = BuilderLists.catalogs();
  s.build = buildSheet.cleanBuild(s.build); delete s.hp;
  buildSheet.applyBuild(s, lists);
  return heroFile.travelling(heroFile.carry(s, lists));
}
// the two things the builder sends
async function send(a) {
  try {
    if (a.type === "customAdd") { await BuilderLists.add(a.entry); return answer(204); }
    if (a.type === "sheet") {
      await BuilderLists.ready();
      const old = Characters.record(a.sheet.id);
      await Characters.keep({ id: a.sheet.id, updatedAt: new Date().toISOString(), sheet: shelfSheet(a.sheet), picture: old ? old.picture : null });
      return answer(204);
    }
  } catch (e) { console.error(e); return answer(400, e.message || "That did not work. Try again."); }
  return answer(400, "That is done in a game.");
}
