// Diabolic VTT - the Party panel: the party's list of things and coins, experience points, goals and the DM's session notes
// (server and rules: engine/party-ledger.js, loaded before this file as PartyLedger).
//   The DM (Scene panel, Party): add loot, hidden until it is shown or given; give a thing to a hero and put it back; add, show
//   and split coins; award points; the campaign's goals as one list, each with a link to its event; private session notes.
//   A player (My hero): what the party has, with Take and Give to the party for the hero being played; the goals the DM has
//   told them; the hero's points once it has any. A player's screen is sent nothing of the rest.
//   The character sheet (Equipment): the hero's purse, points and, on a sheet filled in by hand, the things from the party.
// Nothing here counts or decides: the server checks each request and answers with the new state.
// itemsHtml, gearHtml, goalsHtml, playerGoalsHtml, notesHtml, xpLine and coinFields are pure (tests/party-ledger-panel.test.js).
const PartyPanel = (() => {
  const L = typeof PartyLedger === "object" ? PartyLedger : typeof require === "function" ? require("../engine/party-ledger.js") : null;
  const h = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const COIN = { cp: "copper", sp: "silver", ep: "electrum", gp: "gold", pp: "platinum" };
  const num = n => Number(n || 0).toLocaleString("en-US");
  const howMany = (n, name) => (n > 1 ? `<input type="number" class="pl-n" data-n="1" min="1" max="${h(n)}" value="${h(n)}" aria-label="How many of ${h(name)}"> ` : "");
  const what = x => `<span class="pl-what"><b>${h(L.times(x.qty, x.name))}</b>${x.note ? `<small>${h(x.note)}</small>` : ""}</span>`;
  // the party's list. who: the hero a thing goes to, as the button says it ("" without one: nothing can be taken)
  function itemsHtml(items, { dm, who } = {}) {
    if (!items || !items.length) return `<p class="hint">${dm ? "Nothing in the list yet." : "The party has no things to share right now."}</p>`;
    return `<ul class="pl-list">${items.map(x => `<li data-id="${h(x.id)}" class="${dm && !x.shown ? "secret" : ""}">${what(x)}${dm && !x.shown ? ` <em class="pl-tag">Hidden</em>` : ""}<span class="pl-do">${who ? howMany(x.qty, x.name) + `<button type="button" class="mini" data-a="take">${dm ? "Give to " + h(who) : "Take"}</button>` : ""}` +
      (dm ? ` <button type="button" class="mini" data-a="${x.shown ? "hide" : "show"}">${x.shown ? "Hide" : "Show to players"}</button> <button type="button" class="mini" data-a="remove" aria-label="Remove ${h(x.name)} from the list">Remove</button>` : "") + `</span></li>`).join("")}</ul>`;
  }
  // what a hero can give to the party
  function gearHtml(sheet) {
    const rows = L.gear(sheet);
    if (!rows.length) return `<p class="hint">${h(sheet.name)} has nothing to give.${sheet.build ? "" : " Things typed in the sheet's Inventory box stay there; things taken from the party are listed here."}</p>`;
    return `<ul class="pl-list">${rows.map(x => `<li data-i="${x.index}" data-key="${h(x.key)}">${what(x)}${x.worn ? ` <em class="pl-tag">${h(x.worn)}</em>` : ""}<span class="pl-do">${howMany(x.qty, x.name)}<button type="button" class="mini" data-a="put">Give to the party</button></span></li>`).join("")}</ul>`;
  }
  const coinFields = () => `<div class="pl-coins">${[...L.COINS].reverse().map(k => `<label title="${COIN[k]}">${k} <input type="number" min="0" max="${L.LIMITS.coins}" step="1" inputmode="numeric" data-coin="${k}" placeholder="0"></label>`).join("")}</div>`;
  // "1,200 XP · level 3 · 1,500 more for level 4"; a hero with enough is told so and nothing happens by itself. "" without points
  function xpLine(sheet, dm) {
    const x = L.xpView(sheet); if (!x) return "";
    return `${num(x.xp)} XP · level ${x.level}` + (x.next === null ? "" : x.ready ? ` · can level up${dm ? "" : ": ask your DM"}` : ` · ${num(x.need)} more for level ${x.level + 1}`);
  }
  const statusOf = (table, id) => (table && (table[id] === "resolved" || table[id] === "deferred") ? table[id] : "open");
  // the DM's list: the open goals first, then the done ones
  function goalsHtml(goals, table, told) {
    const known = new Set(told || []), row = e => { const st = statusOf(table, e.id), on = known.has(e.id);
      return `<li data-id="${h(e.id)}" class="${st}"><span class="pl-what"><b>${st === "resolved" ? "✓ " : ""}${h(e.title)}</b><small>${[st === "resolved" ? "Done" : st === "deferred" ? "Later" : "Open", e.required ? "needed" : "side goal", on ? "players know it" : "not told yet"].join(" · ")}</small></span>` +
        `<span class="pl-do"><button type="button" class="mini" data-a="goal" aria-label="Open the event of ${h(e.title)}">Open event</button> <button type="button" class="mini" data-a="${on ? "untell" : "tell"}">${on ? "Take back" : "Show to players"}</button></span></li>`; };
    const done = goals.filter(e => statusOf(table, e.id) === "resolved"), open = goals.filter(e => !done.includes(e));
    return `<h5>Open (${open.length})</h5>${open.length ? `<ul class="pl-list">${open.map(row).join("")}</ul>` : `<p class="hint">Every goal is done.</p>`}` + (done.length ? `<h5>Done (${done.length})</h5><ul class="pl-list">${done.map(row).join("")}</ul>` : "");
  }
  const playerGoalsHtml = goals => `<ul class="pl-list">${[...goals].sort((a, b) => a.done - b.done).map(g => `<li class="${g.done ? "resolved" : ""}"><span class="pl-what"><b>${g.done ? "✓ " : ""}${h(g.title) + (g.of ? ` (${g.done ? g.of : g.have} of ${g.of})` : "")}${g.done ? " (done)" : ""}</b>${g.text ? `<small class="pl-tell">${h(g.text)}</small>` : ""}</span></li>`).join("")}</ul>`;
  function notesHtml(notes) {
    if (!notes || !notes.length) return `<p class="hint">No notes yet.</p>`;
    return notes.map((n, i) => [n, i]).sort(([a, i], [b, j]) => b.date.localeCompare(a.date) || j - i).map(([n]) => `<details class="pl-note" data-id="${h(n.id)}"><summary>${h(n.date)}${n.title ? " · " + h(n.title) : ""}</summary><p>${h(n.text)}</p><button type="button" class="mini" data-a="noteEdit">Edit</button> <button type="button" class="mini" data-a="noteRemove">Delete</button></details>`).join("");
  }
  const ticksHtml = (heroes, off, say) => heroes.map(s => `<label><input type="checkbox" data-hero="${h(s.id)}"${off.has(s.id) ? "" : " checked"}> ${h(s.name)}${say ? `<small>${h(say(s))}</small>` : ""}</label>`).join("");
  const api = { itemsHtml, gearHtml, goalsHtml, playerGoalsHtml, notesHtml, xpLine, coinFields, ticksHtml };
  if (typeof document !== "object" || typeof $ !== "function" || !$("#partyBox")) return { ...api, render() {} };

  // ---------- the page ----------
  const box = $("#partyBox"), mine = $("#playerParty"), heroesNow = () => SheetRoles.heroes(state.sheets || []);
  const party = () => (state && state.party) || {}, drawn = new Map(), off = { split: new Set(), xp: new Set() };
  let pick = "", busy = false, editing = "", built = false;
  // written only when it changes, so a list is not redrawn under somebody's finger; the button that had the focus gets it back
  function put(el, html) {
    if (!el || drawn.get(el) === html) return;
    const at = el.contains(document.activeElement) ? document.activeElement : null, li = at && at.closest("li"), a = at && at.dataset.a;
    const kept = [...el.querySelectorAll("details[open][data-id]")].map(d => d.dataset.id);
    drawn.set(el, html); el.innerHTML = html;
    for (const d of el.querySelectorAll("details[data-id]")) if (kept.includes(d.dataset.id)) d.open = true;
    if (!at) return;
    const same = li && [...el.querySelectorAll("li")].find(x => x.dataset.id === li.dataset.id && x.dataset.key === li.dataset.key), b = same && (same.querySelector(`[data-a="${a}"]`) || same.querySelector("button"));
    const to = b || (at.dataset.hero && el.querySelector(`[data-hero="${CSS.escape(at.dataset.hero)}"]`)) || el.closest("details")?.querySelector("summary"); if (to) to.focus({ preventScroll: true });
  }
  const say = (from, text) => { const p = (from && from.closest("[data-fold]") || box).querySelector("[data-say]"); if (p) p.textContent = text || ""; };
  // one request at a time from this panel: a second tap before the answer does nothing
  async function ask(from, action, done) {
    if (busy) return false; busy = true; say(from, "");
    try {
      const r = await send(action), ok = r.ok;
      const reply = ok ? (r.status === 200 ? (await r.json().catch(() => ({}))).message : "") : (await refusalText(r)).trim() || "That could not be done.";
      say(from, reply || (ok ? done : ""));
      if (!ok && !isDM() && typeof toast === "function") toast(reply, "bad"); // the line is under a long list on a phone: a refusal is said on the map too
      return ok;
    } catch { say(from, "Connection failed. Try again."); return false; } finally { busy = false; }
  }
  const coinsIn = root => { const out = {}; root.querySelectorAll("[data-coin]").forEach(i => { if (i.value.trim() !== "" && Number(i.value) !== 0) out[i.dataset.coin] = Number(i.value); }); return out; };
  const clearCoins = root => root.querySelectorAll("[data-coin]").forEach(i => { i.value = ""; });
  const ticked = root => [...root.querySelectorAll("[data-hero]")].filter(i => i.checked).map(i => i.dataset.hero);
  const today = () => { const d = new Date(), two = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
  const goals = () => (isDM() && typeof catalog === "object" && catalog ? L.goalsOf(catalog.areaEvents) : []);

  function renderDm() {
    const P = party(), H = heroesNow(), items = P.items || [];
    if (!H.some(s => s.id === pick)) pick = H.length ? H[0].id : "";
    const to = H.find(s => s.id === pick), hidden = items.filter(x => !x.shown).length;
    $("#partyLootCount").textContent = items.length ? `(${items.length}${hidden ? `, ${hidden} hidden` : ""})` : "";
    const sel = $("#partyHero"); put(sel, H.map(s => `<option value="${h(s.id)}">${h(s.name)}</option>`).join("")); sel.value = pick; $("#partyHeroRow").hidden = !H.length;
    put($("#partyItems"), itemsHtml(items, { dm: true, who: to && to.name }));
    put($("#partyGear"), to ? `<p class="hint">Purse: ${h(L.coinsText(to.coins) || "empty")}</p>` + gearHtml(to) : `<p class="hint">No hero is in the game yet.</p>`);
    $("#partyGearName").textContent = to ? `What ${to.name} carries` : "What a hero carries";
    $("#partyPurse").textContent = L.coinsText(P.coins) || "empty";
    $("#partyStashRow").hidden = !L.anyCoins(P.stash); $("#partyStash").textContent = L.coinsText(P.stash);
    put($("#partySplitHeroes"), ticksHtml(H, off.split)); $("#partySplitRow").hidden = !H.length || !L.anyCoins(P.coins);
    put($("#partyXpHeroes"), H.length ? ticksHtml(H, off.xp, s => xpLine(s, true) || `level ${s.level}`) : `<p class="hint">No hero is in the game yet.</p>`);
    // the goals of the map on screen (room-materials.js), and those the players have been told
    const G = goals().filter(e => typeof RoomMaterials !== "object" || RoomMaterials.of("events", e.id) || (P.goals || []).includes(e.id)); $("#partyGoalsFold").hidden = !G.length;
    if (G.length) { const T = ((state.areaEvents || {}).status) || {}; $("#partyGoalsCount").textContent = `(${G.filter(e => statusOf(T, e.id) !== "resolved").length} open)`; put($("#partyGoals"), goalsHtml(G, T, P.goals)); }
    put($("#partyNotes"), notesHtml(P.notes)); $("#partyNotesCount").textContent = (P.notes || []).length ? `(${P.notes.length})` : "";
    if (editing && !(P.notes || []).some(n => n.id === editing)) noteForm();
  }
  function renderPlayer() {
    const P = party(), s = playing(), G = P.goals || [], items = P.items || [];
    mine.hidden = !s && !G.length && !items.length && !P.coins;
    if (mine.hidden) return;
    if (!built) {
      built = true;
      mine.innerHTML = `<p id="plXp" class="pl-xp" hidden></p><details id="plGoalsFold" class="pj" open hidden><summary></summary><div id="plGoals"></div></details>` +
        `<details id="plThings" class="pj" data-fold><summary></summary><p class="hint">What the whole party shares. Take something and it goes on your hero's sheet.</p><div id="plItems"></div>` +
        `<p>Party's coins: <b id="plPurse"></b></p><div id="plHero"><p><span id="plOwnName"></span> coins: <b id="plOwn"></b></p><div id="plCoins">${coinFields()}<div class="pl-do"><button type="button" class="mini" data-a="purse" data-op="take">Take coins</button> <button type="button" class="mini" data-a="purse" data-op="put">Give coins to the party</button> <button type="button" class="mini" data-a="purse" data-op="spend">Spend coins</button></div></div>` +
        `<h4 id="plGearName"></h4><div id="plGear"></div></div><p data-say="1" role="status" class="hint"></p></details>`;
    }
    const xp = s ? xpLine(s) : ""; $("#plXp").hidden = !xp; $("#plXp").textContent = xp ? `${s.name}: ${xp.replace(": ask your DM", "")}` : "";
    if (s && (L.xpView(s) || {}).ready) $("#plXp").insertAdjacentHTML("beforeend", ` <button type="button" class="mh-big" data-ask="level" data-id="${h(s.id)}">Level up!</button>`);
    if (typeof LevelUpView === "object") LevelUpView.check(s); // enough experience: the hero's own screen says so once
    $("#plGoalsFold").hidden = !G.length; $("#plGoalsFold summary").textContent = `Quests (${G.filter(g => g.done).length} of ${G.length} done)`; if (G.length) put($("#plGoals"), playerGoalsHtml(G));
    $("#plThings summary").textContent = `Party things${items.length ? ` (${items.length})` : ""}`;
    put($("#plItems"), itemsHtml(items, { who: s && s.name })); $("#plPurse").textContent = L.coinsText(P.coins) || "none";
    $("#plHero").hidden = !s; if (!s) return;
    $("#plOwnName").textContent = s.name + "'s"; $("#plOwn").textContent = L.coinsText(s.coins) || "none"; $("#plGearName").textContent = `What ${s.name} can give`; put($("#plGear"), gearHtml(s));
  }
  // the hero's purse, points and things from the party on the open sheet, under Equipment; nothing when it has none of them
  function renderSheet() {
    const body = $("#sheetBody"), at = body && body.querySelector('[data-box="equipment"]'); let el = body && body.querySelector("#shParty");
    const s = at && (state.sheets || []).find(x => x.id === body.dataset.sheet), lines = !s || s.role ? [] : [["Coins", L.coinsText(s.coins)], ["Experience", xpLine(s, isDM())], ["From the party", (s.carried || []).map(c => L.times(c.qty, c.name) + (c.note ? ` (${c.note})` : "")).join(", ")]].filter(x => x[1]);
    if (!lines.length) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "shParty"; at.append(el); }
    put(el, lines.map(([k, v]) => `<p><b>${k}:</b> ${h(v)}</p>`).join("") + `<p class="hint">Changed under ${isDM() ? "Scene, Party" : "My hero, Party things"}.</p>`);
  }
  function render() { if (isDM()) { renderDm(); mine.hidden = true; } else renderPlayer(); renderSheet(); }

  function noteForm(n) {
    editing = n ? n.id : ""; $("#partyNoteDate").value = n ? n.date : today(); $("#partyNoteTitle").value = n ? n.title || "" : ""; $("#partyNoteText").value = n ? n.text : "";
    $("#partyNoteSave").textContent = n ? "Save the change" : "Save note"; $("#partyNoteCancel").hidden = !n; if (n) $("#partyNoteText").focus();
  }
  const amount = li => { const i = li.querySelector("[data-n]"); return i ? { qty: Number(i.value) } : {}; };
  function click(ev) {
    const b = ev.target.closest("button[data-a]"); if (!b) return;
    const li = b.closest("li, .pl-note"), id = li && li.dataset.id, hero = isDM() ? pick : (playing() || {}).id, a = b.dataset.a;
    if (a === "take") return ask(b, { type: "partyTake", id, sheetId: hero, ...amount(li) });
    if (a === "put") return ask(b, { type: "partyPut", sheetId: hero, index: Number(li.dataset.i), key: li.dataset.key, ...amount(li) });
    if (a === "show" || a === "hide") return ask(b, { type: "partyLoot", op: a, id });
    if (a === "remove") { const x = (party().items || []).find(y => y.id === id); if (x && confirm(`Remove ${L.times(x.qty, x.name)} from the party's list?`)) ask(b, { type: "partyLoot", op: "remove", id }); return; }
    if (a === "purse") { const root = b.closest("[data-fold]"); return ask(b, { type: "partyPurse", sheetId: hero, op: b.dataset.op, coins: coinsIn(root) }).then(ok => { if (ok) clearCoins(root); }); }
    if (a === "coinsAdd" || a === "coinsRemove") { const root = $("#partyCoinForm"), shown = $("#partyCoinsShown").checked; return ask(b, { type: "partyCoins", op: a === "coinsAdd" ? "add" : "remove", coins: coinsIn(root), ...(a === "coinsAdd" ? { shown } : {}) }).then(ok => { if (ok) { clearCoins(root); $("#partyCoinsShown").checked = false; } }); }
    if (a === "coinsShow") return ask(b, { type: "partyCoins", op: "show" });
    if (a === "split") return ask(b, { type: "partySplit", heroes: ticked($("#partySplitHeroes")) });
    if (a === "xpEach" || a === "xpSplit") return ask(b, { type: "partyXp", heroes: ticked($("#partyXpHeroes")), xp: Number($("#partyXpAmount").value), split: a === "xpSplit" }, "Done.").then(ok => { if (ok) $("#partyXpAmount").value = ""; });
    if (a === "tell" || a === "untell") return ask(b, { type: "goalShow", event: id, shown: a === "tell" });
    if (a === "goal") return void AreaEventsPanel.open(id);
    if (a === "noteEdit") return noteForm((party().notes || []).find(n => n.id === id));
    if (a === "noteCancel") return noteForm();
    if (a === "noteRemove" && confirm("Delete this note?")) ask(b, { type: "sessionNote", op: "remove", id });
  }
  box.addEventListener("click", click); mine.addEventListener("click", click);
  box.addEventListener("change", ev => {
    const t = ev.target; if (t.id === "partyHero") { pick = t.value; renderDm(); }
    if (t.dataset.hero) { const set = t.closest("#partyXpHeroes") ? off.xp : off.split; if (t.checked) set.delete(t.dataset.hero); else set.add(t.dataset.hero); drawn.delete(t.closest("#partyXpHeroes, #partySplitHeroes")); }
  });
  $("#partyLootForm").addEventListener("submit", ev => {
    ev.preventDefault(); const f = ev.target, name = $("#partyLootName").value;
    ask(f, { type: "partyLoot", op: "add", name, qty: Number($("#partyLootQty").value), note: $("#partyLootNote").value, shown: $("#partyLootShown").checked }, "Added.").then(ok => { if (ok) { $("#partyLootName").value = $("#partyLootNote").value = ""; $("#partyLootQty").value = 1; $("#partyLootShown").checked = false; $("#partyLootName").focus(); } });
  });
  $("#partyNoteForm").addEventListener("submit", ev => {
    ev.preventDefault(); const id = editing;
    ask(ev.target, { type: "sessionNote", op: id ? "edit" : "add", ...(id ? { id } : {}), date: $("#partyNoteDate").value, title: $("#partyNoteTitle").value, text: $("#partyNoteText").value }, "Saved.").then(ok => { if (ok) noteForm(); });
  });
  $("#partyCoinFields").innerHTML = coinFields();
  $("#partyXpTable").innerHTML = L.XP_LEVELS.map((n, i) => `<span>Level ${i + 1}: <b>${num(n)}</b></span>`).join("");
  noteForm();
  return { ...api, render, renderSheet };
})();
if (typeof module === "object" && module.exports) module.exports = PartyPanel;
// drawn with everything else a state update redraws (app.js renderAll), and with the character sheet (sheet.js drawSheet)
if (typeof renderAll === "function") renderAll = (base => function () { base(); PartyPanel.render(); })(renderAll);
if (typeof drawSheet === "function" && PartyPanel.renderSheet) drawSheet = (base => function () { base(); PartyPanel.renderSheet(); })(drawSheet);
