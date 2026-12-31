"use strict";
// Map projects and the drafts of their boards (docs/map-drafts.md): who may open one, one edit after another, undo and redo, and
// what a repeated or an out-of-date request gets. Storage is behind `store` (engine/map-draft-files.js). server.js finds out who
// asks. A draft is never seen by players and never touches the game.
const crypto = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const SceneModel = require("./scene-model.js");
const SceneCommands = require("./scene-commands.js");
const Geometry = require("./scene-geometry.js");
const MapKits = require("./map-kits.js");
const SceneCompile = require("./scene-compile.js");
const MapReach = require("./map-reach.js");
const VisionRuntime = require("./vision-runtime.js");
const Elevation = require("./elevation.js");
const Atlas = require("./atlas.js");

const LIMITS = Object.freeze({ projects: 100, libraryProjects: 500, boards: 100, undo: 100, undoBytes: 4 * 1024 * 1024, receipts: 256, edits: 64, editBytes: 1024 * 1024, open: 8, leaseMs: 60000,
  releases: 500, assets: 100, assetBytes: 20e6, allAssetBytes: 500e6, templates: 100, templateThings: 900, templateBytes: 200 * 1024 });
// The owner of the maps that belong to no game: those of the Map Builder's own page (docs/map-library.md). No game can have this id.
const LIBRARY = "@library";
const OPERATION = /^[A-Za-z0-9_-]{1,64}$/, FORMAT = "diabolic-vtt-map-draft";

class DraftError extends Error {
  constructor(status, code, message, details) { super(message); this.name = "DraftError"; this.status = status; this.code = code; this.details = details; }
}
const refuse = (status, code, message, details) => { throw new DraftError(status, code, message, details); };

const isRecord = o => !!o && typeof o === "object" && !Array.isArray(o);
// the same request written with its fields in another order is the same request
const sorted = v => Array.isArray(v) ? v.map(sorted) : isRecord(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const fingerprint = v => crypto.createHash("sha256").update(JSON.stringify(sorted(v))).digest("hex");
function fields(input, required, optional = []) {
  if (!isRecord(input)) refuse(400, "BAD_REQUEST", "The request must be an object.");
  for (const k of Object.keys(input)) if (!required.includes(k) && !optional.includes(k)) refuse(400, "BAD_REQUEST", "Unknown field: " + k.slice(0, 40) + ".");
  for (const k of required) if (!Object.prototype.hasOwnProperty.call(input, k)) refuse(400, "BAD_REQUEST", "The request has no " + k + ".");
  if (typeof input.operationId !== "string" || !OPERATION.test(input.operationId)) refuse(400, "BAD_REQUEST", "operationId is 1 to 64 letters, digits, hyphens or underscores, new for each change.");
}
function nameOf(v) {
  const name = typeof v === "string" ? v.trim() : "";
  if (!name || name.length > 80 || /[\x00-\x1f\x7f<>]/.test(name)) refuse(400, "BAD_NAME", "A name is 1 to 80 characters on one line, without < or >.");
  return name;
}
const sceneRefusal = e => new DraftError(e.code === "BAD_COMMAND" ? 400 : e.code === "TOO_LARGE" || e.code === "TOO_MANY" ? 413 : 422, e.code, e.message, { ids: e.ids });
function drawn(make) { try { return make(); } catch (e) { if (e instanceof SceneModel.SceneError) throw sceneRefusal(e); throw e; } }
function mapped(make) { try { return make(); } catch (e) { if (e instanceof Atlas.AtlasError) refuse(e.code === "TOO_MANY" ? 413 : 422, e.code, e.message, { ids: e.ids }); throw e; } }

// ----- one draft: what it is, and what one saved edit makes of it. Reading the edits back after a restart takes the same steps. -----
const newDraft = scene => ({ revision: 0, scene, undo: [], redo: [], receipts: [] });
function within(stack) { // the oldest go first; the newest is always kept
  let bytes = 0, from = stack.length;
  while (from > 0 && stack.length - from < LIMITS.undo) { bytes += JSON.stringify(stack[from - 1]).length; if (bytes > LIMITS.undoBytes && from < stack.length) break; from--; }
  return from ? stack.slice(from) : stack;
}
// edit: { revision, operationId, request, kind: "edit" | "undo" | "redo", commands (an edit's own) }
function step(draft, edit) {
  const { kind } = edit, stack = kind === "edit" ? null : draft[kind];
  if (stack && !stack.length) refuse(409, "NOTHING_TO_" + kind.toUpperCase(), "There is nothing to " + kind + ".");
  const commands = stack ? stack[stack.length - 1] : edit.commands;
  const { scene, inverse, changedIds } = SceneCommands.apply(draft.scene, commands);
  const next = { revision: edit.revision, scene, receipts: [...draft.receipts, { operationId: edit.operationId, request: edit.request, revision: edit.revision, changedIds }].slice(-LIMITS.receipts),
    undo: kind === "undo" ? draft.undo.slice(0, -1) : within([...draft.undo, inverse]),
    redo: kind === "undo" ? within([...draft.redo, inverse]) : kind === "redo" ? draft.redo.slice(0, -1) : [] };
  return { next, commands, changedIds };
}

// alive(holder): is the screen that was editing still there. now: the clock. kits: the art there is (engine/map-kits.js).
function create({ store, kits = [], now = Date.now, alive = () => true, warn = () => {} }) {
  const open = new Map();   // project/board -> { draft, base: the copy its edits follow, edits, bytes }; the longest unused goes first
  const leases = new Map(); // project/board -> { holder, name, until }
  const newId = prefix => prefix + "-" + crypto.randomBytes(8).toString("hex");
  const saving = write => {
    try { return write(); }
    catch (e) {
      if (e instanceof DraftError || e.code === "NOT_HERE") throw e; // (engine/map-draft-database.js: its drawings have to be read first)
      warn("A map draft could not be saved: " + e.message);
      const full = ["ENOSPC", "EDQUOT"].includes(e.code);
      throw new DraftError(full ? 507 : 500, full ? "STORAGE_FULL" : "SAVE_FAILED", full ? "The server's disk is full. Nothing was changed." : "The server could not save that. Nothing was changed.");
    }
  };

  // Another game's project is not there at all: whether it exists is not told.
  function projectOf(gameId, id) {
    const project = store.project(id);
    if (!project || project.gameId !== gameId || project.removed) refuse(404, "NO_PROJECT", gameId === LIBRARY ? "There is no such map any more." : "There is no such map project in this game.");
    return project;
  }
  // What the DM deleted of a campaign's drawings leaves a mark (removed), so that opening the game again does not bring it back.
  const projectsOf = gameId => store.projects().filter(p => p.gameId === gameId && !p.removed), mostOf = gameId => gameId === LIBRARY ? LIMITS.libraryProjects : LIMITS.projects;
  function room(gameId) { if (projectsOf(gameId).length >= mostOf(gameId)) refuse(507, "TOO_MANY_PROJECTS", gameId === LIBRARY ? "Your maps are " + mostOf(gameId) + ", which is the most that are kept. Delete some first." : "A game holds at most " + mostOf(gameId) + " map projects."); }
  const removal = input => { if (!isRecord(input) || input.remove !== true || Object.keys(input).length !== 1) refuse(400, "BAD_REQUEST", "Send remove: true."); };
  // the projects of a game or of the library to take elsewhere, as engine/map-atlas-pack.js writes them
  const packed = (projects, addressOf) => projects.map(p => ({ id: sourceOf(p), name: p.name, ...(p.atlas ? { atlas: p.atlas.atlas } : {}), ...(templatesOf(p).length ? { templates: templatesOf(p).map(plain) } : {}), ...(p.waits ? { waits: p.waits } : {}),
    pictures: assetsOf(p).map(({ digest, mime, bytes, width, height, name, creator, license, art }) => ({ digest, mime, bytes, width, height, name, ...(creator ? { creator } : {}), license, ...(art ? { art } : {}), read: () => store.readAsset(digest) || refuse(500, "DRAFT_DAMAGED", "The picture " + name + " is missing from the server's data.") })),
    boards: p.boards.map(b => {
      const { draft } = opened(p.id, b.id), r = releasesOf(p, b.id).slice(-1)[0], map = r && addressOf(r.url);
      return { id: b.id, name: b.name, scene: draft.scene, ...(map ? { published: { releaseId: r.id, version: r.version, name: r.name, map, current: r.revision === draft.revision } } : {}) };
    }) }));
  // what the game plays of a drawing, and whether a picture is of the size that takes
  const namesOf = project => new Map(kitsOf(project).flatMap(k => k.assets.map(a => [k.id + "/" + a.id, a.name])));
  function played(scene, image, names) {
    const grid = Geometry.playGrid(scene.grid), space = Geometry.createSpace(grid);
    if (image.width !== space.widthPx || image.height !== space.heightPx) refuse(422, "WRONG_PICTURE", "The picture of this board must be " + space.widthPx + " x " + space.heightPx + " pixels.");
    const configurationFor = map => drawn(() => SceneCompile.compile({ ...scene, grid }, { map, names })).configuration, { map, ...configuration } = configurationFor("/map-uploads/check.png");
    return { configurationFor, configuration };
  }
  // the content alone names the release: no date, name or address in it
  function releaseFor(source, boardId, scene, configuration, image) {
    const content = JSON.stringify(sorted({ format: "diabolic-vtt-map-release", schemaVersion: 1, projectId: source, boardId, scene, configuration, picture: image })), digest = sum(content);
    return { content, digest, id: "rel_" + crypto.createHash("sha256").update([source, boardId, digest].join("\n")).digest("hex").slice(0, 32) };
  }
  const sum = b => "sha256:" + crypto.createHash("sha256").update(b).digest("hex");
  // Writes one of those as a project of gameId. more: what sets it apart (from, operationId, name). The project itself comes last, so a stop before it leaves nothing that anybody is told of.
  function bring(gameId, p, more) {
    const id = newId("map"), operation = { operationId: "adopted", request: "" }, templates = readTemplates(p.templates);
    const project = { version: 1, id, gameId, name: p.name, revision: 0, createdAt: new Date(now()).toISOString(), operationId: "", ...(p.waits ? { waits: p.waits } : {}), ...more, ...(p.atlas ? { atlas: { revision: 0, atlas: p.atlas, receipts: [] } } : {}), ...(templates.length ? { templates } : {}), boards: p.boards.map(b => ({ id: b.id, name: b.name, ...operation })), assets: p.pictures.map(({ read, ...a }) => a),
      releases: p.boards.filter(b => b.published).map(({ id: boardId, published: r }) => ({ id: r.releaseId, boardId, revision: r.current ? 0 : null, version: r.version, name: r.name, url: r.map, publishedAt: new Date(now()).toISOString(), ...operation })) };
    saving(() => {
      for (const a of p.pictures) store.saveAsset(a.digest, a.read());
      for (const b of p.boards) store.saveCopy(id, b.id, copyOf(newDraft(b.scene)));
      store.saveProject(project);
    });
    return project;
  }
  function boardOf(project, id) { return project.boards.find(b => b.id === id) || refuse(404, "NO_BOARD", "There is no such board in this project."); }
  const shown = p => ({ id: p.id, name: p.name, revision: p.revision, createdAt: p.createdAt, boards: p.boards.map(b => { const r = releasesOf(p, b.id).at(-1); return { id: b.id, name: b.name, ...(r ? { map: r.url } : {}) }; }), assets: assetsOf(p), templates: templatesOf(p).map(t => ({ id: t.id, name: t.name, columns: t.columns, rows: t.rows, things: t.entities.length })) });
  const templatesOf = p => p.templates || [], kitsOf = p => [...kits, MapKits.ownKit(assetsOf(p))]; // the server's art, and the project's own
  const releasesOf = (p, boardId) => (p.releases || []).filter(r => r.boardId === boardId);
  const told = r => ({ releaseId: r.id, revision: r.revision, version: r.version, name: r.name, url: r.url, publishedAt: r.publishedAt });
  const assetsOf = p => p.assets || [];
  const sourceOf = p => p.from || p.id; // the project it was first drawn in: the same drawing keeps its release ids from one server to the next
  // ----- the region map (engine/atlas.js), kept with the project: { revision, atlas, receipts } -----
  const atlasOf = p => p.atlas || { revision: 0, atlas: Atlas.EMPTY, receipts: [] };
  const gridsOf = p => new Map(p.boards.map(b => [b.id, opened(p.id, b.id).draft.scene.grid]));
  // What the game would get of it: { findings, release (null while there is an error) }. exitsOn(url): the areas of a map that lead
  // away by themselves already.
  function atlasRelease(project, exitsOn) {
    const { atlas } = atlasOf(project), nameOfBoard = id => boardOf(project, id).name, sceneOf = id => opened(project.id, id).draft.scene, T = Geometry.TICKS;
    const at = new Map(atlas.anchors.map(a => [a.id, a])), ends = new Set([...atlas.links.flatMap(l => [l.from, l.to]), ...(atlas.vessels || []).map(v => v.helm), ...(atlas.start ? [atlas.start] : [])]), used = new Set([...ends].map(id => at.get(id).boardId));
    const doorsOf = id => new Map(sceneOf(id).entities.filter(e => e.kind === "opening" && e.type === "door").map(e => [e.id, e])), doors = new Map([...used].flatMap(id => [...doorsOf(id)].map(([door, e]) => [door, { board: id, e }])));
    const findings = Atlas.findings(atlas, nameOfBoard, new Set([...doors].filter(([, d]) => d.e.locked).map(([id]) => id))), say = (code, message, ids) => findings.push({ severity: "error", code, message, ids });
    const maps = {}, areas = {}, points = {}, spaces = new Map();
    for (const id of used) {
      if (project.gameId === LIBRARY) { spaces.set(id, Geometry.createSpace(Geometry.playGrid(sceneOf(id).grid))); continue; } // no game has it
      const r = releasesOf(project, id).slice(-1)[0], { revision } = opened(project.id, id).draft;
      if (!r) say("NOT_IN_GAME", "“" + nameOfBoard(id) + "” is not in the game yet. Open it and put it in the game first.", [id]);
      else if (r.revision !== revision) say("OUT_OF_DATE", "“" + nameOfBoard(id) + "” has been changed since it was put in the game. Put it in the game again first.", [id]);
      else { maps[id] = r.url; spaces.set(id, Geometry.createSpace(Geometry.playGrid(sceneOf(id).grid))); }
    }
    for (const id of ends) {
      const a = at.get(id), space = spaces.get(a.boardId); if (!space) continue;
      const p = space.toPicture(a.at.map(v => v * T)), q = space.toPicture(a.at.map((v, i) => (v + a.size[i]) * T)); areas[id] = [p.x, p.y, q.x, q.y].map(v => Math.max(0, Math.min(1, v)));
      if (exitsOn(maps[a.boardId]).some(e => e[0] < areas[id][2] && areas[id][0] < e[2] && e[1] < areas[id][3] && areas[id][1] < e[3])) say("OVERLAPS_EXIT", "“" + a.name + "” lies on a way out that map has already.", [id]);
    }
    const named = [...atlas.links.flatMap(l => (l.needs || []).filter(n => n.doorId).map(n => ({ doorId: n.doorId, board: at.get(l.from).boardId, id: l.id, says: "The door that “" + l.name + "” needs is not in the room it leaves from." }))),
      ...(atlas.airlocks || []).flatMap(a => a.doors.map(doorId => ({ doorId, board: a.boardId, id: a.id, says: "An airlock names a door that is not in “" + nameOfBoard(a.boardId) + "”, or no way leads there." })))];
    for (const n of named) {
      const d = doors.get(n.doorId); if (!d || d.board !== n.board) { say("NO_DOOR", n.says, [n.id]); continue; }
      const space = spaces.get(d.board); if (!space) continue;
      const w = sceneOf(d.board).entities.find(e => e.id === d.e.parentId), part = (d.e.offsetTicks + d.e.widthTicks / 2) / Geometry.length(w.a, w.b), m = space.toPicture(w.a.map((v, i) => v + (w.b[i] - v) * part)); points[n.doorId] = [m.x, m.y];
    }
    if (project.gameId === LIBRARY || findings.some(f => f.severity === "error")) return { findings, release: null };
    // what is round each room (engine/environment.js), for those that say so
    const around = Object.fromEntries([...used].map(id => [id, sceneOf(id)]).map(([id, s]) => [id, s, s.entities.filter(e => e.kind === "zone")]).filter(([, s, zones]) => s.environmentId || zones.length).map(([id, s, zones]) => [id, { ...(s.environmentId ? { environment: s.environmentId } : {}), frame: s.frame,
      ...(zones.length ? { zones: zones.map(z => ({ id: z.id, place: z.place, priority: z.priority || 0, points: z.points.map(p => { const q = spaces.get(id).toPicture(p); return [q.x, q.y].map(v => Math.max(0, Math.min(1, v))); }), ...(z.fromFt !== undefined ? { fromFt: z.fromFt } : {}), ...(z.toFt !== undefined ? { toFt: z.toFt } : {}) })) } : {}) }]));
    const keep = a => ends.has(a.id), body = { id: sourceOf(project), name: project.name, atlas: { ...atlas, anchors: atlas.anchors.filter(keep), places: atlas.places.map(({ boardId, ...p }) => used.has(boardId) ? { ...p, boardId } : p) }, maps, areas, doors: points, ...(Object.keys(around).length ? { around } : {}) };
    return { findings, release: { ...body, releaseId: "atl_" + fingerprint(body).slice(0, 32) } };
  }
  function atlasShown(project, table) {
    const { revision, atlas } = atlasOf(project), { findings, release } = atlasRelease(project, table.exitsOn), there = table.releaseOf(sourceOf(project));
    return { projectId: project.id, name: project.name, revision, atlas, findings, inGame: !there ? null : { current: !!release && release.releaseId === there },
      boards: project.boards.map(b => { const { scene } = opened(project.id, b.id).draft; return { id: b.id, name: b.name, columns: scene.grid.columns, rows: scene.grid.rows, doors: scene.entities.filter(e => e.kind === "opening" && e.type === "door").map(e => ({ id: e.id, secret: !!e.secret, locked: !!e.locked })) }; }) };
  }
  // What an edit names must be there: the kit and its picture, and the project's own picture under the grid.
  function checkNames(project, scene, was) {
    const gone = MapKits.missing(kitsOf(project), scene, was);
    if (gone.length) refuse(422, "NO_SUCH_ART", "This server has no " + gone[0].name + ".", { ids: gone.filter(g => g.id).map(g => g.id) });
    const digest = scene.background && scene.background.digest;
    if (!digest || (was && was.background && was.background.digest === digest && JSON.stringify(was.grid) === JSON.stringify(scene.grid))) return;
    const asset = assetsOf(project).find(a => a.digest === digest);
    if (!asset) refuse(422, "NO_PICTURE", "That picture is not in this project.");
    if (asset.width !== scene.grid.widthPx || asset.height !== scene.grid.heightPx) refuse(422, "BAD_GRID", "The grid was made for a picture of another size.");
  }

  // A picture to be passed on with its maker's name needs the name.
  function licenseOf({ license, attribution, redistribution, creator }) {
    if (redistribution === "with-attribution" && !attribution && !creator) refuse(400, "BAD_LICENSE", "Say who made the picture, so that they can be named.");
    const named = attribution || (redistribution === "with-attribution" ? creator : undefined);
    try { return MapKits.checkLicense({ id: license || "not stated", ...(named ? { attribution: named } : {}), ...(redistribution ? { redistribution } : {}) }); }
    catch (e) { return refuse(400, "BAD_LICENSE", "The license cannot be used: " + e.message + "."); }
  }

  // ----- templates: things of a drawing kept to be put down again, here or in another room of the project (docs/map-builder-draw.md) -----
  // { columns, rows, packRefs, entities }, checked as a drawing of its own that has no other layers than the usual ones
  function templateOf(t) {
    if (!isRecord(t) || Object.keys(t).some(k => !["columns", "rows", "packRefs", "entities"].includes(k)) || !Array.isArray(t.entities) || !t.entities.length) refuse(400, "BAD_REQUEST", "A template is columns, rows, packRefs and the entities in it.");
    if (t.entities.length > LIMITS.templateThings) refuse(413, "TOO_MANY", "A template holds at most " + LIMITS.templateThings + " things.");
    const inside = n => Number.isInteger(n) && n > 0 && n <= SceneModel.LIMITS.columns ? n : refuse(400, "BAD_REQUEST", "columns and rows are 1 to " + SceneModel.LIMITS.columns + ".");
    const [columns, rows] = [inside(t.columns), inside(t.rows)], layers = [...new Set(t.entities.map(e => isRecord(e) ? e.layerId : undefined))].map((id, order) => ({ id, order }));
    const scene = drawn(() => SceneModel.validateScene({ schemaVersion: SceneModel.SCHEMA_VERSION, boardId: "template", role: "tactical", grid: { columns: SceneModel.LIMITS.columns, rows: SceneModel.LIMITS.rows, feetPerSquare: Geometry.FEET_PER_SQUARE, pixelsPerSquare: 16 }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, packRefs: t.packRefs, layers, entities: t.entities }));
    const out = { columns, rows, packRefs: scene.packRefs, entities: scene.entities };
    if (Buffer.byteLength(JSON.stringify(out)) > LIMITS.templateBytes) refuse(413, "TOO_LARGE", "A template may take at most " + LIMITS.templateBytes / 1024 + " KB. Choose fewer things.");
    return { scene, template: out };
  }
  const plain = ({ operationId, request, ...t }) => t;
  // from a campaign or a backup: anybody can have made it
  function readTemplates(list) {
    if (list === undefined) return []; const seen = new Set();
    if (!Array.isArray(list) || list.length > LIMITS.templates) throw new Error("its templates are not a list of at most " + LIMITS.templates);
    return list.map(({ id, name, ...t }) => { if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(id) || seen.has(id)) throw new Error("a template has an id that cannot be used"); seen.add(id); return { id, name: nameOf(name), ...templateOf(t).template }; });
  }
  // the names of the rooms and templates that use one of the project's own pictures as art
  function usersOf(project, asset) {
    const name = MapKits.OWN + "/" + MapKits.artId(asset), uses = e => [e.material, e.asset, e.style].includes(name);
    return [...project.boards.filter(b => opened(project.id, b.id).draft.scene.entities.some(uses)), ...templatesOf(project).filter(t => t.entities.some(uses))].map(x => x.name);
  }

  // ----- reading a draft back -----
  function copyOf(draft) { return { format: FORMAT, version: 1, ...draft }; }
  function load(projectId, boardId) {
    const damaged = why => { warn("The draft of the board " + boardId + " in the map project " + projectId + " is damaged: " + why); refuse(500, "DRAFT_DAMAGED", "This board's draft is damaged and was left as it is. The server's log says why."); };
    const kept = store.revisions(projectId, boardId);
    let draft = null, skipped = 0;
    for (const revision of kept) {
      try {
        const c = store.readCopy(projectId, boardId, revision);
        if (c.format !== FORMAT || c.version !== 1 || c.revision !== revision || ![c.undo, c.redo, c.receipts].every(Array.isArray)) throw new Error("not a draft this version reads");
        draft = { revision, scene: SceneModel.validateScene(c.scene), undo: c.undo, redo: c.redo, receipts: c.receipts }; break;
      } catch (e) { skipped++; warn("Copy " + revision + " of the board " + boardId + " could not be read, so an older one is used: " + e.message); }
    }
    if (!draft) damaged("no copy of it can be read");
    let base, edits, bytes;
    for (;;) { // after an older copy: its edits, and then those of the newer one
      base = draft.revision; let lines;
      try { lines = store.readEdits(projectId, boardId, base); } catch (e) { damaged(e.message); }
      edits = lines.length; bytes = 0;
      for (const line of lines) {
        if (!line || line.revision !== draft.revision + 1) damaged("edit " + (draft.revision + 1) + " is missing");
        try { draft = step(draft, line).next; } catch (e) { damaged("edit " + line.revision + ": " + e.message); }
        bytes += JSON.stringify(line).length;
      }
      if (!skipped || draft.revision === base) break;
    }
    if (draft.revision < kept[0]) damaged("the edits up to " + kept[0] + " are missing");
    const entry = { draft, base, edits, bytes };
    if (skipped) copy(projectId, boardId, entry);
    return entry;
  }
  function opened(projectId, boardId) {
    const key = projectId + "/" + boardId, entry = open.get(key) || load(projectId, boardId);
    open.delete(key); open.set(key, entry);
    while (open.size > LIMITS.open) open.delete(open.keys().next().value);
    return entry;
  }
  // A new whole copy, so that a restart reads few edits. The edits are safe already, so a failure is only logged.
  function copy(projectId, boardId, entry) {
    try { store.saveCopy(projectId, boardId, copyOf(entry.draft)); Object.assign(entry, { base: entry.draft.revision, edits: 0, bytes: 0 }); }
    catch (e) { warn("A copy of a map draft could not be written: " + e.message); }
  }

  // ----- one screen edits a board at a time -----
  function leaseOf(key) {
    const l = leases.get(key);
    if (l && (l.until <= now() || !alive(l.holder))) { leases.delete(key); return null; }
    return l || null;
  }

  return Object.freeze({
    // what is stored was read again: nothing remembered here counts any more
    forget() { open.clear(); },
    projects: gameId => projectsOf(gameId).map(shown),
    // for a list of maps: when each was last changed
    listed: gameId => projectsOf(gameId).map(p => ({ id: p.id, kind: "map", name: p.name, rev: p.revision, updatedAt: store.changedAt(p.id) || p.createdAt, rooms: p.boards.map(b => ({ id: b.id, name: b.name })), pictures: assetsOf(p).length })).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0)),

    // A new name for a project, or for one of its boards. A map made of the board keeps the name it has in the game.
    rename(gameId, projectId, input) {
      if (!isRecord(input) || Object.keys(input).some(k => !["name", "boardId"].includes(k))) refuse(400, "BAD_REQUEST", "Send name and, for one room of it, boardId.");
      const project = projectOf(gameId, projectId), name = nameOf(input.name), board = input.boardId === undefined ? null : boardOf(project, input.boardId);
      if ((board || project).name === name) return shown(project);
      const next = { ...project, revision: project.revision + 1, ...(board ? { boards: project.boards.map(b => b === board ? { ...b, name } : b) } : { name }) };
      saving(() => store.saveProject(next)); return shown(next);
    },
    // A project as another one, in the same place or (to) in a game or the library: its rooms, pictures, templates and region map as they are
    // now, without what the game has of it. The two have nothing to do with each other afterwards. The same request again makes one.
    copyProject(gameId, projectId, input, to = gameId) { fields(input, ["operationId", "name"]); const project = projectOf(gameId, projectId); return this.takeIn(to, () => packed([project], () => null)[0], input, gameId === LIBRARY && to !== LIBRARY ? { origin: { id: project.id, revisions: {} } } : {}); },
    // the same of a project that packed() or a file (engine/map-file.js) gives. get(): that project
    takeIn(gameId, get, input, more = {}) {
      fields(input, ["operationId", "name"]); const name = nameOf(input.name), before = projectsOf(gameId).find(p => p.operationId === input.operationId);
      if (before) return before.name === name ? shown(before) : refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      room(gameId); const { waits, ...p } = get(); return shown(bring(gameId, { ...p, boards: p.boards.map(({ published, ...b }) => b) }, { operationId: input.operationId, name, ...more }));
    },
    // A copy for a game that is not open. Its rooms are put in when it is opened (arrive), so their pictures wait with it.
    // pictures: a Map of board id -> { bytes, ext, mime, width, height }
    copyToWait(gameId, projectId, input, to, pictures, sight) {
      const project = projectOf(gameId, projectId), waits = { sight, pictures: {} };
      for (const b of project.boards) {
        const p = pictures.get(b.id) || refuse(400, "NO_PICTURE", "The picture of “" + b.name + "” is missing."), digest = sum(p.bytes);
        waits.pictures[b.id] = { digest, ext: p.ext, mime: p.mime, width: p.width, height: p.height }; saving(() => store.saveAsset(digest, p.bytes));
      }
      return this.takeIn(to, () => packed([project], () => null)[0], input, { waits, origin: { id: project.id, revisions: {} } });
    },
    // the newest copy that a game has of one of the maps of the library, or null; not one that this very request made
    cameFrom(gameId, id, operationId) { const p = projectsOf(gameId).filter(p => p.origin && p.origin.id === id && p.operationId !== operationId).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)).at(-1); return p ? { id: p.id, name: p.name } : null; },
    squares: (gameId, projectId, boardId) => { const { columns, rows } = opened(projectOf(gameId, projectId).id, boardId).draft.scene.grid; return [columns, rows]; },
    // where in the game a room was put: { url, name, operationId }, the newest last
    placed: (gameId, projectId, boardId) => ((projectOf(gameId, projectId).releases) || []).filter(r => r.boardId === boardId).map(({ url, name, operationId }) => ({ url, name, operationId })),
    // the rooms of such a copy that were drawn on in the game since, and are not as the library has them: [[board id, revision]]
    drawnOn(from, id, gameId, projectId) {
      const source = projectOf(from, id), copy = projectOf(gameId, projectId), at = (copy.origin && copy.origin.revisions) || {};
      return source.boards.filter(b => copy.boards.some(c => c.id === b.id)).map(b => [b.id, opened(copy.id, b.id).draft]).filter(([b, had]) => had.revision !== (at[b] || 0) && !isDeepStrictEqual(had.scene, opened(source.id, b).draft.scene)).map(([b, had]) => [b, had.revision]);
    },
    // Such a copy takes the rooms as the library's map has them now: { revisions: board id -> its revision there }. Rooms that only the copy has
    // stay, and so do its region map and templates. Its undo of a changed room begins anew.
    renew(from, id, gameId, projectId) {
      const source = projectOf(from, id), copy = projectOf(gameId, projectId), at = { ...(copy.origin && copy.origin.revisions) }, rooms = new Map(copy.boards.map(b => [b.id, b])), drafts = [], pictures = assetsOf(copy), revisions = {};
      for (const b of source.boards) {
        const { scene } = opened(source.id, b.id).draft, had = rooms.get(b.id) && opened(copy.id, b.id).draft;
        if (had && isDeepStrictEqual(had.scene, scene)) { revisions[b.id] = at[b.id] = had.revision; continue; }
        revisions[b.id] = at[b.id] = had ? had.revision + 1 : 0; drafts.push([b.id, { ...newDraft(scene), revision: at[b.id] }]);
      }
      if (rooms.size + source.boards.filter(b => !rooms.has(b.id)).length > LIMITS.boards) refuse(507, "TOO_MANY_BOARDS", "A map project holds at most " + LIMITS.boards + " boards.");
      if (!drafts.length) return { revisions };
      const boards = [...copy.boards, ...source.boards.filter(b => !rooms.has(b.id)).map(b => ({ id: b.id, name: b.name, operationId: "adopted", request: "" }))], fresh = assetsOf(source).filter(a => !pictures.some(p => p.digest === a.digest));
      saving(() => {
        for (const [board, draft] of drafts) store.saveCopy(copy.id, board, copyOf(draft));
        store.saveProject({ ...copy, revision: copy.revision + 1, boards, ...(fresh.length ? { assets: [...pictures, ...fresh] } : {}), origin: { id, revisions: at } });
      });
      for (const [board] of drafts) { open.delete(copy.id + "/" + board); leases.delete(copy.id + "/" + board); }
      return { revisions };
    },
    // The game is open now: what waited for it goes in. A room that cannot go in is left as a drawing and named to warn; when the disk or
    // the game is full it goes on waiting. Answers the names of the maps.
    arrive(gameId, table) {
      const made = [];
      for (const { id, waits, boards, name } of projectsOf(gameId).filter(p => p.waits)) {
        const left = {};
        for (const [boardId, { digest, ...picture }] of Object.entries(waits.pictures)) {
          const board = boards.find(b => b.id === boardId); if (!board) continue;
          try {
            const bytes = store.readAsset(digest) || refuse(500, "DRAFT_DAMAGED", "its picture is missing");
            made.push(this.publish(gameId, id, { operationId: "waited-" + boardId, boardId, expectedRevision: 0, sight: waits.sight }, { ...picture, bytes }, table).name);
          } catch (e) { warn("The room “" + board.name + "” of the map “" + name + "” could not be put in the game: " + e.message); if (!(e instanceof DraftError) || e.status === 507 || e.code === "SAVE_FAILED") left[boardId] = waits.pictures[boardId]; }
        }
        const { waits: gone, ...rest } = store.project(id);
        try { saving(() => store.saveProject(Object.keys(left).length ? { ...rest, waits: { ...waits, pictures: left } } : rest)); } catch {} // asked again when the game is next opened; a room that is in is found by its key
      }
      return made;
    },
    // one project as it leaves the server: what engine/map-file.js writes
    one: (gameId, projectId) => packed([projectOf(gameId, projectId)], () => null)[0],
    // Can what a file or a campaign gives be kept? Throws an Error that says why not.
    readable(p) { readTemplates(p.templates); },
    // A project for a campaign's folder (engine/campaign-map.js): as it leaves the server, called source there, and for each room its picture
    // and what the game plays of it. pictures: a Map of board id -> a checked picture.
    forCampaign(gameId, projectId, source, pictures) {
      const [project] = packed([projectOf(gameId, projectId)], () => null), names = namesOf(projectOf(gameId, projectId));
      return { project: { ...project, id: source }, rooms: project.boards.map(b => {
        const picture = pictures.get(b.id) || refuse(400, "NO_PICTURE", "The picture of “" + b.name + "” is missing."), image = { digest: sum(picture.bytes), mime: picture.mime, width: picture.width, height: picture.height };
        const { configurationFor, configuration } = played(b.scene, image, names);
        return { boardId: b.id, name: b.name, picture, configurationFor, releaseId: releaseFor(source, b.id, b.scene, configuration, image).id };
      }) };
    },
    copyBoard(gameId, projectId, boardId, input) {
      fields(input, ["operationId", "name"]); const project = projectOf(gameId, projectId), name = nameOf(input.name), request = fingerprint({ copy: boardId, name }), before = project.boards.find(b => b.operationId === input.operationId);
      if (before) return before.request === request ? { id: before.id, name: before.name, projectRevision: project.revision, revision: 0 } : refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      boardOf(project, boardId); if (project.boards.length >= LIMITS.boards) refuse(507, "TOO_MANY_BOARDS", "A map project holds at most " + LIMITS.boards + " boards.");
      const id = newId("board"), scene = drawn(() => SceneModel.validateScene({ ...opened(project.id, boardId).draft.scene, boardId: id }));
      saving(() => { store.saveCopy(project.id, id, copyOf(newDraft(scene))); store.saveProject({ ...project, revision: project.revision + 1, boards: [...project.boards, { id, name, operationId: input.operationId, request }] }); });
      return { id, name, projectRevision: project.revision + 1, revision: 0 };
    },
    // Gone for good, with its undo. What a game, a campaign or a file has of it stays. Its pictures stay on the disk, as a backup may need them.
    removeProject(gameId, projectId, input) {
      removal(input); const project = projectOf(gameId, projectId);
      saving(() => { if (project.from) store.saveProject({ version: 1, id: project.id, from: project.from, gameId, name: project.name, revision: project.revision + 1, createdAt: project.createdAt, operationId: "", removed: true, boards: [] }); store.removeProject(project.id, !!project.from); });
      for (const b of project.boards) { open.delete(project.id + "/" + b.id); leases.delete(project.id + "/" + b.id); }
      return { removed: project.id };
    },
    removeBoard(gameId, projectId, boardId, input) {
      removal(input); const project = projectOf(gameId, projectId), board = boardOf(project, boardId), { atlas } = atlasOf(project);
      if (atlas.anchors.some(a => a.boardId === board.id) || atlas.places.some(p => p.boardId === board.id) || (atlas.airlocks || []).some(a => a.boardId === board.id)) refuse(409, "ON_THE_REGION_MAP", "“" + board.name + "” is on the region map. Take it off there first.");
      saving(() => { store.saveProject({ ...project, revision: project.revision + 1, boards: project.boards.filter(b => b !== board) }); store.removeBoard(project.id, board.id); });
      open.delete(project.id + "/" + board.id); leases.delete(project.id + "/" + board.id); return { removed: board.id };
    },

    createProject(gameId, input) {
      fields(input, ["operationId", "name"]);
      const name = nameOf(input.name), before = projectsOf(gameId).find(p => p.operationId === input.operationId);
      if (before) return before.name === name ? shown(before) : refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      room(gameId);
      const project = { version: 1, id: newId("map"), gameId, name, revision: 0, createdAt: new Date(now()).toISOString(), operationId: input.operationId, boards: [] };
      saving(() => store.saveProject(project));
      return shown(project);
    },

    // A picture of the DM's own, kept by its content. picture: { bytes, mime, width, height } as the server read it; about: what the DM
    // says of it. The same picture again changes nothing. It is private; what others may do with it is unknown unless said.
    addAsset(gameId, projectId, { bytes, mime, width, height }, about) {
      const project = projectOf(gameId, projectId), digest = "sha256:" + crypto.createHash("sha256").update(bytes).digest("hex");
      const before = assetsOf(project).find(a => a.digest === digest); if (before) return before;
      const name = nameOf(about.name), creator = about.creator ? nameOf(about.creator) : undefined;
      const license = licenseOf({ ...about, creator });
      if (assetsOf(project).length >= LIMITS.assets) refuse(507, "TOO_MANY_PICTURES", "A map project holds at most " + LIMITS.assets + " pictures.");
      const all = new Map(store.projects().flatMap(p => assetsOf(p).map(a => [a.digest, a.bytes])));
      if (!all.has(digest) && [...all.values()].reduce((n, b) => n + b, bytes.length) > LIMITS.allAssetBytes) refuse(507, "STORAGE_FULL", "The pictures of all map projects may take " + LIMITS.allAssetBytes / 1e6 + " MB together.");
      const asset = { digest, mime, bytes: bytes.length, width, height, name, ...(creator ? { creator } : {}), license };
      saving(() => { store.saveAsset(digest, bytes); store.saveProject({ ...project, revision: project.revision + 1, assets: [...assetsOf(project), asset] }); });
      return asset;
    },
    // What the DM says of a picture later: who made it, whether others may have it, what it is called, and what it is used as when rooms are
    // drawn (art: { kind, squares }, or null for nothing). While a room uses it its kind and size stay as they are.
    aboutAsset(gameId, projectId, digest, input) {
      const project = projectOf(gameId, projectId), asset = assetsOf(project).find(a => a.digest === digest); if (!asset) refuse(404, "NO_PICTURE", "That picture is not in this project.");
      if (!isRecord(input) || Object.keys(input).some(k => !["creator", "redistribution", "name", "art"].includes(k)) || (input.creator !== undefined && input.redistribution === undefined) || !Object.keys(input).length) refuse(400, "BAD_REQUEST", "Send redistribution with, when it is known, creator; name; or art.");
      let next = { ...asset };
      if (input.redistribution !== undefined) { const creator = input.creator ? nameOf(input.creator) : undefined; delete next.creator; next = { ...next, ...(creator ? { creator } : {}), license: licenseOf({ creator, redistribution: input.redistribution }) }; }
      if (input.name !== undefined) next.name = nameOf(input.name);
      if (input.art !== undefined) {
        let art = null; if (input.art !== null) try { art = MapKits.checkArt(input.art, asset); } catch (e) { refuse(400, "BAD_ART", "This picture cannot be used like that: " + e.message + "."); }
        if (asset.art && JSON.stringify(asset.art) !== JSON.stringify(art)) { const by = usersOf(project, asset); if (by.length) refuse(409, "ART_IN_USE", "“" + by[0] + "” is drawn with this picture" + (by.length > 1 ? ", and " + (by.length - 1) + " more" : "") + ". Take it out there first, or add the picture as another one."); }
        delete next.art; if (art) next.art = art;
      }
      saving(() => store.saveProject({ ...project, revision: project.revision + 1, assets: assetsOf(project).map(a => a === asset ? next : a) }));
      return next;
    },
    // knowing a digest gives nothing: it has to be one of the project's own
    asset(gameId, projectId, digest) {
      const asset = assetsOf(projectOf(gameId, projectId)).find(a => a.digest === digest), bytes = asset && store.readAsset(digest);
      return bytes ? { mime: asset.mime, bytes } : refuse(404, "NO_PICTURE", "That picture is not in this project.");
    },

    // Things to put down again. input: { operationId, name, template }; the same request again keeps one.
    addTemplate(gameId, projectId, input) {
      const project = projectOf(gameId, projectId); fields(input, ["operationId", "name", "template"]);
      const name = nameOf(input.name), all = templatesOf(project), request = fingerprint(input), before = all.find(t => t.operationId === input.operationId), short = t => ({ id: t.id, name: t.name, columns: t.columns, rows: t.rows, things: t.entities.length });
      if (before) return before.request === request ? short(before) : refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      if (all.length >= LIMITS.templates) refuse(507, "TOO_MANY_TEMPLATES", "A map project keeps at most " + LIMITS.templates + " templates.");
      const { scene, template } = templateOf(input.template), gone = MapKits.missing(kitsOf(project), scene, null); if (gone.length) refuse(422, "NO_SUCH_ART", "This server has no " + gone[0].name + ".");
      const made = { id: newId("tpl"), name, ...template, operationId: input.operationId, request };
      saving(() => store.saveProject({ ...project, revision: project.revision + 1, templates: [...all, made] })); return short(made);
    },
    template(gameId, projectId, id) {
      const t = templatesOf(projectOf(gameId, projectId)).find(x => x.id === id) || refuse(404, "NO_TEMPLATE", "There is no such template in this project.");
      return { id: t.id, name: t.name, columns: t.columns, rows: t.rows, packRefs: t.packRefs, entities: t.entities };
    },
    // rooms it was put down in keep what they got
    dropTemplate(gameId, projectId, id, input) {
      const project = projectOf(gameId, projectId), all = templatesOf(project); if (!isRecord(input) || input.remove !== true || Object.keys(input).length !== 1) refuse(400, "BAD_REQUEST", "Send remove: true.");
      if (!all.some(t => t.id === id)) refuse(404, "NO_TEMPLATE", "There is no such template in this project.");
      saving(() => store.saveProject({ ...project, revision: project.revision + 1, templates: all.filter(t => t.id !== id) })); return { removed: id };
    },

    // An empty tactical board, or one on a picture of the project (background, and where its squares are). The draft is written first: a crash in between leaves a folder nobody is told about.
    createBoard(gameId, projectId, input) {
      const project = projectOf(gameId, projectId);
      fields(input, ["operationId", "name", "grid"], ["frame", "ambient", "background", "environmentId"]);
      const name = nameOf(input.name), request = fingerprint(input), before = project.boards.find(b => b.operationId === input.operationId);
      if (before && before.request !== request) refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      if (before) return { id: before.id, name: before.name, projectRevision: project.revision, revision: 0 };
      if (project.boards.length >= LIMITS.boards) refuse(507, "TOO_MANY_BOARDS", "A map project holds at most " + LIMITS.boards + " boards.");
      let grid = input.grid;
      if (input.background !== undefined) { // the server knows the picture's size, so it counts the whole squares
        const asset = isRecord(input.background) && assetsOf(project).find(a => a.digest === input.background.digest);
        if (!asset) refuse(422, "NO_PICTURE", "That picture is not in this project.");
        const g = isRecord(grid) ? grid : {}, lined = { squareSizePx: g.squareSizePx, offsetXPx: g.offsetXPx, offsetYPx: g.offsetYPx };
        if (Object.keys(g).some(k => !(k in lined)) || !Object.values(lined).every(Number.isFinite) || lined.squareSizePx < 1) refuse(422, "BAD_GRID", "On a picture, the grid is squareSizePx, offsetXPx and offsetYPx, in pixels.");
        grid = { feetPerSquare: Geometry.FEET_PER_SQUARE, widthPx: asset.width, heightPx: asset.height, ...lined }; grid = { ...grid, ...Geometry.fullSquares(grid) };
      } else if (isRecord(grid) && "squareSizePx" in grid) refuse(422, "BAD_GRID", "A board without a picture needs columns, rows, feetPerSquare and pixelsPerSquare.");
      const id = newId("board");
      const scene = drawn(() => SceneModel.validateScene({ schemaVersion: SceneModel.SCHEMA_VERSION, boardId: id, role: "tactical", grid,
        frame: input.frame === undefined ? { datumId: "ground", originElevationFt: 0, axisSign: 1 } : input.frame, ambient: input.ambient === undefined ? "bright" : input.ambient, ...(input.background ? { background: input.background } : {}), ...(input.environmentId !== undefined ? { environmentId: input.environmentId } : {}),
        packRefs: [], layers: [{ id: "ground", order: 0, locked: false }, { id: "furniture", order: 10, locked: false }, { id: "structure", order: 20, locked: false }], entities: [] }));
      saving(() => {
        store.saveCopy(project.id, id, copyOf(newDraft(scene)));
        store.saveProject({ ...project, revision: project.revision + 1, boards: [...project.boards, { id, name, operationId: input.operationId, request }] });
      });
      return { id, name, projectRevision: project.revision + 1, revision: 0 };
    },

    draft(gameId, projectId, boardId, holder) {
      const project = projectOf(gameId, projectId), board = boardOf(project, boardId), { draft } = opened(project.id, board.id), lease = leaseOf(project.id + "/" + board.id);
      return { projectId: project.id, boardId: board.id, name: board.name, revision: draft.revision, scene: draft.scene, canUndo: !!draft.undo.length, canRedo: !!draft.redo.length,
        published: releasesOf(project, board.id).slice(-1).filter(r => r.revision !== null).map(told)[0] || null, editing: lease ? { here: lease.holder === holder, name: lease.name } : null };
    },

    // Can the game play the board as it is drawn now? { playable, revision, findings, uses }. Nothing is changed or made.
    check(gameId, projectId, input) {
      const project = projectOf(gameId, projectId);
      if (!isRecord(input) || Object.keys(input).some(k => k !== "boardId")) refuse(400, "BAD_REQUEST", "Send the boardId.");
      const board = boardOf(project, input.boardId), { draft } = opened(project.id, board.id), { scene } = draft, findings = [];
      const found = (severity, code, message, ids = []) => { const i = scene.entities.findIndex(e => e.id === ids[0]); findings.push({ severity, code, path: i < 0 ? "" : "/entities/" + i, message, ids }); };
      let uses = null;
      try {
        const { configuration: c } = SceneCompile.compile(scene, { map: "/map-uploads/check.png" });
        uses = { walls: c.vision.walls.length, doors: c.vision.doors.length, windows: c.vision.windows.length, lights: c.vision.lights.length, bytes: Buffer.byteLength(JSON.stringify(c)) };
      } catch (e) { if (!(e instanceof SceneModel.SceneError)) throw e; found("error", e.code, e.message, e.ids); }
      for (const m of MapKits.missing(kitsOf(project), scene, null).filter(m => m.id)) found("warning", "NO_SUCH_ART", "This server has no " + m.name + ", so a plain shape stands in for it.", [m.id]);
      for (const name of MapReach.lost(scene)) found("warning", "NO_WAY_IN", "“" + name + "” cannot be reached from “" + scene.generated.spots[0].name + "”. Look for a wall, a locked door or a secret one in the way.");
      const full = [[scene.entities.length, SceneModel.LIMITS.entities, n => n + " things"], [Buffer.byteLength(JSON.stringify(scene)), SceneModel.LIMITS.bytes, n => (n / 1048576).toFixed(1) + " MB"]].find(([n, most]) => n >= most * 0.8);
      if (full) found("warning", "NEARLY_FULL", "This drawing has " + full[2](full[0]) + " of the " + full[2](full[1]) + " a room may have. Go on in a second room, joined to this one by a way.");
      if (scene.ambient === "dark" && !scene.entities.some(e => e.kind === "light")) found("warning", "NO_LIGHT", "The room is dark and has no light in it.");
      return { playable: !findings.some(f => f.severity === "error"), revision: draft.revision, findings: findings.slice(0, 100), uses };
    },

    // What somebody standing at a place would see of the board as it is drawn now: { revision, columns, rows, squares }, squares a
    // row of text for each row of the board: "#" not seen, "d" in dim light, "b" in bright light. Nothing of the game is asked or changed.
    preview(gameId, projectId, input) {
      const project = projectOf(gameId, projectId);
      if (!isRecord(input) || Object.keys(input).some(k => !["boardId", "at", "darkvisionFt"].includes(k))) refuse(400, "BAD_REQUEST", "Send boardId, at and darkvisionFt.");
      const board = boardOf(project, input.boardId), { draft } = opened(project.id, board.id), { scene } = draft, { columns, rows } = scene.grid, T = Geometry.TICKS, far = input.darkvisionFt === undefined ? 0 : input.darkvisionFt;
      if (!Array.isArray(input.at) || input.at.length !== 2 || !input.at.every(Number.isInteger) || input.at.some((v, i) => v < 0 || v >= [columns, rows][i])) refuse(400, "BAD_REQUEST", "at is the square to stand on: [column, row], from 0.");
      if (!Number.isInteger(far) || far < 0 || far > 300) refuse(400, "BAD_REQUEST", "darkvisionFt is 0 to 300.");
      const { configuration: c } = drawn(() => SceneCompile.compile(scene, { map: "/map-uploads/check.png" })), space = Geometry.createSpace(scene.grid), middle = (x, y) => space.toPicture([(x + 0.5) * T, (y + 0.5) * T]);
      const areas = (c.terrain || []), engine = VisionRuntime.prepare(c.vision, { width: space.widthPx, height: space.heightPx, ...space.calibration }, areas.filter(a => a.obscured), areas.filter(Elevation.shaped));
      const from = { position: middle(...input.at), darkvisionFeet: far }, mark = { bright: "b", dim: "d" }, eye = p => engine.heights ? engine.tokenEye({ ...p, size: 1 }) : undefined;
      if (engine.heights) from.eyeFt = eye(from.position);
      const look = p => { const z = eye(p); return mark[z === undefined ? engine.classify(from, p) : engine.classify(from, p, z)] || "#"; };
      return { revision: draft.revision, columns, rows, squares: Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x) => x === input.at[0] && y === input.at[1] ? "b" : look(middle(x, y))).join("")) };
    },

    // Puts the board, as it is at expectedRevision, among the running game's maps as a new map. A map made before stays as it is: whoever
    // plays on it goes on. picture: { bytes, ext, mime, width, height }, drawn by the DM's screen. table.install({ key, name, ext, bytes,
    // configurationFor, sight, release }) gives the map's address, and does all of it or nothing; for a key it has already, only the address.
    publish(gameId, projectId, input, picture, table) {
      const project = projectOf(gameId, projectId);
      fields(input, ["operationId", "expectedRevision", "boardId"], ["sight", "replace"]);
      const board = boardOf(project, input.boardId), sight = input.sight !== false;
      const image = { digest: sum(picture.bytes), mime: picture.mime, width: picture.width, height: picture.height }, request = fingerprint({ ...input, image }), all = project.releases || [], before = all.find(r => r.operationId === input.operationId);
      if (before) return before.request === request ? { ...told(before), repeated: true } : refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      const { draft } = opened(project.id, board.id), { scene } = draft;
      if (input.expectedRevision !== draft.revision) refuse(409, "STALE_REVISION", "The board has been changed since that picture of it was drawn.", { revision: draft.revision });
      const { configurationFor, configuration } = played(scene, image, namesOf(project));
      if (all.length >= LIMITS.releases) refuse(507, "TOO_MANY_RELEASES", "A map project keeps at most " + LIMITS.releases + " published rooms.");
      const { content, digest, id } = releaseFor(sourceOf(project), board.id, scene, configuration, image), same = releasesOf(project, board.id).find(r => r.id === id);
      const old = input.replace === undefined ? null : releasesOf(project, board.id).findLast(r => r.url === input.replace) || refuse(409, "MAP_GONE", "This room was never put in the game as that map."), version = same ? same.version : Math.max(0, ...releasesOf(project, board.id).map(r => r.version)) + 1, name = old ? old.name : version > 1 ? board.name + " v" + version : board.name;
      const url = saving(() => {
        store.saveAsset(image.digest, picture.bytes); store.saveRelease(project.id, id, content);
        if (old) return table.update({ url: old.url, ext: picture.ext, bytes: picture.bytes, configurationFor, sight, release: { id, projectId: project.id, boardId: board.id, version } });
        return table.install({ key: id.slice(4, 28), name, ext: picture.ext, bytes: picture.bytes, configurationFor, sight, release: { id, projectId: project.id, boardId: board.id, version } });
      });
      const release = { id, boardId: board.id, revision: draft.revision, version, name, url, digest, picture: image, publishedAt: new Date(now()).toISOString(), operationId: input.operationId, request };
      // The map is there now. Should this fail, the same request finds it again by its key.
      saving(() => store.saveProject({ ...project, revision: project.revision + 1, releases: [...all.filter(r => r !== same && !(old && r.url === old.url)), release] }));
      return told(release);
    },

    // The region map as the DM last saved it, and what the game has of it. table: { releaseOf(id): the release in the game or null,
    // exitsOn(url), install(release) }.
    atlas: (gameId, projectId, table) => atlasShown(projectOf(gameId, projectId), table),
    // The whole region map again, checked, in place of revision expectedRevision.
    saveAtlas(gameId, projectId, input, table) {
      const project = projectOf(gameId, projectId); fields(input, ["operationId", "expectedRevision", "atlas"]);
      const was = atlasOf(project), request = fingerprint(input), done = was.receipts.find(r => r.operationId === input.operationId);
      if (done && done.request !== request) refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      if (done) return atlasShown(project, table);
      if (input.expectedRevision !== was.revision) refuse(409, "STALE_REVISION", "The region map was changed on another screen. Load it again before you go on.", { revision: was.revision });
      const atlas = mapped(() => Atlas.validate(input.atlas, gridsOf(project)));
      const next = { ...project, revision: project.revision + 1, atlas: { revision: was.revision + 1, atlas, receipts: [...was.receipts, { operationId: input.operationId, request }].slice(-32) } };
      saving(() => store.saveProject(next)); return atlasShown(next, table);
    },
    // The game gets the region map as it is at expectedRevision, in place of the one it had of this project. The same again changes nothing.
    publishAtlas(gameId, projectId, input, table) {
      const project = projectOf(gameId, projectId); fields(input, ["operationId", "expectedRevision"]);
      if (input.expectedRevision !== atlasOf(project).revision) refuse(409, "STALE_REVISION", "The region map was changed on another screen. Load it again before you go on.", { revision: atlasOf(project).revision });
      const { findings, release } = atlasRelease(project, table.exitsOn); if (!release) refuse(422, "NOT_PLAYABLE", findings.find(f => f.severity === "error").message, { findings });
      if (table.releaseOf(release.id) !== release.releaseId) saving(() => table.install(release));
      return atlasShown(project, table);
    },

    // The projects of a game to take elsewhere, as engine/map-atlas-pack.js writes them. addressOf(url): the address a map of the game gets
    // there, or null when the game has it no more.
    pack: (gameId, addressOf) => packed(projectsOf(gameId), addressOf),
    // the id pack() gives a project of the game, or null
    sourceOf: (gameId, projectId) => { const p = projectsOf(gameId).find(p => p.id === projectId); return p ? sourceOf(p) : null; },
    // the ids adopt() would leave alone: what the projects of a game were first drawn as
    adopted: gameId => projectsOf(gameId).map(sourceOf),
    // Projects from a campaign, or from the game this one is a copy of, become this game's own. One it has already is left alone, and so is,
    // with deleted: "stays", one the DM deleted here.
    adopt(gameId, projects, { deleted } = {}) {
      const all = store.projects().filter(p => p.gameId === gameId), had = new Set(all.filter(p => !p.removed || deleted === "stays").map(sourceOf)); let taken = 0;
      for (const p of projects) {
        if (had.has(p.id)) continue;
        bring(gameId, p, { from: p.id }); taken++;
        for (const mark of all.filter(x => x.removed && sourceOf(x) === p.id)) saving(() => store.removeProject(mark.id));
      }
      return taken;
    },

    // ----- in a saved-game backup (engine/backup-parts.js) -----
    // The game's projects as they are now, each board without its undo. left: the names of boards that cannot be read, which are not in it.
    backup(gameId) {
      const left = [], projects = projectsOf(gameId).map(p => ({ id: p.id, ...(p.from ? { from: p.from } : {}), name: p.name, createdAt: p.createdAt, assets: assetsOf(p), releases: p.releases || [], ...(p.atlas ? { atlas: p.atlas.atlas } : {}), ...(templatesOf(p).length ? { templates: templatesOf(p).map(plain) } : {}),
        boards: p.boards.flatMap(b => { try { const { draft } = opened(p.id, b.id); return [{ id: b.id, name: b.name, revision: draft.revision, scene: draft.scene }]; } catch (e) { if (e.code === "NOT_HERE") throw e; left.push(b.name); return []; } }) }));
      return { data: projects.length ? { projects } : null, left };
    },
    // What a backup holds, checked before anything is changed: what putBack() takes. Throws an Error that says what is wrong.
    readBackup(gameId, data) {
      const no = why => { throw new Error("its drawings cannot be used: " + why); }, id = v => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v) ? v : no("an id is wrong");
      if (!isRecord(data) || !Array.isArray(data.projects) || data.projects.length > LIMITS.projects) no("there is no list of projects");
      try {
        return data.projects.map(p => {
          if (!isRecord(p) || ![p.boards, p.assets, p.releases].every(Array.isArray) || p.boards.length > LIMITS.boards) no("a project cannot be read");
          const now = store.project(id(p.id)); if (now && now.gameId !== gameId) no("a project belongs to another game");
          const boards = p.boards.map(b => { const scene = SceneModel.validateScene(b.scene); if (scene.boardId !== id(b.id) || !Number.isSafeInteger(b.revision)) no("a board cannot be read"); return { id: b.id, name: nameOf(b.name), revision: b.revision, scene }; });
          const all = new Map([...(now ? now.boards.filter(b => !boards.some(x => x.id === b.id)).map(b => [b.id, null]) : []), ...boards.map(b => [b.id, b.scene.grid])]);
          for (const [board, grid] of all) if (!grid) { try { all.set(board, opened(p.id, board).draft.scene.grid); } catch { all.delete(board); } }
          const assets = p.assets.map(a => { if (!isRecord(a) || !store.readAsset(a.digest)) no("a picture of “" + nameOf(p.name) + "” is not on this server any more"); return a; });
          const releases = p.releases.map(r => isRecord(r) && typeof r.id === "string" && typeof r.url === "string" ? r : no("a room put in the game cannot be read"));
          return { id: p.id, ...(p.from ? { from: id(p.from) } : {}), name: nameOf(p.name), createdAt: String(p.createdAt), boards, assets, releases, templates: readTemplates(p.templates), ...(p.atlas ? { atlas: Atlas.validate(p.atlas, all) } : {}) };
        });
      } catch (e) { if (/^its drawings/.test(e.message)) throw e; return no(e.message); }
    },
    // The boards of a backup as they were, each as a new revision, so that a screen that has one open is told. What was drawn since on
    // those boards is replaced; projects and boards made since, pictures, and what was put in the game since all stay. Answers how many boards.
    putBack(gameId, projects) {
      let boards = 0;
      for (const p of projects) {
        const stands = store.project(p.id), now = stands && !stands.removed ? stands : null, revisions = new Map(), used = { operationId: "", request: "" };
        saving(() => {
          for (const b of p.boards) {
            let last = Math.max(b.revision, ...store.revisions(p.id, b.id)); try { last = Math.max(last, opened(p.id, b.id).draft.revision); } catch {} // a damaged one is put right by this
            const next = { ...newDraft(b.scene), revision: last + 1 }; store.saveCopy(p.id, b.id, copyOf(next)); open.delete(p.id + "/" + b.id); leases.delete(p.id + "/" + b.id); revisions.set(b.id, last + 1); boards++;
          }
          const was = now || { version: 1, id: p.id, ...(p.from ? { from: p.from } : {}), gameId, revision: 0, createdAt: p.createdAt, operationId: "", boards: [] };
          const held = new Map(p.boards.map(b => [b.id, b])), kept = (was.releases || []).filter(r => !p.releases.some(x => x.id === r.id));
          // of a board that was put back, the room in the game is up to date only when it was so in the backup
          const release = r => held.has(r.boardId) ? { ...r, revision: p.releases.includes(r) && r.revision === held.get(r.boardId).revision ? revisions.get(r.boardId) : r.revision === null ? null : -1 } : r;
          store.saveProject({ ...was, name: p.name, revision: was.revision + 1, boards: [...p.boards.map(b => was.boards.find(x => x.id === b.id) || { ...used, id: b.id, name: b.name }).map(b => ({ ...b, name: held.get(b.id).name })), ...was.boards.filter(b => !held.has(b.id))],
            assets: [...p.assets, ...assetsOf(was).filter(a => !p.assets.some(x => x.digest === a.digest))], releases: [...kept, ...p.releases].map(release),
            templates: [...p.templates, ...templatesOf(was).filter(t => !p.templates.some(x => x.id === t.id))],
            ...(p.atlas || was.atlas ? { atlas: { revision: atlasOf(was).revision + 1, atlas: p.atlas || Atlas.EMPTY, receipts: [] } } : {}) });
        });
      }
      return boards;
    },

    // One batch: { operationId, expectedRevision, boardId, commands, takeOver }. commands is a list for engine/scene-commands.js, or
    // [{ type: "undo" }] or [{ type: "redo" }] alone. who: { holder: the screen, name }.
    run(gameId, projectId, who, input) {
      const project = projectOf(gameId, projectId);
      fields(input, ["operationId", "expectedRevision", "boardId", "commands"], ["takeOver"]);
      const board = boardOf(project, input.boardId), key = project.id + "/" + board.id;
      const { operationId, expectedRevision, commands, takeOver = false } = input;
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !Array.isArray(commands) || typeof takeOver !== "boolean") refuse(400, "BAD_REQUEST", "expectedRevision is a whole number, commands a list and takeOver true or false.");
      const entry = opened(project.id, board.id), { draft } = entry, request = fingerprint({ expectedRevision, commands });
      // An answer that was lost on the way: the same request again gets the same answer, and is not done twice. One too old to be
      // remembered is out of date by its revision.
      const done = draft.receipts.find(r => r.operationId === operationId);
      if (done && done.request !== request) refuse(409, "OPERATION_REUSED", "That operationId was used for another change.");
      if (done) return { operationId, revision: done.revision, changedIds: done.changedIds, repeated: true, published: false };
      const lease = leaseOf(key);
      if (lease && lease.holder !== who.holder && !takeOver) refuse(409, "DRAFT_IN_USE", "This board is being edited on another screen" + (lease.name ? " (" + lease.name + ")" : "") + ".", { revision: draft.revision });
      if (expectedRevision !== draft.revision) refuse(409, "STALE_REVISION", "This board was changed in the meantime. Load it again before you go on.", { revision: draft.revision });

      const alone = commands.length === 1 && isRecord(commands[0]) && Object.keys(commands[0]).length === 1 && ["undo", "redo"].includes(commands[0].type) ? commands[0].type : null;
      const edit = { revision: draft.revision + 1, operationId, request, kind: alone || "edit", ...(alone ? {} : { commands }) };
      const result = drawn(() => { const r = step(draft, edit); SceneModel.sceneText(r.next.scene); return r; });
      checkNames(project, result.next.scene, draft.scene);
      try { saving(() => store.appendEdit(project.id, board.id, entry.base, edit)); }
      catch (e) { open.delete(key); throw e; } // what the disk holds is read again
      entry.draft = result.next; entry.edits++; entry.bytes += JSON.stringify(edit).length;
      leases.set(key, { holder: who.holder, name: who.name || "", until: now() + LIMITS.leaseMs });
      if (entry.edits >= LIMITS.edits || entry.bytes >= LIMITS.editBytes) copy(project.id, board.id, entry);
      return { operationId, revision: edit.revision, changedIds: result.changedIds, ...(alone ? { commands: result.commands } : {}), published: false };
    },
  });
}

module.exports = { LIMITS, LIBRARY, DraftError, create };
