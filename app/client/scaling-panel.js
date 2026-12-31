"use strict";
// Diabolic VTT - the DM's monster scaling in a game (docs/monster-scaling.md): a dialog with two parts, the settings (whether scaling is on, the
// difficulty, and each monster's own numbers and how many come) for the saved game or for the map on screen, and a mixed encounter to build here or
// to keep as the map's own. In a Create session both are the campaign's, and every new game of it starts with them.
// On a monster's token card: change this one creature. The server checks, rolls and keeps everything; this only asks and shows.
(function () {
  const M = MonsterScaling, F = ScalingForm, Spawn = EncounterSpawn, NEW = { schemaVersion: M.SCHEMA };
  const html = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const dialog = document.createElement("dialog"); dialog.id = "scalingDialog"; dialog.className = "gv-dialog scaling-dialog"; dialog.setAttribute("aria-labelledby", "scalingTitle");
  dialog.innerHTML = `<header><b id="scalingTitle">Monster scaling</b> <button type="button" data-do="close">Close</button></header><div class="gv-body"></div>`; document.body.appendChild(dialog);
  const body = dialog.querySelector(".gv-body"), q = s => body.querySelector(s);
  let view = null, part = "settings", scope = "game", chosen = "", mount = null, draft = null, note = "", bad = false, entries = [], fight = { difficulty: "", hidden: true, start: "arrive" };
  const headers = () => ({ "Content-Type": "application/json", "X-Connection": connection });
  async function ask(path, input) {
    const r = await fetch(path, { method: input ? "POST" : "GET", cache: "no-store", headers: headers(), body: input ? JSON.stringify(input) : undefined }), out = await r.json().catch(() => null);
    if (!r.ok) throw Error((out && out.error && out.error.message) || "The server did not answer. Try again."); return out;
  }
  async function act(a) {
    const r = await fetch("/api/action", { method: "POST", headers: headers(), body: JSON.stringify({ who: me.name, role: me.role, connection, ...a }) }), text = await r.text(); let out = null; try { out = JSON.parse(text); } catch {}
    if (!r.ok) throw Error((out && out.error && out.error.message) || text || "The server did not answer. Try again."); return out;
  }
  const say = (text, wrong) => { note = text; bad = !!wrong; const p = q("[data-note]"); if (p) { p.textContent = text; p.classList.toggle("bad", bad); } if (!view) draw(); };
  const doing = fn => Promise.resolve().then(fn).catch(e => say(e.message, true));
  const here = () => viewMap(), room = () => (view.rooms.find(r => r.url === here()) || { name: "this map", level: view.level, heroes: view.heroes });
  const heroes = () => Math.min(12, Math.max(1, room().heroes || 1));
  const own = (at = scope) => (at === "campaign" ? view.campaign : at === "map" ? view.maps[here()] : view.game) || null, whole = () => M.merge(view.campaign, view.game, view.maps[here()]);
  const many = name => { const { count: times, most } = M.difficulty(name, whole().presets); return { times, most }; }; // a difficulty's part in how many come
  const nameOf = id => (view.monsters.find(m => m.id === id) || {}).name || id.split(":").pop();
  const FROM = { campaign: "campaign", homebrew: "homebrew", srd: "free rules" };
  // two monsters may share a name (the Halloween goblin and the free rules'): the list says where each is from
  const label = m => m.name + " (" + (m.by || FROM[m.from]) + ")", find = text => { const t = String(text).trim().toLowerCase(); return view.monsters.find(m => label(m).toLowerCase() === t) || view.monsters.find(m => m.name.toLowerCase() === t); };
  const opts = (list, v) => list.map(([k, t]) => `<option value="${html(k)}"${k === v ? " selected" : ""}>${html(t)}</option>`).join("");
  const times = n => Math.round(n * 100) + "%";

  // ---------- drawing ----------
  function draw(focus) {
    if (!view) { body.innerHTML = `<p data-note role="status">${html(note || "Loading...")}</p>${bad ? `<p><button type="button" data-do="reload">Try again</button></p>` : ""}`; return; }
    mount = null;
    body.innerHTML = `<div class="monster-tabs" role="tablist"><button type="button" role="tab" data-part="settings" aria-selected="${part === "settings"}">Settings</button><button type="button" role="tab" data-part="encounter" aria-selected="${part === "encounter"}">Build an encounter</button></div>
      <p data-note role="status" class="${bad ? "bad" : ""}">${html(note)}</p>${part === "settings" ? settingsHtml() : encounterHtml()}<datalist id="scalingMonsters">${view.monsters.map(m => `<option value="${html(label(m))}">`).join("")}</datalist>`;
    if (part === "settings" && chosen && draft) drawMonster();
    if (focus) { const f = q(focus); if (f) f.focus(); }
  }
  function settingsHtml() {
    const o = own() || {}, all = whole(), D = M.difficulty(all.difficulty, all.presets), mode = o.mode || "", up = scope === "campaign" ? "" : scope === "map" ? "as in the saved game" : view.campaign ? "as the campaign says" : "", set = Object.keys(o.monsters || {});
    return `<div class="sc-row"><label>These settings are for <select data-set="scope">${opts([...(view.authoring ? [["campaign", "this campaign: every new game starts with them"]] : []), ["game", view.authoring ? "this Create session only" : "this saved game"], ["map", "this map only: " + room().name]], scope)}</select></label></div>
      <fieldset><legend>Scaling</legend><label><select data-set="mode" aria-label="Scaling">${opts([...(up ? [["", up + " (" + M.MODES[all.mode].toLowerCase() + ")"]] : []), ["authored", "Off, except for monsters made with scaling"], ["custom", "On, with my settings"], ["off", "Off for every monster"]], mode || (up ? "" : "authored"))}</select></label>
      <p class="hint">${all.mode === "custom" ? "Your settings below count when a fight begins, and when you build an encounter." : all.mode === "off" ? "Every monster has the numbers it was made with. Monsters of the Halloween and Christmas campaigns keep growing with the party, as they always did." : "Every monster plays as it was made. Turn scaling on to use a difficulty or numbers of your own."} A monster already in a fight keeps its numbers.</p></fieldset>
      ${all.mode !== "custom" ? "" : `<fieldset><legend>Difficulty</legend><div class="sc-row"><label>Difficulty <select data-set="difficulty">${opts([["", up || "none chosen"], ...Object.entries(M.DIFFICULTY)], o.difficulty || "")}</select></label>
        ${!all.difficulty ? "" : [["count", "How many come"], ["hp", "Hit points"], ["damage", "Damage"]].map(([k, l]) => `<label>${l} (%) <input data-preset="${k}" value="${Math.round(D[k] * 100)}" size="4" inputmode="numeric" aria-label="${l}, in percent"></label>`).join("") + `<label>At most, per hero <input data-preset="most" value="${D.most || ""}" size="4" inputmode="decimal" placeholder="no limit"></label>`}</div>
        <p class="hint">${!all.difficulty ? "Without a difficulty, only the monsters below change." : `${html(M.DIFFICULTY[D.name])} now. Armor class, to hit, save DC and the number of attacks stay as they are. The three multiply each other: ${html(M.DIFFICULTY[D.name])} fights are about ${times(D.count * D.hp)} of the hit points and ${times(D.count * D.damage)} of the damage in all. The limit per hero is rounded up for the whole party, and holds where a monster has no limit of its own. Bosses and exact numbers keep theirs.`}</p></fieldset>
      <fieldset><legend>One monster</legend><form data-form="pick" class="sc-row"><label>Monster <input list="scalingMonsters" data-pick value="${html(chosen ? labelOf(chosen) : "")}" placeholder="Type a name" autocomplete="off"></label><button>Open</button></form>
        ${set.length ? `<ul class="sc-set">${set.map(id => `<li><button type="button" class="mini" data-open="${html(id)}">${html(nameOf(id))}</button> <small>${html(summary(o.monsters[id]))}</small></li>`).join("")}</ul>` : ""}<div id="scalingOne"></div></fieldset>`}`;
  }
  const unset = () => (scope === "campaign" ? "not set" : "as the campaign says");
  const labelOf = id => { const m = view.monsters.find(m => m.id === id); return m ? label(m) : nameOf(id); };
  const summary = m => [m.mode === "fixed" ? "fixed stat block" : m.scaling && m.scaling.enabled ? M.METHODS[m.scaling.method].toLowerCase() : "", m.spawn ? Spawn.words(m.spawn) : ""].filter(Boolean).join("; ") || "nothing set";
  function drawMonster() {
    const at = q("#scalingOne"); if (!at) return;
    at.innerHTML = `<h4>${html(labelOf(chosen))}</h4><label><input type="checkbox" data-one="fixed"${draft.mode === "fixed" ? " checked" : ""}> Always a fixed stat block</label><div data-one-form></div>
      <fieldset><legend>How many come</legend><div data-one-spawn>${F.spawnHtml(draft.spawn, unset())}</div><div data-one-chances></div></fieldset>
      <p><button type="button" data-do="saveOne">Save for ${html(nameOf(chosen))}</button> ${(own() || {}).monsters && own().monsters[chosen] ? `<button type="button" class="ghost" data-do="dropOne">Take these settings away</button>` : ""}</p>`;
    if (draft.mode !== "fixed") mount = F.mount(at.querySelector("[data-one-form]"), { base: () => draft.base, scaling: draft.scaling, heroes: heroes(), level: room().level, onChange: (s, ok) => { draft.scaling = s; draft.ok = ok; } });
    chances();
  }
  const chances = () => { const at = q("[data-one-chances]"); if (at) at.innerHTML = F.spawnPreview(draft.spawn, { heroes: heroes(), level: room().level, ...many(whole().difficulty) }); };
  async function open(id) {
    const p = await ask("/api/scaling/preview", { monster: id, map: here(), profile: true }), mine = ((own() || {}).monsters || {})[id] || {};
    chosen = id; draft = { base: CreatureProfiles.check(p.profile), mode: mine.mode, scaling: mine.scaling || p.own || null, spawn: mine.spawn || null, ok: true }; note = ""; draw("#scalingOne select");
  }
  // ---------- an encounter ----------
  // The one kept for the map on screen (settings.encounters, by the map's name): in the campaign in a Create session, else in the saved game.
  const keeps = () => (view.authoring ? "campaign" : "game"), known = () => view.rooms.some(r => r.url === here()), saved = () => (known() && whole().encounters[room().name]) || null;
  const startsAs = e => (e && e.start === "arrive" ? "when the first heroes get there" : "when you build it");
  function fill() { const e = saved(); if (!e) return; entries = JSON.parse(JSON.stringify(e.entries)).map(x => ({ ...x, spawn: x.spawn || F.simple() })); fight = { ...fight, difficulty: e.difficulty || "", start: e.start }; }
  function encounterHtml() {
    const r = room(), e = saved(), mine = e && ((own(keeps()) || {}).encounters || {})[r.name];
    return `<p class="hint">${e ? `<b>${html(r.name)} has an encounter: ${html(e.entries.map(x => nameOf(x.monster)).join(", "))}. It comes ${startsAs(e)}.</b> ` : ""}For ${heroes()} ${heroes() === 1 ? "hero" : "heroes"} of level ${r.level} in ${html(r.name)}. The server rolls how many come when you press Build.</p>
      <ul class="sc-entries">${entries.map((e, i) => `<li><fieldset data-entry="${i}"><legend>${html(labelOf(e.monster))}</legend>${F.spawnHtml(e.spawn)}<label><input type="checkbox" data-fixed${e.fixed ? " checked" : ""}> Its own numbers, whatever the settings say</label> <button type="button" class="mini danger" data-remove="${i}" aria-label="Take ${html(nameOf(e.monster))} out">Remove</button><div data-chances>${entryChances(e)}</div></fieldset></li>`).join("") || `<li class="hint">No monster yet. Add as many kinds as you like.</li>`}</ul>
      <form data-form="add" class="sc-row"><label>Add a monster <input list="scalingMonsters" data-add placeholder="Type a name" autocomplete="off"></label><button>Add</button></form>
      <div class="sc-row"><label>Difficulty <select data-fight="difficulty">${opts([["", "as in the settings"], ...Object.entries(M.DIFFICULTY)], fight.difficulty)}</select></label><label><input type="checkbox" data-fight="hidden"${fight.hidden ? " checked" : ""}> Hidden until I show them</label></div>
      <p><button type="button" class="go" data-do="build"${entries.length ? "" : " disabled"}>Build this encounter here</button></p>
      ${known() ? `<fieldset><legend>Keep it for ${html(r.name)}</legend><p class="hint">${view.authoring ? "Every new game of this campaign has it on this map." : "This saved game has it on this map."} One that comes by itself takes the place of what the campaign rolls there, comes once, and also comes when the game is played without a DM.</p>
      <div class="sc-row"><label>It comes <select data-fight="start">${opts([["arrive", "by itself, when the first heroes get there"], ["dm", "only when I build it"]], fight.start)}</select></label> <button type="button" data-do="keep"${entries.length ? "" : " disabled"}>Save as this map's encounter</button> ${mine ? `<button type="button" class="ghost" data-do="unkeep">Take this map's encounter away</button>` : ""}</div></fieldset>` : ""}`;
  }
  const entryChances = e => F.spawnPreview(e.spawn, { heroes: heroes(), level: room().level, ...many(fight.difficulty || (whole().mode === "custom" ? whole().difficulty : "")) });
  const redraw = () => { for (const el of body.querySelectorAll("[data-entry]")) el.querySelector("[data-chances]").innerHTML = entryChances(entries[Number(el.dataset.entry)]); };

  // ---------- saving ----------
  async function save(change, said, at = scope) {
    const next = JSON.parse(JSON.stringify(own(at) || NEW)); change(next);
    for (const k of ["monsters", "encounters"]) if (next[k] && !Object.keys(next[k]).length) delete next[k];
    const settings = Object.keys(next).length === 1 ? null : next, out = at === "campaign" ? await ask("/api/creator/scaling", { settings }) : await act({ type: "scalingSet", scope: at, ...(at === "map" ? { map: here() } : {}), settings });
    view = await ask("/api/scaling"); note = said || (out && out.message) || "Saved."; bad = false;
  }
  body.addEventListener("change", e => {
    const t = e.target, d = t.dataset;
    if (t.closest("[data-one-form]")) return;
    if (d.set === "scope") { scope = t.value; chosen = ""; draft = null; note = ""; return draw("[data-set=scope]"); }
    if (d.set) return void doing(async () => { await save(s => { if (t.value) s[d.set] = t.value; else delete s[d.set]; }); draw(`[data-set=${d.set}]`); });
    if (d.preset) return void doing(async () => { const k = whole().difficulty, n = d.preset === "most" ? F.perHero(t.value) : F.share(t.value); await save(s => { ((s.presets ||= {})[k] ||= {})[d.preset] = n; }, M.DIFFICULTY[k] + " is changed."); draw(`[data-preset=${d.preset}]`); });
    if (d.one === "fixed") { draft.mode = t.checked ? "fixed" : undefined; return drawMonster(); }
    if (d.sp) {
      const entry = t.closest("[data-entry]"), box = entry || t.closest("[data-one-spawn]"), rule = F.readSpawn(box), shape = ["mode", "maxType"].includes(d.sp);
      if (entry) { entries[Number(entry.dataset.entry)].spawn = rule; if (shape) { draw(`[data-entry="${entry.dataset.entry}"] [data-sp="${d.sp}"]`); } else redraw(); }
      else { draft.spawn = rule; if (shape) { box.innerHTML = F.spawnHtml(rule, unset()); box.querySelector(`[data-sp="${d.sp}"]`).focus(); } chances(); }
      return;
    }
    if ("fixed" in d) entries[Number(t.closest("[data-entry]").dataset.entry)].fixed = t.checked;
    if (d.fight === "start") fight.start = t.value;
    if (d.fight === "hidden") fight.hidden = t.checked;
    if (d.fight === "difficulty") { fight.difficulty = t.value; redraw(); }
  });
  const pick = input => { const m = find(input.value); if (!m) throw Error("Choose a monster from the list."); return m; };
  body.addEventListener("submit", e => {
    e.preventDefault(); const f = e.target.dataset.form;
    doing(async () => {
      if (f === "pick") return open(pick(q("[data-pick]")).id);
      if (f === "add") { const m = pick(q("[data-add]")), mine = whole().mode === "custom" && (whole().monsters[m.id] || {}).spawn; if (entries.length >= 12) throw Error("An encounter has 12 kinds of monsters at most."); entries.push({ monster: m.id, spawn: mine || F.simple() }); note = ""; draw("[data-add]"); }
    });
  });
  dialog.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b || b.closest("[data-one-form]")) return; const d = b.dataset;
    if (d.do === "close") return dialog.close();
    if (d.do === "reload") return show(part, wanted);
    if (d.part) { part = d.part; note = ""; return draw(`[data-part=${part}]`); }
    if (d.open) return void doing(() => open(d.open));
    if (d.remove) { entries.splice(Number(d.remove), 1); return draw("[data-add]"); }
    if (d.do === "saveOne") return void doing(async () => {
      if (!draft.ok) throw Error("One of the numbers cannot be used. It is marked, with the reason below the levels."); if (draft.spawn) { const r = Spawn.validate(draft.spawn); if (!r.spawn) throw Error(r.findings.find(f => f.severity === "error").message); }
      const one = { ...(draft.mode ? { mode: draft.mode } : {}), ...(draft.scaling ? { scaling: draft.scaling } : {}), ...(draft.spawn ? { spawn: draft.spawn } : {}) }, name = nameOf(chosen);
      await save(s => { (s.monsters ||= {})[chosen] = one; if (!Object.keys(one).length) delete s.monsters[chosen]; }, name + " is saved. It counts from the next fight on."); draw("[data-do=saveOne]");
    });
    if (d.do === "dropOne") return void doing(async () => { const id = chosen, name = nameOf(id); await save(s => { delete (s.monsters || {})[id]; }, name + " plays as it was made again."); chosen = ""; draft = null; draw("[data-pick]"); });
    if (d.do === "keep") return void doing(async () => {
      const name = room().name, one = { entries: entries.map(x => ({ monster: x.monster, ...(x.spawn ? { spawn: x.spawn } : {}), ...(x.fixed ? { fixed: true } : {}) })), ...(fight.difficulty ? { difficulty: fight.difficulty } : {}), start: fight.start };
      await save(s => { (s.encounters ||= {})[name] = one; }, `Saved for ${name}. It comes ${startsAs(one)}.`, keeps()); draw("[data-do=keep]");
    });
    if (d.do === "unkeep") return void doing(async () => { const name = room().name; await save(s => { delete (s.encounters || {})[name]; }, name + " has no encounter of its own any more.", keeps()); entries = []; draw("[data-add]"); });
    if (d.do === "build") return void doing(async () => {
      const out = await act({ type: "encounterBuild", map: here(), hidden: fight.hidden, ...(fight.difficulty ? { difficulty: fight.difficulty } : {}), entries: entries.map(x => ({ monster: x.monster, spawn: x.spawn, ...(x.fixed ? { scaling: "fixed" } : {}) })) });
      entries = []; note = out.message; bad = false; draw("[data-add]");
    });
  });
  // Opened while the page is still connecting (or connecting again): the server knows the DM by the connection, so this waits for it.
  async function connected() { for (let i = 0; !connection; i++) { if (i >= 150) throw Error("The game is not connected yet."); await new Promise(done => setTimeout(done, 200)); } }
  let wanted, opening = 0;
  async function show(which, id) {
    if (!isDM()) return; const mine = ++opening; wanted = id; part = which || "settings"; note = ""; bad = false; view = null; chosen = ""; draft = null; draw(); if (!dialog.open) dialog.showModal();
    await doing(async () => { await connected(); const got = await ask("/api/scaling"); if (mine !== opening) return; view = got; if (view.authoring) scope = "campaign"; else if (scope === "campaign") scope = "game"; entries = []; fill(); draw(); if (id && whole().mode === "custom") await open(id); else if (id) say("Turn scaling on to give " + nameOf(id) + " numbers of its own."); });
  }

  // ---------- one creature on the map ----------
  // What it keeps, for the token card and the Combat tab: asked for once by its key, which changes whenever its numbers do.
  const kept = new Map();
  function profile(t) {
    const k = t && t.scaled; if (!k) return null;
    if (!kept.has(k)) { kept.set(k, null); ask("/api/scaling/kept/" + encodeURIComponent(k)).then(c => { kept.set(k, { ...c, checked: CreatureProfiles.check(c.profile) }); for (const f of [typeof renderMonster === "function" && renderMonster, typeof renderMonsterCombat === "function" && renderMonsterCombat, typeof renderTokCard === "function" && renderTokCard]) if (f) f(); }).catch(() => kept.delete(k)); }
    return (kept.get(k) || {}).checked || null;
  }
  const ONE = [["maxHp", "Maximum HP"], ["armorClass", "Armor class"], ["attackBonus", "To hit"], ["damageDice", "Damage dice"], ["damageModifier", "Added damage"], ["saveDc", "Save DC"]], folds = new Set();
  function card(el, t) {
    if (!isDM() || t.sheetId || !["monster", "villain"].includes(t.kind)) return; const c = t.scaled && profile(t) ? kept.get(t.scaled) : null, d = document.createElement("details"); d.className = "tc-prof-fold sc-one"; d.open = folds.has(t.id);
    d.innerHTML = `<summary>${c ? "Scaled numbers (" + c.changes.length + " changed)" : "Change its numbers"}</summary>${c ? `<ul>${c.changes.slice(0, 40).map(x => `<li>${html(x.label)}${x.of ? " (" + html(x.of) + ")" : ""}: ${html(x.original ?? "none")} → <b>${html(x.value)}</b> <small>${html(x.from)}</small></li>`).join("")}</ul>` : ""}
      <p class="hint">For this one creature, now. Damage it has taken stays.</p><div class="sc-row">${ONE.map(([k, l]) => `<label>${l} <input data-own="${k}" size="5" maxlength="8" autocomplete="off"></label>`).join("")}</div><button type="button" class="mini" data-do="own">Use these numbers</button> <button type="button" class="mini ghost" data-do="again">Work its numbers out again</button><p role="status"></p>`;
    const told = (text, wrong) => { const p = d.querySelector("p[role]"); p.textContent = text; p.className = wrong ? "bad" : ""; };
    d.addEventListener("toggle", () => { if (d.open) folds.add(t.id); else folds.delete(t.id); });
    d.addEventListener("click", e => {
      const b = e.target.closest("[data-do]"); if (!b) return; const values = {}; for (const i of d.querySelectorAll("[data-own]")) { const v = F.parse(i.dataset.own, i.value); if (v !== undefined) values[i.dataset.own] = v; }
      if (b.dataset.do === "own" && !Object.keys(values).length) return told("Fill in a number first.", true);
      act({ type: "scalingToken", tokenId: t.id, values: b.dataset.do === "own" ? values : null }).then(out => told(out && out.message || "Done."), x => told(x.message, true));
    });
    el.appendChild(d);
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-scaling]"); if (b) show(b.dataset.scaling, b.dataset.monster); });
  globalThis.ScalingPanel = { show, profile, card };
})();
