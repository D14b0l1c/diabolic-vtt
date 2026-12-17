// Diabolic VTT - the DM dashboard on the join screen: Start, Join and Create (docs/dm-dashboard.md), and the keys a DM holds.
// A DM's game keys are kept in this browser (localStorage "dvtt-game-keys": game id -> key), one per game, and sent with every
// dashboard request that may leave or open a game. The deployment's passphrase, when there is one, is the one the page already
// keeps for the tab (sessionStorage "dvtt-dm-key"). The pure helpers at the top are shared with the tests; the rest is the page.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Dashboard = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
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
      if (list.length) out.push({ label, campaigns: list.map(c => ({ ref: c.ref, title: c.title + (c.templateVersion ? " (version " + c.templateVersion + ")" : "") })) });
    }
    return out;
  }
  // a game in the Join list, in words
  function gameLine(g, running) {
    const what = g.mode === "authoring" ? "Create session" : g.campaign && g.campaign.title ? g.campaign.title : "Game";
    const when = g.lastPlayedAt || g.createdAt;
    return g.name + " · " + what + (g.id === running ? " · running now" : when ? " · last played " + String(when).slice(0, 10) : "");
  }
  // the keys a request needs first (the game opened and the game left), then the others this browser holds; 10 at most
  function keysFor(all, ids) {
    const first = ids.map(id => all[id]).filter(Boolean), rest = Object.entries(all).filter(([id]) => !ids.includes(id)).map(([, k]) => k);
    return [...new Set([...first, ...rest])].slice(0, 10);
  }
  // The campaign wizard (Create): colour choices and feature switches, and the request its answers make.
  const THEMES = [["", "The standard colours", null], ["forest", "Forest", { accent: "#4c9a5b", bg: "#0f1a12" }], ["frost", "Frost", { accent: "#5aa9e6", bg: "#0e1620" }],
    ["ember", "Ember", { accent: "#e0762a", bg: "#1a110c" }], ["royal", "Royal", { accent: "#9b6bd6", bg: "#150f1f" }]];
  const FEATURES = [["dynamicLighting", "Dynamic lighting and vision", true], ["individualFog", "Fog of war for each hero", true], ["interactiveDoors", "Doors heroes can open", true],
    ["dynamicScaling", "Monsters scale to the party's level", true], ["splitParty", "Heroes in different rooms", true], ["campaignClock", "A campaign clock", false],
    ["devilsDie", "The Devil's Die lair table", false], ["tricksOrTreats", "Tricks and treats (candy)", false], ["essence", "Essences and clues", false], ["finalProgression", "A final progression (toll and dawn)", false]];
  function wizardRequest({ title, description, theme, features, vision }) {
    const t = THEMES.find(x => x[0] === theme);
    return { title: String(title || "").trim(), description: String(description || "").trim(), ruleset: "5e-2014", features: Object.fromEntries(FEATURES.map(([k]) => [k, !!(features || {})[k]])),
      ...(t && t[2] ? { theme: { name: t[1], colors: { ...t[2] } } } : {}), ...(vision ? { visionAtStart: true } : {}) };
  }
  const pure = { lookup, normalCode, startGroups, gameLine, keysFor, wizardRequest, THEMES, FEATURES, CODE, GAME_ID };
  if (typeof document === "undefined") return pure;

  // ---------- the page ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const allKeys = () => { try { const k = JSON.parse(localStorage.getItem(KEYS) || "{}"); return k && typeof k === "object" ? k : {}; } catch { return {}; } };
  const keyOf = id => allKeys()[id] || "";
  function remember(id, key) { const k = allKeys(); k[id] = key; localStorage.setItem(KEYS, JSON.stringify(k)); }
  let running = null, onEnter = null;
  function headers(ids = []) {
    const h = { "Content-Type": "application/json" }, pass = sessionStorage.getItem("dvtt-dm-key") || "", ks = keysFor(allKeys(), ids);
    if (pass) h["x-dm-key"] = pass;
    if (ks.length) h["x-game-key"] = ks.join(",");
    return h;
  }
  async function call(method, path, body, ids) {
    const r = await fetch(path, { method, headers: headers(ids), body: body === undefined ? undefined : JSON.stringify(body) });
    let out = null; try { out = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, out, code: out && out.error && out.error.code, message: (out && out.error && out.error.message) || (r.ok ? "" : "That could not be done.") };
  }
  const say = (text, bad) => { const m = $("#dashMsg"); m.textContent = text || ""; m.classList.toggle("bad", !!bad); };
  // The running game, for the join screen: whether a player needs a code. Asked once when the page loads.
  async function loadRunning() {
    try { running = await (await fetch("/api/games/running")).json(); } catch { running = null; }
    $("#joinCode").hidden = !(running && running.needsCode);
    return running;
  }
  // A request the deployment's passphrase guards: ask for it once, then try again.
  async function withPassphrase(fn) {
    let r = await fn();
    if (r.code === "DM_REQUIRED") {
      const typed = prompt("This server asks for the DM passphrase:");
      if (!typed) return r;
      sessionStorage.setItem("dvtt-dm-key", typed);
      r = await fn();
    }
    return r;
  }
  // A request that needs a game's DM key this browser does not have: ask for it once, then try again.
  async function withGameKey(id, fn) {
    let r = await fn();
    if (r.code === "DM_KEY_REQUIRED" || r.code === "GAME_IN_PROGRESS") {
      const which = r.code === "GAME_IN_PROGRESS" ? (running && running.id) : id;
      const typed = which && prompt(r.code === "GAME_IN_PROGRESS" ? "A game is being played. To leave it, type its DM key:" : "Type this game's DM key:");
      if (!typed) return r;
      remember(which, typed.trim());
      r = await fn();
    }
    return r;
  }
  function show(tab) {
    document.querySelectorAll("#dashboard [data-dash]").forEach(b => { b.classList.toggle("on", b.dataset.dash === tab); b.setAttribute("aria-selected", b.dataset.dash === tab); });
    document.querySelectorAll("#dashboard [data-dash-panel]").forEach(p => { p.hidden = p.dataset.dashPanel !== tab; });
    say("");
  }
  async function refresh() {
    await loadRunning();
    $("#dashRunning").textContent = running ? "Running now: " + running.name + (running.title && running.title !== running.name ? " (" + running.title + ")" : "") + (running.mode === "authoring" ? " · Create session" : "") : "";
    $("#dashTrusted").hidden = !!(running && running.dmProtected);
    const lib = await withPassphrase(() => call("GET", "/api/library/campaigns"));
    if (!lib.ok) return say(lib.message, true);
    $("#dashCampaign").innerHTML = startGroups(lib.out).map(g => `<optgroup label="${esc(g.label)}">${g.campaigns.map(c => `<option value="${esc(c.ref)}">${esc(c.title)}</option>`).join("")}</optgroup>`).join("") || `<option value="">No campaign yet: use Create</option>`;
    $("#dashDrafts").innerHTML = lib.out.map(c => `<li><span>${esc(c.title)}${c.kind !== "custom" ? " (read only)" : c.status === "draft" ? " (draft)" : " (version " + esc(c.templateVersion) + ")"}</span> ${c.kind === "custom" ? `<button class="mini" data-edit="${esc(c.ref)}">Edit</button> ` : ""}<button class="mini" data-check="${esc(c.ref)}">Check</button> <button class="mini" data-export="${esc(c.ref)}">Export</button></li>`).join("");
    const games = await call("GET", "/api/games");
    if (!games.ok) return say(games.message, true);
    $("#dashGames").innerHTML = games.out.games.map(g => `<li><span>${esc(gameLine(g, games.out.running))}</span> <button class="mini" data-resume="${esc(g.id)}">${g.id === games.out.running ? "Continue" : "Resume"}</button></li>`).join("") || `<li class="hint">No saved games yet.</li>`;
  }
  // a game is running for this DM now: keep its key, show its key and code once when it is new, then enter
  function entered(game, dmKey) {
    running = { ...(running || {}), ...game }; // the game the page joins now, whose key goes with the DM's screen
    if (dmKey) {
      remember(game.id, dmKey);
      const box = $("#dashKey");
      box.innerHTML = `<p><b>${esc(game.name)}</b> is running.</p>${game.mode === "authoring" ? `<p class="hint">A Create session is yours alone: players join the games started from the campaign once it is saved.</p>` : `<p>Players' join code: <b class="code">${esc(game.joinCode)}</b></p>`}` +
        `<p>Your DM key for this game: <code>${esc(dmKey)}</code><br><span class="hint">This browser keeps it. Write it down too: it is shown only now, and it is what lets you resume this game as its DM from another device.</span></p>` +
        `<button id="dashEnter">Open the game</button>`;
      box.hidden = false;
      $("#dashEnter").onclick = () => onEnter(game);
      return;
    }
    onEnter(game);
  }
  async function start() {
    const ref = $("#dashCampaign").value;
    if (!ref) return say("Pick a campaign first, or make one with Create.", true);
    const r = await withGameKey(null, () => call("POST", "/api/games", { campaign: ref, name: $("#dashGameName").value.trim() }, [running && running.id]));
    if (!r.ok) return say(r.message, true);
    entered(r.out.game, r.out.dmKey);
  }
  async function resume(id) {
    const r = await withGameKey(id, () => call("POST", "/api/games/" + encodeURIComponent(id) + "/resume", undefined, [id, running && running.id]));
    if (!r.ok) return say(r.message, true);
    entered(r.out.game, null);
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
  // the wizard: four steps, then the campaign is made and the Campaign Creator opens in a Create session
  let step = 1;
  const wizAnswers = () => ({ title: $("#dashTitle").value, description: $("#dashDesc").value, theme: $("#wizTheme").value, vision: $("#wizVision").checked,
    features: Object.fromEntries([...document.querySelectorAll("#wizFeatures input")].map(i => [i.name, i.checked])) });
  function wizShow(n) {
    if (n === 2 && !$("#dashTitle").value.trim()) return say("Give the campaign a title first.", true);
    step = n; say("");
    document.querySelectorAll("#dashboard [data-wiz]").forEach(d => { d.hidden = Number(d.dataset.wiz) !== n; });
    document.querySelectorAll("#wizSteps li").forEach((li, i) => li.classList.toggle("on", i + 1 === n));
    $("#wizBack").hidden = n === 1; $("#wizNext").hidden = n === 4; $("#dashCreate").hidden = n !== 4;
    if (n === 4) { const a = wizAnswers(), on = FEATURES.filter(([k]) => a.features[k]).map(f => f[1]); $("#wizReview").textContent = a.title.trim() + ". Rules: fifth edition (2014). Colours: " + (THEMES.find(t => t[0] === a.theme) || THEMES[0])[1] + ". Features: " + (on.join(", ") || "none") + "."; }
  }
  async function create() {
    const req = wizardRequest(wizAnswers());
    if (!req.title) { wizShow(1); return say("Give the campaign a title.", true); }
    const c = await withPassphrase(() => call("POST", "/api/library/campaigns", req));
    if (!c.ok) return say(c.message, true);
    return edit(c.out.ref);
  }
  async function download(ref) {
    const r = await withPassphrase(async () => { const x = await fetch("/api/library/export?ref=" + encodeURIComponent(ref), { headers: headers() }); return { ok: x.ok, code: null, res: x, message: "That could not be exported." }; });
    if (!r.ok) { let m = r.message; try { m = (await r.res.json()).error.message; } catch {} return say(m, true); }
    const url = URL.createObjectURL(await r.res.blob()), a = document.createElement("a");
    a.href = url; a.download = ref.split("/").pop() + ".zip"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    say("Exported " + ref.split("/").pop() + ".zip. Import it in another Diabolic VTT under Create.");
  }
  async function check(ref) {
    const r = await withPassphrase(() => call("GET", "/api/library/validate?ref=" + encodeURIComponent(ref)));
    if (!r.ok) return say(r.message, true);
    const v = r.out; say((v.ok ? "Passes. " : "Does not pass. ") + v.errors.concat(v.warnings).slice(0, 6).join(" ") + " (" + v.summary.maps + " maps, " + v.summary.monsters + " monsters, " + v.summary.npcs + " NPCs.)", !v.ok);
  }
  async function importFile() {
    const f = $("#dashImportFile").files[0];
    if (!f) return say("Choose a campaign ZIP first.", true);
    const r = await withPassphrase(async () => { const x = await fetch("/api/library/import", { method: "POST", headers: { ...headers(), "Content-Type": "application/zip" }, body: f }); let out = null; try { out = await x.json(); } catch {} return { ok: x.ok, status: x.status, out, code: out && out.error && out.error.code, message: (out && out.error && out.error.message) || "That could not be imported." }; });
    if (!r.ok) return say(r.message + (r.out && r.out.error && r.out.error.details && r.out.error.details.length ? " " + r.out.error.details.slice(0, 4).join(" ") : ""), true);
    say("Imported " + r.out.title + ". It is under Start."); $("#dashImportFile").value = ""; refresh().catch(() => {});
  }
  // Create (or Edit): a Create session on a custom campaign, in the tabletop's own builders
  async function edit(ref) {
    const r = await withGameKey(null, () => call("POST", "/api/games", { campaign: ref, mode: "authoring", name: "Create session" }, [running && running.id]));
    if (!r.ok) return say(r.message, true);
    entered(r.out.game, r.out.dmKey);
  }
  function open(enter) {
    onEnter = enter;
    $("#dashboard").hidden = false; $("#join .row").hidden = true; $("#dashKey").hidden = true;
    show("start"); wizShow(1);
    refresh().catch(e => say(e.message, true));
  }
  function close() { $("#dashboard").hidden = true; $("#join .row").hidden = false; }
  function wire() {
    document.querySelectorAll("#dashboard [data-dash]").forEach(b => b.onclick = () => show(b.dataset.dash));
    $("#dashStart").onclick = () => start().catch(e => say(e.message, true));
    $("#dashJoin").onclick = () => joinTyped().catch(e => say(e.message, true));
    $("#dashCreate").onclick = () => create().catch(e => say(e.message, true));
    $("#wizNext").onclick = () => wizShow(step + 1); $("#wizBack").onclick = () => wizShow(step - 1);
    $("#wizTheme").innerHTML = THEMES.map(t => `<option value="${esc(t[0])}">${esc(t[1])}</option>`).join("");
    $("#wizFeatures").innerHTML = FEATURES.map(([k, label, on]) => `<label><input type="checkbox" name="${k}"${on ? " checked" : ""}> ${esc(label)}</label>`).join("");
    $("#dashImport").onclick = () => importFile().catch(e => say(e.message, true));
    $("#dashBack").onclick = close;
    $("#dashGames").onclick = e => { const b = e.target.closest("[data-resume]"); if (b) resume(b.dataset.resume).catch(x => say(x.message, true)); };
    $("#dashDrafts").onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      const fail = x => say(x.message, true);
      if (b.dataset.edit) edit(b.dataset.edit).catch(fail); else if (b.dataset.check) check(b.dataset.check).catch(fail); else if (b.dataset.export) download(b.dataset.export).catch(fail);
    };
    $("#joinCode").addEventListener("input", e => { e.target.value = normalCode(e.target.value); });
  }
  // In the tabletop: Save to library, for the DM of a Create session
  async function saveToLibrary(game) {
    const r = await call("POST", "/api/games/" + encodeURIComponent(game.id) + "/save-to-library", undefined, [game.id]);
    return r.ok ? { ok: true, text: "Saved to the library as version " + r.out.templateVersion + ": " + r.out.maps + " uploaded map(s), " + r.out.sheets + " monster and NPC sheet(s), " + r.out.tokens + " placed token(s). It is now under Start." } : { ok: false, text: r.message };
  }
  return { ...pure, open, close, wire, loadRunning, keyOf, remember, running: () => running, saveToLibrary };
});
