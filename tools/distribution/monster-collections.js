"use strict";
// The monsters of an official campaign as one file of the content contract (docs/monster-downloads.md): every creature profile
// whole and unchanged, with the numbers for every level. build-release.js puts the files into a release.
//
// A file is checked and has a digest, and a game cannot take one in yet. The same profiles give the same bytes: the version
// label is made from the content, so that it changes when a monster does and never when only the application was released.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ENGINE = path.join(__dirname, "..", "..", "app", "engine");
const Contract = require(path.join(ENGINE, "content-contract.js"));
const CreatureProfiles = require(path.join(ENGINE, "creature-profiles.js"));
const Rulesets = require(path.join(ENGINE, "rulesets.js"));
const Scaling = require(path.join(ENGINE, "..", "client", "scaling.js"));

const SRD = "Rules terms are from the System Reference Document 5.1 (\"SRD 5.1\") by Wizards of the Coast LLC, https://dnd.wizards.com/resources/systems-reference-document, licensed under CC BY 4.0, https://creativecommons.org/licenses/by/4.0/legalcode.";
// Halloween's monsters are part of the application, which keeps them (docs/distribution-inventory.md), and have its licence;
// that one asks for its whole text beside every copy (notice).
const COLLECTIONS = Object.freeze([
  { campaign: "halloween-haunted-mansion", name: "Halloween Haunted Mansion: monsters", form: "formula", folder: "app/monster-profiles",
    notice: "LICENSE", license: { id: "MIT", url: "https://opensource.org/license/mit", attribution: SRD, redistribution: "with-attribution" } },
  { campaign: "winter-wonderland", name: "Winter Wonderland: monsters", form: "levels", folder: "campaigns/winter-wonderland/content/monster-profiles",
    license: { id: "CC-BY-NC-4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/legalcode", attribution: "Monsters by the Diabolic VTT author, for non-commercial use. " + SRD, redistribution: "with-attribution" } },
]);

// What the tabletop would say of a profile: [] when it plays at every level.
function profileProblems(form, profile) {
  const said = [];
  if (form === "levels") { if (!CreatureProfiles.check(profile, m => said.push(m)) && !said.length) said.push("it is not a creature profile"); return said; }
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
const validators = { monster: e => profileProblems(e.data.form, e.data.profile).map(message => ({ severity: "error", code: "BAD_VALUE", path: "/data/profile", message })) };

// One collection: { bytes, entry }, the file and its line in the catalog.
function buildCollection(root, c) {
  const dir = path.join(root, ...c.folder.split("/")), files = fs.readdirSync(dir).filter(f => /^[^.].*\.json$/.test(f)).sort();
  if (!files.length) throw new Error(c.folder + " holds no monsters");
  const entries = files.map(f => {
    let profile; try { profile = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch (e) { throw new Error(c.folder + "/" + f + " cannot be read: " + e.message); }
    return { kind: "monster", id: f.slice(0, -5).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), name: profile.name, dmOnly: true, data: { form: c.form, profile } };
  });
  const license = c.notice ? { ...c.license, attribution: fs.readFileSync(path.join(root, c.notice), "utf8").replace(/\r\n/g, "\n").trim() + "\n\n" + c.license.attribution } : c.license;
  const raw = { format: Contract.FORMAT, schemaVersion: Contract.SCHEMA_VERSION, source: { id: c.campaign, name: c.name, author: "the Diabolic VTT author", sharing: "shared" }, ruleset: Rulesets.DEFAULT, license, dependencies: [], assets: [], entries };
  const label = crypto.createHash("sha256").update(Contract.canonicalJson(raw)).digest("hex").slice(0, 12);
  const { pack, findings } = Contract.checkPack({ ...raw, packVersion: label }, { builtIn: true, validators });
  if (findings.length) throw new Error(c.campaign + ": " + findings.slice(0, 3).map(f => (f.entry ? f.entry + ": " : "") + f.message).join("; "));
  if (!Contract.mayRedistribute(pack.license)) throw new Error(c.campaign + ": its licence does not let it be passed on");
  const bytes = Buffer.from(JSON.stringify(pack, null, 1) + "\n");
  return { bytes, entry: { id: c.campaign + "-monsters", title: c.name, campaign: c.campaign, asset: c.campaign + "-monsters.json", format: pack.format, schemaVersion: pack.schemaVersion, ruleset: pack.ruleset, packVersion: pack.packVersion,
    digest: Contract.packDigest(pack, { builtIn: true }), contents: { monster: pack.entries.length }, license: c.license.id, downloadBytes: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex"), installable: false } };
}
const buildCollections = (root, campaigns) => COLLECTIONS.filter(c => campaigns.includes(c.campaign)).map(c => buildCollection(root, c));

module.exports = { COLLECTIONS, profileProblems, buildCollection, buildCollections };
