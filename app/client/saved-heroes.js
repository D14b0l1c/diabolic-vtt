// Diabolic VTT - "Load a saved hero" (docs/saved-heroes.md): the heroes this server has saved, with their token pictures. A
// player gets the heroes saved under its name (and, when asked, everybody's) from My hero; the DM loads any of them for any
// player from the Characters heading, and can remove one. The server decides what each screen is offered. A hero can also be
// saved as a file and a hero file from another server taken in (docs/hero-files.md).
(function () {
  const api = {};
  // one row of the list: the picture, the name, class and level, and whose it is
  api.row = (h, dm, esc) => {
    const letter = esc((String(h.name).match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase());
    const pic = h.picture ? `<img class="mh-pic" src="${esc(typeof ContentKey === "object" ? ContentKey.src(h.picture) : h.picture)}" alt="">` : `<span class="mh-pic mh-letter">${letter}</span>`;
    const about = `${h.cls || "Hero"}${/\d/.test(h.cls || "") ? "" : ` · Level ${h.level}`}`;
    const whose = h.imported ? `From a hero file${h.player ? " · " + h.player : ""}` : `Last played by ${h.player || "nobody"}`;
    return `<div class="sh-row"><button type="button" data-load="${esc(h.id)}"${h.inGame && dm ? " disabled" : ""}>${pic}<span><b>${esc(h.name)}</b><small>${esc(about)}</small><small>${esc(whose)}${h.game ? " · " + esc(h.game) : ""}${h.inGame ? " · In this game" : ""}</small></span></button><button type="button" class="ghost" data-file="${esc(h.id)}" aria-label="Save ${esc(h.name)} as a file">Save as file</button>${
      dm ? `<button type="button" class="danger" data-remove="${esc(h.id)}" aria-label="Remove ${esc(h.name)} from the saved heroes">Remove</button>` : ""}</div>`;
  };
  // the heroes made on the Character Builder page, to bring into this game
  api.shelf = (heroes, esc) => heroes.length ? `<details class="sh-file"><summary>From the Character Builder (${heroes.length})</summary><div class="mh-pick">${
    heroes.map(r => `<button type="button" class="ghost" data-shelf="${esc(r.id)}"><b>${esc(r.sheet.name)}</b> <small>${esc(r.sheet.cls || "Hero")}</small></button>`).join("")}</div></details>` : "";
  // the ready-made heroes the campaign brings: whoever taps one gets a hero of their own
  api.ready = (heroes, esc) => (heroes || []).length ? `<h3>Ready-made heroes of this campaign</h3>${
    heroes.map(h => `<div class="sh-row"><button type="button" data-ready="${esc(h.file)}"><span class="mh-pic mh-letter">${esc((String(h.name).match(/[\p{L}\p{N}]/u) || ["?"])[0].toUpperCase())}</span><span><b>${esc(h.name)}</b><small>${esc(h.cls || "Hero")}${/\d/.test(h.cls || "") ? "" : " · Level " + esc(h.level)}</small></span></button></div>`).join("")}<h3>Saved heroes</h3>` : "";
  if (typeof module === "object" && module.exports) { module.exports = api; return; }

  function open() {
    if (document.getElementById("savedHeroes")) return;
    const dm = isDM(), box = document.createElement("div"); box.id = "savedHeroes";
    const known = dm ? SheetRoles.players(users, state.sheets) : [];
    box.innerHTML = `<div class="tm-card"><h2>Load a saved hero</h2>
      ${dm ? `<label class="wz">For which player?<select id="shPlayer"><option value="">The player it was saved for</option>${known.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join("")}</select></label>
      <input id="shPlayerName" maxlength="30" autocomplete="off" aria-label="Another player's name" placeholder="or type another player's name">`
        : `<p class="hint">Tap your hero.</p>`}
      <div class="mh-pick" id="shList"><p class="hint">Looking...</p></div>
      <p class="hint" id="shError" role="alert"></p>
      <div id="shFile" role="status"></div>
      <div id="shShelf"></div>
      <button type="button" class="ghost" id="shImport">Bring in a hero file or sheet PDF</button><input type="file" id="shPick" accept=".json,application/json,.pdf,application/pdf" aria-label="Hero file" hidden>
      <p class="hint">A hero is saved by itself, with its picture, while it is played. It comes back rested: full health and every spell slot. The party's coins and things stay with the party.</p>
      <div class="tm-row"><span></span><button type="button" id="shClose" class="ghost">Close</button></div></div>`;
    document.body.appendChild(box);
    const list = box.querySelector("#shList"), error = box.querySelector("#shError");
    let heroes = [], fileText = "", missing = false, chosen = null; // chosen: the file being looked at, as sheet-pdf.js answers it
    const fill = async () => {
      const r = await fetch("/api/saved-heroes", { cache: "no-store", headers: { "x-connection": connection } });
      if (!r.ok) { list.innerHTML = ""; error.textContent = await refusalText(r); return; }
      const data = await r.json(); heroes = data.heroes;
      list.innerHTML = api.ready(data.ready, esc) + (heroes.map(h => api.row(h, dm, esc)).join("")
        || `<p class="hint">No hero has been saved yet.</p>`);
    };
    const load = async (h, button) => {
      const owner = dm ? box.querySelector("#shPlayerName").value.trim() || box.querySelector("#shPlayer").value : "";
      button.disabled = true;
      const r = await send({ type: "heroLoad", ...(h.file ? { ready: h.file } : { id: h.id }), ...(owner ? { owner } : {}) });
      if (!r.ok) { button.disabled = false; error.textContent = await refusalText(r); return; }
      const out = r.status === 200 ? await r.json() : {};
      if (!out.id) { button.disabled = false; error.textContent = out.message || "That hero could not be loaded."; return; }
      box.remove(); toast(out.message || `${h.name} is in the game.`, "good");
      if (dm) return;
      // the server's update may still be on its way: the hero is played as soon as it is here
      for (let i = 0; i < 50 && !state.sheets.some(s => s.id === out.id); i++) await new Promise(done => setTimeout(done, 100));
      switchHero(out.id);
    };
    const card = box.querySelector("#shFile"), pick = box.querySelector("#shPick");
    const post = query => fetch("/api/saved-heroes/import?" + query, { method: "POST", headers: { "x-connection": connection, "Content-Type": "application/json" }, body: fileText });
    const forget = () => { fileText = ""; chosen = null; card.innerHTML = ""; };
    // the lists of this game, in which a sheet's spells and weapons are found
    const lists = async () => ({ catalogs: (await Builder.load()).ctx.catalogs, engine: DiabolicEngine });
    // what a file holds, or a hero of the Character Builder: checked by the server first, and shown
    const look = async text => {
      error.textContent = "";
      try {
        const next = await text(); forget(); chosen = next; fileText = chosen.text;
        if (fileText.length > 8e6) { forget(); error.textContent = "A hero file may be 8 MB at most."; return; }
        const r = await post("step=check");
        if (!r.ok) { const said = await refusalText(r); forget(); error.textContent = said; return; }
        const said = await r.json(), f = { ...chosen, ...said, notes: [...said.notes, ...(chosen.notes || [])] }; missing = f.missing.length > 0;
        card.innerHTML = HeroFileCard.html(f, esc, "Add to the saved heroes"); HeroFileCard.focus(card);
      } catch (e) { forget(); error.textContent = e instanceof PdfForm.PdfError ? e.message : "The hero could not be read. Try again."; }
    };
    pick.onchange = () => { const file = pick.files[0]; pick.value = ""; if (file) look(async () => SheetPdf.asHeroFile(file, DiabolicEngine.heroFile, await lists())); };
    // the heroes made on the Character Builder page in this browser (hero-shelf.js)
    let shelf = [];
    HeroShelf.all().then(all => { shelf = all; box.querySelector("#shShelf").innerHTML = api.shelf(all, esc); }).catch(() => {}); // a browser that keeps nothing has none
    const bringIn = async button => {
      button.disabled = true;
      try {
        const r = await post("step=apply" + (missing ? "&without=1" : ""));
        if (!r.ok) { button.disabled = false; error.textContent = await refusalText(r); return; }
        const out = await r.json(); forget();
        toast(out.state === "same" ? `${out.name} is already in the saved heroes.` : out.state === "copy" ? `${out.name} is in the list as a copy. The one that was here stays.` : `${out.name} is in the list. Tap it to play.`, "good");
        fill();
      } catch { button.disabled = false; error.textContent = "Could not save it. Check the connection and try again."; }
    };
    const saveFile = async h => {
      const r = await fetch(`/api/saved-heroes/${encodeURIComponent(h.id)}/file`, { cache: "no-store", headers: { "x-connection": connection } });
      if (!r.ok) { error.textContent = await refusalText(r); return; }
      const file = await r.blob(), url = URL.createObjectURL(file), a = document.createElement("a");
      a.href = url; a.download = (/filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "") || [])[1] || "Hero.hero.json";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast(`${h.name} is saved as a file. It holds the whole sheet, notes included.`, "good");
      error.textContent = HeroFileCard.askFirst(DiabolicEngine.heroFile.notToShare(JSON.parse(await file.text())));
    };
    box.onclick = async e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "shClose") return box.remove();
      if (b.id === "shImport") return pick.click();
      if (b.dataset.in) {
        const what = b.dataset.in, said = HeroFileCard.said(card); error.textContent = "";
        if (what === "cancel" || !chosen) return forget();
        // what is typed in the boxes counts, also when the hero is added straight away
        if (what !== "apply" || said) await look(async () => SheetPdf.answer(chosen, what === "apply" ? "save" : what, said, DiabolicEngine.heroFile, await lists()));
        return what === "apply" && chosen && !HeroFileCard.openSpots(chosen) ? bringIn(card.querySelector('[data-in="apply"]')) : undefined;
      }
      if (b.dataset.ready) { error.textContent = ""; return load({ file: b.dataset.ready, name: b.querySelector("b").textContent }, b); }
      const made = b.dataset.shelf && shelf.find(x => x.id === b.dataset.shelf);
      if (made) return look(async () => ({ text: JSON.stringify(await HeroShelf.file(made, DiabolicEngine)) }));
      const wanted = b.dataset.file && heroes.find(x => x.id === b.dataset.file);
      if (wanted) { error.textContent = ""; return saveFile(wanted).catch(() => { error.textContent = "The file could not be made. Try again."; }); }
      const h = heroes.find(x => x.id === (b.dataset.load || b.dataset.remove)); if (!h) return;
      error.textContent = "";
      if (b.dataset.load) return load(h, b);
      if (!confirm(`Remove ${h.name} from the saved heroes? Heroes already in a game stay there. It is saved again only if it is changed in a game.`)) return;
      const r = await send({ type: "heroRemove", id: h.id });
      if (!r.ok) error.textContent = await refusalText(r);
      fill();
    };
    fill();
  }
  $("#myHero").addEventListener("click", e => { if (e.target.closest('[data-a="load"]')) open(); });
  $("#loadHero").onclick = () => { if (isDM()) open(); };
})();
