"use strict";
// Where the DM draws the region map of a map project (docs/region-maps.md): places inside places, an outline of each on the map round
// it, and the ways from a spot in one room to a spot in another. Every change is checked here with the server's own code
// (engine/atlas.js) and saved as a whole. Loaded with the room drawing page (map-builder-load.js).
const RegionBuilder = (() => {
  const HOST = globalThis.MapBuilderHost || { base: "/api/v1/map-projects", headers: () => ({ "x-connection": connection }) }; // see map-builder.js
  const T = SceneGeometry.TICKS, esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const el = document.createElement("div"); el.id = "regionBuilder"; el.hidden = true; document.body.append(el);
  const $ = s => el.querySelector(s), newId = p => p + "-" + [...crypto.getRandomValues(new Uint8Array(6))].map(n => n.toString(16).padStart(2, "0")).join("");
  let project = null, data = null, atlas = null, revision = 0, waiting = null, saving = null, on = null, place = null, link = null, ship = null, corners = null, scenes = new Map(), drag = null, stale = false, asked = null;
  const KIND = { world: "World", region: "Region", settlement: "Town or village", ocean: "Sea", island: "Island", vessel: "Ship", building: "Building", room: "Room", cave: "Cave or mine", sky: "Sky", station: "Ship or station in space", system: "Stars and planets", other: "Other" };
  const say = (text, bad) => { const n = $("#rbSay"); n.textContent = text; n.classList.toggle("bad", !!bad); };
  async function ask(method, path, body) {
    const r = await fetch(HOST.base + "/" + project + path, { method, cache: "no-store", headers: { ...HOST.headers(), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body && JSON.stringify(body) }), out = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error((out && out.error && out.error.message) || "The server could not do that."), { code: (out && out.error && out.error.code) || "SERVER" });
    return out;
  }
  const board = id => data.boards.find(b => b.id === id), anchor = id => atlas.anchors.find(a => a.id === id), placeOf = id => atlas.places.find(p => p.id === id);
  const taken = d => { data = d; revision = d.revision; };

  // ----- one change: made on a copy, checked, shown, and sent. The newest state is sent when the one before it has been answered -----
  function change(make) {
    if (stale) { say("The region map was changed on another screen. Close this page and open it again.", true); return false; }
    const next = structuredClone(atlas);
    try { make(next); const used = new Set(next.links.flatMap(l => [l.from, l.to]).concat((next.vessels || []).map(v => v.helm), next.start || [])); next.anchors = next.anchors.filter(a => used.has(a.id)); atlas = Atlas.validate(next, new Map(data.boards.map(b => [b.id, b]))); }
    catch (e) { say(e.message, true); refresh(); return false; }
    say(""); waiting = { operationId: newId("op"), atlas }; send(); refresh(); return true;
  }
  function send() { return saving = saving || (async () => {
    try {
      for (let tries = 0; waiting && !stale;) {
        const op = waiting; op.expectedRevision ??= revision; $("#rbSaved").textContent = "Saving…";
        try { const d = await ask("POST", "/atlas", { operationId: op.operationId, expectedRevision: op.expectedRevision, atlas: op.atlas }); taken(d); tries = 0; if (waiting === op) waiting = null; }
        catch (e) {
          // an answer that was lost: this very request is sent until it is answered, and only then what came after it
          if (["SERVER", "STALE_CONNECTION", "SAVE_FAILED", "STORAGE_FULL"].includes(e.code) || !e.code) { $("#rbSaved").textContent = "Not saved yet, trying again"; if (waiting !== op) { const later = waiting; waiting = op; op.next = later; } await new Promise(r => setTimeout(r, Math.min(10000, 500 * 2 ** tries++))); continue; }
          if (e.code === "STALE_REVISION") stale = true; waiting = null; say(e.message, true); return;
        }
        if (!waiting && op.next) waiting = op.next;
      }
    } finally { saving = null; $("#rbSaved").textContent = stale || waiting ? "Not saved" : "Saved"; if (!busy()) refresh(); }
  })(); }

  // ----- what is on the page -----
  const option = (v, text, now) => `<option value="${esc(v)}" ${v === now ? "selected" : ""}>${esc(text)}</option>`;
  const inside = p => { const all = new Set(Atlas.within(atlas, p.id)); return atlas.places.filter(x => !all.has(x.id)); };
  function tree(parent, depth) { return depth > 13 ? "" : atlas.places.filter(p => p.parentId === parent).map(p => `<li><button type="button" data-pick="${esc(p.id)}" aria-pressed="${p.id === place}">${esc(p.name)}</button>${tree(p.id, depth + 1)}</li>`).join("").replace(/^(.+)$/s, "<ul>$1</ul>"); }
  function placeForm() {
    const p = placeOf(place); if (!p) return "";
    const drawn = p.parentId && atlas.regions.some(r => r.placeId === p.id && r.overviewId === p.parentId), free = data.boards.filter(b => b.id === p.boardId || !atlas.places.some(x => x.boardId === b.id));
    return `<h3>${esc(p.name)}</h3><label>Name <input data-p="name" maxlength="80" value="${esc(p.name)}"></label><label>What it is <select data-p="kind">${Object.entries(KIND).map(([v, t]) => option(v, t, p.kind)).join("")}</select></label>
      <label>It lies in <select data-p="parentId">${option("", "Nothing", p.parentId || "")}${inside(p).map(x => option(x.id, x.name, p.parentId)).join("")}</select></label>
      <label>Its room <select data-p="boardId">${option("", "None", p.boardId || "")}${free.map(b => option(b.id, b.name, p.boardId)).join("")}</select></label>
      <label>Players know of it <select data-p="discovery">${option("visit", "Once a hero has been there", p.discovery)}${option("known", "From the start", p.discovery)}</select></label>
      <p>${p.parentId ? `<button type="button" data-do="outline">${drawn ? "Draw its outline again" : "Draw its outline"}</button> ` : ""}<button type="button" data-do="enter">Show its map</button> ${roomsIn(p.id).length ? `<button type="button" data-do="sail">${(atlas.vessels || []).some(v => v.placeId === p.id) ? "Where it sails" : "Let it sail"}</button>` : ""} <button type="button" data-do="dropPlace">Remove</button></p>`;
  }
  const vessel = id => (atlas.vessels || []).find(v => v.id === id), roomsIn = id => Atlas.within(atlas, id).map(p => placeOf(p).boardId).filter(Boolean);
  const helmOf = () => vessel(ship) && { helm: vessel(ship).helm }; // so that the spot forms below work on it as on a way
  function shipForm() {
    const v = vessel(ship), p = placeOf(v.placeId);
    return `<h3>${esc(p.name)} sails</h3><p class="hint">Whoever stands at the helm takes it from one harbor to another, with everybody in its rooms. Give the ways ashore the condition “While the ship lies at …”.</p>
      ${v.stops.map((s, i) => `<fieldset><legend>Harbor ${i + 1}</legend><label>Name <input data-stop="name" data-n="${i}" maxlength="80" value="${esc(s.name)}"></label><label>Minutes to sail there <input data-stop="minutes" data-n="${i}" type="number" min="0" max="525600" value="${s.minutes}"></label>${v.stops.length > 2 ? `<button type="button" data-do="dropStop" data-n="${i}">Remove</button>` : ""}</fieldset>`).join("")}
      <p><button type="button" data-do="newStop">Another harbor</button></p><label>At the start it lies at <select data-ship="start">${v.stops.map(s => option(s.id, s.name, v.start)).join("")}</select></label>
      ${spotForm("helm", v, roomsIn(v.placeId))}<p><button type="button" data-do="dropShip">It does not sail</button></p>`;
  }
  // two doors of a room of which only one can be open
  function locks() {
    const rooms = data.boards.filter(b => b.doors.length > 1), nameOf = (b, id) => "door " + (b.doors.findIndex(d => d.id === id) + 1);
    return !rooms.length ? "" : `<details ${(atlas.airlocks || []).length ? "open" : ""}><summary>Airlocks</summary><p class="hint">Two doors of a room, of which only one can stand open.</p><ul>${(atlas.airlocks || []).map(a => { const b = board(a.boardId); return `<li>${esc(b.name)}: ${a.doors.map(d => nameOf(b, d)).join(" and ")} <button type="button" data-do="dropLock" data-id="${esc(a.id)}">Remove</button></li>`; }).join("")}</ul>
      <label>New airlock <select id="rbLock">${rooms.flatMap(b => b.doors.flatMap((d, i) => b.doors.slice(i + 1).map((e, j) => option(b.id + "/" + d.id + "/" + e.id, b.name + ": doors " + (i + 1) + " and " + (i + j + 2), "")))).join("")}</select></label><p><button type="button" data-do="newLock">Add it</button></p></details>`;
  }
  const spotName = a => a ? board(a.boardId).name + ", " + a.name : "";
  function spotForm(side, l, only) {
    const a = anchor(l[side]), what = { from: "Leaves from", to: "Arrives at", helm: "The helm" }[side], rooms = only ? data.boards.filter(b => only.includes(b.id) || b.id === a.boardId) : data.boards;
    return `<fieldset><legend>${what}</legend><label>Room <select data-room="${side}">${rooms.map(b => option(b.id, b.name, a.boardId)).join("")}</select></label><label>Name of the spot <input data-spot="${side}" maxlength="80" value="${esc(a.name)}"></label><label>Height in feet, if not on the ground <input type="number" min="-500" max="500" data-high="${side}" value="${a.heightFt ?? ""}"></label>
      <p class="hint">Drag over the squares of the spot.</p><canvas data-board="${side}" tabindex="0" aria-label="${what}: ${esc(spotName(a))}, square ${a.at[0] + 1} across, ${a.at[1] + 1} down. The arrow keys move it."></canvas></fieldset>`;
  }
  function linkForm() {
    const l = atlas.links.find(x => x.id === link); if (!l) return "";
    const doors = board(anchor(l.from).boardId).doors, need = (l.needs || [])[0] || {}, back = atlas.links.some(x => x.from === l.to && x.to === l.from);
    return `<h3>${esc(l.name)}</h3><label>What the hero does <input data-l="name" maxlength="80" value="${esc(l.name)}"></label>${spotForm("from", l)}${spotForm("to", l)}
      <label>Minutes it takes <input data-l="minutes" type="number" min="0" max="525600" value="${l.minutes}"></label>
      <label>Who goes <select data-l="party">${option("one", "Each hero alone", l.party)}${option("together", "Everybody there, once all agree", l.party)}</select></label>
      <label>It is open <select data-l="needs">${option("", "Always", need.kind || "")}${doors.map((d, i) => option("door:" + d.id, "While door " + (i + 1) + (d.secret ? " (secret)" : d.locked ? " (locked)" : "") + " is open", need.kind === "doorOpen" ? "door:" + need.doorId : "") + option("shut:" + d.id, "While door " + (i + 1) + " is shut (an airlock)", need.kind === "doorShut" ? "shut:" + need.doorId : "")).join("")}${(atlas.vessels || []).flatMap(v => v.stops.map(s => option("ship:" + v.id + "/" + s.id, "While " + placeOf(v.placeId).name + " lies at " + s.name, need.kind === "vesselAt" ? "ship:" + need.vesselId + "/" + need.stopId : ""))).join("")}${[["canSwim", "For those who swim like a fish"], ["canFly", "For those who can fly"], ["canBreathe", "For those who can breathe there"]].map(([k, t]) => option("can:" + k, t, "can:" + need.kind)).join("")}${atlas.places.map(p => option("been:" + p.id, "Once somebody has been in " + p.name, need.kind === "beenTo" ? "been:" + need.placeId : "")).join("")}</select></label>
      <label>On the way they get <select data-l="gives">${option("", "Nothing", l.gives || "")}${option("water", "Something to breathe under water with", l.gives)}${option("vacuum", "A suit for empty space", l.gives)}</select></label>
      <label class="rb-check"><input type="checkbox" data-l="secret" ${l.secret ? "checked" : ""}> Secret: seen only by a hero who stands there, and not where it leads</label>
      <p>${back ? "" : '<button type="button" data-do="back">Make the way back</button> '}<button type="button" data-do="start" ${atlas.start === l.from ? "disabled" : ""}>${atlas.start === l.from ? "The heroes start here" : "Start the heroes here"}</button> <button type="button" data-do="dropLink">Remove</button></p>`;
  }
  function side() {
    const wrong = data.findings, last = place && placeOf(place);
    return `<form id="rbNew"><h3>Places</h3>${tree(undefined, 0) || '<p class="hint">Start with the largest: a world, a coast, a town.</p>'}<label>New place${last ? " in " + esc(last.name) : ""} <input name="name" maxlength="80" required></label><p><button>Add it</button></p></form>${placeForm()}
      <h3>Ways</h3><p class="hint">Being inside a place moves nobody. Heroes go only by a way.</p><ul>${atlas.links.map(l => `<li><button type="button" data-link="${esc(l.id)}" aria-pressed="${l.id === link}">${esc(l.name)}</button> <small>${esc(board(anchor(l.from).boardId).name)} to ${esc(board(anchor(l.to).boardId).name)}</small></li>`).join("")}</ul>
      <p><button type="button" data-do="newLink" ${data.boards.length < 2 ? "disabled" : ""}>New way</button></p>${data.boards.length < 2 ? '<p class="hint">A way needs two rooms. Draw a second one first.</p>' : ""}
      ${locks()}<h3>Rules</h3><label>Under water and without air <select id="rbRules">${option("", "Say what it is like, no rules", atlas.rules || "")}${option("warn", "Count the breath and warn", atlas.rules)}${option("apply", "Count the breath, and act when it is gone", atlas.rules)}</select></label>
      <p class="hint">${{ "": "Nobody drowns. You decide what happens.", warn: "Heroes read how long their breath lasts. What happens then is yours to say.", apply: "Out of breath, a hero falls to 0 hit points. Swimming takes twice the movement." }[atlas.rules || ""]}</p>
      <h3>${HOST.own ? "What is still missing" : "Into the game"}</h3><div role="status">${wrong.map(f => `<p class="${f.severity === "error" ? "bad" : "hint"}">${esc(f.message)}</p>`).join("")}${data.inGame ? `<p class="hint">${data.inGame.current ? "The game has the region map as it is here." : "The game has an older region map."}</p>` : ""}</div>
      ${HOST.own ? (wrong.length ? "" : '<p>Nothing.</p>') + '<p class="hint">It goes with the map. In a game, put the rooms in first and then the region map, on the drawing page of the Map tab.</p>' : `<p><button type="button" data-do="put" ${wrong.some(f => f.severity === "error") || (data.inGame && data.inGame.current) ? "disabled" : ""}>Put it in the game</button></p>`}`;
  }
  function main() {
    if (ship) return shipForm();
    if (link) return linkForm();
    const p = placeOf(on); if (!p) return '<p class="hint">Add a place to begin.</p>';
    const up = placeOf(p.parentId), outlines = atlas.regions.filter(r => r.overviewId === on).map(r => ({ place: r.placeId, name: placeOf(r.placeId).name, points: r.points, chosen: r.placeId === place }));
    return `<h3>Map of ${esc(p.name)}</h3><p>${up ? `<button type="button" data-do="up">Back to ${esc(up.name)}</button> ` : ""}${corners ? `Press the corners of ${esc(placeOf(place).name)}. <button type="button" data-do="done" ${corners.length < 3 ? "disabled" : ""}>Finish the outline</button> <button type="button" data-do="stop">Cancel</button>` : outlines.length ? "" : '<span class="hint">Nothing is drawn on it yet. Choose a place that lies in it, then “Draw its outline”.</span>'}</p>` + RegionMap.chart(outlines, "Map of " + p.name, { press: !corners, corners: corners || [] });
  }
  // in the middle of a drag or of typing: the page is made again by that change, not by an answer that comes in between
  const busy = () => { const f = document.activeElement; return !!drag || (!!f && el.contains(f) && f.tagName === "INPUT" && f.type !== "checkbox" && f.value !== f.defaultValue); };
  function refresh() {
    if (el.hidden || !data) return;
    if (!placeOf(place)) place = null; if (!placeOf(on)) on = (atlas.places.find(p => p.parentId === undefined) || {}).id || null; if (!atlas.links.some(l => l.id === link)) link = null; if (!vessel(ship)) ship = null;
    const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement : null, again = focus && [...focus.attributes].find(a => /^data-/.test(a.name));
    $("#rbSide").innerHTML = side(); $("#rbMain").innerHTML = main(); for (const c of el.querySelectorAll("canvas")) paint(c);
    if (again && !focus.isConnected) { const b = el.querySelector(`[${again.name}="${CSS.escape(again.value)}"]`); if (b) b.focus(); }
  }

  // ----- the squares of a spot, on a small drawing of its room -----
  async function sceneOf(id) { if (!scenes.has(id)) { scenes.set(id, null); try { scenes.set(id, (await ask("GET", "/boards/" + id + "/draft")).scene); for (const c of el.querySelectorAll("canvas")) if (spotOf(c).boardId === id) paint(c); } catch (e) { scenes.delete(id); say(e.message, true); } } return scenes.get(id); }
  const spotOf = c => anchor((c.dataset.board === "helm" ? helmOf() : atlas.links.find(l => l.id === link))[c.dataset.board]);
  function paint(c) {
    const a = spotOf(c), scene = scenes.get(a.boardId); if (!scene) return void sceneOf(a.boardId);
    const { columns, rows } = scene.grid, square = Math.max(4, Math.min(28, Math.floor(420 / Math.max(columns, rows)))), v = SceneDraw.view(scene, square), dpr = Math.min(2, devicePixelRatio || 1), ctx = c.getContext("2d");
    c.width = Math.round(v.width * dpr); c.height = Math.round(v.height * dpr); c.style.width = v.width + "px"; c.style.height = v.height + "px"; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); SceneDraw.draw(ctx, scene, { square, art: MapBuilder.artOf(scene), editing: true });
    const { at, size } = drag && drag.c === c.dataset.board ? drag.spot : a, [x, y] = v.xy(at.map(n => n * T)), [x2, y2] = v.xy(at.map((n, i) => (n + size[i]) * T)); ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(x, y, x2 - x, y2 - y); ctx.lineWidth = 3; ctx.strokeStyle = getComputedStyle(el).getPropertyValue("--gold"); ctx.strokeRect(x, y, x2 - x, y2 - y); c.view = { v, columns, rows };
  }
  const squareAt = (c, ev) => { const r = c.getBoundingClientRect(), { v, columns, rows } = c.view, p = v.ticks(ev.clientX - r.left, ev.clientY - r.top); return [Math.max(0, Math.min(columns - 1, Math.floor(p[0] / T))), Math.max(0, Math.min(rows - 1, Math.floor(p[1] / T)))]; };
  const spotFrom = (a, b) => ({ at: a.map((v, i) => Math.min(v, b[i])), size: a.map((v, i) => Math.min(20, Math.abs(v - b[i]) + 1)) });
  // a spot that another way uses too stays as it is for that one
  const edit = (next, side, set) => { const l = side === "helm" ? next.vessels.find(v => v.id === ship) : next.links.find(x => x.id === link), a = next.anchors.find(x => x.id === l[side]); Object.assign(a, set); };

  const freeSpot = id => ({ id: newId("spot"), boardId: id, name: "Way in and out", at: [0, 0], size: [1, 1] });
  const act = {
    outline() { on = placeOf(place).parentId; link = null; corners = []; refresh(); }, stop() { corners = null; refresh(); },
    done() { const points = corners; corners = null; if (!change(a => { a.regions = a.regions.filter(r => r.placeId !== place || r.overviewId !== on); a.regions.push({ id: newId("outline"), overviewId: on, placeId: place, points }); })) corners = points; refresh(); },
    enter() { on = place; link = ship = corners = null; refresh(); }, up() { on = placeOf(on).parentId; corners = null; refresh(); },
    dropPlace() { const p = placeOf(place); if (atlas.places.some(x => x.parentId === p.id)) return say("Remove or move the places in it first.", true); change(a => { a.places = a.places.filter(x => x.id !== p.id); a.regions = a.regions.filter(r => r.placeId !== p.id && r.overviewId !== p.id); }); },
    sail() { const had = (atlas.vessels || []).find(v => v.placeId === place); if (had) { ship = had.id; return refresh(); } const spot = freeSpot(roomsIn(place)[0]), id = newId("ship"), stops = ["Home harbor", "Another harbor"].map(name => ({ id: newId("stop"), name, minutes: 60 })); spot.name = "Helm"; if (change(a => { a.anchors.push(spot); a.vessels = [...(a.vessels || []), { id, placeId: place, helm: spot.id, stops, start: stops[0].id }]; })) { ship = id; link = corners = null; refresh(); } },
    newStop() { change(a => a.vessels.find(v => v.id === ship).stops.push({ id: newId("stop"), name: "Another harbor", minutes: 60 })); },
    dropStop(b) { change(a => { const v = a.vessels.find(x => x.id === ship); v.stops.splice(Number(b.dataset.n), 1); if (!v.stops.some(s => s.id === v.start)) v.start = v.stops[0].id; }); },
    dropShip() { if (atlas.links.some(l => (l.needs || []).some(n => n.vesselId === ship))) return say("A way still waits for this ship. Change that way first.", true); change(a => { a.vessels = a.vessels.filter(v => v.id !== ship); }); },
    newLock() { const v = $("#rbLock").value.split("/"); change(a => { a.airlocks = [...(a.airlocks || []), { id: newId("lock"), boardId: v[0], doors: [v[1], v[2]] }]; }); }, dropLock(b) { change(a => { a.airlocks = a.airlocks.filter(x => x.id !== b.dataset.id); }); },
    newLink() { const [x, y] = data.boards, from = freeSpot(x.id), to = freeSpot(y.id), id = newId("way"); if (change(a => { a.anchors.push(from, to); a.links.push({ id, from: from.id, to: to.id, name: "Go to " + y.name.slice(0, 70), minutes: 0, party: "one" }); a.start = a.start || from.id; })) { link = id; ship = corners = null; refresh(); } },
    back() { const l = atlas.links.find(x => x.id === link), id = newId("way"); if (change(a => a.links.push({ id, from: l.to, to: l.from, name: ("Back to " + board(anchor(l.from).boardId).name).slice(0, 80), minutes: l.minutes, party: l.party }))) { link = id; refresh(); } },
    start() { change(a => { a.start = a.links.find(l => l.id === link).from; }); },
    dropLink() { change(a => { const gone = a.links.find(l => l.id === link); a.links = a.links.filter(l => l !== gone); if (!a.links.some(l => l.from === a.start || l.to === a.start)) a.start = a.links.length ? a.links[0].from : null; }); },
    async put() {
      while (saving) await saving; if (waiting || stale) return;
      asked = asked && asked.revision === revision ? asked : { revision, id: newId("put") };
      taken(await ask("POST", "/atlas/publish", { operationId: asked.id, expectedRevision: revision })); refresh(); say("The region map is in the game. A hero who stands at a way sees it, and a press takes it.");
    },
    async close() { if ((saving || waiting) && !closing) { closing = true; return say("Your last change is not saved yet. Press Close again to leave without it.", true); } closing = false; el.hidden = true; }
  };
  let closing = false;
  function setting(t) {
    const d = t.dataset, v = t.type === "checkbox" ? t.checked : t.value.trim();
    if (t.id === "rbRules") change(a => { if (v) a.rules = v; else delete a.rules; });
    else if (d.stop) change(a => { a.vessels.find(x => x.id === ship).stops[Number(d.n)][d.stop] = d.stop === "minutes" ? Number(v) : v; });
    else if (d.ship) change(a => { a.vessels.find(x => x.id === ship)[d.ship] = v; });
    else if (d.p) change(a => { const p = a.places.find(x => x.id === place); if (v === "" && d.p !== "name") delete p[d.p]; else p[d.p] = v; if (d.p === "parentId") a.regions = a.regions.filter(r => r.placeId !== place); });
    else if (d.l) change(a => { const l = a.links.find(x => x.id === link); if (d.l === "minutes") l.minutes = Number(v); else if (d.l === "secret") { if (v) l.secret = true; else delete l.secret; } else if (d.l === "gives") { if (v) l.gives = v; else delete l.gives; } else if (d.l === "needs") { if (!v) delete l.needs; else l.needs = [v.startsWith("door:") ? { kind: "doorOpen", doorId: v.slice(5) } : v.startsWith("shut:") ? { kind: "doorShut", doorId: v.slice(5) } : v.startsWith("can:") ? { kind: v.slice(4) } : v.startsWith("ship:") ? { kind: "vesselAt", vesselId: v.slice(5).split("/")[0], stopId: v.slice(5).split("/")[1] } : { kind: "beenTo", placeId: v.slice(5) }]; } else l[d.l] = v; });
    else if (d.spot) change(a => edit(a, d.spot, { name: v }));
    else if (d.high) change(a => edit(a, d.high, { heightFt: v === "" ? undefined : Number(v) }));
    // another room: a spot of its own there, so that a way back keeps the one it had. A door of the room it left is no condition any more
    else if (d.room) change(a => { const l = d.room === "helm" ? a.vessels.find(x => x.id === ship) : a.links.find(x => x.id === link), spot = freeSpot(v); a.anchors.push(spot); if (a.start === l[d.room]) a.start = spot.id; l[d.room] = spot.id; if (d.room === "from" && l.needs && l.needs[0].doorId) delete l.needs; });
  }
  el.innerHTML = `<header><h2>Region map</h2><span id="rbName"></span><span id="rbSaved" role="status"></span><button type="button" id="rbClose" data-do="close">Close</button></header><p class="mb-note"><span id="rbSay" role="status"></span></p>
    <div class="mb-body"><div class="mb-tray" id="rbSide" role="region" aria-label="Places and ways"></div><div id="rbMain" role="region" aria-label="Map"></div></div>`;
  el.addEventListener("click", async ev => {
    const chart = ev.target.closest(".rm-chart"), b = ev.target.closest("button");
    if (corners && chart) { const r = chart.getBoundingClientRect(), n = v => Math.max(0, Math.min(1000, Math.round(v * 1000))); corners.push([n((ev.clientX - r.left) / r.width), n((ev.clientY - r.top) / r.height)]); return refresh(); }
    const p = ev.target.closest("[data-place]"); if (p) { place = p.dataset.place; return refresh(); }
    if (!b || b.type === "submit") return; const d = b.dataset;
    try { if (d.pick) { place = d.pick; link = ship = corners = null; const q = placeOf(place); on = q.parentId || q.id; refresh(); } else if (d.link) { link = d.link; ship = corners = null; refresh(); } else if (d.do) await act[d.do](b); } catch (e) { say(e.message, true); if (e.code === "STALE_REVISION") stale = true; }
  });
  el.addEventListener("dblclick", ev => { const p = !corners && ev.target.closest("[data-place]"); if (p) { place = p.dataset.place; act.enter(); } });
  el.addEventListener("submit", ev => { ev.preventDefault(); const name = new FormData(ev.target).get("name").trim(), id = newId("place"), parent = place; if (change(a => a.places.push({ id, ...(parent ? { parentId: parent } : {}), kind: parent ? "other" : "region", name, discovery: parent ? "visit" : "known" }))) { place = id; on = parent || id; link = ship = null; refresh(); } });
  el.addEventListener("change", ev => setting(ev.target));
  el.addEventListener("pointerdown", ev => { const c = ev.target; if (c.tagName !== "CANVAS" || !c.view || ev.button) return; const from = squareAt(c, ev); drag = { c: c.dataset.board, from, spot: spotFrom(from, from) }; try { c.setPointerCapture(ev.pointerId); } catch {} paint(c); });
  el.addEventListener("pointermove", ev => { if (drag && ev.target.tagName === "CANVAS" && ev.target.view) { drag.spot = spotFrom(drag.from, squareAt(ev.target, ev)); paint(ev.target); } });
  const drop = ev => { if (!drag) return; const { c, spot } = drag; drag = null; if (ev.type === "pointerup") change(a => edit(a, c, spot)); else refresh(); };
  el.addEventListener("pointerup", drop); el.addEventListener("pointercancel", drop);
  el.addEventListener("keydown", ev => {
    if (ev.key !== "Escape" && ev.key !== "Tab") ev.stopPropagation(); // the table behind this page has keys of its own
    const c = ev.target, p = c.closest("[data-place]"), step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (p && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); place = p.dataset.place; refresh(); }
    if (c.tagName === "CANVAS" && step) { ev.preventDefault(); const a = spotOf(c); change(x => edit(x, c.dataset.board, { at: a.at.map((v, i) => Math.max(0, v + step[i])) })); }
  });
  async function open(id) {
    project = id; atlas = data = null; scenes = new Map(); on = place = link = ship = corners = waiting = asked = null; stale = closing = false; el.hidden = false; $("#rbSide").innerHTML = $("#rbMain").innerHTML = ""; $("#rbSaved").textContent = ""; $("#rbName").textContent = ""; say("Loading…");
    try { taken(await ask("GET", "/atlas")); atlas = data.atlas; $("#rbName").textContent = data.name; say(""); refresh(); } catch (e) { say(e.message, true); }
  }
  return { open };
})();
