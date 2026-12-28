"use strict";
// The three collections that come with the application, in a database that games are played from (docs/engineering/sqlite-foundation.md, "The
// application's own collections"): play.js keeps them there, whatever the Workshop's switches say, gives them to the games, and reads the free
// rules from them. Nothing here may keep a game from being played: what fails is said in the log, and the files are there.
const fs = require("node:fs");
const path = require("node:path");
const { Worker } = require("node:worker_threads");
const Packs = require("../engine/built-in-packs.js");
const Rulesets = require("../engine/rulesets.js");
const Content = require("./repositories/content.js");
const BuiltIn = require("./built-in.js");

const SRD = "srd-5-1", CATALOGS = path.join(__dirname, "..", "catalogs", "srd-5.1");
const FILES = ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"]; // server.js reads these and the monsters
const NAMES = { [SRD]: "the free rules (SRD 5.1)", "winter-wonderland": "Winter Wonderland", "halloween-haunted-mansion": "Halloween Haunted Mansion" };

const listed = async storage => (await Content.create(storage).listCollections({ ruleset: Rulesets.DEFAULT, principal: BuiltIn.PRINCIPAL, limit: 100 })).filter(c => c.type === "built-in");
// Reads the files in a thread of its own. stop(kill) is told how to end it early.
const readFiles = (have, campaigns, stop) => new Promise((done, failed) => {
  const w = new Worker(path.join(__dirname, "shipped-work.js"), { workerData: { have, campaigns } });
  stop(() => { w.terminate(); failed(new Error("The server stops.")); });
  w.once("message", done); w.once("error", failed); w.once("exit", () => failed(new Error("The thread that reads them ended.")));
});

// Publishes what is missing. campaigns: the folder of the campaigns, when it is not the one beside the program. Answers { releases: Map of collection id ->
// the release with what the files say now, published: [words], problems: [words] }. A collection with a problem has no release here.
async function stock(storage, { campaigns, stop = () => {} } = {}) {
  const out = { releases: new Map(), published: [], problems: [] }, there = await listed(storage);
  const found = await readFiles(there.flatMap(c => c.releases.map(r => r.digest)), campaigns, stop);
  const known = c => there.find(t => t.sourceId === c.id)?.releases.find(r => r.digest === c.digest)?.releaseId;
  for (const c of found) {
    if (c.there && known(c)) { out.releases.set(c.id, known(c)); continue; }
    try {
      const [r] = c.pack || c.problems.length ? await BuiltIn.publishAll(storage, [c]) : []; if (!r) continue; // its folder is not here
      if (r.release && r.check?.same) { out.releases.set(c.id, r.release); if (r.status === "published") out.published.push(`${NAMES[c.id]} ${c.version}, ${c.entries} entries`); }
      else out.problems.push(`${NAMES[c.id]} ${c.version}: ${r.problems.slice(0, 3).join(" ") || "What the database gives back is not what was put in it."}`);
    } catch (e) { out.problems.push(`${NAMES[c.id]} ${c.version}: ${e.message}`); }
  }
  return out;
}

// ---------- the free rules as the server reads them ----------
// The value of the database with the names of its fields in the order they have in the file. Throws at the first difference.
function asInFile(file, own, at) {
  if (Array.isArray(file)) { if (!Array.isArray(own) || own.length !== file.length) throw new Error(at); return file.map((v, i) => asInFile(v, own[i], at)); }
  if (file === null || typeof file !== "object") { if (file !== own) throw new Error(at); return own; }
  const names = Object.keys(file);
  if (own === null || typeof own !== "object" || Array.isArray(own) || Object.keys(own).length !== names.length) throw new Error(at);
  return Object.fromEntries(names.map(k => { if (!Object.hasOwn(own, k)) throw new Error(at); return [k, asInFile(file[k], own[k], at)]; }));
}
// { files: { <file>: rows }, monsters: rows } made of the published entries and held against the files, row for row: the same rows in the same
// order, or it throws and says where they part. The entries of a release are kept sorted, so the order is the files'.
function rulesOf(pack, read = f => JSON.parse(fs.readFileSync(path.join(CATALOGS, f + ".json"), "utf8"))) {
  const by = new Map(pack.entries.map(e => [e.kind + ":" + e.id, e])), kindOf = { weapons: "weapon", armor: "armor", "magic-items": "magic-item", spells: "spell", feats: "feat", conditions: "condition", monsters: "monster" };
  const used = new Set(), marks = { tools: "tool", packs: "pack", "mounts-vehicles": "mountOrVehicle" };
  const file = f => {
    const rows = read(f), kind = kindOf[f] ?? "item", mark = marks[f];
    return rows.map(row => {
      const key = kind + ":" + row.id, e = by.get(key), at = f + ".json, " + row.id; if (!e || used.has(key)) throw new Error(at);
      used.add(key);
      const { weaponKind, ...data } = e.data, own = { id: e.id, name: e.name, ...data, ...(kind === "weapon" && { kind: weaponKind }) };
      if (mark) { if (own[mark] !== true) throw new Error(at); delete own[mark]; }
      return asInFile(row, own, at);
    });
  };
  const files = Object.fromEntries(FILES.map(f => [f, file(f)])), monsters = file("monsters"), kinds = new Set([...Object.values(kindOf), "item"]);
  const more = [...by].find(([key, e]) => kinds.has(e.kind) && !used.has(key)); if (more) throw new Error("no file has " + more[0]);
  return { files, monsters };
}
// The free rules from the database, or null while this version of them is not in it. Throws when they are not what the files say.
async function rules(storage) {
  const release = (await listed(storage)).find(c => c.sourceId === SRD)?.releases.find(r => r.version === Packs.COLLECTIONS[SRD].version);
  if (!release) return null;
  const { text } = await storage.call("release.export", { releaseId: release.releaseId, principal: BuiltIn.PRINCIPAL });
  return rulesOf(JSON.parse(text));
}

// ---------- which of them a game uses ----------
// Every game the free rules, and a game of one of the two campaigns that campaign's.
const wanted = (releases, campaign) => [SRD, campaign].filter(id => releases.has(id)).map(id => releases.get(id));

module.exports = { FILES, stock, rules, rulesOf, wanted };
