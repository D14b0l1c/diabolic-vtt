// Diabolic VTT - the Character Builder page (docs/character-builder.md): make, keep, copy, save as a file and bring in heroes
// with no game running. The guided builder is the table's own (builder.js); this file is the list around it.
"use strict";
const Characters = (() => {
  const esc = BuilderCore.esc, HF = () => DiabolicEngine.heroFile;
  // A hero of the page: { key, id, place: "server" | "browser", updatedAt, sheet, picture, row? }. row is the server's line about
  // it (HeroServer.list); the sheet of such a hero is asked for when it is needed (full).
  let heroes = [], keeps = true, server = false, asked = null; // keeps: this browser lets the page keep things; server: the server keeps heroes for this person
  const byKey = key => heroes.find(h => h.key === key) || null;
  let openKey = ""; // the hero that is open in the builder or the editor
  const record = id => (byKey(openKey) || {}).id === id ? byKey(openKey) : heroes.find(h => h.id === id) || null;
  const letter = name => esc((String(name).match(/[\p{L}\p{N}]/u) || ["?"])[0].toUpperCase());
  const picture = (r, cls) => { const src = r && (HeroShelf.pictureSrc(r.picture) || (r.row && !r.picture ? r.row.picture : "")); return src ? `<img class="${cls}" src="${esc(src)}" alt="">` : r ? `<span class="${cls} mh-letter">${letter(r.sheet.name)}</span>` : ""; };
  heroPic = (s, cls) => picture(record(s.id), cls);
  const list = names => names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names.at(-1);

  function where(r) {
    if (!r.row) return "";
    const g = r.row.games || [], open = g.filter(x => x.open), closed = g.filter(x => !x.open), wait = r.row.waiting || [], of = what => wait.filter(w => w.what === what).map(w => w.name);
    return [r.row.player ? "Played by " + r.row.player : "", open.length ? "In " + list(open.map(x => x.name)) + ", open now" : "", closed.length ? "In " + list(closed.map(x => x.name)) : "",
      of("add").length ? "Goes into " + list(of("add")) + " when " + AddTo.opened(of("add")) : "", of("change").length ? "Your change goes into " + list(of("change")) + " when " + AddTo.opened(of("change")) : ""].filter(Boolean).join(" · ");
  }
  function row(r) {
    const s = r.sheet, name = esc(s.name), b = (what, label, cls = "ghost", aria = label + " " + s.name) => `<button type="button" class="${cls}" data-do="${what}" aria-label="${esc(aria)}">${label}</button>`, at = where(r);
    return `<li class="ch-row" data-hero="${esc(r.key)}">${picture(r, "mh-pic")}<div class="ch-who"><b>${name}</b><small>${esc([s.race, s.cls || "Hero"].filter(Boolean).join(" · "))}${/\d/.test(s.cls || "") ? "" : " · Level " + esc(s.level)}</small>${at ? `<small class="ch-where">${esc(at)}</small>` : ""}</div>
      <div class="ch-do">${b("open", "Open", "go")}${b("rename", "Rename")}${b("copy", "Copy")}${b("file", "Save as file", "ghost", `Save ${s.name} as a file`)}${server ? b("add", "Add to a campaign or game", "ghost", `Add ${s.name} to a campaign or game`) : ""}${
        b("picture", "Picture", "ghost", `Choose a picture for ${s.name}`)}${server && r.place === "browser" ? b("keep", "Keep on the server", "ghost", `Keep ${s.name} on the server`) : ""}${!r.row || r.row.mayDelete ? b("remove", "Delete", "danger") : ""}</div></li>`;
  }
  function draw() {
    state.sheets = heroes.filter(r => r.full !== false).map(r => ({ ...r.sheet, id: r.id }));
    const part = (id, rows) => { $(id).hidden = !rows.length; $(id + " .ch-list").innerHTML = rows.map(row).join(""); };
    part("#chPlaying", heroes.filter(r => r.row && r.row.inGame)); part("#chKept", heroes.filter(r => r.row && !r.row.inGame)); part("#chShelf", heroes.filter(r => !r.row));
    $("#chNone").hidden = heroes.length > 0;
    $("#chKeep").textContent = keeps ? "These stay in this browser on this device only. " + (server ? "Keep them on the server, or save" : "Save") + " each one as a file: clearing the browser's data deletes them."
      : "This browser does not let the page keep heroes. Save your hero as a file before you close this page.";
    $("#chKeep").classList.toggle("bad", !keeps);
    $("#chCode").hidden = !(asked && asked.code === "JOIN_REQUIRED");
    $("#chServer").textContent = server ? "New heroes are kept on this server." : !asked || asked.status === 0 || asked.status === 404 ? "New heroes are kept in this browser."
      : asked.status === 401 ? "New heroes are kept in this browser. Sign in at the table first to use the heroes on the server." : asked.code === "JOIN_REQUIRED" ? "New heroes are kept in this browser until you give the join code of your game." : asked.message;
  }
  async function refresh() {
    let here = heroes.filter(r => r.place === "browser"), there = [];
    if (keeps) { try { here = (await HeroShelf.all()).map(r => ({ ...r, key: "b:" + r.id, place: "browser" })); } catch (e) { console.error(e); keeps = false; } }
    asked = await HeroServer.list(); server = asked.ok && Array.isArray((asked.out || {}).heroes);
    if (server) there = asked.out.heroes.map(h => { const had = byKey("s:" + h.id), same = had && had.full && had.updatedAt === h.updatedAt;
      return { ...(same ? had : { full: false, sheet: { id: h.id, name: h.name, race: h.race, cls: h.cls, level: h.level }, picture: null }), key: "s:" + h.id, id: h.id, place: "server", updatedAt: h.updatedAt, row: h }; });
    const open = byKey(openKey); // what is being worked on stays as it was opened, so that a change made elsewhere is noticed when it is saved
    heroes = [...there.map(r => (open && open.key === r.key ? { ...open, row: r.row } : r)), ...here]; draw();
  }
  // the hero as the server has it at this moment: it may have been played since the list was drawn
  async function latest(r) {
    if (r.place !== "server") return r;
    openKey = ""; await refresh();
    const now = byKey(r.key); if (!now) throw new Error(server ? `${r.sheet.name} is no longer there.` : asked.message);
    return now;
  }
  // the whole hero: the server is asked for the sheet of one of its own
  async function full(r) {
    if (r.full !== false) return r;
    await BuilderLists.ready();
    const got = await HeroServer.file(r.id); if (!got.ok) throw new Error(got.message);
    const { sheet, picture } = HF().read(JSON.stringify(got.out));
    const whole = { ...r, full: true, sheet: { ...HeroShelf.tidy(sheet), id: r.id }, picture };
    heroes = heroes.map(h => (h.key === r.key ? whole : h)); state.sheets = [...state.sheets.filter(s => s.id !== r.id), { ...whole.sheet }];
    return whole;
  }
  const say = text => { $("#chMsg").textContent = text; };
  // One question of the page's own (ui-dialogs.js gives it the focus, Tab and Escape). answers: [[value, label, class]]. With a
  // field it answers what was typed. null: cancelled.
  function ask({ title, text = "", field, answers }) {
    const box = document.createElement("div"); box.id = "dashAsk";
    box.innerHTML = `<form class="tm-card"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ""}${field === undefined ? "" : `<label class="wz">Name<input id="askField" maxlength="40" autocomplete="off" value="${esc(field)}"></label>`}
      <div class="ask-row">${answers.map(([v, label, cls]) => `<button type="${field === undefined ? "button" : "submit"}" data-answer="${v}" class="${cls || ""}">${esc(label)}</button>`).join("")}<button type="button" id="askCancel">Cancel</button></div></form>`;
    document.body.appendChild(box);
    const input = box.querySelector("#askField"); if (input) { input.focus(); input.select(); }
    return new Promise(done => {
      const end = v => { box.remove(); done(v); };
      box.querySelector("form").onsubmit = e => { e.preventDefault(); if (input && input.value.trim()) end(input.value.trim()); };
      box.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.id === "askCancel") end(null); else if (field === undefined) end(b.dataset.answer); };
    });
  }

  // ---------- keeping a hero ----------
  const shelve = async r => { if (keeps) { await HeroShelf.put({ id: r.id, updatedAt: r.updatedAt, sheet: r.sheet, picture: r.picture }); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
    else heroes = [...heroes.filter(h => h.key !== "b:" + r.id), { ...r, key: "b:" + r.id, place: "browser", row: undefined }]; };
  const fileText = async r => JSON.stringify(await HeroShelf.file(r, DiabolicEngine));
  // A hero of its own on the server. Answers what the server says: { id, state }.
  async function toServer(r) { const got = await HeroServer.add(await fileText(r)); if (!got.ok) throw Object.assign(new Error(got.message), { status: got.status, code: got.code }); return got.out; }
  async function asNew(r) { const id = newId(); return toServer({ ...r, id, sheet: { ...r.sheet, id } }); }
  // Over the hero the server has. One that is in games is never changed without asking: the change goes there too, or the hero
  // becomes a new one. Throws when the person cancels: what is open stays open.
  async function over(old, r) {
    const games = (old.row.games || []).map(g => g.name), quiet = "Not saved yet. Press Save again when you are ready.";
    let how = "";
    if (games.length) {
      how = await ask({ title: `${r.sheet.name} is in ${list(games)}`, text: "Change it in the game too, or keep this as a new hero of its own? A game that is not open now is changed when it is opened.", answers: [["change", "Change it in the game too", "go"], ["new", "Save as a new hero"]] });
      if (!how) throw new Error(quiet);
    }
    if (how === "new") { await asNew(r); return `${r.sheet.name} is kept as a new hero. The one in the game stays as it is.`; }
    const got = await HeroServer.change(r.id, await fileText(r), old.updatedAt, how === "change");
    if (!got.ok && (got.code === "HERO_CHANGED" || got.code === "HERO_IN_GAMES" || got.code === "NO_HERO")) {
      const now = await ask({ title: "Save as a new hero?", text: got.message, answers: [["new", "Save as a new hero", "go"]] });
      if (!now) throw new Error(quiet);
      await asNew(r); return `${r.sheet.name} is kept as a new hero.`;
    }
    if (!got.ok) throw new Error(got.message);
    const { changed, later, left } = got.out;
    return [changed.length ? `Changed in ${list(changed)} too.` : "", later.length ? `It changes in ${list(later)} when ${AddTo.opened(later)}.` : "", left.length ? `It stays as it is in ${list(left)}: that needs the game's join code.` : ""].filter(Boolean).join(" ");
  }
  // What the builder and the editor save, a new picture and a new name: { id, updatedAt, sheet, picture }.
  async function keep(r) {
    const old = byKey(openKey) && byKey(openKey).id === r.id ? byKey(openKey) : null; let told = "";
    if (old && old.place === "server") told = await over(old, r);
    else if (old || !server) await shelve(r);
    else try { await toServer(r); } catch (e) { if (e.code === "MISSING_CONTENT") throw e; await shelve(r); told = "The server did not keep it (" + e.message + "). It is in this browser."; }
    openKey = ""; await refresh(); if (told) say(told);
  }
  // one change of a hero from the list
  async function edit(r, change) { const whole = await full(r); openKey = r.key; try { await keep({ id: r.id, updatedAt: new Date().toISOString(), sheet: whole.sheet, picture: whole.picture, ...change(whole) }); } finally { openKey = ""; } }

  // ---------- a hero file ----------
  let waiting = null; // { sheet, picture, chosen } of a file that is being looked at
  const lists = () => ({ catalogs: BuilderLists.catalogs(), engine: DiabolicEngine });
  // get: answers what SheetPdf.asHeroFile or SheetPdf.answer does
  async function look(get) {
    say("");
    try {
      await BuilderLists.ready();
      const chosen = await get(); waiting = null; $("#chFile").innerHTML = "";
      if (chosen.text.length > HF().MAX_BYTES) return say("A hero file may be 8 MB at most.");
      const { sheet, picture } = HF().read(chosen.text), missing = HF().missing(sheet, BuilderLists.catalogs()), kept = HF().without(sheet, missing);
      const shown = shelfSheet({ ...kept, id: /^[\w-]{6,40}$/.test(sheet.id) ? sheet.id : newId() }), notes = picture && !HeroShelf.pictureSrc(picture) ? ["Its picture could not be used, so it comes without one."] : [], lost = notes.length > 0;
      waiting = { sheet: shown, picture: lost ? null : picture, chosen };
      $("#chFile").innerHTML = HeroFileCard.html({ ...chosen, name: shown.name, cls: shown.cls, level: shown.level, missing, notes: [...HF().credits(shown), ...notes, ...chosen.notes] }, esc, "Add to your heroes");
      HeroFileCard.focus($("#chFile"));
    } catch (e) { waiting = null; $("#chFile").innerHTML = ""; say(e.code ? e.message : "The hero in this file cannot be used: " + e.message); }
  }
  // a button of the card; what is typed in its boxes counts, also when the hero is added straight away
  async function pressed(what) {
    if (what === "cancel" || !waiting) { waiting = null; $("#chFile").innerHTML = ""; return; }
    const said = HeroFileCard.said($("#chFile"));
    if (what !== "apply" || said) await look(async () => SheetPdf.answer(waiting.chosen, what === "apply" ? "save" : what, said, HF(), lists()));
    if (what === "apply" && waiting && !HeroFileCard.openSpots(waiting.chosen)) await bringIn();
  }
  async function bringIn() {
    const r = { id: waiting.sheet.id, updatedAt: new Date().toISOString(), sheet: waiting.sheet, picture: waiting.picture };
    try {
      let how = "new";
      if (server) how = (await toServer(r)).state; // the server makes a copy when it has a different hero of that id
      else {
        const mine = heroes.filter(h => h.place === "browser");
        if (mine.some(h => HeroShelf.same(h, r))) how = "same";
        else { if (mine.some(h => h.id === r.id)) { how = "copy"; r.id = newId(); r.sheet = { ...r.sheet, id: r.id }; } await shelve(r); }
      }
      waiting = null; $("#chFile").innerHTML = ""; await refresh();
      toast(how === "same" ? `${r.sheet.name} is already here.` : how === "copy" ? `${r.sheet.name} is here as a copy. The one that was here stays.` : `${r.sheet.name} is here.`, "good");
    } catch (e) { say((server ? "" : "The browser did not keep the hero: ") + e.message); }
  }

  // ---------- a picture: the middle square, small enough to travel ----------
  async function squared(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const side = Math.min(img.naturalWidth, img.naturalHeight), size = Math.min(512, side), c = document.createElement("canvas"); c.width = c.height = size;
      c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      return { type: "image/png", data: c.toDataURL("image/png").split(",")[1] };
    } finally { URL.revokeObjectURL(url); }
  }

  let picking = "";
  const DO = {
    open: async r => {
      const whole = await full(r); openKey = r.key;
      if (whole.sheet.build) return Builder.open(structuredClone({ ...whole.sheet, id: r.id }), { step: "review" });
      await BuilderLists.ready();
      HeroEditor.open({ ...whole.sheet, id: r.id }, async sheet => { openKey = r.key; await keep({ id: r.id, updatedAt: new Date().toISOString(), sheet: shelfSheet(sheet), picture: whole.picture }); toast(`${sheet.name} is saved.`, "good"); });
    },
    rename: async r => {
      const name = await ask({ title: `A new name for ${r.sheet.name}`, field: r.sheet.name, answers: [["ok", "Rename", "go"]] });
      if (name && name !== r.sheet.name) { await edit(r, h => ({ sheet: { ...h.sheet, name } })); toast(`The name is ${name} now.`, "good"); }
    },
    file: async r => {
      const whole = await full(r), f = await HeroShelf.file(whole, DiabolicEngine), warn = HeroFileCard.askFirst(HF().notToShare(f)); HeroShelf.download(HF().fileName(r.sheet.name), JSON.stringify(f));
      toast(`${r.sheet.name} is saved as a file. It holds the whole sheet, notes included.`, "good");
      if (warn) say(warn);
    },
    add: async r => {
      const done = await AddTo.open({ name: r.sheet.name, player: asked.out.player && !asked.out.dm ? undefined : (r.row && r.row.player) || HeroServer.player(), // a signed-in player adds a hero of their own
        note: "The whole sheet goes along, notes included.", onPick: async place => {
        if (r.place === "browser") { const got = await toServer(await full(r)); r = { ...r, id: got.id, place: "server", was: r }; } // a game takes heroes the server has
        const got = await HeroServer.place(r.id, place); if (!got.ok) throw new Error(got.message);
        return got.out.message;
      } });
      if (r.was && keeps) await HeroShelf.remove(r.was.id); else if (r.was) heroes = heroes.filter(h => h.key !== r.was.key);
      await refresh(); if (done) { say(done.said); toast("Done.", "good"); }
    },
    keep: async r => { await toServer(r); if (keeps) await HeroShelf.remove(r.id); else heroes = heroes.filter(h => h !== r); await refresh(); toast(`${r.sheet.name} is on the server now.`, "good"); },
    picture: r => { picking = r.key; $("#chPicture").click(); },
    copy: async r => { const c = HeroShelf.copyOf(await full(r), newId(), new Date().toISOString()); if (r.place === "server") await toServer(c); else await shelve(c); await refresh(); toast("Copied.", "good"); },
    remove: async r => {
      const sure = await ask({ title: `Delete ${r.sheet.name}?`, text: `It is deleted from ${r.place === "server" ? "this server's heroes" : "this browser"}. A hero in a game, in a campaign or in a file stays there.`, answers: [["yes", "Delete", "danger"]] });
      if (!sure) return;
      if (r.place === "server") { const got = await HeroServer.remove(r.id); if (!got.ok) throw new Error(got.message); }
      else if (keeps) await HeroShelf.remove(r.id); else heroes = heroes.filter(h => h !== r);
      await refresh(); $("#chNew").focus();
    },
  };
  function start() {
    $("#chNew").onclick = () => { say(""); openKey = ""; Builder.create(); };
    $("#chImport").onclick = () => $("#chPick").click();
    $("#chPick").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f && f.size > PdfForm.LIMITS.file) say("That file is too large."); else if (f) look(() => SheetPdf.asHeroFile(f, HF(), lists())); };
    $("#chPicture").onchange = async e => {
      const f = e.target.files[0], r = byKey(picking); e.target.value = ""; if (!f || !r) return;
      let made; try { made = await squared(f); } catch (x) { console.error(x); return say("That picture could not be used. Choose a PNG, JPG, WEBP or GIF."); }
      try { await edit(r, () => ({ picture: made })); toast("That is the picture now.", "good"); } catch (x) { console.error(x); say(x.message); }
    };
    $("#chFile").onclick = e => { const b = e.target.closest("[data-in]"); if (b) pressed(b.dataset.in); };
    $("#chCode").onsubmit = e => { e.preventDefault(); HeroServer.setCode($("#chCodeBox").value.trim().toUpperCase()); refresh().then(() => say(server ? "" : asked.message)); };
    HeroEditor.start();
    $("#characters").onclick = e => {
      const b = e.target.closest("[data-do]"), r = b && byKey(b.closest("[data-hero]").dataset.hero); if (!r) return;
      say(""); Promise.resolve(latest(r)).then(now => DO[b.dataset.do](now)).catch(x => { console.error(x); say(x.message || "That did not work. Try again."); });
    };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); }); // another tab, or the game, may have changed a hero
    refresh();
  }
  return { record, keep, refresh, start };
})();
Characters.start();
