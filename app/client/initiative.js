// Diabolic VTT - initiative tracker (one per room), shown as a strip across the top of the map
function renderInit() {
  const bar = $("#initBar"), it = (state.init || {})[viewMap()];
  if (!it || !it.order.length) { bar.hidden = true; return; }
  if (bar.contains(document.activeElement)) return; // DM is typing a value
  bar.hidden = false;
  const dm = isDM();
  bar.innerHTML = `<span class="rnd">Round ${it.round}</span>` + it.order.map((o, i) => {
    const t = state.tokens.find(t => t.id === o.tokenId);
    const img = t && !o.hidden || dm ? (t ? `<img src="${esc(t.url)}">` : "") : `<span class="unk">?</span>`;
    return `<div class="ini ${i === it.turn ? "now" : ""} ${o.hidden ? "hid" : ""}" data-tok="${esc(o.tokenId || "")}">
      ${img}<span class="nm">${esc(o.name)}</span>
      ${dm ? `<input type="number" data-id="${o.id}" value="${o.value}"><button class="x" data-rm="${o.id}" title="Remove">✕</button>`
           : o.value !== undefined ? `<b>${o.value}</b>` : ""}
    </div>`;
  }).join("") + (dm ? `<span class="ctl"><button data-a="initPrev">◀</button><button data-a="initNext" class="next">Next turn ▶</button><button data-a="initEnd">End</button></span>` : "");
}
$("#initBar").addEventListener("click", e => {
  const a = e.target.dataset.a, rm = e.target.dataset.rm;
  if (a === "initEnd" && !confirm("End combat in this room?")) return;
  if (a) return send({ type: a, map: viewMap() });
  if (rm) return send({ type: "initRemove", map: viewMap(), id: rm });
  const card = e.target.closest(".ini");
  if (card && card.dataset.tok && e.target.tagName !== "INPUT") { sel = card.dataset.tok; renderTokens(); }
});
$("#initBar").addEventListener("change", e => { if (e.target.dataset.id) send({ type: "initSet", map: viewMap(), id: e.target.dataset.id, value: Number(e.target.value) }); });
$("#initRoll").onclick = () => {
  const n = state.tokens.filter(t => t.map === viewMap()).length;
  if (!n) return alertLog("Place some tokens in this room first.");
  if ((state.init || {})[viewMap()] && !confirm("Re-roll initiative for everyone in this room?")) return;
  send({ type: "initRoll", map: viewMap() });
};
