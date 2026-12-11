"use strict";
// Diabolic VTT - the DM's counterplay box in the Story tab for the room on screen (engine/lair-counterplay.js on the server):
// the lair's steps as tick boxes with "n of m", a step locked until the ones before it are done, a round step that holds
// for this round of the fight only, and once complete what it does in the campaign's own words (the DM applies it; nothing
// is applied here). Nothing of it is ever sent to a player. html() is pure (tested); render() and the clicks are the page's.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CounterplayPanel = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const e = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function html(v) {
    if (!v) return "";
    return `<div class="counterplay${v.complete ? " complete" : ""}"><b>${e(v.title)}</b> <small>DM only</small> · <span class="cp-count">${e(v.count)} of ${e(v.of)} ${e(v.noun)}</span>
      <ul>${v.steps.map(s => `<li><label${s.locked ? ` title="Complete the steps before it first"` : ""}><input type="checkbox" data-cp="${e(s.id)}" ${s.done ? "checked" : ""} ${s.locked ? "disabled" : ""}> ${e(s.label)}${s.round ? " <small>(this round only)</small>" : ""}</label></li>`).join("")}</ul>
      ${v.complete ? `<p class="cp-done">✔ Complete.${v.done ? " " + e(v.done) : ""} <small>Apply it yourself; the game changes nothing.</small></p>` : ""}
      <button class="mini" data-cp-reset>Reset counterplay</button></div>`;
  }
  function render(box, v, map) {
    if (!box) return;
    if (box.contains(document.activeElement) && document.activeElement.matches("input")) document.activeElement.blur();
    box.hidden = !v; box.dataset.map = map || ""; box.innerHTML = html(v);
  }
  if (typeof document === "object" && typeof send === "function") document.addEventListener("click", ev => {
    const box = ev.target.closest && ev.target.closest("#counterplay"); if (!box || !isDM()) return;
    if (ev.target.matches("[data-cp]")) { ev.preventDefault(); return (typeof sendTold === "function" ? sendTold : send)({ type: "counterplay", map: box.dataset.map, step: ev.target.dataset.cp, on: !ev.target.hasAttribute("checked") }); }
    if (ev.target.matches("[data-cp-reset]") && confirm("Start this lair's counterplay over? Every tick is cleared.")) send({ type: "counterplayReset", map: box.dataset.map });
  });
  return Object.freeze({ html, render });
});
