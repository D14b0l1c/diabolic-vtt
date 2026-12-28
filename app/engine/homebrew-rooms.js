"use strict";
// A ZIP of rooms somebody sent to the Workshop (docs/workshop.md, "Rooms"). Pure: it reads the bytes it is given and writes nothing.
//   content/atlas/...                  rooms as they were drawn (engine/map-atlas-pack.js), alone or in an exported campaign
//   one .json file of room setups, and the pictures they belong to (engine/map-setup-bundle.js): finished rooms
// open(bytes) gives every room with what is wrong with it; look(bytes) what the Workshop shows of that. Anybody can have made the file:
// no name in it becomes a path, and what a picture really is has to be asked of its bytes by the caller.
const crypto = require("node:crypto");
const Package = require("./campaign-package.js");
const Atlas = require("./map-atlas-pack.js");
const Setups = require("./map-setup-bundle.js");
const Configuration = require("./map-configuration.js");

const LIMITS = Object.freeze({ files: 5000, bytes: 150e6, pictureBytes: 20e6 });
const PICTURE = /\.(png|jpe?g|webp)$/i;
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
const finding = (severity, code, message, more = {}) => ({ severity, code, path: "", message, ...more });
const baseOf = name => name.slice(name.lastIndexOf("/") + 1);
const count = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);

function jsonOf(data) { try { return JSON.parse(data.toString("utf8")); } catch { return null; } }
// "/map-uploads/0a1b2c3d-Old%20mill.png" is "Old mill.png": what stands before the name is only this server's own number for it
const fileOf = url => { try { return decodeURIComponent(baseOf(url)); } catch { return ""; } };
const plain = file => file.replace(/^[0-9a-f][0-9a-f-]{7,35}-(?=.)/i, "").toLowerCase();
const titleOf = file => file.replace(/^[0-9a-f][0-9a-f-]{7,35}-(?=.)/i, "").replace(/\.[^.]+$/, "").replace(/ map$/i, "").replace(/[\x00-\x1f\x7f<>]/g, "").trim().slice(0, 80) || "Room";

// The drawn rooms. Each project gets an id made of everything in it, so the same drawing is known again and a changed one is another.
function drawings(files, root) {
  return Atlas.read(rel => files.get(root + rel)).map(p => {
    const boards = p.boards.map(({ published, ...b }) => b), pictures = p.pictures.map(({ read, ...a }) => a), id = "hb-" + sha(JSON.stringify({ ...p, id: "", boards, pictures })).slice(0, 32);
    const own = Atlas.withheld([p]);
    return { id, name: p.name, about: count(boards.length, "board") + " to go on drawing", drawing: { ...p, id, boards },
      findings: own.length ? [finding("warning", "PICTURE_NOT_CLEARED", "Nobody has said that " + own.slice(0, 3).join(", ") + (own.length > 3 ? " and " + (own.length - 3) + " more" : "") + " may be passed on. You can play with it here; a campaign with it cannot be exported.")] : [] };
  });
}

// The finished rooms: each setup with the picture of the same file name. The addresses in the file are the sender's and count for nothing else.
function finished(files, text) {
  const raw = JSON.parse(text), pictures = [...files.keys()].filter(n => PICTURE.test(n)), used = new Set(), entries = Array.isArray(raw.entries) ? raw.entries : [];
  const find = file => { for (const as of [f => f.toLowerCase(), plain]) { const same = pictures.filter(n => as(baseOf(n)) === as(file)); if (same.length) return same; } return entries.length === 1 && pictures.length === 1 ? pictures : []; };
  const out = entries.map((e, i) => {
    const file = e && typeof e.map === "string" ? fileOf(e.map) : "", findings = [], read = Setups.unpack(JSON.stringify({ format: Setups.FORMAT, version: Setups.VERSION, entries: [e] })).entries[0], same = file ? find(file) : [];
    let configuration = read && read.configuration;
    if (configuration) try { Configuration.validatePlay(configuration); } catch (x) { configuration = null; findings.push(finding("error", "ROOM_UNPLAYABLE", "The room cannot be played: " + x.message)); }
    else findings.push(finding("error", "BAD_SETUP", "This room's setup cannot be read."));
    same.forEach(n => used.add(n));
    if (!same.length) findings.push(finding("error", "PICTURE_MISSING", `The picture of this room is not in the ZIP. Add it as "${file.replace(/[<>]/g, "") || "?"}".`));
    if (same.length > 1) findings.push(finding("error", "PICTURE_TWICE", "The ZIP has several pictures with this room's name."));
    const picture = same.length === 1 ? files.get(same[0]) : null, name = titleOf(file);
    if (picture && picture.length > LIMITS.pictureBytes) findings.push(finding("error", "LIMIT_EXCEEDED", "A picture may be 20 MB at most."));
    const { map, ...rest } = configuration || {}, v = rest.vision;
    if (v && !rest.grid) findings.push(finding("warning", "NO_SCALE", "The setup does not say how large a square is. Set this room's scale on the Map tab before you play in it."));
    return { id: "hb-" + sha(JSON.stringify([name, rest, picture ? sha(picture) : i])).slice(0, 32), name, findings,
      about: v ? [count(v.walls.length, "wall"), count(v.doors.length, "door"), count(v.windows.length, "window"), count(v.lights.length, "light"), count((rest.terrain || []).length, "area")].filter(s => !s.startsWith("0 ")).join(", ") || "a picture and its grid" : "",
      room: { picture, configurationFor: map => Configuration.validateEnvelope({ ...rest, map }, map), square: rest.grid ? rest.grid.squareSizePx : null } };
  });
  const spare = pictures.filter(n => !used.has(n));
  return { items: out, findings: spare.length ? [finding("warning", "PICTURE_UNUSED", count(spare.length, "picture has", "pictures have") + " no room setup and " + (spare.length === 1 ? "is" : "are") + " left out: " + spare.slice(0, 5).map(n => baseOf(n).slice(0, 60)).join(", ") + (spare.length > 5 ? " and more" : "") + ".")] : [] };
}

// { items: [{ id, name, about, findings, drawing | room }], findings }. An error among the findings is about the file as a whole.
function open(bytes) {
  const failed = (code, message) => ({ items: [], findings: [finding("error", code, message)] });
  let list; try { list = Package.readZip(bytes, LIMITS); } catch (e) { if (e instanceof Package.PackageError) return failed(["TOO_MANY", "TOO_LARGE"].includes(e.code) ? "LIMIT_EXCEEDED" : "BAD_ZIP", e.message); throw e; }
  const files = new Map(list.map(f => [f.name, f.data])), names = [...files.keys()];
  const campaign = names.some(n => /^([^/]+\/)?campaign\.json$/.test(n)), atlas = names.filter(n => /^([^/]+\/)?content\/atlas\/atlas\.json$/.test(n));
  if (atlas.length > 1) return failed("BAD_ZIP", "The ZIP holds the drawings of several campaigns. Send one at a time.");
  if (atlas.length) {
    let items; try { items = drawings(files, atlas[0].slice(0, -"atlas.json".length)); } catch (e) { return failed("BAD_DRAWINGS", "The drawn rooms in this ZIP cannot be read: " + String(e.message).slice(0, 200) + "."); }
    if (!items.length) return failed("NO_ROOMS", "There is no drawn room in this ZIP.");
    return { items, findings: campaign ? [finding("warning", "ONLY_ROOMS", "This is a whole campaign. Only its drawn rooms are taken here; import the campaign itself on the DM dashboard.")] : [] };
  }
  if (campaign) return failed("WRONG_IMPORT", "This is a campaign without drawn rooms. Import it on the DM dashboard.");
  const setups = names.filter(n => /\.json$/i.test(n) && files.get(n).length <= Setups.MAX_BYTES && (jsonOf(files.get(n)) || {}).format === Setups.FORMAT);
  if (setups.length > 1) return failed("BAD_ZIP", "The ZIP holds several files of room setups. Send one at a time.");
  if (!setups.length) return failed("FORMAT_UNSUPPORTED", "There are no rooms in this ZIP. It must hold drawn rooms (content/atlas), or a file of room setups together with their pictures.");
  const text = files.get(setups[0]).toString("utf8"), whole = Setups.unpack(text);
  if (jsonOf(files.get(setups[0])).version !== Setups.VERSION) return failed("SCHEMA_TOO_NEW", whole.problems[0]);
  const read = finished(files, text); return read.items.length ? read : failed("NO_ROOMS", "The file of room setups is empty.");
}

// The same as the Workshop shows a file of entries. The digest names the file and exactly the rooms that were chosen.
function look(bytes, select = "all") {
  const { items, findings } = open(bytes); if (!items.length) return { findings };
  const summary = { new: 0, changed: 0, unchanged: 0, blocked: 0, unchecked: 0, notChosen: 0 }, seen = new Set(), out = [...findings];
  const entries = items.map((r, index) => {
    const twice = seen.has(r.id), all = twice ? [finding("error", "ROOM_TWICE", "This room is in the file twice.")] : r.findings; seen.add(r.id);
    const bad = all.some(f => f.severity === "error"), selected = select === "all" || (select === "valid" ? !bad : select.includes("map:" + r.id));
    out.push(...all.map(f => ({ ...f, index }))); summary[!selected ? "notChosen" : bad ? "blocked" : "new"]++;
    return { index, kind: "map", id: r.id, name: r.name, status: bad ? "blocked" : "new", selected, about: r.about };
  });
  if (Array.isArray(select)) for (const s of select) if (!entries.some(e => "map:" + e.id === s)) out.push(finding("error", "NOT_IN_FILE", `"${s.slice(0, 90)}" was chosen and is not in the file.`));
  return { findings: out, preview: approve({ rooms: true, summary, needs: [], absent: [], entries }, out, sha(bytes)) };
}
// Whether what is chosen can be installed, and the name of exactly that. fileSha: of the ZIP, 64 hex digits.
function approve({ usable, digest, pack, ...preview }, findings, fileSha) {
  const chosen = preview.entries.filter(e => e.selected).map(e => e.id), ok = chosen.length > 0 && !preview.summary.blocked && !findings.some(f => f.code === "NOT_IN_FILE");
  return { ...preview, usable: ok, ...(ok ? { digest: "sha256:" + sha(JSON.stringify([fileSha, chosen])), pack: JSON.stringify(chosen) } : {}) };
}

// ----- the other way: a ZIP of a game's own rooms, which open() reads again -----
const STAYS = "Exits to other rooms, creatures, heroes, pins, notes and what has happened there stay in the game they came from.";
const BLANK = { version: 1, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] };
const about = names => Buffer.from("Rooms from Diabolic VTT: " + names.join(", ") + ".\n\n" + STAYS + "\nTo use them, choose this ZIP in the Homebrew panel of another game.\nPass on only pictures you may.\n");
// rooms: [{ name, ext, picture, configuration or null when nothing was ever set up there }]. The number before each name keeps two rooms
// of one name apart, and is left out again when they are read.
function packMaps(rooms) {
  const files = [], made = rooms.map(({ name, ext, picture, configuration }, i) => {
    const file = String(i + 1).padStart(8, "0") + "-" + name + "." + ext, map = "/map-uploads/" + encodeURIComponent(file); files.push({ name: "pictures/" + file, data: picture });
    return { map, configuration: { ...(configuration || BLANK), map } };
  });
  return Package.zip([{ name: "rooms.txt", data: about(rooms.map(r => r.name)) }, { name: "map-setups.json", data: Buffer.from(Setups.pack(made)) }, ...files], { top: "rooms" });
}
// projects: as engine/map-drafts.js pack() gives them
function packDrawings(projects) {
  const files = [{ name: "rooms.txt", data: about(projects.map(p => p.name)) }]; Atlas.write((name, data) => files.push({ name: Atlas.FOLDER + "/" + name, data: Buffer.from(data) }), projects);
  return Package.zip([...new Map(files.map(f => [f.name, f])).values()], { top: "rooms" });
}

module.exports = { open, look, approve, packMaps, packDrawings, STAYS, LIMITS };
