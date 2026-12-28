"use strict";
// The DM's Homebrew panel: a file is sent, its problems and what it would add are shown, and what was shown is installed; below it,
// which version of each collection this game uses, and what can be passed on as a ZIP (docs/workshop.md; /api/v1/workshop, DM connection only). It fills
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
    const c = { able: null, busy: "", message: "", bad: false, file: null, tag: "", entries: [], total: 0, sources: null, game: null, picked: {}, clash: null, bundle: null, done: [], rooms: null, collections: null, people: null, key: null, peopleOpen: false };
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

    const readPeople = async () => { if (can("creators")) c.people = await (await call("/creators")).json(); };
    async function readGame() {
      await readPeople(); if (!can("sources")) return;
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
        const r = await call("/imports/" + c.file.id); c.file = { ...await r.json(), part: c.file.part }; c.tag = r.headers.get("etag");
        if (["needs_mapping", "ready", "opened", "inspected", "failed"].includes(c.file.state)) break;
        if (i >= WAITS) throw Error("The server is still checking the file. Press Check again in a moment."); await host.wait(i < 10 ? 200 : 1000);
      }
      c.entries = []; c.total = 0; if (c.file.state === "ready") await more();
    }
    async function more() { const p = await (await call(`/imports/${c.file.id}/entries?from=${c.entries.length}&limit=${PAGE}`)).json(); c.entries = [...c.entries, ...p.entries]; c.total = p.total; }
    const drop = async () => { const old = c.file; Object.assign(c, { file: null, tag: "", entries: [], total: 0 }); if (old) await call("/imports/" + old.id, { method: "DELETE" }).catch(() => {}); };
    const dropBundle = async () => { const old = c.bundle; Object.assign(c, { bundle: null, done: [] }); if (old) await call("/imports/" + old.id, { method: "DELETE" }).catch(() => {}); };
    c.send = file => run("Checking the file...", async () => {
      await drop(); await dropBundle();
      c.file = await (await send("POST", "/imports", { purpose: /\.zip$/i.test(file.name) ? "rooms" : "content", fileName: file.name, declaredBytes: file.size }, { "Idempotency-Key": host.newKey() })).json();
      try { await call(`/imports/${c.file.id}/file`, { method: "PUT", body: file }); } catch (e) { await drop(); throw e; }
      await opened();
    });
    // A file with several in it stays, and each of them becomes the file that is looked at.
    async function opened() { await settled(); if (c.file.state === "opened") Object.assign(c, { bundle: c.file, file: null, tag: "", done: [] }); }
    c.part = n => run("Checking the file...", async () => { await drop(); c.file = { ...await (await send("POST", `/imports/${c.bundle.id}/parts`, { part: n }, { "Idempotency-Key": host.newKey() })).json(), part: n }; await settled(); });
    c.closeBundle = () => run("Closing...", async () => { await drop(); await dropBundle(); });
    c.again = () => run("Checking the file...", opened);
    c.more = () => run("Reading...", more);
    c.close = () => run("Closing...", drop);
    // mapping: a table's columns, as docs/workshop.md writes them; select: "all", "valid" or a list of "kind:id"
    c.map = mapping => run("Checking the table...", async () => { await send("PUT", `/imports/${c.file.id}/mapping`, mapping, { "If-Match": c.tag }); await settled(); });
    c.choose = select => c.map({ ...(c.file.mapping || {}), select });
    c.install = () => run("Installing...", async () => {
      const part = c.file.part, finished = async () => { await drop(); if (part !== undefined) c.done.push(part); };
      if (c.file.preview.rooms) {
        const done = await once("POST", `/imports/${c.file.id}/install`, { digest: c.file.preview.digest }, c.tag), some = as => done.rooms.filter(r => r.as === as).map(r => r.name).join(", ");
        await finished(); await readPeople(); c.message = (done.status === "unchanged" ? "This game has them already. " : "") + [some("map") && "On the Map tab, in the list of maps: " + some("map") + ".", some("drawing") && "On the drawing page, to look at and put in the game: " + some("drawing") + "."].filter(Boolean).join(" ") + " Players see none of it yet."; return;
      }
      const name = c.file.preview.source.id + " " + c.file.preview.packVersion;
      const done = await once("POST", `/imports/${c.file.id}/install`, { digest: c.file.preview.digest }, c.tag);
      const picked = c.picked; await finished(); await readGame(); Object.assign(c.picked, picked); // (what was chosen and not used yet stays chosen)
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
    // ----- invited creators: who may send files here, and what they sent -----
    c.invite = ({ name, source, days }) => run("Inviting...", async () => { const { invitation, key } = await (await send("POST", "/creators", { name, ...(source ? { source } : {}), days })).json(); c.key = { name: invitation.name, key }; await readPeople(); });
    c.revoke = id => run("Taking it back...", async () => { await call("/creators/" + id, { method: "DELETE" }); c.key = null; await readPeople(); c.message = "That key opens nothing any more. What was sent with it stays until you decide."; });
    c.take = id => run("Checking the file...", async () => { await drop(); await dropBundle(); c.file = await (await send("POST", `/submissions/${id}/import`, {}, { "Idempotency-Key": host.newKey() })).json(); await opened(); });
    // state: "returned", for a better file, or "declined"
    c.answer = (id, state, text) => run("Answering...", async () => { await send("POST", `/submissions/${id}/answer`, { state, text }); if (c.file && c.file.from === id) await drop(); if (c.bundle && c.bundle.from === id) await dropBundle(); await readPeople(); c.message = state === "returned" ? "Your answer is there for them to read." : "It was declined."; });

    // What can be passed on: installed collections, and the game's own rooms and drawings.
    c.readOwn = () => run("Reading...", async () => { const list = async path => (await call(path)).json(), { rooms } = await list("/rooms"), { collections } = await list("/export"); Object.assign(c, { rooms, collections }); });
    // ticked: { collections, maps, drawings }, lists of ids. Rooms of one kind alone are a ZIP of rooms; anything else is one file with several in it.
    c.save = ({ collections = [], maps = [], drawings = [] }) => run("Making the ZIP...", async () => {
      const n = collections.length + maps.length + drawings.length, alone = !collections.length && !(maps.length && drawings.length); if (!n) throw Error("Tick what you want first.");
      const r = await (alone ? send("POST", "/rooms/export", { as: maps.length ? "map" : "drawing", rooms: [...maps, ...drawings] }) : send("POST", "/export", { collections, maps, drawings })), name = alone ? "rooms.zip" : "homebrew.zip"; host.save(await r.blob(), name);
      c.message = [collections.length && count(collections.length, "collection"), maps.length + drawings.length && count(maps.length + drawings.length, "room")].filter(Boolean).join(" and ") + " saved as " + name + "."
        + (maps.length + drawings.length ? " Exits, creatures, pins, notes and what has happened there stay in this game. Pass on only pictures you may." : "") + (collections.length ? " Everything written in a collection goes along, also what only a DM sees." : "");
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
    const t = c.file.table, was = c.file.mapping || {}, guess = t.proposal, kinds = t.choices.kinds, columns = was.columns || guess.columns, unit = (was.units || guess.units || {}).weight || "", kind = was.kind || guess.kind || "", pass = ((was.license || guess.license || {}).redistribution || "").replace("unknown", "");
    const field = i => { const at = columns.find(x => x.column === t.headers[i]); return (at && at.field) || ""; };
    const fields = [...new Set([...t.choices.common, ...Object.values(kinds).flat()])];
    return `<form data-w="table"><p>${count(t.rows, "row")}. Say what the table is and what its columns mean.</p>
      <label>Collection id <input name="id" required maxlength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, digits and hyphens" value="${esc((was.source || guess.source || {}).id || "")}" placeholder="my-items"></label>
      <label>Who made it <input name="author" maxlength="80" value="${esc((was.source || guess.source || {}).author || "")}"></label>
      <label>Version <input name="packVersion" required maxlength="40" value="${esc(was.packVersion || "")}" placeholder="1.0.0"></label>
      <label>Each row is <select name="kind">${option("", "said by a column", kind)}${Object.keys(kinds).map(k => option(k, words(k), kind)).join("")}</select></label>
      <label>Weights are in <select name="unit">${option("", "not said", unit)}${option("lb", "pounds", unit)}${option("kg", "kilograms", unit)}</select></label>
      <label>May others have it? <select name="pass">${option("", "I don't know", pass)}${option("allowed", "yes", pass)}${option("with-attribution", "yes, with its maker's name", pass)}${option("not-allowed", "no", pass)}</select></label>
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
  function passOn(c) {
    const list = (as, some, title, hint) => !some.length ? "" : `<h4>${esc(title)}</h4><p class="hint">${esc(hint)}</p>
      <ul class="ws-entries">${some.map(r => `<li><label><input type="checkbox" data-w="own" data-as="${as}" value="${esc(r.value)}"${r.held ? " disabled" : ""}> <b>${esc(r.name)}</b></label>${r.held ? ` <small class="bad">${esc(r.held)}</small>` : r.about ? ` <small>${esc(r.about)}</small>` : ""}</li>`).join("")}</ul>`;
    const rooms = as => c.rooms.filter(r => r.as === as).map(r => ({ value: r.id, name: r.name, held: r.held, about: r.stays.length ? "stays here: " + r.stays.join(", ") : "" }));
    const some = c.rooms && [list("collections", (c.collections || []).map(s => ({ value: s.releaseId, name: s.id + " " + s.version, held: s.held, about: [count(s.entries, "entry", "entries"), s.dmOnly && s.dmOnly + " for the DM only", s.needs.length && "brings " + s.needs.join(", ")].filter(Boolean).join(", ") })), "Collections", "Exactly as they are installed here, with the homebrew they need."),
      list("maps", rooms("map"), "Finished rooms", "With their picture, walls, doors, lights and areas, ready to play."), list("drawings", rooms("drawing"), "Drawings", "To go on drawing them. The other server needs the map builder.")].join("");
    return `<details data-w="mine"${c.rooms ? " open" : ""}><summary>Pass homebrew on to another game</summary>${!c.rooms ? "" : some ? some + `<button type="button" class="mini" data-w="save">Save the ticked as a ZIP</button>` : `<p class="hint">There is nothing to pass on: no installed collection, and no room of this game's own. A campaign's rooms go with the campaign.</p>`}</details>`;
  }
  // what the DM may want to say of a file: its errors, one in a line, to be changed before it is sent
  const saidOf = c => c.file ? (c.file.findings || []).filter(f => f.severity === "error").slice(0, 20).map(f => where(f, c.entries) + ": " + f.message).join("\n") : "";
  const STATE = { sent: "waits for you", returned: "you answered", accepted: "installed", declined: "declined", withdrawn: "taken back", replaced: "a newer one came" };
  function people(c) {
    if (!c.people) return "";
    const { invitations, submissions, log } = c.people, waiting = submissions.filter(s => ["sent", "returned"].includes(s.state)), over = submissions.filter(s => !waiting.includes(s)), at = s => s.slice(0, 16).replace("T", " ") + " UTC", open = c.file && c.file.from || c.bundle && c.bundle.from;
    const one = s => `<li><b>${esc(s.fileName)}</b> <small>from ${esc(s.name)}, ${esc(at(s.sentAt))} · ${esc(STATE[s.state] || s.state)}${s.replaces ? " · a better version" : ""}</small>${s.note ? `<div class="ws-note">${esc(s.note)}</div>` : ""}${s.answers.filter(a => a.text).map(a => `<div class="ws-note"><small>${esc(a.by)}:</small> ${esc(a.text)}</div>`).join("")}`;
    return `<details data-w="people"${c.key || c.peopleOpen || submissions.some(s => s.state === "sent") ? " open" : ""}><summary>Invited creators${submissions.some(s => s.state === "sent") ? " (" + submissions.filter(s => s.state === "sent").length + " to look at)" : ""}</summary>
      ${c.key ? `<div class="ws-file"><p>The key for <b>${esc(c.key.name)}</b>. It is shown only now. Give it to them privately, with this server's address and <b>/send-homebrew.html</b>.</p><input data-w="key" readonly aria-label="The key" value="${esc(c.key.key)}"> <button type="button" class="mini" data-w="hideKey">I have it</button></div>` : ""}
      ${waiting.length ? `<ul class="ws-entries">${waiting.map(s => one(s) + (open === s.id ? `<label>Your answer <textarea data-w="said" rows="4" maxlength="4000">${esc(saidOf(c))}</textarea></label><button type="button" class="mini" data-w="returned" data-id="${esc(s.id)}">Send the answer</button> <button type="button" class="mini" data-w="declined" data-id="${esc(s.id)}">Decline it</button>` : `<button type="button" class="mini" data-w="take" data-id="${esc(s.id)}">Look at it</button>`) + "</li>").join("")}</ul>` : `<p class="hint">Nothing waits for you.</p>`}
      ${over.length ? `<details><summary>Decided before</summary><ul class="ws-entries">${over.slice(0, 50).map(s => one(s) + "</li>").join("")}</ul></details>` : ""}
      ${invitations.length ? `<h4>Invitations</h4><ul class="ws-entries">${invitations.map(i => `<li><b>${esc(i.name)}</b> <small>${esc([i.source && "only " + i.source, i.open ? "until " + i.expiresAt.slice(0, 10) : i.revokedAt ? "taken back" : "over", i.lastUsedAt && "last here " + at(i.lastUsedAt)].filter(Boolean).join(" · "))}</small>${i.open ? ` <button type="button" class="mini" data-w="revoke" data-id="${esc(i.id)}">Take back</button>` : ""}</li>`).join("")}</ul>` : ""}
      <form data-w="invite"><h4>Invite somebody</h4><label>Name <input name="name" required maxlength="30"></label><label>Only for the collection <input name="source" maxlength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, digits and hyphens" placeholder="any"></label>
        <label>For <select name="days">${option("7", "a week", "30")}${option("30", "30 days", "30")}${option("180", "half a year", "30")}${option("365", "a year", "30")}</select></label><button type="submit" class="mini">Make a key</button></form>
      ${log.length ? `<details><summary>What happened</summary><ul>${log.map(e => `<li><small>${esc(at(e.at))}</small> ${esc(e.who)} ${esc(e.what)}${e.name && e.name !== e.who ? " " + esc(e.name) : ""}</li>`).join("")}</ul></details>` : ""}</details>`;
  }
  // a file with several in it: each is looked at and installed by itself, in this order
  function bundle(c) {
    const here = p => c.done.includes(p.n) || (p.digest && (c.sources || []).some(s => s.releases.some(r => r.digest === p.digest)));
    const TITLE = { maps: "Finished rooms", drawings: "Drawings" };
    return `<section class="ws-file"><h4>${esc(c.bundle.fileName)} <button type="button" class="mini" data-w="closeBundle">Put it away</button></h4>
      <p>${count(c.bundle.parts.length, "part")}. Look at each and install it, from the top down.</p>${(c.bundle.findings || []).length ? `<ul>${c.bundle.findings.map(f => `<li${f.severity === "error" ? ` class="bad"` : ""}>${esc(f.message)}</li>`).join("")}</ul>` : ""}
      <ol class="ws-entries">${c.bundle.parts.map(p => `<li><b>${esc(TITLE[p.as] || (p.name || "Unknown") + (p.version ? " " + p.version : ""))}</b> <small>${esc([p.author && "by " + p.author, (p.rooms || []).join(", "), here(p) && (p.digest ? "installed" : "done")].filter(Boolean).join(" · "))}</small>
        ${p.fault ? "" : `<button type="button" class="mini" data-w="part" data-n="${p.n}">Look at it</button>`}</li>`).join("")}</ol></section>`;
  }
  const HTML = c => `<p class="hint">Items, spells, monsters and more from a JSON or CSV file, and rooms or all of these together from a ZIP. Nothing is added before you have seen it.</p>
    <label class="upload">Choose a file <input type="file" data-w="file" accept=".json,.csv,.tsv,.txt,.zip,application/json,text/csv,application/zip"></label>
    <p data-w="message" role="status" class="${c.bad ? "bad" : "hint"}">${esc(c.busy || c.message)}</p>
    ${c.bundle && !c.busy ? bundle(c) : ""}${c.file && !c.busy ? `<section class="ws-file"><h4>${esc(c.file.fileName)} <button type="button" class="mini" data-w="close">Put it away</button></h4>${c.file.error ? `<p class="bad">${esc(c.file.error.message)}</p>` : ""}${problems(c)}${
      c.file.state === "needs_mapping" ? table(c) : ""}${c.file.state === "ready" ? preview(c) + (c.file.table ? `<details><summary>Change the columns</summary>${table(c)}</details>` : "") : ""}${["queued", "checking"].includes(c.file.state) ? `<button type="button" class="mini" data-w="again">Check again</button>` : ""}</section>` : ""}
    ${people(c)}${installed(c)}${passOn(c)}`;
  // a table's form as the mapping the server takes
  function mappingOf(form, headers) {
    const v = new FormData(form), text = k => String(v.get(k) || "").trim(), fields = v.getAll("column");
    const pass = text("pass"), credit = text("id") + (text("author") ? " by " + text("author") : "");
    return { source: { id: text("id"), ...(text("author") ? { author: text("author") } : {}) }, packVersion: text("packVersion"), ...(text("kind") ? { kind: text("kind") } : {}), ...(text("unit") ? { units: { weight: text("unit") } } : {}), ...(pass ? { license: { redistribution: pass, ...(pass === "with-attribution" ? { attribution: credit } : {}) } } : {}),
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
        const answer = body.querySelector('[data-w="said"]'), wrote = answer && answer.value !== answer.defaultValue ? answer.value : null, same = drawn === of; body.innerHTML = HTML(c); const now = fields(); typed = null;
        if (same && old.length) { if (now.length) now.forEach((f, i) => { if (!old[i]) return; if (f.type === "checkbox") f.checked = old[i][1]; else f.value = old[i][0]; }); else typed = old; } // (not drawn while the server is asked)
        const word = body.querySelector('[data-w="said"]'); if (word && wrote !== null) word.value = wrote; drawn = of; for (const x of body.querySelectorAll("button, input, select")) if (c.busy) x.disabled = true;
      }
    });
    box.addEventListener("toggle", e => { if (e.target.dataset && e.target.dataset.w === "people") c.peopleOpen = e.target.open; if (e.target === box && box.open && !c.busy) c.refresh();
      const list = e.target.dataset && e.target.dataset.w === "mine"; if (list && e.target.open && !c.rooms && !c.busy) c.readOwn(); if (list && !e.target.open && !c.busy) c.rooms = null; }, true); // (read again each time it is opened)
    box.addEventListener("click", e => {
      const k = e.target.dataset && e.target.dataset.w;
      if (["again", "more", "close", "closeBundle", "install"].includes(k)) c[k]();
      if (k === "all" || k === "valid") c.choose(k);
      if (k === "choose") c.choose([...body.querySelectorAll('[data-w="entry"]:checked')].map(i => i.value));
      if (k === "take") c.take(e.target.dataset.id); if (k === "revoke" && confirmed("Take this invitation back? Its key stops working at once.")) c.revoke(e.target.dataset.id); if (k === "hideKey") { c.key = null; e.target.parentElement.remove(); }
      if (k === "returned" || k === "declined") c.answer(e.target.dataset.id, k, body.querySelector('[data-w="said"]').value);
      if (k === "part") c.part(Number(e.target.dataset.n));
      if (k === "save") c.save(Object.fromEntries(["collections", "maps", "drawings"].map(as => [as, [...body.querySelectorAll(`[data-w="own"][data-as="${as}"]:checked`)].map(i => i.value)])));
      if (k === "use") { const f = body.querySelector('[data-w="favour"]'); c.use(f && f.value); }
    });
    box.addEventListener("change", e => {
      const k = e.target.dataset && e.target.dataset.w;
      if (k === "file") { const f = e.target.files && e.target.files[0]; if (f) c.send(f); }
      if (k === "pick") c.pick(e.target.dataset.source, e.target.value);
    });
    const confirmed = t => window.confirm(t);
    box.addEventListener("submit", e => { if (e.target.dataset.w === "invite") { e.preventDefault(); const v = new FormData(e.target); return void c.invite({ name: String(v.get("name")).trim(), source: String(v.get("source")).trim(), days: Number(v.get("days")) }); }
      if (e.target.dataset.w !== "table") return; e.preventDefault(); c.map(mappingOf(e.target, c.file.table.headers)); });
    return (api.panel = c);
  }
  const api = { controller, mount, HTML, panel: null };
  // the DM's screen joined, or joined again: is there a Workshop here?
  api.joined = () => { if (api.panel) api.panel.look(); };
  return api;
});
