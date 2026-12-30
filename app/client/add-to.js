// Diabolic VTT - "Add to a campaign or game" (docs/character-builder.md): the one question the builder pages (characters, monsters,
// maps) ask before something from "Your ..." goes to a table. It lists the games this browser may see and the campaigns made
// here, and hands back which one was chosen; the page does the adding. A built-in campaign is read-only and is not offered.
//   AddTo.open({ name, kinds: ["game", "campaign"], player, note, onPick })
//     name     what is being added ("Quill")
//     kinds    what it can go into (both when left out)
//     player   ask "Who plays it?", with this as the first answer (left out: not asked; "" asks with an empty box)
//     note     one more line for the person
//     onPick   async place => the line that says how it went; what it throws is shown, and the question stays open
//   A place: { kind: "game", id, name, running, authoring, code, player } or { kind: "campaign", id, ref, name }
//   AddTo.headers()  the keys this browser holds (the DM passphrase and the game keys), for the page's own requests
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AddTo = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // What is offered, from the server's answers. games: GET /api/games, or null when this browser may not see the list; then only
  // the game that is open now (GET /api/games/running). campaigns: GET /api/library/campaigns, or null.
  function places({ kinds = ["game", "campaign"], games, running, campaigns }) {
    const out = [];
    if (kinds.includes("game")) {
      if (games) for (const g of games.games || []) out.push({ kind: "game", id: g.id, name: g.name, running: g.id === games.running, authoring: g.mode === "authoring", campaign: (g.campaign || {}).title || "", code: g.joinCode || "" });
      else if (running) out.push({ kind: "game", id: running.id, name: running.name, running: true, authoring: running.mode === "authoring", campaign: running.title || "", code: "", asksCode: !!running.needsCode });
      out.sort((a, b) => (b.running - a.running) || (a.authoring - b.authoring)); // the open game first, Create sessions last
    }
    if (kinds.includes("campaign")) for (const c of campaigns || []) if (c.kind === "custom") out.push({ kind: "campaign", id: c.id, ref: c.ref, name: c.title });
    return out;
  }
  // the small line under a place
  const about = p => p.kind === "campaign" ? "Your campaign. New games of it will have it."
    : (p.authoring ? "Create session" : "Game") + (p.campaign && p.campaign !== p.name ? " of " + p.campaign : "") + (p.running ? ". Open now." : ". Not open now: it goes in when the game is opened.");
  const opened = names => (names.length > 1 ? "they are opened" : "it is opened"); // what waits for one closed game, or for several
  const pure = { places, about, opened };
  if (typeof document === "undefined") return pure;

  const stored = (box, key) => { try { return box().getItem(key) || ""; } catch { return ""; } };
  const local = key => stored(() => localStorage, key), session = key => stored(() => sessionStorage, key);
  function headers() {
    let keys = {}; try { keys = JSON.parse(local("dvtt-game-keys") || "{}") || {}; } catch {}
    const pass = session("dvtt-dm-key"), all = Object.values(keys).filter(k => typeof k === "string" && k).slice(-10);
    return { ...(pass ? { "x-dm-key": pass } : {}), ...(all.length ? { "x-game-key": all.join(",") } : {}) };
  }
  const read = async path => { try { const r = await fetch(path, { cache: "no-store", headers: headers() }); return r.ok ? await r.json() : null; } catch { return null; } };

  async function open({ name, kinds = ["game", "campaign"], player, note = "", onPick }) {
    const old = document.getElementById("addTo"); if (old) old.remove();
    const [games, running, campaigns] = await Promise.all([read("/api/games"), read("/api/games/running"), kinds.includes("campaign") ? read("/api/library/campaigns") : null]);
    const list = places({ kinds, games, running, campaigns }), code = list.some(p => p.asksCode);
    const box = document.createElement("div"); box.id = "addTo";
    const row = (p, i) => `<li><button type="button" class="ghost" data-place="${i}"><b>${esc(p.name)}</b><small>${esc(about(p))}</small></button></li>`;
    const part = (kind, title) => { const rows = list.map((p, i) => p.kind === kind ? row(p, i) : "").join(""); return rows ? `<h3>${title}</h3><ul>${rows}</ul>` : ""; };
    box.innerHTML = `<div class="tm-card"><h2>Add ${esc(name)} to a ${kinds.includes("campaign") ? "campaign or game" : "game"}</h2>
      ${note ? `<p class="hint">${esc(note)}</p>` : ""}
      ${player === undefined ? "" : `<label class="wz">Who plays it?<input id="addToPlayer" maxlength="30" autocomplete="off" placeholder="The player's name" value="${esc(player)}"></label>`}
      ${code ? `<label class="wz">The game's join code<input id="addToCode" maxlength="8" autocomplete="off" autocapitalize="characters" value="${esc(session("dvtt-join-code"))}"></label>` : ""}
      ${part("game", "Games")}${part("campaign", "Your campaigns")}
      ${list.length ? "" : `<p>There is no game${kinds.includes("campaign") ? " or campaign of your own" : ""} yet. Start one from the DM dashboard first.</p>`}
      ${games || !list.length ? "" : `<p class="hint">Only the game that is open now is shown. A DM who opens the DM dashboard in this tab first sees the others too.</p>`}
      <p id="addToMsg" role="alert"></p><div class="ask-row"><button type="button" id="addToCancel">Cancel</button></div></div>`;
    document.body.appendChild(box);
    const msg = box.querySelector("#addToMsg"), val = q => { const e = box.querySelector(q); return e ? e.value.trim() : ""; };
    return new Promise(done => {
      const close = v => { box.remove(); done(v); };
      box.querySelector("#addToCancel").onclick = () => close(null);
      box.onclick = async e => {
        const b = e.target.closest("[data-place]"); if (!b) return;
        const p = { ...list[Number(b.dataset.place)] };
        if (p.kind === "game" && player !== undefined) { p.player = val("#addToPlayer"); if (!p.player) { msg.textContent = "Say who plays it first."; box.querySelector("#addToPlayer").focus(); return; } }
        if (p.asksCode) p.code = val("#addToCode").toUpperCase();
        const all = [...box.querySelectorAll("button")]; all.forEach(x => { x.disabled = true; }); msg.textContent = "Adding...";
        try { const said = await onPick(p); close({ place: p, said: said || "" }); }
        catch (x) { all.forEach(y => { y.disabled = false; }); msg.textContent = x && x.message || "That did not work. Try again."; b.focus(); }
      };
    });
  }
  return { ...pure, headers, open };
});
