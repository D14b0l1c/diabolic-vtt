// The DM's wall, door and light editor (client/map-editor.js): the tool state machine, the draw list, saving and the door
// markers of play, without a browser. The last tests load the page's own scripts into a vm context with stand-in elements.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Editor = require("../client/map-editor");
const Core = require("../client/map-editor-core");
const Vision = require("../engine/vision");
const MapGrid = require("../engine/map-grid");
const MapConfiguration = require("../engine/map-configuration");

const app = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(app, file), "utf8");
const URL_START = "/content/Lairs/images/00%20Start%20map.jpg";
const plain = v => JSON.parse(JSON.stringify(v));

// ---------- helpers ----------
// env: the room's grid in picture pixels and the picture's rectangle on screen (identity unless a view is given)
function room(width, height, calibration, view) {
  const g = MapGrid.createGrid(width, height, 20, calibration);
  const grid = { width, height, squareSizePx: g.squareSizePx, offsetXPx: g.offsetXPx, offsetYPx: g.offsetYPx };
  const rect = view ? Editor.rectFromView(view, view.stage || { left: 0, top: 0 }, grid) : { left: 0, top: 0, width, height };
  return { grid, rect };
}
// picture pixels to the screen point a DM would click
const at = (env, x, y) => ({ clientX: env.rect.left + x / env.grid.width * env.rect.width, clientY: env.rect.top + y / env.grid.height * env.rect.height });
const send = (S, env, ev) => Editor.step(S, ev, env);
function click(S, env, x, y, mods = {}) {
  S = send(S, env, { type: "down", ...at(env, x, y), ...mods });
  return send(S, env, { type: "up", ...at(env, x, y), ...mods });
}
function drag(S, env, from, to, mods = {}) {
  S = send(S, env, { type: "down", ...at(env, ...from), ...mods });
  S = send(S, env, { type: "move", ...at(env, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2), ...mods });
  S = send(S, env, { type: "move", ...at(env, ...to), ...mods });
  return send(S, env, { type: "up", ...at(env, ...to), ...mods });
}
const key = (S, env, k, mods) => send(S, env, Editor.keyEvent(k, mods));
const fresh = (url = URL_START, configuration) => Editor.start(configuration, url);
const vision = S => S.doc.current.vision;
const px = (env, p) => [p.x * env.grid.width, p.y * env.grid.height];
function near(actual, expected, message) { assert.ok(Math.abs(actual - expected) < 1e-6, (message || "") + " " + actual + " vs " + expected); }

// a stand-in server for the two requests the editor makes
function server(configuration = null, options = {}) {
  const s = { configuration, requests: [], refuse: options.refuse || null };
  s.fetch = async (url, o = {}) => {
    const method = o.method || "GET";
    s.requests.push({ method, url, headers: o.headers, body: o.body === undefined ? undefined : JSON.parse(o.body) });
    const status = () => ({ configuration: s.configuration, source: s.configuration ? "override" : null, warnings: [], visionSetup: !!s.configuration, enabled: false, runtimeActive: false });
    const answer = (ok, value) => ({ ok, text: async () => String(value), json: async () => plain(value) });
    if (method === "GET") return answer(true, status());
    if (s.refuse) return answer(false, s.refuse);
    const a = JSON.parse(o.body);
    try { s.configuration = MapConfiguration.validateEnvelope(a.configuration, a.url); } catch (e) { return answer(false, e.message); }
    return answer(true, status());
  };
  return s;
}
function hosted(srv, options = {}) {
  const h = { dm: options.dm !== false, url: options.url || URL_START, asked: [], answers: options.answers || [], renders: 0, refreshed: [], open: null,
    env: options.env || room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }) };
  h.panel = Editor.controller({
    isDM: () => h.dm, viewMap: () => h.url, headers: () => ({ "X-Role": h.dm ? "dm" : "player", "X-Name": "Test DM" }),
    ...(options.rooms?{rooms:()=>options.rooms,navigate:url=>{h.url=url;h.panel.roomShown(url);},waitForPicture:options.waitForPicture||(()=>Promise.resolve())}:{}),
    copyText: async text=>{h.copied=text;},
    ...(options.drafts?{readDraft:k=>options.drafts.get(k),writeDraft:(k,v)=>options.drafts.set(k,v),removeDraft:k=>options.drafts.delete(k)}:{}),
    fetch: srv.fetch, confirm: text => { h.asked.push(text); return h.answers.length ? h.answers.shift() : true; },
    env: () => h.env, render: () => { h.renders++; }, refreshPanel: url => h.refreshed.push(url), opened: on => { h.open = on; }
  });
  const point = (x, y, mods) => ({ ...at(h.env, x, y), ...mods });
  h.click = (x, y, mods = {}) => { h.panel.dispatch({ type: "down", ...point(x, y, mods) }); h.panel.dispatch({ type: "up", ...point(x, y, mods) }); };
  h.S = () => h.panel.session.S;
  return h;
}

// ---------- coordinates ----------
test("a zoomed and panned view converts clicks to picture positions, and tolerances stay in screen pixels", () => {
  const view = { x: -137.5, y: 62.25, z: 0.5, stage: { left: 300, top: 40 } };
  const rect = Editor.rectFromView(view, view.stage, { width: 1000, height: 500 });
  assert.deepEqual(rect, { left: 162.5, top: 102.25, width: 500, height: 250 });
  assert.deepEqual(Editor.toPicture(rect, 162.5 + 250, 102.25 + 125), { x: 0.5, y: 0.5 });
  assert.deepEqual(Editor.toPicture(rect, 0, 9999), { x: 0, y: 1 }, "outside the picture is held at its edge");

  for (const z of [0.5, 2, 1.37]) {
    const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, { x: 33.5 - 400 * z, y: -17.25, z, stage: { left: 300, top: 40 } });
    assert.equal(Editor.scale(env), z);
    // a wall drawn through the transformed view lands on the crossings that were clicked
    let S = send(fresh(), env, { type: "tool", tool: "wall" });
    S = click(S, env, 198, 103); S = click(S, env, 403, 97);
    assert.deepEqual(plain(vision(S).walls), [{ a: { x: 0.2, y: 0.2 }, b: { x: 0.4, y: 0.2 } }], "zoom " + z);
    S = send(S, env, { type: "escape" }); S = send(S, env, { type: "tool", tool: "select" });
    // 7 screen pixels away selects, 9 does not, whatever the zoom
    const hit = click(S, env, 300, 100 + 7 / z), miss = click(S, env, 300, 100 + 9 / z);
    assert.deepEqual(hit.ui.selection, { kind: "wall", index: 0 }, "zoom " + z);
    assert.equal(miss.ui.selection, null, "zoom " + z);
  }
});

test("light picking has a 20 screen pixel fallback at either zoom, without extending segment hits", () => {
  assert.equal(Editor.LIGHT_PICK_PX, 20);
  for (const z of [1, 2]) {
    const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, { x: 12, y: 7, z });
    const stored = { version: 1, map: URL_START, doorIds: ["door"], lightIds: ["candle", "other"], vision: { ambient: "bright",
      walls: [{ a: { x: 0.1, y: 0.5 + 15 / (500 * z) }, b: { x: 0.3, y: 0.5 + 15 / (500 * z) } }],
      doors: [{ a: { x: 0.1, y: 0.5 - 15 / (500 * z) }, b: { x: 0.3, y: 0.5 - 15 / (500 * z) }, state: "closed" }],
      windows: [{ a: { x: 0.2 + 15 / (1000 * z), y: 0.4 }, b: { x: 0.2 + 15 / (1000 * z), y: 0.6 } }],
      lights: [{ position: { x: 0.2, y: 0.5 }, brightFeet: 5, dimFeet: 10 }, { position: { x: 0.2 - 30 / (1000 * z), y: 0.5 }, brightFeet: 30, dimFeet: 60 }] } };
    const S = fresh(URL_START, stored);
    const pickAt = (dx, dy) => click(S, env, 200 + dx / z, 250 + dy / z).ui.selection;
    // both lights are within reach of these presses: the DM chooses, nearest first, and nothing is picked silently
    const chooser = (dx, dy) => { const T = click(S, env, 200 + dx / z, 250 + dy / z); assert.equal(T.ui.selection, null); return T; };
    assert.deepEqual(chooser(-12, 0).ui.lightChoice.lights.map(c => c.id), ["candle", "other"], "nearest of two fallback lights first");
    assert.deepEqual(chooser(-18, 0).ui.lightChoice.lights.map(c => c.id), ["other", "candle"]);
    assert.equal(send(chooser(-12, 0), env, { type: "chooseLight", id: "other" }).ui.selection.id, "other");
    assert.equal(pickAt(-5, 0).id, "candle", "only one light within reach selects it directly");
    assert.equal(pickAt(0, 15).kind, "wall");
    assert.equal(pickAt(0, -15).kind, "door");
    assert.equal(pickAt(15, 0).kind, "window");
    const alone = fresh(URL_START, { ...stored, doorIds: [], lightIds: ["candle"], vision: { ...stored.vision, walls: [], doors: [], windows: [], lights: stored.vision.lights.slice(0, 1) } });
    const picked = click(alone, env, 200 + 15 / z, 250);
    assert.equal(picked.ui.selection.id, "candle");
    assert.equal(click(picked, env, 200 + 25 / z, 250).ui.selection, null);
    const deleting = key(alone, env, "x");
    assert.equal(click(deleting, env, 200 + 25 / z, 250).doc, deleting.doc);
    assert.equal(click(deleting, env, 200 + 15 / z, 250).doc, deleting.doc);
    assert.equal(vision(click(deleting, env, 200 + 5 / z, 250)).lights.length, 0);
    const wallDeleted = click(key(S, env, "x"), env, 200, 250 + 15 / z);
    assert.equal(vision(wallDeleted).walls.length, 0);
    assert.equal(vision(wallDeleted).lights.length, 2);
    const moving = send(alone, env, { type: "snap", mode: "none" });
    const moved = drag(moving, env, [200 + 15 / z, 250], [300 + 15 / z, 250]);
    assert.equal(moved.ui.selection.id, "candle");
    // The light follows the pointer's displacement, not its absolute position.
    near(vision(moved).lights[0].position.x, 0.3);
    near(vision(moved).lights[0].position.y, 0.5);
  }
});

test("overlapping lights open a chooser; choosing one selects it, one light alone is selected directly", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  const stored = { version: 1, map: URL_START, doorIds: [], lightIds: ["torch", "candle", "far"], vision: { ambient: "dark", walls: [], doors: [], windows: [],
    lights: [{ position: { x: 0.225, y: 0.55 }, brightFeet: 20, dimFeet: 40 }, { position: { x: 0.225, y: 0.55 }, brightFeet: 5, dimFeet: 10 },
      { position: { x: 0.8, y: 0.2 }, brightFeet: 25, dimFeet: 50 }] } };
  const S = fresh(URL_START, stored);
  // two lights on one spot: neither is selected, the chooser lists both by number, kind and square
  const open = click(S, env, 225, 275);
  assert.equal(open.ui.selection, null);
  assert.equal(open.doc, S.doc);
  assert.deepEqual(plain(Editor.panelModel(open).lightChoice), [{ id: "torch", label: "Light 1: torch, column 5, row 6" }, { id: "candle", label: "Light 2: candle, column 5, row 6" }]);
  assert.equal(Editor.panelModel(open).hint, "Several lights are here. Choose one from the list, or press Escape.");
  const markup = Editor.lightChoiceMarkup(Editor.panelModel(open).lightChoice);
  assert.deepEqual([...markup.matchAll(/data-light="([^"]+)"/g)].map(m => m[1]), ["torch", "candle"]);
  assert.match(markup, /role="menuitem" data-light-cancel="">Cancel<\/button>$/);
  assert.equal(Editor.lightChoiceMarkup(null), "");
  // picking one selects it, as a click on it alone would, and closes the chooser
  const chosen = send(open, env, { type: "chooseLight", id: "candle" });
  assert.deepEqual(chosen.ui.selection, { kind: "light", index: 1, id: "candle" });
  assert.equal(chosen.ui.lightChoice, null);
  assert.equal(chosen.doc, S.doc);
  assert.equal(send(open, env, { type: "chooseLight", id: "far" }), open, "only a listed light can be chosen");
  // Escape only closes it; another tool or another press closes it too
  const escaped = key(open, env, "Escape");
  assert.equal(escaped.ui.lightChoice, null); assert.equal(escaped.ui.selection, null);
  assert.equal(key(open, env, "w").ui.lightChoice, null);
  assert.equal(click(open, env, 900, 450).ui.lightChoice, null);
  // a press on the selected light still drags that light; letting go without moving opens the chooser again
  const moved = drag(send(chosen, env, { type: "snap", mode: "none" }), env, [225, 275], [325, 275]);
  assert.deepEqual(plain(vision(moved).lights.map(l => l.position.x)), [0.225, 0.325, 0.8]);
  assert.ok(!moved.ui.lightChoice, "a drag opens no chooser");
  const again = click(chosen, env, 225, 275);
  assert.equal(again.ui.selection.id, "candle");
  assert.deepEqual(again.ui.lightChoice.lights.map(c => c.id), ["torch", "candle"]);
  assert.equal(send(again, env, { type: "chooseLight", id: "torch" }).ui.selection.id, "torch");
  // Shift+click adds the chosen light to the selection
  const both = send(click(chosen, env, 225, 275, { shift: true }), env, { type: "chooseLight", id: "torch" });
  assert.deepEqual(plain(both.ui.selection), { kind: "group", refs: [{ kind: "light", index: 1, id: "candle" }, { kind: "light", index: 0, id: "torch" }] });
  // one light within reach: selected at once, no chooser
  const single = click(S, env, 800, 100);
  assert.deepEqual(single.ui.selection, { kind: "light", index: 2, id: "far" });
  assert.ok(!single.ui.lightChoice);
  assert.equal(Editor.panelModel(single).lightChoice, null);
  // a custom light names its distances; squares cut by the picture's edge count
  const edge = room(1000, 500, { squareSizePx: 50, offsetXPx: 20, offsetYPx: 0 });
  const custom = fresh(URL_START, { ...stored, lightIds: ["a", "b"], vision: { ...stored.vision, lights: [{ position: { x: 0.01, y: 0.99 }, brightFeet: 25, dimFeet: 50 }, { position: { x: 0.01, y: 0.99 }, brightFeet: 30, dimFeet: 60 }] } });
  assert.deepEqual(click(custom, edge, 10, 495).ui.lightChoice.lights.map(c => c.label), ["Light 1: custom 25/50 ft, column 1, row 10", "Light 2: lantern, column 1, row 10"]);
});

test("Delete does not remove a light when a wall click narrowly misses", () => {
  const env=room(1000,500);
  const stored={version:1,map:URL_START,doorIds:[],lightIds:["candle"],vision:{ambient:"bright",
    walls:[{a:{x:.1,y:.2},b:{x:.4,y:.2}}],doors:[],windows:[],
    lights:[{position:{x:.225,y:.25},brightFeet:5,dimFeet:10}]}};
  const S=fresh(URL_START,stored),D=key(S,env,"x");
  assert.equal(click(D,env,225,109).doc,D.doc,"nine pixels from wall, sixteen from light");
  assert.equal(click(S,env,225,110).ui.selection.id,"candle","Select still picks at fifteen pixels");
  assert.equal(vision(click(D,env,225,100)).walls.length,0);
  assert.equal(vision(click(D,env,225,125)).lights.length,0);
});

test("off-dot light drags retain the grab offset at half zoom", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0},{x:0,y:0,z:.5});
  const S=key(click(key(fresh(),env,"l"),env,225,125),env,"v");
  const pos=state=>vision(state).lights[0].position;
  const small=drag(S,env,[261,125],[269,125]);
  assert.equal(small.ui.selection.id,S.ui.selection.id);
  assert.equal(small.doc,S.doc,"four screen pixels do not cross the square boundary");
  const below=drag(S,env,[261,125],[267,125]);
  assert.equal(below.doc,S.doc,"under four screen pixels is only a click");
  assert.equal(click(S,env,261,125).doc,S.doc);
  const free=drag(S,env,[263,125],[271,125],{alt:true});
  near(px(env,pos(free))[0],233);near(px(env,pos(free))[1],125);
  assert.equal(free.doc.past.length,S.doc.past.length+1);
  assert.deepEqual(pos(send(free,env,{type:"undo"})),pos(S));
  const across=drag(S,env,[261,125],[291,125]);
  near(px(env,pos(across))[0],275);
  const dot=drag(S,env,[225,125],[275,125]);
  near(px(env,pos(dot))[0],275);
});

test("centred lights never snap to picture edges, including partial edge squares", () => {
  for(const mode of ["crossing","centre"]){
    const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
    let S=send(fresh(),env,{type:"outline"});
    S=send(key(S,env,"l"),env,{type:"snap",mode});
    for(const [x,y,ex,ey] of [[12,125,25,125],[990,490,975,475],[225,5,225,25],[1000,500,975,475],[0,0,25,25]]){
      S=click(S,env,x,y);
      const [ax,ay]=px(env,vision(S).lights.at(-1).position);near(ax,ex);near(ay,ey);
    }
    const check=require("../engine/vision-check").check({config:vision(S),grid:env.grid});
    assert.ok(!check.findings.some(f=>f.code==="light-on-wall"));
    const partial=room(980,480,{squareSizePx:50,offsetXPx:10,offsetYPx:15});
    let P=send(key(fresh(),partial,"l"),partial,{type:"snap",mode});
    P=click(P,partial,2,3);
    near(px(partial,vision(P).lights[0].position)[0],5);
    near(px(partial,vision(P).lights[0].position)[1],7.5);
    P=click(P,partial,980,480);
    near(px(partial,vision(P).lights[1].position)[0],970);
    near(px(partial,vision(P).lights[1].position)[1],472.5);
    P=drag(key(P,partial,"v"),partial,[970,472.5],[1,1]);
    near(px(partial,vision(P).lights[1].position)[0],5);
    near(px(partial,vision(P).lights[1].position)[1],7.5);
    const W=click(click(key(fresh(),env,"w"),env,12,125),env,990,490);
    assert.deepEqual(vision(W).walls,[{a:{x:0,y:.3},b:{x:1,y:1}}]);
  }
});

// ---------- drawing ----------
test("a chained wall outline snaps to the crossings of a calibrated grid", () => {
  const cal = { squareSizePx: 32.5, offsetXPx: 12.5, offsetYPx: 8.25 }, env = room(1000, 500, cal);
  const cross = (col, row) => [12.5 + 32.5 * col, 8.25 + 32.5 * row];
  let S = key(fresh(), env, "w");
  assert.equal(S.ui.tool, "wall");
  const corners = [cross(2, 2), cross(10, 2), cross(10, 8), cross(2, 8)];
  for (const [i, [x, y]] of [...corners, corners[0]].entries()) S = click(S, env, x + [9, -11, 7, -6, 10][i], y + [-8, 12, -5, 9, -9][i]);
  assert.equal(vision(S).walls.length, 4);
  vision(S).walls.forEach((w, i) => {
    const a = corners[i], b = corners[(i + 1) % 4];
    near(px(env, w.a)[0], a[0]); near(px(env, w.a)[1], a[1]); near(px(env, w.b)[0], b[0]); near(px(env, w.b)[1], b[1]);
  });
  assert.deepEqual(vision(S).walls[3].b, vision(S).walls[0].a, "the outline closes on its first corner exactly");
  // the chain goes on from the last corner until a double-click or Escape
  assert.deepEqual(S.ui.chain, vision(S).walls[3].b);
  const twice = send(click(S, env, ...corners[0]), env, { type: "dblclick" });
  assert.equal(twice.ui.chain, null);
  assert.equal(vision(twice).walls.length, 4, "the second press of a double-click adds nothing");
  S = key(S, env, "Escape");
  assert.equal(S.ui.chain, null);
  assert.equal(S.doc.past.length, 4);

  // the other snap choices: half squares, square centres, off, and Alt for a moment
  const one = (mode, x, y, mods) => { let T = send(send(fresh(), env, { type: "snap", mode }), env, { type: "tool", tool: "wall" }); T = click(T, env, x, y, mods); return px(env, T.ui.chain); };
  assert.deepEqual(one("half", 12.5 + 32.5 * 3.5 + 4, 8.25 + 32.5 * 2 - 5).map(n => +n.toFixed(6)), [126.25, 73.25]);
  assert.deepEqual(one("centre", 12.5 + 32.5 * 3 + 4, 8.25 + 32.5 * 2 + 3).map(n => +n.toFixed(6)), [126.25, 89.5]);
  assert.deepEqual(one("none", 301.5, 207.25), [301.5, 207.25]);
  assert.deepEqual(one("crossing", 301.5, 207.25, { alt: true }), [301.5, 207.25]);
});

test("doors and windows are one segment each; only walls chain", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = key(fresh(), env, "d");
  S = click(S, env, 100, 100); S = click(S, env, 150, 100);
  assert.equal(S.ui.chain, null);
  S = key(S, env, "n"); S = click(S, env, 200, 100); S = click(S, env, 300, 100);
  assert.equal(S.ui.chain, null);
  assert.deepEqual(plain(vision(S).doors), [{ a: { x: 0.1, y: 0.2 }, b: { x: 0.15, y: 0.2 }, state: "closed" }]);
  assert.deepEqual(plain(vision(S).windows), [{ a: { x: 0.2, y: 0.2 }, b: { x: 0.3, y: 0.2 } }]);
  assert.deepEqual(S.doc.current.doorIds, ["door-1"]);
});

test("drawn openings cut all collinear walls with exact endpoints and one undo", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const line=(a,b,extra={})=>({a:{x:a,y:.5},b:{x:b,y:.5},...extra});
  const walls=[line(.1,.9),line(.7,.2,{blocks:"right"}),line(.41,.44)];
  const existing={a:{x:.1,y:.1},b:{x:.15,y:.1},state:"closed",locked:true};
  const stored={version:1,map:URL_START,doorIds:["old-door"],lightIds:[],vision:{ambient:"bright",walls,doors:[existing],windows:[],lights:[]}};
  for(const [tool,kind] of [["d","doors"],["n","windows"]]){
    const base=fresh(URL_START,stored);
    let S=key(base,env,tool);
    S=click(S,env,400,250);S=click(S,env,450,250);
    const v=vision(S),gap=v[kind].at(-1);
    assert.deepEqual(gap,kind==="doors"?line(.4,.45,{state:"closed"}):line(.4,.45));
    assert.deepEqual(v.walls,[line(.1,.4),line(.45,.9),line(.7,.45,{blocks:"right"}),line(.4,.2,{blocks:"right"})]);
    assert.deepEqual(v.doors[0],existing);
    assert.equal(S.doc.current.doorIds[0],"old-door");
    assert.equal(S.doc.past.length,1);
    assert.equal(S.ui.chain,null);
    const opened=kind==="doors"?send(click(key(S,env,"v"),env,425,250),env,{type:"door"}):S;
    const a={x:.425,y:.3},b={x:.425,y:.7};
    assert.equal(Vision.lineOfSight(vision(opened),a,b),true);
    assert.equal(Vision.canMove(vision(opened),a,b),kind==="doors");
    const U=send(S,env,{type:"undo"});
    assert.deepEqual(U.doc.current,base.doc.current);
    assert.deepEqual(send(U,env,{type:"redo"}).doc.current,S.doc.current);
  }
});

test("drawn openings keep their endpoints and discard sub-quarter-square wall remnants", () => {
  const env=room(1000,500,{squareSizePx:20,offsetXPx:4.5,offsetYPx:4.5});
  const line=(a,b)=>({a:{x:a/1000,y:104.5/500},b:{x:b/1000,y:104.5/500}});
  const walls=[line(100,200),line(102,128)];
  for(const [tool,kind] of [["d","doors"],["n","windows"]]){
    const base=fresh(URL_START,{version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]}});
    let S=key(base,env,tool);
    // Alt avoids endpoint snapping so the intended short leftovers are exercised.
    S=click(S,env,104.5,104.5,{alt:true});S=click(S,env,124.5,104.5,{alt:true});
    const v=vision(S),gap=v[kind][0];
    assert.deepEqual({a:gap.a,b:gap.b},line(104.5,124.5));
    assert.deepEqual(v.walls,[line(124.5,200)]);
    assert.equal(S.doc.past.length,1);
    assert.deepEqual(send(S,env,{type:"undo"}).doc.current,base.doc.current);
  }
});

test("drawn openings refuse existing openings but do not cut crossing walls", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const wall={a:{x:.1,y:.5},b:{x:.9,y:.5}},opening={a:{x:.42,y:.5},b:{x:.44,y:.5}};
  for(const tool of ["d","n"])for(const existing of ["doors","windows"])for(const walls of [[],[wall]]){
    const v={ambient:"bright",walls,doors:[],windows:[],lights:[],[existing]:[existing==="doors"?{...opening,state:"open"}:opening]};
    const base=fresh(URL_START,{version:1,map:URL_START,vision:v,doorIds:existing==="doors"?["old"]:[],lightIds:[]});
    let S=key(base,env,tool);S=click(S,env,400,250);S=click(S,env,450,250);
    assert.equal(S.doc,base.doc);
    assert.equal(Editor.dirty(S),false);
    assert.equal(Editor.status(S).warning,"An existing door or window is in the way of this opening.");
  }
  for(const [tool,kind] of [["d","doors"],["n","windows"]]){
    const base=fresh(URL_START,{version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[wall],doors:[],windows:[],lights:[]}});
    let S=key(base,env,tool);S=click(S,env,400,200);S=click(S,env,400,300);
    assert.deepEqual(vision(S).walls,[wall]);
    assert.equal(vision(S)[kind].length,1);
    assert.equal(S.doc.past.length,1);
    let T=key(base,env,tool);T=click(T,env,400,350);T=click(T,env,450,350);
    assert.deepEqual(vision(T).walls,[wall]);
    assert.equal(vision(T)[kind].length,1);
  }
});

test("line tools snap to horizontal vertical and diagonal wall bodies at either zoom", () => {
  for(const z of [1,2]){
    const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0},{x:12,y:7,z});
    for(const [a,b,clickAt,expected] of [
      [[100,115],[900,115],[326,115+5/z],[326,115]],
      [[315,50],[315,450],[315+5/z,227],[315,227]],
      [[100,100],[500,300],[300-2/z,200+4/z],[300,200]]
    ]){
      // The diagonal case uses a point away from a grid crossing.
      if(a[1]===100){clickAt[0]+=20;clickAt[1]+=10;expected[0]+=20;expected[1]+=10;}
      const wall={a:{x:a[0]/1000,y:a[1]/500},b:{x:b[0]/1000,y:b[1]/500}};
      const base=fresh(URL_START,{version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[wall],doors:[],windows:[],lights:[]}});
      let S=click(key(base,env,"w"),env,800,400);
      const preview=send(S,env,{type:"move",...at(env,...clickAt)});
      near(preview.ui.hover.x*1000,expected[0]);near(preview.ui.hover.y*500,expected[1]);
      S=click(S,env,...clickAt);
      near(vision(S).walls[1].b.x*1000,expected[0]);near(vision(S).walls[1].b.y*500,expected[1]);
      assert.deepEqual(vision(S).walls[0],wall);
      assert.deepEqual(send(S,env,{type:"undo"}).doc.current,base.doc.current);
      assert.deepEqual(send(send(S,env,{type:"undo"}),env,{type:"redo"}).doc.current,S.doc.current);
    }
  }
});

test("grid and endpoint joins take priority; Off and Alt bypass wall-body snapping", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const walls=[{a:{x:.1,y:.23},b:{x:.9,y:.23}},{a:{x:.32,y:.23},b:{x:.32,y:.6}}];
  const base=fresh(URL_START,{version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]}});
  const W=key(base,env,"w");
  assert.deepEqual(click(W,env,324,117).ui.chain,walls[1].a);
  assert.deepEqual(click(W,env,300,106).ui.chain,{x:.3,y:.2});
  const off=click(send(W,env,{type:"snap",mode:"none"}),env,376,120);
  assert.deepEqual(off.ui.chain,{x:.376,y:.24});
  assert.deepEqual(click(W,env,376,120,{alt:true}).ui.chain,off.ui.chain);
  const L=click(key(base,env,"l"),env,376,120);
  assert.deepEqual(vision(L).lights[0].position,{x:.375,y:.25});
});

test("dragging a wall end joins another wall body but never its own body", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const walls=[{a:{x:.1,y:.23},b:{x:.9,y:.23}},{a:{x:.3,y:.6},b:{x:.3,y:.8}}];
  const base=fresh(URL_START,{version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]}});
  const T=drag(base,env,[300,300],[326,120]);
  near(vision(T).walls[1].a.x,.326);near(vision(T).walls[1].a.y,.23);
  assert.deepEqual(vision(T).walls[0],walls[0]);
  assert.equal(T.doc.past.length,1);
  const self=drag(base,env,[100,115],[326,120]);
  assert.deepEqual(vision(self).walls[0].a,{x:.35,y:.2});
  assert.deepEqual(vision(self).walls[1],walls[1]);
});

test("door and window ends snapped onto a wall body cut that wall", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const wall={a:{x:.1,y:.23},b:{x:.9,y:.23}};
  const base=fresh(URL_START,{version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[wall],doors:[],windows:[],lights:[]}});
  for(const [tool,kind] of [["d","doors"],["n","windows"]]){
    let S=key(base,env,tool);
    S=click(S,env,326,120);S=click(S,env,426,120);
    const gap=vision(S)[kind][0];
    near(gap.a.x,.326);near(gap.b.x,.426);
    near(gap.a.y,.23);near(gap.b.y,.23);
    assert.equal(vision(S).walls.length,2);
    const opened=kind==="doors"?send(click(key(S,env,"v"),env,376,115),env,{type:"door"}):S;
    assert.equal(Vision.lineOfSight(vision(opened),{x:.376,y:.1},{x:.376,y:.4}),true);
    assert.deepEqual(send(S,env,{type:"undo"}).doc.current,base.doc.current);
  }
});

test("endpoint snapping closes a corner exactly, within 8 screen pixels", () => {
  for (const z of [1, 2]) {
    const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, { x: 12, y: 7, z });
    let S = send(send(fresh(), env, { type: "snap", mode: "none" }), env, { type: "tool", tool: "wall" });
    S = click(S, env, 123.4, 77.7); S = click(S, env, 311.1, 82.3); S = click(S, env, 290.9, 240.2);
    const first = vision(S).walls[0].a;
    const closed = click(S, env, 123.4 + 5 / z, 77.7 - 5.5 / z); // 7.4 screen pixels away
    assert.deepEqual(closed.doc.current.vision.walls[2].b, first, "zoom " + z);
    const open = click(S, env, 123.4 + 7 / z, 77.7 - 7 / z); // 9.9 screen pixels away
    assert.notDeepEqual(open.doc.current.vision.walls[2].b, first, "zoom " + z);
    // endpoints win over the grid; Alt switches both off
    let T = send(closed, env, { type: "snap", mode: "crossing" });
    T = send(T, env, { type: "escape" });
    T = click(T, env, 400, 400); T = click(T, env, 125, 80);
    assert.deepEqual(vision(T).walls.at(-1).b, first);
    T = send(T, env, { type: "escape" });
    T = click(T, env, 600, 400); T = click(T, env, 125, 80, { alt: true });
    assert.deepEqual(px(env, vision(T).walls.at(-1).b).map(n => +n.toFixed(6)), [125, 80]);
  }
});

test("crossing mode places and drags lights at square centres, without changing other snapping", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 10, offsetYPx: 15 });
  const L = key(fresh(), env, "l");
  const S = click(L, env, 212, 117);
  assert.equal(S.ui.snapMode, "crossing");
  near(vision(S).lights[0].position.x, 0.235); near(vision(S).lights[0].position.y, 0.28);
  assert.equal(click(S, env, 214, 119), S, "both presses snap to the same centre");
  const moved = drag(key(S, env, "v"), env, [235, 140], [412, 217]);
  near(vision(moved).lights[0].position.x, 0.435); near(vision(moved).lights[0].position.y, 0.48);
  assert.deepEqual(vision(send(moved, env, { type: "undo" })).lights[0].position, vision(S).lights[0].position);
  const nudged = send(S, env, { type: "nudge", dx: 1, dy: 0 });
  near(px(env, vision(nudged).lights[0].position)[0], 285);
  for (const [mode, expected] of [["half", [210, 115]], ["centre", [235, 140]], ["none", [212, 117]]]) {
    const placed = click(send(L, env, { type: "snap", mode }), env, 212, 117);
    const [x, y] = px(env, vision(placed).lights[0].position);
    near(x, expected[0]); near(y, expected[1]);
  }
  const alt = click(L, env, 212, 117, { alt: true });
  near(px(env, vision(alt).lights[0].position)[0], 212);
  near(px(env, vision(alt).lights[0].position)[1], 117);
  const freeDrag = drag(key(S, env, "v"), env, [235, 140], [412, 217], { alt: true });
  near(px(env, vision(freeDrag).lights[0].position)[0], 412);
  near(px(env, vision(freeDrag).lights[0].position)[1], 217);
  let W = key(fresh(), env, "w");
  W = click(W, env, 212, 117); W = click(W, env, 412, 217);
  assert.deepEqual(plain(vision(W).walls), [{ a: { x: 0.21, y: 0.23 }, b: { x: 0.41, y: 0.43 } }]);
});

test("a light is placed with the entered radii and drawn as two circles in map scale", () => {
  const env = room(1000, 500, { squareSizePx: 40, offsetXPx: 0, offsetYPx: 0 }, { x: 0, y: 0, z: 0.5 });
  let S = key(fresh(), env, "l");
  assert.deepEqual([S.ui.brightFeet, S.ui.dimFeet], [20, 40]);
  S = send(S, env, { type: "snap", mode: "centre" });
  S = click(S, env, 215, 95);
  assert.deepEqual(plain(vision(S).lights), [{ position: { x: 0.22, y: 0.2 }, brightFeet: 20, dimFeet: 40 }]);
  S = send(S, env, { type: "radii", brightFeet: 30, dimFeet: 65 });
  S = click(S, env, 615, 295);
  assert.deepEqual(plain(vision(S).lights[1]), { position: { x: 0.62, y: 0.6 }, brightFeet: 30, dimFeet: 65 });
  assert.deepEqual(S.ui.selection, { kind: "light", index: 1, id: "light-2" });
  assert.equal(click(S, env, 618, 297), S, "the second press of a double-click does not stack a second light");
  // 5 ft per square: 30 ft is 6 squares of 40 pixels
  const shapes = Editor.drawList(S, env).filter(d => d.index === 1);
  assert.deepEqual(shapes.map(d => [d.role, d.cx, d.cy, d.r]), [["dim", 620, 300, 520], ["bright", 620, 300, 240], ["light", 620, 300, 12]]);
  // radii that make no sense are refused in words and change nothing
  const bad = send(S, env, { type: "radii", brightFeet: 50, dimFeet: 10 });
  assert.equal(bad.ui.message, "Dim light must reach at least as far as bright light.");
  assert.deepEqual([bad.ui.brightFeet, bad.ui.dimFeet], [30, 65]);
  assert.match(send(S, env, { type: "radii", brightFeet: NaN, dimFeet: 10 }).ui.message, /Bright light/);
  // the selected light's own two fields
  const changed = send(S, env, { type: "lightRadii", brightFeet: 10, dimFeet: 15 });
  assert.deepEqual(plain(vision(changed).lights.at(-1)), { position: { x: 0.62, y: 0.6 }, brightFeet: 10, dimFeet: 15 });
  assert.equal(vision(changed).lights.length, 2);
  assert.equal(changed.doc.past.length, S.doc.past.length + 1, "one undo step");
  assert.equal(Editor.panelModel(changed).selection.light.dimFeet, 15);
});

test("the panel derives light kinds from the existing distances, for the tool and selected light", () => {
  const env = room(1000, 500), kinds = [["candle", 5, 10], ["lamp", 15, 45], ["torch", 20, 40], ["lantern", 30, 60], ["custom", 10, 25]];
  let S = key(fresh(), env, "l");
  assert.equal(Editor.panelModel(S).lightKind, "torch");
  S = click(S, env, 200, 200);
  for (const [kind, brightFeet, dimFeet] of kinds) {
    const before = S.doc;
    S = send(S, env, { type: "radii", brightFeet, dimFeet });
    assert.equal(S.doc, before);
    assert.equal(Editor.panelModel(S).lightKind, kind);
    S = send(S, env, { type: "lightRadii", brightFeet, dimFeet });
    assert.deepEqual(Editor.panelModel(S).selection.light, { brightFeet, dimFeet, kind });
    assert.equal(S.doc.past.length, before.past.length + 1);
    assert.deepEqual(Object.keys(vision(S).lights[0]).sort(), ["brightFeet", "dimFeet", "position"]);
    const undone = send(S, env, { type: "undo" });
    assert.deepEqual(vision(undone).lights, before.current.vision.lights);
  }
  const loaded = fresh(URL_START, Core.toEnvelope(S.doc));
  const selected = click(loaded, env, ...px(env, vision(loaded).lights[0].position));
  assert.equal(Editor.panelModel(selected).lightKind, "torch");
  assert.equal(Editor.panelModel(selected).selection.light.kind, "custom");
});

test("undo and redo retain the selected light across a radius replacement even when its index changes", () => {
  const env = room(1000, 500);
  let S = key(fresh(), env, "l");
  S = click(S, env, 200, 200); S = click(S, env, 600, 300);
  S = click(key(S, env, "v"), env, ...px(env, vision(S).lights[0].position));
  const original = S.ui.selection;
  S = send(S, env, { type: "lightRadii", brightFeet: 5, dimFeet: 10 });
  const changed = S.ui.selection;
  assert.notEqual(changed.id, original.id);
  assert.equal(changed.index, 1);
  S = send(S, env, { type: "undo" });
  assert.deepEqual(S.ui.selection, original);
  assert.equal(Editor.panelModel(S).selection.light.kind, "torch");
  assert.deepEqual([S.ui.chain, S.ui.drag, S.ui.grab], [null, null, null]);
  S = send(S, env, { type: "redo" });
  assert.deepEqual(S.ui.selection, changed);
  assert.equal(Editor.panelModel(S).selection.light.kind, "candle");
});
test("history retains stable door IDs and unchanged indexed walls, but clears a removed selection", () => {
  const env = room(1000, 500);
  let S = key(fresh(), env, "d");
  S = click(S, env, 200, 200); S = click(S, env, 300, 200);
  S = click(key(S, env, "v"), env, 250, 200);
  const door = S.ui.selection;
  S = send(S, env, { type: "doorFlag", flag: "locked", value: true });
  S = send(S, env, { type: "undo" });
  assert.deepEqual(S.ui.selection, door);
  assert.equal(Editor.panelModel(S).selection.door.locked, false);
  S = send(S, env, { type: "redo" });
  assert.deepEqual(S.ui.selection, door);
  assert.equal(Editor.panelModel(S).selection.door.locked, true);
  S = send(send(S, env, { type: "undo" }), env, { type: "undo" });
  assert.equal(S.ui.selection, null);
  let L = click(key(fresh(), env, "l"), env, 400, 200);
  assert.equal(send(L, env, { type: "undo" }).ui.selection, null);
  let W = key(fresh(), env, "w");
  W = click(W, env, 100, 100); W = click(W, env, 300, 100);
  W = click(key(W, env, "v"), env, 200, 100);
  W = send(W, env, { type: "oneWay", value: true });
  W = send(W, env, { type: "undo" });
  assert.deepEqual(W.ui.selection, { kind: "wall", index: 0 });
  assert.equal(Editor.panelModel(W).selection.wall.oneWay, false);
});
test("undo of an index-shifting delete never selects a different wall or window", () => {
  const env = room(1000, 500);
  for (const kind of ["wall", "window"]) {
    const segments = [{ a: { x: 0.1, y: 0.2 }, b: { x: 0.3, y: 0.2 } }, { a: { x: 0.5, y: 0.6 }, b: { x: 0.7, y: 0.6 } }];
    let S = fresh(URL_START, { version: 1, map: URL_START, doorIds: [], lightIds: [], vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [], [kind + "s"]: segments } });
    S = click(S, env, 200, 100);
    S = send(S, env, { type: "delete" });
    S = click(S, env, 600, 300);
    assert.deepEqual(S.ui.selection, { kind, index: 0 });
    S = send(S, env, { type: "undo" });
    assert.equal(S.ui.selection, null);
    assert.deepEqual(vision(S)[kind + "s"], segments);
  }
});
test("undo of a move keeps a stable light ID but clears an indexed wall whose endpoints moved", () => {
  const env = room(1000, 500);
  let L = click(key(fresh(), env, "l"), env, 400, 200);
  const light = L.ui.selection;
  L = send(L, env, { type: "nudge", dx: 1, dy: 0 });
  L = send(L, env, { type: "undo" });
  assert.deepEqual(L.ui.selection, light);
  let W = key(fresh(), env, "w");
  W = click(W, env, 100, 100); W = click(W, env, 300, 100);
  W = click(key(W, env, "v"), env, 200, 100);
  W = send(W, env, { type: "nudge", dx: 0, dy: 1 });
  assert.equal(send(W, env, { type: "undo" }).ui.selection, null);
});
test("select, then drag an endpoint, a whole segment or a light: each drag is one undo step", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, { x: 40, y: 10, z: 1.5 });
  let S = key(fresh(), env, "w");
  S = click(S, env, 100, 100); S = click(S, env, 300, 100); S = click(S, env, 300, 300);
  S = key(S, env, "Escape"); S = key(S, env, "l"); S = click(S, env, 500, 250);
  S = key(S, env, "v");
  const steps = S.doc.past.length;

  // a click selects without changing anything
  const picked = click(S, env, 200, 102);
  assert.deepEqual(picked.ui.selection, { kind: "wall", index: 0 });
  assert.equal(picked.doc, S.doc);
  assert.equal(click(picked, env, 800, 400).ui.selection, null, "a click on nothing lets go");

  // an endpoint
  let T = drag(S, env, [100, 100], [148, 203]);
  assert.deepEqual(plain(vision(T).walls[0]), { a: { x: 0.15, y: 0.4 }, b: { x: 0.3, y: 0.2 } });
  assert.equal(T.doc.past.length, steps + 1);
  assert.equal(T.ui.drag, null);
  // the shared corner: the nearer of two equal endpoints is taken, the other wall stays
  assert.deepEqual(plain(vision(T).walls[1]), { a: { x: 0.3, y: 0.2 }, b: { x: 0.3, y: 0.6 } });

  // a whole segment, by its middle: both ends move by the same whole squares
  T = drag(S, env, [300, 200], [352, 251]);
  assert.deepEqual(vision(T).walls[1].a.x, vision(T).walls[1].b.x);
  near(px(env, vision(T).walls[1].a)[0], 350); near(px(env, vision(T).walls[1].a)[1], 150);
  near(px(env, vision(T).walls[1].b)[0], 350); near(px(env, vision(T).walls[1].b)[1], 350);
  assert.equal(T.doc.past.length, steps + 1);
  // it cannot be pushed out of the picture
  T = drag(S, env, [300, 200], [300, 900], { alt: true });
  near(vision(T).walls[1].b.y, 1); near(vision(T).walls[1].a.y, 0.6);

  // a light
  T = send(S, env, { type: "snap", mode: "centre" });
  T = drag(T, env, [525, 275], [621, 131]);
  assert.deepEqual(plain(vision(T).lights[0].position), { x: 0.625, y: 0.25 });
  assert.deepEqual(T.ui.selection, { kind: "light", index: 0, id: "light-1" });
  assert.equal(T.doc.past.length, steps + 1);
  assert.deepEqual(plain(vision(send(T, env, { type: "undo" })).lights[0].position), { x: 0.525, y: 0.55 });

  // a press that barely moves is a click, not a drag
  const still = send(send(send(S, env, { type: "down", ...at(env, 300, 200) }), env, { type: "move", clientX: at(env, 300, 200).clientX + 2, clientY: at(env, 300, 200).clientY + 1 }), env, { type: "up", ...at(env, 300, 200) });
  assert.equal(still.doc, S.doc);

  // arrow keys move the selection one square, half a square, or one pixel with Alt
  T = key(click(S, env, 300, 200), env, "ArrowRight");
  near(px(env, vision(T).walls[1].a)[0], 350);
  T = key(send(T, env, { type: "snap", mode: "half" }), env, "ArrowUp");
  near(px(env, vision(T).walls[1].a)[1], 75);
  T = key(T, env, "ArrowLeft", { alt: true });
  near(px(env, vision(T).walls[1].a)[0], 349);
});

test("opening cuts every overlapping wall and removes walls wholly in its span", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const wall=(a,b,extra={})=>({a:{x:a,y:.5},b:{x:b,y:.5},...extra});
  const walls=[wall(.1,.9),wall(.7,.2,{blocks:"right"}),wall(.41,.44),wall(.1,.2,{blocks:"left"})];
  const stored={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]}};
  const above={x:.425,y:.3},below={x:.425,y:.7};
  for(const type of ["split","splitWindow"]){
    const S=click(fresh(URL_START,stored),env,425,250);
    const cut=send(S,env,{type}),v=vision(cut);
    assert.equal(cut.doc.past.length,S.doc.past.length+1);
    assert.equal(v.walls.length,5);
    assert.ok(!v.walls.some(w=>w.a.x===.41&&w.b.x===.44));
    assert.deepEqual(v.walls.filter(w=>w.blocks==="right"),[wall(.7,.45,{blocks:"right"}),wall(.4,.2,{blocks:"right"})]);
    assert.ok(v.walls.some(w=>w.blocks==="left"));
    const opened=type==="split"?send(cut,env,{type:"door"}):cut;
    assert.equal(Vision.lineOfSight(vision(opened),above,below),true);
    assert.equal(Vision.canMove(vision(opened),above,below),type==="split");
    assert.equal(Vision.lineOfSight(vision(opened),{x:.6,y:.3},{x:.6,y:.7}),false);
    const U=send(cut,env,{type:"undo"});
    assert.deepEqual(U.doc.current,S.doc.current);
    assert.deepEqual(send(U,env,{type:"redo"}).doc.current,cut.doc.current);
  }
});

test("opening width is an editor preference shared by both buttons, not the document", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const wall=(a,b)=>({a:{x:a/1000,y:.5},b:{x:b/1000,y:.5}});
  const stored={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[wall(100,900),wall(200,800)],doors:[],windows:[],lights:[]}};
  const base=click(fresh(URL_START,stored),env,500,250);
  assert.equal(Editor.panelModel(base).openingSquares,1);
  for(const type of ["split","splitWindow"])for(const squares of [0.5,1,2,3]){
    const S=send(base,env,{type:"openingWidth",squares});
    assert.equal(S.doc,base.doc);
    assert.equal(Editor.dirty(S),false);
    assert.equal(Editor.panelModel(S).openingSquares,squares);
    const T=send(S,env,{type}),v=vision(T),gap=(type==="split"?v.doors:v.windows)[0];
    near((gap.b.x-gap.a.x)*1000,squares*50);
    assert.equal(v.walls.length,4);
    assert.equal(T.doc.past.length,1);
    const U=send(T,env,{type:"undo"});
    assert.deepEqual(U.doc.current,base.doc.current);
    assert.equal(U.ui.openingSquares,squares);
    assert.deepEqual(send(U,env,{type:"redo"}).doc.current,T.doc.current);
    assert.equal(Object.hasOwn(T.doc.current,"openingSquares"),false);
  }
  for(const squares of [0,-1,4,NaN,"2"])assert.equal(send(base,env,{type:"openingWidth",squares}).ui.openingSquares,1);
});

test("wide openings retain the quarter-square threshold and consume short walls", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const wall=(a,b)=>({a:{x:a/1000,y:.5},b:{x:b/1000,y:.5}});
  for(const type of ["split","splitWindow"])for(const [end,expectedEnd] of [[110,110],[260,260],[270,250]]){
    const stored={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[wall(100,end)],doors:[],windows:[],lights:[]}};
    let S=click(fresh(URL_START,stored),env,105,250);
    S=send(S,env,{type:"openingWidth",squares:3});
    const v=vision(send(S,env,{type})),gap=(type==="split"?v.doors:v.windows)[0];
    near(gap.a.x*1000,100);near(gap.b.x*1000,expectedEnd);
    assert.equal(v.walls.length,end===270?1:0);
  }
});

test("an existing door or window in a cut span refuses the whole edit", () => {
  const env=room(1000,500),wall={a:{x:.1,y:.5},b:{x:.9,y:.5}},opening={a:{x:.42,y:.5},b:{x:.44,y:.5}};
  for(const type of ["split","splitWindow"])for(const existing of ["doors","windows"]){
    const v={ambient:"bright",walls:[wall],doors:[],windows:[],lights:[],[existing]:[existing==="doors"?{...opening,state:"closed",locked:true}:opening]};
    const S=click(fresh(URL_START,{version:1,map:URL_START,vision:v,doorIds:existing==="doors"?["existing"]:[],lightIds:[]}),env,410,250);
    const cut=send(S,env,{type});
    assert.equal(cut.doc,S.doc);
    assert.equal(Editor.dirty(cut),false);
    assert.equal(Editor.status(cut).warning,"An existing door or window is in the way of this opening.");
  }
});

test("opening widens to absorb short remnants on an offset grid and overlapping walls", () => {
  const env=room(1000,500,{squareSizePx:20,offsetXPx:4.5,offsetYPx:4.5});
  const wall=(a,b)=>({a:{x:a/1000,y:104.5/500},b:{x:b/1000,y:104.5/500}});
  const walls=[wall(100,200),wall(102,128),wall(127,145)];
  const stored={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]}};
  for(const type of ["split","splitWindow"]){
    const S=click(fresh(URL_START,stored),env,114.5,104.5);
    const cut=send(S,env,{type}),v=vision(cut),gap=(type==="split"?v.doors:v.windows)[0];
    near(gap.a.x*1000,100);near(gap.b.x*1000,128);
    assert.equal(cut.doc.past.length,1);
    for(const w of v.walls)assert.ok(Math.hypot((w.a.x-w.b.x)*1000,(w.a.y-w.b.y)*500)>=5-1e-9);
    const result=require("../engine/vision-check").check({config:v,grid:env.grid});
    assert.ok(!result.findings.some(f=>f.code==="short"));
  }
});

test("a corner drag snapped back to its start does not change history or saved state", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const stored={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[{a:{x:.1,y:.2},b:{x:.4,y:.2}}],doors:[],windows:[],lights:[]}};
  const S=fresh(URL_START,stored);
  const still=drag(S,env,[100,100],[105,100]);
  assert.equal(still.doc,S.doc);assert.equal(Editor.dirty(still),false);
  let T=send(S,env,{type:"down",...at(env,100,100)});
  T=send(T,env,{type:"move",...at(env,150,100)});
  assert.equal(T.doc.past.length,1);
  T=send(T,env,{type:"move",...at(env,103,100)});
  T=send(T,env,{type:"up",...at(env,103,100)});
  assert.equal(T.doc,S.doc);assert.equal(Editor.dirty(T),false);
});

test("split into a door: wall, door, wall, and the door blocks sight closed but not open", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = key(fresh(), env, "w");
  S = click(S, env, 100, 250); S = click(S, env, 900, 250);
  S = key(S, env, "Escape"); S = key(S, env, "v");
  S = click(S, env, 431, 252);
  assert.equal(Editor.panelModel(S).selection.canSplit, true);
  const before = S.doc;
  S = send(S, env, { type: "split" });
  const v = vision(S);
  assert.equal(v.walls.length, 2);
  assert.deepEqual(plain([v.walls[0].a, v.walls[1].b]), [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }]);
  assert.equal(v.doors.length, 1);
  near(px(env, v.doors[0].a)[0], 400); near(px(env, v.doors[0].b)[0], 450); // one square wide, on the square that was clicked
  assert.equal(v.doors[0].a.y, 0.5); assert.equal(v.doors[0].state, "closed");
  assert.deepEqual(v.doors[0].a, v.walls[0].b); assert.deepEqual(v.doors[0].b, v.walls[1].a);
  assert.deepEqual(S.ui.selection, { kind: "door", index: 0, id: S.doc.current.doorIds[0] });

  const above = { x: 0.425, y: 0.3 }, below = { x: 0.425, y: 0.7 };
  assert.equal(Vision.lineOfSight(plain(v), above, below), false, "closed door");
  assert.equal(Vision.lineOfSight(plain(v), { x: 0.2, y: 0.3 }, { x: 0.2, y: 0.7 }), false, "the wall beside it");
  assert.equal(Editor.panelModel(S).selection.door.label, "Open this door");
  const opened = send(S, env, { type: "door" });
  assert.equal(vision(opened).doors[0].state, "open");
  assert.equal(Vision.lineOfSight(plain(vision(opened)), above, below), true, "open door");
  assert.equal(Vision.lineOfSight(plain(vision(opened)), { x: 0.2, y: 0.3 }, { x: 0.2, y: 0.7 }), false);
  assert.equal(Editor.panelModel(opened).selection.door.label, "Close this door");
  assert.equal(vision(send(opened, env, { type: "door" })).doors[0].state, "closed");

  // the whole split is one undo step
  assert.equal(S.doc.past.length, before.past.length + 1);
  assert.deepEqual(plain(vision(send(S, env, { type: "undo" })).walls), [{ a: { x: 0.1, y: 0.5 }, b: { x: 0.9, y: 0.5 } }]);

  // at the end of a wall the door sits against the corner; a wall no longer than a door becomes the door
  let T = key(fresh(), env, "w");
  T = click(T, env, 100, 100); T = click(T, env, 300, 100); T = key(T, env, "Escape"); T = key(T, env, "v");
  T = send(click(T, env, 290, 100), env, { type: "split" });
  assert.equal(vision(T).walls.length, 1); assert.equal(vision(T).doors.length, 1);
  near(px(env, vision(T).walls[0].b)[0], 250); near(px(env, vision(T).doors[0].a)[0], 250);
  assert.deepEqual(plain(vision(T).doors[0].b), { x: 0.3, y: 0.2 });
  assert.deepEqual(vision(T).doors[0].a, vision(T).walls[0].b);
  T = key(fresh(), env, "w");
  T = click(T, env, 100, 100); T = click(T, env, 150, 100); T = key(T, env, "Escape"); T = key(T, env, "v");
  T = send(click(T, env, 120, 100), env, { type: "split" });
  assert.equal(vision(T).walls.length, 0); assert.equal(vision(T).doors.length, 1);
  // a slanted wall, snapping off: still one square wide, centred on the click
  T = send(key(fresh(), env, "w"), env, { type: "snap", mode: "none" });
  T = click(T, env, 100, 100); T = click(T, env, 500, 400); T = key(T, env, "Escape"); T = key(T, env, "v");
  T = send(click(T, env, 300, 250), env, { type: "split" });
  const d = vision(T).doors[0], [x1, y1] = px(env, d.a), [x2, y2] = px(env, d.b);
  near(Math.hypot(x2 - x1, y2 - y1), 50); near((x1 + x2) / 2, 300); near((y1 + y2) / 2, 250);
  assert.equal(vision(T).walls.length, 2);
});

test("split into a window: wall, window, wall, and sight passes through the window", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = key(fresh(), env, "w");
  S = click(S, env, 100, 250); S = click(S, env, 900, 250);
  S = key(S, env, "Escape"); S = key(S, env, "v");
  S = click(S, env, 431, 252);
  assert.equal(Editor.panelModel(S).selection.canSplitWindow, true);
  const before = S.doc;
  S = send(S, env, { type: "splitWindow" });
  const v = vision(S);
  assert.equal(v.walls.length, 2);
  assert.deepEqual(plain([v.walls[0].a, v.walls[1].b]), [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }]);
  assert.equal(v.windows.length, 1);
  near(px(env, v.windows[0].a)[0], 400); near(px(env, v.windows[0].b)[0], 450); // one square wide, on the square that was clicked
  assert.equal(v.windows[0].a.y, 0.5); assert.equal(v.windows[0].state, undefined);
  assert.deepEqual(v.windows[0].a, v.walls[0].b); assert.deepEqual(v.windows[0].b, v.walls[1].a);
  assert.deepEqual(S.ui.selection, { kind: "window", index: 0 });

  const above = { x: 0.425, y: 0.3 }, below = { x: 0.425, y: 0.7 };
  assert.equal(Vision.lineOfSight(plain(before.current.vision), above, below), false, "the original wall");
  assert.equal(Vision.lineOfSight(plain(v), above, below), true, "the window");
  assert.equal(Vision.lineOfSight(plain(v), { x: 0.2, y: 0.3 }, { x: 0.2, y: 0.7 }), false, "the wall beside it");
  assert.equal(Editor.panelModel(S).selection.door, null);
  assert.equal(v.doors.length, 0);

  // the whole split is one undo step
  assert.equal(S.doc.past.length, before.past.length + 1);
  assert.deepEqual(plain(vision(send(S, env, { type: "undo" })).walls), [{ a: { x: 0.1, y: 0.5 }, b: { x: 0.9, y: 0.5 } }]);

  const undone = send(S, env, { type: "undo" });
  assert.equal(vision(undone).windows.length, 0);
  assert.deepEqual(plain(vision(send(undone, env, { type: "redo" }))), plain(v));

  // at the end of a wall the window sits against the corner; a short wall becomes the window
  let T = key(fresh(), env, "w");
  T = click(T, env, 100, 100); T = click(T, env, 300, 100); T = key(T, env, "Escape"); T = key(T, env, "v");
  T = send(click(T, env, 290, 100), env, { type: "splitWindow" });
  assert.equal(vision(T).walls.length, 1); assert.equal(vision(T).windows.length, 1);
  near(px(env, vision(T).walls[0].b)[0], 250); near(px(env, vision(T).windows[0].a)[0], 250);
  assert.deepEqual(plain(vision(T).windows[0].b), { x: 0.3, y: 0.2 });
  assert.deepEqual(vision(T).windows[0].a, vision(T).walls[0].b);
  T = key(fresh(), env, "w");
  T = click(T, env, 100, 100); T = click(T, env, 150, 100); T = key(T, env, "Escape"); T = key(T, env, "v");
  T = send(click(T, env, 120, 100), env, { type: "splitWindow" });
  assert.equal(vision(T).walls.length, 0); assert.equal(vision(T).windows.length, 1);
  // a slanted wall, snapping off: still one square wide, centred on the click
  T = send(key(fresh(), env, "w"), env, { type: "snap", mode: "none" });
  T = click(T, env, 100, 100); T = click(T, env, 500, 400); T = key(T, env, "Escape"); T = key(T, env, "v");
  T = send(click(T, env, 300, 250), env, { type: "splitWindow" });
  const d = vision(T).windows[0], [x1, y1] = px(env, d.a), [x2, y2] = px(env, d.b);
  near(Math.hypot(x2 - x1, y2 - y1), 50); near((x1 + x2) / 2, 300); near((y1 + y2) / 2, 250);
  assert.equal(vision(T).walls.length, 2);
});

test("convert kinds, delete, and undo and redo through the editor's state", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = key(fresh(), env, "w");
  S = click(S, env, 100, 100); S = click(S, env, 300, 100); S = click(S, env, 300, 300);
  S = key(S, env, "Escape"); S = key(S, env, "v");
  S = click(S, env, 200, 100);
  assert.deepEqual(Editor.panelModel(S).selection.convert, ["door", "window"]);
  S = send(S, env, { type: "convert", kind: "door" });
  assert.deepEqual([vision(S).walls.length, vision(S).doors.length, vision(S).windows.length], [1, 1, 0]);
  assert.deepEqual(S.ui.selection, { kind: "door", index: 0, id: "door-1" });
  assert.deepEqual(Editor.panelModel(S).selection.convert, ["wall", "window"]);
  S = send(S, env, { type: "convert", kind: "window" });
  assert.deepEqual([vision(S).walls.length, vision(S).doors.length, vision(S).windows.length], [1, 0, 1]);
  assert.deepEqual(S.doc.current.doorIds, []);
  S = send(S, env, { type: "convert", kind: "wall" });
  assert.deepEqual([vision(S).walls.length, vision(S).doors.length, vision(S).windows.length], [2, 0, 0]);
  assert.deepEqual(S.ui.selection, { kind: "wall", index: 1 });
  assert.equal(send(S, env, { type: "convert", kind: "wall" }), S, "already a wall: nothing happens");

  // delete: the key on the selection, and the Delete tool on whatever is clicked
  let T = key(S, env, "Delete");
  assert.equal(vision(T).walls.length, 1); assert.equal(T.ui.selection, null);
  T = key(T, env, "x");
  T = click(T, env, 300, 200);
  assert.equal(vision(T).walls.length, 0);
  assert.equal(click(T, env, 700, 400), T, "the Delete tool on nothing");

  // undo and redo walk the same steps; a new edit after an undo drops the redo
  let U = T; const seen = [];
  while (Editor.panelModel(U).canUndo) { U = key(U, env, "z", { ctrl: true }); seen.push(vision(U).walls.length + vision(U).doors.length + vision(U).windows.length); }
  assert.deepEqual(seen, [1, 2, 2, 2, 2, 1, 0]);
  assert.equal(Editor.dirty(U), false, "undone back to the start: nothing unsaved");
  assert.equal(key(U, env, "z", { ctrl: true }).doc, U.doc);
  U = key(key(U, env, "y", { ctrl: true }), env, "Z", { ctrl: true, shift: true });
  assert.equal(vision(U).walls.length, 2);
  assert.equal(Editor.panelModel(U).canRedo, true);
  U = click(send(U, env, { type: "tool", tool: "light" }), env, 500, 250);
  assert.equal(Editor.panelModel(U).canRedo, false);
  assert.equal(Editor.dirty(U), true);
});

test("the keyboard: one shortcut per tool, and nothing odd for other keys", () => {
  const tools = { v: "select", w: "wall", r: "room", d: "door", n: "window", l: "light", a: "area", x: "delete", o: "opening" };
  for (const [k, tool] of Object.entries(tools)) {
    assert.deepEqual(Editor.keyEvent(k), { type: "tool", tool });
    assert.deepEqual(Editor.keyEvent(k.toUpperCase()), { type: "tool", tool });
    assert.equal(Editor.keyEvent(k, { alt: true }), null);
  }
  assert.deepEqual(Editor.keyEvent("z", { ctrl: true }), { type: "undo" });
  assert.deepEqual(Editor.keyEvent("y", { ctrl: true }), { type: "redo" });
  assert.deepEqual(Editor.keyEvent("s", { ctrl: true }), null);
  assert.deepEqual(Editor.keyEvent("Backspace"), { type: "delete" });
  assert.deepEqual(Editor.keyEvent("Enter"), { type: "finishArea" });
  for (const k of ["q", "constructor", "toString", "Tab", "F5"]) assert.equal(Editor.keyEvent(k), null, k);
  // every shortcut is written in its button's label
  const html = read("client/index.html");
  for (const [k, tool] of Object.entries(tools)) assert.match(html, new RegExp('data-tool="' + tool + '"[^>]*>[^<]*\\(' + k.toUpperCase() + "\\)<"));
  assert.match(html, /id="mapEditorUndo">Undo \(Ctrl\+Z\)</); assert.match(html, /id="mapEditorRedo">Redo \(Ctrl\+Y\)</);
});

// ---------- whole rooms ----------
const box = (x1, y1, x2, y2) => [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].map(([ax, ay, bx, by]) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } }));
const previews = (S, env) => Editor.drawList(S, env).filter(d => d.role === "preview");

test("the Room tool: press at one corner, drag to the other, and four walls are one undo step", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = key(fresh(), env, "r");
  assert.equal(S.ui.tool, "room");
  assert.equal(Editor.panelModel(S).tool, "room");
  assert.equal(Editor.panelModel(S).hint, "Press at one corner of the room and drag to the opposite corner.");
  // the press snaps like the Wall tool; a dashed box in the wall colour follows the pointer
  S = send(S, env, { type: "down", ...at(env, 98, 103) });
  assert.deepEqual(plain(S.ui.chain), { x: 0.1, y: 0.2 });
  assert.equal(Editor.panelModel(S).hint, "Let go, or click, at the opposite corner. Press Escape to cancel.");
  assert.deepEqual(previews(S, env), []);
  S = send(S, env, { type: "move", ...at(env, 204, 161) });
  S = send(S, env, { type: "move", ...at(env, 303, 248) });
  const shown = previews(S, env);
  assert.deepEqual(shown.map(d => [d.x1, d.y1, d.x2, d.y2]), [[100, 100, 300, 100], [300, 100, 300, 250], [300, 250, 100, 250], [100, 250, 100, 100]]);
  for (const d of shown) assert.deepEqual([d.shape, d.stroke, d.dash, d.width], ["line", Editor.COLOURS.wall, "6 6", 2]);
  assert.equal((Editor.svgMarkup(shown).match(/stroke-dasharray="6 6"/g) || []).length, 4);
  assert.equal(vision(S).walls.length, 0, "nothing is added before the pointer is let go");
  // a box that is still flat shows as one dashed line
  assert.equal(previews(send(S, env, { type: "move", ...at(env, 303, 99) }), env).length, 1);
  S = send(S, env, { type: "up", ...at(env, 303, 248) });
  assert.deepEqual(plain(vision(S).walls), box(0.1, 0.2, 0.3, 0.5));
  assert.deepEqual([S.doc.past.length, S.ui.chain, S.ui.tool, S.ui.message], [1, null, "room", ""]);
  assert.deepEqual(previews(S, env), []);
  assert.match(Editor.status(S).text, /^4 walls, 0 doors, 0 windows, 0 lights, 0 areas · .* · unsaved changes$/);
  // one Undo takes the whole room away, one Redo brings it back
  S = key(S, env, "z", { ctrl: true });
  assert.equal(vision(S).walls.length, 0); assert.equal(Editor.dirty(S), false);
  S = key(S, env, "y", { ctrl: true });
  assert.deepEqual(plain(vision(S).walls), box(0.1, 0.2, 0.3, 0.5));
  // dragged up and to the left gives the same room
  let T = drag(key(fresh(), env, "r"), env, [300, 250], [100, 100]);
  assert.deepEqual(plain(vision(T).walls), box(0.1, 0.2, 0.3, 0.5));
  // the saved document is one the server takes
  const sent = Core.toEnvelope(S.doc, URL_START);
  assert.deepEqual(MapConfiguration.validateEnvelope(sent, URL_START), Object.fromEntries(Object.entries(sent).filter(([k,v])=>k!=="terrain"||v.length)));
});

test("the Room tool: click one corner, then click the other", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, { x: 40, y: 20, z: 2, stage: { left: 10, top: 5 } });
  let S = click(key(fresh(), env, "r"), env, 402, 197);
  assert.deepEqual(plain(S.ui.chain), { x: 0.4, y: 0.4 }, "let go where it was pressed: the box waits");
  assert.equal(vision(S).walls.length, 0);
  S = send(S, env, { type: "move", ...at(env, 600, 350) });
  assert.equal(previews(S, env).length, 4);
  S = send(S, env, { type: "down", ...at(env, 601, 352) });
  assert.equal(vision(S).walls.length, 0);
  S = send(S, env, { type: "up", ...at(env, 601, 352) });
  assert.deepEqual(plain(vision(S).walls), box(0.4, 0.4, 0.6, 0.7));
  assert.deepEqual([S.doc.past.length, S.ui.chain], [1, null]);
  // a second click on the first corner still waits; a double-click there gives the box up
  let T = click(click(key(fresh(), env, "r"), env, 400, 200), env, 401, 201);
  assert.deepEqual(plain(T.ui.chain), { x: 0.4, y: 0.4 });
  T = send(T, env, { type: "dblclick" });
  assert.deepEqual([T.ui.chain, vision(T).walls.length, T.doc.past.length], [null, 0, 0]);
});

test("the Room tool snaps like the Wall tool: grid, half squares, wall ends, and Alt for none", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = send(key(fresh(), env, "r"), env, { type: "snap", mode: "half" });
  S = drag(S, env, [123, 77], [228, 174]);
  assert.deepEqual(plain(vision(S).walls), box(0.125, 0.15, 0.225, 0.35));
  // a wall drawn off the grid: a corner pressed within 8 screen pixels of its end joins it
  let J = send(key(fresh(), env, "w"), env, { type: "snap", mode: "none" });
  J = click(J, env, 113, 137); J = click(J, env, 113, 31); J = key(J, env, "r");
  J = drag(J, env, [117, 141], [371, 262]);
  assert.deepEqual(plain(vision(J).walls.slice(1)), box(0.113, 0.274, 0.371, 0.524));
  // snapping to the grid still joins the wall end, and the far corner lands on a crossing
  let G = send(key(J, env, "z", { ctrl: true }), env, { type: "snap", mode: "crossing" });
  G = drag(G, env, [117, 141], [371, 262]);
  assert.deepEqual(plain(vision(G).walls.slice(1)), box(0.113, 0.274, 0.35, 0.5));
  // Alt: exactly where the pointer is
  let A = drag(key(fresh(), env, "r"), env, [117, 141], [371, 262], { alt: true });
  assert.deepEqual(plain(vision(A).walls), box(0.117, 0.282, 0.371, 0.524));
  // the edge of the picture is a corner too
  let E = drag(key(fresh(), env, "r"), env, [4, 3], [997, 496]);
  assert.deepEqual(plain(vision(E).walls), box(0, 0, 1, 1));
});

test("the Room tool: Escape cancels, a box with no width or height adds nothing", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = key(fresh(), env, "r");
  S = send(S, env, { type: "down", ...at(env, 100, 100) });
  S = send(S, env, { type: "move", ...at(env, 300, 250) });
  S = key(S, env, "Escape");
  assert.deepEqual([S.ui.chain, S.ui.hover, S.ui.tool], [null, null, "room"]);
  assert.deepEqual(previews(S, env), []);
  S = send(S, env, { type: "up", ...at(env, 300, 250) }); // the button comes up after Escape
  assert.deepEqual([vision(S).walls.length, S.doc.past.length, Editor.dirty(S)], [0, 0, false]);
  // choosing another tool gives the box up as well
  let T = send(key(fresh(), env, "r"), env, { type: "down", ...at(env, 100, 100) });
  T = send(key(T, env, "v"), env, { type: "up", ...at(env, 300, 250) });
  assert.deepEqual([T.ui.chain, vision(T).walls.length], [null, 0]);
  // no height, then no width
  for (const to of [[300, 100], [100, 250], [320, 104], [96, 240]]) {
    const Z = drag(key(fresh(), env, "r"), env, [100, 100], to);
    assert.deepEqual([vision(Z).walls.length, Z.doc.past.length, Z.ui.chain, Editor.dirty(Z)], [0, 0, null, false], String(to));
    assert.equal(Editor.status(Z).warning, "A room needs some width and some height.");
    assert.equal(Editor.status(key(Z, env, "r")).warning, "", "the words go with the next thing the DM does");
  }
  // with snapping off, a press let go a pixel or two away is still a click
  let N = send(key(fresh(), env, "r"), env, { type: "snap", mode: "none" });
  N = send(N, env, { type: "down", ...at(env, 100, 100) });
  N = send(N, env, { type: "up", ...at(env, 102, 101) });
  assert.deepEqual([plain(N.ui.chain), vision(N).walls.length, N.ui.message], [{ x: 0.1, y: 0.2 }, 0, ""]);
});

test("the Room tool leaves out walls that are already there: a room next door shares its wall", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = drag(key(fresh(), env, "r"), env, [100, 100], [300, 300]);
  S = drag(S, env, [300, 100], [500, 300]);
  assert.deepEqual(plain(vision(S).walls), [...box(0.1, 0.2, 0.3, 0.6), ...box(0.3, 0.2, 0.5, 0.6).slice(0, 3)]);
  assert.equal(S.doc.past.length, 2);
  assert.equal(vision(key(S, env, "z", { ctrl: true })).walls.length, 4, "the three new walls are one undo step");
  // the same room again: nothing new, no undo step, and the editor says so
  const again = drag(S, env, [500, 300], [300, 100]);
  assert.equal(again.doc, S.doc);
  assert.equal(Editor.status(again).warning, "Those walls are already there.");
  assert.equal(again.ui.chain, null);
  // A door on the same line covers that part of the room side.
  let D = key(fresh(), env, "d"); D = click(D, env, 100, 100); D = click(D, env, 300, 100);
  D = drag(key(D, env, "r"), env, [100, 100], [300, 300]);
  assert.deepEqual([vision(D).walls.length, vision(D).doors.length], [3, 1]);
});

test("Room adds only missing side intervals and preserves existing openings and one-way walls", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  const segment=(a,b)=>({a:{x:a[0],y:a[1]},b:{x:b[0],y:b[1]}});
  const wall={...segment([.1,.2],[.2,.2]),blocks:"left"};
  const door={...segment([.3,.2],[.35,.2]),state:"closed",locked:true,secret:true};
  const window=segment([.45,.2],[.4,.2]);
  const v={ambient:"bright",walls:[wall],doors:[door],windows:[window],lights:[]};
  const base=fresh(URL_START,{version:1,map:URL_START,vision:v,doorIds:["door-a"],lightIds:[]});
  const S=drag(key(base,env,"r"),env,[100,100],[500,300]);
  assert.deepEqual(plain(vision(S).walls),[wall,segment([.2,.2],[.3,.2]),segment([.35,.2],[.4,.2]),segment([.45,.2],[.5,.2]),...box(.1,.2,.5,.6).slice(1)]);
  assert.deepEqual(plain(vision(S).doors),[door]);
  assert.deepEqual(plain(vision(S).windows),[window]);
  assert.deepEqual(S.doc.current.doorIds,["door-a"]);
  assert.equal(S.doc.past.length,1);
  const U=send(S,env,{type:"undo"});
  assert.deepEqual(U.doc.current,base.doc.current);
  assert.deepEqual(send(U,env,{type:"redo"}).doc.current,S.doc.current);
  assert.equal(drag(S,env,[500,300],[100,100]).doc,S.doc,"fully covered room adds nothing");
  // The ordinary Wall tool still draws exactly what was clicked.
  let W=key(base,env,"w");W=click(W,env,100,100);W=click(W,env,500,100);
  assert.deepEqual(vision(W).walls,[wall,segment([.1,.2],[.5,.2])]);
});
test("a corner room in a building adds only two walls; the barracks has six inner pieces by either route", () => {
  const env=room(1000,1000,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  let S=drag(key(fresh(),env,"r"),env,[100,100],[900,900]);
  S=drag(S,env,[100,100],[300,300]);
  assert.deepEqual(vision(S).walls,[...box(.1,.1,.9,.9),...box(.1,.1,.3,.3).slice(1,3)]);
  S=drag(S,env,[700,100],[900,300]);
  assert.equal(vision(S).walls.length,8);
  const cut=(state,x,y)=>send(click(key(state,env,"v"),env,x,y),env,{type:"split"});
  S=cut(S,475,100); S=cut(S,225,300); S=cut(S,775,300);
  assert.equal(vision(S).walls.length,11);
  assert.equal(vision(S).doors.length,3);
  const Status=require("../engine/map-setup-status"),inner=v=>Status.status({map:URL_START,config:v,grid:env.grid}).steps.find(s=>s.key==="innerWalls").count;
  // Compare with the old drawing, which retained four shorter outline
  // overlaps. Both routes report six actual inner pieces around two doors.
  const overlap=[box(.1,.1,.3,.3)[0],box(.1,.1,.3,.3)[3],box(.7,.1,.9,.3)[0],box(.7,.1,.9,.3)[1]];
  assert.equal(inner(vision(S)),6);
  assert.equal(inner({...vision(S),walls:[...vision(S).walls,...overlap]}),6);
  const Shapes=require("../client/map-editor-shapes"),Check=require("../engine/vision-check"),all=[...vision(S).walls,...vision(S).doors];
  for(let i=0;i<all.length;i++)
    assert.deepEqual(Shapes.uncovered(all.filter((_,j)=>i!==j),[all[i]],Check.collinear),[{a:all[i].a,b:all[i].b}],"no covered piece in segment "+i);
});
test("whole-picture outline fills a partial edge without covering existing doors or windows", () => {
  const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
  const wall={a:{x:.5,y:0},b:{x:0,y:0},blocks:"right"},door={a:{x:.5,y:0},b:{x:.6,y:0},state:"open"},window={a:{x:.7,y:0},b:{x:.8,y:0}};
  const base=fresh(URL_START,{version:1,map:URL_START,vision:{ambient:"bright",walls:[wall],doors:[door],windows:[window],lights:[]},doorIds:["edge-door"],lightIds:[]});
  const S=send(base,env,{type:"outline"});
  assert.deepEqual(vision(S).walls,[wall,{a:{x:.6,y:0},b:{x:.7,y:0}},{a:{x:.8,y:0},b:{x:1,y:0}},...box(0,0,1,1).slice(1)]);
  assert.deepEqual(vision(S).doors,[door]);assert.deepEqual(vision(S).windows,[window]);
  assert.equal(Editor.panelModel(S).canOutline,false);
  assert.equal(send(S,env,{type:"outline"}).doc,S.doc);
  assert.equal(S.doc.past.length,1);
});
test("\"Put a door here\" works on a wall of a drawn room", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = drag(key(fresh(), env, "r"), env, [100, 100], [400, 300]);
  S = click(key(S, env, "v"), env, 260, 301);
  assert.equal(Editor.panelModel(S).selection.label, "Wall selected");
  assert.equal(Editor.panelModel(S).selection.canSplit, true);
  S = send(S, env, { type: "split" });
  assert.deepEqual([vision(S).walls.length, vision(S).doors.length], [5, 1]);
  const door = vision(S).doors[0]; // one square wide, on whole squares of the bottom wall
  near(door.a.x, 0.3); near(door.b.x, 0.25); assert.deepEqual([door.a.y, door.b.y, door.state], [0.6, 0.6, "closed"]);
  assert.equal(S.doc.past.length, 2, "the room, then the door");
});

test("\"Put a window here\" works on a wall of a drawn room", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = drag(key(fresh(), env, "r"), env, [100, 100], [400, 300]);
  S = click(key(S, env, "v"), env, 260, 301);
  assert.equal(Editor.panelModel(S).selection.label, "Wall selected");
  assert.equal(Editor.panelModel(S).selection.canSplitWindow, true);
  S = send(S, env, { type: "splitWindow" });
  assert.deepEqual([vision(S).walls.length, vision(S).windows.length], [5, 1]);
  const window = vision(S).windows[0]; // one square wide, on whole squares of the bottom wall
  near(window.a.x, 0.3); near(window.b.x, 0.25); assert.deepEqual([window.a.y, window.b.y], [0.6, 0.6]);
  assert.equal(S.doc.past.length, 2, "the room, then the window");
});

test("a room that does not fit is refused whole, in the Wall tool's words", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  const limit = Vision.LIMITS.segments;
  const walls = Array.from({ length: limit - 2 }, (_, i) => ({ a: { x: 0.01 + i / 600, y: 0.1 }, b: { x: 0.01 + i / 600, y: 0.2 } }));
  const full = fresh(URL_START, { version: 1, map: URL_START, vision: { ambient: "bright", walls, doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] });
  // what the Wall tool says about the wall that is one too many
  let W = key(full, env, "w");
  for (const [x, y] of [[100, 300], [300, 300], [300, 400], [100, 400]]) W = click(W, env, x, y);
  assert.equal(vision(W).walls.length, limit);
  const words = Editor.status(W).warning;
  assert.equal(words, "That does not fit in this room. vision.walls must be an array of at most " + limit + " entries");
  // the Room tool: four walls where two fit, so none is added
  let S = drag(key(full, env, "r"), env, [100, 300], [300, 400]);
  assert.equal(S.doc, full.doc, "nothing was added and there is nothing to undo");
  assert.equal(Editor.status(S).warning, words);
  assert.deepEqual([S.ui.chain, Editor.dirty(S), Editor.panelModel(S).canUndo], [null, false, false]);
  assert.deepEqual(previews(send(S, env, { type: "move", ...at(env, 500, 450) }), env), []);
  assert.equal(Editor.status(send(S, env, { type: "move", ...at(env, 500, 450) })).warning, words, "the words stay while the pointer moves");
  assert.equal(Editor.status(key(S, env, "r")).warning, "");
  // the button for the walls around the picture is refused the same way
  const O = send(full, env, { type: "outline" });
  assert.equal(O.doc, full.doc);
  assert.equal(Editor.status(O).warning, words);
  // with two of the four already there the other two fit
  const two = box(0.1, 0.6, 0.3, 0.8).slice(0, 2);
  let P = fresh(URL_START, { version: 1, map: URL_START, vision: { ambient: "bright", walls: [...walls.slice(2), ...two], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] });
  P = drag(key(P, env, "r"), env, [300, 400], [100, 300]);
  assert.deepEqual(plain(vision(P).walls.slice(-4)), box(0.1, 0.6, 0.3, 0.8));
  assert.equal(vision(P).walls.length, limit);
  assert.equal(Editor.status(P).warning, "");
  // Three sides covered by several pieces, leaving only one gap and one
  // whole side: the limit applies to the two actual additions.
  const existing=[{a:{x:.1,y:.6},b:{x:.2,y:.6}},{a:{x:.25,y:.6},b:{x:.3,y:.6}},...box(.1,.6,.3,.8).slice(1,3)];
  let Q=fresh(URL_START,{version:1,map:URL_START,vision:{ambient:"bright",walls:[...walls.slice(4),...existing],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]});
  Q=drag(key(Q,env,"r"),env,[100,300],[300,400]);
  assert.equal(vision(Q).walls.length,limit);
  assert.deepEqual(vision(Q).walls.slice(-2),[{a:{x:.2,y:.6},b:{x:.25,y:.6}},box(.1,.6,.3,.8)[3]]);
});

test("\"Walls around the whole picture\": four walls as one undo step, then nothing more to add", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = fresh();
  assert.equal(Editor.panelModel(S).canOutline, true);
  S = send(S, env, { type: "outline" });
  assert.deepEqual(plain(vision(S).walls), box(0, 0, 1, 1));
  assert.deepEqual([S.doc.past.length, Editor.panelModel(S).canOutline, Editor.status(S).warning, S.ui.tool], [1, false, "", "select"]);
  // again: nothing is added and the editor says why
  const again = send(S, env, { type: "outline" });
  assert.equal(again.doc, S.doc);
  assert.equal(Editor.status(again).warning, "The walls around the whole picture are already there.");
  // Undo takes all four away and the button is back; Redo
  S = key(S, env, "z", { ctrl: true });
  assert.deepEqual([vision(S).walls.length, Editor.panelModel(S).canOutline, Editor.dirty(S)], [0, true, false]);
  S = key(S, env, "y", { ctrl: true });
  assert.equal(vision(S).walls.length, 4);
  // one edge drawn by hand, the other way round: only the other three are added
  let T = key(fresh(), env, "w"); T = click(T, env, 1000, 0); T = click(T, env, 0, 0); T = key(T, env, "Escape");
  T = send(T, env, { type: "outline" });
  assert.deepEqual(plain(vision(T).walls), [{ a: { x: 1, y: 0 }, b: { x: 0, y: 0 } }, ...box(0, 0, 1, 1).slice(1)]);
  assert.equal(vision(key(T, env, "z", { ctrl: true })).walls.length, 1);
  // pressed in the middle of drawing a room, it ends that box
  let M = send(key(fresh(), env, "r"), env, { type: "down", ...at(env, 100, 100) });
  M = send(M, env, { type: "outline" });
  assert.deepEqual([M.ui.chain, vision(M).walls.length], [null, 4]);
});

test("the page: the Room button, the outline button and the shapes script before the editor", async () => {
  const html = read("client/index.html"), start = html.indexOf('<div id="mapEditorTools"'), tools = html.slice(start, html.indexOf("</div>", start));
  assert.match(tools, /data-tool="wall"[^>]*>Wall \(W\)<\/button>\s*<button class="mini" data-tool="room" aria-pressed="false">Room \(R\)<\/button>/);
  assert.match(tools, /<button class="mini" id="mapEditorOutline">Walls around the whole picture<\/button>/);
  const order = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  assert.equal(order.filter(s => s === "map-editor-shapes.js").length, 1);
  assert.ok(order.indexOf("map-editor-core.js") < order.indexOf("map-editor.js") && order.indexOf("map-editor-shapes.js") < order.indexOf("map-editor.js"));
  assert.ok(fs.existsSync(path.join(app, "client/map-editor-shapes.js")));

  const grid = { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
  const srv = server(null), p = page(srv, "dm");
  p.ctx.catalog.maps[0].calibration = grid;
  const scr = (x, y) => ({ clientX: 210 + x / 2, clientY: 30 + y / 2 }); // the picture at half size, panned
  const walls = () => plain(p.panel.session.S.doc.current.vision.walls);
  const keydown = (k, extra = {}) => { const ev = { key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, prevented: false, preventDefault() { ev.prevented = true; }, ...extra }; for (const fn of p.document.listeners.keydown) fn(ev); return ev; };
  await p.ctx.refreshMapConfiguration(URL_START);
  p.part("Open").onclick(); await settle();
  assert.equal(p.part("Outline").attributes["aria-disabled"], "false");
  // R, then press, drag and let go
  assert.equal(keydown("r").prevented, true);
  assert.equal(keydown("r", { ctrlKey: true }).prevented, false, "Ctrl+R stays the browser's");
  assert.equal(p.part("Tools").kids.find(b => b.dataset.tool === "room").attributes["aria-pressed"], "true");
  assert.equal(p.part("Hint").textContent, "Press at one corner of the room and drag to the opposite corner.");
  assert.deepEqual(fire(p.svg, "pointerdown", scr(203, 96)), { propagation: true, default: true });
  fire(p.svg, "pointermove", scr(398, 304));
  assert.equal((p.svg.innerHTML.match(/stroke-dasharray="6 6"/g) || []).length, 4, "the dashed box follows the pointer");
  assert.equal(p.part("Hint").textContent, "Let go, or click, at the opposite corner. Press Escape to cancel.");
  fire(p.svg, "pointerup", scr(398, 304));
  assert.deepEqual(walls(), box(0.2, 0.2, 0.4, 0.6));
  assert.doesNotMatch(p.svg.innerHTML, /stroke-dasharray="6 6"/);
  assert.match(p.part("Status").textContent, /^4 walls, 0 doors, 0 windows, 0 lights, 0 areas · walls, doors or windows that still fit: 496 · lights that still fit: \d+ · unsaved changes$/);
  // Escape in the middle of a box
  fire(p.svg, "pointerdown", scr(500, 100)); fire(p.svg, "pointermove", scr(700, 300));
  keydown("Escape"); fire(p.svg, "pointerup", scr(700, 300));
  assert.equal(walls().length, 4);
  // the button: four more walls, then it is greyed and says why
  p.part("Outline").onclick();
  assert.deepEqual(walls().slice(4), box(0, 0, 1, 1));
  assert.equal(p.part("Outline").attributes["aria-disabled"], "true");
  assert.equal(p.part("Message").textContent, "");
  p.part("Outline").onclick();
  assert.equal(walls().length, 8);
  assert.equal(p.part("Message").textContent, "The walls around the whole picture are already there.");
  p.part("Undo").onclick();
  assert.equal(walls().length, 4);
  assert.equal(p.part("Outline").attributes["aria-disabled"], "false");
  assert.equal(p.part("Message").textContent, "");
  p.part("Undo").onclick();
  assert.equal(walls().length, 0);
  p.part("Redo").onclick(); p.part("Redo").onclick();
  // saved as drawn
  p.part("Save").onclick(); await settle();
  assert.deepEqual(plain(srv.configuration.vision.walls), [...box(0.2, 0.2, 0.4, 0.6), ...box(0, 0, 1, 1)]);
  assert.deepEqual(p.asked, []);
});

// ---------- status line ----------
test("the status line counts everything, says how many lights still fit and warns in the engine's words", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
  let S = fresh();
  assert.equal(Editor.status(S).text, "0 walls, 0 doors, 0 windows, 0 lights, 0 areas · walls, doors or windows that still fit: 500 · lights that still fit: 64 · no unsaved changes");
  S = key(S, env, "w"); S = click(S, env, 100, 100); S = click(S, env, 300, 100); S = key(S, env, "Escape");
  S = key(S, env, "d"); S = click(S, env, 300, 100); S = click(S, env, 350, 100);
  S = key(S, env, "n"); S = click(S, env, 350, 100); S = click(S, env, 450, 100);
  S = key(S, env, "l"); S = click(S, env, 200, 300);
  const st = Editor.status(S), budget = Core.budget(S.doc);
  assert.deepEqual([st.walls, st.doors, st.windows, st.lights, st.dirty], [1, 1, 1, 1, true]);
  assert.equal(st.fits, budget.maxLights - 1);
  assert.equal(st.wallsFit, budget.maxPieces - budget.pieces, "walls that still fit come from the budget");
  assert.deepEqual([budget.pieces, budget.maxPieces], [3, require("../engine/vision.js").LIMITS.segments]);
  assert.equal(st.text, "1 wall, 1 door, 1 window, 1 light, 0 areas · walls, doors or windows that still fit: " + (budget.maxPieces - 3) + " · lights that still fit: " + (budget.maxLights - 1) + " · unsaved changes");
  assert.equal(st.warning, "");

  // a room at its limit: 300 walls leave room for 3 lights (docs/vision-engine.md)
  const walls = Array.from({ length: 300 }, (_, i) => ({ a: { x: 0.01 + i / 400, y: 0.1 }, b: { x: 0.01 + i / 400, y: 0.2 } }));
  const lights = [0, 1, 2].map(i => ({ position: { x: 0.2 + i / 10, y: 0.6 }, brightFeet: 20, dimFeet: 40 }));
  let F = fresh(URL_START, { version: 1, map: URL_START, vision: { ambient: "dark", walls, doors: [], windows: [], lights }, doorIds: [], lightIds: ["a", "b", "c"] });
  assert.equal(Editor.status(F).fits, 0);
  assert.match(Editor.status(F).text, /^300 walls, 0 doors, 0 windows, 3 lights, 0 areas · walls, doors or windows that still fit: 200 · lights that still fit: 0 · no unsaved changes$/);
  F = click(key(F, env, "l"), env, 800, 400);
  let engine = null;
  try { Vision.validateConfig({ ...plain(vision(F)), lights: [...lights, lights[0]] }); } catch (e) { engine = e.message; }
  assert.match(engine, /at most 3 lights fit/);
  assert.equal(vision(F).lights.length, 3, "the fourth light was not placed");
  assert.equal(Editor.status(F).warning, "That does not fit in this room. " + engine);
  assert.equal(Editor.status(F).dirty, false);
  // the warning goes away with the next thing the DM does
  assert.equal(Editor.status(key(F, env, "v")).warning, "");
  // two points on one spot
  let Z = send(send(fresh(), env, { type: "snap", mode: "none" }), env, { type: "tool", tool: "door" });
  Z = click(Z, env, 100, 100); Z = click(Z, env, 300, 100); Z = key(Z, env, "v");
  Z = send(Z, env, { type: "down", ...at(env, 100, 100) });
  Z = send(Z, env, { type: "move", ...at(env, 299, 101) }); // dropped onto its own other end
  assert.equal(vision(Z).doors[0].a.x, 0.1);
  assert.equal(Editor.status(Z).warning, "A wall needs two different points.");
});

// ---------- the draw list ----------
test("the draw list: solid walls, dashed windows, doors in their own colour and dashed when open; flat strokes only", () => {
  const env = room(1000, 500, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, { x: 0, y: 0, z: 2 });
  const configuration = { version: 1, map: URL_START, doorIds: ["front", "back"], lightIds: ["lamp"], vision: { ambient: "dim",
    walls: [{ a: { x: 0.1, y: 0.2 }, b: { x: 0.5, y: 0.2 } }], windows: [{ a: { x: 0.5, y: 0.2 }, b: { x: 0.6, y: 0.2 } }],
    doors: [{ a: { x: 0.6, y: 0.2 }, b: { x: 0.65, y: 0.2 }, state: "closed" }, { a: { x: 0.1, y: 0.2 }, b: { x: 0.1, y: 0.3 }, state: "open" }],
    lights: [{ position: { x: 0.3, y: 0.5 }, brightFeet: 10, dimFeet: 20 }] } };
  let S = fresh(URL_START, configuration);
  const list = Editor.drawList(S, env), by = role => list.filter(d => d.role === role);
  assert.deepEqual(by("wall").map(d => [d.shape, d.x1, d.y1, d.x2, d.y2, d.dash, d.stroke]), [["line", 100, 100, 500, 100, "", Editor.COLOURS.wall]]);
  assert.deepEqual(by("window").map(d => [d.dash !== "", d.stroke]), [[true, Editor.COLOURS.window]]);
  assert.deepEqual(by("door").map(d => [d.open, d.dash !== "", d.stroke]), [[false, false, Editor.COLOURS.door], [true, true, Editor.COLOURS.door]]);
  assert.notEqual(by("door")[1].dash, by("window")[0].dash, "an open door and a window are told apart by more than colour");
  assert.equal(new Set([Editor.COLOURS.wall, Editor.COLOURS.door, Editor.COLOURS.window, Editor.COLOURS.light]).size, 4);
  assert.deepEqual(by("bright").map(d => d.r), [100]); assert.deepEqual(by("dim").map(d => d.r), [200]);
  assert.equal(by("light")[0].r, 3, "the dot keeps its screen size: 6 pixels at zoom 2");
  assert.equal(by("handle").length, 0); assert.equal(by("preview").length, 0);
  // a selection gets its two handles; a wall being drawn gets a start dot and a dashed line to the pointer
  S = click(S, env, 300, 101);
  assert.deepEqual(Editor.drawList(S, env).filter(d => d.role === "handle").map(d => [d.cx, d.cy, d.r]), [[100, 100, 2.5], [500, 100, 2.5]]);
  assert.equal(Editor.drawList(S, env).find(d => d.role === "wall").selected, true);
  S = click(key(S, env, "w"), env, 700, 300);
  S = send(S, env, { type: "move", ...at(env, 803, 398) });
  const preview = Editor.drawList(S, env).find(d => d.role === "preview");
  assert.deepEqual([preview.x1, preview.y1, preview.x2, preview.y2], [700, 300, 800, 400]);
  assert.equal(Editor.drawList(S, env).filter(d => d.role === "start").length, 1);

  const svg = Editor.svgMarkup(Editor.drawList(S, env));
  assert.doesNotMatch(svg, /gradient|filter|blur|animat|<image|url\(|href|opacity|<script|style=/i);
  assert.equal((svg.match(/<line /g) || []).length, 2 * (4 + 1), "every line has a dark line under it");
  assert.equal((svg.match(/non-scaling-stroke/g) || []).length, (svg.match(/<(line|circle) /g) || []).length);
  assert.doesNotMatch(svg, /door-marker/, "no play markers inside the editor");
});

// ---------- saving ----------
test("Save sends exactly one valid envelope that keeps the room's grid calibration", async () => {
  const grid = { squareSizePx: 47.5, offsetXPx: 11.25, offsetYPx: 3.5 };
  const stored = { version: 1, map: URL_START, grid, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] };
  const srv = server(plain(stored)), h = hosted(srv, { env: room(1000, 500, grid) });
  assert.equal(await h.panel.open(), true);
  assert.equal(h.open, true);
  assert.deepEqual(srv.requests.map(r => r.method + " " + r.url), ["GET /api/map-configuration?map=" + encodeURIComponent(URL_START)]);
  assert.deepEqual(srv.requests[0].headers, { "X-Role": "dm", "X-Name": "Test DM" });
  h.panel.dispatch({ type: "tool", tool: "wall" });
  h.click(11.25 + 47.5 * 2 + 5, 3.5 + 47.5 * 2 - 4); h.click(11.25 + 47.5 * 6 - 3, 3.5 + 47.5 * 2 + 6);
  h.panel.dispatch({ type: "escape" });
  h.panel.dispatch({ type: "tool", tool: "door" });
  h.click(11.25 + 47.5 * 6, 3.5 + 47.5 * 2); h.click(11.25 + 47.5 * 7, 3.5 + 47.5 * 2);
  h.panel.dispatch({ type: "tool", tool: "light" }); h.click(300, 300);
  h.panel.dispatch({ type: "ambient", value: "dark" });
  assert.equal(h.panel.dirty(), true);
  // the same screen saved a new alignment; the editor keeps its drawing and the new calibration
  const newer = { squareSizePx: 48, offsetXPx: 2, offsetYPx: 5 };
  const ticket=h.panel.beginAlignment(URL_START);
  srv.configuration={...plain(stored),grid:newer};
  h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
  h.panel.finishAlignment(ticket,{configuration:plain(srv.configuration)});
  assert.equal(h.panel.notice,"");

  assert.equal(await h.panel.save(), true);
  const posts = srv.requests.filter(r => r.method === "POST");
  assert.equal(posts.length, 1);
  assert.deepEqual(Object.keys(posts[0].body), ["type", "url", "configuration"]);
  assert.equal(posts[0].body.type, "save"); assert.equal(posts[0].body.url, URL_START);
  const sent = posts[0].body.configuration;
  assert.deepEqual(MapConfiguration.validateEnvelope(sent, URL_START), Object.fromEntries(Object.entries(sent).filter(([k,v])=>k!=="terrain"||v.length)), "the envelope is valid as sent, nothing added or dropped");
  assert.deepEqual(sent.grid, newer);
  assert.equal(sent.vision.ambient, "dark");
  assert.deepEqual([sent.vision.walls.length, sent.vision.doors.length, sent.vision.lights.length], [1, 1, 1]);
  near(sent.vision.walls[0].a.x * 1000, 11.25 + 47.5 * 2); near(sent.vision.walls[0].b.x * 1000, 11.25 + 47.5 * 6);
  assert.deepEqual([sent.doorIds, sent.lightIds], [["door-1"], ["light-2"]]);
  // saved: the editor closes and the vision panel is refreshed as after its own actions
  assert.equal(h.panel.session, null); assert.equal(h.open, false);
  assert.deepEqual(h.refreshed, [URL_START]);
  assert.equal(h.panel.notice, "Walls and lights saved.");
  assert.deepEqual(h.asked, []);
});

test("keep editing saves the current document without closing or losing selection, tool or history", async () => {
  const srv=server(null),h=hosted(srv);
  await h.panel.open();
  h.panel.dispatch({type:"tool",tool:"light"});h.click(100,100);h.click(300,200);
  h.panel.dispatch({type:"undo"});
  const session=h.panel.session,before=h.S(),view=plain(h.env.rect);
  assert.equal(await h.panel.save(true),true);
  assert.equal(h.panel.session,session);assert.equal(h.open,true);
  assert.equal(h.S().doc,before.doc);
  assert.deepEqual(h.S().ui.selection,before.ui.selection);
  assert.equal(h.S().ui.tool,before.ui.tool);
  assert.deepEqual(h.env.rect,view);
  assert.equal(h.panel.dirty(),false);
  assert.match(Editor.status(h.S()).text,/ · saved$/);
  assert.deepEqual(h.refreshed,[URL_START]);
  assert.equal(srv.requests.filter(r=>r.method==="POST").length,1);
  assert.equal(srv.configuration.vision.lights.length,1);
  h.panel.dispatch({type:"redo"});assert.equal(h.panel.dirty(),true);
  h.panel.dispatch({type:"undo"});assert.equal(h.panel.dirty(),false);
  h.panel.dispatch({type:"undo"});assert.equal(h.panel.dirty(),true);
  h.panel.dispatch({type:"redo"});assert.equal(h.panel.dirty(),false);
  assert.equal(await h.panel.save(),true);assert.equal(h.panel.session,null);
});

test("failed keep-editing save retains the document and previous saved baseline", async () => {
  const srv=server(null),h=hosted(srv);
  await h.panel.open();
  h.panel.dispatch({type:"tool",tool:"light"});h.click(100,100);
  assert.equal(await h.panel.save(true),true);
  h.click(300,200);
  const before=h.S(),session=h.panel.session;
  srv.refuse="Save refused";
  assert.equal(await h.panel.save(true),false);
  assert.equal(h.panel.session,session);assert.equal(h.S().doc,before.doc);
  assert.equal(h.S().ui.saved,before.ui.saved);
  assert.deepEqual(h.S().ui.selection,before.ui.selection);
  assert.equal(h.S().ui.tool,before.ui.tool);
  assert.equal(h.panel.dirty(),true);
  assert.equal(Editor.status(h.S()).warning,"Not saved. Save refused");
  assert.equal(session.saving,false);
  assert.equal(srv.configuration.vision.lights.length,1);
  h.panel.dispatch({type:"undo"});assert.equal(h.panel.dirty(),false);
});

test("a room with no stored setup opens empty and saves without a grid", async () => {
  const srv = server(null), h = hosted(srv);
  await h.panel.open();
  h.panel.dispatch({ type: "tool", tool: "window" }); h.click(100, 100); h.click(200, 100);
  assert.equal(await h.panel.save(), true);
  const sent = srv.requests.at(-1).body.configuration;
  assert.deepEqual(sent, { version: 1, map: URL_START, vision: { ambient: "bright", walls: [], doors: [], windows: [{ a: { x: 0.1, y: 0.2 }, b: { x: 0.2, y: 0.2 } }], lights: [] }, doorIds: [], lightIds: [], terrain: [] });
  assert.equal(Object.hasOwn(sent, "grid"), false);
});

test("a refused save keeps the editor open with the server's words", async () => {
  const srv = server(null, { refuse: "Configuration exceeds stored size limit" }), h = hosted(srv);
  await h.panel.open();
  h.panel.dispatch({ type: "tool", tool: "wall" }); h.click(100, 100); h.click(300, 100);
  const doc = h.S().doc;
  assert.equal(await h.panel.save(), false);
  assert.notEqual(h.panel.session, null); assert.equal(h.open, true);
  assert.equal(h.S().doc, doc);
  assert.equal(Editor.status(h.S()).warning, "Not saved. Configuration exceeds stored size limit");
  assert.equal(Editor.status(h.S()).dirty, true);
  assert.equal(h.panel.session.saving, false);
  assert.deepEqual(h.refreshed, []);
  // the DM can go on and try again
  srv.refuse = null;
  h.click(300, 300);
  assert.equal(Editor.status(h.S()).warning, "");
  assert.equal(await h.panel.save(), true);
  assert.equal(srv.configuration.vision.walls.length, 2);
  // a server that cannot be reached at all
  const down = hosted({ fetch: async (url, o = {}) => { if (o.method === "POST") throw new Error("Failed to fetch"); return { ok: true, json: async () => ({ configuration: null }) }; } });
  await down.panel.open(); down.panel.dispatch({ type: "tool", tool: "light" }); down.click(100, 100);
  assert.equal(await down.panel.save(), false);
  assert.equal(Editor.status(down.S()).warning, "Not saved. Failed to fetch");
});

test("Cancel and leaving the room ask only when something is unsaved", async () => {
  const srv = server(null), h = hosted(srv);
  await h.panel.open();
  assert.equal(h.panel.mayLeave("/content/Lairs/images/other.jpg"), true);
  assert.equal(h.panel.cancel(), true);
  assert.deepEqual(h.asked, [], "nothing changed: no question");
  assert.equal(h.panel.session, null);

  await h.panel.open();
  h.panel.dispatch({ type: "tool", tool: "wall" }); h.click(100, 100); h.click(300, 100);
  h.answers.push(false);
  assert.equal(h.panel.cancel(), false);
  assert.notEqual(h.panel.session, null, "the DM said no: still editing");
  h.answers.push(false);
  assert.equal(h.panel.mayLeave("/content/Lairs/images/other.jpg"), false);
  assert.notEqual(h.panel.session, null);
  assert.equal(h.panel.mayLeave(URL_START), true, "the same room is not leaving");
  assert.equal(h.asked.length, 2);
  h.answers.push(true);
  assert.equal(h.panel.mayLeave("/content/Lairs/images/other.jpg"), true);
  assert.equal(h.panel.session, null);
  assert.equal(srv.requests.filter(r => r.method === "POST").length, 0, "thrown away, not saved");

  // the room changes under the editor (the party was moved): the DM chooses to save or to throw away
  for (const keep of [true, false]) {
    const s2 = server(null), g = hosted(s2);
    await g.panel.open();
    g.panel.dispatch({ type: "tool", tool: "wall" }); g.click(100, 100); g.click(300, 100);
    g.answers.push(keep);
    g.url = "/content/Lairs/images/other.jpg";
    g.panel.roomShown(g.url);
    await new Promise(r => setImmediate(r));
    assert.equal(g.panel.session, null);
    assert.equal(g.asked.length, 1);
    const posts = s2.requests.filter(r => r.method === "POST");
    assert.equal(posts.length, keep ? 1 : 0);
    if (keep) { assert.equal(posts[0].body.url, URL_START); assert.equal(posts[0].body.configuration.map, URL_START); assert.equal(g.panel.notice, "Walls and lights saved for the room you left."); }
  }
  // an untouched editor just closes
  const g = hosted(server(null));
  await g.panel.open(); g.url = "/content/Lairs/images/other.jpg"; g.panel.roomShown(g.url);
  assert.equal(g.panel.session, null); assert.deepEqual(g.asked, []);
  // app.js asks before every jump of the DM's own screen
  assert.match(read("client/app.js"), /function jumpTo\(url\) \{\s*if \(typeof MapEditorPanel === "object" && !MapEditorPanel\.mayLeave\(url\)\)/);
});

// ---------- doors during play ----------
test("in play the DM clicks a door marker: one request flips that door and nothing else", async () => {
  const grid = { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
  const stored = { version: 1, map: URL_START, grid, doorIds: ["front", "back"], lightIds: [], vision: { ambient: "dark",
    walls: [{ a: { x: 0.1, y: 0.2 }, b: { x: 0.5, y: 0.2 } }], windows: [], lights: [],
    doors: [{ a: { x: 0.5, y: 0.2 }, b: { x: 0.6, y: 0.2 }, state: "closed" }, { a: { x: 0.1, y: 0.2 }, b: { x: 0.1, y: 0.3 }, state: "open" }] } };
  const srv = server(plain(stored)), h = hosted(srv, { env: room(1000, 500, grid, { x: 0, y: 0, z: 0.5 }) });
  assert.deepEqual(h.panel.playList(h.env), [], "nothing is drawn before the vision panel has read the room");
  h.panel.roomShown(URL_START);
  h.panel.configurationLoaded(URL_START, { configuration: plain(stored) });
  const list = h.panel.playList(h.env), markers = list.filter(d => d.role === "marker");
  assert.deepEqual(list.map(d => d.role), ["door", "door", "marker", "marker"], "doors only: no walls, windows or lights in play");
  assert.deepEqual(markers.map(m => [m.id, m.open, m.cx, m.cy, m.r]), [["front", false, 550, 100, 14], ["back", true, 100, 125, 14]]);
  assert.equal(markers[0].label, "Door 1 is closed. Click to open it. Shift+click or press L to lock it.");
  assert.notDeepEqual([markers[0].fill, markers[0].stroke], [markers[1].fill, markers[1].stroke]);
  const svg = Editor.svgMarkup(list);
  assert.equal((svg.match(/class="door-marker"/g) || []).length, 2);
  assert.match(svg, /data-door="front" tabindex="0" role="button" aria-label="Door 1 is closed\. Click to open it\. Shift\+click or press L to lock it\."/);
  assert.equal(srv.requests.length, 0);

  assert.equal(await h.panel.toggleDoor("front"), true);
  assert.equal(srv.requests.length, 1, "one request");
  const { body } = srv.requests[0];
  assert.equal(body.type, "save");
  assert.deepEqual(body.configuration, { ...plain(stored), vision: { ...plain(stored.vision), doors: [{ ...stored.vision.doors[0], state: "open" }, stored.vision.doors[1]] } });
  assert.deepEqual(MapConfiguration.validateEnvelope(body.configuration, URL_START).grid, grid);
  assert.equal(h.panel.playList(h.env).find(d => d.id === "front").open, true, "the marker shows the new state at once");
  await h.panel.toggleDoor("front");
  assert.equal(srv.configuration.vision.doors[0].state, "closed");
  assert.equal(await h.panel.toggleDoor("no-such-door"), false);
  assert.equal(srv.requests.length, 2);
  // refused: the door stays and the DM is told
  srv.refuse = "Unknown map";
  assert.equal(await h.panel.toggleDoor("back"), false);
  assert.equal(h.panel.notice, "The door did not move. Unknown map");
  assert.equal(h.panel.playList(h.env).find(d => d.id === "back").open, true);
  srv.refuse = null;
  // another room is shown: its markers are gone until that room has been read
  h.url = "/content/Lairs/images/other.jpg"; h.panel.roomShown(h.url);
  assert.deepEqual(h.panel.playList(h.env), []);
  assert.equal(await h.panel.toggleDoor("front"), false);
  // while the editor is open there are no play markers and no door toggles
  h.url = URL_START; h.panel.roomShown(h.url); h.panel.configurationLoaded(URL_START, { configuration: plain(srv.configuration) });
  await h.panel.open();
  const before = srv.requests.length;
  assert.deepEqual(h.panel.playList(h.env), []);
  assert.equal(await h.panel.toggleDoor("front"), false);
  assert.equal(srv.requests.length, before);
});

// ---------- players ----------
test("a player cannot open the editor, sees no markers and never asks for the configuration", async () => {
  const stored = { version: 1, map: URL_START, doorIds: ["front"], lightIds: [], vision: { ambient: "dark", walls: [], windows: [], lights: [], doors: [{ a: { x: 0.5, y: 0.2 }, b: { x: 0.6, y: 0.2 }, state: "closed" }] } };
  const srv = server(plain(stored)), h = hosted(srv, { dm: false });
  h.panel.roomShown(URL_START);
  h.panel.configurationLoaded(URL_START, { configuration: plain(stored) }); // even if somebody handed it over
  assert.equal(await h.panel.open(), false);
  assert.equal(h.panel.session, null); assert.equal(h.open, null);
  assert.deepEqual(h.panel.playList(h.env), []);
  assert.equal(await h.panel.toggleDoor("front"), false);
  assert.equal(await h.panel.save(), false);
  h.panel.dispatch({ type: "tool", tool: "wall" });
  assert.equal(h.panel.latest, null);
  assert.equal(srv.requests.length, 0);
  // a DM who stops being one (kicked, rejoined as a player) loses the open editor without a request
  const d = hosted(srv);
  await d.panel.open(); d.panel.dispatch({ type: "tool", tool: "light" }); d.click(100, 100);
  const count = srv.requests.length;
  d.dm = false;
  assert.equal(await d.panel.save(), false);
  d.panel.roomShown(URL_START);
  assert.equal(d.panel.session, null); assert.equal(d.open, false);
  assert.equal(srv.requests.length, count);
  // the only client files that name the DM's endpoint are the DM's five tools (creature-forms.js: regions; map-import.js: a new map with its walls)
  const users = fs.readdirSync(path.join(app, "client")).filter(f => f.endsWith(".js") && read("client/" + f).includes("/api/map-configuration"));
  assert.deepEqual(users.sort(), ["creature-forms.js", "grid-alignment.js", "map-configuration.js", "map-editor.js", "map-import.js"]);
});

// ---------- the page ----------
function element(tag = "DIV") {
  const classes = new Set();
  const e = { tagName: tag, hidden: false, disabled: false, value: "", textContent: "", innerHTML: "", dataset: {}, style: {}, attributes: {}, children: [], kids: [], listeners: {}, captured: [],
    classList: { toggle(c, on) { on ? classes.add(c) : classes.delete(c); }, contains: c => classes.has(c) },
    setAttribute(k, v) { e.attributes[k] = String(v); }, getAttribute: k => e.attributes[k],
    addEventListener(type, fn) { (e.listeners[type] = e.listeners[type] || []).push(fn); },
    appendChild(c) { e.children.push(c); }, querySelectorAll: () => e.kids, querySelector: () => null, closest: () => null, focus() { e.focused = (e.focused || 0) + 1; },
    setPointerCapture(id) { e.captured.push(id); }, getBoundingClientRect: () => e.rect };
  return e;
}
function fire(el, type, ev = {}) {
  const stopped = { propagation: false, default: false };
  const event = { type, target: el, button: 0, pointerType: "mouse", pointerId: 1, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false,
    stopPropagation() { stopped.propagation = true; }, preventDefault() { stopped.default = true; }, ...ev };
  for (const fn of el.listeners[type] || []) fn(event);
  if (typeof el["on" + type] === "function") el["on" + type](event);
  return stopped;
}
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
// index.html's own script order for the DM's map tools, in a context with stand-in elements
function page(srv, role, storage) {
  const elements = {}, timers = [], asked = [];
  const $ = k => elements[k] || (elements[k] = element(/Bright|Dim|gridSquare|gridOffset|AreaLabel|FindItem|BulkSight|BulkMovement|BulkDifficult|BulkObscured|BulkHazard|BulkLocked|BulkSecret|BulkExitSealed/.test(k) ? "INPUT" : /Snap|Ambient|LightKind|OpeningWidth|WallKind|AreaKind/.test(k) ? "SELECT" : "DIV"));
  $("#map").rect = { left: 210, top: 30, width: 500, height: 250 }; // a 1000 x 500 picture at half size, panned
  $("#sheet").hidden = true;
  $("#mapEditor").contains = el => !!el && el !== svg;
  const button = data => Object.assign(element("BUTTON"), { dataset: data });
  $("#mapEditorTools").kids = ["select", "wall", "room", "door", "window", "light", "area", "delete", "opening"].map(tool => button({ tool }));
  $("#mapEditorSelection").kids = [["convert", "wall"], ["convert", "door"], ["convert", "window"], ["split"], ["splitWindow"], ["door"], ["delete"], ["duplicate"], ["splitCrossings"], ["joinEndpoints"]].map(([action, kind]) => button(kind ? { action, kind } : { action }));
  const svg = element("svg");
  const document = { activeElement: null, listeners: {}, createElementNS: (ns, tag) => { assert.equal(ns, "http://www.w3.org/2000/svg"); assert.equal(tag, "svg"); return svg; },
    addEventListener(type, fn) { (document.listeners[type] = document.listeners[type] || []).push(fn); } };
  const window = { localStorage: storage, listeners: {}, addEventListener(type, fn) { (window.listeners[type] = window.listeners[type] || []).push(fn); } };
  const map = { url: URL_START, name: "00 Start", cols: 20 };
  const ctx = vm.createContext({ $, document, window, navigator:{clipboard:{writeText:async text=>{ctx.copied=text;}}}, console, me: { role, name: "Test DM" }, connection: "test-connection", isDM: () => ctx.me.role === "dm", viewMap: () => map.url,
    catalog: { maps: [map] }, W: () => 1000, Hh: () => 500, cols: () => 20, fetch: srv.fetch, confirm: text => { asked.push(text); return true; },
    setTimeout: fn => { timers.push(fn); return timers.length; }, sel: "token-1", renderTokens() { ctx.rendered = (ctx.rendered || 0) + 1; }, drawGrid() {} });
  // the scripts index.html gives the page, in its order (those the map tools need)
  const html = read("client/index.html"), order = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  const wanted = ["/engine/map-grid.js", "grid-alignment.js", "map-configuration.js", "/engine/vision.js", "/engine/vision-check.js", "map-editor-core.js", "map-editor-shapes.js", "map-editor.js"];
  assert.deepEqual(order.filter(s => wanted.includes(s)), wanted, "index.html loads the map tools in a working order");
  assert.ok(order.indexOf("app.js") < order.indexOf("map-editor.js"));
  for (const src of wanted) {
    const code = read(src.startsWith("/engine/") ? src.slice(1) : "client/" + src);
    vm.runInContext(src === "/engine/vision-check.js" ? "(function(){const module={exports:{}},require=()=>globalThis.Vision;\n"+code+"\nglobalThis.VisionCheck=module.exports;})();" : code, ctx, { filename: src });
  }
  return { ctx, $, svg, document, window, timers, asked, part: k => $("#mapEditor" + k), panel: ctx.MapEditorPanel };
}

test("drawing preferences survive room changes and a new page without changing the setup", async () => {
  const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const srv=server(null),p=page(srv,"dm",storage);
  p.part("Open").onclick();await settle();
  p.part("Snap").value="half";fire(p.part("Snap"),"change");
  p.part("OpeningWidth").value="3";fire(p.part("OpeningWidth"),"change");
  p.part("LightKind").value="lantern";fire(p.part("LightKind"),"change");
  p.part("Bright").value="35";p.part("Dim").value="65";fire(p.part("Bright"),"change");
  p.panel.dispatch({type:"tool",tool:"wall"});
  assert.equal(p.panel.dirty(),false);
  assert.equal(values.size,1);
  assert.deepEqual(JSON.parse([...values.values()][0]),{snapMode:"half",openingSquares:3,brightFeet:35,dimFeet:65,wallKind:"wall",areaKind:"difficult"});
  const verify=q=>{
    const ui=q.panel.session.S.ui;
    assert.deepEqual([ui.tool,ui.snapMode,ui.openingSquares,ui.brightFeet,ui.dimFeet],["select","half",3,35,65]);
    assert.equal(q.part("LightKind").value,"custom");
    assert.equal(q.panel.dirty(),false);
  };
  p.ctx.catalog.maps[0].url="/content/Lairs/images/other.jpg";
  p.panel.roomShown(p.ctx.viewMap());
  p.part("Open").onclick();await settle();verify(p);
  const q=page(srv,"dm",storage);
  q.part("Open").onclick();await settle();verify(q);
  q.part("Save").onclick();await settle();
  const sent=srv.requests.find(r=>r.method==="POST").body.configuration;
  assert.deepEqual(Object.keys(sent).sort(),["doorIds","lightIds","map","terrain","version","vision"]);
  assert.equal(sent.vision.lights.length,0);
  const player=page(srv,"player",storage);
  player.part("Open").onclick();await settle();
  assert.equal(player.panel.session,null);
  assert.equal(values.size,1);
});

test("stored preferences validate independently and inaccessible storage is harmless", async () => {
  for(const raw of [null,"broken","null",JSON.stringify({snapMode:"bad",openingSquares:4,brightFeet:100001,dimFeet:2})]){
    const p=page(server(null),"dm",{getItem:()=>raw,setItem:()=>{}});
    p.part("Open").onclick();await settle();
    assert.deepEqual([p.part("Snap").value,p.part("OpeningWidth").value,p.part("LightKind").value,p.part("Bright").value,p.part("Dim").value],["crossing","1","torch","20","40"]);
    assert.equal(p.panel.dirty(),false);
  }
  const p=page(server(null),"dm",{getItem:()=>JSON.stringify({snapMode:"none",openingSquares:2,brightFeet:40,dimFeet:20}),setItem:()=>{throw Error("blocked");}});
  p.part("Open").onclick();await settle();
  assert.deepEqual([p.part("Snap").value,p.part("OpeningWidth").value,p.part("LightKind").value],["none","2","torch"]);
  p.part("LightKind").value="candle";fire(p.part("LightKind"),"change");
  assert.equal(p.part("LightKind").value,"candle");
  assert.equal(p.panel.dirty(),false);
  const q=page(server(null),"dm",{getItem:()=>{throw Error("blocked");}});
  q.part("Open").onclick();await settle();
  assert.equal(q.part("LightKind").value,"torch");
});

test("the player's page: the same scripts load, ask the server nothing and draw nothing", async () => {
  const stored = { version: 1, map: URL_START, doorIds: ["front"], lightIds: [], vision: { ambient: "dark", walls: [], windows: [], lights: [], doors: [{ a: { x: 0.5, y: 0.2 }, b: { x: 0.6, y: 0.2 }, state: "closed" }] } };
  const srv = server(plain(stored)), p = page(srv, "player");
  await p.ctx.refreshMapConfiguration(URL_START); // what renderMap calls for every screen
  p.part("Open").onclick(); await settle();
  fire(p.svg, "pointerdown", { clientX: 300, clientY: 100 }); fire(p.svg, "click", { clientX: 300, clientY: 100 });
  for (const fn of p.document.listeners.keydown) fn({ key: "w", preventDefault() {} });
  await settle();
  assert.equal(srv.requests.length, 0);
  assert.equal(p.svg.innerHTML, "");
  assert.equal(p.panel.session, null);
  assert.equal(p.part("Open").disabled, true);
  assert.equal(p.$("#board").classList.contains("map-editing"), false);
  assert.equal(p.ctx.sel, "token-1", "the player's selected token is left alone");
  // the whole editor sits in the DM-only Map tab
  const html = read("client/index.html"), tab = html.slice(html.indexOf('<div class="tab dm-only" data-tab="map">'));
  assert.ok(tab.indexOf('id="mapEditor"') > 0 && tab.indexOf('id="mapEditor"') < tab.indexOf('<div class="tab', 10));
});

test("the DM's page: door markers in play, then the editor from button to save, through the page's own wiring", async () => {
  const grid = { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
  const stored = { version: 1, map: URL_START, grid, doorIds: ["front"], lightIds: [], vision: { ambient: "dark", walls: [], windows: [], lights: [], doors: [{ a: { x: 0.5, y: 0.2 }, b: { x: 0.6, y: 0.2 }, state: "closed" }] } };
  const srv = server(plain(stored)), p = page(srv, "dm");
  p.ctx.catalog.maps[0].calibration = grid;
  // picture pixels to the screen, through the picture's rectangle (half size, panned)
  const scr = (x, y) => ({ clientX: 210 + x / 2, clientY: 30 + y / 2 });
  await p.ctx.refreshMapConfiguration(URL_START);
  assert.equal(srv.requests.length, 1, "the vision panel's one read also feeds the door markers");
  assert.equal(p.svg.attributes.viewBox, "0 0 1000 500");
  assert.equal(p.$("#board").children[0], p.svg, "the overlay lies in the board, so it follows zoom and pan with the picture");
  assert.match(p.svg.innerHTML, /class="door-marker" data-door="front"/);
  assert.equal(p.part("Open").disabled, false); assert.equal(p.part("Panel").hidden, true);

  // play: a press on the marker does not reach the map underneath; the click flips the door with one request
  const marker = { closest: s => s === ".door-marker" ? marker : null, dataset: { door: "front" } };
  assert.equal(fire(p.svg, "pointerdown", { target: marker }).propagation, true);
  assert.equal(fire(p.svg, "pointerdown", { target: p.svg }).propagation, false, "anywhere else the map pans and tokens move as before");
  fire(p.svg, "click", { target: marker }); await settle();
  assert.deepEqual(srv.requests.map(r => r.method), ["GET", "POST"]);
  assert.equal(srv.configuration.vision.doors[0].state, "open");
  assert.match(p.svg.innerHTML, /Door 1 is open\. Click to close it\./);
  fire(p.svg, "keydown", { target: marker, key: "Enter" }); await settle();
  assert.equal(srv.configuration.vision.doors[0].state, "closed");

  // the editor
  p.document.activeElement = p.part("Open");
  p.part("Open").onclick(); await settle();
  p.document.activeElement = null;
  assert.equal(p.part("Tools").kids[0].focused, 1, "the Open button hides itself: the keyboard goes on to the selected tool");
  assert.equal(p.part("Panel").hidden, false); assert.equal(p.part("Open").hidden, true);
  assert.equal(p.$("#board").classList.contains("map-editing"), true);
  assert.equal(p.ctx.sel, null, "no token stays selected, so no click or arrow key moves one");
  assert.doesNotMatch(p.svg.innerHTML, /door-marker/);
  assert.equal(p.part("Status").textContent, "0 walls, 1 door, 0 windows, 0 lights, 0 areas · walls, doors or windows that still fit: 499 · lights that still fit: 64 · no unsaved changes");
  assert.equal(p.part("Hint").textContent, "Click a wall, door, window, light or area to select it.");
  // W, then three clicks and a double-click: two walls on crossings
  const keydown = (k, extra = {}) => { const ev = { key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, prevented: false, preventDefault() { ev.prevented = true; }, ...extra }; for (const fn of p.document.listeners.keydown) fn(ev); return ev; };
  assert.equal(keydown("w").prevented, true);
  assert.equal(p.part("Tools").kids.find(b => b.dataset.tool === "wall").attributes["aria-pressed"], "true");
  assert.equal(p.part("Tools").kids.find(b => b.dataset.tool === "select").attributes["aria-pressed"], "false");
  const down = fire(p.svg, "pointerdown", scr(203, 96));
  assert.deepEqual(down, { propagation: true, default: true }, "the press stays in the editor: no pan, no token move");
  assert.deepEqual(p.svg.captured, [1]);
  fire(p.svg, "pointerup", scr(203, 96));
  fire(p.svg, "pointermove", scr(480, 110));
  assert.match(p.svg.innerHTML, /stroke-dasharray="6 6"/, "the line being drawn follows the pointer");
  for (const [x, y] of [[497, 104], [503, 302]]) { fire(p.svg, "pointerdown", scr(x, y)); fire(p.svg, "pointerup", scr(x, y)); }
  fire(p.svg, "pointerdown", scr(503, 302)); fire(p.svg, "pointerup", scr(503, 302)); fire(p.svg, "dblclick", scr(503, 302));
  assert.deepEqual(plain(p.panel.session.S.doc.current.vision.walls), [{ a: { x: 0.2, y: 0.2 }, b: { x: 0.5, y: 0.2 } }, { a: { x: 0.5, y: 0.2 }, b: { x: 0.5, y: 0.6 } }]);
  assert.equal(p.panel.session.S.ui.chain, null);
  assert.match(p.part("Status").textContent, /^2 walls, 1 door, 0 windows, 0 lights, 0 areas · walls, doors or windows that still fit: 497 · lights that still fit: \d+ · unsaved changes$/);
  // typing in a field is not a shortcut; Space lets the press through to the map for panning; other buttons do nothing
  p.document.activeElement = p.part("Bright");
  assert.equal(keydown("d").prevented, false);
  assert.equal(p.panel.session.S.ui.tool, "wall");
  p.document.activeElement = null;
  keydown(" ");
  assert.equal(fire(p.svg, "pointerdown", scr(700, 300)).propagation, false);
  for (const fn of p.document.listeners.keyup) fn({ key: " ", preventDefault() {} });
  assert.equal(fire(p.svg, "pointerdown", { ...scr(700, 300), button: 2 }).propagation, true);
  assert.equal(p.panel.session.S.ui.chain, null);
  // the panel's own controls
  const light = p.part("Tools").kids.find(b => b.dataset.tool === "light");
  fire(p.part("Tools"), "click", { target: { closest: () => light } });
  p.part("Bright").value = "15"; p.part("Dim").value = "30"; p.part("Bright").onchange();
  fire(p.svg, "pointerdown", scr(300, 300)); fire(p.svg, "pointerup", scr(300, 300));
  assert.deepEqual(plain(p.panel.session.S.doc.current.vision.lights), [{ position: { x: 0.325, y: 0.65 }, brightFeet: 15, dimFeet: 30 }]);
  assert.equal(p.part("Selection").hidden, false); assert.equal(p.part("Selected").textContent, "Light selected");
  assert.equal(p.part("LightFields").hidden, false); assert.equal(p.part("SelDim").value, "30");
  assert.deepEqual(p.part("Selection").kids.map(b => b.hidden), [true, true, true, true, true, true, false, false, true, true], "a light offers Delete and Duplicate");
  p.part("SelBright").value = "5"; p.part("SelDim").value = "10"; p.part("SelDim").onchange();
  assert.equal(p.panel.session.S.doc.current.vision.lights[0].dimFeet, 10);
  p.part("Ambient").onchange({ target: { value: "dim" } });
  p.part("Snap").onchange({ target: { value: "half" } });
  assert.equal(p.panel.session.S.ui.snapMode, "half");
  p.part("Undo").onclick(); p.part("Undo").onclick(); p.part("Redo").onclick();
  assert.equal(p.panel.session.S.doc.current.vision.ambient, "dark");
  assert.equal(p.panel.session.S.doc.current.vision.lights[0].dimFeet, 10);
  assert.equal(p.part("Redo").attributes["aria-disabled"], "false");
  // select the first wall and put a door in it
  fire(p.part("Tools"), "click", { target: { closest: () => p.part("Tools").kids[0] } });
  fire(p.svg, "pointerdown", scr(330, 101)); fire(p.svg, "pointerup", scr(330, 101));
  assert.equal(p.part("Selected").textContent, "Wall selected");
  assert.deepEqual(p.part("Selection").kids.map(b => b.hidden), [true, false, false, false, false, true, false, false, false, true]);
  fire(p.part("Selection"), "click", { target: { closest: () => p.part("Selection").kids[3] } });
  assert.equal(p.part("Selected").textContent, "Door selected (closed)");
  assert.equal(p.part("Selection").kids[5].textContent, "Open this door");
  assert.deepEqual([3, 2], [p.panel.session.S.doc.current.vision.walls.length, p.panel.session.S.doc.current.vision.doors.length]);
  // leaving the page with unsaved work asks; saving does not
  const leaving = { preventDefault() { leaving.asked = true; } };
  for (const fn of p.window.listeners.beforeunload) fn(leaving);
  assert.equal(leaving.asked, true);

  const before = srv.requests.length;
  p.document.activeElement = p.part("Save");
  p.part("Save").onclick(); await settle();
  assert.equal(p.part("Open").focused, 1, "and after saving back to the Open button");
  const after = srv.requests.slice(before);
  assert.deepEqual(after.map(r => r.method), ["GET", "POST", "GET"], "read current doors before the save, then refresh the vision panel");
  const sent = after[1].body.configuration;
  assert.deepEqual(MapConfiguration.validateEnvelope(sent, URL_START), Object.fromEntries(Object.entries(sent).filter(([k,v])=>k!=="terrain"||v.length)));
  assert.deepEqual(sent.grid, grid);
  assert.deepEqual([sent.vision.walls.length, sent.vision.doors.length, sent.vision.lights.length], [3, 2, 1]);
  assert.equal(p.part("Panel").hidden, true); assert.equal(p.part("Open").hidden, false);
  assert.equal(p.$("#board").classList.contains("map-editing"), false);
  assert.equal(p.part("Notice").textContent, "Walls and lights saved.");
  assert.equal((p.svg.innerHTML.match(/class="door-marker"/g) || []).length, 2, "back in play with both doors marked");
  assert.match(p.$("#mapVisionStatus").textContent, /^Vision: /);
  assert.deepEqual(p.asked, []);
});

test("the keep-editing button and Ctrl+S save in place, even with a field focused", async () => {
  const srv=server(null),p=page(srv,"dm");
  p.part("Open").onclick();await settle();
  p.panel.dispatch({type:"tool",tool:"light"});
  const at={clientX:310,clientY:130};
  fire(p.svg,"pointerdown",at);fire(p.svg,"pointerup",at);
  const session=p.panel.session,before=session.S,view=plain(p.$("#map").rect);
  p.part("SaveKeep").onclick();
  assert.equal(p.part("SaveKeep").disabled,true);assert.equal(p.part("Save").disabled,true);
  await settle();
  assert.equal(p.panel.session,session);assert.equal(session.S.doc,before.doc);
  assert.equal(p.part("Panel").hidden,false);
  assert.equal(p.$("#board").classList.contains("map-editing"),true);
  assert.equal(p.part("Selected").textContent,"Light selected");
  assert.equal(session.S.ui.tool,"light");assert.deepEqual(p.$("#map").rect,view);
  assert.match(p.part("Status").textContent,/ · saved$/);
  assert.equal(p.part("SaveKeep").disabled,false);
  p.panel.dispatch({type:"ambient",value:"dim"});
  p.document.activeElement=p.part("Bright");
  assert.equal(fire(p.document,"keydown",{key:"s",ctrlKey:true}).default,true);
  await settle();
  assert.equal(p.panel.session,session);assert.equal(srv.configuration.vision.ambient,"dim");
  assert.equal(p.panel.dirty(),false);
  assert.equal(srv.requests.filter(r=>r.method==="POST").length,2);
  const leaving={preventDefault(){this.asked=true;}};
  for(const fn of p.window.listeners.beforeunload)fn(leaving);
  assert.equal(leaving.asked,undefined);
  p.part("Save").onclick();await settle();
  assert.equal(p.panel.session,null);
  assert.equal(fire(p.document,"keydown",{key:"s",ctrlKey:true}).default,false);
});

test("the DM's page puts a window in a wall through the selection button and saves it", async () => {
  const grid = { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
  const stored = { version: 1, map: URL_START, grid, doorIds: [], lightIds: [],
    vision: { ambient: "bright", walls: [{ a: { x: 0.1, y: 0.5 }, b: { x: 0.9, y: 0.5 } }], doors: [], windows: [], lights: [] } };
  const srv = server(stored), p = page(srv, "dm");
  p.ctx.catalog.maps[0].calibration = grid;
  p.part("Open").onclick(); await settle();
  const at = { clientX: 210 + 431 / 2, clientY: 30 + 250 / 2 };
  fire(p.svg, "pointerdown", at); fire(p.svg, "pointerup", at);
  const button = p.part("Selection").kids.find(b => b.dataset.action === "splitWindow");
  assert.equal(button.hidden, false);
  assert.equal(p.part("OpeningWidth").value,"1");
  p.part("OpeningWidth").value="2"; fire(p.part("OpeningWidth"),"change");
  assert.equal(p.panel.session.S.ui.openingSquares,2);
  fire(p.part("Selection"), "click", { target: { closest: () => button } });
  assert.equal(p.part("Selected").textContent, "Window selected");
  assert.equal(button.hidden, true);
  p.part("Save").onclick(); await settle();
  const v = srv.configuration.vision;
  assert.deepEqual([v.walls.length, v.doors.length, v.windows.length], [2, 0, 1]);
  near((v.windows[0].b.x-v.windows[0].a.x)*1000,100);
  assert.equal(Object.hasOwn(srv.configuration,"openingSquares"),false);
  assert.equal(Vision.lineOfSight(v, { x: 0.425, y: 0.3 }, { x: 0.425, y: 0.7 }), true);
});

test("the DM's page chooses each light kind in both fields, edits custom distances and undoes one selected-light change", async () => {
  const grid = { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
  const stored = { version: 1, map: URL_START, grid, doorIds: [], lightIds: ["lamp"], vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [{ position: { x: 0.3, y: 0.6 }, brightFeet: 15, dimFeet: 45 }] } };
  const srv = server(stored), p = page(srv, "dm");
  p.ctx.catalog.maps[0].calibration = grid;
  await p.ctx.refreshMapConfiguration(URL_START);
  p.part("Open").onclick(); await settle();
  const S = () => p.panel.session.S;
  const choose = (field, value) => { const el = p.part(field); el.value = value; p.document.activeElement = el; fire(el, "change"); };
  const radii = prefix => [p.part(prefix + "Bright").value, p.part(prefix + "Dim").value];
  const select = () => { const at = { clientX: 360, clientY: 180 }; fire(p.svg, "pointerdown", at); fire(p.svg, "pointerup", at); };
  assert.equal(p.part("LightKind").value, "torch");
  select();
  assert.equal(p.part("SelLightKind").value, "lamp", "the saved numbers determine the choice");
  const kinds = [["candle", 5, 10], ["lamp", 15, 45], ["torch", 20, 40], ["lantern", 30, 60]];
  for (const [kind, brightFeet, dimFeet] of kinds) {
    const before = S().doc;
    choose("LightKind", kind);
    assert.deepEqual(radii(""), [String(brightFeet), String(dimFeet)]);
    assert.deepEqual([S().ui.brightFeet, S().ui.dimFeet], [brightFeet, dimFeet]);
    assert.equal(S().doc, before);
    choose("SelLightKind", kind);
    assert.deepEqual(radii("Sel"), [String(brightFeet), String(dimFeet)]);
    assert.deepEqual(plain(vision(S()).lights[0]), { position: { x: 0.3, y: 0.6 }, brightFeet, dimFeet });
    assert.equal(S().doc.past.length, before.past.length + 1);
  }
  p.part("Undo").onclick();
  assert.deepEqual(plain(vision(S()).lights[0]), { position: { x: 0.3, y: 0.6 }, brightFeet: 20, dimFeet: 40 });
  assert.equal(p.part("Selection").hidden, false);
  assert.equal(p.part("SelLightKind").value, "torch");
  p.part("Redo").onclick();
  assert.equal(p.part("Selection").hidden, false);
  assert.equal(p.part("SelLightKind").value, "lantern");
  p.part("Undo").onclick();
  assert.equal(p.part("SelLightKind").value, "torch");
  p.document.activeElement = null;
  choose("LightKind", "custom"); choose("SelLightKind", "custom");
  assert.deepEqual(radii(""), ["30", "60"]); assert.deepEqual(radii("Sel"), ["20", "40"]);
  p.part("Dim").value = "65"; fire(p.part("Dim"), "change");
  p.part("SelDim").value = "50"; fire(p.part("SelDim"), "change");
  assert.equal(p.part("LightKind").value, "custom"); assert.equal(p.part("SelLightKind").value, "custom");
  p.part("Dim").value = "60"; fire(p.part("Dim"), "change");
  p.part("SelDim").value = "40"; fire(p.part("SelDim"), "change");
  assert.equal(p.part("LightKind").value, "lantern"); assert.equal(p.part("SelLightKind").value, "torch");
  p.part("Save").onclick(); await settle();
  assert.deepEqual(srv.configuration.vision.lights, [{ position: { x: 0.3, y: 0.6 }, brightFeet: 20, dimFeet: 40 }]);
});

test("the DM's page: overlapping lights open the chooser beside the tap, inside a phone-width window, and a tap or the keyboard picks one", async () => {
  const grid = { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
  const stored = { version: 1, map: URL_START, grid, doorIds: [], lightIds: ["torch", "candle", "far"], vision: { ambient: "dark", walls: [], doors: [], windows: [],
    lights: [{ position: { x: 0.3, y: 0.6 }, brightFeet: 20, dimFeet: 40 }, { position: { x: 0.3, y: 0.6 }, brightFeet: 5, dimFeet: 10 }, { position: { x: 0.8, y: 0.2 }, brightFeet: 20, dimFeet: 40 }] } };
  const srv = server(stored), p = page(srv, "dm");
  p.ctx.catalog.maps[0].calibration = grid;
  p.window.innerWidth = 390; p.window.innerHeight = 700; // a phone
  const box = p.part("LightChoice"), items = [element("BUTTON"), element("BUTTON"), element("BUTTON")];
  box.offsetWidth = 240; box.offsetHeight = 150; box.kids = items; box.querySelector = sel => sel === "button" ? items[0] : null;
  await p.ctx.refreshMapConfiguration(URL_START);
  p.part("Open").onclick(); await settle();
  const S = () => p.panel.session.S, before = S().doc;
  const tap = (clientX, clientY) => { fire(p.svg, "pointerdown", { clientX, clientY, pointerType: "touch" }); fire(p.svg, "pointerup", { clientX, clientY, pointerType: "touch" }); };
  const pressOn = dataset => fire(box, "click", { target: { closest: sel => sel === "button" ? { dataset } : null } });
  assert.equal(box.hidden, true);
  tap(360, 180); // picture (300, 300): both lights
  assert.equal(box.hidden, false);
  assert.equal(S().ui.selection, null, "neither light is picked silently");
  assert.deepEqual([...box.innerHTML.matchAll(/data-light="([^"]+)">([^<]+)</g)].map(m => [m[1], m[2]]), [["torch", "Light 1: torch, column 7, row 7"], ["candle", "Light 2: candle, column 7, row 7"]]);
  assert.match(box.innerHTML, /data-light-cancel="">Cancel</);
  assert.deepEqual([box.style.left, box.style.top], ["142px", "188px"], "kept inside the 390 pixel window");
  assert.equal(items[0].focused, 1, "the keyboard starts on the first light");
  assert.equal(p.part("Hint").textContent, "Several lights are here. Choose one from the list, or press Escape.");
  // the arrow keys move between the entries and never reach the editor's nudge; Escape closes the chooser only
  p.document.activeElement = items[0];
  assert.equal(fire(box, "keydown", { key: "ArrowDown" }).propagation, true);
  assert.equal(items[1].focused, 1);
  p.document.activeElement = items[1];
  fire(box, "keydown", { key: "End" }); assert.equal(items[2].focused, 1);
  fire(box, "keydown", { key: "Escape" });
  assert.equal(box.hidden, true); assert.equal(S().ui.selection, null);
  // a tap on a light in the list selects it
  tap(360, 180);
  pressOn({ light: "candle" });
  assert.equal(box.hidden, true);
  assert.deepEqual(plain(S().ui.selection), { kind: "light", index: 1, id: "candle" });
  assert.equal(p.part("SelLightKind").value, "candle");
  // tapping the selected light again offers the list again; Cancel keeps the selection
  tap(360, 180);
  assert.equal(box.hidden, false);
  pressOn({});
  assert.equal(box.hidden, true);
  assert.equal(S().ui.selection.id, "candle");
  // one light: selected directly, no list
  tap(610, 80);
  assert.deepEqual(plain(S().ui.selection), { kind: "light", index: 2, id: "far" });
  assert.equal(box.hidden, true);
  assert.equal(S().doc, before, "choosing changes nothing in the drawing");
  assert.equal(srv.requests.filter(r => r.method === "POST").length, 0);
});

test("the panel's markup: a label for every field, text on every button, two lines of help, nothing from outside", () => {
  const html = read("client/index.html"), start = html.indexOf('<div id="mapEditor">'), block = html.slice(start, html.indexOf("</section>", start));
  for (const m of block.matchAll(/<(input|select) id="([^"]+)"/g)) assert.match(block, new RegExp("<label>[^<]+<" + m[1] + ' id="' + m[2] + '"'), m[2]);
  for (const m of block.matchAll(/<button[^>]*>([^<]*)<\/button>/g)) assert.ok(m[1].trim().length > 3, m[0]);
  assert.match(block, /Draw walls where heroes cannot see through\. Doors can be opened and closed during play[^<]*<br>[^<]+<\/p>/);
  for (const option of ["Grid crossings", "Half squares", "Square centres", "Off", "Bright", "Dim", "Dark"]) assert.ok(block.includes(">" + option + "</option>"), option);
  for (const id of ["mapEditorLightKind", "mapEditorSelLightKind"]) {
    const field = block.match(new RegExp('<label>Kind of light <select id="' + id + '">([^]*?)</select></label>'));
    assert.ok(field, id);
    assert.deepEqual([...field[1].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)<\/option>/g)].map(m => [m[1], m[2]]), [["candle", "Candle"], ["lamp", "Lamp"], ["torch", "Torch"], ["lantern", "Lantern"], ["custom", "Custom"]]);
  }
  assert.ok(block.indexOf('value="crossing"') < block.indexOf('value="half"'), "crossings first: the default");
  assert.doesNotMatch(block, /https?:|<img|<link|style=/);
  const css = read("client/style.css"), mine = css.slice(css.indexOf("/* the DM's wall, door and light editor"));
  assert.doesNotMatch(mine, /gradient|shadow|blur|animation|transition|url\(|@import|filter/);
  assert.match(mine, /:focus-visible/);
  assert.match(mine, /#board\.map-editing \.token \{[^}]*pointer-events: none/);
});

// ---------- a whole session on the real 00 Start picture ----------
test("a scripted session on the 00 Start picture: 12 walls, 2 doors and 3 lights, saved", async () => {
  const file = path.join(app, "../campaigns/halloween-haunted-mansion/Lairs/images/00 Start map.jpg");
  const source = read("server.js"), sizer = vm.createContext({ Buffer, fs });
  vm.runInContext(source.slice(source.indexOf("function imageDimensions("), source.indexOf("let catCache")), sizer);
  const size = plain(vm.runInContext("mapDimensions", sizer)(file));
  assert.ok(size.width > 300 && size.height > 300, "the picture's size was read: " + JSON.stringify(size));
  // the DM lined the grid up first: 24 and a bit squares across, starting a part-square in
  const sq = size.width / 24.5, grid = { squareSizePx: sq, offsetXPx: sq * 0.25, offsetYPx: sq * 0.4 };
  assert.ok(size.height > grid.offsetYPx + 13 * sq, "the room fits on the picture");
  const stored = { version: 1, map: URL_START, grid, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [] };
  const srv = server(plain(stored));
  const h = hosted(srv, { env: room(size.width, size.height, grid, { x: -83.25, y: 41.5, z: 1.85, stage: { left: 260, top: 48 } }) });
  const cross = (col, row) => [grid.offsetXPx + col * sq, grid.offsetYPx + row * sq];
  const wobble = i => [((i * 7) % 11 - 5) * sq / 30, ((i * 5) % 9 - 4) * sq / 30]; // clicks land near the crossing, not on it
  let n = 0;
  const tap = (col, row) => { const [x, y] = cross(col, row), [dx, dy] = wobble(n++); h.click(x + dx, y + dy); };
  // fourteen corners; the edges 3 -> 4 and 10 -> 11 are the doors
  const V = [[4, 4], [12, 4], [12, 6], [16, 6], [16, 7], [16, 10], [12, 10], [12, 12], [8, 12], [8, 10], [5, 10], [4, 10], [4, 8], [4, 6]];
  await h.panel.open();
  const tool = t => h.panel.dispatch(Editor.keyEvent(t)), stop = () => h.panel.dispatch(Editor.keyEvent("Escape"));
  tool("w"); for (const i of [0, 1, 2, 3]) tap(...V[i]); stop();
  tool("d"); tap(...V[3]); tap(...V[4]);
  tool("w"); for (const i of [4, 5, 6, 7, 8, 9, 10]) tap(...V[i]); stop();
  tool("d"); tap(...V[10]); tap(...V[11]);
  tool("w"); for (const i of [11, 12, 13, 0]) tap(...V[i]);
  h.panel.dispatch({ type: "dblclick" });
  tool("l");
  h.panel.dispatch({ type: "snap", mode: "centre" });
  h.panel.dispatch({ type: "radii", brightFeet: 15, dimFeet: 30 });
  for (const [col, row] of [[6, 6], [13, 8], [10, 10]]) { const [x, y] = cross(col + 0.5, row + 0.5); h.click(x + sq / 5, y - sq / 6); }
  h.panel.dispatch({ type: "ambient", value: "dark" });
  assert.equal(Editor.status(h.S()).text.split(" · ")[0], "12 walls, 2 doors, 0 windows, 3 lights, 0 areas");
  assert.equal(Editor.status(h.S()).warning, "");
  assert.equal(Editor.status(h.S()).fits, Core.budget(h.S().doc).maxLights - 3);

  assert.equal(await h.panel.save(), true);
  assert.equal(srv.requests.filter(r => r.method === "POST").length, 1);
  const sent = srv.requests.at(-1).body.configuration;
  assert.deepEqual(MapConfiguration.validateEnvelope(sent, URL_START), Object.fromEntries(Object.entries(sent).filter(([k,v])=>k!=="terrain"||v.length)));
  assert.deepEqual(sent.grid, grid, "the alignment is exactly as it was");
  assert.deepEqual([sent.vision.walls.length, sent.vision.doors.length, sent.vision.windows.length, sent.vision.lights.length], [12, 2, 0, 3]);
  assert.deepEqual(sent.doorIds.length + sent.lightIds.length, new Set([...sent.doorIds, ...sent.lightIds]).size);
  // every corner sits on its crossing and the outline is closed: each corner is the end of exactly two segments
  const ends = new Map();
  for (const s of [...sent.vision.walls, ...sent.vision.doors]) for (const p of [s.a, s.b]) ends.set(p.x + "," + p.y, (ends.get(p.x + "," + p.y) || 0) + 1);
  assert.equal(ends.size, 14);
  assert.deepEqual([...new Set(ends.values())], [2]);
  for (const [col, row] of V) {
    const [x, y] = cross(col, row);
    assert.ok([...ends.keys()].some(k => { const [px, py] = k.split(",").map(Number); return Math.abs(px * size.width - x) < 1e-6 && Math.abs(py * size.height - y) < 1e-6; }), "corner " + col + "," + row);
  }
  sent.vision.lights.forEach((l, i) => { const [x, y] = cross([6, 13, 10][i] + 0.5, [6, 8, 10][i] + 0.5); near(l.position.x * size.width, x); near(l.position.y * size.height, y); assert.deepEqual([l.brightFeet, l.dimFeet], [15, 30]); });
  // the room is closed to sight; opening a door opens only that door's view
  const norm = (col, row) => { const [x, y] = cross(col, row); return { x: x / size.width, y: y / size.height }; };
  const inside = norm(10.5, 8.5), byEast = norm(13.5, 6.5), east = norm(18.5, 6.5), bySouth = norm(4.5, 8.5), south = norm(4.5, 11.5), north = norm(8.5, 2.5);
  const g = { width: size.width, height: size.height, ...grid };
  const sees = (config, from, to) => Vision.createVision(config, g).lineOfSight(from, to);
  for (const from of [inside, byEast, bySouth]) for (const to of [east, south, north]) assert.equal(sees(sent.vision, from, to), false);
  const open = i => ({ ...sent.vision, doors: sent.vision.doors.map((d, j) => j === i ? { ...d, state: "open" } : d) });
  assert.equal(sees(open(0), byEast, east), true); assert.equal(sees(open(0), bySouth, south), false);
  assert.equal(sees(open(1), bySouth, south), true); assert.equal(sees(open(1), byEast, east), false);
  assert.equal(sees(open(0), byEast, bySouth), true, "inside the room nothing is in the way");
  // and the lights reach in the dark: the middle of the room is lit, a far corner of the map is not seen at all
  const engine = Vision.createVision(sent.vision, g);
  assert.notEqual(engine.classify({ position: inside, darkvisionFeet: 0 }, norm(13.5, 8.5)), "unseen");
  assert.equal(engine.classify({ position: inside, darkvisionFeet: 0 }, norm(20.5, 1.5)), "unseen");
});

test("opening the wall editor dismisses the monster card, closing does not", async () => {
  const p = page(server(), "dm");
  let calls = 0;
  p.ctx.dismissMonsterPanel = () => { calls++; };
  p.part("Open").onclick(); await settle();
  assert.ok(p.panel.session);
  assert.equal(calls, 1);
  p.part("Cancel").onclick();
  assert.equal(calls, 1);
});

test("wall checkboxes are one edit each, reject neither, and retain selection through history",()=>{
 const env=room(1000,500),wall={a:{x:.1,y:.5},b:{x:.9,y:.5}};
 const stored={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[wall],doors:[],windows:[],lights:[]}};
 const base=click(fresh(URL_START,stored),env,500,250);
 assert.deepEqual(Editor.panelModel(base).selection.wall,{oneWay:false,blocksSight:true,blocksMovement:true});
 for(const [flag,other,label,dash] of [["blocksSight","blocksMovement","Fence selected","14 5"],["blocksMovement","blocksSight","Curtain selected","1 5"]]){
  const S=send(base,env,{type:"wallFlag",flag,value:false});
  assert.equal(S.doc.past.length,1);
  assert.equal(Editor.panelModel(S).selection.label,label);
  assert.equal(Editor.panelModel(S).selection.wall[flag],false);
  const line=Editor.drawList(S,env).find(d=>d.role==="wall");
  assert.equal(line.stroke,Editor.COLOURS.wall);assert.equal(line.dash,dash);
  assert.ok(Editor.svgMarkup([line]).includes('stroke-dasharray="'+dash+'"'));
  const refused=send(S,env,{type:"wallFlag",flag:other,value:false});
  assert.equal(refused.doc,S.doc);
  assert.equal(Editor.status(refused).warning,"A wall must stop sight or movement.");
  const U=send(S,env,{type:"undo"});
  assert.equal(Editor.panelModel(U).selection.label,"Wall selected");
  assert.equal(send(U,env,{type:"redo"}).doc.current,S.doc.current);
  const T=send(S,env,{type:"wallFlag",flag,value:true});
  assert.deepEqual(vision(T).walls,[wall]);
 }
});

test("button and drawn openings preserve properties on every overlapping wall remnant",()=>{
 const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
 const wall=(a,b,flag)=>({a:{x:a,y:.5},b:{x:b,y:.5},blocks:"right",[flag]:false});
 const walls=[wall(.1,.9,"blocksSight"),wall(.8,.2,"blocksMovement")];
 const stored={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]}};
 const base=fresh(URL_START,stored);
 for(const kind of ["door","window"])for(const drawn of [false,true]){
  let S;
  if(drawn){S=send(base,env,{type:"tool",tool:kind});S=click(S,env,450,250);S=click(S,env,550,250);}
  else S=send(click(base,env,500,250),env,{type:kind==="door"?"split":"splitWindow"});
  const v=vision(S);assert.equal(v.walls.length,4);
  assert.equal(v.walls.filter(w=>w.blocksSight===false&&w.blocks==="right").length,2);
  assert.equal(v.walls.filter(w=>w.blocksMovement===false&&w.blocks==="right").length,2);
  assert.equal(v[kind+"s"].length,1);
  for(const flag of ["blocksSight","blocksMovement","blocks"])assert.equal(Object.hasOwn(v[kind+"s"][0],flag),false);
  assert.equal(S.doc.past.length,1);
  const U=send(S,env,{type:"undo"});assert.deepEqual(U.doc.current,base.doc.current);
  assert.equal(send(U,env,{type:"redo"}).doc.current,S.doc.current);
 }
});

test("room check uses movement boundaries and sight walls for lights",()=>{
 const env=room(1000,500),p=(x,y)=>({x,y});
 const corners=[p(.2,.2),p(.6,.2),p(.6,.8),p(.2,.8)];
 const walls=corners.map((a,i)=>({a,b:corners[(i+1)%4],...(i===0?{blocksSight:false}:{})}));
 const v={ambient:"bright",walls,doors:[],windows:[],lights:[{position:p(.4,.2),brightFeet:20,dimFeet:40}]};
 const check=Editor.roomCheck(v,env.grid,[]);
 assert.deepEqual(check.result,require("../engine/vision-check").check({config:v,grid:env.grid,arrival:[]}));
 assert.ok(check.result.findings.some(f=>f.code==="room-windows-only"));
 assert.ok(!check.result.findings.some(f=>f.code==="light-on-wall"));
 const sightOnly={...v,walls:walls.map((w,i)=>i===0?{a:w.a,b:w.b,blocksMovement:false}:w)};
 const other=Editor.roomCheck(sightOnly,env.grid,[]);
 assert.ok(other.result.findings.some(f=>f.code==="light-on-wall"));
 assert.ok(!other.result.findings.some(f=>f.code==="room-windows-only"||f.code==="room-no-door"));
});

test("DM wall controls reflect rejected edits, one-way sight and saved flags",async()=>{
 const stored={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[{a:{x:.1,y:.5},b:{x:.9,y:.5},blocks:"left"}],doors:[],windows:[],lights:[]}};
 const srv=server(stored),p=page(srv,"dm");
 p.part("Open").onclick();await settle();
 const at={clientX:460,clientY:155};fire(p.svg,"pointerdown",at);fire(p.svg,"pointerup",at);
 assert.equal(p.part("StopsSight").checked,true);assert.equal(p.part("StopsMovement").checked,true);
 const change=(k,value)=>{p.part(k).checked=value;fire(p.part(k),"change");};
 change("StopsSight",false);
 assert.equal(p.part("Selected").textContent,"Fence selected");
 assert.equal(p.part("OneWay").disabled,true);assert.equal(p.part("Flip").disabled,true);
 assert.ok(!plain(p.ctx.MapEditor.drawList(p.panel.session.S,{grid:{width:1000,height:500,squareSizePx:50},rect:{width:500}})).some(d=>d.role==="one-way"));
 change("StopsMovement",false);
 assert.equal(p.part("StopsMovement").checked,true);
 assert.equal(p.part("Message").textContent,"A wall must stop sight or movement.");
 p.part("Undo").onclick();assert.equal(p.part("StopsSight").checked,true);
 assert.equal(p.part("OneWay").disabled,false);assert.equal(p.part("OneWay").checked,true);
 p.part("Redo").onclick();assert.equal(p.part("StopsSight").checked,false);
 p.part("Save").onclick();await settle();
 assert.deepEqual(srv.configuration.vision.walls,[{...stored.vision.walls[0],blocksSight:false}]);
});

test("Area tool closes by Enter, double click or first corner, cancels and refuses invalid polygons",()=>{
 const env=room(1000,500);
 for(const finish of ["Enter","dblclick","first"]){
  let S=key(fresh(),env,"a");
  for(const [x,y] of [[102,102],[402,102],[402,302],[102,302]])S=click(S,env,x,y);
  S=finish==="Enter"?key(S,env,"Enter"):finish==="dblclick"?send(S,env,{type:"dblclick"}):click(S,env,100,100);
  assert.equal(S.doc.current.terrain.length,1);assert.equal(S.doc.past.length,1);
  assert.deepEqual(S.doc.current.terrain[0].points,[{x:.1,y:.2},{x:.4,y:.2},{x:.4,y:.6},{x:.1,y:.6}]);
  assert.equal(Editor.panelModel(S).selection.label,"Difficult ground selected");
  assert.equal(Editor.status(S).areas,1);
 }
 let S=key(fresh(),env,"a");S=click(S,env,100,100);S=click(S,env,400,100);
 S=key(S,env,"Enter");assert.equal(Editor.status(S).warning,"A terrain area needs 3 to 32 points.");
 S=key(S,env,"Escape");assert.equal(S.ui.chain,null);assert.equal(S.doc.past.length,0);
 for(const [x,y] of [[100,100],[400,300],[400,100],[100,300]])S=click(S,env,x,y);
 S=key(S,env,"Enter");assert.equal(Editor.status(S).warning,"Terrain edges must not cross or touch each other.");
 assert.equal(S.doc.past.length,0);
});

test("area selection, flags, label, strokes, dragging, nudge, deletion and history",()=>{
 const env=room(1000,500);let S=key(fresh(),env,"a");
 for(const [x,y] of [[100,100],[400,100],[400,300],[100,300]])S=click(S,env,x,y);
 S=key(S,env,"Enter");
 const flag=(s,flag,value)=>send(s,env,{type:"areaFlag",flag,value});
 const shape=s=>Editor.drawList(s,env).find(x=>x.role==="area");
 assert.equal(shape(S).stroke,"#ffb020");
 const refused=flag(S,"difficultTerrain",false);assert.equal(refused.doc,S.doc);assert.equal(Editor.status(refused).warning,"A terrain area needs at least one property.");
 S=flag(S,"obscured",true);assert.equal(shape(S).stroke,"#64748b");assert.equal(shape(S).dash,"9 4");
 S=flag(S,"hazard",true);assert.equal(shape(S).stroke,"#ff4d4d");assert.equal(shape(S).dash,"9 4");
 assert.match(Editor.panelModel(S).selection.label,/difficult terrain, obscured, hazard/);
 S=send(S,env,{type:"areaLabel",value:"Marsh"});assert.equal(Editor.panelModel(S).selection.area.label,"Marsh");
 assert.match(Editor.svgMarkup([shape(S)]),/fill-opacity="0.22"/);
 const before=S.doc;S=drag(S,env,[250,200],[300,250]);assert.equal(S.doc.past.length,before.past.length+1);
 near(S.doc.current.terrain[0].points[0].x,.15);
 S=drag(S,env,[150,150],[200,150]);near(S.doc.current.terrain[0].points[0].x,.2);
 const prior=S.doc;S=key(S,env,"ArrowRight");near(S.doc.current.terrain[0].points[0].x,.25);
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current,prior.current);
 S=key(S,env,"y",{ctrl:true});near(S.doc.current.terrain[0].points[0].x,.25);
 S=key(S,env,"Delete");assert.equal(S.doc.current.terrain,undefined);
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current.terrain.length,1);
});

test("terrain is sent explicitly, stays through keep editing, and removal sends an empty list",async()=>{
 const srv=server(null),h=hosted(srv);await h.panel.open();
 h.panel.dispatch({type:"tool",tool:"area"});
 for(const [x,y] of [[100,100],[400,100],[400,300]])h.click(x,y);
 h.panel.dispatch({type:"finishArea"});
 assert.equal(await h.panel.save(true),true);
 assert.equal(srv.configuration.terrain.length,1);assert.equal(h.panel.dirty(),false);
 const reopened=hosted(srv);await reopened.panel.open();assert.deepEqual(reopened.S().doc.current.terrain,srv.configuration.terrain);
 h.panel.dispatch({type:"delete"});assert.equal(await h.panel.save(true),true);
 assert.deepEqual(srv.requests.filter(r=>r.method==="POST").at(-1).body.configuration.terrain,[]);
 assert.equal(srv.configuration.terrain,undefined);
 assert.equal(h.panel.dirty(),false);
 const player=hosted(srv,{dm:false});assert.equal(await player.panel.open(),false);assert.deepEqual(player.panel.drawList(h.env),[]);
});

test("DM area panel uses the browser validator and saves flags and label",async()=>{
 const srv=server(null),p=page(srv,"dm");
 p.part("Open").onclick();await settle();
 p.panel.dispatch({type:"tool",tool:"area"});
 for(const [clientX,clientY] of [[260,80],[410,80],[410,180]]){fire(p.svg,"pointerdown",{clientX,clientY});fire(p.svg,"pointerup",{clientX,clientY});}
 fire(p.document,"keydown",{key:"Enter"});
 assert.equal(p.part("AreaFields").hidden,false);assert.equal(p.part("DifficultTerrain").checked,true);
 p.part("DifficultTerrain").checked=false;fire(p.part("DifficultTerrain"),"change");assert.equal(p.part("DifficultTerrain").checked,true);
 p.part("Hazard").checked=true;fire(p.part("Hazard"),"change");
 p.part("AreaLabel").value="Bog";fire(p.part("AreaLabel"),"change");
 p.part("SaveKeep").onclick();await settle();
 assert.equal(srv.configuration.terrain[0].label,"Bog");assert.equal(srv.configuration.terrain[0].hazard,true);
 assert.match(p.svg.innerHTML,/<polygon /);
});

function liveDoorSetup(){
 return {version:1,map:URL_START,doorIds:["front","back"],lightIds:[],vision:{ambient:"bright",walls:[],windows:[],lights:[],
  doors:[{a:{x:.1,y:.2},b:{x:.2,y:.2},state:"closed"},{a:{x:.3,y:.2},b:{x:.4,y:.2},state:"closed"}]}};
}
test("live door changes update the selected door without dirtying or adding history",async()=>{
 const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();
 h.click(150,100);const selection=h.S().ui.selection;
 srv.configuration.vision.doors[0].state="open";
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 assert.equal(h.S().doc.current.vision.doors[0].state,"open");
 assert.deepEqual(h.S().ui.selection,selection);
 assert.equal(Editor.panelModel(h.S()).selection.label,"Door selected (open)");
 assert.equal(Editor.panelModel(h.S()).selection.door.label,"Close this door");
 assert.equal(h.S().doc.past.length,0);assert.equal(h.panel.dirty(),false);
 assert.equal(h.panel.notice,"");assert.equal(await h.panel.save(true),true);
 assert.equal(srv.configuration.vision.doors[0].state,"open");
});
test("live states survive undo and redo of unsaved geometry and an unrelated room notification",async()=>{
 const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();
 h.panel.dispatch({type:"ambient",value:"dim"});
 h.panel.dispatch({type:"tool",tool:"light"});h.click(450,350);
 h.panel.dispatch({type:"undo"});
 const before=h.S(),other=plain(srv.configuration);other.vision.doors[0].state="open";
 h.panel.configurationLoaded("/content/Lairs/images/other.jpg",{configuration:other});
 assert.equal(h.S(),before);
 srv.configuration.vision.doors[0].state="open";
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 assert.equal(h.S().doc.past.length,before.doc.past.length);assert.equal(h.S().doc.future.length,before.doc.future.length);
 assert.equal(h.S().doc.current.vision.ambient,"dim");assert.equal(h.panel.dirty(),true);
 h.panel.dispatch({type:"redo"});assert.equal(h.S().doc.current.vision.lights.length,1);
 assert.equal(h.S().doc.current.vision.doors[0].state,"open");
 h.panel.dispatch({type:"undo"});h.panel.dispatch({type:"undo"});
 assert.equal(h.panel.dirty(),false);assert.equal(h.S().doc.current.vision.doors[0].state,"open");
});
test("mixed external edits warn and refuse both save modes without asking",async()=>{
 const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();
 h.click(350,100);h.panel.dispatch({type:"door"});
 h.panel.dispatch({type:"ambient",value:"dim"});
 srv.configuration.vision.walls.push({a:{x:.5,y:.5},b:{x:.7,y:.5}});
 srv.configuration.vision.doors[0].state="open";
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 assert.equal(h.panel.notice,"This room was changed elsewhere; use Copy my drawing before you close and reopen the editor to save again.");
 assert.equal(h.S().doc.current.vision.doors[0].state,"closed");
 assert.equal(h.S().doc.current.vision.walls.length,0);
 const before=h.S().doc,stored=plain(srv.configuration),count=srv.requests.length;
 for(const keep of [false,true]){
  assert.equal(await h.panel.save(keep),false);assert.equal(h.S().doc,before);
  assert.equal(Editor.status(h.S()).warning,h.panel.notice);assert.equal(h.open,true);
 }
 assert.equal(srv.requests.length,count);assert.deepEqual(srv.configuration,stored);
 assert.deepEqual(h.asked,[]);assert.equal(h.panel.dirty(),true);
});
test("save reads doors even when the notification has not arrived and refuses unknown door additions",async()=>{
 const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();
 srv.configuration.vision.doors[0].state="open";
 assert.equal(await h.panel.save(true),true);
 assert.equal(srv.configuration.vision.doors[0].state,"open");
 srv.configuration.doorIds.push("new-door");srv.configuration.vision.doors.push({a:{x:.6,y:.2},b:{x:.7,y:.2},state:"open"});
 h.panel.dispatch({type:"ambient",value:"dim"});
 const count=srv.requests.filter(r=>r.method==="POST").length;
 assert.equal(await h.panel.save(),false);
 assert.equal(srv.requests.filter(r=>r.method==="POST").length,count);
 assert.equal(Editor.status(h.S()).warning,"This room was changed elsewhere; use Copy my drawing before you close and reopen the editor to save again.");
 assert.equal(h.panel.dirty(),true);assert.deepEqual(h.asked,[]);
});
test("opening a secret door elsewhere removes its secret flag without a local edit",async()=>{
 const setup=liveDoorSetup();setup.vision.doors[0].secret=true;
 const srv=server(setup),h=hosted(srv);await h.panel.open();
 srv.configuration.vision.doors[0].state="open";delete srv.configuration.vision.doors[0].secret;
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 assert.equal(h.S().doc.current.vision.doors[0].state,"open");
 assert.equal(Object.hasOwn(h.S().doc.current.vision.doors[0],"secret"),false);
 assert.equal(h.panel.dirty(),false);assert.equal(h.panel.notice,"");
});

test("wall presets apply to each new wall and room or perimeter as one edit without changing old walls",()=>{
 const env=room(1000,500);
 for(const [kind,flags,label] of [["wall",{},"Wall selected"],["fence",{blocksSight:false},"Fence selected"],["curtain",{blocksMovement:false},"Curtain selected"]]){
  let S=fresh();S=send(S,env,{type:"wallKind",value:kind});
  assert.equal(Editor.dirty(S),false);assert.equal(S.doc.past.length,0);
  S=key(S,env,"w");S=click(S,env,100,100);S=click(S,env,300,100);S=click(S,env,300,200);
  assert.equal(S.doc.past.length,2);
  assert.deepEqual(vision(S).walls.map(({a,b,...rest})=>rest),[flags,flags]);
  S=click(key(S,env,"v"),env,200,100);assert.equal(Editor.panelModel(S).selection.label,label);
  const prior=S.doc;S=key(S,env,"r");S=click(S,env,400,250);S=click(S,env,600,400);
  assert.equal(S.doc.past.length,prior.past.length+1);
  assert.deepEqual(vision(S).walls.slice(2).map(({a,b,...rest})=>rest),Array(4).fill(flags));
  S=send(S,env,{type:"outline"});assert.equal(vision(S).walls.length,10);
  assert.deepEqual(vision(S).walls.slice(6).map(({a,b,...rest})=>rest),Array(4).fill(flags));
  const before=S.doc;S=send(S,env,{type:"wallKind",value:"wall"});assert.equal(S.doc,before);
  assert.equal(Object.hasOwn(Core.toEnvelope(S.doc),"wallKind"),false);
 }
});

test("cutting an existing fence uses its own properties, not the next wall preset",()=>{
 const env=room(1000,500);let S=fresh();
 S=send(S,env,{type:"wallKind",value:"fence"});S=key(S,env,"w");S=click(S,env,100,100);S=click(S,env,500,100);
 S=send(S,env,{type:"wallKind",value:"curtain"});S=click(key(S,env,"v"),env,300,100);
 S=send(S,env,{type:"split"});
 assert.equal(vision(S).doors.length,1);assert.equal(vision(S).walls.length,2);
 assert.ok(vision(S).walls.every(w=>w.blocksSight===false&&!Object.hasOwn(w,"blocksMovement")));
});

test("area presets set only existing properties and editable default labels",()=>{
 const env=room(1000,500);
 for(const [kind,label,flags] of [["difficult","Difficult ground",[true,false,false]],["hazard","Hazard",[false,false,true]],["obscured","Obscured",[false,true,false]]]){
  let S=send(fresh(),env,{type:"areaKind",value:kind});
  assert.equal(Editor.dirty(S),false);
  S=key(S,env,"a");for(const [x,y] of [[100,100],[400,100],[400,300]])S=click(S,env,x,y);
  S=key(S,env,"Enter");
  const a=S.doc.current.terrain[0];assert.deepEqual([a.difficultTerrain,a.obscured,a.hazard],flags);
  assert.equal(a.label,label);assert.equal(Editor.panelModel(S).selection.label,label+" selected");
  assert.equal(S.doc.past.length,1);assert.deepEqual(Object.keys(a).sort(),["difficultTerrain","hazard","label","obscured","points"]);
  S=send(S,env,{type:"areaLabel",value:"Custom"});assert.equal(S.doc.current.terrain[0].label,"Custom");
  assert.equal(Editor.panelModel(S).selection.label,label+" selected");
  const flag=kind==="hazard"?"obscured":"hazard";
  S=send(S,env,{type:"areaFlag",flag,value:true});assert.match(Editor.panelModel(S).selection.label,/^Area selected \(/);
  S=send(S,env,{type:"undo"});assert.equal(Editor.panelModel(S).selection.label,label+" selected");
  assert.equal(Object.hasOwn(Core.toEnvelope(S.doc),"areaKind"),false);
 }
});

test("wall and area Kind controls remember choices in the one preference key and default invalid values",async()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const srv=server(null),p=page(srv,"dm",storage);
 p.part("Open").onclick();await settle();
 assert.equal(p.part("WallPreset").hidden,true);assert.equal(p.part("AreaPreset").hidden,true);
 p.panel.dispatch({type:"tool",tool:"wall"});assert.equal(p.part("WallPreset").hidden,false);
 p.part("WallKind").value="fence";fire(p.part("WallKind"),"change");
 p.panel.dispatch({type:"tool",tool:"room"});assert.equal(p.part("WallPreset").hidden,false);
 p.panel.dispatch({type:"tool",tool:"area"});assert.equal(p.part("WallPreset").hidden,true);assert.equal(p.part("AreaPreset").hidden,false);
 p.part("AreaKind").value="hazard";fire(p.part("AreaKind"),"change");
 assert.equal(values.size,1);assert.equal(p.panel.dirty(),false);
 const q=page(srv,"dm",storage);q.part("Open").onclick();await settle();
 assert.equal(q.panel.session.S.ui.tool,"select");assert.equal(q.part("WallKind").value,"fence");assert.equal(q.part("AreaKind").value,"hazard");
 const r=page(srv,"dm",{getItem:()=>JSON.stringify({wallKind:"constructor",areaKind:"bad"})});
 r.part("Open").onclick();await settle();
 assert.equal(r.part("WallKind").value,"wall");assert.equal(r.part("AreaKind").value,"difficult");
});

test("duplicate shortcut copies each supported selection one square and selects the copy",()=>{
 const env=room(1000,500);
 const wall={a:{x:.1,y:.2},b:{x:.3,y:.2},blocksMovement:false,blocks:"left"};
 const window={a:{x:.1,y:.4},b:{x:.3,y:.4}};
 const light={position:{x:.2,y:.6},brightFeet:15,dimFeet:30};
 const area={points:[{x:.5,y:.2},{x:.7,y:.2},{x:.7,y:.4}],label:"Smoke",difficultTerrain:false,obscured:true,hazard:true};
 const stored={version:1,map:URL_START,doorIds:[],lightIds:["lamp"],terrain:[area],vision:{ambient:"bright",walls:[wall],doors:[],windows:[window],lights:[light]}};
 for(const [kind,x,y] of [["wall",200,100],["window",200,200],["light",200,300],["area",650,125]]){
  let S=click(fresh(URL_START,stored),env,x,y);
  assert.equal(S.ui.selection.kind,kind);
  S=send(S,env,{type:"snap",mode:"none"});
  const before=S.doc;
  assert.deepEqual(Editor.keyEvent("d",{ctrl:true}),{type:"duplicate"});
  S=key(S,env,"d",{ctrl:true});
  assert.equal(S.doc.past.length,1);assert.equal(S.ui.selection.kind,kind);assert.equal(S.ui.selection.index,1);
  const list=kind==="area"?S.doc.current.terrain:vision(S)[kind+"s"];
  const original=list[0],copy=list[1];
  const points=item=>item.points|| (item.position?[item.position]:[item.a,item.b]);
  points(original).forEach((p,i)=>{near(points(copy)[i].x-p.x,.05);near(points(copy)[i].y-p.y,.1);});
  const props=({a,b,points,position,...rest})=>rest;
  assert.deepEqual(props(copy),props(original));
  if(kind==="light")assert.notEqual(S.doc.current.lightIds[0],S.doc.current.lightIds[1]);
  S=send(S,env,{type:"undo"});assert.equal(S.doc.current,before.current);
  S=send(S,env,{type:"redo"});assert.equal((kind==="area"?S.doc.current.terrain:vision(S)[kind+"s"]).length,2);
 }
});

test("duplicate button and shortcut work on the DM page but not for doors",async()=>{
 const srv=server(liveDoorSetup()),p=page(srv,"dm");
 p.part("Open").onclick();await settle();
 const button=p.part("Selection").kids.find(b=>b.dataset.action==="duplicate");
 const clickAt=(clientX,clientY)=>{fire(p.svg,"pointerdown",{clientX,clientY});fire(p.svg,"pointerup",{clientX,clientY});};
 clickAt(285,80);assert.equal(button.hidden,true);
 assert.match(p.part("Hint").textContent,/Doors cannot be duplicated/);
 const before=p.panel.session.S.doc;fire(p.document,"keydown",{key:"d",ctrlKey:true});
 assert.equal(p.panel.session.S.doc,before);
 p.panel.dispatch({type:"tool",tool:"light"});clickAt(410,180);
 assert.equal(button.hidden,false);
 fire(p.part("Selection"),"click",{target:{closest:()=>button}});
 assert.equal(p.panel.session.S.doc.current.vision.lights.length,2);
 assert.equal(p.panel.session.S.ui.selection.index,1);
 assert.equal(fire(p.document,"keydown",{key:"d",ctrlKey:true}).default,true);
 assert.equal(p.panel.session.S.doc.current.vision.lights.length,3);
});

function groupSetup(){
 const e=liveDoorSetup();e.vision.walls=[{a:{x:.1,y:.4},b:{x:.3,y:.4}},{a:{x:.1,y:.6},b:{x:.3,y:.6}}];
 e.vision.lights=[{position:{x:.5,y:.5},brightFeet:5,dimFeet:10}];e.lightIds=["lamp"];
 return e;
}
test("Shift-click toggles selection, highlights a group without handles and plain clicks clear or select one",()=>{
 const env=room(1000,500),base=fresh(URL_START,groupSetup());
 let S=click(base,env,200,200);S=click(S,env,200,300,{shift:true});S=click(S,env,500,250,{shift:true});
 assert.equal(Editor.panelModel(S).selection.label,"3 items selected (2 walls, 1 light)");
 assert.equal(Editor.drawList(S,env).filter(x=>x.selected).length,3);
 assert.equal(Editor.drawList(S,env).some(x=>x.role==="handle"),false);
 assert.equal(S.doc,base.doc);
 S=click(S,env,500,250,{shift:true});assert.equal(Editor.panelModel(S).selection.label,"2 items selected (2 walls)");
 S=click(S,env,200,200);assert.equal(S.ui.selection.kind,"wall");assert.equal(Editor.drawList(S,env).filter(x=>x.role==="handle").length,2);
 S=click(S,env,200,300,{shift:true});S=click(S,env,900,450);assert.equal(S.ui.selection,null);
 S=click(S,env,200,200);S=click(S,env,200,300,{shift:true});S=key(S,env,"Escape");assert.equal(S.ui.selection,null);
});
test("group drag and nudge keep common snapped offsets and undo restores group after deletion",()=>{
 const env=room(1000,500),base=fresh(URL_START,groupSetup());
 let S=click(base,env,200,200);S=click(S,env,150,100,{shift:true});S=click(S,env,500,250,{shift:true});
 const refs=S.ui.selection;
 S=drag(S,env,[200,200],[251,251]);
 assert.deepEqual(S.ui.selection,refs);assert.equal(S.doc.past.length,1);
 near(vision(S).walls[0].a.x,.15);near(vision(S).doors[0].a.x,.15);near(vision(S).lights[0].position.x,.55);
 S=key(S,env,"ArrowDown");assert.equal(S.doc.past.length,2);
 near(vision(S).doors[0].a.y,.4);assert.equal(S.doc.current.doorIds[0],"front");
 const before=S.doc;S=key(S,env,"Delete");assert.equal(S.doc.past.length,3);assert.equal(S.ui.selection,null);
 assert.equal(vision(S).walls.length,1);assert.equal(vision(S).doors.length,1);assert.equal(vision(S).lights.length,0);
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current,before.current);assert.deepEqual(S.ui.selection,refs);
 S=key(S,env,"z",{ctrl:true});assert.deepEqual(S.ui.selection,refs);near(vision(S).doors[0].a.y,.3);
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current,base.doc.current);assert.deepEqual(S.ui.selection,refs);
 S=key(S,env,"y",{ctrl:true});assert.deepEqual(S.ui.selection,refs);
});
test("mixed group panel hides property fields but retains Duplicate and Delete",async()=>{
 const p=page(server(groupSetup()),"dm");p.part("Open").onclick();await settle();
 const at=(clientX,clientY,shiftKey=false)=>{fire(p.svg,"pointerdown",{clientX,clientY,shiftKey});fire(p.svg,"pointerup",{clientX,clientY,shiftKey});};
 at(310,130);at(310,180,true);at(460,155,true);
 assert.equal(p.part("Selected").textContent,"3 items selected (2 walls, 1 light)");
 for(const k of ["DoorKinds","WallKinds","LightFields","AreaFields"])assert.equal(p.part(k).hidden,true);
 for(const b of p.part("Selection").kids)assert.equal(b.hidden,!["delete","duplicate","splitCrossings"].includes(b.dataset.action));
 for(const k of ["BulkWall","BulkArea","BulkDoor","BulkLight"])assert.equal(p.part(k).hidden,true);
 const before=p.panel.session.S.doc;fire(p.document,"keydown",{key:"d",ctrlKey:true});assert.equal(p.panel.session.S.doc.current.vision.walls.length,4);
 p.part("Undo").onclick();assert.equal(p.panel.session.S.doc.current,before.current);
 fire(p.document,"keydown",{key:"Delete"});assert.equal(p.panel.session.S.doc.current.vision.walls.length,0);
 p.part("Undo").onclick();assert.equal(p.part("Selected").textContent,"3 items selected (2 walls, 1 light)");
});

test("Find item uses one-based drawing order and selects the exact covered wall even when lines overlap",()=>{
 const env=room(1000,500),e=groupSetup();
 e.vision.walls=[{a:{x:.1,y:.4},b:{x:.6,y:.4}},{a:{x:.1,y:.6},b:{x:.3,y:.6}},{a:{x:.2,y:.4},b:{x:.3,y:.4}}];
 e.vision.windows=[{a:{x:.7,y:.4},b:{x:.8,y:.4}}];
 e.terrain=[{points:[{x:.6,y:.6},{x:.8,y:.6},{x:.8,y:.8}],difficultTerrain:true,obscured:false,hazard:false}];
 const base=fresh(URL_START,e);
 let S=click(base,env,200,200);S=click(S,env,200,300,{shift:true});
 for(const [value,kind,index,id] of [["  WaLL 3 ","wall",2],["Door 2","door",1,"back"],["Window 1","window",0],["Light 1","light",0,"lamp"],["Area 1","area",0]]){
  S=send(S,env,{type:"find",value});
  assert.deepEqual(S.ui.selection,{kind,index,...(id?{id}:{})});
  assert.equal(Editor.panelModel(S).selection.number,index+1);
  assert.equal(Editor.panelModel(S).selection.itemName,kind[0].toUpperCase()+kind.slice(1)+" "+(index+1));
  assert.equal(Editor.drawList(S,env).filter(d=>d.selected).length,1);
  assert.equal(S.doc,base.doc);assert.equal(Editor.dirty(S),false);
 }
 for(const value of ["Wall 0","Wall -1","Wall 1.5","constructor 1","Wall 999","Wall 999999999999999999999"]){
  const invalid=send(S,env,{type:"find",value});assert.equal(invalid.doc,base.doc);
  assert.deepEqual(invalid.ui.selection,S.ui.selection);assert.ok(Editor.status(invalid).warning);
 }
 S=send(S,env,{type:"find",value:"Wall 1"});S=send(S,env,{type:"delete"});
 S=send(S,env,{type:"find",value:"Wall 2"});assert.deepEqual(vision(S).walls[S.ui.selection.index],e.vision.walls[2]);
 S=send(S,env,{type:"undo"});S=send(S,env,{type:"find",value:"Wall 3"});assert.deepEqual(vision(S).walls[S.ui.selection.index],e.vision.walls[2]);
});

test("Find item button and Enter select geometry and show its number separately from existing wording",async()=>{
 const p=page(server(groupSetup()),"dm");p.part("Open").onclick();await settle();
 p.part("FindItem").value="Wall 2";p.part("FindButton").onclick();
 assert.equal(p.part("Selected").textContent,"Wall selected");assert.equal(p.part("SelectedNumber").textContent,"Wall 2");
 assert.equal(p.part("SelectedNumber").hidden,false);
 p.part("FindItem").value="Door 1";fire(p.part("FindItem"),"keydown",{key:"Enter"});
 assert.equal(p.part("Selected").textContent,"Door selected (closed)");assert.equal(p.part("SelectedNumber").textContent,"Door 1");
 p.panel.dispatch({type:"find",value:"Door 99"});assert.match(p.part("Message").textContent,/does not exist/);
 assert.equal(p.part("SelectedNumber").textContent,"Door 1");assert.equal(p.panel.dirty(),false);
});

test("revision follows the read used for live door reconciliation and successful save replies",async()=>{
 const srv=server(liveDoorSetup()),fetch=srv.fetch;
 let revision="a".repeat(64),nextRevision="c".repeat(64);
 srv.fetch=async(url,o)=>{
  if(o?.method==="POST")assert.equal(JSON.parse(o.body).revision,revision);
  const r=await fetch(url,o);
  if(r.ok&&o?.method==="POST")revision=nextRevision;
  return {...r,json:async()=>({...await r.json(),revision})};
 };
 const h=hosted(srv);await h.panel.open();assert.equal(h.panel.session.revision,revision);
 h.panel.dispatch({type:"ambient",value:"dim"});
 revision="b".repeat(64);srv.configuration.vision.doors[0].state="open";
 assert.equal(await h.panel.save(true),true);
 assert.equal(srv.configuration.vision.doors[0].state,"open");
 assert.equal(srv.requests.at(-1).body.revision,"b".repeat(64));
 assert.equal(h.panel.session.revision,nextRevision);
 assert.equal(h.panel.dirty(),false);
});
test("409 revision conflict preserves drawing and exact server message for either save",async()=>{
 for(const keep of [false,true]){
  const srv=server(liveDoorSetup()),fetch=srv.fetch,revision="a".repeat(64);
  const words="This room was changed elsewhere. Reopen the editor before saving.";
  srv.fetch=async(url,o)=>{
   if(o?.method==="POST"){
    assert.equal(JSON.parse(o.body).revision,revision);
    return {ok:false,status:409,text:async()=>words};
   }
   const r=await fetch(url,o);return {...r,json:async()=>({...await r.json(),revision})};
  };
  const h=hosted(srv);await h.panel.open();h.panel.dispatch({type:"ambient",value:"dim"});
  const before=h.S().doc;assert.equal(await h.panel.save(keep),false);
  assert.equal(h.S().doc,before);assert.equal(h.panel.dirty(),true);assert.equal(h.open,true);
  assert.equal(Editor.status(h.S()).warning,words);assert.deepEqual(h.asked,[]);
 }
});
test("older server without revision omits it from saves",async()=>{
 const srv=server(null),h=hosted(srv);await h.panel.open();h.panel.dispatch({type:"ambient",value:"dim"});
 assert.equal(await h.panel.save(true),true);assert.equal(Object.hasOwn(srv.requests.at(-1).body,"revision"),false);
});

test("drag box selects fully enclosed geometry, including light centres, and not crossing lines",()=>{
 const env=room(1000,500),e=groupSetup();
 e.vision.walls=[{a:{x:.1,y:.4},b:{x:.3,y:.4}},{a:{x:.1,y:.6},b:{x:.7,y:.6}}];
 e.vision.windows=[{a:{x:.2,y:.25},b:{x:.3,y:.25}}];
 e.terrain=[{points:[{x:.2,y:.3},{x:.35,y:.3},{x:.35,y:.45}],difficultTerrain:true,obscured:false,hazard:false}];
 const base=fresh(URL_START,e);
 let S=send(base,env,{type:"down",...at(env,50,75)});
 S=send(S,env,{type:"move",...at(env,550,350)});
 const lines=Editor.drawList(S,env).filter(d=>d.role==="selection-box");
 assert.equal(lines.length,4);assert.ok(lines.every(d=>d.dash==="6 4"));
 S=send(S,env,{type:"up",...at(env,550,350)});
 assert.equal(Editor.panelModel(S).selection.label,"6 items selected (1 wall, 2 doors, 1 window, 1 light, 1 area)");
 assert.equal(Editor.drawList(S,env).some(d=>d.role==="selection-box"),false);
 assert.equal(S.doc,base.doc);assert.equal(Editor.dirty(S),false);
 const reverse=drag(base,env,[550,350],[50,75]);assert.deepEqual(reverse.ui.selection,S.ui.selection);
 S=click(S,env,900,450);assert.equal(S.ui.selection,null);
});
test("shift box adds without duplicates, Ctrl+A selects every item, Escape clears",()=>{
 const env=room(1000,500),base=fresh(URL_START,groupSetup());
 let S=click(base,env,500,250);
 S=drag(S,env,[50,75],[450,350],{shift:true});
 assert.equal(Editor.panelModel(S).selection.label,"5 items selected (2 walls, 2 doors, 1 light)");
 const refs=S.ui.selection;
 S=drag(S,env,[50,75],[450,350],{shift:true});assert.deepEqual(S.ui.selection,refs);
 S=click(S,env,900,450,{shift:true});assert.equal(S.ui.selection,null);
 S=key(S,env,"a",{ctrl:true});assert.equal(Editor.panelModel(S).selection.label,"5 items selected (2 walls, 2 doors, 1 light)");
 S=key(S,env,"Escape");assert.equal(S.ui.selection,null);
 S=send(S,env,{type:"down",...at(env,50,75)});
 S=send(S,env,{type:"move",...at(env,450,350)});
 S=key(S,env,"Escape");assert.equal(S.ui.selection,null);
 assert.equal(Editor.drawList(S,env).some(d=>d.role==="selection-box"),false);
 assert.equal(S.doc,base.doc);
});
test("browser drag box and Ctrl+A respect editor keyboard focus",async()=>{
 const p=page(server(groupSetup()),"dm");p.part("Open").onclick();await settle();
 fire(p.svg,"pointerdown",{clientX:235,clientY:67.5});
 fire(p.svg,"pointermove",{clientX:435,clientY:205});
 assert.match(p.svg.innerHTML,/stroke-dasharray="6 4"/);
 fire(p.svg,"pointerup",{clientX:435,clientY:205});
 assert.equal(p.part("Selected").textContent,"4 items selected (2 walls, 2 doors)");
 p.document.activeElement=p.part("FindItem");
 assert.equal(fire(p.document,"keydown",{key:"a",ctrlKey:true}).default,false);
 p.document.activeElement=null;
 assert.equal(fire(p.document,"keydown",{key:"a",ctrlKey:true}).default,true);
 assert.equal(p.part("Selected").textContent,"5 items selected (2 walls, 2 doors, 1 light)");
 fire(p.document,"keydown",{key:"Escape"});assert.equal(p.part("Selection").hidden,true);
 assert.equal(p.panel.dirty(),false);
});

test("homogeneous group controls expose mixed values and change all with one undo step",()=>{
 const env=room(1000,500),e=groupSetup();e.vision.walls[1].blocksSight=false;
 let S=click(fresh(URL_START,e),env,200,200);S=click(S,env,200,300,{shift:true});
 const selection=S.ui.selection,before=S.doc;
 assert.equal(Editor.panelModel(S).selection.bulk.blocksSight,null);
 S=send(S,env,{type:"bulkFlag",kind:"wall",flag:"blocksSight",value:true});
 assert.ok(vision(S).walls.every(w=>w.blocksSight!==false));assert.equal(S.doc.past.length,1);
 assert.deepEqual(S.ui.selection,selection);
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current,before.current);assert.deepEqual(S.ui.selection,selection);
 S=send(S,env,{type:"bulkPreset",kind:"wall",value:"curtain"});assert.ok(vision(S).walls.every(w=>w.blocksMovement===false&&w.blocksSight!==false));
 const refused=send(S,env,{type:"bulkFlag",kind:"wall",flag:"blocksSight",value:false});
 assert.equal(refused.doc,S.doc);assert.equal(Editor.status(refused).warning,"A wall must stop sight or movement.");
});
test("bulk exit seal checkbox shows mixed state and changes only the selected door flags in one undo step",async()=>{
 const e=liveDoorSetup();e.vision.doors[0].exitSealed=true;e.vision.doors[0].locked=true;
 e.vision.doors[1].secret=true;
 const p=page(server(e),"dm");p.part("Open").onclick();await settle();
 const box=p.part("BulkExitSealed");
 p.panel.dispatch({type:"find",value:"Door 1"});assert.equal(p.part("BulkDoor").hidden,true);
 p.panel.dispatch({type:"selectAll"});assert.equal(p.part("BulkDoor").hidden,false);
 assert.equal(p.part("DoorKinds").hidden,true);assert.equal(box.indeterminate,true);assert.equal(box.checked,false);
 const before=p.panel.session.S.doc,selection=plain(p.panel.session.S.ui.selection);
 box.checked=true;fire(box,"change");
 const changed=p.panel.session.S.doc;
 assert.equal(changed.past.length,before.past.length+1);
 assert.deepEqual(plain(changed.current.vision.doors),plain(before.current.vision.doors.map(d=>({...d,exitSealed:true}))));
 assert.deepEqual(plain(changed.current.doorIds),plain(before.current.doorIds));
 assert.equal(box.indeterminate,false);assert.equal(box.checked,true);
 assert.deepEqual(plain(p.panel.session.S.ui.selection),selection);
 p.part("Undo").onclick();assert.equal(p.panel.session.S.doc.current,before.current);assert.equal(box.indeterminate,true);
 p.part("Redo").onclick();assert.equal(p.panel.session.S.doc.current,changed.current);assert.equal(box.checked,true);
 box.checked=false;fire(box,"change");assert.equal(box.indeterminate,false);assert.equal(box.checked,false);
 assert.ok(p.panel.session.S.doc.current.vision.doors.every(d=>!Object.hasOwn(d,"exitSealed")));
 assert.equal(p.panel.session.S.doc.past.length,before.past.length+2);
});
test("room check gives one non-selectable advice line only when no sealed exit is open and non-secret",()=>{
 const env=room(1000,500),v=liveDoorSetup().vision;
 const code="sealed-exits-no-return";
 const check=doors=>Editor.roomCheck({...v,doors},env.grid,[]);
 const cases=[
  [v.doors,false],
  [v.doors.map(d=>({...d,exitSealed:true})),true],
  [[{...v.doors[0],exitSealed:true,secret:true},{...v.doors[1],state:"open"}],true],
  [[{...v.doors[0],exitSealed:true,state:"open"},{...v.doors[1],exitSealed:true}],false]
 ];
 for(const [doors,expected] of cases){
  const result=check(doors),rows=result.rows.filter(r=>r.code===code);
  assert.equal(rows.length,expected?1:0);
  if(expected){
   assert.equal(rows[0].level,"advice");assert.equal(rows[0].count,1);
   assert.equal(Editor.checkPick(rows[0]),null);
   assert.match(Editor.checkMarkup(rows),/Advice:.*sealed exit/i);
  }
  const unsealed=check(doors.map(({exitSealed,...d})=>d));
  assert.equal(result.problems,unsealed.problems);
 }
});
test("group duplicate selects copies, reports skipped doors and restores original selection on undo",()=>{
 const env=room(1000,500),base=fresh(URL_START,groupSetup());let S=key(base,env,"a",{ctrl:true}),original=S.ui.selection;
 S=key(S,env,"d",{ctrl:true});const copies=S.ui.selection;
 assert.equal(Editor.status(S).warning,"2 doors skipped.");
 assert.equal(Editor.panelModel(S).selection.label,"3 items selected (2 walls, 1 light)");
 assert.equal(vision(S).walls.length,4);assert.equal(vision(S).lights.length,2);assert.equal(vision(S).doors.length,2);assert.equal(S.doc.past.length,1);
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current,base.doc.current);assert.deepEqual(S.ui.selection,original);
 S=key(S,env,"y",{ctrl:true});assert.deepEqual(S.ui.selection,copies);
 S=send(base,env,{type:"find",value:"Door 1"});S=click(S,env,350,100,{shift:true});
 const refused=key(S,env,"d",{ctrl:true});assert.equal(refused.doc,S.doc);assert.equal(Editor.status(refused).warning,"2 doors skipped.");
});
test("browser homogeneous walls show indeterminate checkboxes and preset, while single controls stay hidden",async()=>{
 const e=groupSetup();e.vision.walls[1].blocksSight=false;
 const p=page(server(e),"dm");p.part("Open").onclick();await settle();
 const at=(clientX,clientY,shiftKey=false)=>{fire(p.svg,"pointerdown",{clientX,clientY,shiftKey});fire(p.svg,"pointerup",{clientX,clientY,shiftKey});};
 at(310,130);at(310,180,true);
 assert.equal(p.part("BulkWall").hidden,false);assert.equal(p.part("WallKinds").hidden,true);
 assert.equal(p.part("BulkSight").indeterminate,true);assert.equal(p.part("BulkMovement").checked,true);
 p.part("BulkSight").checked=true;fire(p.part("BulkSight"),"change");assert.equal(p.part("BulkSight").indeterminate,false);
 p.part("BulkWallKind").value="fence";fire(p.part("BulkWallKind"),"change");assert.equal(p.part("BulkSight").checked,false);
 p.part("Undo").onclick();assert.equal(p.part("BulkSight").checked,true);
 p.part("Undo").onclick();assert.equal(p.part("BulkSight").indeterminate,true);
});

test("selected checkboxes precede their unchanged words and narrow panel rows have full width",()=>{
 const html=read("client/index.html"),start=html.indexOf('<div id="mapEditorSelection"'),block=html.slice(start,html.indexOf('<div id="mapEditorCheck"',start));
 const fields=[...block.matchAll(/<input\b[^>]*type="checkbox"[^>]*>/g)];
 const labels=[...block.matchAll(/<label><input type="checkbox" id="([^"]+)"[^>]*> ([^<]+)<\/label>/g)];
 assert.equal(fields.length,18);assert.equal(labels.length,fields.length);
 assert.deepEqual(Object.fromEntries(labels.map(m=>[m[1],m[2]])),{
  mapEditorLocked:"Locked",mapEditorSecret:"Secret (players see a wall)",mapEditorExitSealed:"Seal exit until monsters are defeated",mapEditorDarknessOnly:"Shows only in darkness",mapEditorStopsSight:"Stops sight",mapEditorStopsMovement:"Stops movement",mapEditorOneWay:"One-way wall",
  mapEditorDifficultTerrain:"Difficult terrain",mapEditorObscured:"Obscured (heroes cannot see in or through)",mapEditorHazard:"Hazard",
  mapEditorBulkSight:"Stops sight",mapEditorBulkMovement:"Stops movement",mapEditorBulkDifficult:"Difficult terrain",mapEditorBulkObscured:"Obscured (heroes cannot see in or through)",mapEditorBulkHazard:"Hazard",mapEditorBulkLocked:"Locked",mapEditorBulkSecret:"Secret (players see a wall)",mapEditorBulkExitSealed:"Seal exit until monsters are defeated"
 });
 assert.match(block,/<span class="oneway-row"><label><input type="checkbox" id="mapEditorOneWay"> One-way wall<\/label>\s*<button class="mini" id="mapEditorFlip" data-action="flip">Flip side<\/button><\/span>/);
 const css=read("client/style.css");
 assert.match(css,/#mapEditorWallKinds[^{}]*#mapEditorBulkWall[^{}]*\{[^}]*flex: 0 0 100%/);
 assert.match(css,/#mapEditorWallKinds \.oneway-row label \{[^}]*white-space: nowrap/);
 assert.match(css,/#mapEditorWallKinds small \{[^}]*width: 100%/);
});
test("grid alignment number fields are stacked under their unchanged labels",()=>{
 const html=read("client/index.html"),start=html.indexOf('<details id="gridAlignment">'),block=html.slice(start,html.indexOf("</details>",start));
 assert.deepEqual([...block.matchAll(/<label>([^<]+) <input id="([^"]+)" type="number"[^>]*><\/label>/g)].map(m=>[m[2],m[1]]),[
  ["gridClickSquares","Squares between the two clicks"],["gridSquarePx","Square size (image pixels)"],["gridOffsetX","Horizontal offset (pixels)"],["gridOffsetY","Vertical offset (pixels)"]
 ]);
 const css=read("client/style.css");
 assert.match(css,/#gridAlignment > label \{[^}]*display: block/);
 assert.match(css,/#gridAlignment > label > input\[type="number"\] \{[^}]*display: block[^}]*width: 100%/);
});

test("external geometry warning and refusal persist until close, then reopening loads saved drawing",async()=>{
 const words="This room was changed elsewhere; use Copy my drawing before you close and reopen the editor to save again.";
 const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();
 srv.configuration.vision.walls.push({a:{x:.1,y:.6},b:{x:.5,y:.6}});
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 assert.equal(h.panel.notice,words);assert.equal(h.S().doc.current.vision.walls.length,0);
 h.panel.dispatch({type:"ambient",value:"dim"});assert.equal(h.panel.notice,words);
 h.panel.configurationLoaded(URL_START,null);assert.equal(h.panel.notice,words);
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});assert.equal(h.panel.notice,words);
 const before=h.S().doc;assert.equal(await h.panel.save(true),false);assert.equal(h.panel.notice,words);assert.equal(h.S().doc,before);
 assert.equal(srv.configuration.vision.walls.length,1);
 h.panel.close();assert.equal(h.panel.notice,"");assert.equal(h.panel.session,null);
 await h.panel.open();assert.equal(h.S().doc.current.vision.walls.length,1);assert.equal(await h.panel.save(true),true);
});

test("pre-save read refuses external calibration or geometry even without notification",async()=>{
 for(const change of [e=>{e.grid={squareSizePx:48,offsetXPx:2,offsetYPx:5};},e=>{e.vision.walls.push({a:{x:.1,y:.6},b:{x:.4,y:.6}});} ]){
  const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();h.panel.dispatch({type:"ambient",value:"dim"});
  const before=h.S().doc;change(srv.configuration);
  assert.equal(await h.panel.save(),false);assert.equal(h.S().doc,before);
  assert.equal(h.panel.notice,"This room was changed elsewhere; use Copy my drawing before you close and reopen the editor to save again.");assert.equal(Editor.status(h.S()).warning,h.panel.notice);
  assert.equal(srv.requests.filter(r=>r.method==="POST").length,0);
 }
});
test("player door controls sit above tokens without a hit-catching overlay",()=>{
 const source=read("client/app.js"),css=read("client/style.css");
 const fn=source.slice(source.indexOf("function renderPlayerDoors"),source.indexOf("const ownToken"));
 assert.match(fn,/marker.className="player-door-marker"/);assert.match(fn,/zIndex:"10",pointerEvents:d.tokenId\?"auto":"none"/);
 assert.match(css,/#tokens > \.token \{ z-index: 0; \}/);
 assert.match(css,/#tokens > \.player-door-marker \{ z-index: 10; \}/);
 assert.match(css,/#mapEditorOverlay \{[^}]*pointer-events: none/);
 assert.match(css,/#mapEditorOverlay \.door-marker \{ pointer-events: auto/);
});

test("own alignment handles a notification before its reply, reset, and refuses other geometry",async()=>{
 const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();
 h.panel.dispatch({type:"ambient",value:"dim"});const drawing=h.S().doc;
 const grid={squareSizePx:48,offsetXPx:2,offsetYPx:5};
 let ticket=h.panel.beginAlignment(URL_START);
 srv.configuration.grid=grid;h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 assert.equal(await h.panel.save(true),false);
 h.panel.finishAlignment(ticket,{configuration:plain(srv.configuration),revision:"b".repeat(64)});
 assert.equal(h.panel.notice,"");assert.equal(h.S().doc,drawing);
 assert.equal(await h.panel.save(true),true);assert.deepEqual(srv.configuration.grid,grid);
 ticket=h.panel.beginAlignment(URL_START);delete srv.configuration.grid;
 h.panel.finishAlignment(ticket,{configuration:plain(srv.configuration)});
 assert.equal(await h.panel.save(true),true);assert.equal(srv.configuration.grid,undefined);
 ticket=h.panel.beginAlignment(URL_START);srv.configuration.grid=grid;
 srv.configuration.vision.walls.push({a:{x:.1,y:.7},b:{x:.4,y:.7}});
 h.panel.finishAlignment(ticket,{configuration:plain(srv.configuration)});
 assert.equal(h.panel.session.external,true);assert.equal(await h.panel.save(),false);
});
test("failed own alignment does not authorize a concurrent external grid change",async()=>{
 const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();
 const ticket=h.panel.beginAlignment(URL_START);srv.configuration.grid={squareSizePx:48,offsetXPx:2,offsetYPx:5};
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 h.panel.finishAlignment(ticket,null);assert.equal(h.panel.session.external,true);assert.equal(await h.panel.save(),false);
});
test("Copy my drawing is a DM-only one-room setup bundle with no server call",async()=>{
 const srv=server(liveDoorSetup()),h=hosted(srv);await h.panel.open();
 assert.equal(await h.panel.copyDrawing(),false);
 h.panel.dispatch({type:"ambient",value:"dim"});
 srv.configuration.vision.walls.push({a:{x:.1,y:.7},b:{x:.4,y:.7}});
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 const before=h.S().doc,count=srv.requests.length;
 assert.equal(await h.panel.copyDrawing(),true);
 const bundle=require("../engine/map-setup-bundle").unpack(h.copied);
 assert.deepEqual(bundle.problems,[]);assert.equal(bundle.entries.length,1);
 assert.equal(bundle.entries[0].map,URL_START);assert.equal(bundle.entries[0].configuration.vision.ambient,"dim");
 assert.equal(bundle.entries[0].configuration.vision.walls.length,0);
 assert.equal(h.S().doc,before);assert.equal(h.panel.dirty(),true);assert.equal(srv.requests.length,count);
 h.dm=false;assert.equal(await h.panel.copyDrawing(),false);
});
test("browser alignment save informs its own editor and conflict copy button writes clipboard",async()=>{
 const srv=server(liveDoorSetup()),p=page(srv,"dm");p.part("Open").onclick();await settle();
 assert.equal(p.part("CopyDrawing").hidden,true);
 p.$("#gridSquarePx").value="48";p.$("#gridOffsetX").value="2";p.$("#gridOffsetY").value="5";
 await p.ctx.saveGridAlignment(false);assert.equal(p.panel.notice,"");
 p.panel.dispatch({type:"ambient",value:"dim"});assert.equal(await p.panel.save(true),true);
 assert.equal(srv.configuration.grid.squareSizePx,48);
 srv.configuration.vision.walls.push({a:{x:.1,y:.7},b:{x:.4,y:.7}});
 p.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 assert.equal(p.part("CopyDrawing").hidden,false);
 const count=srv.requests.length;await p.part("CopyDrawing").onclick();
 assert.equal(JSON.parse(p.ctx.copied).format,"diabolic-vtt-map-setup");assert.equal(srv.requests.length,count);
 p.panel.close();assert.equal(p.part("CopyDrawing").hidden,true);
});

test("Split at crossings action selects pieces and restores original selection with one Undo",()=>{
 const env=room(1000,500),e=groupSetup();
 e.vision.walls=[{a:{x:.1,y:.4},b:{x:.8,y:.4},blocksSight:false}];
 e.vision.windows=[{a:{x:.5,y:.2},b:{x:.5,y:.8}}];
 let S=fresh(URL_START,e);S=send(S,env,{type:"find",value:"Wall 1"});
 const before=S.doc,selection=S.ui.selection;
 assert.equal(Editor.panelModel(S).selection.canSplitCrossings,true);
 S=send(S,env,{type:"splitCrossings"});
 assert.equal(vision(S).walls.length,2);assert.equal(S.doc.past.length,1);
 assert.equal(Editor.panelModel(S).selection.label,"2 items selected (2 walls)");
 assert.deepEqual(S.doc.current.doorIds,before.current.doorIds);assert.deepEqual(S.doc.current.lightIds,before.current.lightIds);
 const pieces=S.ui.selection;
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current,before.current);assert.deepEqual(S.ui.selection,selection);
 S=key(S,env,"y",{ctrl:true});assert.deepEqual(S.ui.selection,pieces);
 S=send(S,env,{type:"find",value:"Door 1"});assert.equal(Editor.panelModel(S).selection.canSplitCrossings,false);
 const no=S.doc;S=send(S,env,{type:"splitCrossings"});assert.equal(S.doc,no);
});
test("browser Split at crossings button is available for lines but not doors or lights",async()=>{
 const e=groupSetup();e.vision.walls=[{a:{x:.1,y:.4},b:{x:.8,y:.4}}];
 e.vision.windows=[{a:{x:.5,y:.2},b:{x:.5,y:.8}}];
 const p=page(server(e),"dm");p.part("Open").onclick();await settle();
 const button=p.part("Selection").kids.find(b=>b.dataset.action==="splitCrossings");
 for(const name of ["Door 1","Light 1","Wall 1"]){
  p.panel.dispatch({type:"find",value:name});assert.equal(button.hidden,name!=="Wall 1");
 }
 fire(p.part("Selection"),"click",{target:{closest:()=>button}});
 assert.equal(p.part("Selected").textContent,"2 items selected (2 walls)");
 p.part("Undo").onclick();assert.equal(p.part("Selected").textContent,"Wall selected");
});

test("saved finding navigation opens a clean editor, selects by index without an edit and refuses dirty or stale drawings",async()=>{
 const e=groupSetup(),srv=server(e),h=hosted(srv);
 assert.equal(await h.panel.findFinding(URL_START,"wall",1),true);
 assert.equal(h.S().ui.selection.kind,"wall");assert.equal(h.S().ui.selection.index,1);
 assert.equal(h.S().doc.past.length,0);assert.equal(h.panel.dirty(),false);
 const before=h.S().doc;assert.equal(await h.panel.findFinding(URL_START,"door",0),true);
 assert.equal(h.S().doc,before);assert.deepEqual(h.S().doc.current.doorIds,e.doorIds);assert.deepEqual(h.S().doc.current.lightIds,e.lightIds);
 assert.equal(await h.panel.findFinding(URL_START,"wall",99),false);
 h.panel.dispatch({type:"ambient",value:"dim"});const count=srv.requests.length;
 assert.equal(await h.panel.findFinding(URL_START,"wall",0),false);assert.equal(srv.requests.length,count);
 h.panel.close();await h.panel.open();srv.configuration.vision.walls.push({a:{x:.1,y:.8},b:{x:.4,y:.8}});
 assert.equal(await h.panel.findFinding(URL_START,"wall",0),false);assert.equal(h.panel.session.external,true);
 h.dm=false;assert.equal(await h.panel.findFinding(URL_START,"wall",0),false);
});

test("local draft survives reload, restores as one undo step with the same IDs, and clears on save",async()=>{
 const drafts=new Map(),srv=server(groupSetup()),a=hosted(srv,{drafts});
 await a.panel.open();a.panel.dispatch({type:"ambient",value:"dim"});
 const original=a.S().doc.current;assert.equal(drafts.size,1);
 const b=hosted(srv,{drafts});await b.panel.open();assert.ok(b.panel.session.recovery);
 assert.equal(b.panel.dirty(),false);assert.equal(await b.panel.save(),false);
 const count=srv.requests.length;assert.equal(b.panel.restoreDraft(),true);assert.equal(srv.requests.length,count);
 assert.deepEqual(b.S().doc.current.vision,original.vision);assert.deepEqual(b.S().doc.current.doorIds,original.doorIds);assert.deepEqual(b.S().doc.current.lightIds,original.lightIds);
 assert.equal(b.S().doc.past.length,1);assert.equal(b.panel.dirty(),true);
 b.panel.dispatch({type:"undo"});assert.equal(b.panel.dirty(),false);assert.equal(drafts.size,0);
 b.panel.dispatch({type:"redo"});assert.equal(drafts.size,1);
 assert.equal(await b.panel.save(true),true);assert.equal(drafts.size,0);
});
test("local draft refuses stale geometry but permits copying it; DM-only discard and recovery",async()=>{
 const drafts=new Map(),srv=server(groupSetup()),a=hosted(srv,{drafts});await a.panel.open();
 a.panel.dispatch({type:"ambient",value:"dim"});
 srv.configuration.vision.walls.push({a:{x:.1,y:.8},b:{x:.4,y:.8}});
 const b=hosted(srv,{drafts});await b.panel.open();const before=b.S().doc;
 assert.equal(b.panel.restoreDraft(),false);assert.equal(b.S().doc,before);
 const count=srv.requests.length;assert.equal(await b.panel.copyDraft(),true);
 assert.equal(require("../engine/map-setup-bundle").unpack(b.copied).entries[0].configuration.vision.ambient,"dim");
 assert.equal(srv.requests.length,count);
 b.dm=false;assert.equal(await b.panel.copyDraft(),false);assert.equal(b.panel.discardDraft(),false);b.dm=true;
 assert.equal(b.panel.discardDraft(),true);assert.equal(drafts.size,0);
});
test("local draft reconciles untouched live door states and explicit cancel removes the draft",async()=>{
 const drafts=new Map(),srv=server(groupSetup()),a=hosted(srv,{drafts});await a.panel.open();
 a.panel.dispatch({type:"ambient",value:"dim"});srv.configuration.vision.doors[0].state="open";
 const b=hosted(srv,{drafts});await b.panel.open();assert.equal(b.panel.restoreDraft(),true);
 assert.equal(b.S().doc.current.vision.doors[0].state,"open");assert.equal(b.S().doc.current.vision.ambient,"dim");
 assert.equal(b.panel.cancel(),true);assert.equal(drafts.size,0);
});

test("visibility filters hide geometry and exclude hidden items from picking and selection without editing",()=>{
 const env=room(1000,500),e=groupSetup();
 e.vision.windows=[{a:{x:.6,y:.2},b:{x:.7,y:.2}}];
 e.terrain=[{points:[{x:.7,y:.6},{x:.8,y:.6},{x:.8,y:.8}],difficultTerrain:true,obscured:false,hazard:false}];
 e.vision.walls[0].blocks="left";
 let S=fresh(URL_START,e);const before=S.doc;
 S=key(S,env,"a",{ctrl:true});assert.equal(S.ui.selection.refs.length,7);
 for(const kind of ["wall","door","window","light","area"])S=send(S,env,{type:"visibility",kind,show:false});
 assert.equal(S.ui.selection,null);assert.equal(Editor.drawList(S,env).length,0);
 S=key(S,env,"a",{ctrl:true});assert.equal(S.ui.selection,null);
 S=click(S,env,200,200);assert.equal(S.ui.selection,null);
 S=key(S,env,"x");S=click(S,env,200,200);assert.equal(S.doc,before);
 S=send(S,env,{type:"find",value:"Wall 1"});assert.equal(S.ui.selection.kind,"wall");
 assert.equal(Editor.drawList(S,env).filter(d=>d.role==="wall").length,2);
 assert.equal(Editor.drawList(S,env).filter(d=>d.role==="one-way").length,1);
 assert.ok(!Editor.drawList(S,env).some(d=>["light","bright","dim","area","door","window"].includes(d.role)));
 S=send(S,env,{type:"showAll"});assert.equal(S.doc,before);assert.equal(Editor.dirty(S),false);
 assert.equal(S.doc.past.length,0);assert.deepEqual(S.doc.current.doorIds,e.doorIds);assert.deepEqual(S.doc.current.lightIds,e.lightIds);
});
test("hidden categories do not enter box selections and drawing tools reveal their own kind",()=>{
 const env=room(1000,500),base=fresh(URL_START,groupSetup());
 let S=send(base,env,{type:"visibility",kind:"wall",show:false});
 S=drag(S,env,[50,75],[550,350]);assert.equal(S.ui.selection.refs.some(r=>r.kind==="wall"),false);
 S=key(S,env,"w");assert.equal(S.ui.hiddenKinds.includes("wall"),false);
 assert.equal(S.doc,base.doc);
});
test("save with no draft storage stays silent",async()=>{
 const srv=server(groupSetup()),h=hosted(srv);await h.panel.open();
 h.panel.dispatch({type:"ambient",value:"dim"});
 assert.equal(await h.panel.save(true),true);assert.equal(h.panel.session.draftNote,"");
});
test("browser visibility controls toggle editor categories only",async()=>{
 const p=page(server(groupSetup()),"dm");p.part("Open").onclick();await settle();
 const before=p.panel.session.S.doc;
 assert.equal(p.part("ShowLight").checked,true);
 p.part("ShowLight").checked=false;fire(p.part("ShowLight"),"change");
 assert.equal(p.panel.session.S.ui.hiddenKinds.includes("light"),true);
 p.part("ShowAll").onclick();assert.equal(p.part("ShowLight").checked,true);
 assert.equal(p.panel.session.S.doc,before);assert.equal(p.panel.dirty(),false);
 p.panel.close();await p.panel.open();assert.equal(p.part("ShowLight").checked,true);
});

test("close wall chain adds only the missing closing wall in one undo step",()=>{
 const env=room(1000,500);let S=key(fresh(),env,"w");
 S=click(S,env,100,100);S=click(S,env,400,100);S=click(S,env,400,300);
 const before=S.doc;assert.equal(Editor.panelModel(S).canCloseChain,true);
 S=send(S,env,{type:"closeChain"});
 assert.equal(vision(S).walls.length,3);assert.equal(S.doc.past.length,before.past.length+1);
 assert.equal(S.ui.chain,null);assert.equal(Editor.panelModel(S).canCloseChain,false);
 assert.deepEqual(vision(S).walls[2],{a:{x:.4,y:.6},b:{x:.1,y:.2}});
 assert.deepEqual(S.doc.current.doorIds,before.current.doorIds);assert.deepEqual(S.doc.current.lightIds,before.current.lightIds);
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current,before.current);
});
test("endpoint diagnostics distinguish loose ends from T joins and openings without editing",()=>{
 const env=room(1000,500),e=groupSetup();
 e.vision.walls=[{a:{x:.1,y:.4},b:{x:.8,y:.4}},{a:{x:.3,y:.2},b:{x:.3,y:.4}}];
 e.vision.doors=[{a:{x:.8,y:.4},b:{x:.9,y:.4},state:"closed"}];e.doorIds=["front"];
 e.vision.windows=[{a:{x:.1,y:.4},b:{x:.1,y:.6}}];
 let S=fresh(URL_START,e);const before=S.doc;
 S=send(S,env,{type:"endpointDiagnostics",show:true});
 assert.equal(Editor.panelModel(S).looseEnds,1);
 const marks=Editor.drawList(S,env).filter(d=>d.role==="loose-end");
 assert.deepEqual(marks.map(d=>[d.cx,d.cy]),[[300,100]]);
 S=send(S,env,{type:"visibility",kind:"wall",show:false});assert.equal(Editor.drawList(S,env).some(d=>d.role==="loose-end"),false);
 assert.equal(S.doc,before);assert.equal(Editor.dirty(S),false);
});
test("closing a chain at the line limit refuses the entire edit",()=>{
 const env=room(1000,500),e=groupSetup();
 e.vision.walls=Array.from({length:498},(_,i)=>({a:{x:.001+i/1000,y:.05},b:{x:.001+i/1000,y:.1},blocksSight:false}));
 e.vision.doors=[];e.doorIds=[];e.vision.lights=[];e.lightIds=[];
 let S=key(fresh(URL_START,e),env,"w");
 S=click(S,env,100,200);S=click(S,env,400,200);S=click(S,env,400,400);
 const before=S.doc;assert.equal(vision(S).walls.length,500);
 S=send(S,env,{type:"closeChain"});assert.equal(S.doc,before);assert.match(Editor.status(S).warning,/500/);
});
test("browser wall closure and endpoint diagnostics are editor controls",async()=>{
 const p=page(server(null),"dm");p.part("Open").onclick();await settle();
 p.panel.dispatch({type:"tool",tool:"wall"});
 for(const [clientX,clientY] of [[260,80],[410,80],[410,180]]){fire(p.svg,"pointerdown",{clientX,clientY});fire(p.svg,"pointerup",{clientX,clientY});}
 assert.equal(p.part("CloseChain").hidden,false);
 p.part("EndpointDiagnostics").checked=true;fire(p.part("EndpointDiagnostics"),"change");
 assert.match(p.part("EndpointCount").textContent,/2 unconnected/);
 p.part("CloseChain").onclick();assert.match(p.part("EndpointCount").textContent,/0 unconnected/);
 assert.equal(p.part("CloseChain").hidden,true);
});

test("editor room navigation uses map order, stops at boundaries and closes a clean drawing without writing",async()=>{
 const rooms=[{url:URL_START,name:"Start"},{url:"/content/Lairs/images/second.jpg",name:"Second"},{url:"/content/Lairs/images/third.jpg",name:"Third"}];
 const srv=server(null),h=hosted(srv,{rooms});
 assert.equal(h.panel.roomNavigation().previous,null);assert.equal(h.panel.roomNavigation().position,1);
 assert.equal(h.panel.navigateRoom("previous"),false);
 await h.panel.open();const count=srv.requests.length;
 assert.equal(h.panel.navigateRoom("next"),true);assert.equal(h.url,rooms[1].url);assert.equal(h.panel.session,null);
 assert.equal(h.panel.roomNavigation().position,2);assert.equal(h.panel.navigateRoom("next"),true);
 assert.equal(h.panel.roomNavigation().next,null);assert.equal(h.panel.navigateRoom("next"),false);
 assert.equal(h.panel.navigateRoom("previous"),true);assert.equal(h.panel.navigateRoom("previous"),true);
 assert.equal(srv.requests.length,count);assert.deepEqual(h.asked,[]);
 h.dm=false;assert.equal(h.panel.navigateRoom("next"),false);assert.equal(h.panel.roomNavigation().total,0);
});
test("room navigation protects dirty drafts, external conflicts and pending alignment",async()=>{
 const rooms=[{url:URL_START,name:"Start"},{url:"/content/Lairs/images/second.jpg",name:"Second"}],drafts=new Map();
 const srv=server(groupSetup()),h=hosted(srv,{rooms,drafts});await h.panel.open();
 const ticket=h.panel.beginAlignment(URL_START);assert.equal(h.panel.navigateRoom("next"),false);h.panel.finishAlignment(ticket,null);
 h.panel.dispatch({type:"ambient",value:"dim"});
 const before=h.S().doc,count=srv.requests.length;
 assert.equal(h.panel.navigateRoom("next"),false);assert.equal(h.S().doc,before);assert.equal(drafts.size,1);
 assert.equal(srv.requests.length,count);assert.deepEqual(h.asked,[]);
 const recovered=hosted(srv,{rooms,drafts});await recovered.panel.open();assert.equal(recovered.panel.navigateRoom("next"),false);
 assert.equal(recovered.panel.discardDraft(),true);assert.equal(recovered.panel.navigateRoom("next"),true);
 h.panel.dispatch({type:"undo"});srv.configuration.vision.walls.push({a:{x:.1,y:.8},b:{x:.4,y:.8}});
 h.panel.configurationLoaded(URL_START,{configuration:plain(srv.configuration)});
 assert.equal(h.panel.navigateRoom("next"),false);assert.equal(h.url,URL_START);
});
test("browser room navigation buttons show position and disable leaving unsaved edits",async()=>{
 const p=page(server(null),"dm");
 const first=p.ctx.catalog.maps[0],second={url:"/content/Lairs/images/second.jpg",name:"Second",cols:20};
 p.ctx.catalog.maps.push(second);
 // The stand-in page's viewMap reads the first map object; model the real jump without moving tokens.
 let viewed=first.url;p.ctx.viewMap=()=>viewed;p.ctx.jumpTo=url=>{viewed=url;p.panel.roomShown(url);};
 p.part("Open").onclick();await settle();
 assert.equal(p.part("RoomPosition").textContent,"Room 1 of 2");
 assert.equal(p.part("PreviousRoom").disabled,true);assert.equal(p.part("NextRoom").disabled,false);
 p.panel.dispatch({type:"ambient",value:"dim"});assert.equal(p.part("NextRoom").disabled,true);
 assert.match(p.part("RoomNavNote").textContent,/Finish or close/);
 p.part("Undo").onclick();assert.equal(p.part("NextRoom").disabled,false);
 p.part("NextRoom").onclick();assert.equal(viewed,second.url);assert.equal(p.panel.session,null);
 assert.equal(p.part("RoomPosition").textContent,"Room 2 of 2");assert.equal(p.part("NextRoom").disabled,true);
 assert.equal(p.part("PreviousRoom").disabled,false);
});

test("editor controls are grouped in tracing workflow order without changing ids or event containers",()=>{
 const html=read("client/index.html"),start=html.indexOf('<div id="mapEditor">'),block=html.slice(start,html.indexOf("<!-- every saved room setup",start));
 const groups=[...block.matchAll(/<div id="(mapEditor[^"]+Group)" class="setup-control-group" role="group" aria-label="([^"]+)">\s*<b class="setup-control-heading">([^<]+)<\/b>\s*<div class="setup-control-actions">/g)];
 assert.deepEqual(groups.map(m=>[m[1],m[2],m[3]]),[
 ["mapEditorRoomGroup","Room","Room"],["mapEditorRecoveryGroup","Recovery","Recovery"],["mapEditorTraceGroup","Trace","Trace"],
 ["mapEditorViewGroup","View","View"],["mapEditorLightingGroup","Lighting","Lighting"],["mapEditorItemsGroup","Find and edit","Find and edit"],
 ["mapEditorReviewGroup","Review","Review"],["mapEditorSaveGroup","Save","Save"]
 ]);
 const members=[
 ["PreviousRoom","NextRoom","RoomPosition","Open"],["Notice","CopyDrawing","DraftNote","RestoreDraft","CopyDraft","DiscardDraft"],
 ["Snap","OpeningWidth","WallKind","AreaKind","Tools","CloseChain","Undo","Redo","Hint"],
 ["ShowWall","ShowDoor","ShowWindow","ShowLight","ShowArea","ShowAll","EndpointDiagnostics","EndpointCount"],
 ["Ambient","LightKind","Bright","Dim"],["FindItem","FindButton","Selection","BulkWall","BulkArea","BulkDoor","BulkLight"],
 ["Check","CheckSummary","CheckRows"],["Status","Message","Save","SaveKeep","SaveNext","Cancel"]
 ];
 groups.forEach((g,i)=>{
  const section=block.slice(g.index,groups[i+1]?.index??block.length);
  for(const id of members[i]){assert.ok(section.includes('id="mapEditor'+id+'"'),id);assert.equal(block.split('id="mapEditor'+id+'"').length,2,id);}
 });
 assert.match(block,/<div id="mapEditorPanel" hidden>/);
 assert.match(block,/<div id="mapEditorTools" role="group" aria-label="Drawing tools">/);
 assert.match(block,/<div id="mapEditorSelection" role="group" aria-label="Selected item" hidden>/);
 assert.match(block,/<div id="mapEditorRoomNav" role="group" aria-label="Navigate rooms" hidden>/);
});
test("editor control groups use the setup panel bounded wrapping pattern",()=>{
 const css=read("client/style.css");
 assert.match(css,/#mapEditorControls, #mapEditorPanel \{[^}]*grid-template-columns: minmax\(0, 1fr\);[^}]*min-width: 0;[^}]*max-width: 100%;[^}]*overflow-wrap: anywhere;/);
 assert.match(css,/#mapEditor \.setup-control-group \{[^}]*min-width: 0;[^}]*max-width: 100%;/);
 assert.match(css,/#mapEditor \.setup-control-actions \{[^}]*display: flex;[^}]*flex-wrap: wrap;[^}]*min-width: 0;[^}]*max-width: 100%;/);
 assert.match(css,/#mapEditor button, #mapEditor select, #mapEditor input \{[^}]*min-width: 0;[^}]*max-width: 100%;[^}]*white-space: normal;[^}]*overflow-wrap: anywhere;/);
 assert.match(css,/#mapEditor \.setup-control-actions label \{[^}]*display: flex;[^}]*flex-wrap: wrap;[^}]*min-width: 0;[^}]*max-width: 100%;/);
 assert.match(css,/#mapEditor \.setup-control-actions \.gridrow, #mapEditorRoomNav,[^{}]*\{[^}]*flex-wrap: wrap;[^}]*min-width: 0;[^}]*max-width: 100%;/);
 assert.match(css,/aside \{ overflow-y: auto; \}/);
 assert.match(css,/@media \(max-width: 900px\) \{[\s\S]*?aside:where\(#sidePanel, #scene\) \{ position: fixed; left: 0; right: 0; bottom: 0; width: auto;/);
});

test("collapsed Trace help covers the actual editor keyboard and mouse shortcuts",()=>{
 const html=read("client/index.html"),source=read("client/map-editor.js");
 const trace=html.slice(html.indexOf('id="mapEditorTraceGroup"'),html.indexOf('id="mapEditorViewGroup"'));
 const help=trace.match(/<details id="mapEditorKeyboardHelp">\s*<summary>Keyboard and mouse<\/summary>([\s\S]*?)<\/details>/);
 assert.ok(help,"help is collapsed by default and in Trace");
 const listed=new Set([...help[1].matchAll(/data-shortcut="([^"]+)"/g)].flatMap(m=>m[1].split(" ")));
 // Enumerate the real reducer key handler across printable keys and modifier combinations.
 // Include every named key literal from that handler, so new named shortcuts need help too.
 const handler=source.slice(source.indexOf("  function keyEvent("),source.indexOf("  // Keep a segment"));
 const keys=new Set([...Array.from({length:95},(_,i)=>String.fromCharCode(i+32)),...handler.matchAll(/k==="([^"]+)"/g)].map(x=>typeof x==="string"?x:x[1]));
 for(const m of handler.matchAll(/\b(Arrow\w+):/g))keys.add(m[1]);
 const required=new Set();
 for(const k of keys)for(const ctrl of [false,true])for(const shift of [false,true])for(const alt of [false,true]){
   const ev=Editor.keyEvent(k,{ctrl,shift,alt});
   if(!ev)continue;
   const key=k.length===1?k.toLowerCase():k;
   // Equivalent modifier combinations are not separate shortcuts; Shift+Ctrl+Z and Alt+nudge are distinct actions.
   const label=ctrl?"ctrl+"+(key==="z"&&shift?"shift+":"")+key:ev.type==="nudge"&&alt?"alt+"+key:key;
   required.add(label);
 }
 // Browser-only bindings are outside keyEvent. Read their literal keys too.
 const browser=source.slice(source.indexOf('  document.addEventListener("keydown"'),source.indexOf('  document.addEventListener("keyup"'));
 for(const m of browser.matchAll(/String\(e.key\).toLowerCase\(\)==="([^"]+)"/g))required.add("ctrl+"+m[1]);
 for(const m of browser.matchAll(/e.key==="([^"]+)"/g)){
   if(m[1]===" ")required.add("Space+drag");else required.add(m[1]);
 }
 const find=source.slice(source.indexOf('  part("FindItem").addEventListener("keydown"'),source.indexOf("  // a line of the room check"));
 for(const m of find.matchAll(/e.key==="([^"]+)"/g))required.add("find+"+m[1]);
 assert.match(source,/if\(ev.shift\)\{const next=included/);required.add("shift+click");
 assert.match(source,/add:!!ev.shift/);required.add("drag+box");required.add("shift+drag");
 assert.match(source,/case "dblclick":/);required.add("dblclick");
 assert.match(source,/if\(near.length>1\)/);required.add("lights+choose");
 assert.match(source,/points.length>1&&Math.hypot/);required.add("area+first");
 assert.deepEqual([...required].filter(k=>!listed.has(k)),[],"every implemented shortcut must have a help entry");
 assert.deepEqual([...listed].filter(k=>!required.has(k)),[],"no undocumented or invented shortcut identifiers");
 assert.match(help[1],/Command instead of Ctrl/);
});

test("continuous opening cuts match the selected-wall buttons, use current width and keep one undo per cut",()=>{
 const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
 const e={version:1,map:URL_START,doorIds:[],lightIds:["lamp"],vision:{ambient:"bright",walls:[{a:{x:.1,y:.4},b:{x:.9,y:.4},blocksMovement:false,blocks:"right"},{a:{x:.1,y:.8},b:{x:.9,y:.8}}],doors:[],windows:[],lights:[{position:{x:.5,y:.1},brightFeet:5,dimFeet:10}]}};
 let S=key(fresh(URL_START,e),env,"o");assert.equal(S.ui.tool,"opening");
 S=send(S,env,{type:"openingWidth",squares:2});
 let reference=send(click(key(S,env,"v"),env,260,201),env,{type:"split"});
 S=click(S,env,260,201);
 assert.deepEqual(S.doc.current,reference.doc.current);assert.equal(S.doc.past.length,1);
 assert.equal(S.ui.tool,"opening");assert.equal(S.ui.selection,null);
 const first=S.doc.current,id=first.doorIds[0];
 S=send(S,env,{type:"openingKind",value:"window"});
 reference=send(click(key(S,env,"v"),env,660,401),env,{type:"splitWindow"});
 S=click(S,env,660,401);
 assert.deepEqual(S.doc.current,reference.doc.current);assert.equal(S.doc.past.length,2);
 assert.equal(S.doc.current.doorIds[0],id);assert.deepEqual(S.doc.current.lightIds,["lamp"]);
 assert.equal(S.ui.tool,"opening");assert.equal(S.ui.selection,null);
 S=key(S,env,"z",{ctrl:true});assert.equal(S.doc.current,first);assert.equal(S.ui.tool,"opening");
 S=key(S,env,"z",{ctrl:true});assert.deepEqual(S.doc.current,fresh(URL_START,e).doc.current);
 S=key(S,env,"Escape");assert.equal(S.ui.tool,"select");
 S=key(key(S,env,"o"),env,"w");assert.equal(S.ui.tool,"wall");
});
test("continuous opening cuts refuse off-wall clicks and overlapping openings without editing",()=>{
 const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
 const wall={a:{x:.1,y:.4},b:{x:.9,y:.4}},door={a:{x:.4,y:.4},b:{x:.5,y:.4},state:"closed"};
 const e={version:1,map:URL_START,doorIds:["existing"],lightIds:[],vision:{ambient:"bright",walls:[wall],doors:[door],windows:[],lights:[]}};
 let S=key(fresh(URL_START,e),env,"o");const before=S.doc;
 S=click(S,env,500,450);assert.equal(S.doc,before);assert.match(Editor.status(S).warning,/existing wall/);
 S=click(S,env,450,200);assert.equal(S.doc,before);assert.match(Editor.status(S).warning,/door or window is in the way/);
 assert.equal(S.ui.tool,"opening");assert.deepEqual(S.doc.current.doorIds,["existing"]);
});
test("continuous opening mode applies existing short-remnant and budget rules atomically",()=>{
 const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
 const wall={a:{x:.1,y:.4},b:{x:.16,y:.4}};
 const e={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[wall],doors:[],windows:[],lights:[]}};
 let S=key(fresh(URL_START,e),env,"o");S=click(S,env,125,200);
 assert.equal(vision(S).walls.length,0);assert.deepEqual(vision(S).doors[0],{...wall,state:"closed"});
 assert.equal(S.doc.past.length,1);
 e.vision.walls=[{a:{x:.1,y:.4},b:{x:.9,y:.4}},...Array.from({length:499},(_,i)=>({a:{x:.001+i/1000,y:.05},b:{x:.001+i/1000,y:.1},blocksSight:false}))];
 S=key(fresh(URL_START,e),env,"o");const before=S.doc;
 S=click(S,env,500,200);assert.equal(S.doc,before);assert.match(Editor.status(S).warning,/500/);assert.equal(S.ui.tool,"opening");
});
test("browser continuous opening controls cut repeatedly and Escape returns to Select",async()=>{
 const e={version:1,map:URL_START,doorIds:[],lightIds:[],vision:{ambient:"bright",walls:[{a:{x:.1,y:.4},b:{x:.9,y:.4}}],doors:[],windows:[],lights:[]}};
 const p=page(server(e),"dm");p.part("Open").onclick();await settle();
 const button=p.part("Tools").kids.find(b=>b.dataset.tool==="opening");
 fire(p.part("Tools"),"click",{target:{closest:()=>button}});
 assert.equal(p.panel.session.S.ui.tool,"opening");
 p.part("OpeningKind").value="window";fire(p.part("OpeningKind"),"change");
 for(const clientX of [360,560]){fire(p.svg,"pointerdown",{clientX,clientY:130});fire(p.svg,"pointerup",{clientX,clientY:130});}
 assert.equal(vision(p.panel.session.S).windows.length,2);assert.equal(p.panel.session.S.doc.past.length,2);
 p.panel.dispatch({type:"escape"});assert.equal(p.panel.session.S.ui.tool,"select");
});

// Join endpoints uses picture pixels, not normalized distance or the snap mode.
test("join endpoints preserves wall properties and selection in one undo step",()=>{
 const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
 const walls=[{a:{x:.1,y:.2},b:{x:.4,y:.4},blocksMovement:false,blocks:"left"},{a:{x:.43,y:.46},b:{x:.8,y:.8},blocksSight:false}];
 const base=fresh(URL_START,{version:1,map:URL_START,vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]});
 const S=send(base,env,{type:"selectAll"}),T=send(S,env,{type:"joinEndpoints"});
 assert.equal(Editor.panelModel(S).selection.canJoinEndpoints,true);
 assert.equal(T.doc.past.length,1);
 const mid={x:(.4+.43)/2,y:(.4+.46)/2};
 assert.deepEqual(vision(T).walls,[{...vision(S).walls[0],b:mid},{...vision(S).walls[1],a:mid}]);
 assert.deepEqual(T.ui.selection,S.ui.selection);
 const U=send(T,env,{type:"undo"});
 assert.equal(U.doc.current,S.doc.current);assert.deepEqual(U.ui.selection,S.ui.selection);
 assert.equal(send(U,env,{type:"redo"}).doc.current,T.doc.current);
 assert.equal(send(T,env,{type:"joinEndpoints"}).doc,T.doc);
});
test("join endpoints refuses missing, ambiguous, opening-bound and short pairs atomically",()=>{
 const env=room(1000,500,{squareSizePx:50,offsetXPx:0,offsetYPx:0});
 const line=(a,b,y=.5)=>({a:{x:a/1000,y},b:{x:b/1000,y}});
 const cases=[
  {walls:[line(100,300),line(351,700)],message:/No distinct pair/},
  {walls:[line(100,300),line(300,700)],message:/No distinct pair/},
  {walls:[line(100,300),line(330,700),line(340,900,.54)],message:/More than one pair/},
  {walls:[line(100,300),line(330,700)],doors:[{...line(300,330),state:"closed"}],message:/door or window/},
  {walls:[line(100,300),line(330,700)],windows:[line(315,320)],message:/door or window/},
  {walls:[line(330,320),line(330,700)],message:/shorter than the minimum/}
 ];
 for(const c of cases){
  const base=fresh(URL_START,{version:1,map:URL_START,vision:{ambient:"bright",walls:c.walls,doors:c.doors||[],windows:c.windows||[],lights:[]},doorIds:c.doors?["door-1"]:[],lightIds:[]});
  const S={doc:base.doc,ui:{...base.ui,selection:{kind:"group",refs:c.walls.map((_,index)=>({kind:"wall",index}))}}};
  const T=send(S,env,{type:"joinEndpoints"});
  assert.equal(T.doc,S.doc);assert.equal(Editor.dirty(T),false);assert.match(Editor.status(T).warning,c.message);
 }
});
test("browser Join endpoints is shown for wall groups only and dispatches one edit",async()=>{
 const e=groupSetup();
 e.vision.walls=[{a:{x:.1,y:.4},b:{x:.4,y:.4}},{a:{x:.43,y:.4},b:{x:.8,y:.4}}];
 e.vision.doors=[];e.doorIds=[];e.vision.windows=[];
 const p=page(server(e),"dm");p.part("Open").onclick();await settle();
 const button=p.part("Selection").kids.find(b=>b.dataset.action==="joinEndpoints");
 p.panel.dispatch({type:"find",value:"Wall 1"});assert.equal(button.hidden,true);
 p.panel.dispatch({type:"selectAll"});assert.equal(button.hidden,true); // group also contains a light
 p.panel.dispatch({type:"visibility",kind:"light",show:false});assert.equal(button.hidden,false);
 const before=p.panel.session.S.doc;
 fire(p.part("Selection"),"click",{target:{closest:()=>button}});
 assert.equal(p.panel.session.S.doc.past.length,before.past.length+1);
 p.part("Undo").onclick();assert.equal(p.panel.session.S.doc.current,before.current);
});

// Save-next must use the normal save, then wait for the destination image before loading its setup.
test("save and edit next room waits for the picture and opens only after a successful save",async()=>{
 const next="/content/Lairs/images/second.jpg",rooms=[{url:URL_START},{url:next}];
 let loaded;const picture=new Promise(resolve=>{loaded=resolve;});
 const srv=server(null),fetch=srv.fetch;
 srv.fetch=async(url,o)=>url.includes(encodeURIComponent(next))?{ok:true,json:async()=>({configuration:null})}:fetch(url,o);
 const h=hosted(srv,{rooms,waitForPicture:url=>{assert.equal(url,next);return picture;}});
 await h.panel.open();h.panel.dispatch({type:"ambient",value:"dim"});
 const pending=h.panel.saveNext();await settle();
 assert.equal(h.url,next);assert.equal(h.panel.session,null);assert.equal(h.panel.busy,true);
 assert.equal(srv.requests.filter(r=>r.method==="POST").length,1);
 assert.equal(srv.configuration.vision.ambient,"dim");
 loaded();assert.equal(await pending,true);assert.equal(h.panel.session.url,next);
 assert.equal(h.panel.dirty(),false);assert.equal(h.panel.busy,false);assert.deepEqual(h.asked,[]);
 assert.equal(await h.panel.saveNext(),false);assert.match(Editor.status(h.S()).warning,/no next room/i);
 assert.equal(srv.requests.filter(r=>r.method==="POST").length,1);
});
test("save and edit next room stays on the drawing after a refusal or conflict",async()=>{
 const rooms=[{url:URL_START},{url:"/content/Lairs/images/second.jpg"}];
 for(const conflict of [false,true]){
  const srv=server(null,{refuse:"Save refused."}),fetch=srv.fetch;
  if(conflict)srv.fetch=async(url,o)=>o?.method==="POST"?{ok:false,status:409,text:async()=>"This room was changed elsewhere."}:fetch(url,o);
  const h=hosted(srv,{rooms,waitForPicture:()=>{assert.fail("must not wait after refusal");}});
  await h.panel.open();h.panel.dispatch({type:"ambient",value:"dim"});
  const before=h.S().doc;
  assert.equal(await h.panel.saveNext(),false);assert.equal(h.url,URL_START);
  assert.equal(h.S().doc,before);assert.equal(h.panel.dirty(),true);
  assert.match(Editor.status(h.S()).warning,conflict?/changed elsewhere/:/Save refused/);
 }
});
test("browser Save and edit next room waits for the destination image",async()=>{
 const srv=server(null),fetch=srv.fetch,next="/content/Lairs/images/second.jpg";
 srv.fetch=async(url,o)=>url.includes(encodeURIComponent(next))?{ok:true,json:async()=>({configuration:null})}:fetch(url,o);
 const p=page(srv,"dm"),img=p.$("#map");let viewed=URL_START;
 p.ctx.catalog.maps.push({url:next,name:"Second",cols:20});
 p.ctx.viewMap=()=>viewed;
 p.ctx.jumpTo=url=>{viewed=url;img.setAttribute("src",url);img.complete=false;p.panel.roomShown(url);};
 p.part("Open").onclick();await settle();
 p.panel.dispatch({type:"ambient",value:"dim"});
 const pending=p.part("SaveNext").onclick();await settle();
 assert.equal(viewed,next);assert.equal(p.panel.session,null);
 img.complete=true;img.naturalWidth=1000;img.naturalHeight=500;
 for(const fn of p.timers.splice(0))fn();
 assert.equal(await pending,true);assert.equal(p.panel.session.url,next);
 assert.equal(p.part("RoomPosition").textContent,"Room 2 of 2");
});

test("the page darkness-only checkbox is enabled for a closed ordinary door, disabled for open or secret, and undoable once", async () => {
  const grid={squareSizePx:50,offsetXPx:0,offsetYPx:0};
  const stored={version:1,map:URL_START,grid,doorIds:["front"],lightIds:[],vision:{ambient:"dark",walls:[],windows:[],lights:[],doors:[{a:{x:.5,y:.2},b:{x:.6,y:.2},state:"closed"}]}};
  const srv=server(plain(stored)),p=page(srv,"dm");
  p.ctx.catalog.maps[0].calibration=grid;
  await p.ctx.refreshMapConfiguration(URL_START);
  p.part("Open").onclick();await settle();
  const pick=()=>{fire(p.svg,"pointerdown",{clientX:485,clientY:80});fire(p.svg,"pointerup",{clientX:485,clientY:80});};
  pick();
  const box=p.part("DarknessOnly");
  assert.equal(box.disabled,false);assert.equal(box.checked,false);
  box.onchange({target:{checked:true}});
  assert.equal(box.checked,true);assert.equal(p.part("Secret").disabled,true);
  p.part("Undo").onclick();pick();assert.equal(box.checked,false);
  assert.equal(p.panel.session.S.doc.past.length,0);
  p.part("Secret").onchange({target:{checked:true}});assert.equal(box.disabled,true);
  p.part("Secret").onchange({target:{checked:false}});assert.equal(box.disabled,false);
  const button=p.part("Selection").kids.find(b=>b.dataset.action==="door");
  fire(p.part("Selection"),"click",{target:{closest:()=>button}});assert.equal(box.disabled,true);
});
