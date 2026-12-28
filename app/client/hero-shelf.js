// Diabolic VTT - the heroes kept in this browser by the Character Builder page (docs/character-builder.md). They belong to the
// browser, not to a game: nothing here is sent anywhere until the person saves a file or brings a hero into a game.
//   a record: { id, updatedAt, sheet, picture }   sheet: as a hero file holds it; picture: { type, data } (base64), { url } or null
// The table's page reads the same shelf, so that a hero made here can be brought into a game without a file (saved-heroes.js).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./sheet-sync.js"));
  else root.HeroShelf = factory(root.SheetSync);
})(typeof globalThis === "object" ? globalThis : this, function (SheetSync) {
  const NAME = "diabolic-vtt-heroes", OWN = "own-entries";
  const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
  const TEXTS = { name: 40, cls: 120, race: 40, hitDice: 40, features: 6000, spells: 6000, inventory: 6000, notes: 6000 }, NUMBERS = { level: [1, 20], ac: [0, 40], hpMax: [1, 999], speed: [0, 200], xp: [0, 1e7] };
  // A sheet from a file or the builder with only the parts a sheet has, each of its own kind. The server checks in full when
  // the hero is brought into a game; this keeps a strange file from drawing nonsense here.
  function tidy(raw) {
    const s = { id: raw.id };
    for (const [k, max] of Object.entries(TEXTS)) s[k] = typeof raw[k] === "string" ? raw[k].slice(0, max) : "";
    s.name = s.name.trim() || "New hero";
    for (const [k, [lo, hi]] of Object.entries(NUMBERS)) if (Number.isFinite(raw[k])) s[k] = Math.min(hi, Math.max(lo, Math.round(raw[k])));
    s.level = s.level || 1; s.hpMax = s.hpMax || 10;
    const table = (v, check) => Object.fromEntries(Object.entries(isObj(v) ? v : {}).slice(0, 30).filter(([k]) => /^[\w ]{1,20}$/.test(k) && !(k in Object.prototype)).map(([k, x]) => [k, check(x)]));
    s.abil = table(raw.abil, x => (Number.isFinite(x) ? Math.min(30, Math.max(1, Math.round(x))) : 10)); s.saves = table(raw.saves, x => !!x);
    s.skills = table(raw.skills, x => (x === 1 || x === 2 ? x : 0));
    s.attacks = (Array.isArray(raw.attacks) ? raw.attacks : []).filter(isObj).slice(0, 12).map(a => ({ name: String(a.name || "").slice(0, 40), hit: Number.isFinite(a.hit) ? Math.round(a.hit) : 0, dmg: String(a.dmg || "").slice(0, 40),
      ...(isObj(a.save) && Number.isFinite(a.save.dc) && /^(str|dex|con|int|wis|cha)$/.test(a.save.abil) ? { save: { dc: Math.round(a.save.dc), abil: a.save.abil } } : {}) }));
    if (["int", "wis", "cha"].includes(raw.spellAbil)) s.spellAbil = raw.spellAbil;
    Object.assign(s, SheetSync.storyFields(raw));
    if (Array.isArray(raw.classes)) s.classes = raw.classes.filter(c => isObj(c) && typeof c.classId === "string" && Number.isInteger(c.level)).slice(0, 12).map(c => ({ classId: c.classId.slice(0, 40), level: c.level }));
    for (const k of ["build", "growth", "casting"]) if (isObj(raw[k])) s[k] = raw[k]; // read only by the rules engine, which checks them itself
    return s;
  }
  // a picture address the page can show, or ""
  const pictureSrc = p => (isObj(p) && /^image\/(png|jpeg|webp|gif)$/.test(p.type) && /^[A-Za-z0-9+/]+=*$/.test(p.data || "") ? `data:${p.type};base64,${p.data}` : isObj(p) && p.url === "/minion.svg" ? p.url : "");
  // the hero with an id and a name of its own
  const copyOf = (r, id, now) => ({ ...structuredClone(r), id, updatedAt: now, sheet: { ...structuredClone(r.sheet), id, name: (r.sheet.name.slice(0, 33) + " (copy)") } });
  // the same hero, whatever order its parts are in
  const stable = v => (Array.isArray(v) ? "[" + v.map(stable).join() + "]" : isObj(v) ? "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + stable(v[k])).join() + "}" : JSON.stringify(v ?? null));
  const same = (a, b) => stable([{ ...a.sheet, id: "" }, a.picture]) === stable([{ ...b.sheet, id: "" }, b.picture]);

  // ---------- in the browser ----------
  let opened = null;
  function database() {
    if (!opened) opened = new Promise((ok, no) => {
      const q = indexedDB.open(NAME, 1);
      q.onupgradeneeded = () => { for (const s of ["heroes", "lists"]) q.result.createObjectStore(s, { keyPath: "id" }); };
      q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); opened = null; }; ok(q.result); };
      q.onerror = () => no(q.error); q.onblocked = () => no(new Error("Another tab is using an older version of this page."));
    }).catch(e => { opened = null; throw e; });
    return opened;
  }
  async function run(store, mode, fn) {
    const db = await database();
    return new Promise((ok, no) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error("The browser did not keep it.")); });
  }
  const all = async () => (await run("heroes", "readonly", s => s.getAll())).filter(r => r && isObj(r.sheet)).sort((a, b) => a.sheet.name.localeCompare(b.sheet.name) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const put = r => run("heroes", "readwrite", s => s.put(r));
  const remove = id => run("heroes", "readwrite", s => s.delete(id));
  const own = async () => { const r = await run("lists", "readonly", s => s.get(OWN)); return r && Array.isArray(r.entries) ? r.entries : []; };
  const putOwn = entries => run("lists", "readwrite", s => s.put({ id: OWN, entries }));
  // The hero file of a record. engine: DiabolicEngine. The credit for the rules text goes with it.
  async function file(r, engine) {
    const credit = await (await fetch("/srd/attribution.json")).json(), p = r.picture;
    return engine.heroFile.write({ sheet: r.sheet, catalogs: {}, attribution: `${credit.attribution} Changes: ${credit.changes}`, picture: p && p.url ? { url: p.url } : p ? { ext: p.type.split("/")[1], base64: p.data } : null });
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return { tidy, pictureSrc, copyOf, same, all, put, remove, own, putOwn, file, download };
});
