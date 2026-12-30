"use strict";
// The DM's room drawing page (docs/map-builder-draw.md): a board of five-foot squares, floors, and things to stand on them. Every
// press is an edit the server saves (docs/map-drafts.md); what an edit does is decided by engine/scene-commands.js, here and there
// alike. Players are sent nothing of it. Loaded by map-builder-load.js.
const MapBuilder = (() => {
  const T = SceneGeometry.TICKS, Core = MapBuilderCore;
  const TOOLS = [["choose", "Choose", "Press a thing to choose it. Drag it to move it. Drag over an empty spot to choose several."], ["floor", "Floor or path", "Pick a floor and how to draw it."], ["place", "Place", "Pick a thing, then press where it goes."],
    ["room", "Room", "Drag over the squares of a room: four walls and a floor. Rooms side by side share a wall."], ["wall", "Wall", "Drag from one crossing to another."], ["door", "Door or window", "Press on a wall."], ["light", "Light", "Pick a light, then press where it stands."], ["area", "Area", "Pick what the ground does, then drag over the squares."], ["roof", "Roof", "What covers a building seen from above. Players see it only when you put the room in the game with its roofs."], ["template", "Templates", "Things you kept, to put down again."], ["mine", "My pictures", "Pictures of your own, to draw with."], ["make", "Make a map", "The computer draws a map, which you then change like any other. Nothing is kept until you say so."], ["erase", "Erase", "Press on things, or drag over them, to remove them. Locked and hidden layers stay."], ["eyes", "See as a hero", "Press where a hero stands. What the hero cannot see from there turns dark. Nothing in the game changes."], ["look", "Look around", "Drag to move the view."]];
  const MIN = 12, MAX = 128; // screen pixels to a square
  const el = document.createElement("div"); el.id = "mapBuilder"; el.hidden = true; document.body.append(el);
  const $ = s => el.querySelector(s), esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  let projects = [], kits = [], arts = new Map(), at = null; // at: { project, board }
  let scene = null, revision = 0, canUndo = false, canRedo = false, picture = null, square = 40;
  let tool = "choose", floor = "planks", prop = "barrel", facing = 0, wall = "stone-wall", wallKind = "wall", opening = "oak-door", light = "torch", area = "difficultTerrain", feet = 5, verdict = null, sight = true, seen = null, darkvision = 0, published = null, putting = null, chosen = null, press = null, hover = null, forming = false;
  let how = "squares", smooth = false, across = 5, spray = false, percent = 100, flipped = false, slope = { toward: "up", fromFt: 0, toFt: 10 }, under = 0; // how the next thing is drawn
  let several = false, others = new Set(), corners = null, corner = null, layer = "", hidden = new Set(), roofs = false, template = null, served = [], thumbs = new Map();
  let recipe = { id: "dungeon", seed: 1, params: {}, area: null, picking: false }, offer = null, before = false, worker = null, part = 0; // offer: what the computer made, not kept yet
  let queue = [], pumping = null, halted = false, turning = false, opened = 0, drawing = false;

  // ----- the server -----
  // On the table the rooms are the running game's. The Map Builder's own page (maps.html) says where its maps are instead, before this file is
  // loaded: MapBuilderHost = { own: true, base, headers(), add(project), closed() }.
  let HOST = globalThis.MapBuilderHost || { base: "/api/v1/map-projects", headers: () => ({ "x-connection": connection }) };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function ask(method, path, body, raw) {
    const r = await fetch(HOST.base + path, { method, cache: "no-store", headers: { ...HOST.headers(), ...(body && !raw ? { "Content-Type": "application/json" } : {}) }, body: body && !raw ? JSON.stringify(body) : body });
    if (raw === "blob" && r.ok) return r.blob();
    const out = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error((out && out.error && out.error.message) || "The server could not do that."), { code: (out && out.error && out.error.code) || "SERVER", status: r.status, seen: out && out.error && out.error.seen });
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
    drop(); scene = done.scene; verdict = seen = null; canUndo = true; canRedo = false; say("");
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
      drop(); if (r.commands) { verdict = seen = null; scene = SceneCommands.apply(scene, r.commands).scene; revision = r.revision; canRedo = type === "undo" || canRedo; canUndo = type === "redo" || canUndo; } else await openBoard(at.project, at.board);
      say("");
    } catch (e) {
      if (e.code === "NOTHING_TO_UNDO") canUndo = false; else if (e.code === "NOTHING_TO_REDO") canRedo = false;
      say(e.message, true); if (e.code === "STALE_REVISION") await openBoard(at.project, at.board);
    } finally { turning = false; refresh(); }
  }

  // ----- art -----
  // the project's own pictures are a kit like the others; their files come over this screen's own connection
  const project = () => projects.find(x => x.id === (at && at.project)), MINE = "my-pictures", artId = digest => "p" + digest.slice(7, 27);
  function thumb(digest) {
    const key = at.project + digest; if (!thumbs.has(key)) { const t = { url: "" }; thumbs.set(key, t); t.done = ask("GET", "/" + at.project + "/assets/" + digest.slice(7), undefined, "blob").then(b => { t.url = URL.createObjectURL(b); for (const i of el.querySelectorAll('img[data-digest="' + digest + '"]')) i.src = ContentKey.src(t.url); return t.url; }).catch(() => { thumbs.delete(key); throw new Error("A picture of yours could not be loaded."); }); }
    return thumbs.get(key);
  }
  function takeKits() {
    for (const k of arts.keys()) if (k.startsWith(MINE + "/")) arts.delete(k);
    const p = project(), assets = p ? p.assets.filter(a => a.art).map(a => ({ id: artId(a.digest), name: a.name, kind: a.art.kind, digest: a.digest, width: a.width, height: a.height, squares: a.art.squares })) : [], mine = { id: MINE, version: "1.0.0", assets };
    kits = assets.length ? [...served, mine] : served;
    for (const a of assets) { const image = new Image(), entry = { ...a, kit: mine, image, ready: false }; arts.set(MINE + "/" + a.id + "@1.0.0", entry); entry.loading = thumb(a.digest).done.then(url => { image.src = ContentKey.src(url); return image.decode(); }).then(() => { entry.ready = true; fresh++; paint(); }).catch(() => {}); }
  }
  function loadArt() {
    for (const kit of served) for (const a of kit.assets) {
      const name = kit.id + "/" + a.id + "@" + kit.version; if (arts.has(name)) continue;
      const image = new Image(), entry = { ...a, kit, image, ready: false }; arts.set(name, entry);
      image.onload = () => { entry.ready = true; fresh++; paint(); }; image.src = ContentKey.src(a.url);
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
  const still = { canvas: document.createElement("canvas"), scene: null, look: "", art: 0 }; let fresh = 0; // fresh counts pictures that have come in since
  function paint() {
    if (drawing || el.hidden) return; drawing = true;
    requestAnimationFrame(() => {
      drawing = false; const box = $("#mbView"), canvas = $("#mbCanvas"); if (!box || !scene) return;
      const v = SceneDraw.view(scene, square), dpr = Math.min(2, devicePixelRatio || 1), w = box.clientWidth, h = box.clientHeight, room = $("#mbRoom");
      room.style.width = v.width + "px"; room.style.height = v.height + "px";
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + "px"; canvas.style.height = h + "px"; }
      const ctx = canvas.getContext("2d"); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.setTransform(dpr, 0, 0, dpr, -box.scrollLeft * dpr, -box.scrollTop * dpr);
      // the board itself is painted again only when it looks different: not for each step of the pointer
      const shown = offer && !before ? offer.scene : scene, left = box.scrollLeft, top = box.scrollTop, look = [square, left, top, canvas.width, canvas.height, [...hidden].join()].join("/");
      if (still.scene !== shown || still.look !== look || still.art !== fresh) {
        const c = still.canvas; if (c.width !== canvas.width || c.height !== canvas.height) { c.width = canvas.width; c.height = canvas.height; } const k = c.getContext("2d"); k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height); k.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
        SceneDraw.draw(k, shown, { square, art, background: picture, editing: true, hidden, window: [left, top, left + w, top + h] }); Object.assign(still, { scene: shown, look, art: fresh });
      }
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); if (still.canvas.width && still.canvas.height) ctx.drawImage(still.canvas, 0, 0); ctx.restore();
      const mark = (points, fill) => { ctx.beginPath(); points.forEach((p, i) => { const [x, y] = v.xy(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); if (fill) { ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fill(); } ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = getComputedStyle(el).getPropertyValue("--gold"); ctx.stroke(); };
      const line = (points, closed, round) => { SceneDraw.trace(ctx, points.map(v.xy), closed, round); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = getComputedStyle(el).getPropertyValue("--gold"); ctx.stroke(); };
      const e = chosen && scene.entities.find(x => x.id === chosen);
      if (e) {
        const by = press && press.move, group = picks().length > 1, now = new Map(((by && (group ? Core.moveAll(scene, picks(), by) : Core.move(scene, e, by))) || []).map(c => [c.id, c.set]));
        for (const x of group ? Core.together(scene, picks()).filter(x => x.kind !== "opening") : [e]) { const shape = { ...x, ...now.get(x.id) }; if (shape.kind === "path") line(shape.points, false, shape.smooth); else mark(Core.outline(scene, shape, squaresOf)); }
        const c = !group && !by && tool === "choose" && Core.corners(e); // corners to drag, and between them a small one that makes a new corner
        if (c) {
          const pts = c.points.map((p, i) => press && press.corner === i && press.to ? press.to : p), dot = (p, r, fill) => { const [x, y] = v.xy(p); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#000"; ctx.stroke(); };
          if (press && press.to) line(press.corner !== undefined ? pts : [...pts.slice(0, press.after + 1), press.to, ...pts.slice(press.after + 1)], e.kind !== "path" && e.kind !== "wall", e.smooth);
          if (pts.length < c.most) between(e, pts).forEach(p => dot(p, 4, "#fff")); pts.forEach((p, i) => dot(p, 6, i === corner ? "#e8486a" : "#ffd88a"));
        }
      }
      if (press && press.box) mark([press.box[0], [press.box[1][0], press.box[0][1]], press.box[1], [press.box[0][0], press.box[1][1]]], true);
      if (press && press.stroke) { ctx.globalAlpha = .55; SceneDraw.trace(ctx, press.stroke.map(v.xy), false, true); ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = tool === "floor" ? across / 5 * square : 3; ctx.strokeStyle = "#ffd88a"; ctx.stroke(); ctx.globalAlpha = 1; }
      if (press && press.wipe) for (const id of press.wipe) { const x = scene.entities.find(x => x.id === id); if (x && x.kind !== "path") mark(Core.outline(scene, x, squaresOf), true); else if (x) line(x.points, false, x.smooth); }
      if (corners) { line(hover ? [...corners, soft(hover)] : corners, false, smooth); for (const p of corners) { const [x, y] = v.xy(p); ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fillStyle = "#ffd88a"; ctx.fill(); } }
      if (tool === "template" && template && hover) { const [x, y] = Core.crossing(scene, hover), w = template.columns * T, h = template.rows * T; mark([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true); }
      if (tool === "eyes" && seen) {
        for (let y = 0; y < seen.rows; y++) for (let x = 0; x < seen.columns; x++) { const c = seen.squares[y][x]; if (c === "b") continue; const [px, py] = v.xy([x * T, y * T]); ctx.fillStyle = c === "d" ? "rgba(0,0,0,.35)" : "rgba(0,0,0,.85)"; ctx.fillRect(px, py, square + .5, square + .5); }
        const [x, y] = seen.at; mark([[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(p => p.map(n => n * T)), true);
      }
      if (tool === "make") {
        const now = offer && !before ? offer.scene : scene, box = ([x, y, w, h]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(p => p.map(n => n * T)); if (recipe.area && !(press && press.rectangle)) mark(box(recipe.area));
        for (const s of now.generated && now.generated.spots || []) { mark(box([...s.at, ...s.size])); const [x, y] = v.xy([(s.at[0] + s.size[0] / 2) * T, s.at[1] * T]); ctx.font = "600 13px system-ui, sans-serif"; const wide = ctx.measureText(s.name).width / 2 + 5, mx = Math.max(wide, Math.min(v.width - wide, x)), my = y < 26 ? y + s.size[1] * square + 4 : y - 22; ctx.fillStyle = "rgba(0,0,0,.75)"; ctx.fillRect(mx - wide, my, wide * 2, 18); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(s.name, mx, my + 9); }
      }
      if (press && press.rectangle) mark(press.rectangle, true);
      if (press && press.line) { const [a, b] = press.line; if (a[0] !== b[0] || a[1] !== b[1]) mark([a, b, b]); }
      if (tool === "door" && hover) { const o = Core.openingPlace(scene, hover); if (o) mark(Core.outline(scene, { kind: "opening", parentId: o.wall.id, offsetTicks: o.offsetTicks, widthTicks: o.widthTicks }, squaresOf), true); }
      if (tool === "light" && hover) { const [x, y] = v.xy(Core.middle(scene, hover)), [bright, dim] = Core.LIGHTS[light]; for (const [r, f] of [[dim, "rgba(255,224,138,.18)"], [bright, "rgba(255,224,138,.25)"]]) { ctx.beginPath(); ctx.arc(x, y, r / 5 * square, 0, 7); ctx.fillStyle = f; ctx.fill(); } }
      if (e && e.kind === "light") { const [x, y] = v.xy(e.at); for (const r of [e.brightFt, e.dimFt]) { ctx.beginPath(); ctx.arc(x, y, r / 5 * square, 0, 7); ctx.strokeStyle = "rgba(255,224,138,.9)"; ctx.lineWidth = 1.5; ctx.stroke(); } }
      if (tool === "place" && !spray && hover && (!press || press.tap)) {
        const p = picked(prop, ["prop"]); if (p) { const spot = Core.propPlace(scene, hover, p.a.squares, facing), [x, y] = v.xy(spot), entry = art(p.kit.id + "/" + p.a.id);
          if (entry) { ctx.save(); ctx.globalAlpha = .65; ctx.translate(x, y); ctx.rotate(facing * Math.PI / 180); ctx.scale((flipped ? -1 : 1) * percent / 100, percent / 100); ctx.drawImage(entry.image, -p.a.squares[0] * square / 2, -p.a.squares[1] * square / 2, p.a.squares[0] * square, p.a.squares[1] * square); ctx.restore(); }
          mark(Core.outline(scene, { kind: "prop", asset: p.kit.id + "/" + p.a.id, at: spot, turn: facing, percent }, squaresOf)); }
      }
    });
  }
  function point(ev) { const box = $("#mbView"), r = box.getBoundingClientRect(), v = SceneDraw.view(scene, square); return v.ticks(ev.clientX - r.left + box.scrollLeft, ev.clientY - r.top + box.scrollTop); }
  const onBoard = p => p[0] >= 0 && p[1] >= 0 && p[0] < scene.grid.columns * T && p[1] < scene.grid.rows * T;
  const whole = d => d.map(n => Math.round(n / T) * T); // things move by whole squares
  // about: the spot of the window, in its own pixels, that stays where it is; without it the middle
  function zoom(to, about) {
    const box = $("#mbView"), was = square; square = Math.max(MIN, Math.min(MAX, Math.round(to))); if (!scene) return;
    const [ax, ay] = about || [box.clientWidth / 2, box.clientHeight / 2], mid = [(box.scrollLeft + ax) / was, (box.scrollTop + ay) / was], v = SceneDraw.view(scene, square);
    $("#mbRoom").style.width = v.width + "px"; $("#mbRoom").style.height = v.height + "px";
    box.scrollLeft = mid[0] * square - ax; box.scrollTop = mid[1] * square - ay; paint();
  }
  function fit() { const box = $("#mbView"), one = SceneDraw.view(scene, 1); zoom(Math.floor(Math.min((box.clientWidth - 4) / one.width, (box.clientHeight - 4) / one.height))); }

  // ----- what is chosen, corners, and free shapes -----
  const picks = () => chosen ? [chosen, ...[...others].filter(id => id !== chosen)] : [];
  const choose = ids => { chosen = ids[0] || null; others = new Set(ids.slice(1)); corner = null; };
  const between = (e, pts) => pts.slice(0, e.kind === "path" ? -1 : undefined).map((p, i) => p.map((v, k) => Math.round((v + pts[(i + 1) % pts.length][k]) / 2)));
  // a corner sticks to a crossing that is near; one that matters in play is always on one
  const soft = (p, strict) => { const c = Core.crossing(scene, p); return strict || Math.hypot(p[0] - c[0], p[1] - c[1]) < T / 5 ? c : Core.within(scene, p); };
  const strict = e => ["wall", "terrain", "zone"].includes(e.kind);
  function handle(p, ev) { // { corner } or { after } for a press on one of the chosen thing's corners
    const e = scene.entities.find(x => x.id === chosen), c = e && picks().length === 1 && Core.corners(e); if (!c || scene.layers.some(l => l.id === e.layerId && l.locked)) return null;
    const reach = (ev.pointerType === "touch" ? 20 : 10) * T / square, near = list => list.map((q, i) => [Math.hypot(q[0] - p[0], q[1] - p[1]), i]).filter(x => x[0] <= reach).sort((a, b) => a[0] - b[0])[0], hit = near(c.points), mid = !hit && c.points.length < c.most && near(between(e, c.points));
    return hit ? { corner: hit[1] } : mid ? { after: mid[1] } : null;
  }
  // new art goes on the layer the DM picked, if one is picked
  const draws = commands => edit(commands && layer && scene.layers.some(l => l.id === layer) ? commands.map(c => c.type === "addEntity" && ["floor", "path", "prop"].includes(c.entity.kind) ? { ...c, entity: { ...c.entity, layerId: layer } } : c) : commands);
  const does = () => area === "elevationFt" ? { elevationFt: feet } : area === "bridge" ? { elevationFt: feet, underFt: under } : area === "slope" ? { slope: { ...slope } } : { [area]: true };
  const dangerous = points => area.startsWith("zone:") ? Core.placeZone(scene, points, area.slice(5)) : Core.placeArea(scene, points, does());
  function shape(what, points, more) { const x = picked(floor, ["ground", "floor"]); return x ? draws(Core.drawShape(scene, x.kit, x.a.id, what, points, { smooth: smooth && how !== "squares", ...more })) : false; }
  function finish() {
    const points = corners; corners = null; if (!points) return;
    if (points.length < (how === "line" ? 2 : 3)) { say("That needs " + (how === "line" ? "two points" : "three corners") + ".", true); return refresh(); }
    if (tool === "area") edit(dangerous(points)); else shape(tool === "roof" ? "roof" : how === "line" ? "path" : "floor", points, { widthTicks: Math.round(across / 5 * T) });
    refresh();
  }
  async function putTemplate(p) { if (!template) return say("Pick a template first.", true); let c; try { c = Core.placeTemplate(scene, template, Core.crossing(scene, p)); } catch (e) { return say(e.message, true); } if (edit(c)) choose(c.filter(x => x.type === "addEntity" && x.entity.kind !== "opening").map(x => x.entity.id)); }

  // ----- fingers: one draws, two move the board and make it larger or smaller -----
  const fingers = new Map(); let pinch = null;
  const spread = () => { const [a, b] = [...fingers.values()], r = $("#mbView").getBoundingClientRect(); return { far: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), at: [(a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top] }; };
  // what a tool does at once on a press waits, under a finger, until it is lifted: it may be the first of two
  const atOnce = () => ["template", "door", "eyes", "light"].includes(tool) || (tool === "place" && !spray) || (["floor", "area", "roof"].includes(tool) && ["corners", "line"].includes(how) && !(tool !== "floor" && how === "line"));
  function touched(ev) {
    if (ev.pointerType !== "touch") return down(ev); fingers.set(ev.pointerId, [ev.clientX, ev.clientY]); try { $("#mbView").setPointerCapture(ev.pointerId); } catch (e) {}
    if (fingers.size === 2) { press = null; pinch = { ...spread(), square }; hover = null; paint(); } else if (fingers.size > 2 || pinch) return;
    else if (scene && atOnce()) { press = { tap: true }; moved(ev); } else down(ev);
    ev.preventDefault();
  }
  function slid(ev) {
    if (ev.pointerType !== "touch") return moved(ev); if (fingers.has(ev.pointerId)) fingers.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (!pinch) return moved(ev); if (fingers.size !== 2 || !scene) return;
    const now = spread(), box = $("#mbView"); box.scrollLeft += pinch.at[0] - now.at[0]; box.scrollTop += pinch.at[1] - now.at[1]; pinch.at = now.at; const to = Math.round(pinch.square * now.far / pinch.far); if (to !== square) zoom(to, now.at); paint();
  }
  function lifted(ev) {
    if (ev.pointerType !== "touch") return up(); fingers.delete(ev.pointerId); if (pinch) { if (!fingers.size) pinch = null; return; }
    if (press && press.tap) { press = null; down({ button: 0, pointerType: "touch", pointerId: ev.pointerId, clientX: ev.clientX, clientY: ev.clientY, shiftKey: ev.shiftKey, target: ev.target, preventDefault() {} }); press = null; hover = null; paint(); } else up();
  }
  function down(ev) {
    if (!scene || ev.button) return; const p = point(ev); $("#mbView").focus({ preventScroll: true });
    if (tool === "look") { const box = $("#mbView"); press = { look: [ev.clientX, ev.clientY, box.scrollLeft, box.scrollTop] }; }
    else if (tool === "choose") {
      const h = handle(p, ev), e = h ? null : Core.thingAt(scene, p, squaresOf, T / 8, hidden), more = several || ev.shiftKey;
      if (h) { press = { ...h, from: p }; corner = h.corner ?? null; }
      else if (e && more) { const ids = picks(); choose(ids.includes(e.id) ? ids.filter(id => id !== e.id) : [...ids, e.id]); }
      else if (e && e.points && e.kind !== "path" && !picks().includes(e.id)) press = { box: [p, p], keep: [], on: e.id }; // a floor under everything: a press chooses it, a drag chooses what lies on it
      else if (e) { if (!picks().includes(e.id)) choose([e.id]); corner = null; press = { from: p }; }
      else { if (!more) choose([]); press = { box: [p, p], keep: picks() }; }
      refresh();
    }
    else if (tool === "erase") { press = { wipe: new Set() }; wipe(p); }
    else if (["floor", "area", "roof"].includes(tool) && ["corners", "line"].includes(how) && !(tool !== "floor" && how === "line")) {
      if (!onBoard(p) && !corners) return; const q = soft(p, tool === "area"), first = corners && corners[0];
      if (first && how === "corners" && corners.length > 2 && Math.hypot(q[0] - first[0], q[1] - first[1]) < 12 * T / square) finish(); else { corners = [...(corners || []), q]; if (corners.length === 1) refresh(); if (corners.length >= (tool === "area" ? 32 : 200)) finish(); }
    }
    else if (!onBoard(p)) return;
    else if (tool === "floor" && how === "brush") press = { stroke: [p] };
    else if (tool === "place" && spray) press = { stroke: [p] };
    else if (tool === "template") putTemplate(p);
    else if (tool === "make" && !recipe.picking) return;
    else if (["floor", "room", "area", "roof", "make"].includes(tool)) press = { from: p, rectangle: Core.rectangle(scene, p, p) };
    else if (tool === "wall") { const a = Core.crossing(scene, p); press = { line: [a, a] }; }
    else if (tool === "door") { const o = Core.openingPlace(scene, p), x = picked(opening, ["door", "window"]); if (!o) say("Press on a wall, where there is no door or window yet.", true); else if (edit(Core.placeOpening(scene, o, x.a.kind, x.kit, x.a.id))) chosen = null; }
    else if (tool === "eyes") look(p.map(n => Math.floor(n / T))).catch(failed);
    else if (tool === "light") edit(Core.placeLight(scene, p, light));
    else if (tool === "place") { const x = picked(prop, ["prop"]); if (x && draws(Core.placeProp(scene, x.kit, x.a, Core.propPlace(scene, p, x.a.squares, facing), facing, undefined, { ...(percent !== 100 ? { percent } : {}), ...(flipped ? { mirror: true } : {}) }))) choose([scene.entities[scene.entities.length - 1].id]); }
    if (press) { try { ev.target.setPointerCapture(ev.pointerId); } catch (e) {} }
    ev.preventDefault(); paint();
  }
  function wipe(p) { const e = Core.thingAt(scene, p, squaresOf, T / 8, hidden); if (e) press.wipe.add(e.id); }
  function moved(ev) {
    if (!scene) return; const p = point(ev); hover = onBoard(p) ? p : null;
    if (press && press.look) { const box = $("#mbView"), [x, y, l, t] = press.look; box.scrollLeft = l + x - ev.clientX; box.scrollTop = t + y - ev.clientY; }
    else if (press && press.rectangle) press.rectangle = Core.rectangle(scene, press.from, p);
    else if (press && press.wipe) wipe(p);
    else if (press && press.stroke) { const q = Core.within(scene, p), last = press.stroke[press.stroke.length - 1]; if (Math.hypot(q[0] - last[0], q[1] - last[1]) > T / 12) press.stroke.push(q); }
    else if (press && press.box) press.box[1] = p;
    else if (press && (press.corner !== undefined || press.after !== undefined)) { const e = scene.entities.find(x => x.id === chosen); if (press.to || Math.hypot(p[0] - press.from[0], p[1] - press.from[1]) > 3 * T / square) press.to = soft(p, strict(e)); }
    else if (press && tool === "choose") press.move = whole([p[0] - press.from[0], p[1] - press.from[1]]);
    if (press && press.line) press.line[1] = Core.crossing(scene, p);
    if (press || corners || ["place", "door", "light", "template"].includes(tool)) paint();
  }
  function up() {
    const was = press; press = null; if (!was) return;
    const style = () => { const w = picked(wall, ["wall"]); return { kit: w.kit, wall: w.a.id, kind: wallKind }; };
    if (was.line) { const [a, b] = was.line; if ((a[0] !== b[0] || a[1] !== b[1]) && !edit(Core.drawWall(scene, a, b, style())) && !$("#mbSay").textContent) say("There is a wall there already."); }
    else if (was.rectangle && tool === "make") { const [a, , c] = was.rectangle.map(p => p.map(n => n / T)); recipe.area = [a[0], a[1], c[0] - a[0], c[1] - a[1]]; recipe.picking = false; if (recipe.area[2] < 6 || recipe.area[3] < 6) { recipe.area = null; recipe.picking = true; say("The area has to be at least 6 x 6 squares.", true); } else say(""); refresh(); }
    else if (was.rectangle && tool === "room") edit(Core.drawRoom(scene, was.rectangle, { ...style(), floor: picked(floor, ["ground", "floor"]) }));
    else if (was.rectangle && tool === "area") edit(dangerous(was.rectangle));
    else if (was.rectangle && tool === "roof") shape("roof", was.rectangle);
    else if (was.rectangle) { const x = picked(floor, ["ground", "floor"]); if (x) draws(Core.fillFloor(scene, x.kit, x.a.id, was.rectangle)); }
    else if (was.stroke && tool === "floor") { const s = Core.simplify(was.stroke), [a] = s; shape("path", s.length > 1 ? s : [a, [a[0] + (a[0] > T ? -1 : 1), a[1]]], { widthTicks: Math.round(across / 5 * T), smooth: true }); }
    else if (was.stroke) { const x = picked(prop, ["prop"]); if (x) draws(Core.scatter(scene, x.kit, x.a, was.stroke)); }
    else if (was.wipe) { if (was.wipe.size) edit(Core.removeAll(scene, [...was.wipe])); }
    else if (was.box && was.on && was.box.every((q, i) => Math.abs(q[0] - was.box[0][0]) < T / 4 && Math.abs(q[1] - was.box[0][1]) < T / 4)) { choose([was.on]); refresh(); }
    else if (was.box) { const found = Core.inBox(scene, ...was.box, squaresOf, hidden); choose([...new Set([...was.keep, ...found])]); refresh(); }
    else if (was.to) { const e = scene.entities.find(x => x.id === chosen); if (e) { if (was.corner !== undefined) edit(Core.moveCorner(scene, e, was.corner, was.to)); else if (edit(Core.addCorner(scene, e, was.after, was.to))) { corner = was.after + 1; refresh(); } } }
    if (was.move) { const e = scene.entities.find(x => x.id === chosen); if (e) edit(others.size ? Core.moveAll(scene, picks(), was.move) : Core.move(scene, e, was.move)); }
    paint();
  }
  function key(ev) {
    if ((ev.key !== "Escape" || corners) && ev.key !== "Tab") ev.stopPropagation(); // the table behind this page has keys of its own
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName) || !scene) return;
    const e = chosen && scene.entities.find(x => x.id === chosen), k = ev.key.toLowerCase(), ctrl = ev.ctrlKey || ev.metaKey, step = { arrowleft: [-T, 0], arrowright: [T, 0], arrowup: [0, -T], arrowdown: [0, T] }[k];
    if (corners && (k === "enter" || k === "escape" || k === "backspace")) { if (k === "enter" && ev.target.tagName !== "BUTTON") finish(); else if (k === "backspace") { corners.pop(); if (!corners.length) corners = null; } else if (k === "escape") corners = null; else return; refresh(); }
    else if (ctrl && k === "d") copy();
    else if (ctrl && k === "z") back(ev.shiftKey ? "redo" : "undo");
    else if (ctrl && k === "y") back("redo");
    else if (ctrl || ev.altKey) return;
    else if (k === "r") spin(ev.shiftKey ? 15 : 90);
    else if (k === "m") mirror();
    else if (e && corner !== null && (k === "delete" || k === "backspace") && picks().length === 1) { const c = Core.dropCorner(e, corner); if (c) { corner = null; edit(c); } else say("It needs the corners it has.", true); }
    else if (e && (k === "delete" || k === "backspace")) remove();
    else if (e && step && tool === "choose") edit(others.size ? Core.moveAll(scene, picks(), step) : Core.move(scene, e, step));
    else return;
    ev.preventDefault();
  }
  function spin(by = 90) { const e = chosen && scene && scene.entities.find(x => x.id === chosen); if (tool === "place" || !e) { facing = (facing + by) % 360; paint(); } else if (e.kind === "prop" && !others.size) edit(Core.turn(e, by)); else altered("turn"); }
  const altered = how => { const c = Core.alterAll(scene, picks(), how); if (c) edit(c); else say("There is no room to turn that.", true); };
  function mirror() { if (tool === "place" || !chosen) { flipped = !flipped; paint(); } else altered("mirror"); }
  function remove() { if (scene && chosen && edit(Core.removeAll(scene, picks()))) { choose([]); refresh(); } }
  function copy() { if (!scene || !chosen) return; let c; try { c = Core.duplicate(scene, picks()); } catch (e) { return say(e.message, true); } if (edit(c)) { choose(c.filter(x => x.type === "addEntity" && x.entity.kind !== "opening").map(x => x.entity.id)); refresh(); } }

  // ----- trying it, and putting it in the game -----
  async function look(from) {
    await idle(); if (queue.length || !scene) return; const mine = opened, was = revision;
    const r = await ask("POST", "/" + at.project + "/preview", { boardId: at.board, at: from, darkvisionFt: darkvision });
    if (mine === opened && was === revision) { seen = { ...r, at: from }; say(""); paint(); }
  }
  // The picture players get, drawn here at its full size: no secret door, light, area or grid is in it.
  async function render(kind) { // kind: the type of picture that the game has of this room, when it is to be updated
    await Promise.all([...arts.values()].map(a => (a.loading || a.image.decode()).catch(() => {})));
    if (scene.background && !picture) throw new Error("Your picture is still loading. Try again in a moment.");
    const grid = SceneGeometry.playGrid(scene.grid), space = SceneGeometry.createSpace(grid), canvas = document.createElement("canvas"); canvas.width = space.widthPx; canvas.height = space.heightPx;
    SceneDraw.draw(canvas.getContext("2d"), scene, { square: space.calibration.squareSizePx, art, background: picture, play: true, roofs });
    const as = (type, quality) => new Promise(done => canvas.toBlob(done, type, quality));
    let blob = kind === "image/png" ? await as(kind) : kind === "image/jpeg" ? null : await as("image/webp", .92); if (kind === "image/jpeg" || (blob && blob.size > 20e6)) blob = await as("image/jpeg", .85);
    canvas.width = canvas.height = 0;
    if (!blob) throw new Error("This browser could not draw a picture that large."); return blob;
  }
  // over: the map in the game that takes this drawing; without it the room comes in as a map of its own
  async function put(over) {
    await idle(); if (queue.length || halted || !scene) return say("Your last change is not saved yet.", true);
    verdict = await ask("POST", "/" + at.project + "/validate", { boardId: at.board }); refresh();
    if (!verdict.playable) return say("The game cannot play this room yet. What is wrong is listed beside the board.", true);
    // kept until it is answered, so that pressing again after a lost answer makes one map
    const key = [at.board, revision, sight, roofs, over ? over.url : ""].join("/"), mine = opened; say("Drawing the picture…");
    if (!putting || putting.key !== key) putting = { key, id: crypto.getRandomValues(new Uint32Array(4)).join("-"), blob: await render(over && { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" }[over.url.split(".").pop().toLowerCase()]) };
    if (mine !== opened) return; say(over ? "Updating the map in the game…" : "Putting it in the game…");
    const q = new URLSearchParams({ operationId: putting.id, boardId: at.board, expectedRevision: revision, sight: sight ? "on" : "off" });
    if (over) q.set("replace", over.url);
    const send = () => ask("POST", "/" + at.project + "/publish?" + q, putting.blob, true); let r;
    while (!r) try { r = await send(); } catch (e) { // changed once more while the question stood: it is asked again
      if (e.code !== "CHANGED_IN_GAME" || !e.seen) throw e;
      if (!confirm(e.message + " Update it all the same?")) return say("The map in the game is as it was.");
      q.set("overwrite", e.seen);
    }
    putting = null;
    if (mine === opened) { published = { ...r, there: true }; say(over ? "“" + r.name + "” in the game has this drawing now. Heroes, doors and what was explored are as they were." : "“" + r.name + "” is now one of the game's maps. Players know nothing of it until you put it on the table."); refresh(); }
  }

  // ----- maps made by the computer (engine/map-generators.js), in a worker so that the page goes on answering -----
  const dice = () => crypto.getRandomValues(new Uint32Array(1))[0] % 1000000; // short enough to tell somebody
  function drop() { if (worker) { worker.terminate(); worker = null; } offer = null; before = false; }
  function generate(ask) {
    drop(); part = 0; say(""); const mine = worker = new Worker("map-generator-worker.js"), end = text => { if (worker !== mine) return; mine.terminate(); worker = null; if (text) say(text, true); refresh(); };
    mine.onerror = ev => { ev.preventDefault(); end("The map could not be made."); };
    mine.onmessage = ev => { if (worker !== mine) return; const d = ev.data; if (d.percent !== undefined) { part = d.percent; const n = $("#mbPercent"); if (n) n.value = part; } else if (d.failed) end(d.failed); else { offer = { ...d.done, ask }; end(""); } };
    mine.postMessage({ scene, ask, kits: served.map(k => ({ id: k.id, version: k.version })) }); refresh();
  }
  const asked = () => ({ generator: recipe.id, seed: recipe.seed, params: { ...recipe.params[recipe.id] } });
  function maker() {
    if (scene.grid.squareSizePx !== undefined) return '<p class="hint">A map can be made on an empty board, not over a picture.</p>';
    if (worker) return `<p role="status">Making a map… <progress id="mbPercent" max="100" value="${part}"></progress></p><button type="button" data-make="stop">Stop</button>`;
    const g = MapGenerators.of(recipe.id), old = scene.generated, known = old && MapGenerators.of(old.generator), same = known && known.version === old.version, v = recipe.params[recipe.id] || {};
    if (offer) {
      const { counts: c } = offer;
      return `<div role="status"><h3>${offer.ask.area ? "This area anew" : offer.ask.generator ? esc(g.name) : "Other furnishings"}</h3><p>${c.added} new, ${c.changed} changed, ${c.removed} taken away.</p>${offer.place ? `<p>The surroundings become “${esc(offer.place)}”.</p>` : ""}${offer.notes.map(n => `<p class="hint">${esc(n)}</p>`).join("")}</div>
        <p><button type="button" data-make="keep">Keep it</button> <button type="button" data-make="other">Another one</button> <button type="button" data-make="leave">Leave it</button></p><label class="mb-check"><input type="checkbox" data-opt="before" ${before ? "checked" : ""}> Show the board as it is now</label>`;
    }
    const field = q => q.type === "flag" ? `<label class="mb-check"><input type="checkbox" data-gen="${q.id}" ${v[q.id] ?? q.value ? "checked" : ""}> ${esc(q.name)}</label>` : `<label>${esc(q.name)} ${q.type === "choice" ? `<select data-gen="${q.id}">${Object.entries(q.choices).map(([k, t]) => `<option value="${k}" ${k === (v[q.id] ?? q.value) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : `<input data-gen="${q.id}" type="number" min="${q.min}" max="${q.max}" value="${v[q.id] ?? q.value}">`}</label>`;
    return (old ? `<h3>This board’s map</h3><p>${known ? esc(known.name) : "Another kind of map"}, number ${old.seed}</p>` + (same ? `<p><button type="button" data-make="things">Other furnishings</button></p><p class="hint">Rooms and ways stay as they are.</p><p><button type="button" data-make="pick" aria-pressed="${recipe.picking}">${recipe.area ? "Another area" : "Choose an area"}</button> ${recipe.area ? '<button type="button" data-make="area">Make this area anew</button>' : ""}</p>${recipe.picking ? '<p role="status">Drag over the squares to be made anew.</p>' : ""}` : '<p class="hint">It was made by another version. It can be made anew as a whole.</p>') + "<h3>A new map</h3>" : "")
      + `<label>Kind of map <select data-gen=":kind">${MapGenerators.LIST.map(q => `<option value="${q.id}" ${q.id === recipe.id ? "selected" : ""}>${esc(q.name)}</option>`).join("")}</select></label><p class="hint">${esc(g.words)}</p>${g.params.map(field).join("")}
      <label>Its number <input data-gen=":seed" type="number" min="0" max="4294967295" value="${recipe.seed}"></label><p class="hint">The same number and choices give the same map on a board of this size.</p><p><button type="button" data-make="map">Make it</button> <button type="button" data-make="dice">Another number</button></p>
      ${old || scene.entities.length ? '<p class="hint">What you drew or changed yourself stays.</p>' : ""}`;
  }
  function ordered(what) {
    if (what === "map") generate(asked()); else if (what === "dice") { recipe.seed = dice(); refresh(); } else if (what === "stop") { drop(); refresh(); }
    else if (what === "leave") { drop(); refresh(); } else if (what === "keep") { const { commands } = offer; if (edit(commands)) { recipe.area = null; say("Kept. Undo takes it all back in one step."); } refresh(); }
    else if (what === "things") generate({ things: 1 + dice() }); else if (what === "area") generate({ area: recipe.area, seed: dice() }); else if (what === "pick") { recipe.picking = !recipe.picking; refresh(); }
    else if (what === "other") { const { ask } = offer; if (ask.generator) recipe.seed = dice(); generate(ask.generator ? asked() : ask.area ? { ...ask, seed: dice() } : { things: 1 + dice() }); }
  }

  // ----- what is round the board -----
  function thing(e) {
    const names = { wall: "Wall", opening: e.type === "window" ? "Window" : "Door", light: "Light", terrain: "Terrain area", zone: "Part of the room", path: "Path", roof: "Roof" }, a = known(e.material || e.asset || e.style || "");
    return a ? a.name + ({ path: " (path)", roof: " (roof)" }[e.kind] || "") : names[e.kind] || "Floor";
  }
  const WALLS = { wall: "Full wall", low: "Low wall, 3 feet (seen over)", railing: "Railing (seen through)" }, AREAS = { difficultTerrain: "Difficult to walk on", obscured: "Hard to see into", hazard: "Dangerous", elevationFt: "Higher or lower", slope: "A slope or stairs", bridge: "A bridge or balcony" }, PARTS = Object.fromEntries(Object.entries(Environment.PLACES).map(([id, p]) => [id, p.name]));
  const pick = (label, name, choices, on) => `<label>${esc(label)} <select data-set="${name}">${Object.entries(choices).map(([v, t]) => `<option value="${v}" ${v === on ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const TOWARD = { up: "The top of the board", down: "The bottom", left: "The left", right: "The right" }, num = (label, name, value, min = -500, max = 500, step = 1) => `<label>${label} <input data-set="${name}" type="number" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
  // what can be changed of the thing that is chosen
  function details(e) {
    if (e.kind === "wall" && !e.blocks && !e.onLevel) return pick("Kind of wall", "of:kind", WALLS, e.blocksSight === false ? "railing" : e.heightFt ? "low" : "wall");
    if (e.kind === "opening" && e.type === "door") return pick("At the start it is", "of:door", { closed: "Closed", open: "Open", locked: "Locked", secret: "Secret (players see a wall)" }, e.secret ? "secret" : e.locked ? "locked" : e.initialState);
    if (e.kind === "light") return `<label>Bright light, feet <input data-set="of:brightFt" type="number" min="0" max="500" value="${e.brightFt}"></label><label>Dim light, feet <input data-set="of:dimFt" type="number" min="0" max="500" value="${e.dimFt}"></label>`;
    if (e.kind === "terrain" && e.elevationFt !== undefined) return num(e.underFt === undefined ? "Height in feet" : "Top, feet", "of:elevationFt", e.elevationFt) + (e.underFt === undefined ? "" : num("Underside, feet", "of:underFt", e.underFt));
    if (e.kind === "terrain" && e.slope) return pick("It rises toward", "of:slope.toward", TOWARD, e.slope.toward) + num("At the start, feet", "of:slope.fromFt", e.slope.fromFt) + num("At the end, feet", "of:slope.toFt", e.slope.toFt);
    if (e.kind === "prop") return num("Turned, degrees", "of:turn", e.turn, 0, 345, 15) + num("Size, percent", "of:percent", e.percent || 100, 25, 400, 5);
    if (["floor", "path", "roof"].includes(e.kind)) return (e.kind === "path" ? num("Width in feet", "of:width", Math.round(e.widthTicks * 50 / T) / 10, 1, 100, "any") : "") + `<label class="mb-check"><input type="checkbox" data-round ${e.smooth ? "checked" : ""}> Rounded corners</label>`;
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
    else if (name === "how") { how = value; corners = null; } else if (name === "across") across = Math.max(1, Math.min(100, n || 5)); else if (name === "percent") percent = Math.max(25, Math.min(400, Math.round(n) || 100)); else if (name === "layer") layer = value; else if (name === "under") under = Math.round(n) || 0;
    else if (name.startsWith("slope.")) slope = { ...slope, [name.slice(6)]: name === "slope.toward" ? value : Math.round(n) || 0 };
    else if (e && name.startsWith("of:slope.")) edit([{ type: "changeEntity", id: e.id, set: { slope: { ...e.slope, [name.slice(9)]: name === "of:slope.toward" ? value : n } } }]);
    else if (e && name === "of:width") edit(Core.change(e, { widthTicks: Math.round(n / 5 * T) }));
    else if (e && name === "of:turn") edit(Core.change(e, { turn: ((Math.round(n / 15) * 15) % 360 + 360) % 360 }));
    else if (e && name === "of:percent") edit(Core.change(e, { percent: n === 100 ? undefined : n }));
    else if (e && name === "of:kind") edit(Core.change(e, { heightFt: undefined, blocksSight: undefined, ...Core.KINDS_OF_WALL[value] }));
    else if (e && name === "of:door") edit(Core.change(e, { initialState: value === "open" ? "open" : "closed", locked: value === "locked" || undefined, secret: value === "secret" || undefined }));
    else if (e && name === "of:brightFt") edit(Core.change(e, { brightFt: n, dimFt: Math.max(n, e.dimFt) }));
    else if (e && name === "of:place") edit(Core.change(e, { place: value }));
    else if (e && /^of:(fromFt|toFt)$/.test(name)) edit(Core.change(e, { [name.slice(3)]: value === "" ? undefined : n }));
    else if (e) edit(Core.change(e, { [name.slice(3)]: n }));
    refresh();
  }
  const layerName = l => l.name || ({ ground: "Floors", furniture: "Things", structure: "Walls and doors", roofs: "Roofs" })[l.id] || l.id;
  let unfolded = false;
  function layersHere() {
    const all = [...scene.layers].sort((a, b) => b.order - a.order), used = new Set(scene.entities.map(e => e.layerId));
    return `<details data-fold ${unfolded ? "open" : ""}><summary>Layers</summary><p class="hint">The upper one is painted over the lower. What walls and areas do in play stays the same. Hiding is only for this screen.</p>${all.map((l, i) => `<fieldset class="mb-layer"><legend>${esc(layerName(l))}</legend><label><input type="checkbox" data-lock="${esc(l.id)}" ${l.locked ? "checked" : ""}> Lock</label><label><input type="checkbox" data-hide="${esc(l.id)}" ${hidden.has(l.id) ? "checked" : ""}> Hide</label>
      <button type="button" class="mini" data-rise="${esc(l.id)}" ${i ? "" : "disabled"} aria-label="Move ${esc(layerName(l))} up">Up</button> <button type="button" class="mini" data-sink="${esc(l.id)}" ${i < all.length - 1 ? "" : "disabled"} aria-label="Move ${esc(layerName(l))} down">Down</button>${used.has(l.id) || ["ground", "furniture", "structure"].includes(l.id) ? "" : ` <button type="button" class="mini" data-unlayer="${esc(l.id)}">Remove</button>`}</fieldset>`).join("")}
      <form id="mbLayer"><label>New layer <input name="name" maxlength="40" required placeholder="Its name"></label><button>Add</button></form>${pick("New floors, paths and things go on", "layer", { "": "Their usual layer", ...Object.fromEntries(all.map(l => [l.id, layerName(l)])) }, layer)}</details>`;
  }
  function swapLayers(id, by) {
    const all = [...scene.layers].sort((a, b) => a.order - b.order), i = all.findIndex(l => l.id === id), j = i + by; if (!all[j]) return; [all[i], all[j]] = [all[j], all[i]];
    edit(all.map((l, n) => ({ type: "changeLayer", id: l.id, set: { order: n * 10 } })).filter((c, n) => all[n].order !== c.set.order));
  }
  function templatesHere() {
    const list = (project() || {}).templates || []; if (!list.length) return '<p class="hint">None yet. Choose some things on the board and press Keep.</p>';
    return `<ul class="mb-list">${list.map(t => `<li><button type="button" data-template="${esc(t.id)}" aria-pressed="${!!template && template.id === t.id}">${esc(t.name)}</button> <small>${t.columns} x ${t.rows} squares, ${t.things} ${t.things === 1 ? "thing" : "things"}</small> <button type="button" class="mini" data-forget="${esc(t.id)}" aria-label="Remove the template ${esc(t.name)}">Remove</button></li>`).join("")}</ul>${template ? '<p class="hint">Press where its top left corner goes.</p>' : ""}`;
  }
  // ----- the DM's own pictures, as art -----
  const USED = { "": "Nothing yet", prop: "A thing to place", floor: "A floor", ground: "A ground", wall: "A wall", door: "A door", window: "A window" }, SHARE = { unknown: "I don't know", allowed: "Yes", "with-attribution": "Yes, naming who made it", "not-allowed": "No" };
  const picks2 = (name, label, choices, on) => `<label>${label} <select name="${name}">${Object.entries(choices).map(([v, t]) => `<option value="${v}" ${v === on ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const artFields = (art, name, creator, share) => `<label>Name <input name="name" maxlength="80" value="${esc(name)}" ${name ? "required" : 'placeholder="The file\'s name"'}></label>${picks2("kind", "Use it as", USED, art ? art.kind : "")}<div class="mb-two"><label>Squares wide <input name="wide" type="number" min="0.1" max="40" step="any" value="${art ? art.squares[0] : 1}"></label><label>Squares high <input name="high" type="number" min="0.1" max="40" step="any" value="${art ? art.squares[1] : 1}"></label></div>
    <label>Who made it <input name="creator" maxlength="80" value="${esc(creator || "")}"></label>${picks2("redistribution", "May it be shared with others?", SHARE, share)}`;
  function myPictures() {
    const p = project();
    return `<form id="mbAdd"><h3>Add a picture</h3><label>PNG, WebP or JPEG <input name="file" type="file" accept="image/png,image/webp,image/jpeg" required></label>${artFields({ kind: "prop", squares: [1, 1] }, "", "", "unknown")}<button>Add it</button></form>
      <p class="hint">A floor, a ground or a wall repeats after that many squares. A thing, a door or a window is that large. Pictures with see-through edges (PNG or WebP) look best as things.</p>
      ${p.assets.map(a => `<details><summary><img data-digest="${esc(a.digest)}" src="${esc(ContentKey.src(thumb(a.digest).url))}" alt=""> ${esc(a.name)}</summary><form class="mb-mine" data-asset="${esc(a.digest)}">${artFields(a.art, a.name, a.creator, a.license.redistribution)}<button>Save</button></form></details>`).join("")}`;
  }
  const artOfForm = v => v.kind ? { kind: v.kind, squares: [Number(v.wide), Number(v.high)] } : null;
  async function savePicture(digest, v) {
    const a = await ask("POST", "/" + at.project + "/assets/" + digest.slice(7), { name: v.name.trim(), redistribution: v.redistribution, ...(v.creator.trim() ? { creator: v.creator.trim() } : {}), art: artOfForm(v) }), p = project();
    p.assets = p.assets.some(x => x.digest === a.digest) ? p.assets.map(x => x.digest === a.digest ? a : x) : [...p.assets, a]; takeKits(); return a;
  }
  async function addPicture(v) {
    if (!v.file || !v.file.size) throw new Error("Choose a picture first."); if (v.file.size > 5e6) throw new Error("A picture to draw with may be at most 5 MB.");
    v.name = v.name.trim() || v.file.name.replace(/\.[a-z]+$/i, "").replace(/[<>]/g, "").slice(0, 80) || "Picture"; say("Sending the picture…");
    const a = await ask("POST", "/" + at.project + "/assets?" + new URLSearchParams({ name: v.name, redistribution: v.redistribution === "with-attribution" && !v.creator.trim() ? "unknown" : v.redistribution, ...(v.creator.trim() ? { creator: v.creator.trim() } : {}) }), v.file, true), p = project();
    if (!p.assets.some(x => x.digest === a.digest)) p.assets = [...p.assets, a]; await savePicture(a.digest, v);
    if (v.kind === "prop") prop = artId(a.digest); else if (v.kind === "wall") wall = artId(a.digest); else if (["door", "window"].includes(v.kind)) opening = artId(a.digest); else if (v.kind) floor = artId(a.digest);
    say("“" + v.name + "” is ready to draw with.");
  }
  function side() {
    if (!scene) return '<p class="hint">Make a room, or open one from the list above.</p>';
    const list = (kinds, on, act) => `<div class="mb-pal" role="group" aria-label="${{ floor: "Floors", prop: "Things", wall: "Walls", opening: "Doors and windows" }[act]}">${kindOf(kinds).sort((x, y) => suits(y.kit.id + "/" + y.a.id) - suits(x.kit.id + "/" + x.a.id)).map(({ a }) => `<button type="button" data-${act}="${esc(a.id)}" aria-pressed="${a.id === on}"><img src="${esc(a.url ? ContentKey.src(a.url) : thumb(a.digest).url)}" ${a.url ? "" : `data-digest="${esc(a.digest)}"`} alt=""><span>${esc(a.name)}</span></button>`).join("")}</div>`;
    const e = scene.entities.find(x => x.id === chosen), g = scene.grid;
    return `<p class="hint">${esc(TOOLS.find(t => t[0] === tool)[2])}</p>`
      + (["floor", "area", "roof"].includes(tool) ? pick("Draw it by", "how", { squares: "Dragging over squares", corners: "Pressing its corners", ...(tool === "floor" ? { brush: "Painting with a brush", line: "Pressing along a path" } : {}) }, tool !== "floor" && !["squares", "corners"].includes(how) ? how = "squares" : how) + (corners ? '<p role="status">Press the next corner. ' + (how === "line" ? "" : "The first one again closes it. ") + '<button type="button" data-do="finish">Finish</button> <button type="button" data-do="drop">Start over</button></p>' : "") + (tool === "floor" && ["brush", "line"].includes(how) ? num("Width in feet", "across", across, 1, 100) : "") + (tool !== "area" && ["corners", "line"].includes(how) ? `<label class="mb-check"><input type="checkbox" data-opt="smooth" ${smooth ? "checked" : ""}> Rounded corners</label>` : "") : "")
      + (tool === "roof" ? list(["ground", "floor"], floor, "floor") : "") + (tool === "make" ? maker() : "")
      + (tool === "template" ? templatesHere() : "") + (tool === "mine" ? myPictures() : "")
      + (tool === "floor" ? list(["ground", "floor"], floor, "floor") + '<button type="button" data-do="fill">Cover the whole board</button>' : "")
      + (tool === "place" ? '<p><button type="button" data-do="turn">Turn (R)</button> <button type="button" data-do="mirror">Mirror (M)</button></p>' + num("Size, percent", "percent", percent, 25, 400, 5) + `<label class="mb-check"><input type="checkbox" data-opt="spray" ${spray ? "checked" : ""}> Strew many while dragging</label>` + list(["prop"], prop, "prop") : "")
      + (tool === "room" || tool === "wall" ? list(["wall"], wall, "wall") + pick("Kind of wall", "wallKind", WALLS, wallKind) : "")
      + (tool === "room" ? "<h3>Floor</h3>" + list(["ground", "floor"], floor, "floor") : "")
      + (tool === "door" ? list(["door", "window"], opening, "opening") : "")
      + (tool === "light" ? pick("Light", "light", { candle: "Candle (5 ft bright, 10 ft dim)", torch: "Torch (20 ft bright, 40 ft dim)", lantern: "Lantern (30 ft bright, 60 ft dim)" }, light) : "")
      + (tool === "area" ? pick("What it is there", "area", { ...AREAS, ...Object.fromEntries(Object.entries(PARTS).map(([id, name]) => ["zone:" + id, name])) }, area) + (area === "elevationFt" ? `<label>Height in feet <input data-set="feet" type="number" min="-500" max="500" value="${feet}"></label>` : "") + (area === "bridge" ? num("Top, feet", "feet", feet) + num("Underside, feet", "under", under) : "") + (area === "slope" ? pick("It rises toward", "slope.toward", TOWARD, slope.toward) + num("At the start, feet", "slope.fromFt", slope.fromFt) + num("At the end, feet", "slope.toFt", slope.toFt) : "") : "")
      + (tool === "eyes" ? pick("The hero sees in the dark", "darkvision", { 0: "No", 60: "60 feet", 120: "120 feet" }, String(darkvision)) : "")
      + (tool === "choose" ? `<label class="mb-check"><input type="checkbox" data-opt="several" ${several ? "checked" : ""}> Choose several (or hold Shift)</label>` : "")
      + (tool === "choose" && e ? `<h3>${others.size ? picks().length + " things" : esc(thing(e))}</h3><p>${e.kind === "opening" && !others.size ? "" : '<button type="button" data-do="turn">Turn (R)</button> <button type="button" data-do="mirror">Mirror (M)</button> <button type="button" data-do="copy">Copy (Ctrl+D)</button> '}<button type="button" data-do="remove">Remove (Delete)</button></p>${others.size ? "" : details(e)}${e.kind === "opening" && !others.size ? "" : `<p class="hint">The arrow keys move ${others.size ? "them" : "it"} one square.${!others.size && Core.corners(e) ? " Drag a corner to move it" + (e.kind === "wall" ? "." : ", or a small dot to add one. Delete removes the corner pressed last.") : ""}</p><form id="mbKeep"><label>Keep as a template <input name="name" maxlength="80" required placeholder="Its name"></label><button>Keep</button></form>`}` : "")
      + (scene.background && !scene.entities.length ? `<form id="mbGrid"><h3>Line up the squares</h3><p class="hint">In the picture's own pixels. Do this first: it is fixed once something is drawn.</p>
        <label>Square size <input name="squareSizePx" type="number" min="1" step="any" value="${+g.squareSizePx.toFixed(3)}" required></label><label>From the left <input name="offsetXPx" type="number" min="0" step="any" value="${g.offsetXPx}" required></label><label>From the top <input name="offsetYPx" type="number" min="0" step="any" value="${g.offsetYPx}" required></label><button>Set the squares</button></form>` : "")
      + `<h3>The whole room</h3><label>Surroundings <select data-set="environment">${surroundings(scene.environmentId)}</select></label>` + about() + pick("Without lamps it is", "ambient", { bright: "Bright", dim: "Dim", dark: "Dark" }, scene.ambient)
      + '<p><button type="button" data-do="check">Can it be played?</button></p>' + (verdict ? `<div role="status">${verdict.findings.map(f => `<p class="${f.severity === "error" ? "bad" : "hint"}">${esc(f.message)}${f.ids.length ? ` <button type="button" class="mini" data-show="${esc(f.ids[0])}">Show</button>` : ""}</p>`).join("")}${verdict.playable ? `<p>Yes: ${verdict.uses.walls} walls, ${verdict.uses.doors} doors, ${verdict.uses.windows} windows and ${verdict.uses.lights} lights.</p>` : ""}</div>` : "")
      + (own() ? `<h3>Your picture</h3><label>Who made it <input data-own="creator" maxlength="80" value="${esc(own().creator || "")}"></label><label>May it be shared with others? <select data-own="redistribution">${Object.entries({ unknown: "I don't know", allowed: "Yes", "with-attribution": "Yes, naming who made it", "not-allowed": "No" }).map(([v, t]) => `<option value="${v}" ${own().license.redistribution === v ? "selected" : ""}>${t}</option>`).join("")}</select></label><p class="hint">A campaign with a picture that may not be shared, or that nobody knows of, cannot be exported.</p>` : "")
      + (HOST.own ? '<h3>Use it</h3><p><button type="button" data-do="add">Add to a campaign or game</button></p>' : `<h3>Into the game</h3><label><input type="checkbox" data-sight ${sight ? "checked" : ""}> Players see only what their heroes see</label>${scene.entities.some(e => e.kind === "roof") ? `<label class="mb-check"><input type="checkbox" data-opt="roofs" ${roofs ? "checked" : ""}> Draw the roofs too, as seen from above</label>` : ""}<p>${published && published.there ? `<button type="button" data-do="update" ${published.revision === revision ? "disabled" : ""}>Update the map in the game</button> <button type="button" data-do="put">Put it in as a new map</button>` : '<button type="button" data-do="put">Put it in the game</button>'}</p>`)
      + '<p><button type="button" data-do="picture">Save as a picture</button></p>' + (HOST.own && scene.entities.some(e => e.kind === "roof") ? `<label class="mb-check"><input type="checkbox" data-opt="roofs" ${roofs ? "checked" : ""}> Draw the roofs too, as seen from above</label>` : "")
      + (published ? `<p class="hint">${published.revision === revision ? "The game has the room as it is here" : "The game has an older drawing of it"}: “${esc(published.name)}”.${published.there ? " An update changes that map where it is: heroes, doors and what was explored stay. A new map leaves it alone." : " It has been deleted there."}</p>` : "")
      + layersHere() + managing();
  }
  // names, copies and deleting: of the room on the board and, on the table, of its project (the Map Builder's own page does that in its list)
  function managing() {
    const p = project(), b = p && p.boards.find(b => b.id === at.board); if (!b) return "";
    const part = (what, thing, words) => `<form class="mb-name" data-named="${what}"><label>${words} <input name="name" maxlength="80" required value="${esc(thing.name)}"></label><p><button>Rename</button> <button type="button" data-twin="${what}">Copy</button> <button type="button" data-gone="${what}">Delete</button></p></form>`;
    return "<details><summary>Rename, copy or delete</summary>" + part("room", b, "This room") + (HOST.own ? "" : part("project", p, "The map project it is in")) + "</details>";
  }
  const place = what => "/" + at.project + (what === "room" ? "/boards/" + at.board : ""), named = what => what === "room" ? project().boards.find(b => b.id === at.board).name : project().name;
  function leave() { opened++; drop(); at = scene = picture = published = null; queue = []; halted = false; choose([]); }
  async function settled() { await idle(); if (queue.length) throw new Error("Your last change is not saved yet."); }
  async function twin(what) {
    await settled(); const r = await ask("POST", place(what) + "/copy", { operationId: crypto.getRandomValues(new Uint32Array(4)).join("-"), name: named(what).slice(0, 73) + " (copy)" });
    await list(); if (what === "room") await openBoard(at.project, r.id); else refresh(); say("Copied." + (what === "room" ? " This is the copy." : ""));
  }
  async function gone(what) {
    await settled(); const p = project(), name = named(what);
    if (!confirm("Delete “" + name + "”" + (what === "project" && p.boards.length > 1 ? " with its " + p.boards.length + " rooms" : "") + "? This cannot be undone." + (HOST.own ? " Copies in games and files stay." : " A map made of it stays in the game."))) return;
    await ask("DELETE", place(what)); const was = at.project; leave(); await list(); await first(HOST.own || projects.some(x => x.id === was) ? was : null); say("“" + name + "” is deleted.");
  }
  // the newest room of a project, or of any; without one the form for a new room
  // in a game: the room the DM looks at, when it was drawn here ("Change this room" means that one). Looked at again without going to
  // another room in between, the page stays on the drawing it was left at
  let looked = null;
  function played() {
    const map = !HOST.own && typeof viewMap === "function" ? viewMap() : null, before = looked; looked = map; if (!map || map === before) return null;
    for (const p of projects) { const b = p.boards.find(b => b.map === map); if (b) return { project: p.id, board: b.id }; } return null;
  }
  async function first(id) { const p = projects.find(x => (!id || x.id === id) && x.boards.length); if (p) await openBoard(p.id, p.boards[p.boards.length - 1].id); else { forming = true; refresh(); } }
  // the surroundings in words. They have no rules, and the page says so.
  function about() {
    const p = around(); if (!p) return scene.environmentId ? '<p class="hint">Its surroundings were named by another version of Diabolic VTT.</p>' : "";
    return (p.datum === "space" ? "" : `<label>Height in feet (below is less than 0) <input data-set="height" type="number" step="1" min="-1000000000" max="1000000000" value="${scene.frame.originElevationFt}"></label>`)
      + `<p>Players read: “${esc(Environment.tell({ environment: p.id, frame: scene.frame }))}”</p><details><summary>For the DM</summary><dl class="mb-facts">${Environment.facts(p).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl><p class="hint">This describes the place. What it does to a hero is for you to decide. The region map can count breath and swimming, if you choose that there.</p></details>`
      + (!scene.entities.length && !scene.background ? '<p><button type="button" data-do="starter">Lay the ground and a few things</button></p>' : "");
  }
  function form() {
    return `<form id="mbNew"><h3>New room</h3><label>Name <input name="name" maxlength="80" required></label>
      <label ${HOST.own ? "hidden" : ""}>Map project <select name="project">${(HOST.own ? projects.filter(p => p.id === only) : projects).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}${HOST.own ? "" : '<option value="">A new project</option>'}</select></label>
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
    if (scene && chosen) { const there = new Set(scene.entities.map(e => e.id)), ids = picks(); if (ids.some(id => !there.has(id))) choose(ids.filter(id => there.has(id))); }
    const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement : null, again = focus && [...focus.attributes].find(a => /^data-/.test(a.name));
    $("#mbSide").innerHTML = forming ? form() : side();
    if (again && !focus.isConnected) { const b = el.querySelector(`[${again.name}="${CSS.escape(again.value)}"]`); if (b) b.focus(); }
    $("#mbBoards").innerHTML = (at ? "" : '<option value="">Choose a room</option>') + projects.filter(p => !HOST.own || p.id === only).map(p => `<optgroup label="${esc(p.name)}">${p.boards.map(b => `<option value="${esc(p.id)}/${esc(b.id)}" ${at && at.board === b.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</optgroup>`).join("");
    for (const b of el.querySelectorAll("[data-tool]")) { b.setAttribute("aria-pressed", String(b.dataset.tool === tool)); b.disabled = !scene; }
    if (HOST.own) { const p = projects.find(p => p.id === only); $("h2").textContent = p ? p.name : "Draw a map"; }
    $("#mbUndo").disabled = !scene || !canUndo; $("#mbRedo").disabled = !scene || !canRedo; $("#mbTake").hidden = !halted; $("#mbView").dataset.tool = tool;
    saved(); paint();
  }
  async function openBoard(project, board) {
    const mine = ++opened, d = await ask("GET", "/" + project + "/boards/" + board + "/draft"); if (mine !== opened) return;
    drop(); const other = !at || at.board !== board; if (other) { recipe.area = null; recipe.picking = false; } at = { project, board }; scene = d.scene; revision = d.revision; canUndo = d.canUndo; canRedo = d.canRedo; published = d.published; seen = verdict = null; queue = []; halted = false; press = null; if (other) { choose([]); picture = null; corners = null; hidden = new Set(); layer = ""; template = null; roofs = false; takeUp(); } takeKits();
    if (d.editing && !d.editing.here) say("Another screen" + (d.editing.name ? " (" + d.editing.name + ")" : "") + " is editing this board.");
    refresh(); if (other) fit();
    if (scene.background && !picture) { const b = await createImageBitmap(await ask("GET", "/" + project + "/assets/" + scene.background.digest.slice(7), undefined, "blob")); if (mine === opened) { picture = b; fresh++; paint(); } }
  }
  async function list() { const d = await ask("GET", ""); if (d.warning) say(d.warning, true); projects = d.projects; served = kits = d.kits; loadArt(); if (at) takeKits(); }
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
      if (d.tool) { tool = d.tool; corners = null; drop(); if (tool !== "choose") choose([]); forming = false; refresh(); }
      else if (d.floor) { floor = d.floor; refresh(); } else if (d.prop) { prop = d.prop; refresh(); } else if (d.wall) { wall = d.wall; refresh(); } else if (d.opening) { opening = d.opening; refresh(); }
      else if (d.make) ordered(d.make);
      else if (d.show) { tool = "choose"; choose([d.show]); refresh(); }
      else if (d.rise) swapLayers(d.rise, 1); else if (d.sink) swapLayers(d.sink, -1); else if (d.unlayer) { if (layer === d.unlayer) layer = ""; edit([{ type: "removeLayer", id: d.unlayer }]); }
      else if (d.template) { template = template && template.id === d.template ? null : await ask("GET", "/" + at.project + "/templates/" + d.template); refresh(); }
      else if (d.forget) { await ask("POST", "/" + at.project + "/templates/" + d.forget, { remove: true }); const p = project(); p.templates = p.templates.filter(t => t.id !== d.forget); if (template && template.id === d.forget) template = null; refresh(); }
      else if (d.do === "check") { await idle(); if (!queue.length) { verdict = await ask("POST", "/" + at.project + "/validate", { boardId: at.board }); refresh(); } }
      else if (d.twin) await twin(d.twin); else if (d.gone) await gone(d.gone);
      else if (d.do === "picture") { b.disabled = true; try { say("Drawing the picture…"); const blob = await render(); save(blob, named("room") + ({ "image/webp": ".webp", "image/jpeg": ".jpg" }[blob.type] || ".png")); say("The picture is in your downloads. No secret door, light or grid is in it."); } finally { if (b.isConnected) b.disabled = false; } }
      else if (d.do === "add") { await settled(); await HOST.add(at.project); }
      else if (d.do === "update") { b.disabled = true; try { await put(published); } finally { if (b.isConnected) b.disabled = false; } }
      else if (d.do === "put") { b.disabled = true; try { await put(); } finally { if (b.isConnected) b.disabled = false; } }
      else if (d.do === "new" || d.do === "cancel") { forming = d.do === "new"; making = null; refresh(); if (forming) $("#mbNew input").focus(); }
      else if (d.do === "region") { await idle(); if (queue.length) return say("Your last change is not saved yet.", true); if (at) await RegionBuilder.open(at.project); else say("Make a room first.", true); }
      else if (d.do === "undo" || d.do === "redo") await back(d.do);
      else if (d.do === "in") zoom(square * 1.25); else if (d.do === "out") zoom(square / 1.25); else if (d.do === "fit") { if (scene) fit(); }
      else if (d.do === "turn") spin(); else if (d.do === "mirror") mirror(); else if (d.do === "copy") copy(); else if (d.do === "finish") finish(); else if (d.do === "drop") { corners = null; refresh(); } else if (d.do === "remove") remove();
      else if (d.do === "starter") edit(Core.starter(scene, around(), kits));
      else if (d.do === "fill") { const x = picked(floor, ["ground", "floor"]); draws(Core.fillFloor(scene, x.kit, x.a.id, Core.rectangle(scene, [0, 0], [scene.grid.columns * T - 1, scene.grid.rows * T - 1]))); }
      else if (d.do === "take") { halted = false; if (queue[0]) queue[0].takeOver = true; refresh(); pump(); }
      else if (d.do === "close") { if (queue.length && !confirmClose) { confirmClose = true; say("Your last change is not saved yet. Press Close again to leave without it.", true); return; } el.hidden = true; confirmClose = false; document.body.classList.remove("mb-open"); if (HOST.closed) HOST.closed(); }
    } catch (e) { failed(e); }
  });
  let confirmClose = false;
  el.addEventListener("submit", async ev => {
    ev.preventDefault(); const f = ev.target, b = f.querySelector("button"); b.disabled = true;
    try {
      const v = Object.fromEntries(new FormData(f));
      if (f.dataset.named) { await settled(); const name = v.name.trim(); await ask("POST", place(f.dataset.named) + "/rename", { name }); await list(); refresh(); say("It is called “" + name + "” now."); }
      else if (f.id === "mbNew") await make(f);
      else if (f.id === "mbAdd") { await addPicture(v); refresh(); } else if (f.classList.contains("mb-mine")) { await savePicture(f.dataset.asset, v); refresh(); say("Saved."); }
      else if (f.id === "mbLayer") edit([{ type: "addLayer", layer: { id: "layer-" + crypto.getRandomValues(new Uint32Array(1))[0].toString(36), order: Math.max(...scene.layers.map(l => l.order)) + 10, name: v.name.trim() } }]);
      else if (f.id === "mbKeep") { const t = Core.template(scene, picks()); if (!t) throw new Error("Choose something first."); const made = await ask("POST", "/" + at.project + "/templates", { operationId: crypto.getRandomValues(new Uint32Array(4)).join("-"), name: v.name.trim(), template: t }), p = project(); p.templates = [...(p.templates || []), made]; f.reset(); say("Kept as “" + made.name + "”. You find it under Templates."); }
      else if (f.id === "mbGrid") { const v = Object.fromEntries(new FormData(f)), g = { ...scene.grid, squareSizePx: Number(v.squareSizePx), offsetXPx: Number(v.offsetXPx), offsetYPx: Number(v.offsetYPx) }; if (edit([{ type: "changeRoom", set: { grid: { ...g, ...SceneGeometry.fullSquares(g) } } }])) fit(); }
    } catch (e) { failed(e); } finally { b.disabled = false; }
  });
  el.addEventListener("change", async ev => {
    const t = ev.target;
    if (t.id === "mbBoards" && t.value) { const [p, b] = t.value.split("/"); try { await idle(); if (queue.length) { refresh(); return say("Your last change is not saved yet.", true); } forming = false; await openBoard(p, b); } catch (e) { failed(e); refresh(); } }
    else if (t.dataset.gen === ":kind") { recipe.id = t.value; refresh(); }
    else if (t.dataset.gen === ":seed") { const n = Math.round(Number(t.value)); recipe.seed = Math.max(0, Math.min(4294967295, n || 0)); t.value = recipe.seed; }
    else if (t.dataset.gen) { const q = MapGenerators.of(recipe.id).params.find(x => x.id === t.dataset.gen), v = q.type === "flag" ? t.checked : q.type === "choice" ? t.value : Math.max(q.min, Math.min(q.max, Math.round(Number(t.value)) || 0)); if (q.type === "number") t.value = v; recipe.params[recipe.id] = { ...recipe.params[recipe.id], [q.id]: v }; }
    else if (t.dataset.lock) { if (!edit([{ type: "changeLayer", id: t.dataset.lock, set: { locked: t.checked } }])) t.checked = !t.checked; else if (chosen) { chosen = null; refresh(); } }
    else if (t.dataset.own) { try { await aboutPicture(); } catch (e) { failed(e); } }
    else if (t.dataset.hide) { if (t.checked) hidden.add(t.dataset.hide); else hidden.delete(t.dataset.hide); choose([]); refresh(); }
    else if (t.dataset.opt) { const on = t.checked; if (t.dataset.opt === "smooth") smooth = on; else if (t.dataset.opt === "spray") spray = on; else if (t.dataset.opt === "several") several = on; else if (t.dataset.opt === "before") before = on; else roofs = on; paint(); }
    else if ("round" in t.dataset) { const e = scene.entities.find(x => x.id === chosen); if (e) edit(Core.change(e, { smooth: t.checked || undefined })); }
    else if ("sight" in t.dataset) sight = t.checked;
    else if (t.dataset.set) setting(t.dataset.set, t.value);
    else if (t.name === "project") $("#mbNewProject").hidden = !!t.value;
    else if (t.name === "from") { $("#mbBlank").hidden = t.value !== "blank"; $("#mbPicture").hidden = t.value !== "picture"; }
  });
  const box = $("#mbView");
  box.addEventListener("pointerdown", touched); box.addEventListener("pointermove", slid); box.addEventListener("pointerup", lifted); box.addEventListener("pointercancel", ev => { fingers.delete(ev.pointerId); if (!fingers.size) pinch = null; press = null; paint(); });
  box.addEventListener("pointerleave", () => { hover = null; paint(); }); box.addEventListener("scroll", paint);
  box.addEventListener("wheel", ev => { if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); const r = box.getBoundingClientRect(); zoom(square * (ev.deltaY < 0 ? 1.15 : 1 / 1.15), [ev.clientX - r.left, ev.clientY - r.top]); } }, { passive: false });
  el.addEventListener("toggle", ev => { if (ev.target.matches && ev.target.matches("[data-fold]") && ev.target.isConnected) unfolded = ev.target.open; }, true);
  el.addEventListener("keydown", key); addEventListener("resize", paint);

  const save = (blob, name) => { const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = name.replace(/[\\/:*?"<>|]/g, "-"); a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); };
  // id: only this map, on the Map Builder's own page
  let only = null;
  async function open(id) {
    if (id && id !== only) { only = id; forming = false; leave(); }
    el.hidden = false; document.body.classList.add("mb-open"); refresh(); say("Loading…");
    try { await idle(); await list(); say(""); const now = queue.length ? null : played() || at; if (now) await openBoard(now.project, now.board); else if (!at) await first(only); refresh(); }
    catch (e) { failed(e); }
  }
  // the picture of every room of a map, as players get it: a Map of room id -> blob. For the page's list, while the drawing page is closed.
  // from: a host as above, for a map that is not one of this page's (the Campaign Creator takes one out of the Map Builder's library)
  async function pictures(id, from) {
    if (!from) return drawAll(id);
    if (!el.hidden) throw new Error("Close the drawing page first."); await settled();
    const mine = HOST; leave(); HOST = from;
    try { return await drawAll(id); } finally { leave(); HOST = mine; projects = []; }
  }
  async function drawAll(id) {
    await settled(); const was = at; await list(); const out = new Map(), p = projects.find(x => x.id === id);
    try { for (const b of p ? p.boards : []) { await openBoard(id, b.id); out.set(b.id, await render()); } } finally { if (el.hidden) leave(); else if (was) await openBoard(was.project, was.board); }
    return out;
  }
  return { open, pictures, artOf: of => name => { const a = known(name, of); return a && a.ready ? a : null; } };
})();
