"use strict";
// The DM's room drawing page (docs/map-builder-draw.md): a board of five-foot squares, floors, and things to stand on them. Every
// press is an edit the server saves (docs/map-drafts.md); what an edit does is decided by engine/scene-commands.js, here and there
// alike. Players are sent nothing of it. Loaded by map-builder-load.js.
const MapBuilder = (() => {
  const T = SceneGeometry.TICKS, Core = MapBuilderCore;
  const TOOLS = [["choose", "Choose", "Press a thing to choose it. Drag it to move it."], ["floor", "Floor", "Pick a floor, then drag over the squares it covers."], ["place", "Place", "Pick a thing, then press where it goes."],
    ["room", "Room", "Drag over the squares of a room: four walls and a floor. Rooms side by side share a wall."], ["wall", "Wall", "Drag from one crossing to another."], ["door", "Door or window", "Press on a wall."], ["light", "Light", "Pick a light, then press where it stands."], ["area", "Area", "Pick what the ground does, then drag over the squares."], ["eyes", "See as a hero", "Press where a hero stands. What the hero cannot see from there turns dark. Nothing in the game changes."], ["look", "Look around", "Drag to move the view."]];
  const MIN = 12, MAX = 128; // screen pixels to a square
  const el = document.createElement("div"); el.id = "mapBuilder"; el.hidden = true; document.body.append(el);
  const $ = s => el.querySelector(s), esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  let projects = [], kits = [], arts = new Map(), at = null; // at: { project, board }
  let scene = null, revision = 0, canUndo = false, canRedo = false, picture = null, square = 40;
  let tool = "choose", floor = "planks", prop = "barrel", facing = 0, wall = "stone-wall", wallKind = "wall", opening = "oak-door", light = "torch", area = "difficultTerrain", feet = 5, verdict = null, sight = true, seen = null, darkvision = 0, published = null, putting = null, chosen = null, press = null, hover = null, forming = false;
  let queue = [], pumping = null, halted = false, turning = false, opened = 0, drawing = false;

  // ----- the server -----
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function ask(method, path, body, raw) {
    const r = await fetch("/api/v1/map-projects" + path, { method, cache: "no-store", headers: { "x-connection": connection, ...(body && !raw ? { "Content-Type": "application/json" } : {}) }, body: body && !raw ? JSON.stringify(body) : body });
    if (raw === "blob" && r.ok) return r.blob();
    const out = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error((out && out.error && out.error.message) || "The server could not do that."), { code: (out && out.error && out.error.code) || "SERVER", status: r.status });
    return out;
  }
  const say = (text, bad) => { const n = $("#mbSay"); if (n) { n.textContent = text; n.classList.toggle("bad", !!bad); } };
  const saved = () => { const n = $("#mbSaved"); if (n) n.textContent = !at ? "" : halted ? "Not saved" : queue.length ? "Saving…" : "Saved"; };
  // the server's answer was lost or it is starting again: the same request is sent until one is answered
  const AGAIN = e => !e.code || e.code === "SERVER" || e.code === "DM_REQUIRED" || e.code === "STALE_CONNECTION" || e.code === "STORAGE_FULL" || e.code === "SAVE_FAILED";

  function edit(commands) {
    if (!commands || !scene || turning) return false;
    if (halted) { say("This board is being edited on another screen.", true); return false; }
    let done; try { done = SceneCommands.apply(scene, commands); } catch (e) { say(e.message, true); return false; }
    scene = done.scene; verdict = seen = null; canUndo = true; canRedo = false; say("");
    queue.push({ operationId: crypto.getRandomValues(new Uint32Array(4)).join("-"), commands }); pump(); refresh(); return true;
  }
  function pump() { return pumping = pumping || (async () => {
    const mine = opened;
    try {
      for (let tries = 0; queue.length && !halted && mine === opened;) {
        saved(); const op = queue[0];
        try {
          const r = await ask("POST", "/" + at.project + "/commands", { operationId: op.operationId, expectedRevision: revision, boardId: at.board, commands: op.commands, ...(op.takeOver ? { takeOver: true } : {}) });
          if (mine !== opened) return;
          revision = r.revision; queue.shift(); tries = 0;
        } catch (e) {
          if (mine !== opened) return;
          if (e.code === "DRAFT_IN_USE") { halted = true; $("#mbTake").hidden = false; say(e.message, true); return; }
          if (AGAIN(e)) { const n = $("#mbSaved"); if (n) n.textContent = "Not saved yet, trying again"; if (e.code) say(e.message, true); await wait(Math.min(10000, 500 * 2 ** tries++)); continue; }
          queue = []; await openBoard(at.project, at.board); say(e.code === "STALE_REVISION" ? "This board was changed on another screen, so it was loaded again. Your last change was not kept." : e.message + " The board was loaded again as it was saved.", true); return;
        }
      }
    } finally { pumping = null; saved(); }
  })(); }
  const idle = async () => { while (pumping) await pumping; };
  async function back(type) {
    if (turning || halted || !scene) return;
    turning = true;
    try {
      await idle(); if (queue.length) return;
      const r = await ask("POST", "/" + at.project + "/commands", { operationId: crypto.getRandomValues(new Uint32Array(4)).join("-"), expectedRevision: revision, boardId: at.board, commands: [{ type }] });
      if (r.commands) { verdict = seen = null; scene = SceneCommands.apply(scene, r.commands).scene; revision = r.revision; canRedo = type === "undo" || canRedo; canUndo = type === "redo" || canUndo; } else await openBoard(at.project, at.board);
      say("");
    } catch (e) {
      if (e.code === "NOTHING_TO_UNDO") canUndo = false; else if (e.code === "NOTHING_TO_REDO") canRedo = false;
      say(e.message, true); if (e.code === "STALE_REVISION") await openBoard(at.project, at.board);
    } finally { turning = false; refresh(); }
  }

  // ----- art -----
  function loadArt() {
    for (const kit of kits) for (const a of kit.assets) {
      const name = kit.id + "/" + a.id + "@" + kit.version; if (arts.has(name)) continue;
      const image = new Image(), entry = { ...a, kit, image, ready: false }; arts.set(name, entry);
      image.onload = () => { entry.ready = true; paint(); }; image.src = ContentKey.src(a.url);
    }
  }
  const known = (name, of = scene) => { const [kit] = String(name).split("/"), p = of && of.packRefs.find(x => x.id === kit), k = p || kits.find(x => x.id === kit); return k ? arts.get(name + "@" + k.version) || null : null; };
  const art = name => { const a = known(name); return a && a.ready ? a : null; };
  const squaresOf = name => { const a = known(name); return a && a.squares; };
  const kindOf = kinds => kits.flatMap(k => k.assets.filter(a => kinds.includes(a.kind)).map(a => ({ kit: k, a })));
  // the surroundings of the room on the board, and what it is told apart by: { environment, frame } as engine/environment.js wants it
  const around = () => scene && scene.environmentId ? Environment.of(scene.environmentId) : null;
  const surroundings = on => ["", ...Environment.GROUPS].map(g => g ? `<optgroup label="${esc(g)}">${Environment.PRESETS.filter(p => p.group === g).map(p => `<option value="${p.id}" ${p.id === on ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</optgroup>` : `<option value="">Nothing special</option>`).join("");
  // the art that belongs to the surroundings is offered first, and is what the next thing is drawn with
  const suits = name => { const p = around(); return !!p && [p.ground, p.floor, p.wall, p.door, ...p.props, ...p.shapes.map(s => s[0])].includes(name); };
  function takeUp() { const p = around(), own = n => n.split("/")[1]; if (!p) return; floor = own(p.ground); wall = own(p.wall); opening = own(p.door); if (p.props.length) prop = own(p.props[0]); }
  const picked = (id, kinds) => { const all = kindOf(kinds); return all.find(x => x.a.id === id) || all[0]; };

  // ----- the board on the screen: the canvas is as large as the window onto it, however large the board is -----
  function paint() {
    if (drawing || el.hidden) return; drawing = true;
    requestAnimationFrame(() => {
      drawing = false; const box = $("#mbView"), canvas = $("#mbCanvas"); if (!box || !scene) return;
      const v = SceneDraw.view(scene, square), dpr = Math.min(2, devicePixelRatio || 1), w = box.clientWidth, h = box.clientHeight, room = $("#mbRoom");
      room.style.width = v.width + "px"; room.style.height = v.height + "px";
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + "px"; canvas.style.height = h + "px"; }
      const ctx = canvas.getContext("2d"); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.setTransform(dpr, 0, 0, dpr, -box.scrollLeft * dpr, -box.scrollTop * dpr);
      SceneDraw.draw(ctx, scene, { square, art, background: picture, editing: true });
      const mark = (points, fill) => { ctx.beginPath(); points.forEach((p, i) => { const [x, y] = v.xy(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); if (fill) { ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fill(); } ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = getComputedStyle(el).getPropertyValue("--gold"); ctx.stroke(); };
      const e = chosen && scene.entities.find(x => x.id === chosen);
      if (e) { const by = press && press.move, moved = by && Core.move(scene, e, by); mark(Core.outline(scene, moved ? { ...e, ...moved[0].set } : e, squaresOf)); }
      if (tool === "eyes" && seen) {
        for (let y = 0; y < seen.rows; y++) for (let x = 0; x < seen.columns; x++) { const c = seen.squares[y][x]; if (c === "b") continue; const [px, py] = v.xy([x * T, y * T]); ctx.fillStyle = c === "d" ? "rgba(0,0,0,.35)" : "rgba(0,0,0,.85)"; ctx.fillRect(px, py, square + .5, square + .5); }
        const [x, y] = seen.at; mark([[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(p => p.map(n => n * T)), true);
      }
      if (press && press.rectangle) mark(press.rectangle, true);
      if (press && press.line) { const [a, b] = press.line; if (a[0] !== b[0] || a[1] !== b[1]) mark([a, b, b]); }
      if (tool === "door" && hover) { const o = Core.openingPlace(scene, hover); if (o) mark(Core.outline(scene, { kind: "opening", parentId: o.wall.id, offsetTicks: o.offsetTicks, widthTicks: o.widthTicks }, squaresOf), true); }
      if (tool === "light" && hover) { const [x, y] = v.xy(Core.middle(scene, hover)), [bright, dim] = Core.LIGHTS[light]; for (const [r, f] of [[dim, "rgba(255,224,138,.18)"], [bright, "rgba(255,224,138,.25)"]]) { ctx.beginPath(); ctx.arc(x, y, r / 5 * square, 0, 7); ctx.fillStyle = f; ctx.fill(); } }
      if (e && e.kind === "light") { const [x, y] = v.xy(e.at); for (const r of [e.brightFt, e.dimFt]) { ctx.beginPath(); ctx.arc(x, y, r / 5 * square, 0, 7); ctx.strokeStyle = "rgba(255,224,138,.9)"; ctx.lineWidth = 1.5; ctx.stroke(); } }
      if (tool === "place" && hover && !press) {
        const p = picked(prop, ["prop"]); if (p) { const spot = Core.propPlace(scene, hover, p.a.squares, facing), [x, y] = v.xy(spot), entry = art(p.kit.id + "/" + p.a.id);
          if (entry) { ctx.save(); ctx.globalAlpha = .65; ctx.translate(x, y); ctx.rotate(facing * Math.PI / 180); ctx.drawImage(entry.image, -p.a.squares[0] * square / 2, -p.a.squares[1] * square / 2, p.a.squares[0] * square, p.a.squares[1] * square); ctx.restore(); }
          mark(Core.outline(scene, { kind: "prop", asset: p.kit.id + "/" + p.a.id, at: spot, turn: facing }, squaresOf)); }
      }
    });
  }
  function point(ev) { const box = $("#mbView"), r = box.getBoundingClientRect(), v = SceneDraw.view(scene, square); return v.ticks(ev.clientX - r.left + box.scrollLeft, ev.clientY - r.top + box.scrollTop); }
  const onBoard = p => p[0] >= 0 && p[1] >= 0 && p[0] < scene.grid.columns * T && p[1] < scene.grid.rows * T;
  const whole = d => d.map(n => Math.round(n / T) * T); // things move by whole squares
  function zoom(to) {
    const box = $("#mbView"), was = square; square = Math.max(MIN, Math.min(MAX, Math.round(to))); if (!scene) return;
    const mid = [(box.scrollLeft + box.clientWidth / 2) / was, (box.scrollTop + box.clientHeight / 2) / was], v = SceneDraw.view(scene, square);
    $("#mbRoom").style.width = v.width + "px"; $("#mbRoom").style.height = v.height + "px";
    box.scrollLeft = mid[0] * square - box.clientWidth / 2; box.scrollTop = mid[1] * square - box.clientHeight / 2; paint();
  }
  function fit() { const box = $("#mbView"), one = SceneDraw.view(scene, 1); zoom(Math.floor(Math.min((box.clientWidth - 4) / one.width, (box.clientHeight - 4) / one.height))); }

  function down(ev) {
    if (!scene || ev.button) return; const p = point(ev); $("#mbView").focus({ preventScroll: true });
    if (tool === "look") { const box = $("#mbView"); press = { look: [ev.clientX, ev.clientY, box.scrollLeft, box.scrollTop] }; }
    else if (tool === "choose") { const e = Core.thingAt(scene, p, squaresOf); chosen = e ? e.id : null; press = e ? { from: p } : null; refresh(); }
    else if (!onBoard(p)) return;
    else if (["floor", "room", "area"].includes(tool)) press = { from: p, rectangle: Core.rectangle(scene, p, p) };
    else if (tool === "wall") { const a = Core.crossing(scene, p); press = { line: [a, a] }; }
    else if (tool === "door") { const o = Core.openingPlace(scene, p), x = picked(opening, ["door", "window"]); if (!o) say("Press on a wall, where there is no door or window yet.", true); else if (edit(Core.placeOpening(scene, o, x.a.kind, x.kit, x.a.id))) chosen = null; }
    else if (tool === "eyes") look(p.map(n => Math.floor(n / T))).catch(failed);
    else if (tool === "light") edit(Core.placeLight(scene, p, light));
    else if (tool === "place") { const x = picked(prop, ["prop"]); if (x && edit(Core.placeProp(scene, x.kit, x.a, Core.propPlace(scene, p, x.a.squares, facing), facing))) chosen = scene.entities[scene.entities.length - 1].id; }
    if (press) { try { ev.target.setPointerCapture(ev.pointerId); } catch (e) {} }
    ev.preventDefault(); paint();
  }
  function moved(ev) {
    if (!scene) return; const p = point(ev); hover = onBoard(p) ? p : null;
    if (press && press.look) { const box = $("#mbView"), [x, y, l, t] = press.look; box.scrollLeft = l + x - ev.clientX; box.scrollTop = t + y - ev.clientY; }
    else if (press && press.rectangle) press.rectangle = Core.rectangle(scene, press.from, p);
    else if (press && tool === "choose") press.move = whole([p[0] - press.from[0], p[1] - press.from[1]]);
    if (press && press.line) press.line[1] = Core.crossing(scene, p);
    if (press || ["place", "door", "light"].includes(tool)) paint();
  }
  function up() {
    const was = press; press = null; if (!was) return;
    const style = () => { const w = picked(wall, ["wall"]); return { kit: w.kit, wall: w.a.id, kind: wallKind }; };
    if (was.line) { const [a, b] = was.line; if ((a[0] !== b[0] || a[1] !== b[1]) && !edit(Core.drawWall(scene, a, b, style())) && !$("#mbSay").textContent) say("There is a wall there already."); }
    else if (was.rectangle && tool === "room") edit(Core.drawRoom(scene, was.rectangle, { ...style(), floor: picked(floor, ["ground", "floor"]) }));
    else if (was.rectangle && tool === "area") edit(area.startsWith("zone:") ? Core.placeZone(scene, was.rectangle, area.slice(5)) : Core.placeArea(scene, was.rectangle, area === "elevationFt" ? { elevationFt: feet } : { [area]: true }));
    else if (was.rectangle) { const x = picked(floor, ["ground", "floor"]); if (x) edit(Core.fillFloor(scene, x.kit, x.a.id, was.rectangle)); }
    if (was.move) { const e = scene.entities.find(x => x.id === chosen); if (e) edit(Core.move(scene, e, was.move)); }
    paint();
  }
  function key(ev) {
    if (ev.key !== "Escape" && ev.key !== "Tab") ev.stopPropagation(); // the table behind this page has keys of its own
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName) || !scene) return;
    const e = chosen && scene.entities.find(x => x.id === chosen), k = ev.key.toLowerCase(), ctrl = ev.ctrlKey || ev.metaKey, step = { arrowleft: [-T, 0], arrowright: [T, 0], arrowup: [0, -T], arrowdown: [0, T] }[k];
    if (ctrl && k === "z") back(ev.shiftKey ? "redo" : "undo");
    else if (ctrl && k === "y") back("redo");
    else if (ctrl || ev.altKey) return;
    else if (k === "r") spin();
    else if (e && (k === "delete" || k === "backspace")) remove();
    else if (e && step && tool === "choose") edit(Core.move(scene, e, step));
    else return;
    ev.preventDefault();
  }
  function spin() { const e = chosen && scene && scene.entities.find(x => x.id === chosen); if (tool === "place" || !e) { facing = (facing + 90) % 360; paint(); } else edit(Core.turn(e)); }
  function remove() { const e = scene && scene.entities.find(x => x.id === chosen); if (e && edit(Core.remove(scene, e))) { chosen = null; refresh(); } }

  // ----- trying it, and putting it in the game -----
  async function look(from) {
    await idle(); if (queue.length || !scene) return; const mine = opened, was = revision;
    const r = await ask("POST", "/" + at.project + "/preview", { boardId: at.board, at: from, darkvisionFt: darkvision });
    if (mine === opened && was === revision) { seen = { ...r, at: from }; say(""); paint(); }
  }
  // The picture players get, drawn here at its full size: no secret door, light, area or grid is in it.
  async function render() {
    await Promise.all([...arts.values()].map(a => a.image.decode().catch(() => {})));
    if (scene.background && !picture) throw new Error("Your picture is still loading. Try again in a moment.");
    const grid = SceneGeometry.playGrid(scene.grid), space = SceneGeometry.createSpace(grid), canvas = document.createElement("canvas"); canvas.width = space.widthPx; canvas.height = space.heightPx;
    SceneDraw.draw(canvas.getContext("2d"), scene, { square: space.calibration.squareSizePx, art, background: picture, play: true });
    const as = (type, quality) => new Promise(done => canvas.toBlob(done, type, quality));
    let blob = await as("image/webp", .92); if (blob && blob.size > 20e6) blob = await as("image/jpeg", .85);
    canvas.width = canvas.height = 0;
    if (!blob) throw new Error("This browser could not draw a picture that large."); return blob;
  }
  async function put() {
    await idle(); if (queue.length || halted || !scene) return say("Your last change is not saved yet.", true);
    verdict = await ask("POST", "/" + at.project + "/validate", { boardId: at.board }); refresh();
    if (!verdict.playable) return say("The game cannot play this room yet. What is wrong is listed beside the board.", true);
    // kept until it is answered, so that pressing again after a lost answer makes one map
    const key = [at.board, revision, sight].join("/"), mine = opened; say("Drawing the picture…");
    if (!putting || putting.key !== key) putting = { key, id: crypto.getRandomValues(new Uint32Array(4)).join("-"), blob: await render() };
    if (mine !== opened) return; say("Putting it in the game…");
    const q = new URLSearchParams({ operationId: putting.id, boardId: at.board, expectedRevision: revision, sight: sight ? "on" : "off" });
    const r = await ask("POST", "/" + at.project + "/publish?" + q, putting.blob, true); putting = null;
    if (mine === opened) { published = r; say("“" + r.name + "” is now one of the game's maps. Players know nothing of it until you put it on the table."); refresh(); }
  }

  // ----- what is round the board -----
  function thing(e) {
    const names = { wall: "Wall", opening: e.type === "window" ? "Window" : "Door", light: "Light", terrain: "Terrain area", zone: "Part of the room" }, a = known(e.material || e.asset || e.style || "");
    return a ? a.name : names[e.kind] || "Floor";
  }
  const WALLS = { wall: "Full wall", low: "Low wall, 3 feet (seen over)", railing: "Railing (seen through)" }, AREAS = { difficultTerrain: "Difficult to walk on", obscured: "Hard to see into", hazard: "Dangerous", elevationFt: "Higher or lower" }, PARTS = Object.fromEntries(Object.entries(Environment.PLACES).map(([id, p]) => [id, p.name]));
  const pick = (label, name, choices, on) => `<label>${esc(label)} <select data-set="${name}">${Object.entries(choices).map(([v, t]) => `<option value="${v}" ${v === on ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  // what can be changed of the thing that is chosen
  function details(e) {
    if (e.kind === "wall" && !e.blocks && !e.onLevel) return pick("Kind of wall", "of:kind", WALLS, e.blocksSight === false ? "railing" : e.heightFt ? "low" : "wall");
    if (e.kind === "opening" && e.type === "door") return pick("At the start it is", "of:door", { closed: "Closed", open: "Open", locked: "Locked", secret: "Secret (players see a wall)" }, e.secret ? "secret" : e.locked ? "locked" : e.initialState);
    if (e.kind === "light") return `<label>Bright light, feet <input data-set="of:brightFt" type="number" min="0" max="500" value="${e.brightFt}"></label><label>Dim light, feet <input data-set="of:dimFt" type="number" min="0" max="500" value="${e.dimFt}"></label>`;
    if (e.kind === "terrain" && e.elevationFt !== undefined) return `<label>Height in feet <input data-set="of:elevationFt" type="number" min="-500" max="500" value="${e.elevationFt}"></label>`;
    if (e.kind === "zone") return pick("What it is there", "of:place", PARTS, e.place) + `<label>Order, where two overlap (the higher counts) <input data-set="of:priority" type="number" min="0" max="99" value="${e.priority || 0}"></label>`
      + ["fromFt", "toFt"].map(k => `<label>${k === "fromFt" ? "From this height up, feet" : "Up to below this height, feet"} (empty: any) <input data-set="of:${k}" type="number" min="-500" max="500" value="${e[k] ?? ""}"></label>`).join("");
    return "";
  }
  const own = () => { const p = scene.background && projects.find(x => x.id === at.project); return p && p.assets.find(a => a.digest === scene.background.digest); };
  async function aboutPicture() {
    const v = Object.fromEntries([...el.querySelectorAll("[data-own]")].map(n => [n.dataset.own, n.value.trim()])), a = await ask("POST", "/" + at.project + "/assets/" + own().digest.slice(7), { redistribution: v.redistribution, ...(v.creator ? { creator: v.creator } : {}) });
    const p = projects.find(x => x.id === at.project); p.assets = p.assets.map(x => x.digest === a.digest ? a : x); say("Saved.");
  }
  // a choice made round the board: about the next thing drawn, the whole room, or (of:) the thing that is chosen
  function setting(name, value) {
    const n = Number(value), e = scene.entities.find(x => x.id === chosen);
    if (name === "wallKind") wallKind = value; else if (name === "light") light = value; else if (name === "darkvision") { darkvision = n; if (seen) look(seen.at).catch(failed); } else if (name === "area") area = value; else if (name === "feet") feet = Number.isInteger(n) ? n : 5;
    else if (name === "environment") { const p = Environment.of(value); if (edit([{ type: "changeRoom", ...(p ? { set: { environmentId: p.id, ambient: p.light, frame: Environment.frameOf(p) } } : { unset: ["environmentId"] }) }])) takeUp(); }
    else if (name === "height") edit([{ type: "changeRoom", set: { frame: { ...scene.frame, originElevationFt: n } } }]);
    else if (name === "ambient") edit([{ type: "changeRoom", set: { ambient: value } }]);
    else if (e && name === "of:kind") edit(Core.change(e, { heightFt: undefined, blocksSight: undefined, ...Core.KINDS_OF_WALL[value] }));
    else if (e && name === "of:door") edit(Core.change(e, { initialState: value === "open" ? "open" : "closed", locked: value === "locked" || undefined, secret: value === "secret" || undefined }));
    else if (e && name === "of:brightFt") edit(Core.change(e, { brightFt: n, dimFt: Math.max(n, e.dimFt) }));
    else if (e && name === "of:place") edit(Core.change(e, { place: value }));
    else if (e && /^of:(fromFt|toFt)$/.test(name)) edit(Core.change(e, { [name.slice(3)]: value === "" ? undefined : n }));
    else if (e) edit(Core.change(e, { [name.slice(3)]: n }));
    refresh();
  }
  function side() {
    if (!scene) return '<p class="hint">Make a room, or open one from the list above.</p>';
    const list = (kinds, on, act) => `<div class="mb-pal" role="group" aria-label="${{ floor: "Floors", prop: "Things", wall: "Walls", opening: "Doors and windows" }[act]}">${kindOf(kinds).sort((x, y) => suits(y.kit.id + "/" + y.a.id) - suits(x.kit.id + "/" + x.a.id)).map(({ a }) => `<button type="button" data-${act}="${esc(a.id)}" aria-pressed="${a.id === on}"><img src="${esc(ContentKey.src(a.url))}" alt=""><span>${esc(a.name)}</span></button>`).join("")}</div>`;
    const e = scene.entities.find(x => x.id === chosen), g = scene.grid;
    return `<p class="hint">${esc(TOOLS.find(t => t[0] === tool)[2])}</p>`
      + (tool === "floor" ? list(["ground", "floor"], floor, "floor") + '<button type="button" data-do="fill">Cover the whole board</button>' : "")
      + (tool === "place" ? '<p><button type="button" data-do="turn">Turn (R)</button></p>' + list(["prop"], prop, "prop") : "")
      + (tool === "room" || tool === "wall" ? list(["wall"], wall, "wall") + pick("Kind of wall", "wallKind", WALLS, wallKind) : "")
      + (tool === "room" ? "<h3>Floor</h3>" + list(["ground", "floor"], floor, "floor") : "")
      + (tool === "door" ? list(["door", "window"], opening, "opening") : "")
      + (tool === "light" ? pick("Light", "light", { candle: "Candle (5 ft bright, 10 ft dim)", torch: "Torch (20 ft bright, 40 ft dim)", lantern: "Lantern (30 ft bright, 60 ft dim)" }, light) : "")
      + (tool === "area" ? pick("What it is there", "area", { ...AREAS, ...Object.fromEntries(Object.entries(PARTS).map(([id, name]) => ["zone:" + id, name])) }, area) + (area === "elevationFt" ? `<label>Height in feet <input data-set="feet" type="number" min="-500" max="500" value="${feet}"></label>` : "") : "")
      + (tool === "eyes" ? pick("The hero sees in the dark", "darkvision", { 0: "No", 60: "60 feet", 120: "120 feet" }, String(darkvision)) : "")
      + (tool === "choose" && e ? `<h3>${esc(thing(e))}</h3><p>${e.kind === "prop" ? '<button type="button" data-do="turn">Turn (R)</button> ' : ""}<button type="button" data-do="remove">Remove (Delete)</button></p>${details(e)}${e.kind === "opening" ? "" : '<p class="hint">The arrow keys move it one square.</p>'}` : "")
      + (scene.background && !scene.entities.length ? `<form id="mbGrid"><h3>Line up the squares</h3><p class="hint">In the picture's own pixels. Do this first: it is fixed once something is drawn.</p>
        <label>Square size <input name="squareSizePx" type="number" min="1" step="any" value="${+g.squareSizePx.toFixed(3)}" required></label><label>From the left <input name="offsetXPx" type="number" min="0" step="any" value="${g.offsetXPx}" required></label><label>From the top <input name="offsetYPx" type="number" min="0" step="any" value="${g.offsetYPx}" required></label><button>Set the squares</button></form>` : "")
      + `<h3>The whole room</h3><label>Surroundings <select data-set="environment">${surroundings(scene.environmentId)}</select></label>` + about() + pick("Without lamps it is", "ambient", { bright: "Bright", dim: "Dim", dark: "Dark" }, scene.ambient)
      + '<p><button type="button" data-do="check">Can it be played?</button></p>' + (verdict ? `<div role="status">${verdict.findings.map(f => `<p class="${f.severity === "error" ? "bad" : "hint"}">${esc(f.message)}${f.ids.length ? ` <button type="button" class="mini" data-show="${esc(f.ids[0])}">Show</button>` : ""}</p>`).join("")}${verdict.playable ? `<p>Yes: ${verdict.uses.walls} walls, ${verdict.uses.doors} doors, ${verdict.uses.windows} windows and ${verdict.uses.lights} lights.</p>` : ""}</div>` : "")
      + (own() ? `<h3>Your picture</h3><label>Who made it <input data-own="creator" maxlength="80" value="${esc(own().creator || "")}"></label><label>May it be shared with others? <select data-own="redistribution">${Object.entries({ unknown: "I don't know", allowed: "Yes", "with-attribution": "Yes, naming who made it", "not-allowed": "No" }).map(([v, t]) => `<option value="${v}" ${own().license.redistribution === v ? "selected" : ""}>${t}</option>`).join("")}</select></label><p class="hint">A campaign with a picture that may not be shared, or that nobody knows of, cannot be exported.</p>` : "")
      + `<h3>Into the game</h3><label><input type="checkbox" data-sight ${sight ? "checked" : ""}> Players see only what their heroes see</label><p><button type="button" data-do="put">Put it in the game</button></p>`
      + (published ? `<p class="hint">${published.revision === revision ? "The game has the room as it is here" : "The game has an older drawing of it"}: “${esc(published.name)}”. Putting it in again makes a new map and leaves that one alone.</p>` : "")
      + `<details><summary>Layers</summary>${[...scene.layers].sort((a, b) => b.order - a.order).map(l => `<label><input type="checkbox" data-lock="${esc(l.id)}" ${l.locked ? "checked" : ""}> Lock ${esc(({ ground: "floors", furniture: "things", structure: "walls and doors" })[l.id] || l.id)}</label>`).join("")}</details>`;
  }
  // the surroundings in words. They have no rules, and the page says so.
  function about() {
    const p = around(); if (!p) return scene.environmentId ? '<p class="hint">Its surroundings were named by another version of Diabolic VTT.</p>' : "";
    return (p.datum === "space" ? "" : `<label>Height in feet (below is less than 0) <input data-set="height" type="number" step="1" min="-1000000000" max="1000000000" value="${scene.frame.originElevationFt}"></label>`)
      + `<p>Players read: “${esc(Environment.tell({ environment: p.id, frame: scene.frame }))}”</p><details><summary>For the DM</summary><dl class="mb-facts">${Environment.facts(p).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl><p class="hint">This describes the place. What it does to a hero is for you to decide. The region map can count breath and swimming, if you choose that there.</p></details>`
      + (!scene.entities.length && !scene.background ? '<p><button type="button" data-do="starter">Lay the ground and a few things</button></p>' : "");
  }
  function form() {
    return `<form id="mbNew"><h3>New room</h3><label>Name <input name="name" maxlength="80" required></label>
      <label>Map project <select name="project">${projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}<option value="">A new project</option></select></label>
      <label id="mbNewProject" ${projects.length ? "hidden" : ""}>Project name <input name="projectName" maxlength="80"></label>
      <label>Surroundings <select name="environment">${surroundings("")}</select></label>
      <fieldset><legend>Start with</legend><label><input type="radio" name="from" value="blank" checked> An empty board</label> <label><input type="radio" name="from" value="picture"> A picture of mine</label></fieldset>
      <div id="mbBlank"><label>Squares across <input name="columns" type="number" min="5" max="120" value="24"></label><label>Squares down <input name="rows" type="number" min="5" max="120" value="16"></label><p class="hint">A square is 5 feet.</p></div>
      <div id="mbPicture" hidden><label>Picture <input name="file" type="file" accept="image/png,image/jpeg,image/webp"></label><label>Squares across <input name="across" type="number" min="1" max="500" value="24"></label>
        <label>Who made it <input name="creator" maxlength="80"></label><label>May it be shared with others? <select name="redistribution"><option value="unknown">I don't know</option><option value="allowed">Yes</option><option value="with-attribution">Yes, naming who made it</option><option value="not-allowed">No</option></select></label>
        <p class="hint">PNG, JPEG or WebP, up to 20 MB. It stays private to you.</p></div>
      <p><button>Make the room</button> <button type="button" data-do="cancel">Cancel</button></p></form>`;
  }
  function refresh() {
    if (el.hidden) return;
    const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement : null, again = focus && [...focus.attributes].find(a => /^data-/.test(a.name));
    $("#mbSide").innerHTML = forming ? form() : side();
    if (again && !focus.isConnected) { const b = el.querySelector(`[${again.name}="${CSS.escape(again.value)}"]`); if (b) b.focus(); }
    $("#mbBoards").innerHTML = (at ? "" : '<option value="">Choose a room</option>') + projects.map(p => `<optgroup label="${esc(p.name)}">${p.boards.map(b => `<option value="${esc(p.id)}/${esc(b.id)}" ${at && at.board === b.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</optgroup>`).join("");
    for (const b of el.querySelectorAll("[data-tool]")) { b.setAttribute("aria-pressed", String(b.dataset.tool === tool)); b.disabled = !scene; }
    $("#mbUndo").disabled = !scene || !canUndo; $("#mbRedo").disabled = !scene || !canRedo; $("#mbTake").hidden = !halted; $("#mbView").dataset.tool = tool;
    saved(); paint();
  }
  async function openBoard(project, board) {
    const mine = ++opened, d = await ask("GET", "/" + project + "/boards/" + board + "/draft"); if (mine !== opened) return;
    const other = !at || at.board !== board; at = { project, board }; scene = d.scene; revision = d.revision; canUndo = d.canUndo; canRedo = d.canRedo; published = d.published; seen = verdict = null; queue = []; halted = false; press = null; if (other) { chosen = null; picture = null; takeUp(); }
    if (d.editing && !d.editing.here) say("Another screen" + (d.editing.name ? " (" + d.editing.name + ")" : "") + " is editing this board.");
    refresh(); if (other) fit();
    if (scene.background && !picture) { const b = await createImageBitmap(await ask("GET", "/" + project + "/assets/" + scene.background.digest.slice(7), undefined, "blob")); if (mine === opened) { picture = b; paint(); } }
  }
  async function list() { const d = await ask("GET", ""); if (d.warning) say(d.warning, true); projects = d.projects; kits = d.kits; loadArt(); }
  let making = null; // the ids of a room being made, kept so that pressing the button again after a lost answer makes one room
  async function make(f) {
    const v = Object.fromEntries(new FormData(f)), id = () => crypto.getRandomValues(new Uint32Array(4)).join("-"); making = making || { project: id(), board: id() };
    let project = v.project;
    if (!project) project = (await ask("POST", "", { operationId: making.project, name: v.projectName.trim() || v.name })).id;
    let what;
    if (v.from === "picture") {
      if (!v.file || !v.file.size) throw new Error("Choose a picture first."); if (v.file.size > 20e6) throw new Error("A picture may be at most 20 MB.");
      say("Sending the picture…"); const q = new URLSearchParams({ name: v.file.name.replace(/[<>]/g, "").slice(0, 80) || "Picture", redistribution: v.redistribution, ...(v.creator.trim() ? { creator: v.creator.trim() } : {}) });
      const a = await ask("POST", "/" + project + "/assets?" + q, v.file, true);
      what = { background: { digest: a.digest }, grid: { squareSizePx: a.width / Math.max(1, Number(v.across) || 1), offsetXPx: 0, offsetYPx: 0 } };
    } else { const columns = Number(v.columns), rows = Number(v.rows); what = { grid: { columns, rows, feetPerSquare: 5, pixelsPerSquare: Math.min(96, Math.floor(Math.min(8000 / columns, 8000 / rows))) } }; }
    const place = Environment.of(v.environment); if (place) Object.assign(what, { environmentId: place.id, ambient: place.light, frame: Environment.frameOf(place) });
    const b = await ask("POST", "/" + project + "/boards", { operationId: making.board, name: v.name, ...what });
    making = null; forming = false; await list(); tool = what.background ? "look" : "floor"; await openBoard(project, b.id); $(".mb-tray").scrollTop = 0;
    if (place) { takeUp(); if (!what.background && !scene.entities.length) edit(Core.starter(scene, place, kits)); refresh(); }
    say(what.background ? "Your room is ready. First check that the squares line up with the picture." : "Your room is ready. Pick a floor and drag over the board.");
  }
  const failed = e => say(e.message || "That could not be done.", true);

  el.innerHTML = `<header><h2>Draw a room</h2><label>Room <select id="mbBoards"></select></label><button type="button" data-do="new">New room</button><button type="button" data-do="region">Region map</button>
      <button type="button" id="mbUndo" data-do="undo">Undo</button><button type="button" id="mbRedo" data-do="redo">Redo</button>
      <span class="mb-zoom"><button type="button" data-do="out" aria-label="Smaller">−</button><button type="button" data-do="fit">Fit</button><button type="button" data-do="in" aria-label="Larger">+</button></span>
      <span id="mbSaved" role="status"></span><button type="button" id="mbClose" data-do="close">Close</button></header>
    <p class="mb-note"><span id="mbSay" role="status"></span> <button type="button" id="mbTake" data-do="take" hidden>Edit it here</button></p>
    <div class="mb-body"><div class="mb-tray" role="region" aria-label="Drawing"><div class="mb-tools" role="group" aria-label="Tools">${TOOLS.map(([id, name]) => `<button type="button" data-tool="${id}">${name}</button>`).join("")}</div><div id="mbSide"></div></div>
    <div id="mbView" tabindex="0" role="application" aria-label="The board"><canvas id="mbCanvas"></canvas><div id="mbRoom"></div></div></div>`;
  el.addEventListener("click", async ev => {
    const b = ev.target.closest("button"); if (!b || b.type === "submit") return; const d = b.dataset;
    try {
      if (d.tool) { tool = d.tool; if (tool !== "choose") chosen = null; forming = false; refresh(); }
      else if (d.floor) { floor = d.floor; refresh(); } else if (d.prop) { prop = d.prop; refresh(); } else if (d.wall) { wall = d.wall; refresh(); } else if (d.opening) { opening = d.opening; refresh(); }
      else if (d.show) { tool = "choose"; chosen = d.show; refresh(); }
      else if (d.do === "check") { await idle(); if (!queue.length) { verdict = await ask("POST", "/" + at.project + "/validate", { boardId: at.board }); refresh(); } }
      else if (d.do === "put") { b.disabled = true; try { await put(); } finally { if (b.isConnected) b.disabled = false; } }
      else if (d.do === "new" || d.do === "cancel") { forming = d.do === "new"; making = null; refresh(); if (forming) $("#mbNew input").focus(); }
      else if (d.do === "region") { await idle(); if (queue.length) return say("Your last change is not saved yet.", true); if (at) await RegionBuilder.open(at.project); else say("Make a room first.", true); }
      else if (d.do === "undo" || d.do === "redo") await back(d.do);
      else if (d.do === "in") zoom(square * 1.25); else if (d.do === "out") zoom(square / 1.25); else if (d.do === "fit") { if (scene) fit(); }
      else if (d.do === "turn") spin(); else if (d.do === "remove") remove();
      else if (d.do === "starter") edit(Core.starter(scene, around(), kits));
      else if (d.do === "fill") { const x = picked(floor, ["ground", "floor"]); edit(Core.fillFloor(scene, x.kit, x.a.id, Core.rectangle(scene, [0, 0], [scene.grid.columns * T - 1, scene.grid.rows * T - 1]))); }
      else if (d.do === "take") { halted = false; if (queue[0]) queue[0].takeOver = true; refresh(); pump(); }
      else if (d.do === "close") { if (queue.length && !confirmClose) { confirmClose = true; say("Your last change is not saved yet. Press Close again to leave without it.", true); return; } el.hidden = true; confirmClose = false; document.body.classList.remove("mb-open"); }
    } catch (e) { failed(e); }
  });
  let confirmClose = false;
  el.addEventListener("submit", async ev => {
    ev.preventDefault(); const f = ev.target, b = f.querySelector("button"); b.disabled = true;
    try {
      if (f.id === "mbNew") await make(f);
      else if (f.id === "mbGrid") { const v = Object.fromEntries(new FormData(f)), g = { ...scene.grid, squareSizePx: Number(v.squareSizePx), offsetXPx: Number(v.offsetXPx), offsetYPx: Number(v.offsetYPx) }; if (edit([{ type: "changeRoom", set: { grid: { ...g, ...SceneGeometry.fullSquares(g) } } }])) fit(); }
    } catch (e) { failed(e); } finally { b.disabled = false; }
  });
  el.addEventListener("change", async ev => {
    const t = ev.target;
    if (t.id === "mbBoards" && t.value) { const [p, b] = t.value.split("/"); try { await idle(); if (queue.length) { refresh(); return say("Your last change is not saved yet.", true); } forming = false; await openBoard(p, b); } catch (e) { failed(e); refresh(); } }
    else if (t.dataset.lock) { if (!edit([{ type: "changeLayer", id: t.dataset.lock, set: { locked: t.checked } }])) t.checked = !t.checked; else if (chosen) { chosen = null; refresh(); } }
    else if (t.dataset.own) { try { await aboutPicture(); } catch (e) { failed(e); } }
    else if ("sight" in t.dataset) sight = t.checked;
    else if (t.dataset.set) setting(t.dataset.set, t.value);
    else if (t.name === "project") $("#mbNewProject").hidden = !!t.value;
    else if (t.name === "from") { $("#mbBlank").hidden = t.value !== "blank"; $("#mbPicture").hidden = t.value !== "picture"; }
  });
  const box = $("#mbView");
  box.addEventListener("pointerdown", down); box.addEventListener("pointermove", moved); box.addEventListener("pointerup", up); box.addEventListener("pointercancel", () => { press = null; paint(); });
  box.addEventListener("pointerleave", () => { hover = null; paint(); }); box.addEventListener("scroll", paint);
  box.addEventListener("wheel", ev => { if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); zoom(square * (ev.deltaY < 0 ? 1.15 : 1 / 1.15)); } }, { passive: false });
  el.addEventListener("keydown", key); addEventListener("resize", paint);

  async function open() {
    el.hidden = false; document.body.classList.add("mb-open"); refresh(); say("Loading…");
    try { await idle(); await list(); say(""); if (at && !queue.length) await openBoard(at.project, at.board); else if (!at) { const p = projects.find(x => x.boards.length); if (p) await openBoard(p.id, p.boards[p.boards.length - 1].id); else forming = true; } refresh(); }
    catch (e) { failed(e); }
  }
  return { open, artOf: of => name => { const a = known(name, of); return a && a.ready ? a : null; } };
})();
