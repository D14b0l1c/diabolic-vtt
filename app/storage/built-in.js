"use strict";
// Puts the collections that come with the application in the database, and reads them back (docs/engineering/sqlite-foundation.md).
// The packs are made by engine/built-in-packs.js. Used when the Workshop's database opens
// (engine/workshop-library.js), and by hand with tools/import_built_in_content.js.
const fs = require("node:fs");
const path = require("node:path");
const Contract = require("../engine/content-contract.js");
const Packs = require("../engine/built-in-packs.js");
const Repository = require("./repositories/content.js");

// Who looks after these collections. The server must never give a person this name.
const PRINCIPAL = "system:built-in";
const APP = path.join(__dirname, "..");
// where the monsters of a collection are, or the SRD's tables
const FOLDERS = {
  "srd-5-1": ({ app }) => path.join(app, "catalogs", "srd-5.1"),
  "winter-wonderland": ({ campaigns }) => path.join(campaigns, "winter-wonderland", "content", "monster-profiles"),
  "halloween-haunted-mansion": ({ app }) => path.join(app, "monster-profiles")
};

// The parsed .json files of a folder by name, or null when it is not there or has none. only: the names that are asked for.
function readFolder(dir, only) {
  let names;
  try { names = fs.readdirSync(dir).filter(f => f.endsWith(".json") && (!only || only.includes(f.slice(0, -5)))).sort(); }
  catch (e) { if (e.code === "ENOENT") return null; throw e; }
  return names.length ? Object.fromEntries(names.map(f => {
    try { return [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]; }
    catch (e) { throw new Error(`${f} could not be read: ${e.message}`); }
  })) : null;
}

// Every collection, read from its files: { id, version, entries, kinds, digest, pack, problems }. pack is the checked pack in its normal
// form, or null; problems says why in words. No pack and no problems: the campaign is not installed. A file that cannot be read
// spoils its whole collection, and no other. The SRD is part of the application, so it is a problem when it is missing.
function load({ app = APP, campaigns = path.join(app, "..", "campaigns") } = {}) {
  return Object.entries(FOLDERS).map(([id, folder]) => {
    const out = { id, version: Packs.COLLECTIONS[id].version, entries: 0, kinds: {}, digest: null, pack: null, problems: [] };
    try {
      const files = readFolder(folder({ app, campaigns }));
      if (!files && id !== "srd-5-1") return out;
      const own = id === "srd-5-1" ? null : readFolder(path.join(campaigns, id, "content"), Packs.CAMPAIGN_FILES), made = Packs.build(id, files || {}, own);
      out.version = made.packVersion;
      const { pack, findings } = Contract.checkPack(made, { builtIn: true, validators: Packs.validators });
      if (!pack) return { ...out, problems: errorsOf(findings) };
      for (const e of pack.entries) out.kinds[e.kind] = (out.kinds[e.kind] || 0) + 1;
      return { ...out, pack, entries: pack.entries.length, digest: Contract.packDigest(pack, { builtIn: true }) };
    } catch (e) { return { ...out, problems: [e.message] }; }
  });
}
const errorsOf = findings => findings.filter(f => f.severity === "error").map(f => [f.entry, f.path, f.message].filter(Boolean).join(" "));

// Compares what the database has under a pack's own version label with the pack, one definition after another. Answers
// { release, same, missing, extra, changed }: the last three are lists of keys. release is null when that version is not there.
async function compare(repo, pack) {
  const list = await repo.listCollections({ ruleset: pack.ruleset, principal: PRINCIPAL });
  const release = list.find(c => c.type === "built-in" && c.sourceId === pack.source.id)?.releases.find(r => r.version === pack.packVersion)?.releaseId ?? null;
  const at = new Map(pack.entries.map(e => [Contract.formatKey({ namespace: Contract.namespaceOf(pack.source.id), kind: e.kind, id: e.id }), e]));
  if (!release) return { release, same: false, missing: [...at.keys()], extra: [], changed: [] };
  const there = new Set((await repo.readRelease(release, { principal: PRINCIPAL })).definitions.map(d => d.key)), changed = [];
  const text = ({ kind, name, dmOnly = false, data }) => Contract.canonicalJson({ kind, name, dmOnly, data });
  for (const [key, e] of at) if (there.has(key) && text(await repo.readDefinition({ key, releaseId: release }, { principal: PRINCIPAL })) !== text(e)) changed.push(key);
  const missing = [...at.keys()].filter(k => !there.has(k)), extra = [...there].filter(k => !at.has(k));
  const whole = (await repo.exportRelease(release, { principal: PRINCIPAL })).text === Contract.canonicalJson(pack); // also its license and version
  return { release, same: whole && !missing.length && !extra.length && !changed.length, missing, extra, changed };
}

// Publishes what load() found, each collection whole or not at all, and compares it with what was published. A second run finds
// everything "unchanged"; after a crash or an uncertain commit, open the database again and run it again.
// Answers a row for each collection: { id, version, entries, kinds, digest, status, release, problems, check }. status is "published", "unchanged",
// "refused" (nothing of it was changed) or "absent"; check is what compare() says, also for a version that is there with other contents.
async function publishAll(storage, collections = load()) {
  const repo = Repository.create(storage), report = [];
  for (const { pack, problems, ...about } of collections) {
    const row = { ...about, status: problems.length ? "refused" : "absent", release: null, problems, check: null };
    report.push(row);
    if (!pack) continue;
    const { author } = pack.source, known = (await repo.listCreators({ principal: PRINCIPAL })).find(c => c.name === author);
    const { creatorId } = known || await repo.addCreator({ principal: PRINCIPAL, name: author });
    const done = await repo.publish(pack, { principal: PRINCIPAL, creatorId, builtIn: true, validators: Packs.validators, references: Packs.references });
    Object.assign(row, { status: done.status, release: done.release, problems: errorsOf(done.findings), check: await compare(repo, pack) });
  }
  return report;
}

module.exports = { PRINCIPAL, load, publishAll, compare };
