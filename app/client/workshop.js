"use strict";
// The DM's Homebrew panel: a file is sent, its problems and what it would add are shown, and what was shown is installed; below it,
// which version of each collection this game uses, and the game's own rooms to pass on as a ZIP (docs/workshop.md; /api/v1/workshop, DM connection only). It fills
// <details id="workshop">, which stays hidden while the server's Workshop is off. controller(host) is the part without a page, for tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.WorkshopPanel = api;
    const doc = root.document;
    if (doc && typeof doc.addEventListener === "function") { if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", () => api.mount(doc)); else api.mount(doc); }
  }
})(typeof globalThis === "object" ? globalThis : this, function () {
  const BASE = "/api/v1/workshop", PAGE = 100, WAITS = 150;
  const refusal = async r => {
    let e = null; try { e = (await r.json()).error; } catch {}
    return Object.assign(Error(e && e.message ? e.message : "The server answered " + r.status + "."), { status: r.status, code: e && e.code, detail: e && e.detail });
  };

  // host: fetch, headers(), confirm(text), wait(ms), newKey(), render(), save(blob, name)
  function controller(host) {
    const c = { able: null, busy: "", message: "", bad: false, file: null, tag: "", entries: [], total: 0, sources: null, game: null, picked: {}, clash: null, rooms: null };
    const can = op => !!c.able && c.able.operations.includes(op);
    const run = async (doing, work) => {
      if (c.busy) return false;
      Object.assign(c, { busy: doing, message: "", bad: false }); host.render();
      try { await work(); return true; } catch (e) { c.message = e.message || String(e); c.bad = true; return false; } finally { c.busy = ""; host.render(); }
    };
    const call = async (path, options = {}) => {
      const r = await host.fetch(BASE + path, { cache: "no-store", ...options, headers: { ...(options.headers || {}), ...host.headers() } });
      if (!r.ok) throw await refusal(r); return r;
    };
    const send = (method, path, body, headers = {}) => call(path, { method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    // A change that may have been made although its answer was lost is asked for again with the same key, so it is made once.
    const keys = new Map(), once = async (method, path, body, match) => {
      const what = JSON.stringify([method, path, body, match]); if (!keys.has(what)) keys.set(what, host.newKey());
      const r = await send(method, path, body, { "If-Match": match, "Idempotency-Key": keys.get(what) }); keys.delete(what); return r.json();
    };

    async function readGame() {
      if (!can("sources")) return;
      const [all, r] = [(await (await call("/sources")).json()).sources, await call("/games/" + encodeURIComponent(c.able.game) + "/sources")];
      c.sources = all; c.game = { ...(await r.json()), tag: r.headers.get("etag") }; c.clash = null;
      c.picked = Object.fromEntries(all.map(s => [s.sourceKey, s.inGame || ""]));
    }
    // What the page asks at the start and when the panel is opened: whether there is a Workshop here, and what is installed.
    c.look = async () => { const r = await host.fetch(BASE + "/capabilities", { cache: "no-store", headers: host.headers() }).catch(() => null); const was = JSON.stringify(c.able); c.able = r && r.ok ? await r.json() : null; if (JSON.stringify(c.able) !== was) host.render(); return can("imports"); };
    c.refresh = () => run("Reading...", async () => { if (await c.look()) await readGame(); });

    // Waits until the server has looked at the file, then reads what it would add.
    async function settled() {
      for (let i = 0; ; i++) {
        const r = await call("/imports/" + c.file.id); c.file = await r.json(); c.tag = r.headers.get("etag");
        if (["needs_mapping", "ready", "inspected", "failed"].includes(c.file.state)) break;
        if (i >= WAITS) throw Error("The server is still checking the file. Press Check again in a moment."); await host.wait(i < 10 ? 200 : 1000);
      }
      c.entries = []; c.total = 0; if (c.file.state === "ready") await more();
    }
    async function more() { const p = await (await call(`/imports/${c.file.id}/entries?from=${c.entries.length}&limit=${PAGE}`)).json(); c.entries = [...c.entries, ...p.entries]; c.total = p.total; }
    const drop = async () => { const old = c.file; Object.assign(c, { file: null, tag: "", entries: [], total: 0 }); if (old) await call("/imports/" + old.id, { method: "DELETE" }).catch(() => {}); };
    c.send = file => run("Checking the file...", async () => {
      await drop();
      c.file = await (await send("POST", "/imports", { purpose: /\.zip$/i.test(file.name) ? "rooms" : "content", fileName: file.name, declaredBytes: file.size }, { "Idempotency-Key": host.newKey() })).json();
      try { await call(`/imports/${c.file.id}/file`, { method: "PUT", body: file }); } catch (e) { await drop(); throw e; }
      await settled();
    });
    c.again = () => run("Checking the file...", settled);
    c.more = () => run("Reading...", more);
    c.close = () => run("Closing...", drop);
    // mapping: a table's columns, as docs/workshop.md writes them; select: "all", "valid" or a list of "kind:id"
    c.map = mapping => run("Checking the table...", async () => { await send("PUT", `/imports/${c.file.id}/mapping`, mapping, { "If-Match": c.tag }); await settled(); });
    c.choose = select => c.map({ ...(c.file.mapping || {}), select });
    c.install = () => run("Installing...", async () => {
      if (c.file.preview.rooms) {
        const done = await once("POST", `/imports/${c.file.id}/install`, { digest: c.file.preview.digest }, c.tag), some = as => done.rooms.filter(r => r.as === as).map(r => r.name).join(", ");
        await drop(); c.message = (done.status === "unchanged" ? "This game has them already. " : "") + [some("map") && "On the Map tab, in the list of maps: " + some("map") + ".", some("drawing") && "On the drawing page, to look at and put in the game: " + some("drawing") + "."].filter(Boolean).join(" ") + " Players see none of it yet."; return;
      }
      const name = c.file.preview.source.id + " " + c.file.preview.packVersion;
      const done = await once("POST", `/imports/${c.file.id}/install`, { digest: c.file.preview.digest }, c.tag);
      await drop(); await readGame();
      const mine = c.sources.find(s => s.releases.some(r => r.releaseId === done.releaseId)); if (mine) c.picked[mine.sourceKey] = done.releaseId;
      c.message = `${name} is installed. Press "Use these in this game" to play with it.`;
    });
    c.pick = (sourceKey, releaseId) => { c.picked[sourceKey] = releaseId; c.clash = null; host.render(); };
    c.changed = () => !!c.sources && c.sources.some(s => (s.inGame || "") !== (c.picked[s.sourceKey] || ""));
    // favour: the version whose entries count where two collections have the same ones
    c.use = favour => run("Changing the game...", async () => {
      const releases = Object.values(c.picked).filter(Boolean), path = "/games/" + encodeURIComponent(c.able.game) + "/sources";
      const body = { releases, choose: favour && c.clash ? Object.fromEntries(c.clash.keys.map(k => [k, favour])) : {}, evenIfUsed: false };
      try {
        try { await once("PUT", path, body, c.game.tag); }
        catch (e) {
          if (e.code !== "IN_USE") throw e;
          const lost = (e.detail || []).slice(0, 8).map(x => "- " + x.name + ": " + x.heroes.join(", ")).join("\n");
          if (!host.confirm("Heroes of this game have things it would no longer have:\n\n" + lost + "\n\nChange it anyway? They keep them on their sheets, but these stop counting until the collection is back.")) { c.message = "Nothing was changed."; return; }
          await once("PUT", path, { ...body, evenIfUsed: true }, c.game.tag);
        }
      } catch (e) {
        const both = (e.detail || []).filter(f => f.code === "KEY_CONFLICT").map(f => f.entry);
        if (e.code === "USE_REFUSED" && both.length) { c.clash = { keys: both }; throw Error("Two of these collections have the same entries. Say below which one counts."); }
        if (e.code === "USE_REFUSED") throw Error([e.message, ...(e.detail || []).map(f => f.message)].join(" "));
        if (e.code === "REVISION_CHANGED") { await readGame(); throw Error("Somebody changed this meanwhile. This is how it is now; choose again."); }
        throw e;
      }
      await readGame(); c.message = releases.length ? "The game uses these now." : "The game uses no homebrew now.";
    });
    // The game's own rooms, to be saved as a ZIP that another game takes. as: "map" (finished) or "drawing".
    c.readRooms = () => run("Reading...", async () => { c.rooms = (await (await call("/rooms")).json()).rooms; });
    c.saveRooms = (as, rooms) => run("Making the ZIP...", async () => {
      if (!rooms.length) throw Error("Tick the rooms you want first.");
      const r = await send("POST", "/rooms/export", { as, rooms }); host.save(await r.blob(), "rooms.zip");
      c.message = count(rooms.length, "room") + " saved as rooms.zip. Exits, creatures, pins, notes and what has happened there stay in this game. Pass on only pictures you may.";
    });
    return c;
  }

  // ---------- the page ----------
  const esc = v => String(v ?? "").replace(/[&<>"']/g, x => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x]);
  const words = f => f.replace(/([A-Z])/g, " $1").replace(/-/g, " ").toLowerCase(), count = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
  const option = (value, text, now) => `<option value="${esc(value)}"${value === now ? " selected" : ""}>${esc(text)}</option>`;
  const STATUS = { new: "new", changed: "changed", unchanged: "the same as installed", blocked: "has an error", unchecked: "not checked yet" };
  const statusOf = (e, p) => p.rooms && e.status === "unchanged" ? "in this game already" : STATUS[e.status] || e.status;
  const value = v => { const s = v === undefined || v === null ? "nothing" : typeof v === "string" ? v : JSON.stringify(v); return s.length > 80 ? s.slice(0, 77) + "..." : s; };

  // where a problem is: the row and column of a table, else the entry and its field
  function where(f, entries) {
    if (f.row !== undefined) return "Row " + f.row + (f.column ? ", " + f.column : "");
    if (f.index === undefined) return "The file";
    const e = entries.find(e => e.index === f.index), field = (f.path || "").replace(/^\/data\//, "").replace(/^\//, "").replace(/\//g, " ");
    return ((e && e.name) || "Entry " + (f.index + 1)) + (field ? ", " + words(field) : "");
  }
  function problems(c) {
    const all = c.file.findings || [], list = (kind, title) => { const some = all.filter(f => (f.severity === "error") === (kind === "error")); return !some.length ? "" :
      `<details class="ws-${kind}"${kind === "error" ? " open" : ""}><summary>${esc(title(some.length))}</summary><ul>${some.map(f => `<li><b>${esc(where(f, c.entries))}:</b> ${esc(f.message)}</li>`).join("")}</ul></details>`; };
    return list("error", n => count(n, "error") + " to put right in the file") + list("warning", n => count(n, "thing") + " to know") +
      (c.file.findingCount > all.length ? `<p class="hint">These are the first ${all.length} of ${c.file.findingCount}.</p>` : "");
  }
  function table(c) {
    const t = c.file.table, was = c.file.mapping || {}, guess = t.proposal, kinds = t.choices.kinds, columns = was.columns || guess.columns, unit = (was.units || guess.units || {}).weight || "", kind = was.kind || guess.kind || "";
    const field = i => { const at = columns.find(x => x.column === t.headers[i]); return (at && at.field) || ""; };
    const fields = [...new Set([...t.choices.common, ...Object.values(kinds).flat()])];
    return `<form data-w="table"><p>${count(t.rows, "row")}. Say what the table is and what its columns mean.</p>
      <label>Collection id <input name="id" required maxlength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, digits and hyphens" value="${esc((was.source || guess.source || {}).id || "")}" placeholder="my-items"></label>
      <label>Who made it <input name="author" maxlength="80" value="${esc((was.source || guess.source || {}).author || "")}"></label>
      <label>Version <input name="packVersion" required maxlength="40" value="${esc(was.packVersion || "")}" placeholder="1.0.0"></label>
      <label>Each row is <select name="kind">${option("", "said by a column", kind)}${Object.keys(kinds).map(k => option(k, words(k), kind)).join("")}</select></label>
      <label>Weights are in <select name="unit">${option("", "not said", unit)}${option("lb", "pounds", unit)}${option("kg", "kilograms", unit)}</select></label>
      <table><thead><tr><th>Column</th><th>First value</th><th>Means</th></tr></thead><tbody>${t.headers.map((h, i) => `<tr><td>${esc(h)}</td><td>${esc((guess.samples || [])[i] || "")}</td>
        <td><select name="column" aria-label="${esc("What " + h + " means")}">${option("", "leave it out", field(i))}${fields.map(f => option(f, words(f), field(i))).join("")}</select></td></tr>`).join("")}</tbody></table>
      <button class="mini" type="submit">Check the table</button></form>`;
  }
  function preview(c) {
    const p = c.file.preview, s = p.summary, said = ["new", "changed", "unchanged", "blocked"].filter(k => s[k]).map(k => s[k] + " " + statusOf({ status: k }, p)).join(", ");
    return `<p><b>${esc(p.source ? p.source.id : "This file")}</b>${p.packVersion ? " " + esc(p.packVersion) : ""}${p.source && p.source.author ? ", by " + esc(p.source.author) : ""}<br>${esc(said || "Nothing is chosen.")}${s.notChosen ? "; " + s.notChosen + " left out" : ""}</p>
      ${(p.needs || []).length ? `<p class="bad">Also needed: ${p.needs.map(n => esc(n.entry + " (for " + n.neededBy + ")")).join(", ")}</p>` : ""}
      ${(p.absent || []).length ? `<p class="hint">In the installed version and not in this file: ${esc(p.absent.slice(0, 12).join(", "))}${p.absent.length > 12 ? " and " + (p.absent.length - 12) + " more" : ""}.</p>` : ""}
      <ul class="ws-entries">${c.entries.map(e => `<li><label><input type="checkbox" data-w="entry" value="${esc(e.kind + ":" + e.id)}"${e.selected ? " checked" : ""}${e.kind && e.id ? "" : " disabled"}> <b>${esc(e.name || "No name")}</b> <small>${esc(words(e.kind || ""))} · <span class="ws-${esc(e.status)}">${esc(statusOf(e, p))}</span>${e.about ? " · " + esc(e.about) : ""}</small></label>
        ${e.changes ? `<details><summary>${count(e.changeCount, "change")}</summary><ul>${e.changes.map(x => `<li>${esc(words(String(x.path || x.field || "").replace(/^\/data\//, "").replace(/^\//, "")))}: ${esc(value(x.before))} → ${esc(value(x.after))}</li>`).join("")}</ul></details>` : ""}</li>`).join("")}</ul>
      ${c.entries.length < c.total ? `<button type="button" class="mini" data-w="more">Show more (${c.total - c.entries.length} left)</button>` : ""}
      <p class="ws-row">${c.entries.length < c.total ? "" : `<button type="button" class="mini" data-w="choose">Take only the ticked ones</button>`}${s.blocked ? `<button type="button" class="mini" data-w="valid">Take only those without errors</button>` : ""}${s.notChosen ? `<button type="button" class="mini" data-w="all">Take all</button>` : ""}</p>
      ${p.rooms || c.able.operations.includes("install") ? `<button type="button" data-w="install"${p.usable ? "" : " disabled"}>${p.rooms ? "Add" : "Install"} ${p.rooms ? count(s.new + s.unchanged, "room") + " to this game" : count(s.new + s.changed + s.unchanged, "entry", "entries")}</button>${p.usable ? "" : `<p class="hint">It can be installed once nothing chosen has an error.</p>`}` : `<p class="hint">This server can check files and not install them (WORKSHOP_STORE is off).</p>`}`;
  }
  function installed(c) {
    if (!c.sources) return "";
    const using = c.sources.filter(s => c.picked[s.sourceKey]), named = id => { const s = c.sources.find(s => s.releases.some(r => r.releaseId === id)); return s.sourceId + (s.creator ? ", by " + s.creator : ""); };
    return `<h4>Installed collections</h4>${!c.sources.length ? `<p class="hint">None yet.</p>` : `<ul class="ws-sources">${c.sources.map(s => `<li><label><b>${esc(s.sourceId)}</b>${s.creator ? " <small>by " + esc(s.creator) + "</small>" : ""}
        <select data-w="pick" data-source="${esc(s.sourceKey)}">${option("", "not in this game", c.picked[s.sourceKey] || "")}${s.releases.map(r => option(r.releaseId, "version " + r.version, c.picked[s.sourceKey])).join("")}</select></label></li>`).join("")}</ul>
      ${c.clash ? `<label class="bad">${count(c.clash.keys.length, "entry is", "entries are")} in two collections. Take them from <select data-w="favour">${using.map(s => option(c.picked[s.sourceKey], named(c.picked[s.sourceKey]), "")).join("")}</select></label>` : ""}
      <button type="button" data-w="use"${c.changed() ? "" : " disabled"}>Use these in this game</button>`}`;
  }
  function rooms(c) {
    const list = (as, title, hint) => { const some = c.rooms.filter(r => r.as === as); return !some.length ? "" : `<h4>${esc(title)}</h4><p class="hint">${esc(hint)}</p>
      <ul class="ws-entries">${some.map(r => `<li><label><input type="checkbox" data-w="room" data-as="${as}" value="${esc(r.id)}"${r.held ? " disabled" : ""}> <b>${esc(r.name)}</b></label>${r.held ? ` <small class="bad">${esc(r.held)}</small>` : r.stays.length ? ` <small>stays here: ${esc(r.stays.join(", "))}</small>` : ""}</li>`).join("")}</ul>
      <button type="button" class="mini" data-w="save" data-as="${as}">Save the ticked rooms as a ZIP</button>`; };
    return `<details data-w="rooms"${c.rooms ? " open" : ""}><summary>Pass rooms on to another game</summary>${!c.rooms ? "" : !c.rooms.length ? `<p class="hint">This game has no rooms of its own. A campaign's rooms go with the campaign.</p>` :
      list("map", "Finished rooms", "With their picture, walls, doors, lights and areas, ready to play.") + list("drawing", "Drawings", "To go on drawing them. The other server needs the map builder.")}</details>`;
  }
  const HTML = c => `<p class="hint">Items, spells, monsters and more from a JSON or CSV file, and rooms from a ZIP. Nothing is added before you have seen it.</p>
    <label class="upload">Choose a file <input type="file" data-w="file" accept=".json,.csv,.tsv,.txt,.zip,application/json,text/csv,application/zip"></label>
    <p data-w="message" role="status" class="${c.bad ? "bad" : "hint"}">${esc(c.busy || c.message)}</p>
    ${c.file && !c.busy ? `<section class="ws-file"><h4>${esc(c.file.fileName)} <button type="button" class="mini" data-w="close">Put it away</button></h4>${c.file.error ? `<p class="bad">${esc(c.file.error.message)}</p>` : ""}${problems(c)}${
      c.file.state === "needs_mapping" ? table(c) : ""}${c.file.state === "ready" ? preview(c) + (c.file.table ? `<details><summary>Change the columns</summary>${table(c)}</details>` : "") : ""}${["queued", "checking"].includes(c.file.state) ? `<button type="button" class="mini" data-w="again">Check again</button>` : ""}</section>` : ""}
    ${installed(c)}${rooms(c)}`;
  // a table's form as the mapping the server takes
  function mappingOf(form, headers) {
    const v = new FormData(form), text = k => String(v.get(k) || "").trim(), fields = v.getAll("column");
    return { source: { id: text("id"), ...(text("author") ? { author: text("author") } : {}) }, packVersion: text("packVersion"), ...(text("kind") ? { kind: text("kind") } : {}), ...(text("unit") ? { units: { weight: text("unit") } } : {}),
      columns: headers.map((column, i) => ({ column, field: fields[i] || null })) };
  }

  function mount(doc) {
    const box = typeof doc.getElementById === "function" ? doc.getElementById("workshop") : null; if (!box || box.dataset.ready) return null;
    box.dataset.ready = "1"; box.innerHTML = `<summary><b>Homebrew</b></summary><div data-w="body"></div>`;
    let drawn = "", typed = null;
    const body = box.querySelector('[data-w="body"]');
    const c = controller({
      fetch: (u, o) => fetch(u, o), headers: () => ({ "X-Connection": typeof connection === "string" ? connection : "" }), confirm: t => window.confirm(t), wait: ms => new Promise(r => setTimeout(r, ms)),
      save: (blob, name) => { const a = doc.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); },
      newKey: () => "ws-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 14)),
      render() {
        box.hidden = !c.able || !c.able.operations.includes("imports"); if (box.hidden) return;
        // what is being filled in, or ticked, stays while the panel is drawn again for the same file
        const fields = () => [...body.querySelectorAll('form[data-w="table"] [name], [data-w="entry"]')], of = c.file ? c.file.id + " " + c.file.revision : "", old = !typed ? fields().map(f => [f.value, f.checked]) : typed;
        const same = drawn === of; body.innerHTML = HTML(c); const now = fields(); typed = null;
        if (same && old.length) { if (now.length) now.forEach((f, i) => { if (!old[i]) return; if (f.type === "checkbox") f.checked = old[i][1]; else f.value = old[i][0]; }); else typed = old; } // (not drawn while the server is asked)
        drawn = of; for (const x of body.querySelectorAll("button, input, select")) if (c.busy) x.disabled = true;
      }
    });
    box.addEventListener("toggle", e => { if (e.target === box && box.open && !c.busy) c.refresh();
      const list = e.target.dataset && e.target.dataset.w === "rooms"; if (list && e.target.open && !c.rooms && !c.busy) c.readRooms(); if (list && !e.target.open && !c.busy) c.rooms = null; }, true); // (read again each time it is opened)
    box.addEventListener("click", e => {
      const k = e.target.dataset && e.target.dataset.w;
      if (["again", "more", "close", "install"].includes(k)) c[k]();
      if (k === "all" || k === "valid") c.choose(k);
      if (k === "choose") c.choose([...body.querySelectorAll('[data-w="entry"]:checked')].map(i => i.value));
      if (k === "save") c.saveRooms(e.target.dataset.as, [...body.querySelectorAll(`[data-w="room"][data-as="${e.target.dataset.as}"]:checked`)].map(i => i.value));
      if (k === "use") { const f = body.querySelector('[data-w="favour"]'); c.use(f && f.value); }
    });
    box.addEventListener("change", e => {
      const k = e.target.dataset && e.target.dataset.w;
      if (k === "file") { const f = e.target.files && e.target.files[0]; if (f) c.send(f); }
      if (k === "pick") c.pick(e.target.dataset.source, e.target.value);
    });
    box.addEventListener("submit", e => { if (e.target.dataset.w !== "table") return; e.preventDefault(); c.map(mappingOf(e.target, c.file.table.headers)); });
    return (api.panel = c);
  }
  const api = { controller, mount, HTML, panel: null };
  // the DM's screen joined, or joined again: is there a Workshop here?
  api.joined = () => { if (api.panel) api.panel.look(); };
  return api;
});
