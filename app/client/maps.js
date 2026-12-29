// Diabolic VTT - the Map Builder's own page (docs/map-library.md): make, open, rename, copy and delete maps with no game running, save one as
// a file, bring one in, and add a copy to a campaign or a game. The drawing itself is the table's own page (map-builder.js, region-builder.js),
// told by maps-host.js where these maps are.
"use strict";
const Maps = (() => {
  const HOST = MapBuilderHost, $ = q => document.querySelector(q), esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const say = text => { $("#chMsg").textContent = text || ""; }, newId = () => [...crypto.getRandomValues(new Uint32Array(4))].join("-"), many = (n, one) => n + " " + one + (n === 1 ? "" : "s");
  function toast(text) { const t = $("#toast"); t.textContent = text; t.className = "good"; t.hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 5000); }
  let maps = [];

  async function ask(method, path, body, raw) {
    let r; try { r = await fetch(HOST.base + path, { method, cache: "no-store", headers: { ...HOST.headers(), ...(body && !raw ? { "Content-Type": "application/json" } : {}) }, body: body && !raw ? JSON.stringify(body) : body }); } catch { throw new Error("The server did not answer. Try again."); }
    if (raw === "file" && r.ok) return r;
    const out = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error((out && out.error && out.error.message) || "The server could not do that."), { code: out && out.error && out.error.code, status: r.status, seen: out && out.error && out.error.seen });
    return out;
  }

  // ----- the list -----
  function row(m) {
    const name = esc(m.name), b = (what, text, cls = "ghost") => `<button type="button" class="${cls}" data-do="${what}" aria-label="${text === "Add to a campaign or game" ? "Add " + name + " to a campaign or game" : text === "Save as file" ? "Save " + name + " as a file" : text + " " + name}">${text}</button>`;
    return `<li class="ch-row" data-map="${esc(m.id)}"><div class="ch-who"><b>${name}</b><small>${m.rooms.length ? esc(many(m.rooms.length, "room") + ": " + m.rooms.slice(0, 4).map(r => r.name).join(", ") + (m.rooms.length > 4 ? "…" : "")) : "No room yet"} · changed ${esc(new Date(m.updatedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }))}</small></div>
      <div class="ch-do">${b("open", "Open", "go")}${b("rename", "Rename")}${b("copy", "Copy")}${b("file", "Save as file")}${b("add", "Add to a campaign or game")}${b("remove", "Delete", "danger")}</div></li>`;
  }
  async function refresh() {
    try {
      maps = (await ask("GET", "")).things; $("#mpKey").hidden = true; $("#mpAll").hidden = $("#mpYours").hidden = false;
      $("#chList").innerHTML = maps.map(row).join(""); $("#chNone").hidden = maps.length > 0; return true;
    } catch (e) {
      $("#mpAll").hidden = $("#mpYours").hidden = true; const key = e.status === 403 && e.code === "DM_REQUIRED"; $("#mpKey").hidden = !key;
      say(e.status === 404 ? "The Map Builder is switched off on this server. Start it with BUILDERS=1 (docs/map-library.md says how)." : key && !sessionStorage.getItem("dvtt-dm-key") ? "" : e.message); return false;
    }
  }

  // ----- the card: one question at a time, above the list -----
  let submit = null;
  function card(html, onSubmit) { $("#mpCard").innerHTML = html; submit = onSubmit || null; const f = $("#mpCard :is(input:not([type=file]), select, button)"); if (f) f.focus(); if (html) $("#mpCard").scrollIntoView({ block: "nearest" }); }
  const closed = () => { card(""); bringing = null; };
  const nameBox = value => `<label>Name <input name="name" maxlength="80" required value="${esc(value)}"></label>`, buttons = ok => `<p class="ch-do"><button class="go">${ok}</button> <button type="button" class="ghost" data-do="close">Cancel</button></p>`;
  const freeName = name => { const all = new Set(maps.map(m => m.name)); let out = name.slice(0, 80); for (let i = 2; all.has(out); i++) out = name.replace(/ \d+$/, "").slice(0, 74) + " " + i; return out; };

  const DO = {
    open: m => openMap(m.id),
    rename: m => card(`<form><h3>Rename ${esc(m.name)}</h3>${nameBox(m.name)}${buttons("Rename")}</form>`, async v => { await ask("POST", "/" + m.id + "/rename", { name: v.name }); closed(); await refresh(); }),
    copy: m => { const id = newId(); card(`<form><h3>Copy ${esc(m.name)}</h3>${nameBox(freeName(m.name + " copy"))}${buttons("Copy")}</form>`, async v => { await ask("POST", "/" + m.id + "/copy", { operationId: id, name: v.name }); closed(); await refresh(); toast("Copied. The two are separate from now on."); }); },
    async file(m) {
      const r = await ask("GET", "/" + m.id + "/file", undefined, "file"), blob = await r.blob(); download(blob, m.name.replace(/[\\/:*?"<>|]/g, "-") + ".dvttmap.json");
      const text = await blob.text(), own = Object.values(JSON.parse(text).files["atlas.json"].projects[0].pictures).filter(a => !["allowed", "with-attribution"].includes(a.license.redistribution)).map(a => a.name);
      toast(m.name + " is saved as a file."); if (own.length) say("The file holds " + (own.length === 1 ? "a picture" : "pictures") + " of which nobody has said that others may have " + (own.length === 1 ? "it" : "them") + ": " + own.slice(0, 5).join(", ") + ". Ask whoever made " + (own.length === 1 ? "it" : "them") + " before you pass the file on.");
    },
    add: m => addMap(m.id),
    async remove(m) { if (!confirm("Delete “" + m.name + "”" + (m.rooms.length > 1 ? " with its " + m.rooms.length + " rooms" : "") + "? This cannot be undone. Copies in games, campaigns and files stay.")) return; await ask("DELETE", "/" + m.id); await refresh(); toast("Deleted."); $("#mpNew").focus(); },
  };
  function download(blob, name) { const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); }
  function openMap(id) { say(""); closed(); MapBuilder.open(id); }

  // ----- to a campaign or a game: a copy, with the pictures of its rooms as this page draws them -----
  const base64 = blob => new Promise((done, failed) => { const r = new FileReader(); r.onload = () => done(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = () => failed(new Error("This browser could not read the picture it drew.")); r.readAsDataURL(blob); });
  async function addMap(id) {
    const m = (await ask("GET", "")).things.find(x => x.id === id); // asked now: rooms drawn since the list was shown are not in it
    if (!m) throw new Error("This map is not there any more."); if (!m.rooms.length) throw new Error("This map has no room yet. Open it and make one first.");
    let drawn = null; const ids = new Map(); // asked again after a lost answer, the same place gets the same request
    const out = await AddTo.open({ name: m.name, kinds: ["game", "campaign"], note: "A copy goes there. A change you make here afterwards comes into an open game when you add the map there again. Players see nothing of it until you play it.", async onPick(place) {
      const key = place.kind + place.id, pictures = {}; if (!ids.has(key)) ids.set(key, newId());
      drawn = drawn || await MapBuilder.pictures(id); for (const [room, blob] of drawn) pictures[room] = await base64(blob);
      const send = more => ask("POST", "/" + id + "/add", { operationId: ids.get(key), ...(place.kind === "campaign" ? { campaign: place.ref } : { game: place.id, ...more }), pictures });
      let r;
      try { r = await send({ there: "ask" }); } catch (e) {
        if (e.code !== "ALREADY_THERE") throw e;
        const open = place.running !== false, up = open && confirm(e.message + "\n\nOK updates it with your changes. Heroes, doors and what was explored stay.\nCancel asks about adding a second one.");
        if (up) for (let yes = {}; !r;) try { r = await send({ there: "update", ...yes }); } catch (x) { // changed once more while the question stood: it is asked again
          if (x.code !== "CHANGED_IN_GAME" || !x.seen) throw x; if (!confirm(x.message + " Update it all the same?")) throw new Error("Nothing was changed."); yes = { overwrite: x.seen };
        }
        else if (confirm((open ? "" : e.message + " To update it, open that game first.\n\n") + "Add “" + m.name + "” as a second map, beside the one that is there?")) r = await send({ there: "copy" }); else throw new Error("Nothing was added.");
      }
      if (r.updated) return m.name + " in " + place.name + " is as you have it here now.";
      return r.waits ? m.name + " waits for " + place.name + ". Its rooms are on the Map tab when that game is opened." : m.name + " is in " + place.name + " now: " + r.maps.join(", ") + "." + (place.kind === "campaign" ? " New games of it have it." : " You find it on the Map tab.");
    } });
    if (out) { say(out.said); toast("Added to " + out.place.name + "."); }
  }

  // ----- from a file -----
  let bringing = null, bitmap = null; // bringing: { steps } for a picture, or { bytes, id } for a map file
  const canvasBlob = (c, q) => new Promise(done => c.toBlob(done, "image/webp", q));
  const steps = MapImport.controller({
    async pdf() { for (const src of ["pdf-form.js", "pdf-text.js"]) if (!document.querySelector(`script[src="${src}"]`)) await new Promise((yes, no) => { const s = document.createElement("script"); Object.assign(s, { src, onload: yes, onerror: () => { s.remove(); no(new Error("A part of this page could not be loaded. Try again.")); } }); document.head.append(s); }); return window.PdfText; },
    async measure(blob) { try { bitmap = await createImageBitmap(blob); } catch { const i = new Image(), url = URL.createObjectURL(blob); i.src = ContentKey.src(url); await i.decode(); bitmap = i; } const s = { width: bitmap.naturalWidth || bitmap.width, height: bitmap.naturalHeight || bitmap.height }; if (!s.width || !s.height) throw new Error("empty"); return s; },
    async smaller(blob, most) {
      const w = bitmap.naturalWidth || bitmap.width, h = bitmap.naturalHeight || bitmap.height, c = document.createElement("canvas");
      for (let by = Math.min(1, most.side / Math.max(w, h), Math.sqrt(most.pixels / (w * h))); ; by *= .8) { c.width = Math.floor(w * by); c.height = Math.floor(h * by); c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height); const made = await canvasBlob(c, .9); if (!made) throw new Error("This picture is too large for this browser."); if (made.size <= most.picture || by < .2) return { blob: made, width: c.width, height: c.height }; }
    },
    render() { if (bringing && bringing.steps) shown(); },
  });
  // the Check step of a picture is that of the table's own import (map-import.js); only the last step differs: it becomes a drawing
  function shown() {
    $("#mpCard").innerHTML = steps.draft || steps.message ? "<div>" + MapImport.html(steps, esc) + "</div>" : ""; for (const x of $("#mpCard").querySelectorAll("button, input, select")) x.disabled = steps.busy; look();
  }
  function look() {
    const c = $("#mpCard canvas"), d = steps.draft; if (!c || !d || !bitmap) return; const typed = $('#mpCard [data-gap="/across"]'), across = typed ? Number(typed.value.replace(",", ".")) || 0 : d.across, k = Math.min(1, 640 / d.width), g = c.getContext("2d");
    c.width = Math.max(1, Math.round(d.width * k)); c.height = Math.max(1, Math.round(d.height * k)); g.drawImage(bitmap, 0, 0, c.width, c.height);
    const line = (x, y, x2, y2, color, width = 1) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); };
    if (across >= 5 && across <= 500) for (let n = 1, s = c.width / across; n * s < Math.max(c.width, c.height); n++) for (const [off, color] of [[0, "rgba(0,0,0,.6)"], [1, "rgba(255,255,255,.6)"]]) { line(n * s + off, 0, n * s + off, c.height, color); line(0, n * s + off, c.width, n * s + off, color); }
    if (d.vtt) for (const [list, color] of [[d.vtt.walls, "#e23"], [d.vtt.doors, "#3b6"], [d.vtt.windows, "#39f"]]) for (const s of list) line(s.a.x * c.width, s.a.y * c.height, s.b.x * c.width, s.b.y * c.height, color, 2);
  }
  async function take(file) {
    say(""); closed(); const head = await file.slice(0, 200).text();
    if (/"format"\s*:\s*"diabolic-vtt-map"/.test(head)) {
      card(`<p role="status">Reading the map…</p>`); const about = await ask("POST", "/import?check=1", file, true), id = newId(); bringing = { file };
      return card(`<form><h3>Check: ${esc(about.name)}</h3><ul>${about.rooms.map(r => `<li>${esc(r.name)}, ${r.columns} × ${r.rows} squares</li>`).join("") || "<li>No room yet</li>"}</ul>
        <p>${esc([about.pictures ? many(about.pictures, "picture") + " of its maker's own" : "", about.templates ? many(about.templates, "template") : "", about.regionMap ? "a region map" : ""].filter(Boolean).join(", ") || "Drawn with the art of Diabolic VTT.")}</p>
        ${about.notCleared.length ? `<p class="hint">Nobody has said that others may have ${esc(about.notCleared.slice(0, 5).join(", "))}. You can use it here. Ask its maker before you pass it on.</p>` : ""}${about.had ? '<p class="hint">You have a map of that name. This one comes beside it, and yours stays as it is.</p>' : ""}${nameBox(freeName(about.name))}${buttons("Add to your maps")}</form>`,
        async v => { await ask("POST", "/import?" + new URLSearchParams({ operationId: id, name: v.name }), file, true); closed(); await refresh(); toast(v.name + " is here."); });
    }
    if (file.name.endsWith(".json") && /^\s*\{/.test(head)) throw new Error("This file is not a map saved by the Map Builder.");
    bringing = { steps: true, id: [newId(), newId(), newId()] }; await steps.take(file);
  }
  async function fromPicture(answers) {
    const d = steps.draft, made = MapImport.answer(d, answers); d.typed = answers; d.wrong = made.wrong || {}; if (made.wrong) { steps.bad = true; steps.message = "One answer will not do yet."; return shown(); }
    const { id } = bringing, across = made.across || 30, busy = text => { steps.busy = true; steps.bad = false; steps.message = text; shown(); };
    try {
      busy("Making the map…"); const name = freeName(made.name), map = bringing.map = bringing.map || (await ask("POST", "", { operationId: id[0], name })).id;
      const a = await ask("POST", "/" + map + "/assets?" + new URLSearchParams({ name: made.name, redistribution: "unknown" }), d.blob, true), v = made.setup && made.setup.vision;
      const board = await ask("POST", "/" + map + "/boards", { operationId: id[1], name: made.name, background: { digest: a.digest }, grid: { squareSizePx: a.width / across, offsetXPx: 0, offsetYPx: 0 }, ambient: v ? v.ambient : "bright" });
      const { scene, revision } = await ask("GET", "/" + map + "/boards/" + board.id + "/draft"), commands = v ? MapFromSetup.commands(scene, v) : [];
      if (commands.length && !revision) await ask("POST", "/" + map + "/commands", { operationId: id[2], expectedRevision: 0, boardId: board.id, commands });
      steps.busy = false; steps.draft = null; steps.message = ""; closed(); await refresh(); openMap(map);
    } catch (e) { steps.busy = false; steps.bad = true; steps.message = e.message; shown(); }
  }

  // ----- a copy of a drawing from a game or a campaign -----
  async function sources() {
    say(""); const { sources: all } = await ask("GET", "/sources"), id = newId();
    if (!all.length) return card('<div><p>No game of yours and no campaign has a map that was drawn here or in the game.</p><p class="hint">A game started with a DM key is shown in the browser that holds its key.</p><button type="button" class="ghost" data-do="close">Close</button></div>');
    const list = all.flatMap(s => s.maps.map(m => ({ from: s, map: m })));
    card(`<form><h3>Take a copy</h3><label>Map <select name="which">${all.map(s => `<optgroup label="${esc((s.game ? "Game: " : "Campaign: ") + s.name)}">${s.maps.map(m => `<option value="${list.findIndex(x => x.from === s && x.map === m)}">${esc(m.name)} (${esc(many(m.rooms.length, "room"))})</option>`).join("")}</optgroup>`).join("")}</select></label><p class="hint">The one in the game or campaign stays as it is.</p>${buttons("Take a copy")}</form>`,
      async v => { const { from, map } = list[Number(v.which)], name = freeName(map.name); await ask("POST", "/take", { ...(from.game ? { game: from.game } : { campaign: from.campaign }), map: map.id, operationId: id + "-" + v.which, name }); closed(); await refresh(); toast(name + " is one of your maps now."); });
  }

  const trying = act => { say(""); return Promise.resolve().then(act).catch(e => { console.error(e); if ($("#mpCard [role=status]")) closed(); say(e.message || "That did not work."); }); };
  function start() {
    HOST.add = addMap; HOST.closed = () => { refresh(); $("#mpNew").focus(); };
    $("#mpNew").onclick = () => { const id = newId(); say(""); card(`<form><h3>A new map</h3>${nameBox("")}${buttons("Make it")}</form>`, async v => { const m = await ask("POST", "", { operationId: id, name: v.name }); closed(); await refresh(); openMap(m.id); }); };
    $("#mpImport").onclick = () => $("#mpPick").click(); $("#mpTake").onclick = () => trying(sources);
    $("#mpPick").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) trying(() => take(f)); };
    $("#mpKey").onsubmit = async e => { e.preventDefault(); sessionStorage.setItem("dvtt-dm-key", e.target.key.value.trim()); say(""); if (!await refresh()) { sessionStorage.removeItem("dvtt-dm-key"); e.target.key.select(); } };
    $("#mpCard").addEventListener("submit", e => {
      e.preventDefault(); if (bringing && bringing.steps) { if (!steps.busy) fromPicture(ImportGaps.read(e.target)); return; }
      const v = Object.fromEntries(new FormData(e.target)), b = e.target.querySelector("button"); if (v.name !== undefined) v.name = v.name.trim(); b.disabled = true;
      trying(() => submit && submit(v)).then(() => { if (b.isConnected) b.disabled = false; });
    });
    $("#mpCard").addEventListener("click", e => { if (e.target.dataset.do === "close") closed(); else if (e.target.dataset.m === "close") { steps.drop(); closed(); } });
    $("#mpCard").addEventListener("input", look); $("#mpCard").addEventListener("change", e => { if (e.target.dataset.m === "page") steps.page(Number(e.target.value)); });
    $("#chList").onclick = e => { const b = e.target.closest("[data-do]"), m = b && maps.find(x => x.id === b.closest("[data-map]").dataset.map); if (m) { b.disabled = true; trying(() => DO[b.dataset.do](m)).then(() => { b.disabled = false; }); } };
    refresh();
  }
  return { start };
})();
Maps.start();
