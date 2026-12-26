// Diabolic VTT - a player's quick actions on the token card of a hero of their own: one row of the hero's ready attacks and
// "Roll a check". Each posts the roll the hero sheet's own button posts (sheetRoll in sheet.js), so it reads the same in the
// chat. Only on a player's screen and only for a hero the player owns, or that hero's companion: the DM's card, and the card
// of somebody else's hero, are left as they are.
const TokenQuickActions = (() => {
  // a whole sheet (not the part the players are sent of the DM's own characters) that is this player's to roll for
  const mine = sh => !isDM() && !!sh && !sh.limited && Array.isArray(sh.attacks) && mySheet(SheetRoles.isHero(sh) ? sh : SheetRoles.companionHero(sh, state.sheets));
  // an attack row with something to roll: a name or damage dice, as the hero panel counts them
  const ready = sh => sh.attacks.map((a, i) => [a, i]).filter(([a]) => a && (a.name || a.dmg));
  function attackButtons(sh) {
    return ready(sh).map(([a, i]) => {
      const info = HeroCues.attackInfo(a), name = esc(a.name || "Attack");
      // a row that heals: one Heal button, which asks who to heal
      if (typeof healKey === "function" && healKey(sh, "dmg:" + i) !== null) return `<button class="mini" data-q="dmg:${i}" title="Pick who to heal">Heal: ${esc(String(a.name || "Heal").replace(/\s*\(heals?\b[^)]*\)\s*$/i, ""))}</button>`;
      // a spell with a saving throw has no attack roll: its damage button alone, as on the sheet
      return (info.save || info.sure ? "" : `<button class="mini" data-q="atk:${i}" title="Roll to hit">${name} ${sg(bonus("atk:" + i, sh))}</button>`) +
        `<button class="mini" data-q="dmg:${i}" title="Roll damage">${info.save || info.sure ? name + " " : ""}Dmg</button>`;
    }).join("");
  }
  function checkList() {
    const group = (label, list) => `<optgroup label="${label}">${list.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join("")}</optgroup>`;
    return `<option value="">Roll a check...</option>` +
      group("Ability checks", ABILS.map(([k, n]) => ["abil:" + k, n + " check"])) +
      group("Saving throws", ABILS.map(([k, n]) => ["save:" + k, n + " save"])) +
      group("Skills", SKILLS.map(([n]) => ["skill:" + n, n]));
  }
  function post(sh, key) {
    const heal = typeof healKey === "function" ? healKey(sh, key) : null;
    if (heal !== null) return HealAsk.open(sh, { row: heal });
    const r = sheetRoll(sh, key, "");
    if (r && r.error) return r.bad ? toast(r.error, "bad") : toast(r.error);
    if (r) send(r);
  }
  // Added to the card each time it is drawn (renderTokCard). t: the token, sh: its sheet.
  function decorate(card, t, sh) {
    if (!card || !t || !mine(sh)) return;
    const box = document.createElement("div");
    box.className = "tc-quick";
    const atk = attackButtons(sh);
    box.innerHTML = (atk ? `<div class="tc-row tc-atks">${atk}</div>` : "") +
      `<label class="tc-row">Roll a check <select data-q="check" aria-label="Roll a check">${checkList()}</select></label>`;
    // the sheet as it is now, never the copy the card was drawn from
    const now = () => (state.sheets || []).find(s => s.id === sh.id);
    box.addEventListener("click", e => {
      const key = e.target && e.target.dataset && e.target.dataset.q, s = now();
      if (!key || key === "check" || !mine(s)) return;
      post(s, key);
    });
    box.addEventListener("change", e => {
      const list = e.target, s = now();
      if (!list || !list.dataset || list.dataset.q !== "check" || !list.value) return;
      const key = list.value; list.value = "";
      if (mine(s)) post(s, key);
    });
    card.appendChild(box);
  }
  return { decorate, mine };
})();
