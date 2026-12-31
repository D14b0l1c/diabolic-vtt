// Diabolic VTT - the DM's screen shows only the materials of the map the DM is viewing (content/room-materials.json,
// engine/room-materials.js, sent to the DM as catalog.roomMaterials): creature tokens and stats, events and goals, Library
// covers, Essences, candy and Reference notes. "Show everything" (off each time the page is opened) shows the rest. A
// map without an entry, and a campaign without the file, show everything and have no switch. A player's screen is sent
// nothing of it. lists, allows and allowsNote are pure (tests/room-materials.test.js).
const RoomMaterials = (() => {
  // the lists of the map at this address, or null when that map is shown everything
  function lists(cat, url) {
    const rooms = cat && cat.roomMaterials && cat.roomMaterials.rooms, map = rooms && (cat.maps || []).find(m => m.url === url);
    return map && Object.prototype.hasOwnProperty.call(rooms, map.name) ? rooms[map.name] : null;
  }
  const allows = (L, kind, value) => !L || !L[kind] || L[kind].includes(value);
  const allowsNote = (L, url) => !L || !L.notes || L.notes.some(n => n === url || (n.endsWith("/") && url.startsWith(n)));

  // A note without the sections that belong to other rooms. owned: ["<note url>#<heading>"] every room's; mine: this room's.
  // A section runs from its heading to the next heading of its own level or higher. "|Candy" instead of a heading names
  // the table rows whose first cell is that word.
  function cut(text, url, owned, mine) {
    const prefix = url + "#", drop = new Set(owned.filter(s => s.startsWith(prefix) && !mine.includes(s)).map(s => s.slice(prefix.length).toLowerCase()));
    if (!drop.size) return text;
    let level = 0;
    return String(text).split("\n").filter(line => {
      const row = /^\s*\|([^|]*)\|/.exec(line);
      if (row && drop.has("|" + row[1].replace(/\*/g, "").trim().toLowerCase())) return false;
      const m = /^(#{1,6})\s+(.*?)\s*$/.exec(line);
      if (m && (!level || m[1].length <= level)) level = drop.has(m[2].toLowerCase()) ? m[1].length : 0;
      return !level;
    }).join("\n");
  }
  const owned = () => Object.values((catalog.roomMaterials && catalog.roomMaterials.rooms) || {}).flatMap(r => r.sections || []);
  const trim = (text, url) => { const L = now(); return L ? cut(text, url, owned(), L.sections || []) : text; };

  let all = false, sig = "", shownMap = null, shownCat = null;
  const page = typeof document === "object" && typeof $ === "function";
  // what is filtered right now, or null (not the DM, everything asked for, or a map with no entry)
  const now = () => (page && isDM() && !all ? lists(catalog, viewMap()) : null);
  // a tool no entry of the file names is not filtered
  const of = (kind, value) => (kind === "tools" && !(catalog.roomMaterials && catalog.roomMaterials.tools || []).includes(value)) || allows(now(), kind, value);
  const note = url => allowsNote(now(), url);
  // named by no map's list: a monster the DM added to the campaign later. It is shown on every map, or it could not be found.
  const unlisted = (cat, name) => !Object.values((cat && cat.roomMaterials && cat.roomMaterials.rooms) || {}).some(r => (r.creatures || []).includes(name));
  // a creature's token or stats: the map's own, one no map names, and whatever already stands on this map
  function creature(name, url) {
    if (allows(now(), "creatures", name) || unlisted(catalog, name)) return true;
    const vm = viewMap();
    return (state.tokens || []).some(t => t.map === vm && (url ? t.url === url : (String(t.name || "") + " ").startsWith(name + " ")));
  }
  // the map's own entry writes this kind down, even with nothing in it (a room that searches the Library has its roll box)
  function has(kind) {
    const vm = viewMap(), own = catalog.roomMaterials && catalog.roomMaterials.own, map = own && (catalog.maps || []).find(m => m.url === vm);
    return !!map && (own[map.name] || []).includes(kind);
  }
  // Reference notes a map lists that the menu leaves out (a district's location note, a creature's powers): the map's own, or
  // every map's while everything is asked for. A map without an entry has none, as before.
  function extras(cat, url, everything) {
    const own = lists(cat, url); if (!own) return [];
    const wanted = new Set(everything ? Object.values(cat.roomMaterials.rooms).flatMap(r => r.notes || []) : own.notes || []);
    return (cat.notes || []).filter(n => n.hidden && wanted.has(n.url)).map(n => ({ ...n, group: "Notes for this map", name: n.name === "00 Main" ? decodeURIComponent(n.url.split("/").slice(-2)[0]) : n.name }));
  }
  const extraNotes = () => (page && isDM() ? extras(catalog, viewMap(), all) : []);
  // the map's reminders that still stand: one that names a book goes once that book has been shown to the players
  const reminders = (L, found) => ((L && L.reminders) || []).filter(r => !r.until || !found.includes(r.until));
  function drawReminders(vm) {
    const box = $("#roomReminder"), found = ((state.library && state.library.found) || []).map(e => e.id);
    const list = reminders(lists(catalog, vm), [...found, ...(state.grants || []).filter(g => g.kind === "book").map(g => g.ref)]);
    box.hidden = !list.length;
    box.textContent = list.map(r => "Reminder: " + r.text).join("\n");
  }
  // the names of the things that belong to the map on screen (every map's while everything is asked for)
  function items() {
    const own = page && isDM() ? lists(catalog, viewMap()) : null; if (!own) return [];
    return [...new Set(all ? Object.values(catalog.roomMaterials.rooms).flatMap(r => r.items || []) : own.items || [])];
  }
  // drawn again when the map, the switch, the catalog or what stands on the map changes
  function render() {
    if (!page) return;
    const dm = isDM(), vm = dm ? viewMap() : null, entry = dm && !!lists(catalog, vm);
    if (dm) drawReminders(vm);
    for (const box of document.querySelectorAll(".rm-switch")) { box.hidden = !entry; box.querySelector("input").checked = all; }
    for (const el of document.querySelectorAll("#lairGroupCreate")) el.style.display = of("tools", "devilsDie") ? "" : "none";
    for (const el of document.querySelectorAll(`.hint > [data-feature="tricksOrTreats"]`)) el.style.display = of("tools", "candy") ? "" : "none";
    if (!dm || !catalog.roomMaterials) return;
    const next = JSON.stringify([vm, all, (state.tokens || []).filter(t => t.map === vm).map(t => [t.name, t.url])]);
    if (next === sig && catalog === shownCat) return;
    const moved = vm !== shownMap;
    sig = next; shownMap = vm; shownCat = catalog;
    renderPalette(); renderMonsterPick(); renderRefPick();
    // a note of another map that was left open under Reference is closed when the DM changes maps
    if (moved && refUrl && !note(refUrl) && (catalog.notes || []).some(n => n.url === refUrl && (!n.hidden || Object.values(catalog.roomMaterials.rooms).some(r => (r.notes || []).includes(n.url))))) { $("#refPick").value = ""; openRefNote(""); }
    else if (refUrl && owned().some(s => s.startsWith(refUrl + "#"))) openRefNote(refUrl); // drawn again with this room's sections
  }
  function show(value) { all = !!value; sig = ""; renderAll(); }
  if (page) for (const box of document.querySelectorAll(".rm-switch input")) box.addEventListener("change", e => show(e.target.checked));
  const mapped = () => page && isDM() && !!lists(catalog, viewMap());
  return { cut, trim, items, reminders, extras, extraNotes, lists, allows, allowsNote, unlisted, of, note, creature, has, mapped, render, show, active: () => !!now() };
})();
if (typeof module === "object" && module.exports) module.exports = RoomMaterials;
// drawn with everything else a state update redraws (app.js renderAll)
if (typeof renderAll === "function") renderAll = (base => function () { RoomMaterials.render(); base(); })(renderAll);
