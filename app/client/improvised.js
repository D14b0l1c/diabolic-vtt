"use strict";
// Diabolic VTT - "Try Something Cool" on the screens (docs/improvised-actions.md). A player says what their hero does; the card shows
// the rulings it may mean, each with its roll, its cost and what comes of it, before anything is pressed. With a DM at the table the
// words go to the DM, whose panel shows a first proposal to approve, change or refuse. The DM's dialog holds the settings, the things on
// the map that can be used, the rulings and the log. The server decides and rolls everything; every text is put on the page escaped.
const Improv = (() => {
  const node = typeof module === "object" && module && module.exports, R = node ? require("../engine/improvised-actions.js") : ImprovisedActions, S = node ? require("../engine/improvised-simulate.js") : ImprovisedSimulate;
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const opts = (list, v) => list.map(([k, t]) => `<option value="${h(k)}"${String(k) === String(v ?? "") ? " selected" : ""}>${h(t)}</option>`).join("");
  const pairs = o => Object.entries(o);

  // ----- the player's card -----
  const lines = d => `<dl class="im-ruling"><dt>Roll</dt><dd>${h(d.roll)}</dd><dt>Cost</dt><dd>${h(d.cost)}</dd><dt>If it works</dt><dd>${h(d.success)}</dd>${d.partial ? `<dt>Nearly</dt><dd>${h(d.partial)}</dd>` : ""}<dt>If not</dt><dd>${h(d.failure)}</dd>${d.hits && d.hits.length ? `<dt>Stands there</dt><dd>${h(d.hits.join(", "))}</dd>` : ""}</dl>`;
  function choiceHtml(c, open) {
    const on = open === c.key;
    return `<section class="im-choice${on ? " on" : ""}"><button type="button" class="fc-do" data-improv="pick" data-key="${h(c.key)}" aria-expanded="${on}"><b>${h(c.name)}</b><small>${h(c.off || [c.roll, c.cost].join(" · "))}</small></button>
      ${on ? `${c.say ? `<p>${h(c.say)}${c.limit ? ` ${h(c.limit)}.` : ""}</p>` : ""}${lines(c)}<button type="button" class="mh-big go" data-improv="do" data-key="${h(c.key)}"${c.off ? " disabled" : ""}>${c.off ? h(c.off) : "Do it"}</button>` : ""}</section>`;
  }
  function askHtml(x) {
    if (x.status === "open") return `<section class="im-ask"><p><b>${h(x.said)}</b></p><p>Waiting for the DM.</p><button type="button" class="mini" data-improv="drop" data-id="${h(x.id)}">Never mind</button></section>`;
    if (x.status === "no") return `<section class="im-ask"><p><b>${h(x.said)}</b></p><p>The DM says no.${x.note ? " " + h(x.note) : ""}</p><button type="button" class="mini" data-improv="drop" data-id="${h(x.id)}">OK</button></section>`;
    return `<section class="im-ask im-ruled"><p><b>The DM says you can try!</b></p><p>${h((x.ruling || {}).name || x.said)}${x.note ? `. ${h(x.note)}` : ""}</p>${lines(x.ruling || {})}<button type="button" class="mh-big go" data-improv="doAsk" data-id="${h(x.id)}"${x.off ? " disabled" : ""}>${x.off ? h(x.off) : "Do it"}</button> <button type="button" class="mini" data-improv="drop" data-id="${h(x.id)}">Never mind</button></section>`;
  }
  // v: what the server answered (engine/improvised-play.js look); ui: { said, targetId, targets: [[id, name]], open, told, all }
  function cardHtml(v, ui) {
    const head = `<header><b>Try Something Cool</b><button type="button" class="mini" data-improv="close" aria-label="Close">✕</button></header>`;
    if (!v) return head + `<p class="fc-note">Looking around...</p>`;
    if (!v.on) return head + `<p class="fc-note">${h(v.note || "This is switched off.")}</p>`;
    const list = v.choices || [], meant = v.said ? list.filter(c => (v.matched || []).includes(c.key)) : [], rest = list.filter(c => !meant.includes(c)), first = meant.length ? meant : rest.slice(0, ui.all ? 99 : 5), more = meant.length ? rest : rest.slice(5);
    return head + (ui.told ? `<p class="fc-said" role="status">${h(ui.told)}</p>` : "") + (v.asks || []).map(askHtml).join("") +
      `<form data-improv="form">${ui.targets.length ? `<label>To whom? <select data-improv="target">${opts([["", "Nobody in particular"], ...ui.targets], ui.targetId)}</select></label>` : ""}
      ${v.freeText ? `<label>What does your hero do?<textarea id="improvSaid" rows="2" maxlength="300" placeholder="For example: I swing from the chandelier and kick it">${h(ui.said)}</textarea></label><button type="submit" class="mh-big">${v.dm ? "See what fits" : "See what it means"}</button>` : ""}</form>` +
      (v.note ? `<p class="fc-note">${h(v.note)}</p>` : "") +
      (v.said ? `<h4>${meant.length ? "Did you mean this?" : "No ruling fits those words yet"}</h4>` + (meant.length ? "" : `<p class="fc-note">${v.dm ? "Ask the DM, or pick one of the ideas below." : "No DM is here to rule on it. Pick one of the ideas below, or say it in other words."}</p>`) : first.length ? "<h4>Ideas</h4>" : `<p class="fc-note">Nothing here stands out. ${v.dm ? "Say what your hero does and ask the DM." : ""}</p>`) +
      (v.said && v.freeText && v.dm ? `<button type="button" class="mh-big${meant.length ? "" : " go"}" data-improv="ask">Ask the DM: “${h(v.said.slice(0, 80))}”</button>` : "") +
      `<div class="fc-list">${first.map(c => choiceHtml(c, ui.open)).join("")}</div>` + (more.length ? (ui.all ? `<h4>Other ideas</h4><div class="fc-list">${more.map(c => choiceHtml(c, ui.open)).join("")}</div>` : `<button type="button" class="mini fc-more" data-improv="more">More ideas</button>`) : "");
  }

  // ----- a ruling as a form (the DM's panel, the rulings and the things of a map) -----
  const effectFields = (e, where, i) => {
    const f = (k, label, box) => `<label>${label} ${box}</label>`, n = `${where}.${i}`, who = opts([["target", "the target"], ["self", "the hero"], ["area", "everyone near"]], e.to);
    return `<div class="im-effect" data-effect="${n}"><select data-f="${n}.do" aria-label="What happens">${opts([["", "(nothing more)"], ...pairs(R.EFFECTS)], e.do)}</select>` +
      (e.do === "damage" ? f("dice", "Dice", `<input data-f="${n}.dice" value="${h(e.dice || "1d6")}" size="7" list="improvDice">`) + `<select data-f="${n}.type" aria-label="Kind of damage">${opts(R.DAMAGE.map(x => [x, x]), e.type || "bludgeoning")}</select><select data-f="${n}.to" aria-label="To">${who}</select>${e.to === "area" ? `<label><input type="checkbox" data-f="${n}.half"${e.half ? " checked" : ""}> half on a save</label>` : ""}`
        : e.do === "push" ? f("feet", "Feet", `<input data-f="${n}.feet" value="${h(e.feet || 5)}" size="4" inputmode="numeric">`)
        : e.do === "condition" ? `<select data-f="${n}.cond" aria-label="Condition">${opts(R.CONDITIONS.map(x => [x, x]), e.cond || "prone")}</select><select data-f="${n}.to" aria-label="To">${who}</select>` + f("rounds", "Rounds", `<input data-f="${n}.rounds" value="${h(e.rounds || "")}" size="3" inputmode="numeric" placeholder="stays">`)
        : e.do === "fall" ? f("feet", "Feet", `<input data-f="${n}.feet" value="${h(e.feet ?? 10)}" size="4" inputmode="numeric">`) + `<select data-f="${n}.to" aria-label="Who falls">${opts([["target", "the target"], ["self", "the hero"]], e.to)}</select>`
        : e.do === "spot" ? f("now", "It is now", `<input data-f="${n}.now" value="${h(e.now || "used up")}" size="14" maxlength="80">`)
        : e.do === "tell" ? `<input data-f="${n}.text" value="${h(e.text || "")}" size="28" maxlength="300" aria-label="In words" placeholder="In your own words">` : "") + "</div>";
  };
  function formHtml(a) {
    const graded = Object.hasOwn(R.GRADES, a.dc), kind = a.kind || "check", list = (k, title) => { const all = [...(a[k] || []), {}]; return `<fieldset><legend>${title}</legend>${all.slice(0, 5).map((e, i) => effectFields(e, k, i)).join("")}</fieldset>`; };
    return `<div class="im-form"><label>Name <input data-f="name" value="${h(a.name)}" maxlength="80"></label>
      <div class="im-row"><label>Resolution <select data-f="kind">${opts(pairs(R.KINDS), kind)}</select></label>
      ${kind === "check" || kind === "contest" ? `<label>Roll <select data-f="roll">${opts([...Object.keys(R.SKILLS).map(s => [s, s]), ...pairs(R.ABILITIES).map(([k, t]) => ["=" + k, t + " (no skill)"])], a.skill || (a.ability ? "=" + a.ability : "Athletics"))}</select></label>` : ""}
      ${kind === "contest" ? `<label>Against its <select data-f="vs">${opts([["Athletics,Acrobatics", "Athletics or Acrobatics"], ...Object.keys(R.SKILLS).map(s => [s, s])], (a.vs || []).join(","))}</select></label>` : ""}
      ${kind === "attack" ? `<label>With <select data-f="ability">${opts([["str", "Strength"], ["dex", "Dexterity"]], a.ability)}</select></label><label><input type="checkbox" data-f="trained"${a.trained ? " checked" : ""}> trained with it</label>` : ""}
      ${kind === "save" ? `<label>Saving throw <select data-f="save">${opts(pairs(R.ABILITIES), a.save || "dex")}</select></label>` : ""}
      ${kind === "check" || kind === "save" ? `<label>Difficulty <select data-f="grade">${opts([...pairs(R.GRADES).map(([k, n]) => [k, `${R.GRADE_NAMES[k]} (${n})`]), ...(kind === "save" ? [["hero", "The hero's own DC"]] : []), ["own", "My own number"]], graded || a.dc === "hero" ? a.dc : a.dc === undefined ? "medium" : "own")}</select></label>${!graded && a.dc !== "hero" && a.dc !== undefined ? `<label>DC <input data-f="dc" value="${h(a.dc)}" size="3" inputmode="numeric"></label>` : ""}` : ""}
      ${kind === "none" || kind === "save" ? "" : `<label>Dice <select data-f="mode">${opts(pairs(R.MODES), a.mode || "normal")}</select></label>`}</div>
      <div class="im-row"><label>Costs <select data-f="cost">${opts(pairs(R.COSTS), a.cost || "action")}</select></label><label>Feet of movement <input data-f="feet" value="${h(a.feet || "")}" size="4" inputmode="numeric" placeholder="none"></label>
      <label>Target <select data-f="target">${opts(pairs(R.TARGETS), a.target || "creature")}</select></label><label>Within feet <input data-f="range" value="${h(a.range ?? 5)}" size="4" inputmode="numeric"></label>
      <label>How often <select data-f="repeat">${opts(pairs(R.REPEATS), a.repeat || "repeat")}</select></label></div>
      ${list("success", "If it works")}${list("failure", "If it fails (the cost is spent either way)")}
      ${[...(a.success || []), ...(a.failure || [])].some(e => e.to === "area") ? `<div class="im-row"><label>Near means within <input data-f="area" value="${h(a.area || 5)}" size="3" inputmode="numeric"> ft</label><label>They save with <select data-f="areaSave">${opts(pairs(R.ABILITIES), a.areaSave || "dex")}</select></label><label>DC <input data-f="areaDc" value="${h(a.areaDc || 12)}" size="3" inputmode="numeric"></label></div>` : ""}</div>`;
  }
  // One field of that form, written into the ruling (a new object). Answers { action, redraw }: redraw when other fields come or go.
  function change(a, path, value) {
    const out = JSON.parse(JSON.stringify(a)), [k, i, f] = path.split(".");
    if (k === "success" || k === "failure") {
      const list = out[k] = out[k] || [], n = Number(i), e = list[n] || (list[n] = { do: "tell", text: "", to: "target" });
      if (f === "do") { if (!value) list.splice(n, 1); else list[n] = { do: value, to: "target", ...(value === "damage" ? { dice: "1d6", type: "bludgeoning" } : value === "condition" ? { cond: "prone" } : value === "push" ? { feet: 5 } : value === "fall" ? { feet: 10 } : value === "spot" ? { now: "used up" } : value === "tell" ? { text: "" } : {}) }; } else if (value === "" && f !== "text") delete e[f]; else e[f] = value;
      return { action: out, redraw: f === "do" || f === "to" };
    }
    if (k === "roll") { if (value[0] === "=") { delete out.skill; out.ability = value.slice(1); } else { out.skill = value; out.ability = R.SKILLS[value]; } return { action: out, redraw: false }; }
    if (k === "vs") { out.vs = value.split(","); return { action: out, redraw: false }; }
    if (k === "grade") { out.dc = value === "own" ? (typeof out.dc === "number" ? out.dc : R.GRADES[out.dc] || 15) : value; return { action: out, redraw: true }; }
    if (k === "kind") { out.kind = value; if (value === "save" && !out.save) out.save = "dex"; if ((value === "check" || value === "contest") && !out.skill && !out.ability) out.skill = "Athletics"; if (value === "contest" && !out.vs) out.vs = ["Athletics", "Acrobatics"]; if (value === "check" && out.dc === "hero") out.dc = "medium"; if (value === "attack" && out.ability !== "dex") out.ability = "str"; if (["contest", "save", "attack"].includes(value)) out.target = "creature"; return { action: out, redraw: true }; }
    if (value === "") delete out[k]; else out[k] = value;
    return { action: out, redraw: false };
  }
  // The chance that it works and how strong that is beside the hero's own attack, for the DM while choosing the numbers.
  // yard: { hero, foe } as the server sends it (engine/improvised-simulate.js); bonus(skill, ability): this hero's checks
  function oddsText(a, yard, bonus, settings = R.DEFAULTS) {
    const r = R.readAction(a, { ...R.DEFAULTS, autoSuccess: true }).action; if (!r) return "";
    const y = yard || {}, hero = { level: 1, prof: 2, mods: {}, ...y.hero, bonus }, foe = y.foe || {}, it = S.oneTry(r, hero, foe, settings), plus = r.kind === "check" || r.kind === "contest" ? bonus(r.skill, r.ability) : null;
    return [`${Math.round(it.works * 100)} in 100 that it works${plus === null ? "" : ` (${plus < 0 ? "" : "+"}${plus} for ${(y.hero && y.hero.name) || "this hero"})`}${it.half > 0 ? `, ${Math.round(it.half * 100)} in 100 that it half works` : ""}.`, ...S.words(r, hero, foe, settings)].join(" ");
  }
  const api = { cardHtml, choiceHtml, askHtml, formHtml, change, oddsText };
  if (node) { module.exports = api; return api; }

  // ---------- on the page ----------
  const headers = () => ({ "Content-Type": "application/json", "X-Connection": connection });
  async function act(a) { // answers what the server says; a refusal is an Error with its words
    const r = await send(a); if (!r.ok) throw Error((await refusalText(r)).trim() || "That could not be done.");
    return r.status === 200 ? r.json() : {};
  }
  const foeOf = t => !!t && !t.sheetId && (t.kind === "monster" || t.kind === "villain"), datalist = `<datalist id="improvDice">${["1d4", "1d6", "2d6", "2d10", "setback", "dangerous", "deadly"].map(x => `<option value="${x}">`).join("")}</datalist>`;

  // ----- a player ----- (the cards are no <aside>: that is the page's menu, which slides away on a phone and is hidden with the menu closed)
  const card = document.createElement("div"); card.id = "improvCard"; card.setAttribute("role", "complementary"); card.setAttribute("aria-label", "Try Something Cool"); card.hidden = true; document.body.appendChild(card);
  let mine = null; // { v, ui, sig, seq }
  const signature = () => { const it = (state.init || {})[viewMap()], hero = playing(); return JSON.stringify([viewMap(), hero && hero.id, hero && hero.hp > 0, it && [it.round, it.turn, !!it.waiting], (state.improv || {}).on, ((state.improv || {}).asks || []).map(x => x.id + x.status), (state.tokens || []).filter(t => t.map === viewMap()).map(t => [t.id, t.x, t.y, !!t.down]), state.turnGuide]); };
  function targets() { // the creatures on the map, with a number when two share a name
    const hero = playing(), here = (state.tokens || []).filter(t => t.map === viewMap() && !t.down && (foeOf(t) || (t.sheetId && hero && t.sheetId !== hero.id && (state.sheets || []).some(s => s.id === t.sheetId && !s.role)))), seen = new Map();
    return here.sort((a, b) => foeOf(b) - foeOf(a)).map(t => { const n = (seen.get(t.name) || 0) + 1; seen.set(t.name, n); return [t.id, t.name + (here.filter(x => x.name === t.name).length > 1 ? " " + n : "")]; });
  }
  function draw() {
    if (!mine) { card.hidden = true; card.innerHTML = ""; marks(); return; }
    const box = card.querySelector("#improvSaid"), at = document.activeElement === box && box ? box.selectionStart : null; if (box) mine.ui.said = box.value;
    mine.ui.targets = targets(); if (mine.ui.targetId && !mine.ui.targets.some(([id]) => id === mine.ui.targetId)) mine.ui.targetId = "";
    card.innerHTML = cardHtml(mine.v, mine.ui); card.hidden = false; marks();
    if (at !== null) { const now = card.querySelector("#improvSaid"); if (now) { now.focus(); now.setSelectionRange(at, at); } }
  }
  async function look(said) {
    const me = mine; if (!me) return; const n = me.seq = (me.seq || 0) + 1; me.sig = signature(); if (said !== undefined) me.asked = said;
    try { const r = await act({ type: "improvLook", connection, targetId: me.ui.targetId || undefined, said: me.asked || undefined }); if (mine !== me || me.seq !== n) return; if (r.improv) { const was = me.v && JSON.stringify((me.v.asks || []).map(x => x.status)); if (was && was !== JSON.stringify((r.improv.asks || []).map(x => x.status))) me.ui.told = ""; me.v = r.improv; } else { me.v = { on: false, note: r.message || "Your hero is not on this map." }; } }
    catch (e) { if (mine !== me) return; me.v = { on: false, note: e.message }; }
    draw();
  }
  function open(targetId) {
    if (typeof Fight === "object") Fight.close();
    const list = targets(), it = (state.init || {})[viewMap()], first = targetId || (it && (list.find(([id]) => foeOf(state.tokens.find(t => t.id === id))) || [])[0]) || "";
    mine = { v: null, ui: { said: "", targetId: first, targets: list, open: "", told: "", all: false }, asked: "" }; draw(); look();
  }
  const close = () => { mine = null; draw(); };
  async function press(a) {
    const me = mine; if (!me) return; me.seq = (me.seq || 0) + 1; for (const b of card.querySelectorAll("button")) b.disabled = true;
    try { const r = await act({ connection, targetId: me.ui.targetId || undefined, ...a }); if (mine !== me) return; me.seq++; me.ui.told = r.message || ""; if (r.improv) me.v = r.improv; if (r.won !== undefined || (a.type === "improvAsk" && r.improv && r.improv.dm)) { me.asked = ""; me.ui.open = ""; me.ui.said = ""; const box = card.querySelector("#improvSaid"); if (box) box.value = ""; } }
    catch (e) { if (mine !== me) return; me.ui.told = e.message; }
    me.sig = signature(); draw(); card.scrollTop = 0;
  }
  card.addEventListener("submit", e => { e.preventDefault(); if (!mine) return; mine.ui.told = ""; mine.ui.open = ""; mine.ui.said = (card.querySelector("#improvSaid") || {}).value || ""; look(mine.ui.said.trim()); });
  card.addEventListener("change", e => { if (e.target.dataset.improv === "target") { mine.ui.targetId = e.target.value; mine.ui.open = ""; look(); } });
  card.addEventListener("click", e => {
    const b = e.target.closest("button[data-improv]"); if (!b || !mine) return; const what = b.dataset.improv;
    if (what === "close") return close();
    if (what === "more") { mine.ui.all = true; return draw(); }
    if (what === "pick") { mine.ui.open = mine.ui.open === b.dataset.key ? "" : b.dataset.key; return draw(); }
    if (what === "do") return press({ type: "improvDo", key: b.dataset.key, said: mine.asked || undefined });
    if (what === "doAsk") return press({ type: "improvDo", askId: b.dataset.id });
    if (what === "drop") return press({ type: "improvDrop", id: b.dataset.id });
    if (what === "ask") { const t = mine.v.things || [], hit = t.find(x => mine.asked.toLowerCase().includes(x.name.toLowerCase())); return press({ type: "improvAsk", said: mine.asked, thingId: hit && hit.id }); }
  });
  document.addEventListener("click", e => { const b = e.target.closest("button[data-improv-open]"); if (b) open(b.dataset.improvOpen); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && mine && !e.defaultPrevented) close(); });

  // ----- the marks on the map: for a player while the card is open, for the DM always (a dashed one only the DM knows of) -----
  const layer = document.createElement("div"); layer.id = "improvMarks";
  function marks() {
    const board = $("#board"); if (!board) return; if (layer.parentNode !== board) board.appendChild(layer);
    const list = isDM() ? (dm.view && dm.view.map === viewMap() && dm.view.settings.on ? dm.view.things : []) : mine && mine.v && mine.v.things || [], d = Math.max(16, (typeof cell === "function" ? cell() : 30) * 0.6);
    layer.replaceChildren(...list.map(t => { const el = document.createElement("div"); el.className = "im-mark" + (t.hidden ? " unshown" : "") + (t.now ? " spent" : ""); el.title = t.name + (t.now ? ` (${t.now})` : ""); el.textContent = "★"; Object.assign(el.style, { left: t.x * 100 + "%", top: t.y * 100 + "%", width: d + "px", height: d + "px", fontSize: d * 0.6 + "px" }); return el; }));
  }

  // ----- the DM -----
  const dm = { view: null, forms: new Map(), part: "things", edit: null, note: "", placing: null, sig: "", loading: "" };
  const box = document.createElement("div"); box.id = "improvAsks"; box.setAttribute("role", "complementary"); box.setAttribute("aria-label", "Players want to try something"); box.hidden = true; document.body.appendChild(box);
  const dialog = document.createElement("dialog"); dialog.id = "improvDialog"; dialog.className = "gv-dialog improv-dialog"; dialog.setAttribute("aria-labelledby", "improvTitle");
  dialog.innerHTML = `<header><b id="improvTitle">Improvised actions</b> <button type="button" data-im="close">Close</button></header><div class="gv-body"></div>`; document.body.appendChild(dialog);
  const bodyOf = dialog.querySelector(".gv-body");
  const heroBonus = heroId => { const sh = (state.sheets || []).find(s => s.id === heroId); return (skill, ability) => (sh && typeof HeroCues === "object" && HeroCues.checkBonus ? HeroCues.checkBonus(sh, "check", ability, skill) : 0); };
  const tableSet = () => (dm.view ? dm.view.settings : R.DEFAULTS);
  const oddsForAll = a => { // a ruling every hero can use: a line for each hero on this map, or for a plain one when nobody is here
    const y = (dm.view && dm.view.yard) || {}, all = (y.heroes || []).filter(Boolean);
    return (all.length ? all : [null]).map(hero => { const t = oddsText(a, { hero, foe: y.foe }, hero ? heroBonus(hero.id) : () => 3, tableSet()); return t ? `<p>${hero ? `<b>${h(hero.name)}</b>: ` : ""}${h(t)}</p>` : ""; }).join("");
  };
  const levelOf = heroId => Number(((state.sheets || []).find(s => s.id === heroId) || {}).level) || 1;
  function asksHtml(asks) {
    return asks.map(x => {
      const f = dm.forms.get(x.id), a = f ? f.action : x.propose, d = R.describe(R.readAction(a, { ...R.DEFAULTS, autoSuccess: true }).action || x.propose, dm.view ? dm.view.settings : R.DEFAULTS, { level: levelOf(x.heroId) });
      if (x.status !== "open") return `<section class="im-dm"><p><b>${h(x.hero)}</b>: ${h(x.said)}</p><p>${x.status === "no" ? "You said no." : "Approved. Waiting for the player to do it."}</p>${x.status === "ruled" ? `<button type="button" class="mini" data-im="roll" data-id="${h(x.id)}">Do it for them</button> ` : ""}<button type="button" class="mini" data-im="dropAsk" data-id="${h(x.id)}">Take it away</button></section>`;
      return `<section class="im-dm" data-ask-id="${h(x.id)}"><p><b>${h(x.hero)}</b> wants to try: <q>${h(x.said)}</q>${x.target ? ` <small>on ${h(x.target)}</small>` : ""}${x.thing ? ` <small>with ${h(x.thing)}</small>` : ""}</p>${x.warn ? `<p class="im-warn">${h(x.warn)}</p>` : ""}
        ${f && f.open ? formHtml(a) + `<label><input type="checkbox" data-keep${f.keep ? " checked" : ""}> Keep it as a ruling every hero can use</label>` : lines(d)}
        <p class="hint" data-odds>${h(oddsText(a, x.yard, heroBonus(x.heroId), tableSet()))}</p><label>A word to the player <input data-note-to maxlength="200" value="${h(f ? f.note : "")}" placeholder="if you like"></label>
        <p class="im-buttons"><button type="button" class="go" data-im="yes" data-id="${h(x.id)}">Approve</button> <button type="button" data-im="change" data-id="${h(x.id)}">${f && f.open ? "Close the form" : "Change it"}</button> <button type="button" data-im="no" data-id="${h(x.id)}">No</button></p><p class="im-warn" role="status">${h(f ? f.error : "")}</p></section>`;
    }).join("");
  }
  const askNow = id => ((state.improv || {}).asks || []).find(x => x.id === id), formFor = x => { if (!dm.forms.has(x.id)) dm.forms.set(x.id, { action: JSON.parse(JSON.stringify(x.propose)), open: false, note: "", keep: false, error: "" }); return dm.forms.get(x.id); };
  function drawAsks(force) {
    const asks = isDM() ? ((state.improv || {}).asks || []) : [], sig = JSON.stringify(asks.map(x => [x.id, x.status]));
    for (const id of [...dm.forms.keys()]) if (!asks.some(x => x.id === id)) dm.forms.delete(id);
    if (!force && box.dataset.sig === sig) return; box.dataset.sig = sig; // (never redrawn under the DM's hands)
    box.hidden = !asks.length; box.innerHTML = asks.length ? `<h3>Try Something Cool</h3>${datalist}${asksHtml(asks)}` : "";
  }
  // both forms: a field changed
  function fieldChanged(el, holder, redraw) {
    const v = el.type === "checkbox" ? el.checked : el.value, r = change(holder.action, el.dataset.f, v); holder.action = r.action; if (r.redraw) redraw();
  }
  box.addEventListener("change", e => {
    const at = e.target.closest("[data-ask-id]"), x = at && askNow(at.dataset.askId); if (!x) return; const f = formFor(x);
    if (e.target.dataset.f) { fieldChanged(e.target, f, () => drawAsks(true)); const o = box.querySelector(`[data-ask-id="${CSS.escape(x.id)}"] [data-odds]`); if (o) o.textContent = oddsText(f.action, x.yard, heroBonus(x.heroId), tableSet()); }
    else if (e.target.dataset.keep !== undefined) f.keep = e.target.checked; else if (e.target.dataset.noteTo !== undefined) f.note = e.target.value;
  });
  box.addEventListener("click", async e => {
    const b = e.target.closest("button[data-im]"), x = b && askNow(b.dataset.id); if (!x) return; const what = b.dataset.im, f = formFor(x);
    if (what === "change") { f.open = !f.open; return drawAsks(true); }
    b.disabled = true; f.error = "";
    try {
      const r = await act(what === "dropAsk" ? { type: "improvDrop", id: x.id } : what === "roll" ? { type: "improvDo", askId: x.id } : { type: "improvRule", id: x.id, answer: what, note: f.note || undefined, ...(what === "yes" ? { keep: f.keep || undefined, ...(f.open || !x.ruling ? { ruling: f.action } : {}) } : {}) });
      if (r.message) toast(r.message); if (what === "yes" && f.keep) load();
    } catch (err) { f.error = err.message; }
    drawAsks(true);
  });

  async function load(map = viewMap()) {
    if (dm.loading === map) return; dm.loading = map;
    try { const r = await fetch("/api/improvised?map=" + encodeURIComponent(map), { cache: "no-store", headers: headers() }); if (r.ok) dm.view = await r.json(); else if (dialog.open) dm.note = await refusalText(r); } catch { dm.note = "The server did not answer. Try again."; }
    dm.loading = ""; marks(); if (dialog.open) drawDialog();
  }
  const THING_FIELDS = { feet: 1, dc: 1, dice: 1, type: 1, saveDc: 1, drop: 1 };
  function thingForm(t) {
    const k = R.THINGS[t.kind] || R.THINGS.swing, has = t.kind !== "custom";
    return `<form data-im-form="thing" class="im-edit"><h4>${t.id ? "Change " + h(t.name) : "A thing heroes can use"}</h4><label>What is it <select data-t="kind">${opts(pairs(R.THING_NAMES), t.kind)}</select></label> <small>${h(k.hint)}</small>
      <div class="im-row"><label>Name <input data-t="name" value="${h(t.name || "")}" maxlength="60" required placeholder="Chandelier"></label>${k.feet ? `<label>${h(k.feet)} <input data-t="feet" value="${h(t.feet ?? k.feetIs)}" size="4" inputmode="numeric"></label>` : ""}${has && t.kind !== "ledge" && t.kind !== "noise" ? `<label>DC <input data-t="dc" value="${h(t.dc ?? k.dcIs)}" size="3" inputmode="numeric"></label>` : ""}
      ${k.dice ? `<label>Damage <input data-t="dice" value="${h(t.dice || k.dice)}" size="8" list="improvDice" title="Dice, or setback, dangerous or deadly: those follow the hero's level"></label><label>of <select data-t="type">${opts(R.DAMAGE.map(x => [x, x]), t.type || k.type)}</select></label><label>Save DC <input data-t="saveDc" value="${h(t.saveDc ?? 12)}" size="3" inputmode="numeric"></label>` : ""}${k.drop ? `<label>A fall of <input data-t="drop" value="${h(t.drop || "")}" size="4" inputmode="numeric" placeholder="none"> ft when it fails</label>` : ""}</div>
      ${t.kind === "custom" ? formHtml((t.actions || [])[0] || {}) : ""}
      <p><button type="button" data-im="place">${Number.isFinite(t.x) ? "Put it somewhere else" : "Click its place on the map"}</button>${k.to ? ` <button type="button" data-im="placeTo">${t.to ? "Change where it ends" : t.kind === "ledge" ? "Click where a fall ends" : "Click where the hero lands"}</button> <small>${t.to ? "Its end is set." : t.kind === "ledge" ? "Without one, they lie where the drop is." : "Without one, straight on."}</small>` : ""}</p>
      <label><input type="checkbox" data-t="hidden"${t.hidden ? " checked" : ""}> Only I know it is there (players are not offered it)</label><p><button class="go">${t.id ? "Save" : "Put it on the map"}</button> <button type="button" data-im="cancel">Cancel</button></p></form>`;
  }
  const words = a => { const d = R.describe(a, dm.view.settings); return `${d.roll}; ${d.cost}; ${d.success}`; };
  function drawDialog() {
    const v = dm.view, tab = (k, t) => `<button type="button" role="tab" data-im="tab" data-part="${k}" aria-selected="${dm.part === k}">${t}</button>`; if (!v) { bodyOf.innerHTML = `<p role="status">${h(dm.note || "Loading...")}</p>`; return; }
    const s = v.settings, FROM = { room: "the drawing of the room", game: "this game", campaign: "the campaign", rules: "built in", homebrew: "your homebrew" }, tick = (k, t) => `<label><input type="checkbox" data-set="${k}"${s[k] ? " checked" : ""}> ${t}</label>`;
    const parts = {
      things: () => `<p class="hint">What heroes can use on <b>${h(v.mapName || "this map")}</b>. Each gives rulings the players see when they press Try Something Cool, and it works without a DM too.</p>${dm.edit && dm.edit.what === "thing" ? thingForm(dm.edit.thing) : `<button type="button" class="go" data-im="newThing">Add a thing</button>`}
        ${v.things.length ? `<ul class="im-list">${v.things.map(t => `<li><b>${h(t.name)}</b> <small>${h(R.THING_NAMES[t.kind])}, from ${FROM[t.from]}${t.hidden ? ", only you know of it" : ""}${t.now ? `, ${h(t.now)}` : ""}</small><br><small>${R.actionsOfThing(t, s).map(a => h(a.name + ": " + words(a))).join("<br>")}</small><br><button type="button" class="mini" data-im="editThing" data-id="${h(t.id)}">Change</button> ${t.now ? `<button type="button" class="mini" data-im="reset" data-id="${h(t.id)}">As it was</button> ` : ""}<button type="button" class="mini" data-im="removeThing" data-id="${h(t.id)}">Take away</button></li>`).join("")}</ul>` : `<p>Nothing on this map yet.</p>`}${(v.taken || []).length ? `<p class="im-taken"><small>Taken away:</small> ${v.taken.map(t => `<button type="button" class="mini" data-im="restoreThing" data-id="${h(t.id)}">Put back: ${h(t.name)}</button>`).join(" ")}</p>` : ""}`,
      rulings: () => `<p class="hint">These can be tried in every room. Take away what you do not want, and write your own.</p>${dm.edit && dm.edit.what === "action" ? `<form data-im-form="action" class="im-edit"><h4>A ruling of your own</h4>${formHtml(dm.edit.action)}<label>Words players may use for it <input data-words value="${h((dm.edit.action.words || []).join(", "))}" size="40" placeholder="kick, table, flip"></label><div class="hint" data-odds>${oddsForAll(dm.edit.action)}</div><p><button class="go">Save</button> <button type="button" data-im="cancel">Cancel</button></p></form>` : `<button type="button" class="go" data-im="newAction">Write a ruling</button>`}
        <ul class="im-list">${v.actions.map(a => `<li><b>${h(a.name)}</b> <small>${FROM[a.from]}</small><br><small>${h(words(a))}</small>${a.guarded ? `<br><small class="im-warn">${h(a.guarded)}${s.classProtection ? " Not offered while class features are protected." : ""}</small>` : ""}<br>${a.from === "rules" || a.from === "homebrew" ? `<button type="button" class="mini" data-im="without" data-id="${h(a.id)}">Take away</button>` : `<button type="button" class="mini" data-im="editAction" data-id="${h(a.id)}">Change</button>${a.from === "game" ? ` <button type="button" class="mini" data-im="removeAction" data-id="${h(a.id)}">Take away</button>` : ""} <button type="button" class="mini" data-im="toHomebrew" data-id="${h(a.id)}">Copy to my homebrew</button>`}</li>`).join("")}</ul>${s.without.length ? `<p><button type="button" class="mini" data-im="withAll">Bring back the ${s.without.length} you took away</button></p>` : ""}`,
      settings: () => `<div class="im-set">${tick("on", "Players have the button Try Something Cool")}${tick("suggestions", "Suggest what the things on the map allow")}${tick("drawn", "Things drawn in a room, such as a barrel, can be used by themselves")}${tick("freeText", "Players may write their own idea")}
        <label>While a DM is here, <select data-set="approval">${opts([["custom", "ideas without a ruling need my approval"], ["always", "every one needs my approval"], ["never", "none has to wait for me"]], s.approval)}</select></label>
        <label>Without a DM, <select data-set="dmless">${opts([["rules", "rulings that exist decide"], ["off", "nothing can be tried"]], s.dmless)}</select></label>
        <label>Things on the map <select data-set="reuse">${opts([["object", "are used up one by one"], ["free", "can be used again and again"]], s.reuse)}</select></label>
        ${tick("nearMiss", "It half works when a roll is missed by little, where the ruling says how")}${tick("classProtection", "Class features and spells are not given away")}${tick("autoSuccess", "Rulings may work without a roll")}
        <fieldset><legend>Difficulty</legend><div class="im-row">${pairs(R.GRADE_NAMES).map(([k, t]) => `<label>${t} <input data-grade="${k}" value="${h(s.grades[k])}" size="3" inputmode="numeric"></label>`).join("")}</div></fieldset></div>`,
      log: () => (v.log.length ? `<ul class="im-list">${v.log.map(x => `<li><b>${h(x.hero)}</b>: ${h(x.name)}${x.said && x.said !== x.name ? ` <q>${h(x.said)}</q>` : ""}<br><small>${h(x.ruling)}${x.roll !== undefined ? `; rolled ${h(x.roll)}${x.against !== undefined ? ` against ${h(x.against)}` : ""}` : ""}${x.by === "DM" ? "; ruled by the DM" : ""}</small><br>${h(x.outcome)}</li>`).join("")}</ul>` : "<p>Nobody has tried anything yet.</p>")
    };
    bodyOf.innerHTML = datalist + `<div class="monster-tabs" role="tablist">${tab("things", "On this map")}${tab("rulings", "Rulings")}${tab("settings", "Settings")}${tab("log", "What was tried")}</div><p role="status" class="im-warn">${h(dm.note)}</p>${parts[dm.part]()}
      <p class="hint">Everything here is kept in this game. <button type="button" class="mini" data-im="campaign" title="Every new game of this campaign starts with it">Save it in the campaign</button></p>`;
  }
  const doing = async (fn, after = true) => { dm.note = ""; try { const r = await fn(); if (r && r.message) dm.note = r.message; } catch (e) { dm.note = e.message; } if (after) await load(dm.view ? dm.view.map : viewMap()); drawDialog(); };
  const set = a => act({ type: "improvSet", ...a });
  function openDialog(part) { dm.part = part || dm.part; dm.note = ""; dm.edit = null; if (!dialog.open) dialog.showModal(); drawDialog(); load(); }
  bodyOf.addEventListener("change", e => {
    const el = e.target, d = el.dataset;
    if (d.set) return doing(() => set({ settings: { [d.set]: el.type === "checkbox" ? el.checked : el.value } }));
    if (d.grade) return doing(() => set({ settings: { grades: { [d.grade]: el.value } } }));
    if (!dm.edit) return;
    if (d.words !== undefined) { dm.edit.action.words = el.value.split(","); return; }
    if (d.t) { const t = dm.edit.thing; if (el.type === "checkbox") t[d.t] = el.checked; else if (el.value === "") delete t[d.t]; else t[d.t] = el.value; if (d.t === "kind") { for (const k of Object.keys(THING_FIELDS)) delete t[k]; if (t.kind === "custom" && !t.actions) t.actions = [{ name: "", kind: "check", skill: "Athletics", dc: "medium", target: "object", success: [], repeat: "once" }]; drawDialog(); } return; }
    if (d.f) { const holder = dm.edit.what === "thing" ? { get action() { return (dm.edit.thing.actions || [{}])[0]; }, set action(a) { dm.edit.thing.actions = [a]; } } : dm.edit; fieldChanged(el, holder, drawDialog); const o = bodyOf.querySelector("[data-odds]"); if (o && dm.edit.what === "action") o.innerHTML = oddsForAll(dm.edit.action); }
  });
  bodyOf.addEventListener("submit", e => {
    e.preventDefault(); const map = dm.view.map;
    if (dm.edit.what === "action") return doing(async () => { const r = await set({ action: dm.edit.action, replaces: dm.edit.was }); dm.edit = null; return r; });
    if (!Number.isFinite(dm.edit.thing.x)) { dm.note = "Click its place on the map first."; return drawDialog(); }
    return doing(async () => { const t = { ...dm.edit.thing }; if (t.kind !== "custom" && !(t.actions || []).length) delete t.actions; await set({ map, thing: t }); dm.edit = null; });
  });
  dialog.addEventListener("click", e => {
    const b = e.target.closest("button[data-im]"); if (!b) return; const what = b.dataset.im, id = b.dataset.id, v = dm.view, map = v && v.map;
    if (what === "close") return dialog.close();
    if (what === "tab") { dm.part = b.dataset.part; dm.edit = null; dm.note = ""; return drawDialog(); }
    if (what === "cancel") { dm.edit = null; return drawDialog(); }
    if (what === "newThing") { dm.edit = { what: "thing", thing: { kind: "swing", name: "" } }; return drawDialog(); }
    if (what === "editThing") { const { from, now, ...t } = v.things.find(t => t.id === id); dm.edit = { what: "thing", thing: JSON.parse(JSON.stringify(t)) }; return drawDialog(); }
    if (what === "newAction") { dm.edit = { what: "action", action: { name: "", kind: "check", skill: "Athletics", dc: "medium", cost: "action", target: "creature", range: 5, success: [], repeat: "repeat" } }; return drawDialog(); }
    if (what === "editAction") { const { from, key, guarded, ...a } = v.actions.find(a => a.id === id); dm.edit = { what: "action", action: JSON.parse(JSON.stringify(a)), was: from === "game" ? id : undefined }; return drawDialog(); }
    if (what === "removeThing") return doing(() => set({ map, removeThing: id }));
    if (what === "restoreThing") return doing(() => set({ map, restoreThing: id }));
    if (what === "toHomebrew") return doing(async () => { const { id: _i, key, from, guarded, name, say, source, ...ruling } = v.actions.find(a => a.id === id), r = await fetch("/api/builder/mechanic", { method: "POST", headers: headers(), body: JSON.stringify({ name, data: { ruling, ...(say ? { text: say } : {}) } }) }); if (!r.ok) throw Error(await refusalText(r)); return { message: `${name} is in your homebrew now. From there it can go into any game or campaign.` }; }, false);
    if (what === "removeAction") return doing(() => set({ removeAction: id }));
    if (what === "reset") return doing(() => set({ map, reset: id }));
    if (what === "without") return doing(() => set({ settings: { without: [...v.settings.without, id] } }));
    if (what === "withAll") return doing(() => set({ settings: { without: [] } }));
    if (what === "place" || what === "placeTo") return placing(what === "placeTo" ? "to" : "at");
    if (what === "campaign") return doing(async () => { const r = await fetch("/api/creator/improvised", { method: "POST", headers: headers(), body: "{}" }); if (!r.ok) throw Error(await refusalText(r)); return { message: "Saved in the campaign: every new game made from this copy starts with it." }; });
  });
  // the DM's next press on the map is the place
  function placing(what) { dm.placing = what; dialog.close(); const stage = $("#stage"); if (stage) stage.classList.toggle("pinning", !!what); toast(what === "to" ? "Click where it ends. Esc cancels." : "Click where it is. Esc cancels."); }
  function placed(p) { const what = dm.placing; dm.placing = null; const stage = $("#stage"); if (stage) stage.classList.remove("pinning"); if (p && dm.edit) { if (what === "to") dm.edit.thing.to = p; else Object.assign(dm.edit.thing, p); } dialog.showModal(); drawDialog(); }
  const stage = $("#stage"); if (stage) stage.addEventListener("pointerdown", e => {
    if (!dm.placing || (e.pointerType === "mouse" && e.button !== 0)) return; const r = $("#map").getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    e.preventDefault(); e.stopImmediatePropagation(); if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return toast("Click on the picture of the map."); placed({ x, y });
  }, true);
  document.addEventListener("keydown", e => { if (dm.placing && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); placed(null); } }, true);
  document.addEventListener("click", e => { const b = e.target.closest("button[data-improv-dm]"); if (b) openDialog(b.dataset.improvDm); });

  // called when the state on screen was drawn (fight.js render)
  function render() {
    if (isDM()) { if (mine) close(); drawAsks(); const map = viewMap(); if (map && dm.sig !== map + connection) { dm.sig = map + connection; load(map); } else marks(); return; }
    if (!mine) { marks(); return; }
    if (signature() !== mine.sig) look();
  }
  return { ...api, open, close, render, openDialog };
})();
