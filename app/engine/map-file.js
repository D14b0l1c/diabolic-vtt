"use strict";
// One map as a file (docs/map-library.md, "The file"): a map project with its rooms, templates, region map and own pictures, as JSON.
//   { format: "diabolic-vtt-map", schemaVersion: 1, name, files: { "atlas.json": {...}, "boards/<map>-<room>.json": {...}, "pictures/<digest>.png": "<base64>" } }
// files is what a campaign's folder content/atlas would hold for this one map, and it is written and read by the same code
// (engine/map-atlas-pack.js), so anybody's file is checked as a campaign's drawings are. What a picture really is has to be asked of its
// bytes by the caller. Pure: nothing here touches the disk.
const Pack = require("./map-atlas-pack.js");

const FORMAT = "diabolic-vtt-map", VERSION = 1, LIMITS = Object.freeze({ bytes: 150e6, files: 400 });
const isRecord = o => !!o && typeof o === "object" && !Array.isArray(o), no = m => { throw new Error(m); };
const isPicture = rel => rel.startsWith("pictures/");

// project: as engine/map-drafts.js one() gives it. Answers the text of the file.
function write(project) {
  const files = {};
  Pack.write((rel, data) => { files[rel] = isPicture(rel) ? Buffer.from(data).toString("base64") : JSON.parse(String(data)); }, [project]);
  const text = JSON.stringify({ format: FORMAT, schemaVersion: VERSION, name: project.name, files }) + "\n";
  if (Buffer.byteLength(text) > LIMITS.bytes) no("This map is larger than " + LIMITS.bytes / 1e6 + " MB as a file. Take out a picture it does not need, or make two maps of it");
  return text;
}
// The one project of a file, or an Error that says what is wrong with it.
function read(bytes) {
  if (bytes.length > LIMITS.bytes) no("the file is larger than " + LIMITS.bytes / 1e6 + " MB");
  let raw; try { raw = JSON.parse(Buffer.from(bytes).toString("utf8").replace(/^\uFEFF/, "")); } catch { no("it is damaged or not a map file"); }
  if (!isRecord(raw) || raw.format !== FORMAT) no("it is not a map saved by the Map Builder");
  if (raw.schemaVersion !== VERSION) no("it was saved by a newer version of Diabolic VTT");
  if (!isRecord(raw.files) || Object.keys(raw.files).length > LIMITS.files) no("it does not list what is in it");
  const has = rel => Object.prototype.hasOwnProperty.call(raw.files, rel), asked = new Set();
  const projects = Pack.read(rel => {
    if (!has(rel)) return undefined; asked.add(rel); const v = raw.files[rel];
    if (!isPicture(rel)) return isRecord(v) || Array.isArray(v) ? Buffer.from(JSON.stringify(v)) : no(rel + " cannot be read");
    return typeof v === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(v) ? Buffer.from(v, "base64") : no("a picture in it is damaged");
  });
  if (projects.length !== 1) no("it holds " + projects.length + " maps, and a map file holds one");
  const spare = Object.keys(raw.files).find(rel => !asked.has(rel)); if (spare !== undefined) no("there is something in it that belongs to no room: " + spare.slice(0, 60).replace(/[\x00-\x1f\x7f<>]/g, ""));
  return projects[0];
}
// what the Check step shows before anything is kept
function about(project) {
  const grids = project.boards.map(b => ({ name: b.name, columns: b.scene.grid.columns, rows: b.scene.grid.rows, things: b.scene.entities.length }));
  return { name: project.name, rooms: grids, pictures: project.pictures.length, templates: (project.templates || []).length, regionMap: !!(project.atlas && (project.atlas.places.length || project.atlas.links.length)), notCleared: Pack.withheld([project]) };
}

module.exports = { FORMAT, VERSION, LIMITS, write, read, about };
