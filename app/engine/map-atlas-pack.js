"use strict";
// The drawings of a campaign, in its folder (docs/map-publishing.md, "In a campaign"): how a Create session's map projects are written
// there, and how they are read back in another. The folder is private: server.js serves nothing of it.
//   content/atlas/atlas.json                       the projects, their boards, which map each became, and what is known of the pictures
//   content/atlas/boards/<project>-<board>.json    a drawing (engine/scene-model.js), as it was last saved, without its undo
//   content/atlas/templates/<project>.json         what the project keeps to be put down again
//   content/atlas/pictures/<digest>.<ext>          a picture of the DM's own
//   content/atlas/travel.json                      the region maps the game plays (engine/atlas-travel.js)
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const SceneModel = require("./scene-model.js");
const { checkLicense, checkArt } = require("./map-kits.js");
const Atlas = require("./atlas.js");
const AtlasTravel = require("./atlas-travel.js");

const FOLDER = "content/atlas", FORMAT = "diabolic-vtt-map-atlas", ID = /^[a-z0-9][a-z0-9-]{0,39}$/, EXT = Object.freeze({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" });
const LIMITS = Object.freeze({ projects: 100, boards: 100, pictures: 100, listBytes: 2e6, drawingBytes: 16e6, pictureBytes: 20e6, templateBytes: 25e6 });
const isRecord = o => !!o && typeof o === "object" && !Array.isArray(o);
const no = m => { throw new Error(m); };
const line = (v, max, what) => typeof v === "string" && v.length > 0 && v.length <= max && !/[\x00-\x1f\x7f<>]/.test(v) ? v : no(what + " cannot be used");
const some = (v, max, what) => Array.isArray(v) && v.length <= max ? v : no(what + " is not a list of at most " + max);
const json = v => JSON.stringify(v, null, 2) + "\n";

// projects: [{ id, name, boards: [{ id, name, scene, published? }], pictures: [{ digest, mime, ..., read() }] }]. The same projects always
// give the same files. dir: the campaign folder being made; what it held of this is replaced. travel: the released region maps.
// dir may also be a function that takes the name of each file under content/atlas and its bytes (engine/homebrew-rooms.js makes a ZIP so).
function write(dir, projects, travel = []) {
  if (typeof dir === "function") return put(dir, projects);
  const root = path.join(dir, ...FOLDER.split("/")); fs.rmSync(root, { recursive: true, force: true });
  if (travel.length) { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(path.join(root, "travel.json"), AtlasTravel.write([...travel].sort((a, b) => (a.id < b.id ? -1 : 1)))); }
  if (!projects.length) return;
  put((rel, data) => { const file = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); }, projects);
}
function put(save, projects) {
  const list = [...projects].sort((a, b) => (a.id < b.id ? -1 : 1)).map(p => ({ id: p.id, name: p.name, ...(p.atlas ? { atlas: p.atlas } : {}),
    boards: p.boards.map(({ scene, ...b }) => { save("boards/" + p.id + "-" + b.id + ".json", json(scene)); return b; }),
    pictures: p.pictures.map(({ read, ...a }) => { save("pictures/" + fileOf(a), read()); return a; }) }));
  for (const p of projects) if (p.templates && p.templates.length) save("templates/" + p.id + ".json", json(p.templates));
  save("atlas.json", json({ format: FORMAT, schemaVersion: 1, projects: list }));
}
const fileOf = a => a.digest.slice(7) + "." + EXT[a.mime];

// What a campaign folder holds: the projects as write() takes them, checked, since anybody can have made it. [] when there are none.
// Throws an Error that says what is wrong. The pictures' bytes are checked against their digests. dir may also be a function that gives
// the bytes of a file of content/atlas, or undefined (engine/homebrew-rooms.js reads a ZIP so).
function read(dir) {
  const given = typeof dir === "function", root = given ? "" : path.join(dir, ...FOLDER.split("/")), bytes = (rel, max) => { if (given) { const b = dir(rel); if (!b) throw Object.assign(new Error(rel + " is missing"), { code: "ENOENT" }); return b.length <= max ? b : no(rel + " is not a file of at most " + max / 1e6 + " MB"); } const f = path.join(root, rel), st = fs.lstatSync(f); if (!st.isFile() || st.size > max) no(rel + " is not a file of at most " + max / 1e6 + " MB"); return fs.readFileSync(f); };
  let raw; try { raw = bytes("atlas.json", LIMITS.listBytes); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
  const atlas = JSON.parse(raw.toString("utf8"));
  if (!isRecord(atlas) || atlas.format !== FORMAT) no("atlas.json is not a list of drawings");
  if (atlas.schemaVersion !== 1) no("the drawings need a newer Diabolic VTT");
  const once = (seen, id, what) => { if (typeof id !== "string" || !ID.test(id) || seen.has(id)) no(what + " has an id that cannot be used"); seen.add(id); return id; }, ids = new Set();
  return some(atlas.projects, LIMITS.projects, "projects").map(p => {
    if (!isRecord(p)) no("a project cannot be read");
    const id = once(ids, p.id, "a project"), boards = new Set(), known = new Set();
    const pictures = some(p.pictures, LIMITS.pictures, "pictures").map(a => {
      if (!isRecord(a) || !/^sha256:[0-9a-f]{64}$/.test(a.digest) || !Object.hasOwn(EXT, a.mime) || known.has(a.digest) || ![a.width, a.height].every(n => Number.isInteger(n) && n > 0 && n <= 16000)) no("a picture of " + id + " cannot be read");
      known.add(a.digest); const b = bytes("pictures/" + fileOf(a), LIMITS.pictureBytes);
      if ("sha256:" + crypto.createHash("sha256").update(b).digest("hex") !== a.digest) no("the picture " + fileOf(a) + " is not the one that was saved");
      return { digest: a.digest, mime: a.mime, bytes: b.length, width: a.width, height: a.height, name: line(a.name, 80, "a picture's name"), ...(a.creator !== undefined ? { creator: line(a.creator, 80, "a picture's creator") } : {}), license: checkLicense(a.license), ...(a.art !== undefined ? { art: checkArt(a.art, { bytes: b.length, width: a.width, height: a.height }) } : {}), read: () => b };
    });
    const read = { id, name: line(p.name, 80, "a project's name"), pictures, boards: some(p.boards, LIMITS.boards, "boards").map(b => {
      if (!isRecord(b)) no("a board of " + id + " cannot be read");
      const board = once(boards, b.id, "a board"), name = line(b.name, 80, "a board's name"), scene = SceneModel.validateScene(JSON.parse(bytes("boards/" + id + "-" + board + ".json", LIMITS.drawingBytes).toString("utf8")));
      if (scene.boardId !== board) no("the drawing of " + name + " belongs to another board");
      const on = scene.background && pictures.find(a => a.digest === scene.background.digest);
      if (scene.background && (!on || on.width !== scene.grid.widthPx || on.height !== scene.grid.heightPx)) no("the picture under " + name + " is not there");
      const m = b.published;
      if (m !== undefined && !(isRecord(m) && /^rel_[0-9a-f]{32}$/.test(m.releaseId) && Number.isInteger(m.version) && m.version > 0 && typeof m.current === "boolean" && typeof m.map === "string" && m.map.length <= 1000 && m.map.startsWith("/content/"))) no("the map of " + name + " cannot be read");
      return { id: board, name, scene, ...(m ? { published: { releaseId: m.releaseId, version: m.version, name: line(m.name, 100, "a map's name"), map: m.map, current: m.current } } : {}) };
    }) };
    let kept = null; try { kept = bytes("templates/" + id + ".json", LIMITS.templateBytes); } catch (e) { if (e.code !== "ENOENT") throw e; }
    if (kept) read.templates = some(JSON.parse(kept.toString("utf8")), 100, "templates"); // engine/map-drafts.js adopt() checks each
    return p.atlas === undefined ? read : { ...read, atlas: Atlas.validate(p.atlas, new Map(read.boards.map(b => [b.id, b.scene.grid]))) };
  });
}
// The released region maps in a campaign folder, checked: [] when there are none. Throws an Error that says what is wrong.
function travel(dir) {
  const file = path.join(dir, ...FOLDER.split("/"), "travel.json"); let st; try { st = fs.lstatSync(file); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
  if (!st.isFile() || st.size > LIMITS.listBytes) no("travel.json is not a file of at most " + LIMITS.listBytes / 1e6 + " MB");
  return AtlasTravel.read(JSON.parse(fs.readFileSync(file, "utf8")));
}
// The pictures nobody has said may be passed on: their names. A campaign with one does not leave the server.
const withheld = projects => [...new Set(projects.flatMap(p => p.pictures.filter(a => !["allowed", "with-attribution"].includes(a.license.redistribution)).map(a => a.name)))];

module.exports = { FOLDER, write, read, travel, withheld };
