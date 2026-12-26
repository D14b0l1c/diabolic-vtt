// Diabolic VTT - "Who do you want to heal?": a heal pressed on the character sheet, under My hero or on a hero's token card.
// The server says who can be healed and does the heal (server.js sheetHeal), the same way the hero's map card does it: the
// healing dice are rolled, never an attack roll, and the hit points are added. This file only asks and shows the answer.
const HealAsk = (() => {
  const node = typeof module === "object" && module && module.exports;
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // a row of the sheet's attack list that heals (client/standard-sheet.js rowKind)
  const heals = row => typeof StandardSheet === "object" && StandardSheet.rowKind(row) === "heal";
  // the question: one big button for each hero, the hero itself first; one that cannot be healed now says why
  function html(ask, said) {
    return `<div class="tm-card"><h2>${h(ask.text)}</h2><p class="hint">${h(ask.name)}${ask.cost ? " · " + h(ask.cost) : ""}</p>` +
      (said ? `<p class="fc-said" role="status">${h(said)}</p>` : "") +
      ask.options.map(o => `<button type="button" class="mh-big${o.off ? "" : " go"}" data-heal="${h(o.targetId)}"${o.off ? " disabled" : ""}><b>${h(o.label)}</b><small>${h(o.sub || "")}</small></button>`).join("") +
      `<button type="button" id="healCancel">Cancel</button></div>`;
  }
  const api = { heals, html };
  if (node) { module.exports = api; return api; }

  // ---------- on the page ----------
  async function ask(action) {
    try {
      const r = await send({ ...action, connection });
      if (!r.ok) return { message: (await refusalText(r)).trim() || "That could not be done." };
      return r.status === 200 ? await r.json() : {};
    } catch { return { message: "Connection failed. Try again." }; }
  }
  const close = () => { const el = document.getElementById("healAsk"); if (el) el.remove(); };
  // what: { row } (a row of the sheet's attack list) or { spell, way } (a healing spell of the Spells block)
  async function open(s, what) {
    close();
    const base = { type: "sheetHeal", id: s.id, ...what }, reply = await ask(base);
    if (!reply.heal) { if (reply.message) toast(reply.message, "bad"); return; }
    close();
    const box = document.createElement("div"); box.id = "healAsk";
    box.innerHTML = html(reply.heal, "");
    document.body.appendChild(box);
    box.addEventListener("click", async e => {
      if (e.target === box || e.target.id === "healCancel") return close();
      const b = e.target.closest("button[data-heal]"); if (!b || b.disabled) return;
      for (const x of box.querySelectorAll("button[data-heal]")) x.disabled = true; // one press, one heal
      const done = await ask({ ...base, targetId: b.dataset.heal });
      close();
      if (done.message) toast(done.message, done.healed ? "good" : "bad");
    });
  }
  return { ...api, open, close };
})();
