"use strict";
// A campaign that somebody made or brought in, as a collection of its own (docs/engineering/sqlite-foundation.md, "Campaigns made here"): the
// same kinds of entries as the collections that come with the application, read from the campaign's folder. The folder stays the campaign:
// it is played, edited and exported from there, and the collection is made again when the folder has changed. Reads files, writes nothing.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const Contract = require("../engine/content-contract.js");
const Creator = require("../engine/campaign-creator.js");
const CampaignManifest = require("../engine/campaign-manifest.js");
const Packs = require("../engine/built-in-packs.js");
const Homebrew = require("../engine/homebrew-builder.js");
const Npc = require("../engine/npc.js");
const Rulesets = require("../engine/rulesets.js");
const Scaling = require("../client/scaling.js");

const KEEPER = "system:campaigns", AUTHOR = "The campaigns of this server"; // whose they are in the database. The server never gives a person this name.
const PROFILES = path.join(__dirname, "..", "monster-profiles"), LONGEST = Contract.LIMITS.text - 100;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v), sha = v => createHash("sha256").update(v).digest("hex");
const names = (dir, end) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isFile() && d.name.toLowerCase().endsWith(end) && !d.name.startsWith(".")).map(d => d.name).sort(); } catch { return []; } };
const given = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)));
const text = v => { const s = String(v ?? "").trim(); return s.length > LONGEST ? s.slice(0, LONGEST) + "\n\n(The rest is in the campaign's own file.)" : s; };

// What a campaign's collection is made of, by names, sizes and times: the same as before means the collection is too
const READ = [["", ".json"], ["content", ".json"], ["content/monster-profiles", ".json"], ["Monsters", ".md"], ["NPCs", ".md"], ["Handout Notes", ".md"]];
function markOf(dir) {
  const h = createHash("sha256");
  for (const [sub, end] of READ) for (const n of names(path.join(dir, sub), end)) try { const s = fs.statSync(path.join(dir, sub, n)); h.update(`${sub}/${n} ${s.size} ${s.mtimeMs} ${s.ino}\n`); } catch {}
  return h.digest("hex");
}

let shipped = null; // the creatures whose numbers the application has, by the name a campaign calls them
const profileOf = name => (shipped ??= new Map(names(PROFILES, ".json").map(f => [Scaling.key(f.slice(0, -5)), f]))).get(Scaling.key(name));
const read = (dir, file, problems) => { try { return JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")); } catch (e) { if (e.code !== "ENOENT") problems.push(file + " could not be read"); return null; } };

const readText = (dir, file) => { try { return fs.readFileSync(path.join(dir, file), "utf8"); } catch { return ""; } };

// The entries of the folder: [{ kind, id, name, dmOnly, data }], not checked yet. problems: gets words
function entriesOf(dir, problems) {
  const content = path.join(dir, "content"), own = given(Object.fromEntries(Packs.CAMPAIGN_FILES.map(n => [n, read(content, n + ".json", problems)]))), out = [];
  try { out.push(...Packs.campaignEntries(own)); } catch (e) { problems.push("its rules options, people and things could not be read: " + e.message); }
  const has = new Set(out.map(e => e.kind + " " + e.name)), add = (kind, name, data) => { if (!has.has(kind + " " + name)) { has.add(kind + " " + name); out.push({ kind, id: "", name, dmOnly: true, data: given(data) }); } };
  const profile = name => { const p = read(path.join(content, "monster-profiles"), name + ".json", problems); if (p) return { form: "levels", profile: p }; const f = profileOf(name); return f ? { form: "formula", profile: read(PROFILES, f, problems) } : null; };
  // what came whole from the Homebrew Builder has its ids already
  const whole = Homebrew.readCampaign(readText(content, "homebrew.json")); problems.push(...whole.problems);
  for (const e of whole.entries) { // (somebody's own numbers are kept as a whole stat block, as they are played)
    has.add(e.kind + " " + e.name); out.push(e.kind === "npc" && e.data.statBlock ? { ...e, data: { ...e.data, statBlock: given({ ...Npc.blockOf(e), name: null }) } } : e);
  }
  const seen = new Set();
  for (const c of Creator.listCreatures(dir)) {
    const note = { type: c.type, speed: c.speed, senses: c.senses, ac: c.ac, hp: c.hp, text: text(c.description) }, numbers = c.statBlock ? null : profile(c.name); seen.add(c.name);
    if (c.role === "monster") add("monster", c.name, c.statBlock ? { ...c.statBlock, text: note.text } : numbers ? { ...numbers, text: note.text, ...(numbers.form === "levels" && !c.scales && { ac: c.ac, hp: c.hp }) } : note);
    else { add("npc", c.name, { ...note, statBlock: c.statBlock ? given({ ...c.statBlock, name: null }) : null }); if (numbers) add("monster", c.name, numbers); }
  }
  for (const f of names(path.join(content, "monster-profiles"), ".json")) if (!seen.has(f.slice(0, -5))) { const p = profile(f.slice(0, -5)); if (p) add("monster", (typeof p.profile.name === "string" && p.profile.name.trim()) || f.slice(0, -5), p); }
  for (const h of Creator.listHandouts(dir)) add(h.houseRule ? "mechanic" : "lore", h.name, { group: h.houseRule ? "House rules" : "Handouts", text: text(h.text) });
  for (const g of Creator.listGoals(dir)) add("mechanic", g.title, { group: "Goals", text: text([g.opens, g.tell, g.play, g.reward].filter(Boolean).join("\n\n")) });
  for (const a of Creator.listEvents(dir)) for (const e of a.events) if (!e.goal) add("lore", e.title, { group: "Events", text: text([a.title, e.trigger, e.readAloud, e.play, e.victory, e.reward].filter(Boolean).join("\n\n")) });
  return out;
}

const COPIED = new RegExp("^(?:campaign|" + Homebrew.NAMESPACE + "|" + Object.keys(Packs.COLLECTIONS).slice(1).join("|") + "):([a-z-]+:[a-z0-9-]+)$");
// Names in a copy that name the campaign it was made from are its own now
const ownNames = (v, namespace) => (typeof v === "string" ? v.replace(COPIED, namespace + ":$1") : Array.isArray(v) ? v.map(x => ownNames(x, namespace)) : record(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ownNames(x, namespace)])) : v);

// Every entry has an id of its own, made from its name when the files give none.
function identified(entries) {
  const used = new Set(entries.filter(e => e.id).map(e => e.kind + ":" + e.id));
  return entries.map(e => {
    if (e.id) return e;
    const base = Packs.idOf(e.name).slice(0, 50).replace(/-+$/, "") || "x-" + sha(e.name).slice(0, 10); let id = base;
    for (let i = 2; used.has(e.kind + ":" + id); i++) id = base + "-" + i;
    used.add(e.kind + ":" + id); return { ...e, id };
  });
}

const sourceOf = (what, id) => { const s = what + "-" + id; return s.length > 70 ? s.slice(0, 57).replace(/-+$/, "") + "-" + sha(id).slice(0, 12) : s; };
const references = ({ source, entries }) => { // only what the collection itself has: it needs no other
  const namespace = Contract.namespaceOf(source.id), there = new Set(entries.map(e => [namespace, e.kind, e.id].join(":")));
  return Object.fromEntries(Contract.KINDS.map(k => [k, e => Packs.references[k](e).filter(r => there.has(r.ref))]));
};

// dir: the campaign's folder. base: the folder of the campaign that comes with the application when this is a game's copy of it; then only what
// is another here counts. Answers { pack, digest, entries, left: [words] }; pack is null when there is nothing to keep.
function make({ dir, id, title, base = null }) {
  const left = [];
  let manifest = null; try { manifest = CampaignManifest.loadManifest(dir); } catch {}
  if (manifest?.ruleset && Rulesets.get(manifest.ruleset)?.id !== Rulesets.get(Rulesets.DEFAULT).id) return { pack: null, digest: null, entries: 0, left: ["it is for other rules"] };
  let list = identified(entriesOf(dir, left));
  if (base) { const as = e => Contract.canonicalJson({ ...e, dmOnly: !!e.dmOnly }), was = new Set(identified(entriesOf(base, [])).map(as)); list = list.filter(e => !was.has(as(e))); }
  const name = (String(title || id).trim() || id).slice(0, 80) + (base ? " (changed in a game)" : ""), source = { id: sourceOf(base ? "table" : "campaign", id), name, author: AUTHOR, sharing: "private" }, namespace = Contract.namespaceOf(source.id);
  list = list.map(e => ({ ...e, data: ownNames(e.data, namespace) }));
  // what cannot be an entry is left out, and the rest is kept
  for (;;) {
    if (!list.length) return { pack: null, digest: null, entries: 0, left };
    const version = "c-" + sha(JSON.stringify([name, list])).slice(0, 24);
    const { pack, findings } = Contract.checkPack({ format: Contract.FORMAT, schemaVersion: Contract.SCHEMA_VERSION, source, packVersion: version, ruleset: Rulesets.DEFAULT, license: { redistribution: "unknown" }, entries: list }, { validators: Packs.validators });
    if (pack) return { pack, digest: Contract.packDigest(pack), entries: pack.entries.length, left };
    const errors = findings.filter(f => f.severity === "error"), bad = new Map(errors.map(f => [f.index ?? Number(/^\/entries\/(\d+)/.exec(f.path ?? "")?.[1] ?? NaN), f.message]).filter(([i]) => Number.isInteger(i)));
    if (!bad.size) return { pack: null, digest: null, entries: 0, left: [...left, errors[0]?.message ?? "it cannot be read"] };
    for (const [i, why] of bad) left.push(`${list[i].kind} ${String(list[i].name).slice(0, 60)}: ${why}`);
    list = list.filter((_, i) => !bad.has(i));
  }
}

module.exports = { KEEPER, AUTHOR, markOf, make, references };
