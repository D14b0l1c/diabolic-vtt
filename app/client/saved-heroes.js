// Diabolic VTT - "Load a saved hero" (docs/saved-heroes.md): the heroes this server has saved, with their token pictures. A
// player gets the heroes saved under its name (and, when asked, everybody's) from My hero; the DM loads any of them for any
// player from the Characters heading, and can remove one. The server decides what each screen is offered.
(function () {
  const api = {};
  // one row of the list: the picture, the name, class and level, and whose it is
  api.row = (h, dm, esc) => {
    const letter = esc((String(h.name).match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase());
    const pic = h.picture ? `<img class="mh-pic" src="${esc(typeof ContentKey === "object" ? ContentKey.src(h.picture) : h.picture)}" alt="">` : `<span class="mh-pic mh-letter">${letter}</span>`;
    const about = `${h.cls || "Hero"}${/\d/.test(h.cls || "") ? "" : ` · Level ${h.level}`}`;
    const whose = dm || !h.mine ? `Player: ${h.player || "nobody"}` : "Yours";
    return `<div class="sh-row"><button type="button" data-load="${esc(h.id)}"${h.inGame && (dm || h.mine) ? " disabled" : ""}>${pic}<span><b>${esc(h.name)}</b><small>${esc(about)}</small><small>${esc(whose)}${h.game ? " · " + esc(h.game) : ""}${h.inGame ? " · In this game" : ""}</small></span></button>${
      dm ? `<button type="button" class="danger" data-remove="${esc(h.id)}" aria-label="Remove ${esc(h.name)} from the saved heroes">Remove</button>` : ""}</div>`;
  };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }

  function open() {
    if (document.getElementById("savedHeroes")) return;
    const dm = isDM(), box = document.createElement("div"); box.id = "savedHeroes";
    const known = dm ? SheetRoles.players(users, state.sheets) : [];
    box.innerHTML = `<div class="tm-card"><h2>Load a saved hero</h2>
      ${dm ? `<label class="wz">For which player?<select id="shPlayer"><option value="">The player it was saved for</option>${known.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join("")}</select></label>
      <input id="shPlayerName" maxlength="30" autocomplete="off" aria-label="Another player's name" placeholder="or type another player's name">`
        : `<label id="shAllRow"><input type="checkbox" id="shAll"> Show all on this table</label>`}
      <div class="mh-pick" id="shList"><p class="hint">Looking...</p></div>
      <p class="hint" id="shError" role="alert"></p>
      <p class="hint">A hero is saved by itself, with its picture, while it is played. It comes back rested: full health and every spell slot. The party's coins and things stay with the party.</p>
      <div class="tm-row"><span></span><button type="button" id="shClose" class="ghost">Close</button></div></div>`;
    document.body.appendChild(box);
    const list = box.querySelector("#shList"), error = box.querySelector("#shError");
    let heroes = [];
    const fill = async () => {
      const all = box.querySelector("#shAll");
      const r = await fetch("/api/saved-heroes" + (all && all.checked ? "?all=1" : ""), { cache: "no-store", headers: { "x-connection": connection } });
      if (!r.ok) { list.innerHTML = ""; error.textContent = await refusalText(r); return; }
      const data = await r.json(); heroes = data.heroes;
      if (all) box.querySelector("#shAllRow").hidden = !data.everybody;
      list.innerHTML = heroes.map(h => api.row(h, dm, esc)).join("")
        || `<p class="hint">${dm ? "No hero has been saved yet." : all && all.checked ? "No hero has been saved on this table yet." : "No hero is saved under your name yet. Tick Show all on this table to look at the others."}</p>`;
    };
    const load = async (h, button) => {
      const owner = dm ? box.querySelector("#shPlayerName").value.trim() || box.querySelector("#shPlayer").value : "";
      button.disabled = true;
      const r = await send({ type: "heroLoad", id: h.id, ...(owner ? { owner } : {}) });
      if (!r.ok) { button.disabled = false; error.textContent = await refusalText(r); return; }
      const out = r.status === 200 ? await r.json() : {};
      if (!out.id) { button.disabled = false; error.textContent = out.message || "That hero could not be loaded."; return; }
      box.remove(); toast(out.message || `${h.name} is in the game.`, "good");
      if (dm) return;
      // the server's update may still be on its way: the hero is played as soon as it is here
      for (let i = 0; i < 50 && !state.sheets.some(s => s.id === out.id); i++) await new Promise(done => setTimeout(done, 100));
      switchHero(out.id);
    };
    box.onchange = e => { if (e.target.id === "shAll") fill(); };
    box.onclick = async e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "shClose") return box.remove();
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
