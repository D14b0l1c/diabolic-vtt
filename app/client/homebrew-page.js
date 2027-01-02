"use strict";
// Diabolic VTT - the Homebrew Builder page (homebrew.html, docs/homebrew-builder.md): a row to make something new, the ways in, and one list of
// all homebrew by creator: what the Workshop has installed, under the name of who made it, and what was made or brought in here. The library is
// the server's (/api/builder, shared with the other builders); the boxes of a form are those of engine/homebrew-fields.js; the list and its cards
// are client/homebrew-list.js, which also has the one set of names for the kinds. The parts without a page are for tests:
//   boxes(raw, findings, typed, wrong)   the form's boxes: what a kind needs first, the rest folded
//   filled(raw, findings, answers)       { raw, wrong }: the thing with the answers in it. A field it cannot do without must be there
//   KINDS                                 [kind, what one is called], in the order of the list's kinds
//   makeKinds(group)                      what the Make row offers under a kind of the list: [kind, name]
//   noteHtml(told)                        what is said about collections that are beside the server and not installed
//   actionsHtml(entry, card, ctx)         what can be done with an entry, under its card
// A creator's installed collection is never changed here. What is made "under" a creator is the server's own, kept in the library with the
// creator's name as its shelf (own.shelf), and the list marks it "Added here".
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/homebrew-fields.js"), require("./homebrew-list.js")); else { root.HomebrewPage = factory(root.HomebrewFields, root.HomebrewList); root.HomebrewPage.start(root.document); }
})(typeof globalThis === "object" ? globalThis : this, function (Fields, List) {
  const KINDS = List.GROUPS.flatMap(([, kinds]) => kinds.map(k => [k, List.called(k)]));
  const makeKinds = group => ((List.GROUPS.find(([t]) => t === group) || [])[1] || []).map(k => [k, List.called(k)]);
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
  const esc = v => String(v ?? "").replace(/[&<>"']/g, x => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x]);

  // ---------- the list: what is said beside it ----------
  const count = (n, one, many) => n + " " + (n === 1 ? one : many);
  // Collections that came with the server and are in no database yet: who they are by, and how they get here.
  function noteHtml(told) {
    const beside = ((told && told.beside) || []).filter(c => c && c.creator); if (!beside.length) return "";
    const who = `<ul>${beside.map(c => `<li><b>${esc(c.creator)}</b> · ${count(Number(c.entries) || 0, "entry", "entries")}</li>`).join("")}</ul>`;
    const how = `in a game, as the DM, open the <b>Library</b> tab, then <b>Homebrew files and collections</b>, choose the creator's <code>collection.json</code> from the <code>homebrew</code> folder and press <b>Install</b>. It is then in every game, and listed here.`;
    return `<section class="hb-beside"><h3>Came with Diabolic VTT, not installed</h3>` + (told.store ? `<p class="hint">To install one, ${how}</p>${who}`
      : `<p class="hint">This server installs no collections. Start it with <code>WORKSHOP=1</code> and <code>WORKSHOP_STORE=1</code> (with Docker: <code>DVTT_WORKSHOP=1</code> and <code>DVTT_WORKSHOP_STORE=1</code> in <code>.env</code>). Then, ${how}</p>${who}`) + `</section>`;
  }
  // What can be done with an entry. ctx: { sharing, shelves: the names a thing can be filed under }.
  function actionsHtml(e, card, ctx = {}) {
    const n = esc(e.name), b = (what, text, cls = "ghost") => `<button type="button" class="${cls}" data-hbl-do="${what}" aria-label="${text}: ${n}">${text}</button>`;
    if (!e.thing) return `<p class="hint">${(ctx.inGame || {})[e.creator] === false ? "Installed, but switched off in the open game. Its DM switches it on in the game, in the Library tab." : "Already in the open game, as in every game: look it up in <b>Find</b>, and give it or choose it on a hero's sheet. There is nothing to add."} It is ${esc(e.creator)}'s and cannot be changed here.</p>`;
    const t = e.thing, at = t.shelf || "";
    return (t.keeper ? "" : b("open", "Change", "go") + b("rename", "Rename")) + b("copy", t.keeper ? "Copy to mine" : "Copy") + b("file", "Save as file") + b("add", "Add to a game or campaign") +
      (t.keeper ? "" : (ctx.sharing ? t.shared ? b("unshare", "Stop sharing") : b("share", "Share with other DMs") : "") +
        `<label>Filed under <select data-hbl-do="shelf" aria-label="File ${n} under">${[["", List.MINE], ...(ctx.shelves || []).map(x => [x, x])].map(([v, text]) => `<option value="${esc(v)}"${v === at ? " selected" : ""}>${esc(text)}</option>`).join("")}</select></label>` + b("remove", "Delete", "danger"));
  }
  const pure = { boxes, filled, KINDS, makeKinds, noteHtml, actionsHtml, creators: { GROUPS: List.GROUPS, groupOf: List.groupOf, listHtml: List.listHtml, noteHtml, cardHtml: List.cardHtml, shows: List.shows } };
  if (typeof document === "undefined") return { ...pure, start() {} };

  // ---------- the page ----------
  const $ = q => document.querySelector(q), HB = "/api/homebrew-builder/";
  const option = (v, t, now) => `<option value="${esc(v)}"${v === now ? " selected" : ""}>${esc(t)}</option>`, keyOf = t => t.kind + "/" + t.id;
  let things = [], sharing = false, ticked = new Set(), open = null, saving = null; // open: { raw, rev, origin, shelf, findings, typed, wrong, was }; saving: what goes in a file
  let list = null, told = null, ready = { sections: [], note: "" }, shelves = []; // told: what is installed, asked once; shelves: the names under "Creator", but for "Your homebrew"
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
  const chosen = () => things.filter(t => ticked.has(keyOf(t))), mine = () => chosen().filter(t => !t.keeper);
  function drawTicked() {
    const n = chosen().length, m = mine().length;
    $("#hbTicked").innerHTML = !n ? "" : `<b>${n} ticked</b><button type="button" class="ghost" data-all="file">Save as one file</button><button type="button" class="ghost" data-all="add">Add to a game or campaign</button>${!m ? "" : (!sharing ? "" : mine().some(t => !t.shared) ? `<button type="button" class="ghost" data-all="share">Share with other DMs</button>` : `<button type="button" class="ghost" data-all="unshare">Stop sharing</button>`) + `<button type="button" class="danger" data-all="remove">Delete ${m}</button>`}<button type="button" class="ghost" data-all="none">Untick all</button>`;
  }
  function drawCreators() {
    const f = $("#hbNew"), now = f.elements.creator.value === "+" ? "" : f.elements.creator.value;
    f.elements.creator.innerHTML = option("", List.MINE, now) + shelves.map(n => option(n, n, now)).join("") + option("+", "+ Add new", now);
  }
  async function refresh() {
    const own = await call("GET", HB + "own"); $("#hbKey").hidden = true; sharing = own.sharing === true; things = own.things;
    if (!told) try { const got = await call("GET", HB + "creators"); told = { store: got.store === true, creators: Array.isArray(got.creators) ? got.creators : [], beside: Array.isArray(got.beside) ? got.beside : [] }; } catch { /* asked again at the next turn; the list has what was made here meanwhile */ }
    const sections = List.sectionsOf(told, own); shelves = sections.filter(s => !(s.mine && !s.named)).map(s => s.creator);
    ready = { sections, note: noteHtml(told), inGame: Object.fromEntries(sections.filter(s => s.installed).map(s => [s.creator, s.inGame])) };
    const there = new Set(things.map(keyOf)); ticked = new Set([...ticked].filter(k => there.has(k))); $("#hbAll").hidden = !!open; drawCreators(); drawTicked();
    await list.refresh();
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
    box.innerHTML = `<h2>${esc(o.rev ? o.raw.name : "New " + List.called(o.raw.kind) + (o.raw.name ? ": " + o.raw.name : ""))}</h2><p class="hint">${esc(List.called(o.raw.kind))}${o.shelf ? ". Filed under " + esc(o.shelf) + ": it is yours, made on this server" : ""}${o.origin ? ". " + esc(o.origin.source === "srd-5-1" ? "A copy from the free rules. The original stays as it is." : o.origin.source === "shared on this server" ? "A copy of " + o.origin.author + "'s." : "From " + o.origin.source + ".") : ""}</p>
      <form>${stuck.length ? `<ul class="bad">${stuck.map(m => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}${ImportGaps.html(boxes(o.raw, o.findings, o.typed, o.wrong), o.typed, esc, "More fields")}
      <label><input type="checkbox" name="secret"${o.secret ? " checked" : ""}> Only the DM may see it</label>
      <p class="ch-top hb-save"><button type="submit" class="go">Save</button><button type="button" class="ghost" data-form="close">Close</button></p></form>`;
    const bad = box.querySelector('[role="alert"]'), first = bad ? bad.parentElement.querySelector("[data-gap]") : box.querySelector("[data-gap]"); if (first) first.focus();
    if (!o.was) o.was = typed();
  }
  const typed = () => { const f = $("#hbForm form"); return f ? JSON.stringify([ImportGaps.read(f), f.elements.secret.checked]) : ""; };
  const dirty = () => !!open && typed() !== open.was;
  const edit = t => { say(""); open = { raw: { kind: t.kind, id: t.id || "new", name: t.name, data: t.data }, rev: t.rev || 0, origin: t.origin, shelf: t.rev ? (t.own && t.own.shelf) || "" : t.shelf || "", secret: !!t.dmOnly, findings: [], typed: {}, wrong: {}, was: "" }; showForm(); if (!t.rev && t.name) open.was = "new"; window.scrollTo(0, 0); };
  function close() { if (dirty() && !window.confirm("Close without saving what you changed?")) return false; open = null; showForm(); say(""); return true; }
  async function save() {
    const o = open, form = $("#hbForm form"), answers = ImportGaps.read(form); o.secret = form.elements.secret.checked;
    const { raw, wrong } = filled(o.raw, o.findings, answers); o.wrong = wrong; o.typed = answers; say("");
    if (Object.keys(wrong).length) { o.was = "not saved"; showForm(); return say("Not saved yet. Look at the lines in red."); }
    const send = { name: raw.name, dmOnly: o.secret, data: raw.data }, fresh = { ...(o.origin ? { origin: o.origin } : {}), ...(o.shelf ? { own: { shelf: o.shelf } } : {}) }; let kept;
    try { kept = o.rev ? await call("PUT", at(o.raw), { ...send, rev: o.rev }) : await post("/api/builder/" + raw.kind, { ...send, ...fresh }); }
    catch (e) {
      if (e.code === "CHANGED_MEANWHILE" && window.confirm("This was changed on another screen since you opened it. Save yours as a new one beside it?")) kept = await post("/api/builder/" + raw.kind, { ...send, name: raw.name.slice(0, 74) + " copy", ...fresh });
      else { o.was = "not saved"; if (e.findings) { o.raw = raw; o.typed = {}; o.findings = e.findings; showForm(); } throw e; }
    }
    open = null; showForm(); await refresh(); list.show(o.shelf || List.MINE, "own " + kept.kind + "/" + kept.id); toast(kept.name + " is saved" + (o.shelf ? " under " + o.shelf : "") + ".");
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
  const thingOf = e => things.find(x => keyOf(x) === keyOf(e.thing)) || e.thing;
  const DO = {
    open: async t => t.kind === "monster" ? void (location.href = "monsters.html#" + t.id) : edit(await call("GET", at(t))), copy: async t => { const c = await post(at(t) + "/copy"); await refresh(); list.show(t.shelf || List.MINE, "own " + c.kind + "/" + c.id); toast(c.name + " is here."); },
    rename: async t => { const name = window.prompt("The new name", t.name); if (name === null || name.trim() === t.name) return; if (!name.trim()) throw Error("It needs a name."); await call("PUT", at(t), { name: name.trim().slice(0, 80), rev: t.rev }); await refresh(); },
    file: t => fileForm([t]), add: t => addTo([t]), remove: t => remove([t]), share: t => share([t], true), unshare: t => share([t], false),
    // the name a thing is filed under is its maker's alone: it is in no file and in no game
    shelf: async (t, el) => { await call("PUT", at(t), { own: { shelf: el.value }, rev: t.rev }); await refresh(); list.show(el.value || List.MINE, "own " + keyOf(t)); toast(t.name + " is under " + (el.value || List.MINE) + " now."); }
  };

  // ---------- the Make row ----------
  async function originals() {
    const f = $("#hbNew"), kind = f.elements.kind.value;
    if (kind === "monster") { f.elements.from.innerHTML = option("", "The Monster Builder", ""); return; }
    const found = (await call("GET", HB + "originals/" + kind)).things; if (f.elements.kind.value !== kind) return;
    f.elements.from.innerHTML = option("", "An empty form", "") + (found.length ? `<optgroup label="A copy from the free rules">${found.map(o => option(o.id, o.name, "")).join("")}</optgroup>` : "");
  }
  function drawKinds() {
    const f = $("#hbNew"), kinds = makeKinds(f.elements.group.value);
    f.elements.kind.innerHTML = kinds.map(([k, t]) => option(k, t, "")).join(""); f.elements.kind.closest("label").hidden = kinds.length < 2; f.classList.toggle("has-type", kinds.length > 1);
  }
  function shelfForm(on) { const f = $("#hbShelf"); f.hidden = !on; if (on) { f.elements.name.value = ""; f.elements.name.focus(); } else if ($("#hbNew").elements.creator.value === "+") $("#hbNew").elements.creator.value = ""; }

  const guard = act => (...a) => { Promise.resolve().then(() => act(...a)).catch(e => { if (!e.status) console.error(e); say(e.message); }); };
  function start(doc) {
    if (!doc || !doc.getElementById("homebrew")) return;
    const make = $("#hbNew"); make.elements.group.innerHTML = List.GROUPS.map(([t]) => option(t, t, "Items")).join(""); drawKinds(); drawCreators();
    make.elements.group.onchange = guard(() => { drawKinds(); return originals(); }); make.elements.kind.onchange = guard(originals);
    make.elements.creator.onchange = () => shelfForm(make.elements.creator.value === "+");
    let busy = false; const once = act => guard(async (...a) => { if (busy) return; busy = true; try { await act(...a); } finally { busy = false; } });
    const making = once(async () => {
      const kind = make.elements.kind.value, from = make.elements.from.value, title = make.elements.title.value.trim().slice(0, 80), shelf = make.elements.creator.value;
      if (shelf === "+") { shelfForm(true); return say("Give the new creator or collection a name first."); }
      if (kind === "monster") return void (location.href = "monsters.html");
      const o = from ? await call("GET", HB + "originals/" + kind + "/" + from) : { kind, name: "", data: {} };
      edit({ ...o, id: "", name: title || o.name, shelf }); make.elements.title.value = "";
    });
    make.onsubmit = e => { e.preventDefault(); making(); };
    const naming = once(async () => { const got = await post(HB + "shelves", { name: $("#hbShelf").elements.name.value }); await refresh(); make.elements.creator.value = got.name; shelfForm(false); list.show(got.name, ""); toast(got.name + " is listed. Make something under it, or file things there."); });
    $("#hbShelf").addEventListener("submit", e => { e.preventDefault(); naming(); });
    $("#hbShelf").addEventListener("click", e => { if (e.target.dataset.shelf === "close") shelfForm(false); });
    const saveNow = once(save), fileNow = once(saveFile), rowNow = once((what, t, el) => { say(""); return DO[what](t, el); }), allNow = once(what => ({ file: () => fileForm(chosen()), add: () => addTo(chosen()), remove: () => remove(mine()), share: () => share(mine(), true), unshare: () => share(mine(), false) })[what]());
    $("#hbForm").addEventListener("submit", e => { e.preventDefault(); saveNow(); });
    $("#hbForm").addEventListener("click", e => { if (e.target.dataset.form === "close") close(); });
    $("#hbFile").addEventListener("submit", e => { e.preventDefault(); fileNow(e.target); });
    $("#hbFile").addEventListener("click", e => { if (e.target.dataset.file) fileForm(null); });
    list = List.mount($("#hbList"), {
      read: async () => ready,
      card: async e => (e.thing ? { ...await call("GET", HB + "own/entry?kind=" + encodeURIComponent(e.thing.kind) + "&id=" + encodeURIComponent(e.thing.id)), added: !!e.added, mine: !e.added } : call("GET", HB + "creators/entry?release=" + encodeURIComponent(e.release) + "&key=" + encodeURIComponent(e.key))),
      lead: e => (e.thing ? `<input type="checkbox" data-tick="${esc(keyOf(e.thing))}" aria-label="Tick ${esc(e.name)}"${ticked.has(keyOf(e.thing)) ? " checked" : ""}>` : ""),
      actions: (e, card) => actionsHtml(e.thing ? { ...e, thing: thingOf(e) } : e, card, { sharing, shelves, inGame: ready.inGame }),
      more: s => (s.named && !s.entries.length ? `<p class="hbl-use"><button type="button" class="ghost" data-shelf-drop="${esc(s.creator)}" aria-label="Remove the name ${esc(s.creator)}">Remove this name</button></p>` : ""),
      act: (what, e, el) => { if (e.thing && DO[what]) rowNow(what, thingOf(e), el); }
    });
    const dropping = once(async name => { await call("DELETE", HB + "shelves?name=" + encodeURIComponent(name)); await refresh(); toast(name + " is no longer listed."); });
    $("#hbList").addEventListener("click", e => { const name = e.target.dataset && e.target.dataset.shelfDrop; if (name) dropping(name); });
    $("#hbList").addEventListener("change", e => { const k = e.target.dataset && e.target.dataset.tick; if (!k) return; if (e.target.checked) ticked.add(k); else ticked.delete(k); drawTicked(); });
    $("#hbTicked").addEventListener("click", e => { const what = e.target.dataset.all; if (!what) return; if (what === "none") { ticked.clear(); for (const x of $("#hbList").querySelectorAll("[data-tick]")) x.checked = false; drawTicked(); } else allNow(what); });
    window.addEventListener("beforeunload", e => { if (dirty()) e.preventDefault(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !open && !saving) guard(refresh)(); }); // another tab may have changed the library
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
