"use strict";
// Diabolic VTT - the Homebrew Builder page (homebrew.html, docs/homebrew-builder.md): the list of what is kept in the builders' library, one form
// for every kind, and the ways in and out. The library is the server's (/api/builder, shared with the other builders); the boxes of a form are
// those of engine/homebrew-fields.js. The parts without a page are for tests:
//   boxes(raw, findings, typed, wrong)   the form's boxes: what a kind needs first, the rest folded
//   filled(raw, findings, answers)       { raw, wrong }: the thing with the answers in it. A field it cannot do without must be there
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/homebrew-fields.js")); else { root.HomebrewPage = factory(root.HomebrewFields); root.HomebrewPage.start(root.document); }
})(typeof globalThis === "object" ? globalThis : this, function (Fields) {
  const KINDS = [["spell", "Spells"], ["magic-item", "Magic items"], ["item", "Items"], ["weapon", "Weapons"], ["armor", "Armor"], ["feat", "Feats"], ["background", "Backgrounds"], ["race", "Races"], ["class", "Classes"], ["subclass", "Paths of classes"], ["ability", "Rules and features"], ["poison", "Poisons"], ["disease", "Diseases"], ["trap", "Traps"], ["madness", "Madness"], ["mechanic", "Campaign rules"], ["lore", "Story texts"], ["effect", "Effects"], ["condition", "Conditions"], ["npc", "NPCs"], ["monster", "Monsters"]];
  const MADE = KINDS.filter(([k]) => k !== "monster");
  const needs = raw => new Set(["/name", ...Fields.of(raw.kind).filter(d => d.ask === "must").map(d => "/data/" + d.key)]);

  function boxes(raw, findings = [], typed = {}, wrong = {}) {
    const must = needs(raw), data = raw.data || {};
    return Fields.gaps(raw, findings).map(({ found, optional, skip, why, ...g }) => {
      const first = must.has(g.path) || Object.hasOwn(typed, g.path) || g.value !== "" || (Fields.of(raw.kind).find(d => "/data/" + d.key === g.path) || {}).ask !== "more", no = wrong[g.path] || why;
      return { ...g, label: g.label + (must.has(g.path) ? " (needed)" : ""), ...(no ? { why: no } : first ? {} : { optional: true }), ...(!must.has(g.path) && first && !data[g.path.slice(6)] && skip && skip !== "it is left empty" ? { skip } : {}) };
    });
  }
  function filled(raw, findings, answers) {
    const empty = Object.fromEntries([...needs(raw)].filter(p => Object.hasOwn(answers, p) && !String(answers[p]).trim()).map(p => [p, p === "/name" ? "It needs a name." : "The game cannot use it without this."]));
    const done = Fields.fill({ ...raw }, findings, Object.fromEntries(Object.entries(answers).filter(([p]) => !empty[p]))), { left, ...out } = done.raw;
    return { raw: out, wrong: { ...done.wrong, ...empty } };
  }
  const pure = { boxes, filled, KINDS };
  if (typeof document === "undefined") return { ...pure, start() {} };

  // ---------- the page ----------
  const $ = q => document.querySelector(q), esc = v => String(v ?? "").replace(/[&<>"']/g, x => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x]);
  const one = kind => Fields.called(kind).toLowerCase(), option = (v, t, now) => `<option value="${esc(v)}"${v === now ? " selected" : ""}>${esc(t)}</option>`, keyOf = t => t.kind + "/" + t.id;
  let things = [], sharing = false, ticked = new Set(), open = null, saving = null; // open: { raw, rev, origin, findings, typed, wrong, was }; saving: what goes in a file
  const say = text => { $("#hbMsg").textContent = text || ""; if (text) $("#hbMsg").scrollIntoView({ block: "nearest" }); };
  let toastTimer = 0; const toast = text => { const t = $("#toast"); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5000); };
  async function call(method, path, body) {
    let r; try { r = await fetch(path, { method, cache: "no-store", headers: { ...AddTo.headers(), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); } catch { throw Error("The server did not answer. Is it still running?"); }
    const out = await r.json().catch(() => null), e = out && out.error;
    if (!r.ok) throw Object.assign(Error(r.status === 403 && e && e.code === "DM_REQUIRED" ? "This is for the DM. Type the DM passphrase, or sign in as the DM first." : e && e.code === "BUILDERS_OFF" ? "The builders are switched off on this server. Start it with BUILDERS=1 to use them." : e ? e.message : "The server answered " + r.status + "."), { status: r.status, code: e && e.code, findings: e && e.findings });
    return out;
  }
  const post = (path, body = {}) => call("POST", path, body), at = t => "/api/builder/" + t.kind + "/" + t.id;
  const download = (name, text) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const about = t => [Fields.called(t.kind), t.keeper ? "from " + t.keeper + ", who shares it" : t.shared && "shared with the other DMs", t.dmOnly && "only the DM sees it", t.origin && !(t.keeper && t.origin.author === t.keeper) && (t.origin.source === "srd-5-1" ? "from the free rules" : t.origin.source === "shared on this server" ? "a copy of " + t.origin.author + "'s" : "from " + (t.origin.author ? t.origin.source + ", by " + t.origin.author : t.origin.source))].filter(Boolean).join(" · ");

  function row(t) {
    const n = esc(t.name), b = (what, text, cls = "ghost") => `<button type="button" class="${cls}" data-do="${what}" aria-label="${text}: ${n}">${text}</button>`;
    return `<li class="ch-row" data-thing="${esc(keyOf(t))}"><input type="checkbox" data-tick aria-label="Tick ${n}"${ticked.has(keyOf(t)) ? " checked" : ""}><div class="ch-who"><b>${n}</b><small>${esc(about(t))}</small></div>
      <div class="ch-do">${t.keeper ? "" : b("open", "Open", "go") + b("rename", "Rename")}${b("copy", t.keeper ? "Copy to mine" : "Copy")}${b("file", "Save as file")}${b("add", "Add to a campaign or game")}${t.keeper ? "" : (sharing ? t.shared ? b("unshare", "Stop sharing") : b("share", "Share with other DMs") : "") + b("remove", "Delete", "danger")}</div></li>`;
  }
  const shown = () => { const q = $("#hbSearch").value.trim().toLowerCase(), k = $("#hbKind").value; return things.filter(t => (!k || t.kind === k) && (!q || t.name.toLowerCase().includes(q))); };
  const chosen = () => things.filter(t => ticked.has(keyOf(t))), mine = () => chosen().filter(t => !t.keeper);
  function draw() {
    const list = shown(), now = $("#hbKind").value, n = chosen().length;
    $("#hbKind").innerHTML = option("", `Everything (${things.length})`, now) + KINDS.map(([k, t]) => [k, t, things.filter(x => x.kind === k).length]).filter(([k, , c]) => c || k === now).map(([k, t, c]) => option(k, `${t} (${c})`, now)).join("");
    $("#hbList").innerHTML = list.map(row).join(""); $("#hbFind").hidden = !things.length;
    $("#hbNone").hidden = list.length > 0; $("#hbNone").textContent = things.length ? "Nothing here is called that." : "Nothing yet. Make something new above, or bring in a file.";
    drawTicked(n, list);
  }
  function drawTicked(n = chosen().length, list = shown()) {
    $("#hbTicked").innerHTML = !things.length ? "" : `<button type="button" class="ghost" data-all="${list.length && list.every(t => ticked.has(keyOf(t))) ? "none" : "all"}">${list.length && list.every(t => ticked.has(keyOf(t))) ? "Tick none" : "Tick all"}</button>${n ? `<button type="button" class="ghost" data-all="file">Save ${n} as one file</button><button type="button" class="ghost" data-all="add">Add ${n} to a campaign or game</button>${!mine().length ? "" : (!sharing ? "" : mine().some(t => !t.shared) ? `<button type="button" class="ghost" data-all="share">Share ${mine().length} with other DMs</button>` : `<button type="button" class="ghost" data-all="unshare">Stop sharing ${mine().length}</button>`) + `<button type="button" class="danger" data-all="remove">Delete ${mine().length}</button>`}` : ""}`;
  }
  async function refresh() {
    const kinds = KINDS.map(([k]) => k).join(","); const got = await call("GET", "/api/builder?kinds=" + kinds); $("#hbKey").hidden = true; sharing = got.sharing === true; things = got.things.sort((a, b) => a.name.localeCompare(b.name));
    const there = new Set(things.map(keyOf)); ticked = new Set([...ticked].filter(k => there.has(k))); $("#hbAll").hidden = !!open; draw();
  }

  // Lets the other DMs of this server use things, or no longer. What they cannot do without goes along only after a yes.
  async function share(list, shared) {
    const send = yes => post("/api/builder/sharing", { things: list.map(({ kind, id }) => ({ kind, id })), shared, ...(shared ? { withNeeded: yes } : { anyway: yes }) }); let done;
    try { done = await send(false); } catch (e) { if (e.code !== "NEEDS_SHARED" && e.code !== "STILL_NEEDED") throw e; if (!window.confirm(e.message + (shared ? " Share that too?" : " Stop sharing anyway?"))) return; done = await send(true); }
    await refresh(); const what = done.things.length === 1 ? done.things[0].name : done.things.length + " things";
    toast(shared ? "The other DMs of this server can use " + what + " now. Only you can change " + (done.things.length === 1 ? "it." : "them.") : what + (done.things.length === 1 ? " is" : " are") + " private again. Copies that were made stay.");
  }

  // ---------- the form ----------
  function showForm() {
    const o = open, box = $("#hbForm"); $("#hbAll").hidden = !!o; box.hidden = !o; if (!o) { box.innerHTML = ""; return; }
    const stuck = Fields.stuck(o.raw, o.findings || []);
    box.innerHTML = `<h2>${esc(o.rev ? o.raw.name : "A new " + one(o.raw.kind))}</h2><p class="hint">${esc(Fields.called(o.raw.kind))}${o.origin ? ". " + esc(o.origin.source === "srd-5-1" ? "A copy from the free rules. The original stays as it is." : o.origin.source === "shared on this server" ? "A copy of " + o.origin.author + "'s." : "From " + o.origin.source + ".") : ""}</p>
      <form>${stuck.length ? `<ul class="bad">${stuck.map(m => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}${ImportGaps.html(boxes(o.raw, o.findings, o.typed, o.wrong), o.typed, esc, "More fields")}
      <label><input type="checkbox" name="secret"${o.secret ? " checked" : ""}> Only the DM may see it</label>
      <p class="ch-top hb-save"><button type="submit" class="go">Save</button><button type="button" class="ghost" data-form="close">Close</button></p></form>`;
    const bad = box.querySelector('[role="alert"]'), first = bad ? bad.parentElement.querySelector("[data-gap]") : box.querySelector("[data-gap]"); if (first) first.focus();
    if (!o.was) o.was = typed();
  }
  const typed = () => { const f = $("#hbForm form"); return f ? JSON.stringify([ImportGaps.read(f), f.elements.secret.checked]) : ""; };
  const dirty = () => !!open && typed() !== open.was;
  const edit = t => { say(""); open = { raw: { kind: t.kind, id: t.id || "new", name: t.name, data: t.data }, rev: t.rev || 0, origin: t.origin, secret: !!t.dmOnly, findings: [], typed: {}, wrong: {}, was: "" }; showForm(); if (!t.rev && t.name) open.was = "new"; window.scrollTo(0, 0); };
  function close() { if (dirty() && !window.confirm("Close without saving what you changed?")) return false; open = null; showForm(); say(""); draw(); return true; }
  async function save() {
    const o = open, form = $("#hbForm form"), answers = ImportGaps.read(form); o.secret = form.elements.secret.checked;
    const { raw, wrong } = filled(o.raw, o.findings, answers); o.wrong = wrong; o.typed = answers; say("");
    if (Object.keys(wrong).length) { o.was = "not saved"; showForm(); return say("Not saved yet. Look at the lines in red."); }
    const send = { name: raw.name, dmOnly: o.secret, data: raw.data }; let kept;
    try { kept = o.rev ? await call("PUT", at(o.raw), { ...send, rev: o.rev }) : await post("/api/builder/" + raw.kind, { ...send, ...(o.origin ? { origin: o.origin } : {}) }); }
    catch (e) {
      if (e.code === "CHANGED_MEANWHILE" && window.confirm("This was changed on another screen since you opened it. Save yours as a new one beside it?")) kept = await post("/api/builder/" + raw.kind, { ...send, name: raw.name.slice(0, 74) + " copy", ...(o.origin ? { origin: o.origin } : {}) });
      else { o.was = "not saved"; if (e.findings) { o.raw = raw; o.typed = {}; o.findings = e.findings; showForm(); } throw e; }
    }
    open = null; showForm(); await refresh(); toast(kept.name + " is saved.");
  }

  // ---------- out ----------
  function fileForm(list) {
    saving = list; const box = $("#hbFile"); box.hidden = !list; if (!list) { box.innerHTML = ""; return; }
    const own = list.some(t => !t.origin);
    box.innerHTML = `<form class="ws-file"><h3>Save ${list.length === 1 ? esc(list[0].name) : list.length + " things"} as a file</h3><p class="hint">Anybody with Diabolic VTT can bring the file in. Things these need go along. What only the DM sees is in it too.</p>
      <label>Name of the file<input name="title" maxlength="60" required value="${esc(list.length === 1 ? list[0].name : "My homebrew")}"></label><label>Who made it<input name="author" maxlength="80" placeholder="not needed"></label>
      ${own ? `<label><input type="checkbox" name="share"> Others may pass on what I made</label>` : ""}<p class="ch-top"><button type="submit" class="go">Save as file</button><button type="button" class="ghost" data-file="close">Cancel</button></p></form>`;
    box.querySelector("input").focus(); box.scrollIntoView({ block: "nearest" });
  }
  async function saveFile(form) {
    const v = new FormData(form), { name, pack, added, ask } = await post("/api/homebrew-builder/file", { things: saving.map(({ kind, id }) => ({ kind, id })), title: v.get("title"), author: v.get("author"), share: v.get("share") === "on" });
    download(name, JSON.stringify(pack, null, 2)); fileForm(null); toast(`Saved as ${name}.${added.length ? " Also in it: " + added.join(", ") + "." : ""}`);
    say(ask.length ? `Not all of this is yours: nothing says that the work of ${ask.join(", ")} may be passed on. Ask first before you give the file away.` : "");
  }
  async function addTo(list) {
    const operation = Object.fromEntries(list.map(t => [keyOf(t), "hb-" + crypto.getRandomValues(new Uint32Array(4)).join("-")])), done = new Set();
    const got = await AddTo.open({ name: list.length === 1 ? list[0].name : list.length + " things", kinds: ["game", "campaign"], note: "It is a copy. What you change here later does not change it there.",
      onPick: async place => {
        let wait = false; const target = place.kind === "game" ? { game: place.id } : { campaign: place.ref };
        for (const t of list) {
          if (done.has(place.kind + place.id + keyOf(t))) continue;
          const send = replace => post(at(t) + "/add", { operationId: operation[keyOf(t)] + "-" + (place.id || place.ref).slice(-20), ...target, ...(replace ? { replace: true } : {}) });
          let r; try { r = await send(false); } catch (e) { if (e.code !== "NAME_TAKEN") throw list.length > 1 ? Error(`"${t.name}" was not added${done.size ? ", the ones before it were" : ""}. ${e.message}`) : e; if (!window.confirm(e.message)) continue; r = await send(true); }
          done.add(place.kind + place.id + keyOf(t)); wait = wait || r.status === "waiting";
        }
        const n = done.size; return !n ? "Nothing was added." : `${list.length === 1 ? list[0].name : n + " of " + list.length + " things"} ${wait ? "will be in " + place.name + " when it is opened next." : n === 1 && list.length === 1 ? "is in " + place.name + " now." : "are in " + place.name + " now."}`;
      } });
    if (got && got.said) toast(got.said);
  }
  async function remove(list) {
    if (!window.confirm(`Delete ${list.length === 1 ? list[0].name : list.length + " things"} from your homebrew? What was added to a game or a campaign stays there.`)) return;
    try { for (const t of list) await call("DELETE", at(t) + "?rev=" + t.rev); } finally { await refresh(); } toast("Deleted.");
  }
  const DO = {
    open: async t => t.kind === "monster" ? void (location.href = "monsters.html#" + t.id) : edit(await call("GET", at(t))), copy: async t => { const c = await post(at(t) + "/copy"); await refresh(); toast(c.name + " is here."); },
    rename: async t => { const name = window.prompt("The new name", t.name); if (name === null || name.trim() === t.name) return; if (!name.trim()) throw Error("It needs a name."); await call("PUT", at(t), { name: name.trim().slice(0, 80), rev: t.rev }); await refresh(); },
    file: t => fileForm([t]), add: t => addTo([t]), remove: t => remove([t]), share: t => share([t], true), unshare: t => share([t], false)
  };

  async function originals() {
    const f = $("#hbNew"), kind = f.elements.kind.value, list = (await call("GET", "/api/homebrew-builder/originals/" + kind)).things; if (f.elements.kind.value !== kind) return;
    f.elements.from.innerHTML = option("", "an empty form", "") + (list.length ? `<optgroup label="A copy from the free rules">${list.map(o => option(o.id, o.name, "")).join("")}</optgroup>` : "");
  }
  const guard = act => (...a) => { Promise.resolve().then(() => act(...a)).catch(e => { if (!e.status) console.error(e); say(e.message); }); };
  function start(doc) {
    if (!doc || !doc.getElementById("homebrew")) return;
    const make = $("#hbNew"); make.elements.kind.innerHTML = MADE.map(([k]) => option(k, one(k), "")).join("");
    make.elements.kind.onchange = guard(originals);
    let busy = false; const once = act => guard(async (...a) => { if (busy) return; busy = true; try { await act(...a); } finally { busy = false; } });
    const making = once(async () => { const kind = make.elements.kind.value, from = make.elements.from.value; edit(from ? { ...await call("GET", "/api/homebrew-builder/originals/" + kind + "/" + from), id: "" } : { kind, name: "", data: {} }); });
    make.onsubmit = e => { e.preventDefault(); making(); };
    const saveNow = once(save), fileNow = once(saveFile), rowNow = once((what, t) => { say(""); return DO[what](t); }), allNow = once(what => ({ file: () => fileForm(chosen()), add: () => addTo(chosen()), remove: () => remove(mine()), share: () => share(mine(), true), unshare: () => share(mine(), false) })[what]());
    $("#hbForm").addEventListener("submit", e => { e.preventDefault(); saveNow(); });
    $("#hbForm").addEventListener("click", e => { if (e.target.dataset.form === "close") close(); });
    $("#hbFile").addEventListener("submit", e => { e.preventDefault(); fileNow(e.target); });
    $("#hbFile").addEventListener("click", e => { if (e.target.dataset.file) fileForm(null); });
    $("#hbSearch").oninput = draw; $("#hbKind").onchange = draw;
    $("#hbList").addEventListener("change", e => { if (!("tick" in e.target.dataset)) return; const k = e.target.closest("[data-thing]").dataset.thing; if (e.target.checked) ticked.add(k); else ticked.delete(k); drawTicked(); });
    $("#hbList").addEventListener("click", e => { const b = e.target.closest("[data-do]"), t = b && things.find(x => keyOf(x) === b.closest("[data-thing]").dataset.thing); if (t) rowNow(b.dataset.do, t); });
    $("#hbTicked").addEventListener("click", e => { const what = e.target.dataset.all; if (!what) return; if (what === "all" || what === "none") { for (const t of shown()) if (what === "all") ticked.add(keyOf(t)); else ticked.delete(keyOf(t)); draw(); } else allNow(what); });
    window.addEventListener("beforeunload", e => { if (dirty()) e.preventDefault(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !open) guard(refresh)(); }); // another tab may have changed the library
    const HB = "/api/homebrew-builder/";
    WorkshopPanel.mount(doc, { title: "Bring in a file", library: {
      check: async pack => (await post(HB + "check", { entries: pack.entries, source: pack.source })).things, open: file => post(HB + "open", { file }), table: (text, answers) => post(HB + "table", { text, ...answers }),
      bring: async (entries, head) => { const r = await post(HB + "bring", { entries, head }); await refresh(); return r; }
    } });
    const begin = guard(async () => { try { await refresh(); } catch (e) { $("#hbKey").hidden = e.code !== "DM_REQUIRED"; throw e; } say(""); await originals(); });
    $("#hbKey").addEventListener("submit", e => { e.preventDefault(); try { sessionStorage.setItem("dvtt-dm-key", $("#hbKey input").value); } catch {} begin(); });
    begin();
  }
  return { ...pure, start };
});
