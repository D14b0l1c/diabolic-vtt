"use strict";
// Lighting and surface effects on the map (Settings, "Lighting and surfaces on this screen"; docs/map-effects.md). One WebGL 2
// canvas, #mapEffects, directly over the picture and under everything else of the board: sketches, grid, a player's darkness,
// tokens. The picture itself stays where it was, so a browser that cannot draw the effects, a lost graphics chip or a map being
// edited simply shows it. Everything is worked out from what this screen already has; nothing is asked of the server or sent.
const MapEffects = (function () {
  const Core = MapEffectsCore, Text = MapEffectsShaders, board = $("#board"), picture = $("#map"), stage = $("#stage");
  const MOST = 2200000, SIDE = 4096, STANDING = 1024, DRIFT = 40, BLADES = 60000; // canvas pixels, a picture's side, the shadow map's side, ms between frames that drift, blades of grass
  let choice = Core.read(localStorage), canvas = null, gl = null, kit = null, broken = false, asked = 0, timer = 0;
  let room = null, tokens = [], before = null, last = 0, pace = Core.pace(), lit = "";
  const on = name => choice.on.includes(name), calm = () => document.body.classList.contains("reduce-motion");
  const wanted = () => choice.on.length > 0 && !broken && !document.hidden && stage.clientWidth > 0 && picture.complete && picture.naturalWidth > 0
    && !board.classList.contains("map-editing") && !board.classList.contains("nomap");

  // ---------- the graphics chip ----------
  function program(fragment, vertex = Text.VERTEX) {
    const p = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); }
    gl.bindAttribLocation(p, 0, "at"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const places = {}; return { p, at: name => (name in places ? places[name] : (places[name] = gl.getUniformLocation(p, name))) };
  }
  function texture(mips) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t;
  }
  // a picture to draw into; fine: more than eight bits, where the chip can
  function target(w, h, mips, fine) {
    const t = texture(mips), frame = gl.createFramebuffer(), deep = fine && kit.fine;
    gl.texImage2D(gl.TEXTURE_2D, 0, deep ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, frame, w, h, mips };
  }
  const drop = x => { if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.frame); } };
  // runs one program over the whole of a target (null: the screen). values: numbers, [x, y], Float32Array of lamps, { t } textures
  function run(prog, into, values, many = 0) {
    gl.useProgram(prog.p); gl.bindFramebuffer(gl.FRAMEBUFFER, into ? into.frame : null); gl.viewport(0, 0, into ? into.w : canvas.width, into ? into.h : canvas.height);
    gl.uniform1f(prog.at("upright"), into ? 0 : 1); let unit = 0;
    for (const [name, v] of Object.entries(values)) {
      const place = prog.at(name); if (!place) continue;
      if (v && v.t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(place, unit++); }
      else if (name === "count") gl.uniform1i(place, v);
      else if (v instanceof Float32Array) gl.uniform3fv(place, v);
      else if (Array.isArray(v)) gl.uniform2f(place, v[0], v[1]);
      else gl.uniform1f(place, +v);
    }
    if (many) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, many); } else gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (into && into.mips) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, into.t); gl.generateMipmap(gl.TEXTURE_2D); }
  }
  function start() {
    if (!canvas) {
      canvas = document.createElement("canvas"); canvas.id = "mapEffects"; canvas.setAttribute("aria-hidden", "true"); canvas.hidden = true;
      picture.after(canvas);
      canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); kit = null; hide(); });
      canvas.addEventListener("webglcontextrestored", () => ask());
      gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    }
    if (!gl) throw new Error("no WebGL 2");
    if (gl.isContextLost()) return false;
    const fine = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
    kit = { fine, programs: {} }; lit = "";
    const triangle = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, triangle); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const name of ["SURFACE", "HOLLOWS", "LIT", "GLOW", "FOG", "SCREEN"]) kit.programs[name] = program(Text[name]);
    kit.programs.BLADE = program(Text.BLADE_COLOUR, Text.BLADE);
    return true;
  }

  // ---------- what goes in ----------
  // the picture and what its paint says of the surface: once for each picture and square size
  function surface(size, square) {
    const key = [picture.currentSrc || picture.src, size.w, size.h, square].join("|"); if (kit.surfaceKey === key) return;
    if (kit.picture) gl.deleteTexture(kit.picture.t); drop(kit.surface);
    const side = Math.min(SIDE, gl.getParameter(gl.MAX_TEXTURE_SIZE)), k = Math.min(1, side / Math.max(size.w, size.h));
    let from = picture;
    if (k < 1 || /\.svg(?:[?#]|$)/i.test(picture.src)) { from = document.createElement("canvas"); from.width = Math.max(1, Math.round(size.w * k)); from.height = Math.max(1, Math.round(size.h * k)); from.getContext("2d").drawImage(picture, 0, 0, from.width, from.height); }
    kit.picture = { t: texture(true) }; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, from); gl.generateMipmap(gl.TEXTURE_2D);
    const half = Math.min(1, 2048 / Math.max(size.w, size.h)), w = Math.max(1, Math.round(size.w * half)), h = Math.max(1, Math.round(size.h * half)), raw = target(w, h, true, true);
    kit.surface = target(w, h, true, true);
    // the detail levels count from the texture's own pixels, so the sizes are given in those
    const wide = (from.naturalWidth || from.width);
    run(kit.programs.SURFACE, raw, { picture: kit.picture, size: [wide, from.naturalHeight || from.height], square: square * wide / size.w });
    run(kit.programs.HOLLOWS, kit.surface, { surface: raw, size: [w, h], square: square * w / size.w });
    drop(raw); kit.surfaceKey = key; lit = "";
  }
  // the shadow map: how high whatever stands on the map is. Tokens are taken as they are drawn, a dragged one in the hand included.
  function standing(size, square, lines) {
    const spots = tokens.map(x => [parseFloat(x.el.style.left), parseFloat(x.el.style.top), parseFloat(x.el.style.width) / 2]).filter(s => s.every(Number.isFinite));
    const key = JSON.stringify([size, square, lines, spots]); if (kit.standingKey === key) return false;
    const c = kit.sheet || (kit.sheet = document.createElement("canvas")), k = Math.min(1, STANDING / Math.max(size.w, size.h));
    c.width = Math.max(1, Math.round(size.w * k)); c.height = Math.max(1, Math.round(size.h * k));
    const ctx = c.getContext("2d"); ctx.fillStyle = "black"; ctx.fillRect(0, 0, c.width, c.height); ctx.setTransform(c.width / size.w, 0, 0, c.height / size.h, 0, 0);
    ctx.fillStyle = "rgb(110,110,110)"; for (const [x, y, r] of spots) { ctx.beginPath(); ctx.arc(x, y, r * .92, 0, 7); ctx.fill(); }
    ctx.strokeStyle = "white"; ctx.lineCap = "round"; ctx.lineWidth = Math.max(square * .12, 1.5 / k); ctx.beginPath(); for (const [x, y, x2, y2] of lines) { ctx.moveTo(x, y); ctx.lineTo(x2, y2); } ctx.stroke();
    if (!kit.standing) kit.standing = { t: texture(true) };
    gl.bindTexture(gl.TEXTURE_2D, kit.standing.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    kit.standingKey = key; return true;
  }

  // ---------- a frame ----------
  function hide() { if (canvas) canvas.hidden = true; clearTimeout(timer); timer = 0; before = null; last = 0; }
  function ask() { if (!asked && choice.on.length && !broken) asked = requestAnimationFrame(frame); }
  function frame(now) {
    asked = 0; if (!wanted()) return hide();
    try { if (!kit && !start()) return; draw(now); }
    catch (e) { broken = true; kit = null; hide(); console.error("The map's lighting effects are switched off on this screen", e); said(); }
  }
  function draw(now) {
    const size = mapSize(), square = cell(), box = { w: stage.clientWidth, h: stage.clientHeight }, r = Core.shown(view, box), url = viewMap(), dm = isDM();
    const moves = ["fog", "clouds", "grass", "reflection"].some(on), drifting = moves && !calm() && !pace.still;
    if (last && drifting && now - last < 1000 && pace.frame(now - last - DRIFT)) kit.sizeKey = "";
    const b = Core.buffer(box, devicePixelRatio || 1, MOST, pace.scale), sizeKey = b.w + "x" + b.h;
    if (kit.sizeKey !== sizeKey) {
      drop(kit.lit); drop(kit.glow); drop(kit.fog); drop(kit.grass); canvas.width = b.w; canvas.height = b.h; const part = n => [Math.max(1, Math.ceil(b.w / n)), Math.max(1, Math.ceil(b.h / n))];
      kit.lit = target(b.w, b.h, false, true); kit.glow = target(...part(4), true, true); kit.fog = target(...part(4), false, true); kit.grass = target(b.w, b.h, false, false); kit.sizeKey = sizeKey; lit = "";
    }
    Object.assign(canvas.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
    surface(size, square);
    const own = dm && room && room.map === url ? room : null, shadows = on("shadows") || on("occlusion") || on("fog");
    const lines = shadows ? Core.walls(own, url, size) : [], moved = standing(size, square, lines);
    const all = Core.lights({ map: url, size, square, configuration: own, extinguished: ((state.roomLightState || {})[url] || {}).extinguished, markers: dm ? null : state.playerLights, tokens: tokens.map(x => x.t), carried: state.carriedLights || {} });
    const lamps = Core.near(all, r), packed = new Float32Array(Core.MAX_LIGHTS * 3); lamps.forEach((l, i) => packed.set([l.x, l.y, l.reach], i * 3));
    const ambient = own ? own.vision.ambient : (state.sight && state.sight.map === url && state.sight.ambient) || "bright", gloom = !lamps.length ? 1 : ambient === "dark" ? .72 : ambient === "dim" ? .85 : .95;
    const shared = { standing: kit.standing, size: [size.w, size.h], origin: [r.x, r.y], extent: [r.w, r.h], square, count: lamps.length, "lamps[0]": packed, gloom, shades: on("shadows") };
    const key = JSON.stringify([r, lamps, gloom, choice.on]);
    if (moved || key !== lit) {
      run(kit.programs.LIT, kit.lit, { ...shared, picture: kit.picture, surface: kit.surface, raised: on("displacement"), normals: on("normal"), roughs: on("roughness"), hollows: on("occlusion"), deep: on("subsurface"), detail: on("detail") });
      if (on("bloom")) run(kit.programs.GLOW, kit.glow, { lit: kit.lit });
      lit = key;
    }
    const time = calm() ? 0 : now / 1000 % 3600, air = on("fog") || on("clouds");
    if (air) run(kit.programs.FOG, kit.fog, { ...shared, time, mist: on("fog"), clouds: on("clouds") });
    // six blades to a square's side, as long as that is not more than the device should draw: far out they are too small to see
    const across = Math.ceil(r.w / square * 6) + 2, blades = on("grass") ? across * (Math.ceil(r.h / square * 6) + 2) : 0, grass = blades > 0 && blades < BLADES;
    if (grass) run(kit.programs.BLADE, kit.grass, { ...shared, surface: kit.surface, picture: kit.picture, lit: kit.lit, time, across }, blades);
    const slide = on("motion") && !calm() ? Core.velocity(before, r) : [0, 0], turn = (state.init || {})[url], act = turn && !turn.waiting && turn.order && turn.order[turn.turn], mine = dm ? null : tokens.find(x => x.t.sheetId && x.t.sheetId === (playing() || {}).id);
    run(kit.programs.SCREEN, null, { lit: kit.lit, glow: kit.glow, fog: kit.fog, grass: kit.grass, surface: kit.surface, time, gloom, air, blades: grass, mirror: on("reflection"), film: on("film"), origin: [r.x, r.y], extent: [r.w, r.h], size: [size.w, size.h], square, slide,
      focus: Core.focus(tokens.map(x => x.t), [act && act.tokenId, sel, mine && mine.t.id], size, r), depth: on("depth"), bloom: on("bloom") });
    canvas.hidden = false; before = r; last = 0; clearTimeout(timer); timer = 0;
    if (slide[0] || slide[1]) ask(); // one more frame, sharp again when the map has come to rest
    else if (drifting) { last = now; timer = setTimeout(ask, DRIFT); }
  }

  // ---------- tokens ----------
  // app.js hands over each token as it draws it, then says the drawing is done. A token that moved glides there with a short blur.
  let next = [];
  function token(el, t) { next.push({ el, t }); }
  function tokensDrawn() {
    const old = new Map(tokens.map(x => [x.t.id, x])); tokens = next; next = [];
    if (on("motion") && !broken && !calm()) for (const { el, t } of tokens) {
      const was = old.get(t.id); if (!was || was.t.map !== t.map || typeof el.animate !== "function") continue;
      const x = parseFloat(was.el.style.left) - parseFloat(el.style.left), y = parseFloat(was.el.style.top) - parseFloat(el.style.top), far = Math.hypot(x, y) / cell();
      if (!(far > .4 && far < 24)) continue;
      const blur = Math.min(4, 1 + far * .4) / 40 * cell();
      el.animate([{ translate: `${x}px ${y}px`, filter: `blur(${blur}px)` }, { translate: `${x * .12}px ${y * .12}px`, filter: `blur(${blur * .5}px)`, offset: .75 }, { translate: "0px 0px", filter: "blur(0px)" }], { duration: Math.min(420, 160 + far * 30), easing: "ease-out" });
    }
    ask();
  }

  // ---------- Settings ----------
  const level = $("#setEffects"), boxes = [...document.querySelectorAll("[data-effect]")], note = $("#setEffectsNote");
  function said() {
    board.classList.toggle("rim-light", on("rim") && !broken); // the lit edge of the tokens is the style sheet's
    level.value = choice.level; for (const b of boxes) b.checked = on(b.dataset.effect);
    note.textContent = broken ? "This browser cannot draw them. The map is shown as it is." : ["fog", "depth", "clouds", "reflection"].some(on) ? "Lower this if the map feels slow or the device gets warm." : "";
  }
  function choose(name, list) { Core.write(localStorage, name, list); choice = Core.read(localStorage); broken = false; pace = Core.pace(); lit = ""; said(); if (choice.on.length) ask(); else hide(); }
  level.addEventListener("change", () => choose(level.value, choice.on));
  for (const b of boxes) b.addEventListener("change", () => choose("own", boxes.filter(x => x.checked).map(x => x.dataset.effect)));
  $("#setReduceMotion").addEventListener("change", () => setTimeout(ask));
  document.addEventListener("visibilitychange", ask);
  new ResizeObserver(ask).observe(stage);
  new MutationObserver(ask).observe(board, { attributes: true, attributeFilter: ["class"] }); // editing the map begins or ends
  picture.addEventListener("load", ask);
  said();
  return Object.freeze({ token, tokensDrawn, viewChanged: ask, configurationLoaded: (url, v) => { room = v && v.configuration || null; ask(); }, on });
})();
