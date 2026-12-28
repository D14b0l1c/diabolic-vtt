"use strict";
// The content collections a campaign names (campaign.json `collections`, read by campaign-manifest.js): are they there? A campaign
// owns no collection and plays without them; nothing in play uses collections yet. Pure: what is available is handed in, so a
// caller that has the database open can add what it lists. The guide: docs/engineering/content-contract.md.
//
// available: a list of { sourceId, name, ruleset, releases: [{ version }] }, the newest release first and the ruleset as files
// write it. That is what listCollections of storage/repositories/content.js answers, and builtIn() here.
const Packs = require("./built-in-packs.js");
const Rulesets = require("./rulesets.js");

// The collections that come with the application. The monsters of some lie in their campaign's own folder: installed(id) says
// whether that campaign is there. One that has its monsters without its campaign is there in its first version.
const builtIn = (installed = () => true) => Object.entries(Packs.COLLECTIONS).filter(([id, c]) => !c.inCampaign || installed(id))
  .map(([id, { name, version, first }]) => ({ sourceId: id, type: "built-in", name, ruleset: Rulesets.DEFAULT, releases: [{ version: first && !installed(id) ? first.version : version }] }));

// What there is of one named collection: { state, name, versions, fit }. fit has a { collection, release } for each collection of that
// id with an accepted version, the newest such release: more than one when two people chose the same id. A newer release of a
// shipped collection that holds an accepted one whole is accepted too (HOLDS in built-in-packs.js).
function match({ source, versions }, ruleset, available) {
  const all = available.filter(a => a.sourceId === source && a.releases.length), ours = all.filter(a => a.ruleset === ruleset);
  const fit = ours.map(collection => ({ collection, release: collection.releases.find(r => !versions.length || Packs.accepts(source, versions, r.version)) })).filter(f => f.release);
  const there = fit.length ? fit.map(f => f.release) : (ours.length ? ours : all).flatMap(a => a.releases);
  return { state: fit.length ? "met" : ours.length ? "other-version" : all.length ? "other-ruleset" : "missing",
    name: (fit[0]?.collection ?? ours[0] ?? all[0])?.name ?? source, versions: [...new Set(there.map(r => r.version))], fit };
}

// collections: the campaign's list, as Contract.checkCollections answers it. Answers { collections, findings }.
// collections: a { source, name, versions, required, state, available } for each. state is "met", "missing", "other-version" or
// "other-ruleset"; available has the version that is used when it is met, and otherwise the versions that are there.
// findings: a warning for each required one that is not met, in the contract's shape. A suggested one only has its state.
function resolve(collections, ruleset, available) {
  const findings = [], rows = collections.map((c, i) => {
    const { state, name, versions } = match(c, ruleset, available), at = `/collections/${i}`, title = JSON.stringify(name), wanted = c.versions.join(" or ");
    const say = (code, path, message) => findings.push({ severity: "warning", code, path, message });
    if (c.required && state === "missing") say("DEPENDENCY_MISSING", at + "/source", `The campaign needs the collection ${title}${wanted && `, version ${wanted}`}, which is not there.`);
    if (c.required && state === "other-version") say("DEPENDENCY_VERSION", at + "/versions", `The campaign needs the collection ${title} in version ${wanted}; the version there is ${versions.join(", ")}.`);
    if (c.required && state === "other-ruleset") say("DEPENDENCY_RULESET", at + "/source", `The campaign needs the collection ${title}, and the one that is there is for another ruleset.`);
    return { source: c.source, name, versions: c.versions, required: c.required, state, available: versions };
  });
  return { collections: rows, findings };
}

// The campaign's list as setCampaign of storage/repositories/content.js takes it, from the rows the database lists: { collections,
// findings }. A collection named with versions gets its newest accepted release, one named without gets none. What the database
// cannot hold is left out: a collection that is not met, and one whose id two people chose, unless choose says which is meant
// ({ "<source id>": sourceKey }). campaign.json stays the record of what the campaign asks for.
function forDatabase(collections, ruleset, available, choose = {}) {
  const rows = available.filter(a => !Object.hasOwn(choose, a.sourceId) || choose[a.sourceId] === a.sourceKey);
  const { findings } = resolve(collections, ruleset, rows), out = [];
  collections.forEach((c, i) => {
    const { fit } = match(c, ruleset, rows);
    if (fit.length > 1) findings.push({ severity: "warning", code: "DEPENDENCY_AMBIGUOUS", path: `/collections/${i}/source`, message: `There is more than one collection called ${JSON.stringify(c.source)}. Choose which one is meant.` });
    else if (fit.length) out.push({ sourceKey: fit[0].collection.sourceKey, required: c.required, ...(c.versions.length ? { releaseId: fit[0].release.releaseId } : {}) });
  });
  return { collections: out, findings };
}

module.exports = { builtIn, resolve, forDatabase };
