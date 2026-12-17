// Diabolic VTT - the turn helper: what a hero can still do this turn, in plain words, for somebody who has never played.
// The server keeps it (engine/turn-guide.js, state.turnGuide): an attack roll, a Dash, a spell and the movement are marked by
// the game, anything else is tapped. It is a guide: it never stops a roll or a move, and every mark can be taken back.
// Player: a "Your turn" box at the top of My hero, and the same four words on the turn banner (player.js). DM: one row for each
// hero in the room's fight, in the Combat tab, where a mark can be corrected.
const TurnHelper = (root => {
  const node = typeof module === "object" && module && module.exports;
  const escape = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const PARTS = [["action", "Action"], ["bonus", "Bonus action"], ["reaction", "Reaction"]];
  const HOW = { attack: "attack", dash: "Dash", spell: "spell" };
  const find = (state, map, sheetId) => ((state && state.turnGuide) || []).find(r => r.sheetId === sheetId && (!map || r.map === map)) || null;

  // the movement in words: { text, used }. null: the game does not count it for this hero now.
  function movement(row) {
    const m = row.move; if (!m) return null;
    if (!Number.isFinite(m.left)) return { text: `up to ${m.speed} feet`, used: false };
    return m.left > 0 ? { text: `${m.left} of ${m.speed} feet left`, used: false } : { text: m.speed ? "all used" : "you cannot move", used: true };
  }
  const usedText = how => "used" + (HOW[how] ? ` (${HOW[how]})` : "");

  // What this hero's classes and spells offer as a bonus action. level: the hero's level in that class.
  const BONUS = { barbarian: () => "Rage", bard: () => "Bardic Inspiration for a friend", fighter: () => "Second Wind to heal yourself",
    monk: () => "one extra unarmed strike after you attack", rogue: l => (l >= 2 ? "Cunning Action: Dash, Disengage or Hide" : "") };
  function classesOf(hero) {
    if (Array.isArray(hero.classes) && hero.classes.length) return hero.classes.map(c => [c.classId, c.level]);
    return Object.keys(BONUS).filter(k => new RegExp("\\b" + k + "\\b", "i").test(hero.cls || "")).map(k => [k, Number(hero.level) || 1]);
  }
  function bonusIdeas(hero, spells) {
    const out = classesOf(hero).map(([id, level]) => (Object.hasOwn(BONUS, id) ? BONUS[id](level) : "")).filter(Boolean);
    const quick = (spells || []).filter(s => s.time === "bonus" && s.ways.some(w => w.left === null || w.left > 0)).map(s => s.name);
    if (quick.length) out.push("a quick spell (" + quick.slice(0, 3).join(", ") + ")");
    return out;
  }
  const list = words => (words.length > 1 ? words.slice(0, -1).join(", ") + " or " + words.at(-1) : words[0] || "");

  // The box in words: { title, note, steps: [{ part, name, state, used, hint }], next }. spells: what the hero can cast now, or null.
  function guide(row, hero, spells) {
    const d = hero.death || {}, down = !(hero.hp > 0), move = movement(row);
    const reaction = { part: "reaction", name: "Reaction", used: !!row.reaction, state: row.reaction ? usedText(row.reaction) : "ready",
      hint: row.reaction ? "You get it back when your next turn starts." : "Keep it for other turns. If an enemy next to you walks away, you may attack it once." };
    if (down) return { title: row.up ? `${hero.name}'s turn` : `${hero.name} is down`, steps: [], note: d.f >= 3 ? "Your hero has died. Tell the DM." : d.s >= 3 ? "You are knocked out but safe. There is nothing to do this turn." : row.up ? "You are knocked out. Tap \"Roll a death save\" below, then end your turn." : "You are knocked out. You roll a death save when your turn comes.", next: "" };
    if (row.stuck) return { title: row.up ? `Your turn, ${hero.name}` : `${hero.name} is waiting`, steps: [], note: `You are ${row.stuck}: no action, bonus action or reaction now.` + (row.up ? " Ask the DM if you roll to shake it off, then end your turn." : ""), next: "" };
    if (!row.up) return { title: "Not your turn yet", note: "Watch the fight and plan your next move.", steps: [reaction], next: "" };
    const attack = (hero.attacks || []).find(a => a && a.name), ideas = bonusIdeas(hero, spells);
    const steps = [];
    if (move) steps.push({ part: "movement", name: "Move", used: move.used, state: move.text, hint: move.used ? "" : "Drag your hero on the map. You can move a bit, do something, and then move the rest." });
    steps.push({ part: "action", name: "Action", used: !!row.action, state: row.action ? usedText(row.action) : "ready", hint: row.action ? "" : `Do one big thing. ${attack ? `To attack, tap Attack for your ${attack.name.replace(/ \(spell\)$/, "")} below. ` : ""}${spells && spells.length ? "Or cast a spell. " : ""}Or: Dash (move again), Dodge (harder to hit), Disengage (walk away safely), Help a friend, or Hide.` });
    steps.push({ part: "bonus", name: "Bonus action", used: !!row.bonus, state: row.bonus ? usedText(row.bonus) : "ready", hint: row.bonus ? "" : ideas.length ? `A small extra. You could use ${list(ideas)}.` : "A small extra, only if something you have says \"bonus action\". Most turns have none, and that is fine." });
    steps.push(reaction);
    const can = move && !move.used;
    const next = !row.action ? (can ? "Next: move if you want to, then use your action." : "Next: use your action.") : can && Number.isFinite(row.move.left) ? `You can still move ${row.move.left} feet. Done? Tap End my turn.` : "All done? Tap End my turn.";
    return { title: `Your turn, ${hero.name}`, note: "", steps, next };
  }
  // The four words of the banner, short enough for a phone. The movement is counted by the game; the others can be tapped.
  function chips(row, esc = escape) {
    if (!row || !row.up || row.stuck) return "";
    const m = row.move, move = !m ? "" : `<span class="th-chip${m.left === 0 ? " used" : ""}">Move: ${Number.isFinite(m.left) ? (m.left > 0 ? esc(m.left) + " ft left" : "used") : esc(m.speed) + " ft"}</span>`;
    return `<div class="th-chips">${move}${PARTS.map(([part, name]) => button(row, part, name, row[part], esc)).join("")}</div>`;
  }
  // a mark that can be tapped: says what it is and, for a screen reader, what a tap does
  function button(row, part, name, used, esc = escape) {
    return `<button type="button" class="th-chip${used ? " used" : ""}" data-turn="${part}" data-sheet="${esc(row.sheetId)}" data-map="${esc(row.map)}" data-used="${used ? "1" : ""}" aria-pressed="${!!used}" title="${used ? "Tap to get it back" : "Tap when you have used it"}">${esc(name)}: ${used ? "used" : "ready"}</button>`;
  }
  function boxHtml(row, hero, spells, esc = escape) {
    const g = guide(row, hero, spells);
    const step = (s, i) => `<li class="th-step${s.used ? " used" : ""}"><div class="th-line"><b>${row.up ? i + 1 + ". " : ""}${esc(s.name)}</b><span class="th-state">${esc(s.state)}</span>
      <button type="button" class="mini" data-turn="${s.part}" data-sheet="${esc(row.sheetId)}" data-map="${esc(row.map)}" data-used="${s.used ? "1" : ""}">${s.used ? "Undo" : "I used it"}</button></div>${s.hint ? `<p class="hint">${esc(s.hint)}</p>` : ""}</li>`;
    const dash = row.up && !row.stuck && hero.hp > 0 ? (row.move && row.move.dash ? `<button type="button" class="mini" data-turn="dash" data-sheet="${esc(row.sheetId)}" data-map="${esc(row.map)}" data-used="1">Undo Dash</button>` : `<button type="button" class="mini" data-turn-dash="${esc(row.tokenId)}" data-map="${esc(row.map)}">Dash: move again</button>`) : "";
    return `<h3>${esc(g.title)}</h3>${g.note ? `<p>${esc(g.note)}</p>` : ""}${g.steps.length ? `<ol class="th-steps">${g.steps.map(step).join("")}</ol>` : ""}${g.next ? `<p class="th-next">${esc(g.next)}</p>` : ""}
      ${row.up ? `<div class="th-foot">${dash}<button type="button" class="mh-big go" data-turn-end="${esc(row.sheetId)}" data-map="${esc(row.map)}">End my turn</button></div>` : ""}`;
  }
  // the DM's rows: every hero in this room's fight
  function dmHtml(rows, sheets, esc = escape) {
    return rows.map(row => {
      const hero = (sheets || []).find(s => s.id === row.sheetId) || { name: "A hero" }, m = movement(row);
      if (hero.hp <= 0) { const d = hero.death || {}; return `<div class="th-dm${row.up ? " now" : ""}"><b>${esc(hero.name)}</b>${row.up ? ` <small>(now)</small>` : ""} <small>${d.f >= 3 ? "dead" : d.s >= 3 ? "down, stable: nothing to do" : "down: a death save on each of its turns, nothing else"}</small></div>`; }
      return `<div class="th-dm${row.up ? " now" : ""}"><b>${esc(hero.name)}</b>${row.up ? ` <small>(now)</small>` : ""}${row.stuck ? ` <small>${esc(row.stuck)}: no actions</small>` : ""}<div class="th-chips">${
        row.up && m ? `<button type="button" class="th-chip${m.used ? " used" : ""}" data-turn="movement" data-sheet="${esc(row.sheetId)}" data-map="${esc(row.map)}" data-used="${m.used || Number.isFinite(row.move.left) && row.move.left < row.move.speed ? "1" : ""}" title="${m.used || row.move.left < row.move.speed ? "Give all the movement back" : "Mark the movement as used"}">Move: ${esc(m.text)}</button>` : ""}${
        row.up ? button(row, "action", "Action", row.action, esc) + button(row, "bonus", "Bonus action", row.bonus, esc) : ""}${button(row, "reaction", "Reaction", row.reaction, esc)}${
        row.up && row.move && row.move.dash ? `<button type="button" class="th-chip" data-turn="dash" data-sheet="${esc(row.sheetId)}" data-map="${esc(row.map)}" data-used="1">Undo Dash</button>` : ""}</div></div>`;
    }).join("");
  }
  const api = { find, movement, guide, chips, boxHtml, dmHtml, bonusIdeas };
  if (node) { module.exports = api; return api; }

  // ---------- on the page ----------
  const spellsOf = hero => { try { const s = typeof Builder === "object" && Builder.spellsOf ? Builder.spellsOf(hero) : null; return s ? s.spells : null; } catch { return null; } };
  function put(box, html) { box.hidden = !html; if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; } } // drawn again only when it says something else
  function render() {
    const mine = $("#turnHelp"), dm = $("#combatTurns"), hero = !isDM() && playing();
    if (mine) { const row = hero ? find(state, null, hero.id) : null; mine.classList.toggle("now", !!(row && row.up)); put(mine, row ? boxHtml(row, hero, spellsOf(hero)) : ""); }
    if (dm) { const rows = isDM() ? ((state.turnGuide) || []).filter(r => r.map === viewMap()) : [];
      put(dm, rows.length ? `<h3>Turn helper</h3><p class="hint">What each hero has left. Attacks, spells, Dash and movement are marked by the game. Tap to correct one.</p>${dmHtml(rows, state.sheets)}` : ""); }
  }
  async function act(b) {
    const d = b.dataset; let action = null;
    if (d.turnEnd) return endMyTurn(d.map, d.turnEnd);
    if (d.turnDash) return declareDash(d.map, d.turnDash);
    if (d.turn) action = { type: "turnMark", map: d.map, sheetId: d.sheet, part: d.turn, used: !d.used, connection };
    if (!action) return;
    b.disabled = true;
    try { const r = await sendTold(action); if (r.ok && r.status === 200) { const said = await r.json(); if (said.message) { alertLog(said.message); if (typeof toast === "function") toast(said.message); } } }
    finally { b.disabled = false; }
  }
  for (const id of ["#turnHelp", "#combatTurns", "#turn"]) { const box = $(id); if (box) box.addEventListener("click", e => { const b = e.target.closest("button"); if (b) act(b); }); }
  const renderInitBefore = renderInit;
  renderInit = function () { renderInitBefore(); render(); };
  return { ...api, render };
})(typeof globalThis !== "undefined" ? globalThis : this);
