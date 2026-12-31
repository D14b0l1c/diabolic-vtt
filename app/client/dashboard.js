// Diabolic VTT - the DM dashboard on the join screen: Start, Join and Create (docs/dm-dashboard.md), and the keys a DM holds.
// A DM's game keys are kept in this browser (localStorage "dvtt-game-keys": game id -> key), one per game, and sent with every
// dashboard request that may leave or open a game. The deployment's passphrase, when there is one, is the one the page already
// keeps for the tab (sessionStorage "dvtt-dm-key"). The pure helpers at the top are shared with the tests; the rest is the page.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/rulesets.js"), require("./campaign-flow.js"));
  else root.Dashboard = factory(root.Rulesets, root.CampaignFlow); // /engine/rulesets.js and campaign-flow.js, loaded before this file
})(typeof globalThis === "object" ? globalThis : this, function (Rulesets, CampaignFlow) {
  const KEYS = "dvtt-game-keys";
  const CODE = /^[A-HJ-NP-Z2-9]{6}$/;
  const GAME_ID = /^(main|g-[a-z0-9]{10})$/;
  // what was typed in "Game id or join code": { id } or { code } or null
  function lookup(typed) {
    const t = String(typed || "").trim();
    if (GAME_ID.test(t.toLowerCase())) return { id: t.toLowerCase() };
    const c = t.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return CODE.test(c) ? { code: c } : null;
  }
  const normalCode = typed => String(typed || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  // the Start list: published campaigns only, grouped by where they come from
  const SOURCE = { mounted: "This server's campaign", prebuilt: "Prebuilt", custom: "Custom" };
  function startGroups(campaigns) {
    const out = [];
    for (const [k, label] of Object.entries(SOURCE)) {
      const list = (campaigns || []).filter(c => c.status !== "draft" && String(c.ref).startsWith(k + "/"));
      if (list.length) out.push({ label, campaigns: list.map(c => ({ ref: c.ref, title: c.title })) });
    }
    return out;
  }
  // a game in the Join list, in words
  function gameLine(g, running) {
    const title = g.campaign && g.campaign.title, what = g.mode === "authoring" && !(title && g.name === "Create session") ? "Create session" : title || "Game"; // a Create session keeps its name: the campaign tells it from the next one
    return g.name + " · " + what + (g.id === running ? " · open now" : g.lastPlayedAt ? " · saved, last played " + g.lastPlayedAt.slice(0, 10) : " · new, not played yet");
  }
  // what the dashboard says on top: the open game, or that none is (the server's own first game, when the list does not have it)
  function openLine(running, games) {
    const g = running && games.find(x => x.id === running.id);
    if (!g) return "No game is open.";
    return "Open now: " + g.name + (running.title && running.title !== g.name ? " (" + running.title + ")" : "") + (g.mode === "authoring" ? " · Create session" : "");
  }
  // the question before a new game is started, so that a press by mistake makes nothing
  function startQuestion(campaign, name, open) {
    return { title: "Start a new game?", intro: "A new game of " + campaign + (name && name !== campaign ? ", called " + name : "") + ".", stays: open ? open.name + " is open now. It is saved and closed first. You find it again under Join." : "", ok: "Start new game", cancel: "Not yet" };
  }
  // The question before the open game is closed for something else. open: that game, as the list has it; here: { screens, players } in it now;
  // goes: what comes instead. null: nothing to ask, since nobody is in it and it was never played, or it is a Create session.
  function leaveQuestion(open, here, goes) {
    const { screens = 0, players = 0 } = here || {};
    if (!open || (!screens && (open.mode === "authoring" || !open.lastPlayedAt))) return null;
    const session = open.mode === "authoring", name = session ? "the Create session of " + ((open.campaign && open.campaign.title) || open.name) : open.name;
    return { title: "Close " + name + "?", intro: "Only one game can be open. " + goes + " opens in place of " + name + ".",
      goes: [(session ? "It" : name) + " is saved as it is now, then closed.", ...(players ? [(players === 1 ? "1 player is in it now and goes" : players + " players are in it now and go") + " back to the join screen."] : screens ? ["It is open on a DM's screen now, which goes back to the join screen."] : [])],
      stays: "You find it again under Join and can go on where you left off.", ok: "Save and close it", cancel: "Not now" };
  }
  // the keys a request needs first (the game opened and the game left), then the others this browser holds; 10 at most
  function keysFor(all, ids) {
    const first = ids.map(id => all[id]).filter(Boolean), rest = Object.entries(all).filter(([id]) => !ids.includes(id)).map(([, k]) => k);
    return [...new Set([...first, ...rest])].slice(0, 10);
  }
  // The campaign wizard (Create): colour choices and feature switches, and the request its answers make.
  const THEMES = [["", "The standard colours", null], ["forest", "Forest", { accent: "#4c9a5b", bg: "#0f1a12" }], ["frost", "Frost", { accent: "#5aa9e6", bg: "#0e1620" }],
    ["ember", "Ember", { accent: "#e0762a", bg: "#1a110c" }], ["royal", "Royal", { accent: "#9b6bd6", bg: "#150f1f" }]];
  const FEATURES = [["interactiveDoors", "Doors heroes can open", true], ["splitParty", "Heroes in different rooms", true], ["campaignClock", "A campaign clock", false],
    ["devilsDie", "The Devil's Die lair table", false], ["tricksOrTreats", "Tricks and treats (candy)", false], ["essence", "Essences and clues", false], ["finalProgression", "A final progression (toll and dawn)", false]];
  function wizardRequest({ title, description, ruleset, theme, features, vision }) {
    const t = THEMES.find(x => x[0] === theme);
    return { title: String(title || "").trim(), description: String(description || "").trim(), ruleset: ruleset || Rulesets.DEFAULT, features: Object.fromEntries(FEATURES.map(([k]) => [k, !!(features || {})[k]])),
      ...(t && t[2] ? { theme: { name: t[1], colors: { ...t[2] } } } : {}), ...(vision ? { visionAtStart: true } : {}) };
  }
  // ---------- managing saved games and campaigns: what the DM is told before anything goes ----------
  const some = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
  const listed = names => names.length > 8 ? names.slice(0, 8).join(", ") + " and " + (names.length - 8) + " more" : names.join(", ");
  // the question before a saved game is deleted; c is the answer of GET /api/games/{id}
  function deleteGameQuestion(c) {
    const g = c.game, also = [c.pictures && some(c.pictures, "uploaded picture"), c.maps && some(c.maps, "uploaded map"), c.backups && some(c.backups, "backup")].filter(Boolean);
    const goes = [c.heroes.length ? some(c.heroes.length, "hero", "heroes") + ": " + listed(c.heroes) : "No heroes: nobody has made one in this game", "Its maps as they were left, its chat and its progress"];
    if (also.length) goes.push("Its " + also.join(", "));
    goes.push(g.mode === "authoring" ? "Everything made in it that was not saved to the library" : "Its join code and DM key, which stop working");
    // a Create session holds the campaign as it is being made: the library has only what Save to library put there
    const k = g.campaign || {}, stays = !k.title ? "" : g.mode !== "authoring" ? "The campaign " + k.title + " stays in the library."
      : k.status === "draft" ? k.title + " was never saved to the library. Only its name stays there, with nothing in it."
      : "The library keeps " + k.title + " as it was last saved there" + (k.templateVersion ? ", version " + k.templateVersion : "") + ". Nothing newer is kept.";
    return { title: "Delete " + g.name + "?", intro: (c.open ? "This game is open. It is closed first, then deleted. " : "") + "This goes for good:", goes, stays, warn: "This cannot be undone.", ok: g.mode === "authoring" ? "Delete session" : "Delete game", cancel: "Keep it", danger: true };
  }
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // the codes of a saved game under More (with one code for everybody, the join code is the only one): the players' join code (a Create session has no players), and the DM key only where
  // this browser holds it, behind a button, as a screen may be seen by the players
  function gameCodes(g, held, oneCode, session) {
    // protected mode: the signed-in session is the DM of every game and the players' own sign-ins let them in; no code or key
    if (session) return `<small class="hint dash-code">Your signed-in session is this game's DM; players join with their own sign-in codes.</small>`;
    const copy = (text, what) => `<button class="mini" data-copy="${esc(text)}">Copy ${what}</button>`;
    return [g.joinCode && g.mode !== "authoring" ? `<span class="dash-code">Code: <b class="code">${esc(g.joinCode)}</b> ${copy(g.joinCode, "code")}</span>` : "",
      oneCode ? "" : held ? `<span class="dash-code"><button class="mini" data-showkey>Show DM key</button><span hidden>DM key: <code>${esc(held)}</code> ${copy(held, "key")}</span></span>`
      : g.protected ? `<small class="hint dash-code">This browser does not have this game's DM key. Copy it here under More in the browser that started the game.</small>` : ""].join("");
  }
  const usedBy = (games, ref) => (games || []).filter(g => g.campaign && g.campaign.ref === ref);
  // the question before a campaign is deleted; summary is validate's count of what it holds (or null). When saved games use it,
  // the same window says which and cannot delete.
  function deleteCampaignQuestion(c, games, summary) {
    const using = usedBy(games, c.ref);
    if (using.length) return { title: c.title + " is still in use", intro: some(using.length, "saved game uses it", "saved games use it") + ":", goes: using.slice(0, 8).map(g => g.name).concat(using.length > 8 ? ["and " + (using.length - 8) + " more"] : []),
      stays: "Delete " + (using.length === 1 ? "that game" : "those games") + " first, under Join. Then you can delete the campaign.", ok: "", cancel: "Close" };
    const goes = ["The campaign and everything written in it"];
    if (summary) goes.push(some(summary.maps, "map") + ", " + some(summary.monsters, "monster") + ", " + some(summary.npcs, "NPC"));
    return { title: "Delete " + c.title + "?", intro: "This goes for good:", goes, stays: "No saved game uses it. To keep a copy on your computer, close this and choose Export first.", warn: "This cannot be undone.", ok: "Delete campaign", cancel: "Keep it", danger: true };
  }
  const pure = { lookup, normalCode, startGroups, gameLine, openLine, startQuestion, leaveQuestion, keysFor, wizardRequest, deleteGameQuestion, deleteCampaignQuestion, gameCodes, usedBy, THEMES, FEATURES, CODE, GAME_ID };
  if (typeof document === "undefined") return pure;

  // ---------- the page ----------
  const $ = s => document.querySelector(s);
  const allKeys = () => { try { const k = JSON.parse(localStorage.getItem(KEYS) || "{}"); return k && typeof k === "object" ? k : {}; } catch { return {}; } };
  const keyOf = id => allKeys()[id] || "";
  function forget(id) { const k = allKeys(); delete k[id]; localStorage.setItem(KEYS, JSON.stringify(k)); }
  function remember(id, key) { const k = allKeys(); k[id] = key; localStorage.setItem(KEYS, JSON.stringify(k)); }
  const oneCode = () => !!(running && running.oneCode); // the server's ONE_CODE: the join code is the DM's code too
  const titleOf = game => (game && game.campaign && game.campaign.title) || ""; // the campaign of the game just opened, not of the one before it
  let running = null, onEnter = null, saved = [], camps = []; // the saved games and the campaigns as last listed
  function headers(ids = []) {
    const h = { "Content-Type": "application/json" }, pass = sessionStorage.getItem("dvtt-dm-key") || "", ks = keysFor(allKeys(), ids);
    if (pass) h["x-dm-key"] = pass;
    if (ks.length) h["x-game-key"] = ks.join(",");
    if (typeof deviceId === "function") h["x-device"] = deviceId(); // which browser asks: the DM's place is this browser's or somebody else's
    return h;
  }
  async function call(method, path, body, ids) {
    const r = await fetch(path, { method, headers: headers(ids), body: body === undefined ? undefined : JSON.stringify(body) });
    let out = null; try { out = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, out, code: out && out.error && out.error.code, message: (out && out.error && out.error.message) || (r.ok ? "" : "That could not be done.") };
  }
  // A small window of the page's own that asks one thing (client/ui-dialogs.js gives it the focus, Tab and Escape). The safe
  // button comes first. With a field it answers what was typed, else true; closed or cancelled, null.
  function ask({ title, intro, goes, stays, warn, field, ok, cancel = "Cancel", danger }) {
    const old = $("#dashAsk"); if (old) old.remove();
    const box = document.createElement("div"); box.id = "dashAsk";
    box.innerHTML = `<form class="tm-card"><h2>${esc(title)}</h2>${intro ? `<p>${esc(intro)}</p>` : ""}${goes && goes.length ? `<ul>${goes.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${stays ? `<p class="hint">${esc(stays)}</p>` : ""}${warn ? `<p class="warn"><b>${esc(warn)}</b></p>` : ""}` +
      (field ? `<label class="wz">${esc(field.label)}<input id="askField" maxlength="${field.max || 200}" autocomplete="off"${field.secret ? ` type="password"` : ""}></label>` : "") +
      `<div class="ask-row"><button type="button" id="askCancel">${esc(cancel)}</button>${ok ? `<button id="askOk"${danger ? ` class="danger"` : ""}>${esc(ok)}</button>` : ""}</div></form>`;
    document.body.appendChild(box);
    const input = $("#askField"); if (input) { input.value = field.value || ""; input.focus(); input.select(); }
    return new Promise(done => {
      const close = v => { box.remove(); done(v); };
      $("#askCancel").onclick = () => close(null);
      box.querySelector("form").onsubmit = e => { e.preventDefault(); if (!ok) return close(null); if (!input) return close(true); const v = input.value.trim(); if (v) close(v); else input.focus(); };
    });
  }
  const say = (text, bad) => { const m = $("#dashMsg"); m.textContent = text || ""; m.classList.toggle("bad", !!bad); if (text) m.scrollIntoView({ block: "nearest" }); }; // below a long list it would be out of sight
  // The running game, for the join screen: whether a player needs a code. Asked once when the page loads.
  async function loadRunning() {
    try { running = await (await fetch("/api/games/running")).json(); } catch { running = null; }
    for (const id of ["#toMonsters", "#toHomebrew"]) if ($(id)) $(id).hidden = !(running && running.builders); // the server's BUILDERS switch
    if ($("#toMaps")) $("#toMaps").hidden = !(running && running.mapBuilder);
    // the code box is never on the first screen: it shows under Join as Player, Join a game. The DM's button opens the DM's games.
    if (oneCode()) {
      $("#joinCode").placeholder = "Game code"; $("#joinCode").setAttribute("aria-label", "Game code");
      $("#dashOneGame").textContent = "One game is played at a time, with one DM. Starting or resuming another saves the game that is running and sends its players back to the join screen. You can resume it from Join whenever you like.";
    }
    return running;
  }
  // A request the deployment's passphrase guards: ask for it, then try again; a phrase the server refuses is asked for again,
  // in words, and is not kept.
  async function withPassphrase(fn) {
    let r = await fn();
    for (let again = false; r.code === "DM_REQUIRED"; again = true) {
      sessionStorage.removeItem("dvtt-dm-key");
      const typed = await ask({ title: "DM passphrase", intro: again ? "That is not this server's DM passphrase. Try again." : "This server asks for the DM passphrase.", field: { label: "Passphrase", secret: true }, ok: "Continue" });
      if (!typed) return r;
      sessionStorage.setItem("dvtt-dm-key", typed);
      r = await fn();
    }
    return r;
  }
  // A request that needs a game's DM key this browser does not have: ask for it once, then try again. No id: the running game's.
  const needsKey = r => r.code === "DM_KEY_REQUIRED" || r.code === "GAME_IN_PROGRESS";
  async function withGameKey(id, fn) {
    let r = await fn();
    // one code for everybody: the list already has each game's code, so nothing is asked
    // a game a player started (openDm) takes its join code as the DM's code too
    for (let i = 0; i < 2 && (oneCode() || saved.some(x => x.openDm)) && needsKey(r); i++) {
      const which = r.code === "GAME_IN_PROGRESS" || !id || i ? running && running.id : id, g = saved.find(x => x.id === which);
      if (!g || !g.joinCode || !(oneCode() || (g.openDm && !keyOf(which)))) break;
      remember(which, g.joinCode); r = await fn();
    }
    // the key of the game asked for can be right and the open game still need its own: its code when players started it, else one more question
    for (let last = ""; needsKey(r) && r.code !== last;) {
      last = r.code;
      const which = r.code === "GAME_IN_PROGRESS" || !id ? (running && running.id) : id;
      const open = r.code === "GAME_IN_PROGRESS" && saved.find(x => x.id === which);
      if (open && open.openDm && open.joinCode && !keyOf(which)) { remember(which, open.joinCode); r = await fn(); continue; }
      const typed = which && await ask(oneCode() ? { title: "Game code needed", intro: which === id ? "Type this game's code." : "A game is being played. Type its code.", field: { label: "Game code" }, ok: "Continue" } : { title: "DM key needed", intro: r.code === "GAME_IN_PROGRESS" ? "A game is being played. To leave it, type its DM key." : which !== id ? "Type the DM key of the game being played now." : "Type this game's DM key. It was shown once, when the game was started. The browser that started the game still has it.",
        field: { label: "DM key" }, ok: "Continue" });
      if (!typed) return r;
      remember(which, oneCode() ? normalCode(typed) || typed.trim() : typed.trim());
      r = await fn();
    }
    return r;
  }
  function show(tab) {
    document.querySelectorAll("#dashboard [data-dash]").forEach(b => { b.classList.toggle("on", b.dataset.dash === tab); b.setAttribute("aria-selected", b.dataset.dash === tab); });
    document.querySelectorAll("#dashboard [data-dash-panel]").forEach(p => { p.hidden = p.dataset.dashPanel !== tab; });
    say("");
  }
  // The Campaign Creator switched off on this server (capabilities.js): the wizard, Edit and the changes to a campaign go; the
  // list, Check, Export and Import stay, under a tab named for them.
  const canCreate = () => typeof Capabilities !== "object" || Capabilities.on("creator");
  async function drawTools() {
    if (typeof Capabilities !== "object") return;
    await Capabilities.load(headers()); // asked again: a passphrase just given makes this the DM
    const on = canCreate();
    document.querySelectorAll('#dashboard [data-tool="creator"]').forEach(el => { el.hidden = !on; });
    document.querySelectorAll('#dashboard [data-no-tool="creator"]').forEach(el => { el.hidden = on; });
    $("#dashCreateTab").textContent = on ? "Create or import" : "Campaigns";
  }
  async function refresh() {
    await loadRunning();
    $("#dashTrusted").hidden = !!(running && running.dmProtected);
    const lib = await withPassphrase(() => call("GET", "/api/library/campaigns"));
    if (!lib.ok) return say(lib.message, true);
    await drawTools();
    const make = canCreate();
    $("#dashCampaign").innerHTML = startGroups(lib.out).map(g => `<optgroup label="${esc(g.label)}">${g.campaigns.map(c => `<option value="${esc(c.ref)}">${esc(c.title)}</option>`).join("")}</optgroup>`).join("") || `<option value="">No campaign yet${make ? ": use Create" : ""}</option>`;
    const none = !startGroups(lib.out).length; // nothing to start: the ways to get a campaign stand in place of the list
    $("#dashNone").hidden = !none; $("#dashNew").hidden = none;
    const more = (name, kind, key, acts, note = "", codes = "") => `<details class="dash-more"><summary aria-label="More for ${esc(name)}">More</summary><div>${codes}${acts.map(([a, label]) => `<button class="mini${a === "delete" ? " danger" : ""}" data-${kind}="${a}" data-key="${esc(key)}">${label}</button>`).join(" ")}${note ? `<small class="hint">${esc(note)}</small>` : ""}</div></details>`;
    camps = lib.out;
    $("#dashDrafts").innerHTML = lib.out.map(c => `<li><span>${esc(c.title)}${c.kind !== "custom" ? " (read only)" : c.status === "draft" ? " (draft)" : ""}</span> ${make && c.kind === "custom" ? `<button class="mini" data-edit="${esc(c.ref)}">${c.status === "draft" ? "Go on" : "Edit"}</button> ` : ""}<button class="mini" data-check="${esc(c.ref)}">Check</button> <button class="mini" data-export="${esc(c.ref)}">Export</button> ${!make ? "" : c.kind === "custom" ? more(c.title, "camp", c.ref, [["rename", "Rename"], ["duplicate", "Duplicate"], ["delete", "Delete"]]) : `<button class="mini" data-camp="duplicate" data-key="${esc(c.ref)}">Duplicate</button>`}</li>`).join("");
    const from = $("#wizFrom").value;
    $("#wizFrom").innerHTML = `<option value="">An empty campaign</option>` + camps.map(c => `<option value="${esc(c.ref)}">A copy of ${esc(c.title)}</option>`).join("");
    $("#wizFrom").value = camps.some(c => c.ref === from) ? from : "";
    const games = await call("GET", "/api/games");
    if (!games.ok) return say(games.message, true);
    saved = games.out.games;
    $("#dashNoneResume").hidden = !saved.length;
    $("#dashRunning").textContent = openLine(running, saved);
    if (running && running.session && $("#dashOneGame")) $("#dashOneGame").textContent = "One game is played at a time. Starting or resuming another saves the game that is running and sends its players back to the join screen. Your signed-in session is the DM of every game. You can resume any of them from Join whenever you like."; // Phase 10: protected mode has no per-game DM key
    $("#dashGames").innerHTML = games.out.games.map(g => `<li><span>${esc(gameLine(g, games.out.running))}</span> ${!make && g.mode === "authoring" ? `<small class="hint">Needs the Campaign Creator, which is switched off on this server.</small>` : `<button class="mini" data-resume="${esc(g.id)}">${g.id === games.out.running ? "Continue" : "Resume"}</button>`} ${more(g.name, "game", g.id, [["rename", "Rename"], ["duplicate", "Duplicate"], ...(g.id === "main" ? [] : [["delete", "Delete"]])], g.id === "main" ? "The server's first game is always kept." : "", gameCodes(g, keyOf(g.id), oneCode(), !!(running && running.session)))}</li>`).join("") || `<li class="hint">No saved games yet.</li>`;
  }
  // a game is running for this DM now: keep its key, show its key and code once when it is new, then enter
  function entered(game, dmKey, part = "campaign") {
    if (game.mode === "authoring") sessionStorage.setItem("dvtt-creator", part); // the Creator opens by itself, at this part, or at the next step with nothing in it ("next")
    running = { ...(running || {}), ...game, title: titleOf(game) }; // the game the page joins now, whose key goes with the DM's screen
    if (dmKey) {
      $("#dashRunning").textContent = openLine(running, [game]);
      remember(game.id, dmKey);
      const box = $("#dashKey");
      if (oneCode() && game.mode !== "authoring") box.innerHTML = `<p><b>${esc(game.name)}</b> is running.</p><p>The game's code: <b class="code">${esc(game.joinCode)}</b><br><span class="hint">Players and the DM use the same code. You find it again under Join, More.</span></p><button id="dashEnter">Open the game</button>`;
      else box.innerHTML = `<p><b>${esc(game.mode === "authoring" ? titleOf(game) || game.name : game.name)}</b> is ${game.mode === "authoring" ? "ready to be filled" : "running"}.</p>${game.mode === "authoring" ? `<p class="hint">You make it in a Create session, which is yours alone. Players join the games you start from it.</p>` : `<p>Players' join code: <b class="code">${esc(game.joinCode)}</b></p>`}` +
        `<p>Your DM key for this game: <code>${esc(dmKey)}</code><br><span class="hint">This browser keeps it. Write it down too: it is shown only now, and it is what lets you resume this game as its DM from another device.</span></p>` +
        `<button id="dashEnter">${game.mode === "authoring" ? "Go on" : "Open the game"}</button>`;
      box.hidden = false; box.scrollIntoView({ block: "center" }); // below a long library list it would be out of sight, and Create would seem to do nothing
      $("#dashEnter").onclick = () => onEnter(game);
      // the list of saved games is from before this one was made: it is read again, so that the new game stands in it at once
      const now = running; refresh().then(() => { if (running && running.id === now.id) running = { ...running, ...now }; }).catch(() => {});
      return;
    }
    onEnter(game);
  }
  // The join screen with one code for everybody: into the game of this code as its DM. Answers what went wrong, or "".
  async function enterByCode(typed, enter) {
    const code = normalCode(typed), r = await call("GET", "/api/join?code=" + encodeURIComponent(code));
    if (!r.ok) return r.message;
    remember(r.out.id, code);
    const ids = [r.out.id, running && running.id], into = () => call("POST", "/api/games/" + encodeURIComponent(r.out.id) + "/resume", undefined, ids);
    const went = await withPassphrase(into);
    if (went.code === "GAME_IN_PROGRESS") return "Another game is being played now. Ask its DM to leave it first, or open it with its own code.";
    if (!went.ok) return went.message;
    running = { ...(running || {}), ...went.out.game, title: titleOf(went.out.game) };
    enter();
    return "";
  }
  async function start() {
    const ref = $("#dashCampaign").value;
    if (!ref) return say(canCreate() ? "Pick a campaign first, or make one with Create." : "Pick a campaign first.", true);
    return startOf(ref, $("#dashGameName").value.trim());
  }
  async function startOf(ref, name) {
    const of = camps.find(c => c.ref === ref);
    if (!await ask(startQuestion(of ? of.title : "this campaign", name, running && saved.find(g => g.id === running.id)))) return;
    const r = await withGameKey(null, () => call("POST", "/api/games", { campaign: ref, name }, [running && running.id]));
    if (!r.ok) return say(r.message, true);
    entered(r.out.game, r.out.dmKey);
  }
  // Before the open game is closed for another one (to: its id, or none for a new one): true when it may be. Who is in it is asked anew.
  async function mayClose(to, goes) {
    const r = await withPassphrase(() => call("GET", "/api/games")); if (!r.ok) { say(r.message, true); return false; }
    saved = r.out.games; const open = saved.find(g => g.id === r.out.running);
    if (open && open.id !== (running && running.id)) await loadRunning(); // another one was opened meanwhile
    const q = open && open.id !== to && leaveQuestion(open, r.out, goes);
    return !q || !!await ask(q);
  }
  async function resume(id, part) {
    const g = saved.find(x => x.id === id);
    if (!await mayClose(id, !g ? "The other game" : g.mode === "authoring" ? "The Create session of " + titleOf(g) : g.name)) return false;
    const r = await withGameKey(id, () => call("POST", "/api/games/" + encodeURIComponent(id) + "/resume", undefined, [id, running && running.id]));
    if (!r.ok) return say(r.message, true);
    entered(r.out.game, null, part);
  }
  async function joinTyped() {
    const l = lookup($("#dashGameId").value);
    if (!l) return say("Type a game id (like g-1a2b3c4d5e) or a six-letter join code.", true);
    let id = l.id;
    if (l.code) {
      const r = await call("GET", "/api/join?code=" + encodeURIComponent(l.code));
      if (!r.ok) return say(r.message, true);
      id = r.out.id;
    }
    return resume(id);
  }
  // ---------- rename, duplicate and delete: a saved game (Join) or a campaign (Create) ----------
  // One at a time: a second press while the first is still being done does nothing.
  let busy = false;
  async function once(fn) { if (busy) return; busy = true; try { await fn(); } finally { busy = false; } }
  // Copies to the clipboard. A page opened over plain http on the home network has no clipboard of its own, so there the text is
  // selected in a hidden box and copied as Ctrl+C does.
  async function copyText(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch {}
    const box = document.createElement("textarea"), back = document.activeElement;
    box.value = text; box.style.cssText = "position:fixed;top:0;opacity:0"; document.body.append(box); box.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {}
    box.remove(); if (back) back.focus();
    return ok;
  }
  async function listAgain(text) { $("#dashKey").hidden = true; await refresh(); say(text); }
  async function manageGame(act, id) {
    const g = saved.find(x => x.id === id); if (!g) return;
    const at = "/api/games/" + encodeURIComponent(id), send = (method, path, body) => withPassphrase(() => withGameKey(g.protected ? id : null, () => call(method, path, body, [id, running && running.id])));
    if (act === "rename") {
      const name = await ask({ title: "Rename this game", field: { label: "Game name", value: g.name, max: 80 }, ok: "Rename" });
      if (!name || name === g.name) return;
      const r = await send("POST", at + "/rename", { name });
      return r.ok ? listAgain("Renamed to " + r.out.game.name + ".") : say(r.message, true);
    }
    if (act === "duplicate") {
      const name = await ask({ title: "Duplicate " + g.name + "?", intro: "This makes a second, separate game with the same heroes, maps and progress. Playing one never changes the other. Backups stay with the first game.", field: { label: "Name of the copy", value: ("Copy of " + g.name).slice(0, 80), max: 80 }, ok: "Duplicate" });
      if (!name) return;
      say("Copying " + g.name + ". A big campaign can take a minute...");
      const r = await send("POST", at + "/duplicate", { name });
      if (!r.ok) return say(r.message, true);
      if (r.out.dmKey) remember(r.out.game.id, r.out.dmKey);
      await listAgain("Copied. " + r.out.game.name + " is in the list.");
      const box = $("#dashKey");
      box.innerHTML = `<p><b>${esc(r.out.game.name)}</b> is ready. It is not open yet: choose Resume to play it.</p>${r.out.game.mode === "authoring" ? "" : `<p>Players' join code: <b class="code">${esc(r.out.game.joinCode)}</b></p>`}` +
        (oneCode() || !r.out.dmKey ? "" : `<p>Your DM key for this game: <code>${esc(r.out.dmKey)}</code><br><span class="hint">This browser keeps it. Write it down too: it is shown only now.</span></p>`);
      box.hidden = false; box.scrollIntoView({ block: "center" });
      return;
    }
    const c = await send("GET", at);
    if (!c.ok) return say(c.message, true);
    const of = camps.find(x => x.ref === c.out.game.campaign.ref); // by its title in the library now; one no longer there is not said to stay
    if (!await ask(deleteGameQuestion({ ...c.out, game: { ...c.out.game, campaign: of } }))) return;
    const r = await send("POST", at + "/delete", c.out.open ? { close: true } : {});
    if (!r.ok) return say(r.message, true);
    forget(id);
    return listAgain("Deleted " + r.out.deleted.name + ".");
  }
  async function manageCampaign(act, ref) {
    const c = camps.find(x => x.ref === ref); if (!c) return;
    const send = (what, body) => withPassphrase(() => withGameKey(null, () => call("POST", "/api/library/campaigns/" + what, { ref, ...body }, [running && running.id])));
    if (act === "rename") {
      const title = await ask({ title: "Rename this campaign", intro: "Games already started keep the old title.", field: { label: "Campaign title", value: c.title, max: 120 }, ok: "Rename" });
      if (!title || title === c.title) return;
      const r = await send("rename", { title });
      return r.ok ? listAgain("Renamed to " + r.out.campaign.title + ".") : say(r.message, true);
    }
    if (act === "duplicate") {
      const title = await ask({ title: "Duplicate " + c.title + "?", intro: "This makes a campaign of your own with everything in it. You can change the copy; " + c.title + " stays as it is.", field: { label: "Title of the copy", value: ("Copy of " + c.title).slice(0, 120), max: 120 }, ok: "Duplicate" });
      if (!title) return;
      say("Copying " + c.title + ". A big campaign can take a minute...");
      const r = await send("duplicate", { title });
      return r.ok ? listAgain("Copied. " + r.out.campaign.title + " is in the list: choose Edit to change it.") : say(r.message, true);
    }
    const games = await withPassphrase(() => call("GET", "/api/games")), check = await call("GET", "/api/library/validate?ref=" + encodeURIComponent(ref));
    if (!games.ok) return say(games.message, true);
    if (!await ask(deleteCampaignQuestion(c, games.out.games, check.ok ? check.out.summary : null))) return;
    const r = await send("delete", {});
    return r.ok ? listAgain("Deleted " + r.out.deleted.title + ".") : say(r.message, true);
  }

  // ---------- Create or import: one question, then the steps of the way that was chosen (docs/campaign-creator.md) ----------
  function way(to) {
    for (const [id, k] of [["#flowPick", ""], ["#flowMake", "create"], ["#flowBring", "import"]]) $(id).hidden = k !== to;
    say(""); $("#dashKey").hidden = true;
    if (to === "create") { wizShow(1); $("#dashTitle").focus(); }
    if (to === "import") { bringStep(1); $("#dashImportFile").focus(); }
  }
  const begin = to => { show("create"); way(to); $(to === "create" ? "#flowMake" : "#flowBring").scrollIntoView({ block: "nearest" }); };
  // the wizard: four steps, then the campaign is made and the Campaign Creator opens in a Create session. A copy of another
  // campaign has its look and features already, so it needs the name only.
  let step = 1;
  const wizAnswers = () => ({ title: $("#dashTitle").value, description: $("#dashDesc").value, ruleset: ($("#wizRuleset") || {}).value, theme: $("#wizTheme").value, vision: $("#wizVision").checked,
    features: Object.fromEntries([...document.querySelectorAll("#wizFeatures input")].map(i => [i.name, i.checked])) });
  const copyOf = () => camps.find(c => c.ref === $("#wizFrom").value) || null;
  function wizShow(n) {
    if (n === 2 && !$("#dashTitle").value.trim()) { say("Give the campaign a title first.", true); return $("#dashTitle").focus(); }
    const copy = copyOf();
    if (copy && (n === 2 || n === 3)) n = n > step ? 4 : 1;
    step = n; say("");
    document.querySelectorAll("#dashboard [data-wiz]").forEach(d => { d.hidden = Number(d.dataset.wiz) !== n; });
    document.querySelectorAll("#wizSteps li").forEach((li, i) => { li.classList.toggle("on", i + 1 === n); li.hidden = !!copy && (i === 1 || i === 2); });
    $("#dashDesc").hidden = !!copy;
    $("#wizNext").hidden = n === 4; $("#dashCreate").hidden = n !== 4;
    if (n === 4 && copy) $("#wizReview").textContent = wizAnswers().title.trim() + ". A copy of " + copy.title + " with everything in it. " + copy.title + " stays as it is.";
    else if (n === 4) { const a = wizAnswers(), on = FEATURES.filter(([k]) => a.features[k]).map(f => f[1]); $("#wizReview").textContent = a.title.trim() + ". Rules: fifth edition (2014). Colours: " + (THEMES.find(t => t[0] === a.theme) || THEMES[0])[1] + ". Features: " + (on.join(", ") || "none") + "."; }
  }
  async function create() {
    const req = wizardRequest(wizAnswers()), copy = copyOf();
    if (!req.title) { wizShow(1); return say("Give the campaign a title.", true); }
    if (copy) say("Copying " + copy.title + ". A big campaign can take a minute...");
    const c = await withPassphrase(() => copy ? withGameKey(null, () => call("POST", "/api/library/campaigns/duplicate", { ref: copy.ref, title: req.title }, [running && running.id])) : call("POST", "/api/library/campaigns", req));
    if (!c.ok) return say(c.message, true);
    const made = copy ? c.out.campaign : c.out;
    camps = [...camps, made]; $("#dashTitle").value = $("#dashDesc").value = $("#wizFrom").value = ""; // it is made: pressed again, the button must not make a second one
    way(""); await refresh();
    if (await edit(made.ref, copy ? "campaign" : "maps") === false) say(made.title + " is made and in the list below. Press " + (copy ? "Edit" : "Go on") + " beside it when you want to fill it.");
  }
  async function download(ref) {
    const r = await withPassphrase(async () => { const x = await fetch("/api/library/export?ref=" + encodeURIComponent(ref), { headers: headers() }); return { ok: x.ok, code: null, res: x, message: "That could not be exported." }; });
    if (!r.ok) { let m = r.message; try { m = (await r.res.json()).error.message; } catch {} return say(m, true); }
    const url = URL.createObjectURL(await r.res.blob()), a = document.createElement("a");
    a.href = url; a.download = ref.split("/").pop() + ".zip"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    say("Exported " + ref.split("/").pop() + ".zip. Import it in another Diabolic VTT under Create or import.");
  }
  async function check(ref) {
    const r = await withPassphrase(() => call("GET", "/api/library/validate?ref=" + encodeURIComponent(ref)));
    if (!r.ok) return say(r.message, true);
    const v = r.out; say((v.ok ? "Passes. " : "Does not pass. ") + v.errors.concat(v.warnings).slice(0, 6).join(" ") + " (" + v.summary.maps + " maps, " + v.summary.monsters + " monsters, " + v.summary.npcs + " NPCs.)", !v.ok);
  }
  // Import: choose a file, look at what is in it, add it, play. Nothing is added before "Add this campaign".
  let bring = null; // { file, title, out }: the file being looked at
  function bringStep(n, html) {
    document.querySelectorAll("#flowSteps li").forEach((li, i) => li.classList.toggle("on", i + 1 === n));
    $("#flowChoose").hidden = n !== 1; $("#flowFound").hidden = n === 1; $("#flowFound").innerHTML = html || "";
    if (n === 1) { bring = null; $("#dashImportFile").value = ""; return; }
    const at = $("#flowFound").querySelector("input, button"); if (at) at.focus();
  }
  async function send(b, step) {
    const q = "?step=" + step + "&leave=1" + (b.title ? "&title=" + encodeURIComponent(b.title) : "");
    return withPassphrase(async () => { const x = await fetch("/api/library/import" + q, { method: "POST", headers: { ...headers(), "Content-Type": "application/zip" }, body: b.file }); let out = null; try { out = await x.json(); } catch {} const e = out && out.error; return { ok: x.ok, status: x.status, out, code: e && e.code, details: e && e.details, message: (e && e.message) || "That could not be imported." }; });
  }
  async function look(file, title = "") {
    const b = bring = { file, title };
    say("Looking at " + file.name + ". A big campaign can take a minute...");
    const r = await send(b, "check").catch(() => ({ ok: false, message: "The server could not be reached, or it refused a file this large." }));
    if (bring !== b) return; // another file was chosen meanwhile
    say("");
    if (r.ok) { b.out = r.out; return bringStep(2, CampaignFlow.checkHtml(r.out, file.name, canCreate())); }
    if (r.code === "DM_REQUIRED") { bringStep(1); return say(r.message, true); } // no passphrase was given
    bringStep(2, r.code === "NEEDS_TITLE" ? CampaignFlow.checkHtml(null, file.name) : CampaignFlow.refusedHtml(r.message, r.details, file.name));
  }
  async function addBrought() {
    const b = bring, title = $("#flowTitle").value.trim();
    if (!title) { say("Give the campaign a title.", true); return $("#flowTitle").focus(); }
    b.title = title; say("Adding " + title + "...");
    const r = await send(b, "apply");
    if (!r.ok) { say(""); return bringStep(2, CampaignFlow.refusedHtml(r.message, r.details, b.file.name)); }
    b.out = r.out; await refresh(); say("");
    bringStep(3, CampaignFlow.addedHtml(r.out, canCreate()));
  }
  async function bringClick(b) {
    if (b.id === "flowNamed") { const t = $("#flowTitle").value.trim(); if (!t) { say("Give the campaign a title.", true); return $("#flowTitle").focus(); } return look(bring.file, t); }
    if (b.id === "flowAdd") return addBrought();
    const what = b.dataset.flow, out = bring && bring.out;
    if (what === "other") return bringStep(1);
    if (what === "done") return way("");
    if (what === "play") return startOf("custom/" + out.id, "");
    if (what === "change") return edit("custom/" + out.id, out.summary.maps ? "campaign" : "maps");
  }
  // Create, Go on or Edit: a Create session on a custom campaign, in the tabletop's own builders. The session left before is
  // opened again, with all that was made in it, as long as it can still be saved to the campaign.
  async function edit(ref, part) {
    const of = camps.find(c => c.ref === ref), left = of && CampaignFlow.sessionFor(of, saved, g => !g.protected || !!keyOf(g.id) || oneCode() || !!(running && running.session));
    // With the Creator's own page (the server says so: BUILDERS=1) the campaign is made there, beside the open game, which stays open
    // and is not asked about. A session that is itself the open game goes on at the table, as ever.
    if (running && running.campaignPage && !(left && left.id === running.id)) { location.href = "/campaign.html?campaign=" + encodeURIComponent(ref) + "&part=" + encodeURIComponent(left ? (of.status === "draft" ? "next" : "campaign") : part || "campaign"); return true; }
    if (left) return resume(left.id, of.status === "draft" ? "next" : "campaign");
    if (!await mayClose(null, "The Create session of " + (of ? of.title : "this campaign"))) return false;
    const r = await withGameKey(null, () => call("POST", "/api/games", { campaign: ref, mode: "authoring", name: "Create session" }, [running && running.id]));
    if (!r.ok) return say(r.message, true);
    entered(r.out.game, r.out.dmKey, part);
  }
  function open(enter, tab = "start") {
    onEnter = enter;
    $("#dashboard").hidden = false; $("#join .row").hidden = true; $("#dashKey").hidden = true;
    show(tab); way("");
    refresh().catch(e => say(e.message, true));
  }
  function close() { $("#dashboard").hidden = true; $("#join .row").hidden = false; }
  function wire() {
    document.querySelectorAll("#dashboard [data-dash]").forEach(b => b.onclick = () => show(b.dataset.dash));
    $("#dashNoneImport").onclick = $("#dashNewImport").onclick = $("#flowImport").onclick = () => begin("import");
    $("#dashNoneCreate").onclick = $("#dashNewCreate").onclick = $("#flowCreate").onclick = () => begin("create");
    $("#flowLeave").onclick = () => way("");
    $("#dashNoneResume").onclick = () => show("join");
    $("#dashStart").onclick = () => start().catch(e => say(e.message, true));
    $("#dashJoin").onclick = () => joinTyped().catch(e => say(e.message, true));
    $("#dashCreate").onclick = () => once(create).catch(e => say(e.message, true));
    $("#wizNext").onclick = () => wizShow(step + 1); $("#wizBack").onclick = () => step === 1 ? way("") : wizShow(step - 1); $("#wizFrom").onchange = () => wizShow(1);
    $("#wizTheme").innerHTML = THEMES.map(t => `<option value="${esc(t[0])}">${esc(t[1])}</option>`).join("");
    $("#wizFeatures").innerHTML = FEATURES.map(([k, label, on]) => `<label><input type="checkbox" name="${k}"${on ? " checked" : ""}> ${esc(label)}</label>`).join("");
    $("#dashImportFile").onchange = e => { const f = e.target.files[0]; if (f) look(f).catch(x => say(x.message, true)); };
    $("#flowFound").onclick = e => { const b = e.target.closest("button"); if (b) once(() => bringClick(b)).catch(x => say(x.message, true)); };
    $("#dashBack").onclick = close;
    $("#dashGames").onclick = e => {
      const k = e.target.closest("[data-showkey]"); if (k) { k.hidden = true; k.nextElementSibling.hidden = false; k.nextElementSibling.querySelector("button").focus(); return; }
      const c = e.target.closest("[data-copy]"); if (c) return copyText(c.dataset.copy).then(ok => say(ok ? "Copied." : "This browser does not allow copying. Select the text and copy it.", !ok));
      const m = e.target.closest("[data-game]"); if (m) return once(() => manageGame(m.dataset.game, m.dataset.key)).catch(x => say(x.message, true));
      const b = e.target.closest("[data-resume]"); if (b) resume(b.dataset.resume).catch(x => say(x.message, true));
    };
    $("#dashDrafts").onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      const fail = x => say(x.message, true);
      if (b.dataset.camp) return once(() => manageCampaign(b.dataset.camp, b.dataset.key)).catch(fail);
      if (b.dataset.edit) edit(b.dataset.edit).catch(fail); else if (b.dataset.check) check(b.dataset.check).catch(fail); else if (b.dataset.export) download(b.dataset.export).catch(fail);
    };
    $("#joinCode").addEventListener("input", e => { e.target.value = normalCode(e.target.value); });
  }
  // ----- Join as Player (app.js): start a campaign with no DM, or open a game by its code -----
  // The campaigns a player can start: { groups } or { message }.
  async function playCampaigns() {
    const r = await call("GET", "/api/library/campaigns");
    if (r.code === "DM_REQUIRED") return { message: "At this table the DM starts the games. Ask for the game code and use Join a game." };
    return r.ok ? { groups: startGroups(r.out) } : { message: r.message };
  }
  // Start one and keep its key in this browser: { game } or { message }.
  async function playStart(ref) {
    const r = await call("POST", "/api/games", { campaign: ref, by: "player" }, [running && running.id]); // by a player: its join code also lets a DM in
    if (r.code === "GAME_IN_PROGRESS" || r.code === "DM_SEATED") return { message: "Another game is being played now. Join it with its code, or wait until it is over." };
    if (!r.ok) return { message: r.message };
    if (r.out.dmKey) remember(r.out.game.id, r.out.dmKey);
    running = { ...(running || {}), ...r.out.game, title: titleOf(r.out.game), needsCode: true };
    return { game: r.out.game };
  }
  // A player's code: the game is opened if it is not the one running. Answers what went wrong, or "".
  async function playOpen(typed) {
    const r = await call("POST", "/api/join", { code: normalCode(typed) }, [running && running.id]);
    if (r.ok) running = { ...(running || {}), id: r.out.id, name: r.out.name, needsCode: true };
    return r.ok ? "" : r.message;
  }
  // Vision switched on here is not what a new game starts with, unless the campaign says so: else its players would see whole rooms.
  async function visionNote() {
    if (typeof state !== "object" || !state || !Object.keys(state.visionOn || {}).length) return "";
    const r = await fetch("/api/creator", { headers: { ...headers([running && running.id]), "X-Connection": connection } }).then(async a => ({ ok: a.ok, out: await a.json() }), () => ({ ok: false }));
    return r.ok && r.out.campaign && r.out.campaign.visionAtStart === false ? " New games of it start with vision off, so players see whole maps: to change that, open the Creator, tick \u201cStart every map with vision on\u201d and save again." : "";
  }
  // In the tabletop: a new game of the campaign a Create session has just saved. The session is left, so this screen's own
  // connection is closed first (leave): else the server's news of the change would take the page away before the key is kept.
  async function playSaved(ref, name, leave) {
    await loadRunning(); leave();
    const r = await call("POST", "/api/games", { campaign: ref, name }, [running && running.id]);
    if (!r.ok) return { message: r.message };
    if (r.out.dmKey) remember(r.out.game.id, r.out.dmKey);
    return { game: r.out.game, dmKey: r.out.dmKey || "", oneCode: oneCode(), session: !!(running && running.session) };
  }
  // In the tabletop: Save to library, for the DM of a Create session
  async function saveToLibrary(game) {
    const r = await call("POST", "/api/games/" + encodeURIComponent(game.id) + "/save-to-library", undefined, [game.id]);
    return r.ok ? { ok: true, text: "Saved to the library as version " + r.out.templateVersion + ": " + r.out.maps + " uploaded map(s), " + r.out.sheets + " monster and NPC sheet(s), " + r.out.tokens + " placed token(s). It is now under Start." + await visionNote() } : { ok: false, text: r.message };
  }
  return { ...pure, open, close, wire, loadRunning, keyOf, remember, forget, enterByCode, playCampaigns, playStart, playOpen, running: () => running, saveToLibrary, playSaved, headers, withPassphrase };
});
