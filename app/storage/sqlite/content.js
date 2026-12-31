"use strict";
// The SQL behind the content operations of contract.js: creators, collections, releases, campaigns and what a game uses.
// Asked for through repositories/content.js. A "write" looks at everything first and changes something only when there is no
// error; a refusal is an answer with findings of the content contract's shape.
// Who may see a release: whoever looks after its creator, whoever is in a game that uses it, and everyone when it came with
// the program. A DM of this server, whom the server names as one (shared), sees what other keepers share too, and changes none of it.
// Anything else answers exactly like something that is not there, and nothing is ever looked up by a digest.
const crypto = require("node:crypto");
const { StorageError } = require("../contract.js");
const Contract = require("../../engine/content-contract.js");
const Rulesets = require("../../engine/rulesets.js");
const { accepts } = require("../../engine/built-in-packs.js");
const Details = require("./details.js");
const { matchAgain } = require("./game-rows.js");

const now = () => new Date().toISOString();
const newId = prefix => prefix + "_" + crypto.randomBytes(16).toString("hex");
const error = (code, path, message, where) => ({ severity: "error", code, path, message, ...where });
const warning = (code, path, message, where) => ({ severity: "warning", code, path, message, ...where });
const refused = findings => findings.some(f => f.severity === "error");
// as many of each severity as the contract lists
function listed(findings) {
  const max = Contract.LIMITS.findings;
  return ["error", "warning"].flatMap(severity => {
    const all = findings.filter(f => f.severity === severity);
    return all.length <= max ? all : [...all.slice(0, max), { severity, code: "MORE_FINDINGS", path: "", message: "Only the first " + max + " are listed." }];
  });
}

// ---------- stored files ----------
const UNMEASURED = "application/octet-stream";
const assetKey = digest => "sha256/" + digest.slice(7, 9) + "/" + digest.slice(7); // where a stored file is, below db/assets/

// ---------- rulesets ----------
function rulesetOf(id) {
  const r = Rulesets.fromAnySpelling(id);
  if (!r) throw new StorageError("INVALID_ARGUMENT", "The ruleset is not one this version plays.");
  return r;
}
const fileSpelling = databaseId => Rulesets.fromAnySpelling(databaseId)?.id ?? databaseId;
// the ruleset's own row, made when it is first needed; gives the database's spelling
function keepRuleset(db, ruleset) {
  db.prepare("INSERT INTO rulesets (ruleset_id, label, core_namespace) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(ruleset.databaseId, ruleset.label, ruleset.coreNamespace);
  return ruleset.databaseId;
}

// ---------- who may see what ----------
const FROM = " FROM releases r JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE r.published_at IS NOT NULL AND ";
const OWN = "(s.source_type = 'built-in' OR c.principal = :principal)";
const SEEN = "(" + OWN + " OR (:shared = 1 AND s.source_type = 'homebrew' AND s.sharing = 'shared') OR EXISTS (SELECT 1 FROM game_releases g WHERE g.game_id = :gameId AND g.release_id = r.release_id))";
const reader = ({ principal = null, gameId = null, shared = false }) => ({ principal, gameId, shared: Number(shared) });
const RELEASE = "SELECT r.release_id AS releaseId, r.source_key AS sourceKey, r.ruleset_id AS ruleset, r.revision, r.version_label AS version, r.digest, r.published_at AS publishedAt";
const visible = (db, releaseId, who) => db.prepare(RELEASE + ", s.source_id AS sourceId" + FROM + SEEN + " AND r.release_id = :releaseId").get({ ...reader(who), releaseId });

function creatorOf(db, { creatorId, principal }) {
  if (!db.prepare("SELECT 1 FROM creators WHERE creator_id = ? AND principal = ?").get(creatorId, principal)) throw new StorageError("NOT_FOUND", "creator");
}

// ---------- receipts ----------
// Does a request once. act answers { status, ref, findings }. With a request id, what came of it is kept beside the change; the
// same request again gets that answer, and the id with other values is refused. A refusal changed nothing and is not kept.
// what: the values that make it the same request. The caller has checked by now that whoever asks may still do so.
function once(db, op, { principal, request, gameId, epoch }, what, act) {
  if (!request) return act();
  const digest = Contract.digestOf(JSON.stringify([op, what]));
  const before = db.prepare("SELECT request_digest, result_code, result_ref FROM receipts WHERE ifnull(game_id, '') = ? AND ifnull(epoch, 0) = ? AND principal = ? AND command_id = ?")
    .get(gameId ?? "", epoch ?? 0, principal, request);
  if (before && before.request_digest !== digest) throw new StorageError("REQUEST_REUSED");
  if (before) return { status: before.result_code, ref: before.result_ref, findings: [], repeated: true };
  const done = act();
  if (!refused(done.findings)) db.prepare("INSERT INTO receipts (game_id, epoch, principal, command_id, request_digest, result_code, result_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(gameId ?? null, epoch ?? null, principal, request, digest, done.status, done.ref, now());
  return done;
}
const refusal = findings => ({ status: "refused", ref: null, findings: listed(findings) });

// ---------- publishing ----------
function keepLicense(db, { id = null, url = null, attribution = null, redistribution }) {
  const licenseId = "lic_" + Contract.digestOf(JSON.stringify([id, url, attribution, redistribution])).slice(7, 39);
  if (!db.prepare("SELECT 1 FROM content_licenses WHERE license_id = ?").get(licenseId))
    db.prepare("INSERT INTO content_licenses (license_id, label, url, attribution, redistribution) VALUES (?, ?, ?, ?, ?)").run(licenseId, id, url, attribution, redistribution);
  return licenseId;
}

// The release each dependency gets: a published one of that name, version and ruleset that the publisher may see. The newest one of
// the collection, unless choose names another. Two collections of that name are never chosen between here.
function matchDependencies(db, pack, ruleset, { principal, choose }, findings) {
  const chosen = new Map(choose.map(c => [c.source, c.releaseId])), matched = new Map();
  const named = db.prepare(RELEASE + FROM + OWN + " AND s.source_id = :source ORDER BY r.source_key, r.revision DESC");
  pack.dependencies.forEach((d, i) => {
    const all = named.all({ principal, source: d.source }), ours = all.filter(r => r.ruleset === ruleset), want = chosen.get(d.source);
    chosen.delete(d.source);
    const fit = ours.filter(r => accepts(d.source, d.versions, r.version) && (!want || r.releaseId === want));
    if (fit.length && new Set(fit.map(r => r.sourceKey)).size === 1) return void matched.set(d.source, fit[0].releaseId);
    const say = d.required || fit.length || want ? error : warning, name = JSON.stringify(d.source);
    if (fit.length) findings.push(say("DEPENDENCY_AMBIGUOUS", `/dependencies/${i}/source`, `There is more than one collection called ${name}. Choose which one is meant.`));
    else if (want) findings.push(say("DEPENDENCY_MISSING", `/dependencies/${i}`, `The release chosen for ${name} is not there, or is not a version this collection accepts.`));
    else if (ours.length) findings.push(say("DEPENDENCY_VERSION", `/dependencies/${i}/versions`, `The collection ${name} is there, but not in a version this one accepts: ${d.versions.join(", ")}.`));
    else if (all.length) findings.push(say("DEPENDENCY_RULESET", `/dependencies/${i}/source`, `The collection ${name} is for another ruleset.`));
    else findings.push(say("DEPENDENCY_MISSING", `/dependencies/${i}/source`, `The collection ${name} is not installed.`));
    matched.set(d.source, null);
  });
  for (const source of chosen.keys()) findings.push(error("BAD_VALUE", "/dependencies", `A release was chosen for ${JSON.stringify(source)}, which this collection does not need.`));
  return matched;
}

// Each file must have been handed in by the same person. Whether someone else has it is not said.
function checkAssets(db, pack, principal, findings) {
  const held = db.prepare("SELECT b.bytes, b.mime, b.width, b.height FROM asset_blobs b WHERE b.digest = ? AND EXISTS (SELECT 1 FROM asset_refs a JOIN creators c USING (creator_id) WHERE a.digest = b.digest AND c.principal = ?)");
  pack.assets.forEach((a, i) => {
    const blob = held.get(a.digest, principal);
    if (!blob) return void findings.push(error("ASSET_MISSING", `/assets/${i}/digest`, "This file was not handed in with the collection."));
    for (const k of ["bytes", "mime", "width", "height"]) if ((a[k] ?? null) !== blob[k] && !(["width", "height"].includes(k) && a[k] === undefined))
      findings.push(error("ASSET_MISMATCH", `/assets/${i}/${k}`, `The file itself has another ${JSON.stringify(k)} than the collection says.`));
  });
}

// The references that the builders read: each gets the release its key means here.
function resolveEdges(db, pack, matched, edges, findings) {
  const own = Contract.namespaceOf(pack.source.id), needs = new Map(pack.dependencies.map(d => [Contract.namespaceOf(d.source), d]));
  const inside = new Set(pack.entries.map(e => [own, e.kind, e.id].join(":"))), there = db.prepare("SELECT 1 FROM definitions WHERE release_id = ? AND public_id = ?");
  const count = new Map(), out = [];
  for (const { from, relation, to, path = "" } of edges) {
    if (!inside.has(from)) throw new StorageError("INVALID_ARGUMENT", "release.publish: edges.");
    const { namespace, kind } = Contract.parseKey(to) || {}, dependency = needs.get(namespace), release = dependency && matched.get(dependency.source);
    if (namespace === own ? inside.has(to) : release && there.get(release, to)) {
      const position = count.get(from) || 0;
      count.set(from, position + 1);
      out.push({ from, position, relation, release: namespace === own ? null : release, to, kind });
    } else if (dependency && !release) { if (!dependency.required) findings.push(warning("REFERENCE_MISSING", path, `${to} belongs to an optional collection that is not installed.`, { entry: from })); } // a required one has its own finding
    else findings.push(error("REFERENCE_MISSING", path, `${to} is not in this collection or in one it needs.`, { entry: from }));
  }
  return out;
}

const PREPARE = {
  // The pack is read and checked again here, so what the rows say can only come from the text that is kept, and so can its digest.
  "release.publish": args => {
    const { builtIn } = args;
    let pack, digest;
    try {
      pack = Contract.checkPack(JSON.parse(args.pack), { builtIn }).pack;
      if (Contract.canonicalJson(pack) !== args.pack) pack = null;
      digest = Contract.packDigest(pack, { builtIn });
    } catch { throw new StorageError("INVALID_ARGUMENT", "release.publish: the pack is not a checked one in its normal form."); }
    return { ...args, text: args.pack, pack, digest };
  }
};

function publish(db, args) {
  const { principal, creatorId, builtIn, pack, text, digest, choose, edges } = args;
  creatorOf(db, args);
  return once(db, "release.publish", args, { creatorId, builtIn, digest, choose, edges }, () => {
    const rules = rulesetOf(pack.ruleset), ruleset = rules.databaseId, findings = [], id = pack.source.id, uid = pack.source.uid ?? null;
    const source = db.prepare("SELECT source_key AS key, uid FROM content_sources WHERE creator_id = ? AND source_id = ? AND ruleset_id = ?").get(creatorId, id, ruleset);
    const same = source && db.prepare("SELECT release_id AS id FROM releases WHERE source_key = ? AND digest = ?").get(source.key, digest);
    if (same) return { status: "unchanged", ref: same.id, findings };
    const type = Contract.BUILT_IN.includes(id) ? "built-in" : "homebrew";
    if (!source && type === "built-in" && db.prepare("SELECT 1 FROM content_sources WHERE source_id = ? AND ruleset_id = ? AND source_type = 'built-in'").get(id, ruleset))
      findings.push(error("RESERVED_ID", "/source/id", "This collection of the application is kept by another creator."));
    if (source && db.prepare("SELECT 1 FROM releases WHERE source_key = ? AND version_label = ?").get(source.key, pack.packVersion))
      findings.push(error("VERSION_REUSED", "/packVersion", `Version ${pack.packVersion} is already published with other contents. Give this one a new version label.`));
    // the uid says "the same collection as before": with another id, or against the uid it had, that is not so
    const other = uid && db.prepare("SELECT source_id AS id FROM content_sources WHERE creator_id = ? AND uid = ? AND ruleset_id = ?").get(creatorId, uid, ruleset);
    if ((other && other.id !== id) || (source?.uid && uid && source.uid !== uid)) findings.push(error("SOURCE_CONFLICT", "/source/uid", other && other.id !== id ? `This is the uid of the collection ${JSON.stringify(other.id)}.` : "The collection of this name has another uid."));
    const matched = matchDependencies(db, pack, ruleset, args, findings);
    checkAssets(db, pack, principal, findings);
    const links = resolveEdges(db, pack, matched, edges, findings);
    if (refused(findings)) return refusal(findings);

    keepRuleset(db, rules);
    // whether other DMs may use it is for its keeper to say (source.share), not for the file: private at first, and a new version changes nothing
    const key = source?.key ?? newId("src"), at = now(), { name = id, url = null } = pack.source, sharing = type === "built-in" ? "shared" : "private";
    if (source) db.prepare("UPDATE content_sources SET name = ?, url = ?, uid = ifnull(?, uid) WHERE source_key = ?").run(name, url, uid, key);
    else db.prepare("INSERT INTO content_sources (source_key, creator_id, ruleset_id, source_id, namespace, source_type, uid, name, url, sharing, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(key, creatorId, ruleset, id, Contract.namespaceOf(id), type, uid, name, url, sharing, at);
    const release = Contract.releaseId(key, pack.ruleset, digest), revision = db.prepare("SELECT ifnull(max(revision), 0) + 1 AS n FROM releases WHERE source_key = ?").get(key).n;
    db.prepare("INSERT INTO releases (release_id, source_key, ruleset_id, revision, version_label, digest, format, license_id, pack) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(release, key, ruleset, revision, pack.packVersion, digest, pack.schemaVersion, keepLicense(db, pack.license), text);
    const need = db.prepare("INSERT INTO release_dependencies (release_id, source_id, ruleset_id, versions, required, matched_release_id) VALUES (?, ?, ?, ?, ?, ?)");
    for (const d of pack.dependencies) need.run(release, d.source, ruleset, JSON.stringify(d.versions), Number(d.required), matched.get(d.source));
    const file = db.prepare("INSERT INTO asset_refs (ref_id, digest, creator_id, release_id, license_id) VALUES (?, ?, ?, ?, ?)");
    for (const a of pack.assets) file.run(release + "/" + a.digest, a.digest, creatorId, release, keepLicense(db, a.license));
    const define = db.prepare("INSERT INTO definitions (release_id, public_id, kind, name, dm_only, format, body) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const e of pack.entries) define.run(release, [Contract.namespaceOf(id), e.kind, e.id].join(":"), e.kind, e.name, Number(!!e.dmOnly), pack.schemaVersion, JSON.stringify(e.data));
    const link = db.prepare("INSERT INTO definition_edges (release_id, public_id, position, relation, to_release_id, to_public_id, to_kind) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const l of links) link.run(release, l.from, l.position, l.relation, l.release ?? release, l.to, l.kind);
    Details.write(db, release);
    db.prepare("UPDATE releases SET published_at = ? WHERE release_id = ?").run(at, release); // from here on it cannot change
    return { status: "published", ref: release, findings: listed(findings) };
  });
}

// ---------- games ----------
// Puts a whole set of releases in a game, in place of the set it had. choose says whose definition a key means when two have it.
function use(db, args) {
  const { gameId, epoch, releases, choose, takeOut = false, from = null } = args, game = db.prepare("SELECT epoch FROM games WHERE game_id = ?").get(gameId);
  if (!game) throw new StorageError("NOT_FOUND", "game");
  if (game.epoch !== epoch) throw new StorageError("GAME_CHANGED");
  return once(db, "game.use", args, { releases, choose }, () => {
    const findings = [], rows = new Map(), sources = new Map();
    releases.forEach((id, i) => {
      const r = visible(db, id, args) || (args.from && visible(db, id, { gameId: args.from })); // from: the game this one is a copy of
      if (!r) findings.push(error("RELEASE_UNKNOWN", `/releases/${i}`, "This release is not there."));
      else if (sources.has(r.sourceKey)) findings.push(error("COLLECTION_TWICE", `/releases/${i}`, "A game uses one release of a collection at a time."));
      else { rows.set(id, r); sources.set(r.sourceKey, r); }
    });
    if (new Set([...rows.values()].map(r => r.ruleset)).size > 1) findings.push(error("RULESET_MISMATCH", "/releases", "A game uses collections of one ruleset."));
    const needs = db.prepare("SELECT d.source_id AS source, d.versions, m.source_key AS sourceKey FROM release_dependencies d JOIN releases m ON m.release_id = d.matched_release_id WHERE d.release_id = ? AND d.required = 1 ORDER BY d.source_id");
    releases.forEach((id, i) => {
      if (rows.has(id)) for (const d of needs.all(id)) if (!accepts(d.source, JSON.parse(d.versions), sources.get(d.sourceKey)?.version))
        findings.push(error("DEPENDENCY_MISSING", `/releases/${i}`, `It needs the collection ${JSON.stringify(d.source)}, version ${JSON.parse(d.versions).join(" or ")}, in the same game.`));
    });
    const chosen = new Map(choose.map(c => [c.key, c.releaseId])), keys = new Map(), has = db.prepare("SELECT public_id AS key, kind FROM definitions WHERE release_id = ? ORDER BY public_id");
    for (const id of rows.keys()) for (const { key, kind } of has.all(id)) keys.set(key, [...(keys.get(key) || []), { id, kind }]);
    const bindings = [];
    for (const [key, from] of keys) {
      const one = chosen.has(key) ? from.find(f => f.id === chosen.get(key)) : from.length === 1 ? from[0] : null;
      if (one) bindings.push([key, one]);
      else if (!chosen.has(key)) findings.push(error("KEY_CONFLICT", "/choose", "Two collections of this game have this key. Choose which one is meant.", { entry: key }));
    }
    for (const [key, id] of chosen) if (!keys.get(key)?.some(f => f.id === id)) findings.push(error("BAD_VALUE", "/choose", "The chosen release is not in this game, or does not have this key.", { entry: key }));
    if (refused(findings)) return refusal(findings);
    // the homebrew a DM gave the game before this change: what of it they take out now stays switched off (game_collections_off)
    const before = takeOut ? db.prepare("SELECT g.source_key AS key FROM game_releases g JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE g.game_id = ? AND s.source_type = 'homebrew' AND c.principal <> 'system:campaigns'").all(gameId) : [];
    db.prepare("DELETE FROM game_bindings WHERE game_id = ?").run(gameId);
    db.prepare("DELETE FROM game_releases WHERE game_id = ?").run(gameId);
    const put = db.prepare("INSERT INTO game_releases (game_id, release_id, source_key, ruleset_id) VALUES (?, ?, ?, ?)"), bind = db.prepare("INSERT INTO game_bindings (game_id, public_id, release_id, kind) VALUES (?, ?, ?, ?)");
    for (const r of rows.values()) put.run(gameId, r.releaseId, r.sourceKey, r.ruleset);
    const off = db.prepare("INSERT INTO game_collections_off (game_id, source_key) VALUES (?, ?) ON CONFLICT DO NOTHING");
    for (const { key } of before) if (!sources.has(key)) off.run(gameId, key);
    if (from) for (const r of db.prepare("SELECT source_key AS key FROM game_collections_off WHERE game_id = ?").all(from)) off.run(gameId, r.key); // a copy keeps them off too
    for (const key of sources.keys()) db.prepare("DELETE FROM game_collections_off WHERE game_id = ? AND source_key = ?").run(gameId, key);
    for (const [key, { id, kind }] of bindings) bind.run(gameId, key, id, kind);
    matchAgain(db, gameId);
    return { status: "set", ref: gameId, findings };
  });
}

// ---------- campaigns ----------
function setCampaign(db, args) {
  const { principal, creatorId, campaignId, title, collections } = args, rules = rulesetOf(args.ruleset), ruleset = rules.databaseId;
  creatorOf(db, args);
  return once(db, "campaign.set", args, { creatorId, campaignId, title, ruleset, collections }, () => {
    const findings = [], seen = new Set(), before = db.prepare("SELECT campaign_key AS key, ruleset_id AS ruleset FROM campaigns WHERE creator_id = ? AND campaign_id = ?").get(creatorId, campaignId);
    if (before && before.ruleset !== ruleset) findings.push(error("RULESET_MISMATCH", "/ruleset", "The ruleset of a campaign does not change."));
    const find = db.prepare("SELECT s.ruleset_id AS ruleset FROM content_sources s JOIN creators c USING (creator_id) WHERE s.source_key = :sourceKey AND " + OWN);
    collections.forEach((c, i) => {
      const s = find.get({ sourceKey: c.sourceKey, principal });
      if (!s) findings.push(error("COLLECTION_UNKNOWN", `/collections/${i}/sourceKey`, "This collection is not there."));
      else if (s.ruleset !== ruleset) findings.push(error("RULESET_MISMATCH", `/collections/${i}/sourceKey`, "This collection is for another ruleset than the campaign."));
      else if (seen.has(c.sourceKey)) findings.push(error("COLLECTION_TWICE", `/collections/${i}/sourceKey`, "This collection is named twice."));
      else if (c.releaseId && visible(db, c.releaseId, { principal })?.sourceKey !== c.sourceKey) findings.push(error("RELEASE_UNKNOWN", `/collections/${i}/releaseId`, "This collection has no such release."));
      seen.add(c.sourceKey);
    });
    if (refused(findings)) return refusal(findings);
    keepRuleset(db, rules);
    const key = before?.key ?? newId("cam");
    if (before) db.prepare("UPDATE campaigns SET title = ? WHERE campaign_key = ?").run(title, key);
    else db.prepare("INSERT INTO campaigns (campaign_key, creator_id, campaign_id, ruleset_id, title, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(key, creatorId, campaignId, ruleset, title, now());
    db.prepare("DELETE FROM campaign_sources WHERE campaign_key = ?").run(key);
    const put = db.prepare("INSERT INTO campaign_sources (campaign_key, source_key, ruleset_id, required, release_id) VALUES (?, ?, ?, ?, ?)");
    for (const c of collections) put.run(key, c.sourceKey, ruleset, Number(c.required), c.releaseId ?? null);
    return { status: "set", ref: key, findings };
  });
}

// ---------- reading ----------
const LICENSE = "l.label AS id, l.url, l.attribution, l.redistribution";
const license = ({ id, url, attribution, redistribution }) => ({ ...(id && { id }), ...(url && { url }), ...(attribution && { attribution }), redistribution });
const plain = r => ({ ...r, ruleset: fileSpelling(r.ruleset) });

const HANDLERS = {
  "creator.add": (db, args) => once(db, "creator.add", args, { name: args.name, url: args.url ?? null }, () => {
    const id = newId("cre");
    db.prepare("INSERT INTO creators (creator_id, principal, name, url, created_at) VALUES (?, ?, ?, ?, ?)").run(id, args.principal, args.name, args.url ?? null, now());
    return { status: "added", ref: id, findings: [] };
  }),
  "creator.list": (db, { principal }) => db.prepare("SELECT creator_id AS creatorId, name, url FROM creators WHERE principal = ? ORDER BY created_at, creator_id").all(principal).map(c => ({ ...c })),
  // The bytes are on the disk already, and were read and measured by the server: nothing here is taken from a pack.
  "asset.record": (db, args) => {
    const { creatorId, digest, bytes, mime, width = null, height = null } = args;
    creatorOf(db, args);
    return once(db, "asset.record", args, { creatorId, digest, bytes, mime, width, height }, () => {
      const ref = creatorId + "/" + digest;
      // a file that an import took over has not been measured yet (sqlite/saved-games.js)
      db.prepare("UPDATE asset_blobs SET mime = ?, width = ?, height = ? WHERE digest = ? AND bytes = ? AND mime = ? AND width IS NULL").run(mime, width, height, digest, bytes, UNMEASURED);
      const blob = db.prepare("SELECT bytes, mime, width, height FROM asset_blobs WHERE digest = ?").get(digest);
      if (blob && (blob.bytes !== bytes || blob.mime !== mime || blob.width !== width || blob.height !== height)) throw new StorageError("CONSTRAINT", "The file was measured differently before.");
      if (!blob) db.prepare("INSERT INTO asset_blobs (digest, bytes, mime, width, height, relative_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(digest, bytes, mime, width, height, assetKey(digest), now());
      if (!db.prepare("SELECT 1 FROM asset_refs WHERE ref_id = ?").get(ref)) db.prepare("INSERT INTO asset_refs (ref_id, digest, creator_id) VALUES (?, ?, ?)").run(ref, digest, creatorId);
      return { status: "recorded", ref, findings: [] };
    });
  },
  "release.publish": publish,
  "release.read": (db, args) => {
    const id = args.releaseId, r = visible(db, id, args);
    if (!r) return null;
    const about = db.prepare("SELECT s.name, s.namespace, s.source_type AS type, s.sharing, c.name AS creator FROM content_sources s JOIN creators c USING (creator_id) WHERE s.source_key = ?").get(r.sourceKey);
    return { ...plain(r), ...about,
      license: license(db.prepare("SELECT " + LICENSE + " FROM releases r JOIN content_licenses l USING (license_id) WHERE r.release_id = ?").get(id)),
      dependencies: db.prepare("SELECT source_id AS source, versions, required, matched_release_id AS releaseId FROM release_dependencies WHERE release_id = ? ORDER BY source_id").all(id)
        .map(d => ({ ...d, versions: JSON.parse(d.versions), required: d.required === 1 })),
      assets: db.prepare("SELECT a.digest, b.mime, b.bytes, b.width, b.height, " + LICENSE + " FROM asset_refs a JOIN asset_blobs b USING (digest) JOIN content_licenses l USING (license_id) WHERE a.release_id = ? ORDER BY a.digest").all(id)
        .map(a => ({ digest: a.digest, mime: a.mime, bytes: a.bytes, ...(a.width && { width: a.width, height: a.height }), license: license(a) })),
      definitions: db.prepare("SELECT public_id AS key, kind, name, dm_only AS dmOnly FROM definitions WHERE release_id = ? ORDER BY public_id").all(id).map(d => ({ ...d, dmOnly: d.dmOnly === 1 })) };
  },
  "release.export": (db, args) => {
    const r = db.prepare("SELECT r.pack AS text, r.digest, r.version_label AS version, s.source_type AS type" + FROM + SEEN + " AND r.release_id = :releaseId").get({ ...reader({ principal: args.principal, gameId: args.playedIn }), releaseId: args.releaseId });
    return r ? { ...r } : null;
  },
  // Whether the other DMs of this server may read and use a collection. Only its keeper says so. What a game uses of it, it keeps.
  "source.share": (db, { principal, sourceKey, shared }) => Number(db.prepare("UPDATE content_sources SET sharing = ? WHERE source_key = ? AND source_type = 'homebrew' AND creator_id IN (SELECT creator_id FROM creators WHERE principal = ?)").run(shared ? "shared" : "private", sourceKey, principal).changes) === 1,
  "collection.list": (db, args) => {
    const ruleset = rulesetOf(args.ruleset).databaseId, who = reader(args);
    const found = db.prepare("SELECT s.source_key AS sourceKey, s.source_id AS sourceId, s.namespace, s.name, s.source_type AS type, s.sharing, s.url, c.name AS creator, c.principal AS keeper, s.ruleset_id AS ruleset FROM content_sources s JOIN creators c USING (creator_id)"
      + " WHERE s.ruleset_id = :ruleset AND EXISTS (SELECT 1 FROM releases r WHERE r.source_key = s.source_key AND r.published_at IS NOT NULL AND " + SEEN + ") ORDER BY s.name COLLATE NOCASE, s.source_key LIMIT :limit OFFSET :offset")
      .all({ ...who, ruleset, limit: args.limit ?? 100, offset: args.offset ?? 0 });
    const releases = db.prepare("SELECT r.release_id AS releaseId, r.version_label AS version, r.revision, r.digest, r.published_at AS publishedAt" + FROM + SEEN + " AND r.source_key = :sourceKey ORDER BY r.revision DESC");
    return found.map(s => ({ ...plain(s), releases: releases.all({ ...who, sourceKey: s.sourceKey }).map(r => ({ ...r })) }));
  },
  "definition.read": (db, args) => {
    const r = visible(db, args.releaseId, args), key = Contract.parseKey(args.key);
    const d = r && key && db.prepare("SELECT public_id AS key, kind, name, dm_only AS dmOnly, body FROM definitions WHERE release_id = ? AND public_id = ?").get(args.releaseId, Contract.formatKey(key));
    if (!d) return null;
    const { body, ...rest } = d;
    return { ...rest, dmOnly: d.dmOnly === 1, data: JSON.parse(body), ruleset: fileSpelling(r.ruleset), sourceKey: r.sourceKey, pin: { ref: d.key, release: r.releaseId, digest: r.digest },
      references: db.prepare("SELECT relation, to_public_id AS ref, to_release_id AS release FROM definition_edges WHERE release_id = ? AND public_id = ? ORDER BY position").all(args.releaseId, d.key).map(e => ({ ...e })) };
  },
  "game.use": use,
  "game.content": (db, { gameId }) => ({
    releases: db.prepare("SELECT g.release_id AS releaseId, g.source_key AS sourceKey, s.source_id AS sourceId, s.name, r.version_label AS version, r.digest, g.ruleset_id AS ruleset, c.principal = 'system:campaigns' AS made FROM game_releases g JOIN releases r USING (release_id) JOIN content_sources s ON s.source_key = g.source_key JOIN creators c USING (creator_id) WHERE g.game_id = ? ORDER BY s.source_id, g.release_id").all(gameId).map(({ made, ...r }) => ({ ...plain(r), ...(made && { made: true }) })),
    bindings: db.prepare("SELECT public_id AS key, release_id AS releaseId FROM game_bindings WHERE game_id = ? ORDER BY public_id").all(gameId).map(b => ({ ...b })),
    off: db.prepare("SELECT source_key AS key FROM game_collections_off WHERE game_id = ? ORDER BY source_key").all(gameId).map(r => r.key)
  }),
  "campaign.set": setCampaign,
  "campaign.read": (db, { principal, campaignKey }) => {
    const c = db.prepare("SELECT m.campaign_key AS campaignKey, m.campaign_id AS campaignId, m.creator_id AS creatorId, m.title, m.ruleset_id AS ruleset FROM campaigns m JOIN creators c USING (creator_id) WHERE m.campaign_key = ? AND c.principal = ?").get(campaignKey, principal);
    return c ? { ...plain(c), collections: db.prepare("SELECT k.source_key AS sourceKey, s.source_id AS sourceId, s.name, k.required, k.release_id AS releaseId FROM campaign_sources k JOIN content_sources s USING (source_key) WHERE k.campaign_key = ? ORDER BY s.source_id, k.source_key").all(campaignKey)
      .map(k => ({ ...k, required: k.required === 1 })) } : null;
  }
};

module.exports = { HANDLERS, PREPARE, UNMEASURED, assetKey, rulesetOf, keepRuleset, fileSpelling };
