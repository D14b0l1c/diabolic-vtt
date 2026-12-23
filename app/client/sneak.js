// Diabolic VTT - heroes out of sight (server.js "sneaking between players"; engine/sneak.js).
// The server decides who is sent what. This file only draws it: a hero that hides or is invisible is faded with a badge on
// its own player's screen and the DM's (state.sneak.tokens), the hider is reminded what gives them away (state.sneak.note),
// and an invisible hero another player has only located is a faint ring, "someone is here" (a token of kind "sensed").
const Sneak = (() => {
  function badge(el, t) {
    if (t.kind === "sensed") { el.classList.add("sensed"); el.title = "Someone is here"; return; }
    const word = ((state.sneak || {}).tokens || {})[t.id];
    if (!word) return;
    el.classList.add("cloaked");
    const b = document.createElement("div"); b.className = "conds cloak"; b.textContent = word; el.appendChild(b);
  }
  function note() {
    const pick = $("#fightPick"); if (!pick) return;
    let el = $("#sneakNote");
    const text = !isDM() && (state.sneak || {}).note || "";
    if (!el) { el = document.createElement("p"); el.id = "sneakNote"; el.className = "sneak-note"; el.setAttribute("role", "status"); pick.before(el); }
    el.hidden = !text; el.textContent = text;
  }
  const before = renderInit;
  renderInit = function () { before(); note(); };
  return { badge, note };
})();
