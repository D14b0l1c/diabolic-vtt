"use strict";
// The monsters of an official campaign as one file of the content contract (docs/monster-downloads.md): every creature profile
// whole and unchanged, with the numbers for every level. build-release.js puts the files into a release.
//
// The pack itself, with its version label and license, is made by app/engine/built-in-packs.js, which the database's import uses
// too: the same collection has the same digest in both. A game cannot take a file in yet. The same profiles give the same bytes.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ENGINE = path.join(__dirname, "..", "..", "app", "engine");
const Contract = require(path.join(ENGINE, "content-contract.js"));
const Packs = require(path.join(ENGINE, "built-in-packs.js"));
const Scaling = require(path.join(ENGINE, "..", "client", "scaling.js"));

// Halloween's monsters are part of the application, which keeps them (docs/distribution-inventory.md).
const COLLECTIONS = Object.freeze([
  { campaign: "halloween-haunted-mansion", form: "formula", folder: "app/monster-profiles" },
  { campaign: "winter-wonderland", form: "levels", folder: "campaigns/winter-wonderland/content/monster-profiles" },
]);

// What stops a monster of Halloween's kind from playing at every level: [] when nothing does.
function formulaProblems(profile) {
  const said = [];
  // scaling.js gives a common creature's numbers for what a profile leaves out, and some of these leave out the hit points; a
  // profile without ability scores, or with hit points that are not numbers, would quietly become such a creature
  const p = profile || {}, hp = (p.scaling || {}).hp, scores = p.baseAttributes || {};
  if (hp && !(Number.isFinite(hp.base) && Number.isFinite(hp.perLevel))) said.push("its hit points are not numbers");
  if (Scaling.ABIL.some(k => !Number.isFinite(scores[k]))) said.push("it does not have all six ability scores");
  for (let level = 1; level <= 20 && !said.length; level++) {
    try { Scaling.build(p, level); } catch (e) { said.push("it cannot be built for level " + level + " (" + e.message + ")"); }
  }
  return said;
}
const finding = message => ({ severity: "error", code: "BAD_VALUE", path: "/data/profile", message });
const validators = { ...Packs.validators, monster: e => [...Packs.validators.monster(e), ...(e.data.form === "formula" ? formulaProblems(e.data.profile).map(finding) : [])] };

// One collection: { bytes, entry }, the file and its line in the catalog.
function buildCollection(root, c) {
  const dir = path.join(root, ...c.folder.split("/")), names = fs.readdirSync(dir).filter(f => /^[^.].*\.json$/.test(f)).sort();
  if (!names.length) throw new Error(c.folder + " holds no monsters");
  const files = Object.fromEntries(names.map(f => {
    try { return [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]; } catch (e) { throw new Error(c.folder + "/" + f + " cannot be read: " + e.message); }
  }));
  const { pack, findings } = Contract.checkPack(Packs.build(c.campaign, files), { builtIn: true, validators });
  if (findings.length) throw new Error(c.campaign + ": " + findings.slice(0, 3).map(f => (f.entry ? f.entry + ": " : "") + f.message).join("; "));
  if (!Contract.mayRedistribute(pack.license)) throw new Error(c.campaign + ": its license does not let it be passed on");
  const bytes = Buffer.from(JSON.stringify(pack, null, 1) + "\n");
  return { bytes, entry: { id: c.campaign + "-monsters", title: pack.source.name + ": monsters", campaign: c.campaign, asset: c.campaign + "-monsters.json", format: pack.format, schemaVersion: pack.schemaVersion, ruleset: pack.ruleset, packVersion: pack.packVersion,
    digest: Contract.packDigest(pack, { builtIn: true }), contents: { monster: pack.entries.length }, license: pack.license.id, downloadBytes: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex"), installable: false } };
}
const buildCollections = (root, campaigns) => COLLECTIONS.filter(c => campaigns.includes(c.campaign)).map(c => buildCollection(root, c));

module.exports = { COLLECTIONS, buildCollection, buildCollections };
