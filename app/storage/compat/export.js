"use strict";
// Writes a database back as today's files, in a new folder that this version of the server, and an older one, can start on.
// What the database keeps as rows is put together again here and nowhere else; import.js reads its own work back with the same.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");
const { StorageError } = require("../contract.js");
const Assets = require("../sqlite/assets.js");
const Collections = require("../sqlite/collections.js");
const Direct = require("../sqlite/direct.js");
const Generations = require("../sqlite/generations.js");
const Games = require("../repositories/games.js");
const Setups = require("../repositories/room-setups.js");
const Files = require("../repositories/files.js");
const Heroes = require("../repositories/saved-heroes.js");
const Imports = require("../repositories/imports.js");
const Documents = require("./documents.js");
const Json = require("./json-text.js");
const Layout = require("./layout.js");
const { look } = require("./discover.js");
const { inPlace } = require("../kept-in-place.js");
const Unsettled = require("../unsettled.js");

// Every file that is made from rows: { path, kind, text, modifiedAt }. modifiedAt is null where the database does not know it.
async function* rowFiles(storage) {
  const games = Games.create(storage), setups = Setups.create(storage), heroes = Heroes.create(storage);
  for (const game of await games.listGames()) {
    const { gameId } = game, places = Layout.placesOf(game), record = Documents.joinRecord({ ...game, ...await games.readAccess(gameId) }), state = await games.readState(gameId);
    if (record !== null) yield { path: places.record, kind: "game-record", text: record, modifiedAt: null };
    if (state) yield { path: places.state, kind: "live-state", text: state.text, modifiedAt: state.savedAt };
    for (const { key } of await setups.listSetups(gameId)) { const s = await setups.readSetup(gameId, key); yield { path: places.setup(key), kind: "room-setup", text: s.text, modifiedAt: s.savedAt }; }
    const names = await setups.listNames(gameId);
    if (names.length) yield { path: places.names, kind: "map-names", text: Documents.joinNames(names), modifiedAt: null };
  }
  const { note } = await games.readActive();
  if (note !== null) yield { path: Layout.ACTIVE, kind: "active-game", text: note, modifiedAt: null };
  for (const { heroId } of await heroes.listHeroes()) { const h = await heroes.readHero(heroId); yield { path: Layout.heroFile(Documents.heroName(heroId)), kind: "saved-hero", text: Documents.joinHero(h), modifiedAt: h.savedAt }; }
}

// What the Workshop has installed goes into a database of its own beside the files, as the Workshop's store makes one when the games are
// files (engine/workshop-library.js): it knows of a game only which versions it uses. Answers { generation, collections, versions, games }, or
// null when nothing is installed. It is complete, and not in use yet. from, stored: the database with the games, and its store of files; own:
// the store of the new one.
async function collectionsAside({ lock, sqlite, from, games, stored, own, installation = crypto.randomUUID() }) {
  const { digest, ...n } = Collections.about(from, games.map(g => g.gameId)) ?? {};
  if (!digest) return null;
  const made = Generations.begin(lock, installation, sqlite);
  try {
    const using = games.filter(g => from.prepare("SELECT 1 FROM game_releases WHERE game_id = ? LIMIT 1").get(g.gameId)), there = Games.create(Direct.over(made.db));
    Collections.copy(from, made.db, (d, bytes) => own.keep(stored.pathOf(d), { digest: d, bytes }));
    own.flush();
    for (const { gameId, ruleset, layout } of using) await there.addGame({ gameId, ruleset, layout });
    Collections.copyUses(from, made.db, using.map(g => g.gameId));
    if (Collections.about(made.db, games.map(g => g.gameId)).digest !== digest) throw new StorageError("DATABASE_DAMAGED", "The installed collections were not written as they are.");
    return { generation: made.finish(), ...n };
  } catch (e) { made.abandon(); throw e; }
}
// The same in a new folder, where it is put in use; without collections the folder gets no database.
async function withCollections(folder, from, games, stored, runtime) {
  if (!Collections.about(from, games.map(g => g.gameId))) return null;
  return Generations.maintain(folder, runtime, async (lock, sqlite) => {
    const { generation, ...n } = await collectionsAside({ lock, sqlite, from, games, stored, own: Assets.create(folder) });
    Generations.activate(lock, folder, generation, sqlite, { recover: true }); // there is no marker yet: the folder is new
    return n;
  });
}

// dataDir: the folder with the database. out: a folder that is not there yet, or is empty. generation: which copy; without it the one in
// use, or the only one. The folder gets its name when everything is in it. Answers { generation, files, bytes, kinds, collections }.
async function exportFiles(dataDir, out, { generation, ...runtime } = {}) {
  const to = path.resolve(out);
  if (fs.existsSync(to) && fs.readdirSync(to).length) throw new StorageError("PRIOR_DATA", "The folder " + to + " is not empty. An export needs one of its own.");
  if (Generations.inspect(dataDir).state === "uninitialised") throw new StorageError("NOT_INITIALISED");
  return Generations.maintain(dataDir, runtime, async (lock, sqlite) => {
    const place = Generations.inspect(dataDir), id = generation || place.generation || (place.generations.length === 1 ? place.generations[0] : "");
    if (!id) throw new StorageError("RECOVERY_NEEDED", "Say which copy: " + place.generations.join(", ") + ".");
    const storage = Direct.open(dataDir, id, sqlite), assets = Assets.create(dataDir), stage = to + ".unfinished-" + crypto.randomBytes(4).toString("hex");
    const report = { generation: id, files: 0, bytes: 0, kinds: {} }, paths = new Set(), unfit = Layout.placer();
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.mkdirSync(stage);
    // a file is never written over another, and never outside the folder
    const put = ({ path: name, kind, modifiedAt, bytes }, write) => {
      const file = path.join(stage, ...name.split("/"));
      if (paths.has(name) || path.relative(stage, file).split(path.sep).join("/") !== name) throw new StorageError("CONSTRAINT", "The path " + JSON.stringify(name) + " cannot be written here.");
      const no = unfit(name);
      if (no) throw new StorageError("CONSTRAINT", "The path " + JSON.stringify(name) + " " + no + ".");
      paths.add(name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      write(file, { flag: "wx", mode: Layout.modeOf(kind) });
      if (modifiedAt !== null) fs.utimesSync(file, new Date(), (modifiedAt + 0.01) / 1000); // the list of backups goes by it; a little more, or the disk rounds it down to the millisecond before
      report.files++; report.bytes += bytes; report.kinds[kind] = (report.kinds[kind] || 0) + 1;
    };
    try {
      const imports = Imports.create(storage), run = await imports.readRun(), dates = new Map();
      if (run) for await (const f of imports.listFiles(run.id)) dates.set(f.path, f.modifiedAt);
      for await (const f of rowFiles(storage)) put({ ...f, modifiedAt: f.modifiedAt ?? dates.get(f.path) ?? null, bytes: Buffer.byteLength(f.text) }, (file, how) => fs.writeFileSync(file, f.text, how));
      // After a server has played from it, the folder beside the database has the files, with what was added and removed since.
      const played = await inPlace(storage);
      if (played && id === place.generation) { // what a stopped server had begun with a folder is ended first, as its next start would
        const rows = new Map((await Games.create(storage).listGames()).map(g => [g.gameId, g]));
        Unsettled.settleAll(path.resolve(dataDir), gameId => (rows.has(gameId) ? JSON.parse(rows.get(gameId).record) : undefined), gameId => rows.get(gameId) ?? null);
      }
      const beside = played ? look(path.resolve(dataDir)) : null;
      if (beside?.refused.length) throw new StorageError("STORAGE_IO", JSON.stringify(beside.refused[0].path) + " cannot be read (" + beside.refused[0].why + ").");
      for (const f of beside?.files.filter(f => !f.database) ?? []) {
        const { kind } = Layout.classify(f.path);
        if (kind !== "temporary") put({ ...f, kind }, (file, how) => { fs.writeFileSync(file, "", how); fs.copyFileSync(f.from, file); });
      }
      if (!played) for await (const f of Files.create(storage).listFiles()) {
        if (f.digest && !assets.sound(f.digest, f.bytes)) throw new StorageError("DATABASE_DAMAGED", "The stored file of " + JSON.stringify(f.path) + " is missing or changed.");
        put(f, (file, how) => { fs.writeFileSync(file, "", how); if (f.digest) fs.copyFileSync(assets.pathOf(f.digest), file); });
      }
      report.collections = await withCollections(stage, storage.db, await Games.create(storage).listGames(), assets, runtime);
      if (fs.existsSync(to)) fs.rmdirSync(to);
      SafeWrite.move(stage, to);
      SafeWrite.flushFolder(path.dirname(to));
    } catch (e) { fs.rmSync(stage, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); throw e; }
    finally { storage.close(); }
    return report;
  });
}

// Compares two data folders file by file: { same, json, left, different, missing, extra }. same: how many are the same to the last byte; json:
// those with another spacing or order of keys and nothing else; the installed collections of both count as one more. left: those of the first that an export leaves out, because they
// say nothing; the other three are lists of paths, and empty when nothing is lost or changed.
function compareFolders(before, after) {
  const of = dir => new Map(look(path.resolve(dir)).files.filter(f => !f.database).map(f => [f.path, f])), a = of(before), b = of(after);
  const games = [...new Set([...a.keys()].map(p => Layout.classify(p)).filter(c => c.gameId && !["other", "temporary"].includes(c.kind)).map(c => c.gameId))], [was, is] = [before, after].map(dir => Collections.look(path.resolve(dir), games));
  const out = { same: 0, json: [], left: [], different: [], missing: [], extra: [...b.keys()].filter(p => !a.has(p)) };
  for (const [name, f] of a) {
    const { kind } = Layout.classify(name), other = b.get(name), json = ["game-record", "saved-hero", "map-names"].includes(kind);
    if (!other) { out[kind === "temporary" || (kind === "map-names" && Json.parse(fs.readFileSync(f.from)).text?.replace(/\s/g, "") === "{}") ? "left" : "missing"].push(name); continue; }
    if (f.bytes === other.bytes && Assets.measure(f.from).digest === Assets.measure(other.from).digest) { out.same++; continue; }
    const [x, y] = json ? [f, other].map(o => Json.parse(fs.readFileSync(o.from))) : [{ problem: "not kept in parts" }];
    out[!x.problem && !y.problem && Json.same(x.value, y.value) ? "json" : "different"].push(name);
  }
  if (was?.digest !== is?.digest) out[!was ? "extra" : !is ? "missing" : "different"].push("db (the installed collections)");
  return out;
}

module.exports = { exportFiles, compareFolders, rowFiles, collectionsAside };
