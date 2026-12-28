// Diabolic VTT - the Character Builder page (docs/character-builder.md): make, keep, copy, save as a file and bring in heroes
// with no game running. The guided builder is the table's own (builder.js); this file is the list around it.
"use strict";
const Characters = (() => {
  const esc = BuilderCore.esc, HF = () => DiabolicEngine.heroFile;
  let heroes = [], keeps = true; // keeps: this browser lets the page keep things
  const record = id => heroes.find(h => h.id === id) || null;
  const letter = name => esc((String(name).match(/[\p{L}\p{N}]/u) || ["?"])[0].toUpperCase());
  const picture = (r, cls) => { const src = r && HeroShelf.pictureSrc(r.picture); return src ? `<img class="${cls}" src="${esc(src)}" alt="">` : r ? `<span class="${cls} mh-letter">${letter(r.sheet.name)}</span>` : ""; };
  heroPic = (s, cls) => picture(record(s.id), cls);

  function row(r) {
    const s = r.sheet, name = esc(s.name), id = esc(r.id);
    return `<li class="ch-row" data-hero="${id}">${picture(r, "mh-pic")}<div class="ch-who"><b>${name}</b><small>${esc([s.race, s.cls || "Hero"].filter(Boolean).join(" · "))}${/\d/.test(s.cls || "") ? "" : " · Level " + esc(s.level)}</small></div>
      <div class="ch-do"><button type="button" class="go" data-do="open" aria-label="Open ${name}">Open</button><button type="button" class="ghost" data-do="file" aria-label="Save ${name} as a file">Save as file</button>
      <button type="button" class="ghost" data-do="picture" aria-label="Choose a picture for ${name}">Picture</button><button type="button" class="ghost" data-do="copy" aria-label="Copy ${name}">Copy</button><button type="button" class="danger" data-do="remove" aria-label="Delete ${name}">Delete</button></div></li>`;
  }
  function draw() {
    state.sheets = heroes.map(r => ({ ...r.sheet, id: r.id }));
    $("#chList").innerHTML = heroes.map(row).join("");
    $("#chNone").hidden = heroes.length > 0;
    $("#chKeep").textContent = keeps ? "Your heroes stay in this browser on this device. Save each one as a file too: clearing the browser's data deletes them."
      : "This browser does not let the page keep heroes. Save your hero as a file before you close this page.";
    $("#chKeep").classList.toggle("bad", !keeps);
  }
  async function refresh() { if (keeps) { try { heroes = await HeroShelf.all(); } catch (e) { console.error(e); keeps = false; } } draw(); }
  async function keep(r) {
    if (keeps) { await HeroShelf.put(r); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
    else heroes = [...heroes.filter(h => h.id !== r.id), r];
    await refresh();
  }
  const say = text => { $("#chMsg").textContent = text; };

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
    const r = { id: waiting.sheet.id, updatedAt: new Date().toISOString(), sheet: waiting.sheet, picture: waiting.picture }, old = record(r.id);
    waiting = null; $("#chFile").innerHTML = "";
    if (heroes.some(h => HeroShelf.same(h, r))) return toast(`${r.sheet.name} is already here.`, "good");
    if (old) { r.id = newId(); r.sheet = { ...r.sheet, id: r.id }; }
    try { await keep(r); toast(old ? `${r.sheet.name} is here as a copy. The one that was here stays.` : `${r.sheet.name} is here.`, "good"); }
    catch (e) { say("The browser did not keep the hero: " + e.message); }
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
    open: r => Builder.open(structuredClone({ ...r.sheet, id: r.id }), { step: r.sheet.build ? "review" : "race" }),
    file: async r => {
      const f = await HeroShelf.file(r, DiabolicEngine), ask = HeroFileCard.askFirst(HF().notToShare(f)); HeroShelf.download(HF().fileName(r.sheet.name), JSON.stringify(f));
      toast(`${r.sheet.name} is saved as a file. It holds the whole sheet, notes included.`, "good");
      if (ask) say(ask);
    },
    picture: r => { picking = r.id; $("#chPicture").click(); },
    copy: async r => { await keep(HeroShelf.copyOf(r, newId(), new Date().toISOString())); toast("Copied.", "good"); },
    remove: async r => { if (!confirm(`Delete ${r.sheet.name} from this browser? A hero in a game or in a file stays.`)) return; if (keeps) await HeroShelf.remove(r.id); else heroes = heroes.filter(h => h !== r); await refresh(); $("#chNew").focus(); },
  };
  function start() {
    $("#chNew").onclick = () => { say(""); Builder.create(); };
    $("#chImport").onclick = () => $("#chPick").click();
    $("#chPick").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f && f.size > PdfForm.LIMITS.file) say("That file is too large."); else if (f) look(() => SheetPdf.asHeroFile(f, HF(), lists())); };
    $("#chPicture").onchange = async e => {
      const f = e.target.files[0], r = record(picking); e.target.value = ""; if (!f || !r) return;
      try { await keep({ ...r, updatedAt: new Date().toISOString(), picture: await squared(f) }); toast("That is the picture now.", "good"); } catch (x) { console.error(x); say("That picture could not be used. Choose a PNG, JPG, WEBP or GIF."); }
    };
    $("#chFile").onclick = e => { const b = e.target.closest("[data-in]"); if (b) pressed(b.dataset.in); };
    $("#chList").onclick = e => {
      const b = e.target.closest("[data-do]"), r = b && record(b.closest("[data-hero]").dataset.hero); if (!r) return;
      say(""); Promise.resolve(DO[b.dataset.do](r)).catch(x => { console.error(x); say("That did not work: " + x.message); });
    };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); }); // another tab may have changed the shelf
    refresh();
  }
  return { record, keep, refresh, start };
})();
Characters.start();
