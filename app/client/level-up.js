// Diabolic VTT - a hero's own level-up, and "Add from the rulebooks" (server.js levelMine and sheetAdd; engine/level-up.js,
// engine/hero-add.js). No DM is asked.
//   Level up   when the hero the screen plays has enough experience, the screen says so once; the level-up screen shows what
//              the level gives and asks only what the rules leave to the player, each question with its answer already
//              chosen, so "Choose for me" (or just "Level up!") always works.
//   Add        a list to search (features of the hero's classes, feats, spells, skills, languages) and a small form to write
//              something by hand from a rulebook the table owns, with a link to those books. What was added can be removed.
// The server works everything out; this file draws what it answers and sends back what was chosen. All text is put on the
// page as text.
const LevelUpView = (() => {
  const node = typeof module === "object" && module && module.exports;
  const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const q = s => document.querySelector(s);
  const KIND_NAMES = { feature: "Feature", feat: "Feat", spell: "Spell", skill: "Skill", language: "Language", proficiency: "Tool or other proficiency", other: "Something else" };
  const signed = n => (n >= 0 ? "+" : "") + n;

  // ---------- drawing (plain functions of the data, so they can be tested without a page) ----------
  // what the level gives without asking
  function gainsHtml(p) {
    const rows = [`<li><b>Hit points</b> ${h(p.hp.from)} → ${h(p.hp.to)}${p.hp.die ? ` <small>(a d${h(p.hp.die)} hit die more)</small>` : ""}</li>`];
    if (p.proficiency.to !== p.proficiency.from) rows.push(`<li><b>Proficiency bonus</b> ${h(signed(p.proficiency.from))} → ${h(signed(p.proficiency.to))}</li>`);
    for (const f of p.features) rows.push(`<li><b>${h(f.name)}</b>${f.uses ? ` <small>(${h(f.uses.max)} per ${f.uses.recharge === "long-rest" ? "long rest" : "rest"})</small>` : ""}${f.note ? `<br><span class="lv-note">${h(f.note)}</span>` : ""}</li>`);
    for (const s of p.scaling) rows.push(`<li><b>${h(s.label)}</b> ${s.from ? h(s.from) + " → " : ""}${h(s.to)}</li>`);
    if (p.slots) rows.push(`<li><b>Spell slots</b> ${h(p.slots.to.join(", "))}</li>`);
    return `<ul class="lv-gains">${rows.join("")}</ul>` + (p.reminders.length ? `<ul class="lv-remind">${p.reminders.map(r => `<li>${h(r)}</li>`).join("")}</ul>` : "");
  }
  // one question. picked: what is chosen now (the default at first).
  function choiceHtml(c, picked, filter) {
    const head = `<legend>${h(c.title)}${c.count > 1 ? ` <small>(choose ${h(c.count)})</small>` : ""}</legend>${c.hint ? `<p class="hint">${h(c.hint)}</p>` : ""}`;
    if (c.kind === "asi") {
      const feat = picked && picked.feat !== undefined, asi = (picked && picked.asi) || {}, spread = Object.entries(asi).flatMap(([k, n]) => Array(n).fill(k));
      const select = (i) => `<select data-lv="asi" data-i="${i}" aria-label="${i ? "Second" : "First"} point">${c.abilities.map(a => `<option value="${h(a.id)}"${spread[i] === a.id ? " selected" : ""}${a.score >= 20 ? " disabled" : ""}>${h(a.name)} (${h(a.score)})</option>`).join("")}</select>`;
      const typed = feat && typeof picked.feat === "object" ? picked.feat : null;
      return `<fieldset class="lv-choice" data-key="${h(c.key)}">${head}
        <label class="lv-opt"><input type="radio" name="lv-asi" data-lv="mode" value="asi"${feat ? "" : " checked"}> <span><b>Raise ability scores</b><small>+1 to ${select(0)} and +1 to ${select(1)} (the same one twice gives +2)</small></span></label>
        <label class="lv-opt"><input type="radio" name="lv-asi" data-lv="mode" value="feat"${feat ? " checked" : ""}> <span><b>Take a feat instead</b><small>
          <select data-lv="feat" aria-label="Feat"><option value="">A feat from my rulebook...</option>${c.feats.map(f => `<option value="${h(f.id)}"${feat && picked.feat === f.id ? " selected" : ""}>${h(f.name)}</option>`).join("")}</select>
          <input data-lv="featName" maxlength="80" placeholder="Feat name" value="${h(typed ? typed.name : "")}" aria-label="Feat name"> <input data-lv="featNote" maxlength="400" placeholder="What it does, in a line" value="${h(typed ? typed.note || "" : "")}" aria-label="What the feat does"></small></span></label></fieldset>`;
    }
    const chosen = Array.isArray(picked) ? picked : [], other = picked && !Array.isArray(picked) && picked.other ? picked.other : "", type = c.count > 1 ? "checkbox" : "radio";
    const words = String(filter || "").toLowerCase(), found1 = c.options.filter(o => !words || chosen.includes(o.id) || (o.name + " " + (o.note || "")).toLowerCase().includes(words));
    // in a long list what is ticked comes first, so the player sees what was chosen for them
    const shown = c.options.length > 12 ? [...found1.filter(o => chosen.includes(o.id)), ...found1.filter(o => !chosen.includes(o.id))] : found1;
    const opt = o => `<label class="lv-opt"><input type="${type}" name="lv-${h(c.key)}" data-lv="pick" value="${h(o.id)}"${chosen.includes(o.id) ? " checked" : ""}> <span><b>${h(o.name)}</b>${o.note ? `<small>${h(o.note)}</small>` : ""}${
      o.features && chosen.includes(o.id) ? `<small>${o.features.map(f => `<b>${h(f.name)}</b>${f.note ? ": " + h(f.note) : ""}`).join("<br>")}</small>` : ""}</span></label>`;
    return `<fieldset class="lv-choice" data-key="${h(c.key)}"${c.ifSubclass ? ` data-if="${h(c.ifSubclass)}"` : ""}>${head}
      ${c.options.length > 12 ? `<input type="search" data-lv="filter" placeholder="Search" value="${h(filter || "")}" aria-label="Search ${h(c.title)}">` : ""}
      <div class="lv-opts">${shown.slice(0, 60).map(opt).join("")}${shown.length > 60 ? `<p class="hint">${shown.length - 60} more: type in the search box.</p>` : ""}</div>
      ${c.kind === "subclass" ? `<label class="lv-other">Not in the list? Write its name: <input data-lv="other" maxlength="60" value="${h(other)}" placeholder="From my rulebook"></label>` : ""}</fieldset>`;
  }
  function planHtml(p, picks, filters, books) {
    const sub = picks.subclass, subId = Array.isArray(sub) ? sub[0] : null;
    // which class grows: asked of a hero of several classes, and of one that is taking a new class; any hero may add a class
    // (a small line under the choice, out of a young player's way)
    const adds = Array.isArray(p.adds) ? p.adds : [], several = p.classes.length > 1 || p.adding;
    const addBox = adds.length || p.adding ? `<details class="lv-add"${p.adding ? " open" : ""}><summary>Add a new class</summary><label>The new class: <select data-lv="add" aria-label="The new class"><option value="">(none: grow ${h(p.classes.length > 1 ? "a class above" : p.classes[0] ? p.classes[0].name : "my class")})</option>${[...(p.adding ? [{ classId: p.classId, name: p.className }] : []), ...adds].map(c => `<option value="${h(c.classId)}"${p.adding && c.classId === p.classId ? " selected" : ""}${c.off ? " disabled" : ""}>${h(c.name)}${c.off ? " (not yet)" : ""}</option>`).join("")}</select></label>${adds.some(c => c.off) ? `<ul class="lv-off">${adds.filter(c => c.off).map(c => `<li><b>${h(c.name)}</b>: ${h(c.off.replace(/^Not yet: /, ""))}</li>`).join("")}</ul>` : ""}<p class="hint">For players who know the rules: the hero takes level 1 in another class and gets that class's first features and spells.</p></details>` : "";
    const classes = (several ? `<fieldset class="lv-choice"><legend>Which class grows?</legend><div class="lv-opts">${p.classes.map(c => `<label class="lv-opt"><input type="radio" name="lv-class" data-lv="class" value="${h(c.classId)}"${c.classId === p.classId ? " checked" : ""}> <span><b>${h(c.name)}</b><small>now level ${h(c.level)}</small></span></label>`).join("")}</div></fieldset>` : "") + addBox;
    const asked = p.choices.filter(c => !c.ifSubclass || c.ifSubclass === subId);
    return `<p class="lv-lead">${h(p.name)} reaches <b>level ${h(p.to)}</b>${p.classId ? ` (${h(p.className)} ${h(p.classLevel)})` : ""}.</p>${classes}
      <h4>You get</h4>${gainsHtml(p)}
      ${asked.length ? `<h4>You choose</h4><p class="hint">Everything is already chosen for you. Change what you like, then press Level up!</p>${asked.map(c => choiceHtml(c, picks[c.key], filters[c.key])).join("")}` : ""}
      ${booksHtml(books)}`;
  }
  const booksHtml = books => (books && books.length ? `<p class="lv-books">Read it in the rulebooks: ${books.map(b => `<a href="${h(b.url)}" target="_blank" rel="noopener">${h(b.name)}</a>`).join(" · ")}</p>` : "");
  // the pick list of "Add from the rulebooks", narrowed by kind and by what was typed
  function found(list, kind, words) {
    const w = String(words || "").trim().toLowerCase();
    return list.filter(o => (!kind || o.kind === kind) && (!w || (o.name + " " + (o.note || "") + " " + (o.from || "")).toLowerCase().includes(w)))
      .sort((a, b) => (!!a.other - !!b.other) || ((b.mine === true) - (a.mine === true)) || 0);
  }
  function addHtml(o, ui, books) {
    const kinds = ["", "feature", "feat", "spell", "skill", "language"], hits = found(o.list, ui.kind, ui.words);
    const row = x => `<div class="lv-row"><span><b>${h(x.name)}</b> <small>${h(KIND_NAMES[x.kind] || x.kind)}${x.from ? " · " + h(x.from) : ""}${x.note ? " · " + h(x.note) : ""}</small></span><button type="button" class="mini" data-add="${h(x.ref)}">Add</button></div>`;
    return `<p class="hint">Search what the game knows, or write it yourself from your rulebook. It goes on ${h(o.name || "your hero")}'s sheet.</p>
      <div class="lv-kinds" role="group" aria-label="Kind">${kinds.map(k => `<button type="button" class="mini${ui.kind === k ? " on" : ""}" data-kind="${k}" aria-pressed="${ui.kind === k}">${k ? h(KIND_NAMES[k]) + "s" : "Everything"}</button>`).join("")}</div>
      <input type="search" id="addSearch" placeholder="Search by name" value="${h(ui.words)}" aria-label="Search">
      <div id="addList">${hits.slice(0, 30).map(row).join("") || `<p class="hint">Nothing by that name. Write it yourself below.</p>`}${hits.length > 30 ? `<p class="hint">${hits.length - 30} more: type more of the name.</p>` : ""}</div>
      <details id="addHand"${ui.hand ? " open" : ""}><summary><b>Not in the list? Write it yourself</b></summary>
        <label>What is it? <select id="addKind">${Object.entries(KIND_NAMES).map(([k, n]) => `<option value="${k}">${h(n)}</option>`).join("")}</select></label>
        <label>Name <input id="addName" maxlength="80" placeholder="As the book calls it"></label>
        <label>What it does <input id="addNote" maxlength="400" placeholder="In a line or two, in your own words"></label>
        <label data-for="feature feat spell other">How many times can you use it? <input id="addUses" type="number" min="0" max="20" placeholder="leave empty: always"> <select id="addRest" aria-label="They come back after"><option value="long-rest">per long rest</option><option value="short-or-long-rest">per short rest</option></select></label>
        <label data-for="spell">Spell level <select id="addLevel">${Array.from({ length: 10 }, (_, i) => `<option value="${i}">${i ? "Level " + i : "Cantrip"}</option>`).join("")}</select></label>
        <label data-for="skill"><input id="addExpert" type="checkbox"> Expertise (the bonus counts double)</label>
        <button type="button" id="addHandGo" class="go">Add it to my hero</button></details>
      ${booksHtml(books)}
      <p id="addSaid" role="status" class="hint">${h(ui.said || "")}</p>
      ${o.added.length ? `<h4>Added to this hero</h4>${o.added.map(x => `<div class="lv-row"><span><b>${h(x.name)}</b> <small>${h(KIND_NAMES[x.kind] || x.kind)}${x.uses ? " · " + h(x.uses.max) + " uses" : ""}${x.note ? " · " + h(x.note) : ""}</small></span><button type="button" class="mini" data-remove="${h(x.key)}">Remove</button></div>`).join("")}` : ""}`;
  }
  // what the level-up screen sends: the picks as the form shows them
  function readPicks(body, p, picks) {
    const out = { ...picks };
    for (const set of body.querySelectorAll("fieldset[data-key]")) {
      const key = set.dataset.key, c = p.choices.find(x => x.key === key); if (!c) continue;
      if (c.kind === "asi") {
        const mode = (set.querySelector('[data-lv="mode"]:checked') || {}).value;
        if (mode === "feat") {
          const id = set.querySelector('[data-lv="feat"]').value, name = set.querySelector('[data-lv="featName"]').value.trim(), note = set.querySelector('[data-lv="featNote"]').value.trim();
          out[key] = id ? { feat: id } : name ? { feat: { name, ...(note ? { note } : {}) } } : picks[key];
        } else { const asi = {}; for (const s of set.querySelectorAll('[data-lv="asi"]')) asi[s.value] = (asi[s.value] || 0) + 1; out[key] = { asi }; }
        continue;
      }
      const other = set.querySelector('[data-lv="other"]'), boxes = [...set.querySelectorAll('[data-lv="pick"]')], shown = new Set(boxes.map(b => b.value));
      if (other && other.value.trim()) { out[key] = { other: other.value.trim() }; continue; }
      const kept = (Array.isArray(picks[key]) ? picks[key] : []).filter(id => !shown.has(id)); // chosen, but hidden by the search
      out[key] = [...kept, ...boxes.filter(b => b.checked).map(b => b.value)].slice(0, c.count);
    }
    return out;
  }
  // is this hero on a map where a fight is going on?
  const inFight = (state, sheetId) => (state.tokens || []).some(t => t.sheetId === sheetId && !!(state.init || {})[t.map]);
  const api = { gainsHtml, choiceHtml, planHtml, addHtml, found, readPicks, inFight, KIND_NAMES };
  if (node) { module.exports = api; return api; }

  // ---------- the page ----------
  const ask = async action => {
    try {
      const r = await send({ ...action, connection });
      if (!r.ok) return { error: (await refusalText(r)).trim() || "That could not be done." };
      return r.status === 200 ? await r.json().catch(() => ({})) : {};
    } catch { return { error: "Connection failed. Try again." }; }
  };
  const books = () => (typeof catalog === "object" && catalog && catalog.books) || [];
  const say = (text, cls) => { if (typeof toast === "function" && text) toast(text, cls); };
  let plan = null, picks = {}, filters = {}, busy = false;
  const told = new Set(); // "you can level up" was said for this hero and level

  function draw() {
    q("#levelTitle").textContent = plan ? `Level ${plan.to}!` : "Level up";
    q("#levelBody").innerHTML = plan ? planHtml(plan, picks, filters, books()) : `<p class="hint">Working it out...</p>`;
    q("#levelAuto").hidden = !plan || !plan.choices.length;
  }
  async function load(sheetId, classId, add) {
    plan = null; draw();
    const r = await ask({ type: "levelMine", sheetId, preview: true, ...(classId ? { classId } : {}), ...(add ? { add: true } : {}) });
    if (r.error || r.message || !r.plan) { q("#levelDialog").close(); say(r.error || r.message || "You cannot level up yet.", "bad"); return; }
    plan = r.plan; picks = Object.fromEntries(plan.choices.map(c => [c.key, c.picked])); filters = {};
    draw();
  }
  function open(sheetId) {
    const d = q("#levelDialog"); if (!d) return;
    if (!d.open) d.showModal();
    load(sheetId);
  }
  async function go(auto) {
    if (!plan || busy) return; busy = true; q("#levelGo").disabled = true;
    const body = q("#levelBody"), sent = auto ? {} : readPicks(body, plan, picks), id = plan.sheetId;
    const r = await ask({ type: "levelMine", sheetId: id, classId: plan.classId, picks: sent, ...(plan.adding ? { add: true } : {}) });
    busy = false; q("#levelGo").disabled = false;
    if (r.error) return say(r.error, "bad");
    if (r.level === undefined) return say(r.message || "You cannot level up yet.", "bad");
    say(r.message);
    if (r.again) return load(id); // enough experience for another level: the next one straight away
    q("#levelDialog").close();
  }
  // The hero this screen plays has enough experience: said once for each level, with the way in.
  // While a level is owed, a "Level up!" button stays at the top of the player's screen: the way back after "Later".
  function topButton(sheet, ready) {
    let b = q("#levelNow");
    if (!ready) { if (b) b.hidden = true; return; }
    if (!b) {
      b = document.createElement("button"); b.type = "button"; b.id = "levelNow"; b.className = "go level-now"; b.textContent = "Level up!";
      b.title = "Your hero can gain a level"; b.addEventListener("click", () => { if (b.dataset.sheet) open(b.dataset.sheet); });
      document.body.appendChild(b);
    }
    b.dataset.sheet = sheet.id; b.hidden = false;
  }
  function check(sheet) {
    const player = typeof PartyLedger === "object" && typeof isDM === "function" && !isDM();
    topButton(sheet, !!(player && sheet && (PartyLedger.xpView(sheet) || {}).ready));
    if (!sheet || !player) return;
    const x = PartyLedger.xpView(sheet), key = sheet.id + ":" + sheet.level;
    if (!x || !x.ready || told.has(key) || (q("#levelDialog") || {}).open) return;
    // not in the middle of a fight: the screen opens by itself once the hero's map has no fight (the button is there all the while)
    if (typeof state === "object" && state && inFight(state, sheet.id)) return;
    told.add(key); open(sheet.id);
  }

  // ----- Add from the rulebooks -----
  let adding = null, options = null, ui = { kind: "", words: "", hand: false, said: "" };
  function drawAdd() {
    const body = q("#addBody"), sheet = adding && state.sheets.find(s => s.id === adding);
    body.innerHTML = options ? addHtml({ ...options, name: sheet ? sheet.name : "" }, ui, books()) : `<p class="hint">Loading...</p>`;
    handKind();
  }
  function handKind() {
    const k = (q("#addKind") || {}).value;
    document.querySelectorAll("#addHand [data-for]").forEach(l => { l.hidden = !l.dataset.for.split(" ").includes(k); });
  }
  async function loadAdd() {
    const r = await ask({ type: "sheetAdd", id: adding, op: "options" });
    if (r.error || !r.options) { q("#addDialog").close(); say(r.error || "That could not be opened.", "bad"); return; }
    options = r.options; drawAdd();
  }
  function openAdd(sheetId) {
    const d = q("#addDialog"); if (!d) return;
    adding = sheetId; options = null; ui = { kind: "", words: "", hand: false, said: "" };
    if (!d.open) d.showModal();
    drawAdd(); loadAdd();
  }
  async function change(action) {
    if (busy) return; busy = true;
    const said = q("#addSaid"); if (said) said.textContent = "Working...";
    const r = await ask({ type: "sheetAdd", id: adding, ...action });
    busy = false;
    ui.said = r.error || r.message || "";
    if (r.done && options) options.added = r.added || [];
    if (r.error || !r.done) say(ui.said, "bad");
    drawAdd();
  }
  function decorateSheet(s) {
    const tools = document.querySelector("#sheetBody .sh-tools");
    if (!tools || !s || s.role || tools.querySelector("#shAdd")) return;
    const mine = typeof mySheet === "function" ? mySheet(s) : true, dm = typeof isDM === "function" && isDM();
    if (!mine && !dm) return;
    const ready = !dm && typeof PartyLedger === "object" && (PartyLedger.xpView(s) || {}).ready;
    tools.insertAdjacentHTML("afterbegin", `${ready ? `<button type="button" id="shLevel" class="edit go" title="You have enough experience for the next level">Level up!</button>` : ""}<button type="button" id="shAdd" class="edit" title="Add a feature, feat, spell, skill or language from the game's lists or from your own rulebook">Add from the rulebooks</button>`);
    tools.querySelector("#shAdd").onclick = () => openAdd(s.id);
    if (ready) tools.querySelector("#shLevel").onclick = () => open(s.id);
  }

  function attach() {
    const d = q("#levelDialog"), a = q("#addDialog"); if (!d || !a) return;
    q("#levelClose").onclick = () => d.close();
    q("#levelGo").onclick = () => go(false);
    q("#levelAuto").onclick = () => go(true);
    q("#levelBody").addEventListener("change", e => {
      const t = e.target; if (!plan || !t.dataset) return;
      if (t.dataset.lv === "class") return load(plan.sheetId, t.value);
      if (t.dataset.lv === "add") return t.value ? load(plan.sheetId, t.value, true) : load(plan.sheetId);
      if (t.dataset.lv === "filter") return;
      // a count of several: no more than that many ticked
      const set = t.closest("fieldset[data-key]"), c = set && plan.choices.find(x => x.key === set.dataset.key);
      if (c && t.dataset.lv === "pick" && t.type === "checkbox" && t.checked && set.querySelectorAll('[data-lv="pick"]:checked').length > c.count) { t.checked = false; say(`Choose ${c.count}. Untick one first.`); return; }
      if (c && (t.dataset.lv === "feat" || t.dataset.lv === "featName")) { const m = set.querySelector('[data-lv="mode"][value="feat"]'); if (m) m.checked = true; }
      picks = readPicks(q("#levelBody"), plan, picks);
      if (c && c.kind === "subclass") draw(); // its features, and the questions that belong to it
    });
    q("#levelBody").addEventListener("input", e => {
      const t = e.target; if (!plan || t.dataset.lv !== "filter") return;
      const set = t.closest("fieldset[data-key]"), key = set.dataset.key;
      picks = readPicks(q("#levelBody"), plan, picks); filters[key] = t.value; draw();
      const again = q(`#levelBody fieldset[data-key="${CSS.escape(key)}"] [data-lv="filter"]`); if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
    });
    q("#addClose").onclick = () => a.close();
    q("#addBody").addEventListener("input", e => {
      if (e.target.id !== "addSearch") return;
      ui.words = e.target.value; drawAdd();
      const again = q("#addSearch"); again.focus(); again.setSelectionRange(again.value.length, again.value.length);
    });
    q("#addBody").addEventListener("change", e => { if (e.target.id === "addKind") handKind(); });
    q("#addBody").addEventListener("toggle", e => { if (e.target.id === "addHand") ui.hand = e.target.open; }, true);
    q("#addBody").addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.kind !== undefined) { ui.kind = b.dataset.kind; return drawAdd(); }
      if (b.dataset.add) return change({ op: "add", entry: { ref: b.dataset.add } });
      if (b.dataset.remove) return change({ op: "remove", key: b.dataset.remove });
      if (b.id === "addHandGo") {
        const uses = Number(q("#addUses").value), kind = q("#addKind").value;
        ui.hand = true;
        return change({ op: "add", entry: { kind, name: q("#addName").value, note: q("#addNote").value, ...(Number.isInteger(uses) && uses > 0 ? { uses: { max: uses, recharge: q("#addRest").value } } : {}),
          ...(kind === "spell" ? { level: Number(q("#addLevel").value) } : {}), ...(kind === "skill" && q("#addExpert").checked ? { expertise: true } : {}) } });
      }
    });
  }
  if (typeof document === "object") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attach); else attach(); }
  return { ...api, open, openAdd, check, decorateSheet };
})();
if (typeof module === "object" && module && module.exports) module.exports = LevelUpView;
