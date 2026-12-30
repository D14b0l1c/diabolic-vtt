// Diabolic VTT - the Monster Builder page (docs/monster-builder.md): make, keep, change, copy, save as a file and bring in monsters
// with no game and no campaign, and add a copy of one to either. The form and the import steps are the Campaign Creator's
// (monster-builder.js); the monsters are in the builders' library on the server (/api/builder/monster).
"use strict";
(() => {
  const $ = s => document.querySelector(s), S = MonsterStatblock, B = MonsterBuilder, AT = "/api/builder/monster";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  let list = [], sharing = false, asks = null; // asks: { id, what: "rename" | "delete" }, the row with an open question
  let build = null, bring = null, srd = null, dirty = false;
  const say = (text, bad) => { const m = $("#mlMsg"); m.textContent = text; m.classList.toggle("bad", !!bad); };

  async function call(method, path, body, more = {}) {
    const r = await fetch(path, { method, cache: "no-store", headers: { "Content-Type": "application/json", ...AddTo.headers(), ...more }, body: body === undefined ? undefined : JSON.stringify(body) });
    let out = null; try { out = await r.json(); } catch {}
    if (r.ok) return out;
    const e = (out && out.error) || {}; throw Object.assign(new Error(e.message || "The server did not answer. Try again."), { status: r.status, code: e.code });
  }
  const one = id => call("GET", AT + "/" + id);

  // ---------- your monsters ----------
  function row(r) {
    const name = esc(r.name), b = (what, text, cls = "ghost") => `<button type="button" class="${cls}" data-do="${what}" aria-label="${text} ${name}">${text}</button>`;
    const open = asks && asks.id === r.id ? asks.what : "";
    return `<li class="ch-row" data-id="${esc(r.id)}"><div class="ch-who"><b>${name}</b><small>${r.keeper ? "From " + esc(r.keeper) + ", who shares it. " : r.shared ? "Shared with the other DMs. " : ""}Changed ${esc(new Date(r.updatedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }))}</small></div>
      <div class="ch-do">${r.keeper ? "" : b("open", "Open", "go") + b("rename", "Rename")}${b("copy", r.keeper ? "Copy to mine" : "Copy")}${b("file", "Save as file")}${b("add", "Add to a campaign or game")}${r.keeper ? "" : (sharing ? r.shared ? b("unshare", "Stop sharing") : b("share", "Share with other DMs") : "") + b("delete", "Delete")}</div>
      ${open === "rename" ? `<form data-form="rename"><label>New name <input name="name" value="${name}" maxlength="60" required autocomplete="off"></label><button>Rename</button><button type="button" class="ghost" data-do="never">Cancel</button></form>` : ""}
      ${open === "delete" ? `<form data-form="delete"><p>Delete ${name}? Copies in campaigns, games and files stay.</p><button type="button" data-do="never">Keep it</button><button class="danger">Delete</button></form>` : ""}</li>`;
  }
  function draw() {
    const work = !!(build || bring);
    $("#mlList").hidden = work; $("#mlWork").hidden = !work;
    if (work) { $("#mlWork").innerHTML = build ? B.builderHtml(build, srd) : B.importHtml(bring, list); if (build) B.scalingTab($("#mlWork"), { get: () => build, set: b => { build = b; dirty = true; }, values, keep: keepForm, draw }); return; }
    $("#mlWork").innerHTML = ""; $("#mlRows").innerHTML = list.map(row).join(""); $("#mlNone").hidden = list.length > 0; $("#mlAll").hidden = list.filter(r => !r.keeper).length < 2;
  }
  async function refresh() { const got = await call("GET", AT); list = got.things; sharing = got.sharing === true; draw(); }
  const share = async (r, shared) => { await call("POST", "/api/builder/sharing", { things: [{ kind: "monster", id: r.id }], shared }); await refresh(); say(shared ? "The other DMs of this server can use " + r.name + " now. Only you can change it." : r.name + " is private again. Copies that were made of it stay."); };
  const saveFile = (name, monsters) => saveAs((S.slug(name) || "monster") + ".json", JSON.stringify(S.pack(monsters, { id: name }), null, 2) + "\n", "application/json");
  function saveAs(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  const whole = r => ({ ...r.data, name: r.name });
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, "0")).join("");
  // A copy into a campaign or a game. A name that is taken there is asked about and never replaced unasked.
  function addTo(r) {
    let taken = "", operationId = newId();
    return AddTo.open({ name: r.name, note: "It gets a copy. Yours here stays as it is.", onPick: async place => {
      const target = place.kind === "campaign" ? { campaign: place.ref } : { game: place.id }, at = place.kind + place.id;
      let keys = {}; try { keys = JSON.parse(localStorage.getItem("dvtt-game-keys") || "{}") || {}; } catch {}
      const own = place.kind === "game" && typeof keys[place.id] === "string" ? keys[place.id] : "", all = (AddTo.headers()["x-game-key"] || "").split(",").filter(k => k && k !== own);
      try {
        const out = await call("POST", AT + "/" + r.id + "/add", { operationId, ...target, ...(taken === at ? { replace: true } : {}) }, own ? { "x-game-key": [own, ...all].slice(0, 10).join(",") } : {});
        if (out.sameName) return r.name + " is in " + place.name + " now. The campaign has a monster of that name too: yours is the one under Homebrew in the monster list.";
        return out.status === "waiting" ? r.name + " goes into " + place.name + " when that game is opened." : r.name + " is in " + place.name + " now." + (place.kind === "game" && !place.authoring ? " Find it under Homebrew in the monster list." : "");
      } catch (e) {
        if (e.status) operationId = newId(); // refused: nothing was done under that name
        if (e.code === "NAME_TAKEN" && taken !== at) { taken = at; throw new Error(e.message + " Choose " + place.name + " again to replace it."); }
        throw e;
      }
    } });
  }

  // ---------- the form ----------
  const values = form => Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  const formNow = () => $('#mlWork form[data-form="statblock"]');
  function keepForm(form) { const v = values(form), { out, rows } = B.readForm(v); build = { ...build, data: out, rows, role: v.role, description: v.description }; }
  function start(data, more = {}) { build = { ...B.openWith(data, more), ...(more.id ? { id: more.id, rev: more.rev } : {}) }; bring = null; dirty = !!more.dirty; say(""); draw(); $('#mlWork [name="name"]').focus(); }
  async function readSrd() { if (srd) return; srd = await (await fetch("/srd/monsters.json")).json(); const f = formNow(); if (build && f) { const at = document.activeElement, id = at && at.form === f ? at.name || at.id : ""; keepForm(f); draw(); const back = id && [...formNow().elements].find(e => (e.name || e.id) === id); if (back) back.focus(); } }
  async function openOne(id) {
    const r = await one(id);
    if (r.data.form === "levels") return say(r.name + "'s numbers grow with the party's level, so it has no form to change them in. You can rename it, copy it, save it as a file and add it to a game.");
    start(whole(r), { role: (r.own || {}).role || "monster", description: (r.own || {}).notes || "", editing: r.name, id: r.id, rev: r.rev });
  }
  async function saveForm(form, asCopy) {
    const v = values(form), r = B.dataFromForm(v, build.source, build.base); keepForm(form);
    if (!r.data) return say(r.findings.find(f => f.severity === "error").message, true);
    const { name, ...data } = B.creditFor(r.data, build.base), body = { name, data, own: { notes: v.description, role: v.role } };
    try {
      await (build.id && !asCopy ? call("PUT", AT + "/" + build.id, { ...body, rev: build.rev }) : call("POST", AT, body));
      build = null; dirty = false; say(name + " saved."); await refresh();
    } catch (e) {
      say(e.message, true);
      if (e.code === "CHANGED_MEANWHILE" || e.code === "NOT_FOUND") $("#mlMsg").insertAdjacentHTML("beforeend", ` <button type="button" data-do="asCopy">Save mine as a copy</button>`);
    }
    $("#mlMsg").focus();
  }

  // ---------- a file, or pasted text ----------
  async function found(reading) {
    const was = bring, { text, ...result } = await reading; if (bring !== was || !was) return; // it was closed meanwhile
    const names = new Set(list.map(r => r.name.toLowerCase()));
    for (const m of result.monsters) if (names.has(String(m.name).toLowerCase())) m.off = true; // it is here already: only when the person ticks it
    bring = { ...bring, text, result }; dirty = result.monsters.length > 0; say(""); draw();
  }
  function keepImport(form) {
    for (const i of form.querySelectorAll('input[name="pick"]')) bring.result.monsters[Number(i.value)].off = !i.disabled && !i.checked;
    for (const el of form.querySelectorAll("[data-gaps]")) bring.result.monsters[Number(el.dataset.gaps)].typed = ImportGaps.read(el);
  }
  function fillGaps(form, index, skip) {
    keepImport(form); const all = bring.result.monsters, m = all[index] = B.answered(all, index, skip ? {} : all[index].typed || {});
    draw(); say(m.data ? m.name + " is ready." : m.name + ": " + B.openGaps(m).filter(g => !g.optional).length + " more to fill in or skip.");
    const next = $(m.data ? "#mlWork [data-gaps][open] [data-gap]" : `#mlWork [data-gaps="${index}"] [data-gap]`); if (next) next.focus();
  }
  async function addFound(form) {
    const at = document.activeElement, spot = at && at.form === form && at.dataset.gap && at.closest("[data-gaps]"); if (spot) return fillGaps(form, Number(spot.dataset.gaps), false);
    keepImport(form); const picked = bring.result.monsters.filter(m => m.data && !m.off), left = bring.result.monsters.filter(m => !m.data && B.openGaps(m).length);
    if (!picked.length) return say("Tick at least one monster.", true);
    for (let i = 0; i < picked.length; i += 50) { // a book's worth goes in parts; what is in is not offered again when a later part fails
      const part = picked.slice(i, i + 50); if (picked.length > 50) say("Saving " + (i + part.length) + " of " + picked.length + "...");
      try { await call("POST", AT, { things: part.map(m => { const { name, ...data } = m.data, notes = B.skippedNote(m); return { name, data, ...(notes ? { own: { notes } } : {}) }; }) }); }
      catch (e) { if (i) { await refresh(); throw new Error(i + " of " + picked.length + " monsters are here. The others were not saved: " + e.message); } throw e; }
      bring.result.monsters = bring.result.monsters.filter(m => !part.includes(m));
    }
    bring = left.length ? { ...bring, text: "", result: { monsters: left, skipped: [], findings: [] }, library: true } : null; dirty = !!left.length;
    say((picked.length === 1 ? picked[0].name + " is here." : picked.length + " monsters are here.") + (left.length ? " " + left.length + " still " + (left.length === 1 ? "has" : "have") + " spots to fill in or skip." : "")); await refresh();
  }

  // ---------- presses ----------
  const leave = () => !dirty || confirm("Leave without saving? What you changed is lost.");
  const DO = {
    new: () => { start(B.blank()); return readSrd(); },
    bring: () => { bring = { text: "", result: null, library: true }; dirty = false; say(""); draw(); $("#monsterFile").focus(); },
    all: async () => { const all = (await call("GET", AT + "?data=1")).things.filter(r => !r.keeper); saveFile("my-monsters", all.map(whole)); say(all.length + " monsters are saved as one file. Your notes are not in it."); },
    asCopy: () => saveForm(formNow(), true),
    never: () => { asks = null; draw(); },
    open: r => openOne(r.id),
    rename: r => { asks = { id: r.id, what: "rename" }; draw(); const i = $('#mlRows [name="name"]'); i.focus(); i.select(); },
    delete: r => { asks = { id: r.id, what: "delete" }; draw(); $("#mlRows form [data-do]").focus(); },
    copy: async r => { const c = await call("POST", AT + "/" + r.id + "/copy", {}); await refresh(); say(c.name + " is here."); },
    share: r => share(r, true), unshare: r => share(r, false),
    file: async r => { const x = await one(r.id); saveFile(x.name, [whole(x)]); say(x.name + " is saved as a file." + ((x.own || {}).notes ? " Your notes are not in it." : "")); },
    add: async r => { const done = await addTo(r); if (done && done.said) say(done.said); }
  };
  const ACT = {
    mbClose: () => { if (!leave()) return; build = bring = null; dirty = false; say(""); draw(); },
    monsterSheet: async () => { saveAs("monster-sheet.txt", await MonsterFiles.sheet(), "text/plain"); say("The sheet is saved as monster-sheet.txt. Fill it in, save it as text or a PDF, and choose it here."); },
    monsterFill: b => fillGaps(b.form, Number(b.dataset.index), false), monsterSkip: b => fillGaps(b.form, Number(b.dataset.index), true),
    monsterOpen: b => { keepImport(b.form); const m = bring.result.monsters[Number(b.dataset.index)]; start(m.data, { description: B.skippedNote(m), dirty: true }); return readSrd(); },
    mbSrd: () => {
      const want = $("#mbSrd").value.trim().toLowerCase(), m = want && (srd || []).find(x => x.name.toLowerCase() === want); if (!m) return say("Choose a monster from the list.", true);
      start({ ...S.check(m).data, source: { ...B.SRD } }, { role: build.role, dirty: true }); say(m.name + " filled in. Change what you like, then add it. The original stays as it is.");
    },
    mbAdd: b => rows(b, x => x.push(b.dataset.section === "actions" ? B.blank().actions[0] : { name: "", text: "" })), mbRemove: b => rows(b, x => x.splice(Number(b.dataset.index), 1))
  };
  function rows(b, change) { const section = b.dataset.section, adds = b.dataset.act === "mbAdd"; keepForm(b.form); change(build.rows[section]); dirty = true; draw(); const n = build.rows[section].length - 1, at = adds && $(`#mlWork [name="${section}:${n}:name"]`); if (at) at.focus(); }
  const doing = fn => Promise.resolve().then(fn).catch(e => { say(e.message, true); });

  const page = $("#monsterPage");
  page.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.act && Object.hasOwn(ACT, b.dataset.act)) return void doing(() => ACT[b.dataset.act](b));
    if (b.dataset.do && Object.hasOwn(DO, b.dataset.do)) { const li = b.closest("[data-id]"); doing(() => DO[b.dataset.do](li ? list.find(r => r.id === li.dataset.id) : null)); }
  });
  page.addEventListener("submit", e => {
    e.preventDefault(); const form = e.target, li = form.closest("[data-id]"), r = li && list.find(x => x.id === li.dataset.id);
    doing(async () => {
      if (form.id === "mlKey") { try { sessionStorage.setItem("dvtt-dm-key", $("#mlPass").value); } catch {} return begin(); }
      const kind = form.dataset.form;
      if (kind === "statblock") return saveForm(form);
      if (kind === "monsterRead") { const text = values(form).text; return text.trim() ? found(MonsterFiles.readText(text)) : say("Choose a file, or paste a monster's text first.", true); }
      if (kind === "monsterImport") return addFound(form);
      if (kind === "rename") { const name = form.elements.name.value.trim(); await call("PUT", AT + "/" + r.id, { rev: r.rev, name }); asks = null; await refresh(); return say("Now called " + name + "."); }
      if (kind === "delete") { await call("DELETE", AT + "/" + r.id + "?rev=" + r.rev); asks = null; await refresh(); return say(r.name + " deleted."); }
    });
  });
  let soon = 0;
  page.addEventListener("input", e => {
    const f = e.target.form; if (!f) return; if (["statblock", "monsterImport"].includes(f.dataset.form)) dirty = true;
    if (f.dataset.form === "statblock") { clearTimeout(soon); soon = setTimeout(() => { const at = $("#monsterPreview"); if (at && build && f.isConnected) at.innerHTML = B.previewHtml(B.dataFromForm(values(f), build.source, build.base)); }, 250); }
  });
  page.addEventListener("change", e => {
    if (e.target.dataset.act === "mbKind") { keepForm(e.target.form); const name = e.target.name; draw(); const at = $(`#mlWork [name="${name}"]`); if (at) at.focus(); }
    if (e.target.dataset.act === "monsterFile") { const f = e.target.files[0]; if (f) { say("Reading " + f.name + "..."); doing(() => found(MonsterFiles.read(f, { progress: say }))); } }
  });
  addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });
  async function begin() {
    try {
      await refresh(); $("#mlKey").hidden = true; say("");
      const id = location.hash.slice(1); // monsters.html#<id>: that monster, from a link on another page
      if (id) { history.replaceState(null, "", location.pathname); if (list.some(r => r.id === id && !r.keeper)) await openOne(id); else say("That monster is not in the library any more.", true); }
    }
    catch (e) {
      $("#mlList").hidden = true; const wrong = !$("#mlKey").hidden; $("#mlKey").hidden = e.status !== 403 && e.status !== 429;
      say(e.status === 403 ? (wrong ? "That did not open it. Check the passphrase." : "This page is the DM's.") : e.code === "BUILDERS_OFF" ? "The builders are switched off on this server. Whoever runs it turns them on with BUILDERS=1." : e.status === 401 ? "Sign in at the table as the DM first, then come back here." : e.message, wrong || e.status !== 403);
    }
  }
  begin();
})();
