// Diabolic VTT - a map from the file the DM has (docs/map-import.md): a picture, a page of a PDF, or a Universal VTT file (.dd2vtt, .uvtt, .df2vtt),
// which brings its grid, walls, doors, windows and lights. The same three steps as every import: choose, check, add. What the file does not say, such as
// how many squares wide the map is, is a box to fill in or skip (import-gaps.js). Nothing is sent to the server before Add.
//   squaresIn(name, width, height)   how many squares wide a file name says it is ("Mill 24x18.jpg"), if that fits the picture; or 0
//   universal(text)                  { bytes, type, across, down, walls, doors, windows, lights, dark, notes } of a Universal VTT file
//   gaps(draft) / answer(draft, a)   the boxes, and what is made of the answers: { name, across, ambient, setup, sight } or { wrong }
//   controller(host) / mount(doc)    the steps, without a page and in the page
// Places in a setup are fractions of the picture, as engine/map-configuration.js keeps them. A square is 5 feet.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./import-gaps.js")); else { root.MapImport = factory(root.ImportGaps); root.MapImport.mount(document); }
})(typeof globalThis === "object" ? globalThis : this, function (Gaps) {
  "use strict";
  const LIMITS = { file: 150e6, picture: 20e6, side: 16000, pixels: 64e6, segments: 500, lights: 64, least: 5, most: 120 }, SQUARE = 5;
  const LIGHT = { Bright: "bright", Dim: "dim", Dark: "dark" }, USE = "Use them", LEAVE = "Leave them out";
  const isObject = v => !!v && typeof v === "object" && !Array.isArray(v), count = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many), num = v => typeof v === "number" && Number.isFinite(v) ? v : NaN;
  const titleOf = name => String(name || "").replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/[^\w -]/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "New map";

  // ---------- what a file name says ----------
  function squaresIn(name, width, height) {
    for (const m of String(name).matchAll(/(\d{1,3}) ?(?:x|\u00d7|by) ?(\d{1,3})(?!\d)/gi)) { const [a, b] = [Number(m[1]), Number(m[2])]; if (a >= LIMITS.least && a <= LIMITS.most && b > 1 && Math.abs(a / b / (width / height) - 1) < 0.04) return a; }
    return 0;
  }

  // ---------- a Universal VTT file ----------
  // Places in it are in squares, counted from map_origin. A portal that is not closed is a window, as other tabletops read it.
  function universal(text) {
    const stop = m => { throw Error(m); }; let v; try { v = JSON.parse(text); } catch { stop("This map file is damaged: it cannot be read to its end."); }
    const r = isObject(v) && isObject(v.resolution) ? v.resolution : {}, size = r.map_size || {}, from = r.map_origin || {}, across = num(size.x), down = num(size.y), x0 = num(from.x) || 0, y0 = num(from.y) || 0;
    if (typeof v.image !== "string" || !v.image) stop("This file has no picture in it, so there is no map to show.");
    if (!(across > 0 && down > 0)) stop("This file does not say how large its map is.");
    let bytes; try { bytes = Uint8Array.from(atob(v.image.replace(/^data:[^,]*,/, "").replace(/\s+/g, "")), c => c.charCodeAt(0)); } catch { stop("The picture in this file is damaged."); }
    const place = p => isObject(p) ? { x: (num(p.x) - x0) / across, y: (num(p.y) - y0) / down } : { x: NaN, y: NaN }, notes = [], lists = k => Array.isArray(v[k]) ? v[k] : [];
    const near = 0.02 / Math.max(across, down), tidy = (lines, slack) => lines.map(l => thin(l.map(place).filter(p => Number.isFinite(p.x + p.y)), slack / across));
    const make = slack => {
      const seen = new Set(), pieces = (lines, more) => lines.flatMap(l => l.slice(1).map((b, i) => cut(l[i], b))).filter(s => s && Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y) > near).map(s => ({ a: round(s.a), b: round(s.b), ...more }))
        .filter(s => { const k = [s.a.x + "," + s.a.y, s.b.x + "," + s.b.y].sort().join(" "); if (seen.has(k) || s.a.x === s.b.x && s.a.y === s.b.y) return false; seen.add(k); return true; });
      return [...pieces(tidy(lists("line_of_sight").filter(Array.isArray), slack)), ...pieces(tidy(lists("objects_line_of_sight").filter(Array.isArray), slack), { blocksSight: false })];
    };
    const portals = lists("portals").filter(p => isObject(p) && Array.isArray(p.bounds) && p.bounds.length > 1).map(p => ({ s: cut(place(p.bounds[0]), place(p.bounds.at(-1))), closed: p.closed !== false })).filter(p => p.s && Math.hypot(p.s.a.x - p.s.b.x, p.s.a.y - p.s.b.y) > near).slice(0, LIMITS.segments);
    const doors = portals.filter(p => p.closed).map(p => ({ a: round(p.s.a), b: round(p.s.b), state: "closed" })), windows = portals.filter(p => !p.closed).map(p => ({ a: round(p.s.a), b: round(p.s.b) })), room = LIMITS.segments - portals.length;
    let walls = make(0.01), rough = 0; const exact = walls.length; for (const slack of [0.05, 0.1, 0.2, 0.35, 0.5]) { if (walls.length <= room) break; walls = make(slack); rough = slack; }
    if (walls.length > room) { const long = s => Math.hypot((s.a.x - s.b.x) * across, (s.a.y - s.b.y) * down); walls = [...walls].sort((a, b) => long(b) - long(a)).slice(0, room); notes.push(`This map has ${exact} pieces of wall, and a room holds ${LIMITS.segments}. The longest are taken: look at the walls after adding it.`); }
    else if (rough) notes.push("The curves of its walls are made a little simpler, because a room holds at most " + LIMITS.segments + " pieces of wall.");
    const shining = lists("lights").filter(l => isObject(l) && num(l.range) > 0).map(l => ({ position: place(l.position), feet: Math.min(1000, num(l.range) * SQUARE) })).filter(l => l.position.x >= 0 && l.position.x <= 1 && l.position.y >= 0 && l.position.y <= 1).sort((a, b) => b.feet - a.feet);
    if (shining.length > LIMITS.lights) notes.push(`This map has ${shining.length} lights, and a room holds ${LIMITS.lights}. The largest are taken.`);
    const lights = shining.slice(0, LIMITS.lights).map(l => ({ position: round(l.position), brightFeet: Math.round(l.feet / 2), dimFeet: Math.round(l.feet) }));
    return { bytes, across, down, walls, doors, windows, lights, notes };
  }
  const round = p => ({ x: Math.round(p.x * 1e6) / 1e6, y: Math.round(p.y * 1e6) / 1e6 });
  // the part of a line that is on the picture, or null
  function cut(a, b) {
    let from = 0, to = 1; const dx = b.x - a.x, dy = b.y - a.y; if (!Number.isFinite(dx + dy)) return null;
    for (const [p, q] of [[-dx, a.x], [dx, 1 - a.x], [-dy, a.y], [dy, 1 - a.y]]) { if (!p) { if (q < 0) return null; continue; } const t = q / p; if (p < 0) from = Math.max(from, t); else to = Math.min(to, t); }
    const on = t => ({ x: Math.min(1, Math.max(0, a.x + t * dx)), y: Math.min(1, Math.max(0, a.y + t * dy)) }); return from < to ? { a: on(from), b: on(to) } : null;
  }
  // a line without the points that lie within slack of it
  function thin(points, slack) {
    if (points.length < 3) return points; const keep = new Uint8Array(points.length), todo = [[0, points.length - 1]]; keep[0] = keep[points.length - 1] = 1;
    while (todo.length) {
      const [i, k] = todo.pop(), a = points[i], b = points[k], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy); let far = 0, at = 0;
      for (let n = i + 1; n < k; n++) { const p = points[n], d = len ? Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len : Math.hypot(p.x - a.x, p.y - a.y); if (d > far) { far = d; at = n; } }
      if (far > slack) { keep[at] = 1; todo.push([i, at], [at, k]); }
    }
    return points.filter((_, i) => keep[i]);
  }

  // ---------- the boxes ----------
  const barriers = d => d.vtt ? d.vtt.walls.length + d.vtt.doors.length + d.vtt.windows.length : 0;
  const inside = d => d.vtt ? [[d.vtt.walls.length, "wall"], [d.vtt.doors.length, "door"], [d.vtt.windows.length, "window"], [d.vtt.lights.length, "light"]].filter(x => x[0]).map(x => count(...x)).join(", ") : "";
  function gaps(d) {
    const wrong = d.wrong || {}, box = g => ({ help: "", box: "text", value: "", ...g, ...(Object.hasOwn(wrong, g.path) ? { why: wrong[g.path], found: false, optional: false } : {}) });
    return [box({ path: "/name", label: "Name of the map", value: d.name, skip: "it is called " + d.name, found: true }),
      box({ path: "/across", label: "How many squares wide is it?", box: "number", help: "Count the squares along the top edge. A square is 5 feet. The lines on the small picture show your number.", value: d.across ? String(Math.round(d.across * 100) / 100) : "", skip: "it counts as 30 until you set Squares across on this tab", ...(d.across ? { found: true } : {}) }),
      ...(inside(d) ? [box({ path: "/setup", label: "Its " + inside(d), box: "choice", options: [USE, LEAVE], value: USE, skip: "they are used", found: true })] : []),
      box({ path: "/ambient", label: "How light is it there?", box: "choice", options: Object.keys(LIGHT), help: d.vtt && d.vtt.lights.length ? "Its lights matter in the dark." : "", skip: "it is bright", ...(barriers(d) || d.vtt && d.vtt.lights.length ? {} : { optional: true }) }),
      ...(barriers(d) ? [box({ path: "/sight", label: "Do players see only what their heroes can see?", box: "choice", options: ["Yes", "No"], value: "Yes", skip: "yes", found: true })] : [])];
  }
  function answer(d, a) {
    const text = k => String(a["/" + k] ?? "").trim(), wrong = {}, typed = text("across").replace(",", "."), across = typed ? Number(typed) : d.across && !Object.hasOwn(a, "/across") ? d.across : 0, exact = d.across && typed === String(Math.round(d.across * 100) / 100) ? d.across : across;
    if (typed && !(across >= LIMITS.least && across <= (d.vtt ? 500 : LIMITS.most) && (d.vtt || Number.isInteger(across)))) wrong["/across"] = `Write a whole number from ${LIMITS.least} to ${LIMITS.most}.`;
    if (Object.keys(wrong).length) return { wrong };
    const ambient = LIGHT[text("ambient")] || "bright", use = !!inside(d) && text("setup") !== LEAVE, v = use ? d.vtt : { walls: [], doors: [], windows: [], lights: [] };
    const setup = use || ambient !== "bright" ? { version: 1, ...(d.vtt ? { wallArt: .5 } : {}), ...(exact && d.vtt ? { grid: { squareSizePx: d.width / exact, offsetXPx: 0, offsetYPx: 0 } } : {}), vision: { ambient, walls: v.walls, doors: v.doors, windows: v.windows, lights: v.lights }, doorIds: v.doors.map((_, i) => "door-" + (i + 1)), lightIds: v.lights.map((_, i) => "light-" + (i + 1)) } : null;
    return { name: titleOf(text("name") || d.name), across: exact, setup, sight: !!setup && (use && barriers(d) ? text("sight") !== "No" : ambient !== "bright") };
  }

  // ---------- the steps ----------
  const VTT = /\.(dd2vtt|uvtt|df2vtt)$/i, PICTURE = /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i, fits = file => VTT.test(file.name) || PICTURE.test(file.name) || /^image\//.test(file.type || "");
  // host: { pdf() -> client/pdf-text.js, measure(blob) -> { width, height }, smaller(blob, limits) -> { blob, width, height }, upload(blob, name) -> map, grid(url, across), configure(body), remove(url), show(map), render() }
  function controller(host) {
    const c = { draft: null, message: "", bad: false, busy: false };
    async function run(doing, work) {
      if (c.busy) return false; c.busy = true; c.bad = false; c.message = doing; host.render();
      try { c.message = (await work()) || ""; return true; } catch (e) { c.bad = true; c.message = e.message; return false; } finally { c.busy = false; host.render(); }
    }
    // a picture as the server takes it: PNG, JPEG or WebP, not too large
    async function fitting(blob, d) {
      let size; try { size = await host.measure(blob); } catch { throw Error("This picture cannot be opened. It may be damaged, or of a kind this browser does not know. Save it as PNG or JPEG and choose it again."); }
      const ok = /^image\/(png|jpeg|webp)$/.test(blob.type) && blob.size <= LIMITS.picture && Math.max(size.width, size.height) <= LIMITS.side && size.width * size.height <= LIMITS.pixels;
      if (!ok) { const made = await host.smaller(blob, LIMITS); if (made.blob.size > LIMITS.picture) throw Error("This picture is too large: a map may be at most 20 MB."); d.notes.push(made.width < size.width ? `The picture is made smaller, to ${made.width} \u00d7 ${made.height}, because the game takes at most 20 MB and 64 megapixels.` : "The picture is saved as WebP, which the game can show and which is smaller."); blob = made.blob; size = made; }
      Object.assign(d, { blob, width: size.width, height: size.height });
    }
    async function pictureOf(d, n) {
      const p = d.pages[n], made = await p.read(); if (!made) throw Error(`The picture on page ${p.page} is saved in a way that cannot be read here. Take a screenshot of the page, or save the page as a picture, and choose that.`);
      d.notes = []; await fitting(new Blob([made.bytes], { type: made.type }), d); d.at = n; d.across = squaresIn(d.file, d.width, d.height);
    }
    c.take = file => run("Reading the map...", async () => {
      c.draft = null; c.last = null; if (file.size > LIMITS.file) throw Error("This file is larger than 150 MB, which is too large to read here.");
      const d = { file: file.name, name: titleOf(file.name), notes: [], across: 0, wrong: {} }, head = new Uint8Array(await file.slice(0, 5).arrayBuffer()), start = String.fromCharCode(...head);
      if (start === "%PDF-") {
        const Pdf = await host.pdf(), doc = await Pdf.open(new Uint8Array(await file.arrayBuffer())), pages = [];
        for (let n = 1; n <= doc.count; n++) for (const p of doc.pictures(n).filter(p => p.width >= 400 && p.height >= 400).slice(0, 3)) pages.push({ ...p, page: n });
        if (!pages.length) throw Error("There is no picture in this PDF that is large enough for a map. The map may be drawn in lines: take a screenshot of it, and choose that.");
        d.pages = pages.sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 200); d.kind = "pdf"; let first = 0; for (; ; first++) { try { await pictureOf(d, first); break; } catch (e) { if (first + 1 >= Math.min(5, pages.length)) throw e; } }
      } else if (/^PK/.test(start)) throw Error("This is a ZIP. Choose it in the Homebrew panel on the Characters tab, or open it and choose the map in it.");
      else if (VTT.test(file.name) || /^\s*\{/.test(start)) {
        const text = await file.text(); if (/"format"\s*:\s*"diabolic-vtt-map-setup"/.test(text.slice(0, 2000))) throw Error("These are room setups without a picture. Load them under Room setups, above.");
        d.vtt = universal(text); d.kind = "vtt"; const b = d.vtt.bytes, type = b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : b[0] === 0x52 ? "image/webp" : ""; delete d.vtt.bytes; d.notes = d.vtt.notes; await fitting(new Blob([b], { type }), d); d.across = d.vtt.across;
      } else { d.kind = "picture"; await fitting(file, d); d.across = squaresIn(file.name, d.width, d.height); }
      c.draft = d;
    });
    c.page = n => run("Reading the page...", async () => { await pictureOf(c.draft, n); });
    c.drop = () => { c.draft = null; c.message = ""; c.bad = false; host.render(); };
    // The picture first, because its address is part of its setup. When a later step fails the map is taken out again: no map without its walls.
    c.add = answers => run("Adding the map...", async () => {
      const d = c.draft, made = answer(d, answers); d.wrong = made.wrong || {}; if (made.wrong) { d.typed = answers; throw Error("One answer will not do yet."); }
      d.typed = answers; const map = await host.upload(d.blob, made.name);
      try {
        if (made.across && !(made.setup && made.setup.grid)) await host.grid(map.url, made.across);
        if (made.setup) { await host.configure({ type: "save", url: map.url, configuration: { ...made.setup, map: map.url } }); if (made.sight) await host.configure({ type: "toggle", url: map.url, enabled: true }); }
      } catch (e) { await host.remove(map.url).catch(() => {}); throw Error("The map was not added. " + e.message + (made.setup && inside(d) ? " You can add it without its walls and lights: choose \"" + LEAVE + "\" under What was found." : "")); }
      c.draft = null; c.last = map; host.show(map); return `"${map.name}" is a map of this game now.` + (made.across ? "" : " Set Squares across to match its squares.") + " Players see it when you go there.";
    });
    return c;
  }

  function html(c, esc) {
    const d = c.draft, said = c.message ? `<p role="status" class="${c.bad ? "bad" : "hint"}">${esc(c.message)}</p>` : ""; if (!d) return said;
    const pages = d.pages && d.pages.length > 1 ? `<label>Which picture? <select data-m="page">${d.pages.map((p, i) => `<option value="${i}"${i === d.at ? " selected" : ""}>page ${p.page}, ${p.width} \u00d7 ${p.height}</option>`).join("")}</select></label>` : "";
    return `<h4>2. Check <small>${esc(d.file)}</small> <button type="button" class="mini" data-m="close">Put it away</button></h4><p>${esc(`A picture of ${d.width} \u00d7 ${d.height}` + (d.across ? `, ${Math.round(d.across * 100) / 100} squares wide` : "") + (inside(d) ? ", with " + inside(d) : "") + ".")}</p>
      ${pages}<canvas data-m="look" role="img" aria-label="The map with its squares"></canvas>${said}${d.notes.map(n => `<p class="hint">${esc(n)}</p>`).join("")}
      <form data-m="add">${Gaps.html(gaps(d), d.typed || {}, esc)}<h4>3. Add</h4><button type="submit">Add this map</button><p class="hint">Empty boxes are skipped. Nothing is saved before you press Add.</p></form>`;
  }

  function mount(doc) {
    const box = doc.getElementById("mapImport"), form = doc.getElementById("mapUploadForm"), file = doc.getElementById("mapUploadFile"), home = box && box.parentElement; if (!box || !form || !file) return null;
    const esc = s => String(s).replace(/[&<>"']/g, ch => "&#" + ch.charCodeAt(0) + ";"), loaded = new Map(); let bitmap = null, shown = null;
    const script = src => { if (!loaded.has(src)) loaded.set(src, new Promise((yes, no) => { const s = doc.createElement("script"); s.src = ContentKey.src(src); s.onload = yes; s.onerror = () => { loaded.delete(src); no(Error("A part of this page could not be loaded. Try again.")); }; doc.head.append(s); })); return loaded.get(src); };
    const headers = () => ({ "X-Role": me.role, "X-Name": me.name, "X-Connection": connection }), told = async r => { if (!r.ok) throw Error(await refusalText(r)); return r; };
    const post = (url, body) => fetch(url, { method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(told);
    const open = async blob => { try { return await createImageBitmap(blob); } catch { // (a drawing such as SVG is opened as a picture)
      const url = URL.createObjectURL(blob), i = new Image(); try { await new Promise((yes, no) => { i.onload = yes; i.onerror = no; i.src = ContentKey.src(url); }); return i; } finally { setTimeout(() => URL.revokeObjectURL(url), 10000); } } }, sizeOf = b => ({ width: b.naturalWidth || b.width, height: b.naturalHeight || b.height });
    const c = controller({
      pdf: async () => { await script("pdf-form.js"); await script("pdf-text.js"); return window.PdfText; },
      async measure(blob) { bitmap = await open(blob); const s = sizeOf(bitmap); if (!s.width || !s.height) throw Error("empty"); return s; },
      async smaller(blob, most) {
        const size = sizeOf(bitmap), canvas = doc.createElement("canvas"); let by = Math.min(1, most.side / Math.max(size.width, size.height), Math.sqrt(most.pixels / (size.width * size.height)));
        for (; ; by *= 0.8) { canvas.width = Math.floor(size.width * by); canvas.height = Math.floor(size.height * by); canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height); const made = await new Promise(yes => canvas.toBlob(yes, "image/webp", 0.9)); if (!made) throw Error("This picture is too large for this browser."); if (made.size <= most.picture || by < 0.2) return { blob: made, width: canvas.width, height: canvas.height }; }
      },
      upload: async (blob, name) => (await told(await fetch("/api/map-upload", { method: "POST", headers: { ...headers(), "Content-Type": blob.type, "X-Map-Name": name }, body: blob }))).json(),
      grid: (url, cols) => post("/api/action", { type: "grid", url, cols }), configure: body => post("/api/map-configuration", body), remove: url => post("/api/map-manage", { type: "delete", url }),
      show(map) { if (!catalog.maps.some(m => m.url === map.url)) catalog.maps.push(map); renderCatalog(); jumpTo(map.url); },
      render() { box.innerHTML = html(c, esc); box.hidden = !c.draft && !c.message; if (c.draft !== shown) { shown = c.draft; file.value = ""; } for (const x of box.querySelectorAll("button, input, select")) x.disabled = c.busy; look(); }
    });
    // the small picture, with lines where the squares would be
    function look() {
      const canvas = box.querySelector("canvas"), d = c.draft; if (!canvas || !bitmap || !d) return; const typed = box.querySelector('[data-gap="/across"]'), across = typed ? Number(typed.value.replace(",", ".")) || 0 : d.across, k = Math.min(1, 640 / d.width), g = canvas.getContext("2d");
      canvas.width = Math.max(1, Math.round(d.width * k)); canvas.height = Math.max(1, Math.round(d.height * k)); g.drawImage(bitmap, 0, 0, canvas.width, canvas.height); const line = (a, b) => { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); };
      if (across >= LIMITS.least && across <= 500) { const s = canvas.width / across; for (const [colour, off] of [["rgba(0,0,0,.6)", 0], ["rgba(255,255,255,.6)", 1]]) { g.strokeStyle = colour; g.lineWidth = 1; for (let x = s; x < canvas.width; x += s) line({ x: x + off, y: 0 }, { x: x + off, y: canvas.height }); for (let y = s; y < canvas.height; y += s) line({ x: 0, y: y + off }, { x: canvas.width, y: y + off }); } }
      const use = box.querySelector('[data-gap="/setup"]'); if (d.vtt && (!use || use.value !== LEAVE)) for (const [list, colour] of [[d.vtt.walls, "#e23"], [d.vtt.doors, "#3b6"], [d.vtt.windows, "#39f"]]) { g.strokeStyle = colour; g.lineWidth = 2; for (const s of list) line({ x: s.a.x * canvas.width, y: s.a.y * canvas.height }, { x: s.b.x * canvas.width, y: s.b.y * canvas.height }); }
    }
    for (const el of form.querySelectorAll("[data-old]")) el.hidden = true; // (the name is asked in the Check step)
    file.addEventListener("change", () => { const f = file.files[0]; if (f && isDM()) { home.append(box); c.take(f); } });
    box.addEventListener("input", look); box.addEventListener("click", e => { if (e.target.dataset && e.target.dataset.m === "close") c.drop(); });
    box.addEventListener("change", e => { if (e.target.dataset && e.target.dataset.m === "page") c.page(Number(e.target.value)); });
    box.addEventListener("submit", e => { e.preventDefault(); if (!c.busy) c.add(Gaps.read(e.target)); });
    // in another panel: the steps are shown in that place, until a map is chosen here again
    c.bring = (f, place) => { place.append(box); return c.take(f); };
    return (api.panel = c);
  }
  const api = { squaresIn, universal, gaps, answer, controller, html, mount, fits, LIMITS, panel: null };
  return api;
});
