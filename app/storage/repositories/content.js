"use strict";
// Rulesets, collections, releases, campaigns and what a game uses, as the rest of the program asks for them
// (docs/engineering/sqlite-foundation.md). Every function is one operation of the database and so one transaction. Not loaded by the
// server yet.
// principal is the server's own name for a person it has made sure of, and gameId a game it has let that person into: this module
// trusts both. What such a reader may not see is null, or left out, the same as what is not there.
const { StorageError } = require("../contract.js");
const Contract = require("../../engine/content-contract.js");
const CampaignCollections = require("../../engine/campaign-collections.js");
const { given } = require("./common.js");
const pairs = (map, name, value) => Object.keys(map).sort().map(k => ({ [name]: k, [value]: map[k] }));

// storage: an open database, from sqlite/client.js
function create(storage) {
  const ask = (op, args) => storage.call(op, given(args));

  // Someone whose work is kept here. The same principal may keep several. Answers { creatorId }.
  async function addCreator({ principal, name, url, request }) {
    return { creatorId: (await ask("creator.add", { principal, name, url, request })).ref };
  }

  // The creators a person looks after, the oldest first: [{ creatorId, name, url }].
  const listCreators = ({ principal }) => ask("creator.list", { principal });

  // Says that a file is stored, for the creator who handed it in. Only for what the server has written to the disk, hashed and
  // measured itself: never with values from a pack.
  async function recordAsset({ principal, creatorId, digest, bytes, mime, width, height, request }) {
    await ask("asset.record", { principal, creatorId, digest, bytes, mime, width, height, request });
  }

  // Checks a parsed pack file and keeps it as a release. Answers { release, status, findings }: status is "published", "unchanged"
  // (this creator had it already) or "refused", with release null and nothing kept.
  // validators, builtIn: as for checkPack. references: { <kind>: entry => [{ ref, relation, path }] }, the builders' readers of the
  // references inside an entry; path is where it stands in the entry. dependencies: { "<source id>": releaseId } when there is a choice.
  // request: an id of this request, the same when it is sent again.
  async function publish(value, { principal, creatorId, request, validators, references = {}, dependencies = {}, builtIn = false }) {
    const { pack, findings } = Contract.checkPack(value, { validators, builtIn });
    if (!pack) return { release: null, status: "refused", findings };
    const at = places(value), edges = [], broken = [];
    for (const e of pack.entries) if (Object.hasOwn(references, e.kind)) {
      const from = Contract.formatKey({ namespace: Contract.namespaceOf(pack.source.id), kind: e.kind, id: e.id }), rows = read(references[e.kind], { ...e, key: from });
      if (rows) for (const r of rows) edges.push({ from, ...r });
      else broken.push({ severity: "error", code: "VALIDATOR_FAILED", path: "", message: "The references of this entry could not be read. That is a fault in the application, not in the pack.", index: at.entries.get(from), entry: from });
    }
    if (broken.length) return { release: null, status: "refused", findings: [...broken.slice(0, Contract.LIMITS.findings), ...findings] };
    const done = await ask("release.publish", { principal, creatorId, request, builtIn, pack: Contract.canonicalJson(pack), choose: pairs(dependencies, "source", "releaseId"), edges });
    return { release: done.ref, status: done.status, findings: [...done.findings.map(f => at.original(f, pack)), ...findings] };
  }

  // One release with its license, dependencies, files and the list of its definitions, or null. dmOnly is told, not hidden: what
  // is sent to a player is the caller's to filter.
  const readRelease = (releaseId, { principal, gameId, shared } = {}) => ask("release.read", { releaseId, principal, gameId, shared });

  // The collections for a ruleset that the reader may see, by name, each with its releases, the newest first. shared: the reader is a DM of
  // this server, who also sees what other keepers share. keeper is the principal who keeps it: not for a screen.
  const listCollections = ({ ruleset, principal, gameId, shared, limit, offset }) => ask("collection.list", { ruleset, principal, gameId, shared, limit, offset });
  // Lets the other DMs of this server read and use a collection, or no longer. Answers false when this principal does not keep it.
  const shareCollection = ({ principal, sourceKey, shared }) => ask("source.share", { principal, sourceKey, shared });

  // One definition of one release, or null. The key alone does not say which.
  const readDefinition = ({ key, releaseId }, { principal, gameId } = {}) => ask("definition.read", { key, releaseId, principal, gameId });

  // The entries of one kind in a game, by name: [{ key, kind, name, dmOnly, releaseId, sourceId, collection, details, lists }]. details has the columns of
  // the kind's table, lists the rows of the tables beside it. Only from the releases the game uses. role: "dm" or "player"; a player, which is
  // what it means when missing, never gets an entry that is for the DM only. filters, by kind: spell { level, school, class, ritual,
  // concentration }, monster { type, size, class, challenge, challengeFrom, challengeTo } with a challenge as "1/4", magic-item { rarity,
  // attunement }, npc { race, class }, subclass { class }, subrace { race }, weapon and armor { category }. text is a part of the name.
  const findDefinitions = ({ gameId, role, kind, text, filters, limit, offset }) => ask("definition.find", { gameId, role, kind, text, filters, limit, offset });

  // Whether the detail tables say what the definitions say: { ok, releases, wrong }.
  const checkDetails = () => ask("content.check", {});

  // A release as the pack it was: { pack, text, digest, shareable }, or null. Only for its keeper; being in a game that uses it is
  // not enough, unless the server names that game as playedIn: then the server reads it for that game's play, and gives it to nobody. shareable is false when its license or that of one of its files does not let it be passed on.
  async function exportRelease(releaseId, { principal, playedIn }) {
    const r = await ask("release.export", { releaseId, principal, playedIn });
    if (!r) return null;
    const pack = JSON.parse(r.text);
    if (Contract.packDigest(pack, { builtIn: r.type === "built-in" }) !== r.digest) throw new StorageError("DATABASE_DAMAGED", "The release " + releaseId + " is not what was published.");
    return { pack, text: r.text, digest: r.digest, shareable: [pack, ...pack.assets].every(x => Contract.mayRedistribute(x.license)) };
  }

  // Makes these releases the ones a game uses, in place of what it used. All or none: a missing dependency, two releases of one
  // collection or a key that means two things is refused. choose: { "<key>": releaseId } for such a key. shared: as for listCollections.
  // from: a game this one is a copy of, which may use what that one uses, and has switched off what that one has. takeOut: a DM chose this
  // list, so the homebrew that was in the game and is not in it stays switched off. Answers { status, findings }.
  async function setGameReleases({ gameId, epoch = 1, principal, releases, choose = {}, request, shared, from, takeOut }) {
    const { status, findings } = await ask("game.use", { gameId, epoch, principal, shared, from, takeOut, releases, choose: pairs(choose, "key", "releaseId"), request });
    return { status, findings };
  }

  // { releases, bindings, off }: what a game uses, the release behind each key, and the collections switched off for it. For someone the server let into the game.
  const readGameContent = gameId => ask("game.content", { gameId });

  // Names the collections of a campaign: [{ sourceKey, required, releaseId }], in place of those it named. It makes the campaign's
  // record the first time. Answers { campaignKey, status, findings }.
  async function setCampaign({ principal, creatorId, campaignId, title, ruleset, collections = [], request }) {
    const rows = Array.isArray(collections) ? collections.map(c => given({ sourceKey: c?.sourceKey, releaseId: c?.releaseId, required: c?.required ?? true })) : collections;
    const { ref, status, findings } = await ask("campaign.set", { principal, creatorId, campaignId, title, ruleset, collections: rows, request });
    return { campaignKey: ref, status, findings };
  }
  // The same from a manifest as engine/campaign-manifest.js reads it: the collections it names are looked up among those the person
  // may use. One that is not there, or not in an accepted version, is left out; choose ({ "<source id>": sourceKey }) decides between
  // two of one id. Answers as setCampaign does, with a warning for each required one left out.
  async function setCampaignFromManifest(manifest, { principal, creatorId, choose, request }) {
    const { id: campaignId, title, ruleset } = manifest, listed = [], limit = 200;
    for (let page; !page || page.length === limit;) { page = await listCollections({ ruleset, principal, limit, offset: listed.length }); listed.push(...page); }
    const { collections, findings } = CampaignCollections.forDatabase(manifest.collections || [], ruleset, listed, choose);
    const done = await setCampaign({ principal, creatorId, campaignId, title, ruleset, collections, request });
    return { ...done, findings: [...done.findings, ...findings] };
  }
  const readCampaign = (campaignKey, { principal }) => ask("campaign.read", { campaignKey, principal });

  return Object.freeze({ addCreator, listCreators, recordAsset, publish, readRelease, listCollections, shareCollection, readDefinition, findDefinitions, checkDetails, exportRelease, setGameReleases, readGameContent, setCampaign, setCampaignFromManifest, readCampaign });
}

// The references one reader finds in an entry, in their normal form, or null when it fails or answers something else.
function read(reader, { key, kind, id, name, dmOnly = false, data }) {
  try {
    return reader(structuredClone({ key, kind, id, name, dmOnly, data })).map(({ ref, relation, path = "" }) => {
      const to = Contract.parseKey(ref);
      if (!to || !/^[a-z][a-z0-9-]{0,79}$/.test(relation) || typeof path !== "string" || path.length > 1000 || !/^(\/([^~/]|~[01])*)*$/.test(path)) throw new TypeError("Not a reference");
      return { relation, to: Contract.formatKey(to), ...(path && { path }) };
    });
  } catch { return null; }
}

// The database sees the normal pack, whose rows are sorted. A finding names the place in the file as it was sent.
function places(value) {
  const at = (rows, name) => new Map((Array.isArray(rows) ? rows : []).map((r, i) => [name(r), i]));
  const entries = at(value.entries, e => Contract.formatKey({ namespace: Contract.namespaceOf(value.source.id), kind: e.kind, id: e.id }));
  const lists = { dependencies: at(value.dependencies, d => d.source), assets: at(value.assets, a => a.digest) }, names = { dependencies: "source", assets: "digest" };
  const original = (f, pack) => f.entry ? { ...f, index: entries.get(f.entry) }
    : { ...f, path: f.path.replace(/^\/(dependencies|assets)\/(\d+)/, (_, list, i) => `/${list}/${lists[list].get(pack[list][i][names[list]])}`) };
  return { entries, original };
}

module.exports = { create };
