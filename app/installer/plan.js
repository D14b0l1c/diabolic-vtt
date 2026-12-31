"use strict";
// What a command will do, worked out before anything is changed (docs/installer.md). makePlan only reads. The same folder and
// the same command always give the same plan, and a plan with something in `blocks` is never carried out.
//
// Three rules it keeps: an option that was not given never takes a campaign away; a campaign folder with local changes is never
// replaced or taken out; a folder the installer did not put there is left alone.
const { LOCK_FORMAT } = require("./store.js");

const listed = d => d.slice(0, 20).map(x => "\n      " + x).join("") + (d.length > 20 ? "\n      and " + (d.length - 20) + " more" : "");

// command: setup, add, disable, update or rollback. ids: the campaigns named; for setup null (no choice given), "all" or a list.
// store: store.js open(); catalog: { catalog, digest } or null; source: source.js, or null; app: this application's version;
// image, imageId: what .env names and its local id; container: the image the existing container was made from, or "".
function makePlan({ command, ids = null, store, catalog = null, source = null, app, image = "", imageId = "", container = "", backupMade = false }) {
  const items = [], notes = [], blocks = [], moves = [], lock = store.lock(), kept = store.keptLock(), folders = store.folders();
  const plan = { command, items, notes, blocks, moves, next: null, rotate: false, change: false, unpackBytes: 0 };
  const have = new Map((lock ? lock.packs : []).map(p => [p.id, p]));
  // the catalog beside compose.yaml may be from an older download: what is installed counts
  if (catalog && !source && lock && command !== "update" && catalog.digest !== lock.catalog) catalog = null;
  const offered = new Map((catalog ? catalog.catalog.packs : []).map(p => [p.id, p])), all = [...offered.keys()];
  const needsCatalog = ["setup", "add", "update"].includes(command);
  const stop = why => { blocks.push(why); return plan; };

  if (!folders && (lock || command !== "setup")) return stop("The packs folder is missing. If this is the right folder, make an empty one named packs, then run setup.");
  if (!lock && command !== "setup") return stop(command === "rollback" ? "There is no earlier selection to go back to." : "Nothing was set up here yet. Run setup first.");
  if (needsCatalog && !catalog && !(command === "setup" && lock && ids === null)) return stop("This needs the files of the release: name their folder with --from, or put them in a folder named release beside compose.yaml.");
  if (needsCatalog && catalog) {
    const c = catalog.catalog;
    if (c.release !== app) blocks.push("These files are of release " + c.release + ", and DVTT_IMAGE in .env is version " + app + ". Campaigns and application are changed together: back up your games as the upgrade guide says, set DVTT_IMAGE=" + c.image + " in .env, then run " + (lock ? "update" : "setup") + " with --backup-made.");
    if (lock && command !== "update" && catalog.digest !== lock.catalog) return stop("These files are of release " + c.release + " and the campaigns here of " + lock.release + ". Run update to change to another release.");
    if (c.draft) notes.push("This release is a draft, for trying out.");
    if (c.image !== image) notes.push("The release names the image " + c.image + ", and .env names " + image + ".");
  }

  // the campaigns afterwards, and which of them this command is about
  let target, about;
  if (command === "setup") {
    if (ids === null && !lock) return stop("Say which campaigns you want: --full, --packs <id>,<id> or --packs none. This release has " + (all.join(", ") || "none") + ".");
    about = ids === null ? [...have.keys()] : ids === "all" ? all : ids; target = about;
  } else if (command === "add") { about = ids; target = [...have.keys(), ...ids.filter(id => !have.has(id))]; }
  else if (command === "disable") { about = []; target = [...have.keys()].filter(id => !ids.includes(id)); }
  else if (command === "update") { about = target = [...have.keys()]; }
  else {
    if (lock.rolledBack) { notes.push("The selection before the last change is already back. To go forward again, use packs add, packs disable or update."); return plan; }
    if (!kept) return stop("There is no earlier selection to go back to.");
    about = target = kept.packs.map(p => p.id);
  }
  const unknown = needsCatalog && catalog ? about.filter(id => !offered.has(id) && !have.has(id)) : [];
  if (unknown.length) return stop("There is no campaign " + unknown.join(", ") + " in this release. It has " + (all.join(", ") || "none") + ".");
  if (command === "disable") for (const id of ids) if (!have.has(id)) {
    if (folders.includes(id)) blocks.push("The installer did not put packs/" + id + " there, so it does not take it out. Move the folder out of packs yourself.");
    else notes.push(id + " is not offered now: nothing to take out.");
  }

  const next = [], entry = p => ({ id: p.id, title: p.title, release: catalog.catalog.release, revision: p.revision, schemaVersion: p.schemaVersion, sha256: p.sha256, bytes: p.expandedBytes });
  const edited = (id, d, what) => blocks.push("packs/" + id + " has changes made here, so it is not " + what + ":" + listed(d) + "\n    To keep them, move the folder out of packs to a place of your own, then run this again.");
  for (const id of target) {
    const mine = have.get(id), changes = mine && store.changes(id, mine.files), was = mine && { ...mine };
    if (!about.includes(id)) { // only looked at
      if (!changes) notes.push("The folder packs/" + id + " is missing. packs add " + id + " puts it back."); else if (changes.length) notes.push("packs/" + id + " has changes made here. It stays as it is.");
      next.push(was); continue;
    }
    const offer = offered.get(id), old = kept && kept.packs.find(p => p.id === id);
    const want = command === "rollback" ? { ...old } : command !== "update" && mine ? was : offer ? entry(offer) : was;
    if (command === "update" && !offer) notes.push(mine.title + " is not in this release. The one you have stays: packs disable " + id + " stops offering it.");
    next.push(want);
    if (mine && changes) {
      if (mine.revision === want.revision) { want.files = mine.files; items.push({ action: "keep", ...want }); if (changes.length) notes.push("packs/" + id + " has changes made here. It stays as it is."); continue; }
      if (changes.length) { edited(id, changes, "replaced"); continue; }
    } else if (folders && folders.includes(id)) {
      const files = store.same(id, want.revision);
      if (!files) { blocks.push("There is a folder packs/" + id + " that the installer did not put there, and it is not the campaign of this release. Move it out of packs, then run this again."); continue; }
      want.files = files; items.push({ action: "use", ...want }); continue;
    }
    // it has to come from somewhere: the copy kept from the last change, or a ZIP of the release
    const out = Boolean(mine && changes), action = out ? "replace" : mine ? "put back" : "add";
    const copy = old && old.revision === want.revision ? store.keptChanges(id, old.files) : null;
    if (copy && !copy.length) { want.files = old.files; moves.push({ id, out, in: "kept" }); items.push({ action, from: "kept", ...want }); continue; }
    if (!offer || offer.revision !== want.revision) { blocks.push(want.title + " is no longer here and not in the files of the release" + (copy ? ": the copy kept to go back was changed" : "") + "." + (command === "rollback" ? "" : " packs disable " + id + " stops offering it.")); continue; }
    try { if (!source) throw new Error(offer.asset + " is needed: name the folder of the release files with --from."); source.check(offer); }
    catch (e) { blocks.push(e.message); continue; }
    moves.push({ id, out, in: "zip", pack: offer }); items.push({ action, from: "zip", ...want }); plan.unpackBytes += want.bytes;
  }
  for (const p of have.values()) if (!target.includes(p.id)) {
    const changes = store.changes(p.id, p.files);
    if (changes && changes.length) { edited(p.id, changes, "taken out"); continue; }
    if (changes) moves.push({ id: p.id, out: true, in: "" });
    items.push({ action: "stop offering", ...p });
  }
  const own = (folders || []).filter(f => !have.has(f) && !target.includes(f));
  if (own.length) notes.push("Not from the installer, left alone and still offered: " + own.map(f => "packs/" + f).join(", ") + ".");
  if (command === "update" && catalog) { const more = all.filter(id => !have.has(id)); if (more.length) notes.push("Also in this release: " + more.join(", ") + ". packs add gets them."); }

  // The image in .env is not the one the tabletop was last started with: the next start changes the application.
  const other = container ? container !== image : Boolean(lock) && lock.image !== image;
  const imageChange = other || Boolean(lock && lock.image === image && lock.imageId && imageId && lock.imageId !== imageId);
  const packsKey = list => JSON.stringify(list.map(p => [p.id, p.revision]).sort()), from = command === "rollback" ? kept : null;
  const release = from ? from.release : needsCatalog && catalog ? catalog.catalog.release : lock.release, digest = from ? from.catalog : needsCatalog && catalog ? catalog.digest : lock.catalog;
  plan.rotate = !lock || packsKey(lock.packs) !== packsKey(next);
  plan.change = plan.rotate || moves.length > 0 || digest !== lock.catalog || (imageChange && ["setup", "update"].includes(command));
  if (plan.change && imageChange) {
    if (backupMade) notes.push("The application changes to " + image + ". The installer cannot undo that: the backup you made can.");
    else blocks.push("The next start changes the application to " + image + (container || lock ? " (from " + (container || lock.image) + ")" : "") + ". That can change your saved games, and the installer does not back them up. Make a backup as the upgrade guide says, then run this again with --backup-made.");
  }
  if (plan.unpackBytes) {
    const free = store.freeBytes(), need = plan.unpackBytes + 5e6;
    if (free < need) blocks.push("There is not enough room on the disk: " + Math.ceil(need / 1e6) + " MB are needed and " + Math.floor(free / 1e6) + " MB are free.");
    plan.freeBytes = free;
  }
  // what was kept is the selection that a rollback undid, until a change of campaigns puts another in its place
  const back = command === "rollback" || Boolean(lock && lock.rolledBack && !plan.rotate);
  plan.next = { format: LOCK_FORMAT, generation: (lock ? lock.generation : 0) + 1, release, catalog: digest, image, ...(imageId ? { imageId } : {}), ...(back ? { rolledBack: true } : {}), packs: next };
  return plan;
}

module.exports = { makePlan };
