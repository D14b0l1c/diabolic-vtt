// Diabolic VTT client
const $ = s => document.querySelector(s);
let me = { name: localStorage.getItem("dvtt-name") || "", role: "player" };
let catalog = { maps: [], tokens: [], monsters: [] }, state = { map: null, tokens: [], sheets: [], grid: {} };
let view = { x: 0, y: 0, z: 1 }, sel = null, dmView = null;
let users = [];
let awayHeroes = []; // the heroes that stepped out because their player left or was kicked (their ids, told with who is online)
let toldPlaying = null; // the hero this screen last told the server it is playing
let pickedHero = null; // a hero the player just tapped, told to the server as meant (player.js)
let connection = ""; // this screen's connection id from the server's hello: a new one after every reconnect
const send = a => {
  if ((a.type === "chat" || a.type === "roll") && !a.channel) a.channel = $("#chan").value || "public"; // every roll follows the chat channel
  // x-connection: the server takes who is sending (and whether it is the DM) from this screen's connection, not from the body
  const body = JSON.stringify({ ...a, who: me.name, role: me.role });
  // a server that plays from its database: the action gets a name, so it can be sent again when the answer was lost (named-actions.js)
  const sent = typeof NamedActions === "object" && NamedActions.wants(a.type) ? NamedActions.send(body)
    : fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json", "X-Connection": connection }, body });
  // a player never presses something and sees nothing: any refusal pops up in plain words (what asked may say more after it)
  // (one message: whoever asked usually says why in its own words a moment later, and then this plain line is not shown)
  const asked = Date.now(), plain = () => setTimeout(() => { if (typeof toast === "function" && (toast.at || 0) < asked) toast("That did not work. Try again.", "bad"); }, 300);
  if (me.role !== "dm" && !QUIET_SENDS.includes(a.type)) sent.then(r => { if (!r.ok && !r.saveTold) plain(); }, e => { if (!e || !e.saveTold) plain(); });
  return sent;
};
if (typeof NamedActions === "object") NamedActions.use({
  post: (headers, body) => fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body }),
  connection: () => connection, name: () => me.name + "/" + me.role,
  tell: text => { if (typeof toast === "function") toast(text, "bad"); alertLog(text); }
});
const QUIET_SENDS = ["typing", "storyRead", "playing", "fightSeen"]; // sent by the screen itself, not by a press
// An action the server may refuse in words (a limit was reached, there is nothing to do it with): the refusal is shown to
// the person who asked, as a pop-up and in their own log.
const sendTold = a => send(a).then(async r => {
  if (!r.ok && !r.saveTold) { const text = (await refusalText(r)).trim() || "That could not be done."; if (typeof toast === "function") toast(text, "bad"); alertLog(text); }
  return r;
});
// For a press whose answer is words ("Everyone rests": who did not, and why): they are shown, and stay in the log.
const saidBack = async r => {
  const text = r.ok && r.status === 200 ? ((await r.json().catch(() => null)) || {}).message : "";
  if (text) { if (typeof toast === "function") toast(text, "good"); alertLog(text); }
  return r;
};
// What a refused request says: the message of a {"error":{"code","message"}} answer, or the plain text of an older one
async function refusalText(r) {
  const text = await r.text();
  try { const m = JSON.parse(text).error.message; if (typeof m === "string") return m; } catch {}
  return text;
}
const isDM = () => me.role === "dm";
// which room this screen shows: the DM picks freely; a player sees the room of the hero they play
// A screen plays the hero it chose, never one because of the name typed on it. Protected mode: the signed-in player's own too.
function playing() { const s = SheetRoles.heroes(state.sheets), id = rememberedHero(), own = screenName(); return s.find(x => x.id === id) || (own && s.find(x => x.owner === own)) || null; }
function screenName() { return typeof authMode === "string" && authMode === "protected" ? me.name : ""; }
// whether a hero's sheet is this screen's
function mySheet(sh) { return !!sh && (screenName() ? sh.owner === screenName() : (playing() || {}).id === sh.id); }
function viewMap() { if (isDM()) return dmView || state.map; const p = playing(); return (p && p.room) || state.map; }
// The hero this screen chose, kept through a reload or a reconnect whatever name it joins under: the tab's own choice, else
// (a tab opened again) the last one made in this browser.
function rememberedHero() { const own = typeof sessionStorage === "object" ? sessionStorage.getItem("dvtt-play") : null; return own ?? localStorage.getItem("dvtt-play") ?? ""; }

// ---------- join ----------
$("#name").value = me.name;
// Protected mode (AUTH_MODE=protected on the server, docs/security-model.md): a player signs in with their name and the join
// code the DM made for them, the DM with the DM passphrase, and a page that is still signed in goes straight back in. Trusted
// mode (the default): the join screen is exactly as it always was.
let authMode = "trusted";
// The answer may come while the page's later scripts are still being read (sheet.js, monsters.js...): going back into the
// game draws with them, so it waits until every script is there.
const pageRead = new Promise(done => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", done, { once: true }) : done()));
const authKnown = fetch("/api/auth/session").then(r => (r.ok ? r.json() : null)).catch(() => null).then(async s => {
  if (!s || s.mode !== "protected") return;
  await pageRead;
  authMode = "protected";
  $("#secret").hidden = false;
  $("#joinHint").hidden = false;
  $("#joinHint").textContent = "Players: your name and the join code your DM gave you. DM: the DM passphrase, or your name and the sign-in code that was made for you.";
  // Phase 10: the DM's Games button comes back here signed in; the session is the DM of every game, so the dashboard opens
  if (s.signedIn && s.role === "dm" && sessionStorage.getItem("dvtt-games") && typeof Dashboard !== "undefined") { sessionStorage.removeItem("dvtt-games"); Dashboard.open(() => joinAs(s.name, s.role, false), "join"); }
  else if (s.signedIn) joinAs(s.name, s.role, false);
});
async function signIn(role, direct) {
  const hint = $("#joinHint"), r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, name: $("#name").value.trim(), secret: $("#secret").value }) }).catch(() => null);
  if (!r || !r.ok) { hint.textContent = r ? (await refusalText(r)).trim() || "That did not work." : "The game could not be reached."; return; }
  const s = await r.json();
  $("#secret").value = "";
  // a DM who signs in from the join screen gets the DM dashboard first (the session is the DM's authority there too)
  if (s.role === "dm" && !direct && typeof Dashboard !== "undefined") Dashboard.open(() => joinAs(s.name, s.role, false));
  else joinAs(s.name, s.role, false);
  if (typeof SignIns === "object") SignIns.mount(document); // the DM's sign-ins panel, now that this page is signed in
}
// Somebody who types no name is given one by the server that nobody else has: "Adventurer", "Adventurer 2", "Adventurer 3"...
// The name is settled when the screen connects (the server's hello says which it is): two people joining at the same moment,
// or a guest coming back to find the name taken, get different names. A guest name that is still in the name box on a later
// visit is still a guest name.
// The DM's button opens the DM dashboard (client/dashboard.js): Start, Join or Create, then the game. A ?join=dm link goes
// straight into the game being played, as before.
let game = null; // the running game as the server's hello tells it: { id, name, mode, joinCode (the DM's screen only) }
function joinButton(role, direct) {
  if (authMode === "protected") return signIn(role, direct);
  const typed = $("#name").value.trim();
  // a game that asks for a join code: say so here, before the server refuses an empty one
  if (role !== "dm" && !$("#joinCode").hidden && !$("#joinCode").value.trim()) {
    $("#joinMsg").textContent = "Type the join code from your DM."; $("#joinMsg").classList.add("bad"); return $("#joinCode").focus();
  }
  // the players' join code typed on the join screen (or from a ?code= link): kept for this tab and sent when a player connects
  if (role !== "dm") sessionStorage.setItem("dvtt-join-code", ($("#joinCode").value || "").trim());
  // one code for everybody (the server's ONE_CODE): the code typed here and the DM's button go straight into that game
  const oneCode = typeof Dashboard !== "undefined" && (Dashboard.running() || {}).oneCode, code = $("#joinCode").value.trim();
  const go = (name, guest) => {
    if (role !== "dm" || direct || typeof Dashboard === "undefined") return joinAs(name, role, guest);
    const enter = () => joinAs(name, "dm", guest);
    if (!oneCode || $("#joinCode").hidden || !code) return Dashboard.open(enter);
    Dashboard.enterByCode(code, enter).then(message => { if (message) { $("#joinMsg").textContent = message; $("#joinMsg").classList.add("bad"); } });
  };
  if (typed) return go(typed, typed === localStorage.getItem("dvtt-guest"));
  fetch("/api/guest-name").then(r => (r.ok ? r.text() : "")).catch(() => "").then(n => go(n.trim() || "Adventurer", true));
}
// Join as DM puts the player's choice away first (Start a campaign, Join a game): it would stay above the DM's dashboard.
document.querySelectorAll("#join .row button[data-role]").forEach(b => b.onclick = () => {
  if (b.dataset.role === "player" && typeof Play === "object") return Play.open();
  if (b.dataset.role === "dm" && typeof Play === "object" && !Play.close()) return; // a campaign is being started for a player: wait for it
  joinButton(b.dataset.role, false);
});
// Enter in the name or join code field joins as a player, as Join as Player does (not in the protected game's code or
// passphrase field, which is the DM's too)
for (const f of ["#name", "#joinCode"]) $(f).addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.isComposing || !$("#secret").hidden) return;
  e.preventDefault(); if (typeof Play !== "object") joinButton("player", false); else if (Play.joining()) Play.join(); else Play.open();
});
let runningKnown = null; // settled when the page knows which game is running: whether it needs a join code, and which DM key of this browser is its key
if (typeof Dashboard !== "undefined") { Dashboard.wire(); runningKnown = Dashboard.loadRunning(); }
// a link may carry the players' join code (?code=ABC234); a message from the last game is shown once (it ended, or refused us)
// and a page reloaded in the same tab keeps the code typed before, so a player only presses Join again
{ const q = new URLSearchParams(location.search), code = q.get("code") || sessionStorage.getItem("dvtt-join-code"); if (code) $("#joinCode").value = code.toUpperCase().slice(0, 8);
  const told = sessionStorage.getItem("dvtt-join-msg"); if (told) { $("#joinMsg").textContent = told; $("#joinMsg").classList.add("bad"); sessionStorage.removeItem("dvtt-join-msg"); } }
// Join as Player asks first: start a campaign (it plays with no DM, and the others join with its code) or join a game with
// a code. A code already in the box (a link, or typed) joins straight away, and so does a sign-in table.
const Play = (() => {
  const box = $("#playChoice"), h = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const say = (text, bad) => { $("#joinMsg").textContent = text || ""; $("#joinMsg").classList.toggle("bad", !!bad); };
  let busy = false;
  function show(part) {
    box.hidden = !part;
    box.querySelectorAll("[data-play]").forEach(p => { p.hidden = p.dataset.play !== part; });
    const code = $("#joinCode");
    if (part === "join") { code.hidden = false; code.focus(); } else code.hidden = true;
  }
  function open() {
    if (authMode === "protected" || typeof Dashboard === "undefined") return joinButton("player", false);
    if (!$("#joinCode").hidden && $("#joinCode").value.trim()) return join();
    say(""); show("pick"); order();
  }
  // a game with a code is being played: "Join a game" comes first and is the marked one, so a first tap does not start another
  function order() {
    const start = $("#playStart"), join = $("#playJoin"), row = start.parentNode, on = !!(Dashboard.running() || {}).needsCode;
    if (!row || !row.insertBefore || !start.classList) return;
    row.insertBefore(on ? join : start, on ? start : join);
    start.classList.toggle("ghost", on); join.classList.toggle("ghost", !on);
  }
  async function campaigns() {
    say(""); show("start");
    $("#playCampaigns").textContent = "Loading...";
    const r = await Dashboard.playCampaigns(), list = (r.groups || []).flatMap(g => g.campaigns);
    $("#playCampaigns").innerHTML = list.map(c => "<button type=\"button\" data-ref=\"" + h(c.ref) + "\">" + h(c.title) + "</button>").join("");
    if (r.message || !list.length) say(r.message || "There is no campaign to start yet.", true);
  }
  // One press is enough: the campaign buttons are switched off while the game is made (its maps and pictures are copied,
  // which can take a while), and a line that keeps moving says so until it is ready.
  const startWords = (title, seconds) => "Getting " + (title || "your game") + " ready" + ".".repeat(1 + seconds % 3) + " One click is enough. " + (seconds < 8 ? "This can take a little while." : "Still working: the maps are big. Please wait.");
  async function start(ref, title) {
    if (busy) return; busy = true;
    const buttons = [...$("#playCampaigns").querySelectorAll("button"), ...box.querySelectorAll("[data-play-back]")], began = Date.now();
    for (const b of buttons) { b.disabled = true; if (b.dataset.ref === ref) b.classList.add("starting"); }
    $("#playCampaigns").setAttribute("aria-busy", "true");
    const tell = () => say(startWords(title, Math.floor((Date.now() - began) / 1000)));
    tell(); const timer = setInterval(tell, 1000);
    let r; try { r = await Dashboard.playStart(ref); } catch { r = { message: "The game could not be started. Try again." }; }
    clearInterval(timer); busy = false;
    for (const b of buttons) { b.disabled = false; b.classList.remove("starting"); }
    $("#playCampaigns").removeAttribute("aria-busy");
    if (!r.game) return say(r.message, true);
    say("");
    $("#joinCode").value = r.game.joinCode || "";
    $("#playReady").innerHTML = "<b>" + h(r.game.name) + "</b> is ready. Game code: <b class=\"code\">" + h(r.game.joinCode || "") + "</b><br><span class=\"hint\">Anyone playing with you presses Join as Player, then Join a game, and types this code.</span>";
    show("ready");
  }
  async function join() {
    const code = $("#joinCode").value.trim(), needs = (Dashboard.running() || {}).needsCode;
    if (!code && needs) { say("Type the game's code.", true); return $("#joinCode").focus(); }
    if (code) { if (busy) return; busy = true; const message = await Dashboard.playOpen(code); busy = false; if (message) return say(message, true); }
    say(""); enter();
  }
  const enter = () => { show(""); joinButton("player", false); };
  $("#playStart").onclick = campaigns;
  $("#playJoin").onclick = () => { say(""); show("join"); };
  $("#playJoinGo").onclick = join;
  $("#playEnter").onclick = enter;
  $("#playCampaigns").onclick = e => { const b = e.target.closest("button[data-ref]"); if (b && !b.disabled) start(b.dataset.ref, b.textContent); };
  box.querySelectorAll("[data-play-back]").forEach(b => { b.onclick = () => { say(""); show("pick"); }; });
  // the choice is put away, with what it said; false while a game is being made, which is not broken off
  function close() { if (busy) return false; if (!box.hidden) { say(""); show(""); } return true; }
  return { open, close, join, order, joining: () => !box.hidden && !box.querySelector('[data-play="join"]').hidden };
})();
// this browser, so the server can tell a guest's own screens (a reconnect, a second tab) from somebody else's
function deviceId() {
  let id = localStorage.getItem("dvtt-device");
  if (!id) { id = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); localStorage.setItem("dvtt-device", id); }
  return id;
}
// this tab, the same after a reload or a reconnect: the hero chosen in it stays its hero (the server's heroTabs)
function tabId() {
  let id = sessionStorage.getItem("dvtt-tab");
  if (!id) { id = "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); sessionStorage.setItem("dvtt-tab", id); }
  return id;
}
function setName(name, guest) {
  me.name = name; me.guest = !!guest;
  localStorage.setItem("dvtt-name", name);
  if (guest) localStorage.setItem("dvtt-guest", name); else localStorage.removeItem("dvtt-guest");
  $("#me").textContent = `${me.name} (${me.role === "dm" ? "DM" : "Player"})`;
}
function joinAs(name, role, guest) {
  me.role = role; setName(name, guest);
  $("#join").hidden = true; $("#app").hidden = false;
  document.body.classList.toggle("dm", me.role === "dm");
    if (me.role !== "dm") sideSheet();
  $("#me").textContent = `${me.name} (${me.role === "dm" ? "DM" : "Player"})`;
  showTab(localStorage.getItem("dvtt-tab") || (isDM() ? "map" : "party"));
  if (isDM()) sceneOpen(!phone() && sceneWanted());
  menuOpen(phone() || localStorage.getItem("dvtt-menu") !== "0");
  connect();
}

// a link like /?join=dm&name=DM (or join=player) skips the join screen
addEventListener("load", async () => { const q = new URLSearchParams(location.search), j = q.get("join");
  if (j === "dm" || j === "player") { await runningKnown; if (j === "dm") dmFollow = new URLSearchParams(location.hash.slice(1)).get("watch") || ""; if (q.get("name")) $("#name").value = q.get("name").slice(0, 30); joinButton(j, true); } });

// A player's page loaded again in the middle of a game (a slip of the finger, a phone that woke up) goes straight back in as
// the same hero: this tab still holds the game, its code and the hero chosen. Only into the game that is still the one
// running. Leave (in the menu) forgets the game, so the join screen stays; a refused code is forgotten as well.
const rejoinNow = (kept, running, protectedMode) => !protectedMode && !!kept.game && !!kept.code && !!kept.hero && !!running && running.id === kept.game;
addEventListener("load", async () => {
  if (new URLSearchParams(location.search).get("join") || typeof Play !== "object" || typeof Dashboard === "undefined") return;
  const kept = { game: sessionStorage.getItem("dvtt-in-game"), code: sessionStorage.getItem("dvtt-join-code"), hero: sessionStorage.getItem("dvtt-play") };
  if (!kept.game || !kept.code || !kept.hero) return;
  await runningKnown; await authKnown;
  if ($("#join").hidden || !rejoinNow(kept, Dashboard.running(), authMode === "protected")) return;
  $("#joinCode").value = kept.code.toUpperCase().slice(0, 8);
  Play.join();
});

// ---------- live connection ----------
let menuOffered = false; // the menu opens by itself once, for a player on a phone who has no hero yet
function connect() {
  // the hero this screen remembers goes with it, so the server's first answer is already that hero's view (the DM plays none)
  const hero = me.role === "dm" ? "" : rememberedHero();
  // a game started with DM_PASSPHRASE takes the DM only with it; this tab keeps what was typed until it is closed
  const key = me.role === "dm" ? sessionStorage.getItem("dvtt-dm-key") || "" : "";
  // a game started from the DM dashboard: the DM's screen brings that game's key, a player's the join code (docs/dm-dashboard.md)
  const running = typeof Dashboard !== "undefined" && Dashboard.running(), gameKey = me.role === "dm" && running ? Dashboard.keyOf(running.id) : "";
  const code = me.role === "dm" ? "" : sessionStorage.getItem("dvtt-join-code") || "";
  const es = window.es = new EventSource(`/api/events?role=${me.role}&name=${encodeURIComponent(me.name)}` + (key ? `&key=${encodeURIComponent(key)}` : "") + (gameKey ? `&gamekey=${encodeURIComponent(gameKey)}` : "") + (code ? `&code=${encodeURIComponent(code)}` : "") + (me.guest ? "&guest=1" : "") + (me.guest || (me.role === "dm" && running && running.oneCode) ? `&device=${encodeURIComponent(deviceId())}` : "") + (hero ? `&hero=${encodeURIComponent(hero)}` : ""));
  lastHeard = Date.now();
  es.onmessage = e => {
    lastHeard = Date.now();
    const m = JSON.parse(e.data);
    // The server gave this guest another name (the one asked for is somebody else's): take it and connect again under it, so
    // that a later reconnect asks for the new name and not the old one.
    if (m.type === "hello" && me.guest && m.you && m.you.name && m.you.name !== me.name) { es.close(); setName(m.you.name, true); return connect(); }
    // joined as the DM but connected as a player: the game asks for the DM passphrase. Ask once more, or go back to the join screen.
    // Refused (a wrong join code, no DM key for this game, a Create session players cannot join), or the DM changed game:
    // back to the join screen with the reason, and no reconnecting.
    if (m.type === "refused" || m.type === "gameChanged") {
      es.close();
      sessionStorage.setItem("dvtt-join-msg", m.type === "refused" ? m.message : "The DM has changed the game. Join again.");
      sessionStorage.removeItem("dvtt-join-code"); // not offered again on the join screen
      if (m.code === "DM_KEY" && running && running.oneCode) Dashboard.forget(running.id); // a code that was not the game's is not kept
      location.href = location.pathname; return;
    }
    if (m.type === "hello") showGame(m.game);
    if (m.type === "hello" && me.role !== "dm" && m.game && m.game.id) sessionStorage.setItem("dvtt-in-game", m.game.id); // for a page loaded again (rejoinNow)
    if (m.type === "hello" && me.role === "dm" && m.you && m.you.dm === false) {
      es.close();
      // too many wrong passphrases from this device: the server is not checking for a while, so asking again would not help
      if (m.you.dmKeyWait) { sessionStorage.removeItem("dvtt-dm-key"); alert(`Too many wrong DM passphrases. Wait ${Math.ceil(m.you.dmKeyWait / 60)} minutes and try again.`); location.href = location.pathname; return; }
      const typed = prompt(key ? "That DM passphrase is not right. Try again:" : "This game asks for the DM passphrase:");
      if (typed) { sessionStorage.setItem("dvtt-dm-key", typed); return connect(); }
      sessionStorage.removeItem("dvtt-dm-key"); location.href = location.pathname; return;
    }
    if (m.type === "hello") { toldPlaying = null; connection = (m.you && m.you.connection) || ""; askCapabilities(); if (typeof NamedActions === "object") NamedActions.hello(m.game); state = m.state; if (typeof followGroup === "function") followGroup(); if (typeof ContentKey === "object") ContentKey.set(m.you && m.you.contentKey); /* the DM's content key: this tab only */ catalog = m.catalog; state = m.state; CampaignTheme.apply(document.body, catalog); $("#gtitle").textContent = catalog.title; document.title = catalog.title; /* the start page keeps the app's own name */ renderCatalog(); renderMap(true); renderSheets(); renderMonster(); $("#log").innerHTML = ""; m.state.chat.forEach(e => addLog(e, true)); renderAll(); }
    if (m.type === "state") { const changed = m.state.map !== state.map; state = m.state; renderState(changed); }
    if (m.type === "playerDoorMarkers") {
      delete state.playerDoors;
      if(m.playerDoors)state.playerDoors=m.playerDoors;
      delete state.playerLights;
      if(m.playerLights)state.playerLights=m.playerLights;
      delete state.playerThings;
      if(m.playerThings)state.playerThings=m.playerThings;
      delete state.playerExits;
      if(m.playerExits)state.playerExits=m.playerExits;
      renderTokens();
    }
    if (m.type === "mapConfiguration" && typeof refreshMapConfiguration === "function") refreshMapConfiguration(viewMap(), true);
    if (m.type === "catalog") { catalog = m.catalog; CampaignTheme.apply(document.body, catalog); if (dmView && !catalog.maps.some(x => x.url === dmView)) dmView = null; renderCatalog(); renderState(false); }
    if (m.type === "chatReset") {
      $("#log").innerHTML = "";
      for (const u of [$("#unread"), $("#unread2")]) { u.hidden = true; u.textContent = ""; }
    }
    if (m.type === "chat") addLog(m.entry);
    if (m.type === "openGiven" && typeof Given === "object") setTimeout(() => Given.read(m.id), 600);
    if (m.type === "presence") { const was = awayHeroes.join(); users = m.users; awayHeroes = m.away || []; renderChannels(); renderOnline(); if (was !== awayHeroes.join() && isDM() && typeof renderSheets === "function") { renderSheets(); renderAll(); } }
    if (m.type === "kicked") { es.close(); goHome(); }
    if (m.type === "signedOut") { es.close(); goHome(); } // protected mode: this session was ended (signed out, revoked or expired)
    if (m.type === "rulesCatalog" && typeof ownChanged === "function") ownChanged(); // Find looks in them too (lookup.js)
    if (m.type === "rulesCatalog" && typeof Builder !== "undefined") Builder.catalogChanged(m.kind); // someone added to the option lists
    if (m.type === "hello" && typeof StorageNotice === "object") StorageNotice.show(isDM() && m.game ? m.game.storageNotice : null);
    if (m.type === "hello" && isDM() && typeof WorkshopPanel === "object") WorkshopPanel.joined();
    if (m.type === "hello" && typeof CreatorPanel === "object") CreatorPanel.arrived(m.game); // a campaign being made: its steps open by themselves
    if ((m.type === "homebrewEffects" || m.type === "hello") && typeof ActiveEffects === "object") ActiveEffects.setHomebrew(m.effects); // a hello has none: the game may be another
    if (m.type === "state" || m.type === "hello") renderChannels();
    // a player's first time here, on a phone: the menu is what they need ("Make a new hero" is in it), not a dark map
    // on any screen a player with no hero is shown My hero, whatever tab was open last: the hero chooser is there
    if (m.type === "hello" && !menuOffered) { menuOffered = true; if (!isDM() && !playing()) { showTab("party"); if (phone()) drawer(true); else menuOpen(true); } }
  };
  // protected mode: a stream the server refused (the session has ended) goes back to the sign-in screen
  es.onerror = () => { if (authMode === "protected") fetch("/api/auth/session").then(r => r.json()).then(s => { if (!s.signedIn) goHome(); }).catch(() => {}); };
}

// Everything a state update redraws. Also used when this screen changes what it looks at (a player switching hero), so that
// no part of the page is left showing the previous hero's room.
function renderState(newMap) { if (typeof followGroup === "function" && followGroup()) newMap = true; renderMap(newMap); renderSheets(); renderMonster(); renderAll(); }
// The first state may come while the page's later scripts are still being read (a quick reload): it is drawn once they are there.
let renderWaits = false;
function renderLater() { if (!renderWaits) document.addEventListener("DOMContentLoaded", () => { renderWaits = false; renderAll(); }, { once: true }); renderWaits = true; }
function renderAll() { if (document.readyState === "loading") return renderLater(); if (typeof RegionMap === "object") RegionMap.offered(state); renderInit(); renderStory(); renderTokCard(); renderClock(); renderRoomJump(); renderEncounterControls(); renderMonsterCombat(); renderLairGroups(); renderLairCombatGuide(); if (typeof DmModes === "object") DmModes.render(); /* Phase 3 modes: Combat by itself, the workspace follows the room (dm-modes.js) */ if (typeof renderExits === "function") renderExits(); if (typeof renderCombatTab === "function") renderCombatTab(); }
// DM only, and only when the party has split up: one button per room that has heroes in it
function renderRoomJump() {
  const box = $("#roomJump"), rooms = new Map();
  for (const s of SheetRoles.present(state.sheets)) { const r = s.room || state.map; if (!rooms.has(r)) rooms.set(r, []); rooms.get(r).push(s.name); }
  const back = typeof dmBack !== "undefined" && !!dmBack;
  if (!isDM() || (rooms.size < 2 && !back)) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = (back ? `<button type="button" data-back="1">Back to my view</button>` : "") + `<b>Party split</b>` + [...rooms].map(([url, names]) => {
    const m = catalog.maps.find(m => m.url === url), fight = (state.init || {})[url];
    return `<button type="button" class="${url === viewMap() ? "on" : ""}" aria-pressed="${url === viewMap()}" data-room="${esc(url)}" title="${esc(names.join(", "))}">${fight ? "⚔ " : ""}${esc(m ? m.title || m.name : "?")}<small>${esc(names.join(", "))}</small></button>`;
  }).join("");
}
// Before the DM sends heroes to a map where the table would now put monsters down (state.meets): asked once, since a fight may
// begin there at once. ids: the heroes who go; without it, all of them. Heroes who are there already meet nobody new.
function mayMeet(url, ids) {
  if (!(state.meets || []).includes(url)) return true;
  if (!SheetRoles.present(state.sheets).some(s => (!ids || ids.includes(s.id)) && (s.room || state.map) !== url)) return true;
  const m = catalog.maps.find(m => m.url === url);
  return confirm(`Monsters will appear in ${m ? m.title || m.name : "that room"} when the heroes arrive, and a fight may start at once. Send them now?`);
}
function jumpTo(url) {
  if (typeof MapEditorPanel === "object" && !MapEditorPanel.mayLeave(url)) { $("#maps").value = viewMap(); return; } // unsaved walls and lights: the DM chose to stay
  dmView = url; dmFollow = ""; sel = null; renderMap(true); renderMonster(); renderAll();
}
// The DM looks at a group's map, with everything the DM has for a map, without moving anyone: dmBack keeps the view left, for
// one click back, and dmFollow is a hero of that group, so the view goes where the group goes until the DM picks another map.
var dmBack = null, dmFollow = "";
function lookAtGroup(url, heroId) {
  const back = dmBack || { view: dmView };
  jumpTo(url);
  if (viewMap() !== url) return; // unsaved walls and lights: the DM chose to stay
  dmBack = back; dmFollow = heroId; renderAll();
}
function backToMyView() {
  if (!dmBack) return;
  const b = dmBack; dmBack = null;
  jumpTo(b.view || state.map); dmView = b.view; renderAll();
}
// the map a window opened beside the main one is to watch (index.html#watch=<hero>)
function followGroup() {
  if (!dmFollow) return false;
  const h = (state.sheets || []).find(s => s.id === dmFollow);
  if (!h || !h.room || h.room === dmView) return false;
  dmView = h.room; sel = null;
  return true;
}
function openGroupWindow(heroId) {
  // the same browser and tab storage, so the new window has this DM's name and keys; no key goes in the address
  window.open(location.pathname + "?join=dm&name=" + encodeURIComponent(me.name) + "#watch=" + encodeURIComponent(heroId), "_blank");
}
$("#roomJump").onclick = e => { const b = e.target.closest("button"); if (b) return b.dataset.back ? backToMyView() : jumpTo(b.dataset.room); };
function renderClock() {
  const r = (state.campaign || {}).round || 0;
  $("#clock").textContent = `· 🕰 ${Expedition.clockTime(state.campaign)} · ${Expedition.roundLabel(r)}`;
  $("#clock").hidden = typeof CampaignFeatures === "object" && !CampaignFeatures.on(catalog, "campaignClock"); // campaign.json can switch the clock off
}

// ---------- sidebar tabs ----------
// A tab this screen does not have (a DM-only tab on a player's screen, or a stored name from an older layout) falls back to
// the role's first tab: Map for the DM, My hero for a player.
function showTab(name) {
  const buttons = [...document.querySelectorAll("#tabs button")];
  if (!buttons.some(b => b.dataset.tab === name && (isDM() || !b.classList.contains("dm-only")))) name = isDM() ? "map" : "party";
  // tabs for screen readers and the keyboard (ui-navigation.js): the open one is selected and is the bar's one Tab stop
  buttons.forEach(b => { const on = b.dataset.tab === name; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll("aside .tab").forEach(t => t.hidden = t.dataset.tab !== name);
  localStorage.setItem("dvtt-tab", name);
  if (typeof UiNav === "object" && UiNav) UiNav.announce(name); // read out by screen readers (ui-navigation.js)
  if (name === "chat") { for (const u of [$("#unread"), $("#unread2")]) { u.hidden = true; u.textContent = ""; } $("#log").scrollTop = 1e9; }
}
document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
// DM scene panel on the left: can be tucked away to give the map more room. It starts open on a wide screen and folded below
// 1280 px (half a laptop screen), so the map has room. The DM's own press of ◀ or "Scene ▶" is remembered, for each of the two
// widths by itself; a panel the app opens to show something is not a choice and is not stored.
function sceneOpen(open) {
  $("#scene").hidden = !open; $("#sceneShow").hidden = open;
  document.body.classList.toggle("scene-open", open); if (open && phone()) drawer(false); else if ($("#map").naturalWidth && !phone()) fit();
}
const phone = () => matchMedia("(max-width: 900px)").matches; // phones always start with the panel closed
const sceneNarrow = () => matchMedia("(max-width: 1279px)").matches;
const sceneKey = () => sceneNarrow() ? "dvtt-scene-narrow" : "dvtt-scene-wide";
function sceneWanted() {
  const v = localStorage.getItem(sceneKey());
  if (v !== null) return v === "1";
  return !sceneNarrow() && localStorage.getItem("dvtt-scene") !== "0"; // "dvtt-scene": the one choice kept before this
}
function sceneChoose(open) { sceneOpen(open); if (!phone()) localStorage.setItem(sceneKey(), open ? "1" : "0"); }
// the window was made narrower or wider (split screen): the panel follows what is wanted at the new width
for (const q of ["(max-width: 900px)", "(max-width: 1279px)"]) matchMedia(q).addEventListener?.("change", () => { if (isDM() && !$("#app").hidden) sceneOpen(!phone() && sceneWanted()); });
function drawer(open) { document.body.classList.toggle("drawer-open", open); if (open && phone() && !$("#scene").hidden) sceneOpen(false); }
$("#drawerBtn").onclick = () => drawer(!document.body.classList.contains("drawer-open"));
function menuOpen(open) {
  document.body.classList.toggle("menu-closed", !open); $("#menuShow").hidden = open; localStorage.setItem("dvtt-menu", open ? "1" : "0");
  if ($("#map").naturalWidth) setTimeout(fit, 0);
}
$("#menuHide").onclick = () => phone() ? drawer(false) : menuOpen(false);
$("#menuShow").onclick = () => menuOpen(true);
$("#sceneHide").onclick = () => sceneChoose(false);
$("#sceneShow").onclick = () => sceneChoose(true);
const tabNow = () => (document.querySelector("#tabs button.on") || {}).dataset?.tab;

// ---------- map, grid ----------
function renderMap(newMap) {
  const img = $("#map");
  const vm = viewMap();
  if (newMap || img.getAttribute("src") !== mapPicture(vm)) {
    sel = null;
    img.onload = () => { mapShown(true); fit(); renderTokens(); };
    img.onerror = () => { if (!vm) return; mapShown(false); fit(); renderTokens(); }; // the tokens are drawn all the same
    img.src = vm ? mapPicture(vm) : "";
    $("#maps").value = vm;
  } else renderTokens();
  // the room's name follows the catalog: a renamed map shows its new name at once, not at the next room change
  const m = catalog.maps.find(m => m.url === vm); $("#roomName").textContent = m ? m.title || m.name : ""; // title: the name a player is shown (server.js catalogFor)
  // squares that were lined up with the picture (a drawn room, a map file) are not a number to type here: it would change nothing on
  // the map, and the server would forget what the heroes explored
  const lined = m && m.calibration && m.calibration.squareSizePx > 0 && m.width > 0 ? Math.round(m.width / m.calibration.squareSizePx) : 0;
  $("#gridCols").value = lined || cols(); $("#gridCols").disabled = !!lined;
  $("#gridCols").title = lined ? "The squares of this map are lined up with its picture. Change them under \u201cLine the grid up with the map art\u201d." : "";
  noMapYet(vm);
  if (typeof refreshMapConfiguration === "function") refreshMapConfiguration(vm);
  if (typeof refreshGridAlignment === "function") refreshGridAlignment(vm);
  if (typeof isDM === "function" && $("#mapManage")) $("#mapManage").hidden = !isDM() || !catalog.maps.some(m => m.url === vm && m.custom);
}
// where a map's picture is asked for: a picture that was changed at its address (a drawn room that was updated) has a number of its own
function mapPicture(vm) {
  const at = typeof ContentKey === "object" ? ContentKey.src(vm) : vm, m = vm && catalog && catalog.maps ? catalog.maps.find(m => m.url === vm) : null;
  return m && m.pic ? at + (at.includes("?") ? "&" : "?") + "pic=" + m.pic : at;
}
// No map on the table: say what to do, instead of an empty board.
function noMapYet(vm) {
  const p = $("#mapNone"); if (!p) return;
  p.hidden = !!vm;
  if (!vm) p.textContent = !isDM() ? "The DM has not put a map on the table yet." : catalog.maps.length ? "No map is on the table yet. Choose one in the Map tab."
    : typeof DmModes === "object" && DmModes.canBuild && DmModes.canBuild() ? "This campaign has no map yet. Press Build in the Map tab: draw a room, or bring in a map." : "This campaign has no map yet.";
}
// A map image that failed to load: the board becomes a plain rectangle of the map's size (the catalog's, or a square), the
// tokens are drawn on it and a line says the picture could not be shown.
function mapShown(ok) {
  const img = $("#map"), d = ok ? null : mapSize();
  img.style.width = d ? d.w + "px" : ""; img.style.height = d ? d.h + "px" : "";
  $("#board").classList.toggle("nomap", !ok); $("#mapError").hidden = ok;
}
function mapSize() {
  const img = $("#map"); if (img.naturalWidth) return { w: img.naturalWidth, h: img.naturalHeight };
  const m = catalog.maps.find(m => m.url === viewMap());
  return m && m.width > 1 && m.height > 1 ? { w: m.width, h: m.height } : { w: 1500, h: 1500 };
}
const leastSquare = (onPhone, dm) => (onPhone ? 36 : dm ? 0 : 32); // screen pixels; 0: the whole map is shown
function fit() {
  const s = $("#stage"), img = $("#map"), d = mapSize();
  view.z = Math.min(s.clientWidth / d.w, s.clientHeight / d.h);
  view.x = (s.clientWidth - d.w * view.z) / 2; view.y = (s.clientHeight - d.h * view.z) / 2;
  // a square should be about a fingertip (36 px) on a phone, and no smaller than 32 px on a player's laptop (the DM's wide
  // screen keeps the whole map); centre on my hero, or the middle of the map. The map is dragged to see the rest.
  const least = leastSquare(phone(), isDM());
  if (least && img.naturalWidth) {
    const z = Math.min(Math.max(view.z, least / cell()), 2);
    if (z > view.z) {
      const p = playing(), t = p && state.tokens.find(t => t.sheetId === p.id && t.map === viewMap());
      const fx = (t ? t.x : 0.5) * img.naturalWidth, fy = (t ? t.y : 0.5) * img.naturalHeight;
      view.z = z; view.x = s.clientWidth / 2 - fx * z; view.y = s.clientHeight / 2 - fy * z;
    }
  }
  apply();
}
function apply() {
  const b = $("#board").style; b.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`;
  if (b.setProperty) b.setProperty("--unzoom", String(1 / (view.z || 1))); // a player's map pin keeps a size to tap at any zoom (style.css)
  if (typeof MapEffects === "object") MapEffects.viewChanged(); // the lighting effects follow zoom and pan (map-effects.js)
}
function cols() {
  const vm = viewMap(), m = catalog.maps.find(m => m.url === vm);
  return (state.grid || {})[vm] || (m && m.cols) || 30;
}
const W = () => mapSize().w, Hh = () => mapSize().h;
const cell = () => typeof currentMapGrid === "function" ? currentMapGrid().squareSizePx : W() / cols();
// snap a token centre (in map pixels) to the grid: odd sizes sit in a square, even sizes on a corner
function snap(px, size) { const c = cell(), s = Math.max(1, Math.round(size)); return s % 2 ? (Math.floor(px / c) + 0.5) * c : Math.round(px / c) * c; }
// dragged: the end of a drag (the server measures height from where the drag began)
function placeAt(t, px, py, dragged) {
  if (typeof currentMapGrid === "function") Object.assign(t,currentMapGrid().snapNormalized({x:px,y:py},t.size));
  else { t.x = Math.min(Math.max(snap(px, t.size) / W(), 0), 1); t.y = Math.min(Math.max(snap(py, t.size) / Hh(), 0), 1); }
  const request = send({ type: "move", id: t.id, x: t.x, y: t.y, ...(dragged && isDM() ? { dragged: true } : {}) });
  request.then(async r => { // a player hears about terrain and the speed it used; the DM about height (a climb's cost, a fall)
    if (r.ok && r.status === 200) {
      const result = await r.json();
      if (result.message) refusedHere(result.message);
      // the hero walked to another map: this screen turns to that hero's, also when it had not chosen it
      if (result.went && !isDM() && (playing() || {}).id !== result.went && typeof switchHero === "function") switchHero(result.went);
    }
  });
  renderTokens();
}
function drawGrid() {
  const on = localStorage.getItem("dvtt-grid") !== "0", c = cell();
  $("#tokens").style.backgroundImage = on ? "linear-gradient(#0006 1px, transparent 1px), linear-gradient(90deg, #0006 1px, transparent 1px)" : "none";
  // The DM's choice of colour and strength for this map (grid-style.js). No choice: this screen's own default from Settings
  // (ui-settings.js), and without one the line above, as it always was.
  const box = $("#tokens").style, lines = (state.gridStyle || {})[viewMap()] || (typeof UiSettings === "object" ? UiSettings.gridDefault(localStorage, GridStyle) : null);
  let shift = 0;
  if (on && lines) try { const look = GridStyle.css(lines, c); box.backgroundImage = look.backgroundImage; shift = (1 - look.thickness) / 2; } catch {}
  const drawn = box.backgroundImage;
  $("#tokens").style.backgroundSize = `${c}px ${c}px`;
  if (typeof paintGridAlignment === "function") {
    paintGridAlignment(on);
    // A thinner or thicker line keeps the middle of the ordinary one-pixel line. Not while the alignment preview is painted instead.
    if (shift && box.backgroundImage === drawn) { const g = currentMapGrid(); box.backgroundPosition = `${g.offsetXPx + shift}px ${g.offsetYPx + shift}px`; }
  }
  // A line keeps at least its own width on the screen when a large picture is shown small (--unzoom: apply); it was too thin to see.
  if (on && box.backgroundImage === drawn) box.backgroundImage = box.backgroundImage.replace(/([\d.]+)px/g, "calc($1px * max(1, var(--unzoom, 1)))");
  $("#gridOn").checked = on;
  // a navigation map (campaign.json "navigationMaps": a travel overview) is drawn with no grid, whatever the Grid box says
  if (typeof catalog === "object" && catalog && (catalog.maps || []).some(m => m.url === viewMap() && m.grid === false)) box.backgroundImage = "none";
  const chosen = lines || GridStyle.defaults(); $("#gridColour").value = chosen.colour; $("#gridStrength").value = chosen.strength;
}

// ---------- tokens ----------
// The token this screen is dragging now. A state update that arrives meanwhile (the DM's own drag sends one after another) must
// not draw the tokens again: that would take the dragged one out of the hand and leave it where it was last sent.
let dragged = null;
function renderTokens() {
  if (typeof dragged === "string") { const t = state.tokens.find(t => t.id === dragged); if (t && t.map === viewMap()) return; dragged = null; } // drawn when it is let go
  const box = $("#tokens"), img = $("#map");
  box.innerHTML = ""; drawGrid();
  // a player's own hero (the one this screen plays) is drawn above the others and named in bold, so on a crowded start square
  // the first tap takes it and not somebody else's hero standing on the same spot
  const mine = !isDM() && typeof playing === "function" ? (playing() || {}).id : null;
  if (typeof DarknessOverlay === "object") DarknessOverlay.render(box); // a player's darkness and explored squares: under every token (darkness-overlay.js)
  // a defeated monster is drawn first, so whoever stands on its square is on top of it
  const foeDown = t => !t.sheetId && (t.kind === "monster" || t.kind === "villain") && Number.isFinite(t.hp) && t.hp <= 0;
  for (const t of [...state.tokens.filter(foeDown), ...state.tokens.filter(t => !foeDown(t))]) {
    if (t.map !== viewMap() || (t.hidden && !isDM())) continue;
    const el = document.createElement("div");
    const it = (state.init || {})[viewMap()], act = it && !it.waiting && it.order[it.turn];
    const sh = t.sheetId && (state.sheets || []).find(s => s.id === t.sheetId), down = HeroCues.isDown(t, sh); // at 0 health: greyed out, badge "Down"
    el.className = "token" + (t.name && t.name === state.storyTarget ? " story-target" : "") + (t.hidden ? " hidden" : "") + (t.id === sel ? " sel" : "") + (act && act.tokenId === t.id ? " turn" : "") + (down ? " down" : "") + (foeDown(t) ? " foe-down" : "") + (mine && t.sheetId === mine ? " mine" : "") +
      (typeof HeroPreviewPanel === "object" && HeroPreviewPanel.unseen(t.id) ? " unseen" : ""); // the DM's preview of a hero: what that hero cannot see is dimmed (hero-preview-panel.js)
    const px = typeof currentMapGrid === "function" ? currentMapGrid().tokenSize(t.size) : cell() * t.size;
    Object.assign(el.style, { left: t.x * W() + "px", top: t.y * Hh() + "px", width: px + "px", height: px + "px" });
    // the picture and the name are set as properties, never written into HTML: whatever a token's address or name holds is only ever an address or a name
    const pic = document.createElement("img"), label = document.createElement("span");
    pic.src = typeof t.url === "string" ? (typeof ContentKey === "object" ? ContentKey.src(t.url) : t.url) : ""; label.textContent = t.name;
    el.append(pic, label);
    // a sheet the players are sent only in part (limited: an NPC or monster of the DM's) has a health bar when its hit points came along, and cannot be opened
    if (sh && (!sh.limited || Number.isFinite(sh.hp))) { const b = document.createElement("div"); b.className = "tbar"; const i = document.createElement("i"); i.style.width = (Math.max(0, Math.min(100, 100 * sh.hp / sh.hpMax)) || 0) + "%"; b.appendChild(i); el.appendChild(b); }
    if (sh && !sh.limited) el.ondblclick = () => openSheet(sh.id);
    if (!sh && t.hpMax) { const b = document.createElement("div"); b.className = "tbar mon"; const i = document.createElement("i"); i.style.width = Math.max(0, Math.min(100, 100 * t.hp / t.hpMax)) + "%"; b.appendChild(i); el.appendChild(b); }
    const badges = tokenBadges(t.conds, down);
    if (badges.length) { const c = document.createElement("div"); c.className = "conds"; c.textContent = badges.join(" · "); c.title = [...(down ? ["down (0 HP)"] : []), ...(t.conds || []).map(c => typeof OwnContent === "object" ? OwnContent.title(c) : c)].join(", "); el.appendChild(c); }
    if (typeof Sneak === "object") Sneak.badge(el, t); // a hero out of sight: faded with a badge for its own player and the DM; "someone is here" (sneak.js)
    if (typeof ActiveEffects === "object") ActiveEffects.badge(el, t); // the names of the active effects this screen may know of (active-effects.js)
    const height = typeof tokenHeight === "function" ? tokenHeight(t) : "";
    if (height) { const h = document.createElement("div"); h.className = "elev" + (Number.isInteger(t.fly) ? " fly" : ""); h.textContent = height; h.title = t.afloat ? heightLine(t) : Number.isInteger(t.fly) ? "Flying at " + t.fly + " ft" : (typeof levelLine === "function" && levelLine(t)) || "Standing on ground " + t.ground + " ft high"; /* levelLine: Phase 16F */ el.appendChild(h); }
    el.onpointerdown = e => dragToken(e, t, el); el.movable = canMove(t);
    el.oncontextmenu = e => { e.preventDefault(); tokenMenu(e, t); };
    box.appendChild(el);
    if (typeof MapEffects === "object") MapEffects.token(el, t); // its shadow, and its glide when it moved (map-effects.js)
  }
  if (typeof MapEffects === "object") MapEffects.tokensDrawn();
  renderPlayerDoors(box);
  if(typeof renderPlayerLights==="function")renderPlayerLights(box);
  if (typeof Interact === "object") Interact.render(box); // what lies on the map (interact.js)
  if(typeof RoomLightPanel==="object") RoomLightPanel.render();
  if (typeof MapEditorPanel === "object" && MapEditorPanel && typeof MapEditorPanel.stateChanged === "function") MapEditorPanel.stateChanged(); // a darkness door opened or closed: its DM marker follows
  const t = state.tokens.find(t => t.id === sel);
  $("#selInfo").textContent = t ? (canMove(t) ? `Selected: ${t.name}. Arrows move 1 square, click or tap the map to teleport, Esc to let go.` : `Selected: ${t.name}.`) : "";
  renderTokCard();
  if (typeof MapCards === "object") MapCards.render(); // Phase 3 modes: the DM's door, light or area card (map-cards.js)
  if (typeof RevealAreasPanel === "object") RevealAreasPanel.render(); // the DM's hand-made areas: the list and the outlines (reveal-areas.js)
  if (typeof FormRegionsPanel === "object") FormRegionsPanel.render(); // the DM's regions for creature forms (creature-forms.js)
  if (typeof MapPinsView === "object") MapPinsView.render(); // the map pins this screen was sent (map-pins-view.js)
  if (typeof SpellZones === "object") SpellZones.render(); // spells that lie on the map (spell-zones.js)
  if (typeof MapDrawingsView === "object") MapDrawingsView.render(); // the sketches this screen was sent (map-drawings-view.js)
}
// A light marker only describes a currently perceptible saved fixture.
function renderPlayerLights(box){
  const data=state.playerLights;
  if(isDM()||!data||data.map!==viewMap())return;
  for(const l of data.markers){
    const marker=document.createElement("button");
    marker.type="button";marker.className="player-light-marker "+(l.lit?"lit":"unlit");marker.disabled=!l.tokenId;
    marker.textContent=l.lit?"*":"○";marker.title=marker.ariaLabel=l.lit?"Put out light":"Relight";
    Object.assign(marker.style,{position:"absolute",left:l.x*W()+"px",top:l.y*Hh()+"px",transform:"translate(-50%,-50%)",zIndex:"10",pointerEvents:l.tokenId?"auto":"none"});
    marker.onpointerdown=e=>pressMarker(e,marker);
    marker.onclick=async e=>{
      e.stopPropagation();
      const r=await send({type:"playerLight",connection,map:data.map,handle:l.handle,tokenId:l.tokenId,lit:!l.lit});
      if(r.ok&&r.status===200){const result=await r.json();if(result.message)refusedHere(result.message);}
    };
    box.appendChild(marker);
  }
}
// With no DM one tap on a shut door walks the hero next to it and opens it. Answers whether it is open now.
async function openDoorAt(at) {
  const map = viewMap(), find = () => { const d = state.playerDoors; return d && d.map === map ? (d.markers || []).filter(m => m.state !== "open").sort((p, q) => Math.hypot(p.x - at.x, p.y - at.y) - Math.hypot(q.x - at.x, q.y - at.y))[0] : null; };
  let d = find();
  if (!d || Math.hypot(d.x - at.x, d.y - at.y) > 0.08) return false;
  const handle = d.handle, same = () => ((state.playerDoors || {}).markers || []).find(m => m.handle === handle);
  if (!d.tokenId) {
    const hero = typeof Interact === "object" && Interact.ownHero ? Interact.ownHero(map) : null;
    if (!hero) { toast("Put your hero on the map first."); return false; }
    await send({ type: "move", id: hero.id, x: d.x, y: d.y, walk: true, near: true });
    for (let i = 0; i < 15 && !((d = same()) && d.tokenId); i++) await new Promise(r => setTimeout(r, 100));
    if (!d || !d.tokenId) { toast("Your hero cannot get to that door yet. Walk closer first."); return false; }
  }
  const r = await send({ type: "playerDoor", connection, map, handle, tokenId: d.tokenId, state: "open" });
  if (r.ok && r.status === 200) { const result = await r.json(); if (result.message) { doorRefused(handle, result); return false; } }
  for (let i = 0; i < 15 && (same() || {}).state !== "open"; i++) await new Promise(r => setTimeout(r, 100));
  return (same() || {}).state === "open" || !same();
}
// a locked door: what this hero could try on it (fight.js), or the plain answer when there is nothing
function doorRefused(handle, result) { if (result.tries && typeof Fight === "object") Fight.door(handle, result.message, result.tries); else if (result.message) refusedHere(result.message); }
// Player markers contain only the server's current visible door midpoints.
function renderPlayerDoors(box) {
  const preview=isDM()&&typeof HeroPreviewPanel==="object"&&HeroPreviewPanel.heroId;
  const data=preview?HeroPreviewPanel.view()?.playerDoors:state.playerDoors;
  if((isDM()&&!preview)||!data||data.map!==viewMap())return;
  for(const d of data.markers){
    if(d.outline){
      const {a,b}=d.outline,dx=(b.x-a.x)*W(),dy=(b.y-a.y)*Hh();
      const line=document.createElement("div");line.className="darkness-door-outline";
      Object.assign(line.style,{position:"absolute",left:a.x*W()+"px",top:a.y*Hh()+"px",width:Math.hypot(dx,dy)+"px",height:"3px",background:"#c4b5fd",transformOrigin:"0 50%",transform:"rotate("+Math.atan2(dy,dx)+"rad)",pointerEvents:"none",zIndex:"10"});box.appendChild(line);
    }
    const marker=document.createElement("button");
    marker.type="button"; marker.className="player-door-marker"; marker.disabled=!d.tokenId; if(preview)marker.disabled=true;
    marker.title=marker.ariaLabel=d.state==="open"?"Close door":"Open door";
    Object.assign(marker.style,{position:"absolute",left:d.x*W()+"px",top:d.y*Hh()+"px",transform:"translate(-50%,-50%)",width:"14px",height:"14px",minWidth:"0",minHeight:"0",padding:"0",borderRadius:"50%",border:"2px solid #ffb020",background:d.state==="open"?"#000":"#ffb020",zIndex:"10",pointerEvents:d.tokenId?"auto":"none",cursor:d.tokenId?"pointer":"default",opacity:"1"});
    // no DM: a shut door is a finger-sized button with a door on it, pressed from anywhere in sight; an open door has none
    // (nobody is offered "Close door")
    const easy=!preview&&!isDM()&&!!state.selfRun;
    if(easy&&d.state==="open")continue;
    if(easy){marker.disabled=false;marker.textContent="\u{1F6AA}";marker.classList.add("door-big");Object.assign(marker.style,{width:"44px",height:"44px",fontSize:"24px",lineHeight:"1",borderRadius:"10px",background:"#fff4d6",pointerEvents:"auto",cursor:"pointer"});}
    marker.onpointerdown=e=>e.stopPropagation();
    marker.onclick=async e=>{
      e.stopPropagation();
      if(preview)return;
      if(easy)return void openDoorAt({x:d.x,y:d.y});
      const r=await send({type:"playerDoor",connection,map:data.map,handle:d.handle,tokenId:d.tokenId,state:d.state==="open"?"closed":"open"});
      if(r.ok&&r.status===200)doorRefused(d.handle,await r.json());
    };
    box.appendChild(marker);
  }
}
const ownToken = t => isDM() || t.kind === "player"; // players resize and remove player tokens only
// a companion's token is also its hero's player's to move
const myCompanion = t => { const s = t.sheetId && (state.sheets || []).find(x => x.id === t.sheetId), h = s && SheetRoles.companionHero(s, state.sheets); return mySheet(h); };
const canMove = t => ownToken(t) || myCompanion(t);
function dragToken(e, t, el) {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  let held = false;
  const lp = e.pointerType !== "mouse" && setTimeout(() => { held = true; tokenMenu({ clientX: e.clientX, clientY: e.clientY }, t); }, 550);
  if (!canMove(t)) { // can't drag it: a tap still selects it for its card, a long-press still opens the menu
    e.stopPropagation();
    el.onpointerup = el.onpointercancel = ev => { clearTimeout(lp); if (!held) { sel = sel === t.id ? null : t.id; renderTokens(); if (ev.type === "pointerup" && !isDM() && typeof Interact === "object" && Interact.isNpc(t)) Interact.npc(t); else if (ev.type === "pointerup" && !isDM() && typeof Fight === "object" && (Fight.isFoe(t) || Fight.isFriend(t))) Fight.open(t.id); } };
    return;
  }
  e.stopPropagation(); el.setPointerCapture(e.pointerId);
  const img = $("#map"), sx = e.clientX, sy = e.clientY, start = { x: t.x, y: t.y }; let last = 0, moved = false;
  el.onpointermove = ev => {
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
    if (held) return;
    moved = true; clearTimeout(lp); dragged = t.id;
    const r = img.getBoundingClientRect();
    t.x = Math.min(Math.max((ev.clientX - r.left) / r.width, 0), 1); t.y = Math.min(Math.max((ev.clientY - r.top) / r.height, 0), 1);
    el.style.left = t.x * W() + "px"; el.style.top = t.y * Hh() + "px";
    if (isDM() && Date.now() - last > 80) { last = Date.now(); send({ type: "move", id: t.id, x: t.x, y: t.y, drag: true }); } // drag: on the way (the server works out height once, when let go)
  };
  el.onpointercancel = () => { clearTimeout(lp); el.onpointermove = null; dragged = null; if (moved) { if (!isDM()) Object.assign(t, start); renderTokens(); } };
  el.onpointerup = () => {
    el.onpointermove = null; clearTimeout(lp); dragged = null;
    if (held) return;
    if (moved) { // dropped on the token as the game has it now: an update may have come in during the drag
      const now = state.tokens.find(x => x.id === t.id); if (!now) return renderTokens();
      sel = t.id; placeAt(now, t.x * W(), t.y * Hh(), true);
    }
    else { sel = sel === t.id ? null : t.id; renderTokens(); }
  };
}
// A marker lies over the tokens, and a hero often stands on one (every way of a region map ends where the way back begins). A press
// belongs to the marker; dragged from there, it is the token below that goes along, as anywhere else.
function pressMarker(e, marker) {
  e.stopPropagation(); if (e.pointerType === "mouse" && e.button !== 0) return;
  const el = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.movable), from = { pointerType: e.pointerType, button: 0, pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, stopPropagation() {} };
  if (!el) return;
  marker.setPointerCapture(e.pointerId);
  marker.onpointermove = ev => { if (Math.hypot(ev.clientX - from.clientX, ev.clientY - from.clientY) < 8) return; marker.onpointermove = null; el.onpointerdown(from); if (el.onpointermove) el.onpointermove(ev); };
  marker.onpointerup = marker.onpointercancel = () => { marker.onpointermove = null; };
}
function tokenMenu(e, t) {
  if (!isDM() && typeof Interact === "object" && Interact.isNpc(t)) return Interact.npc(t); // what this hero can try with them
  if (!isDM() && typeof Fight === "object" && Fight.isFoe(t)) return Fight.open(t.id); // and against a monster (fight.js)
  const m = $("#menu"); m.innerHTML = ""; m.hidden = false; menuAt = Date.now();
  Object.assign(m.style, { left: Math.min(e.clientX, innerWidth - 170) + "px", top: Math.min(e.clientY, innerHeight - 180) + "px" });
  const item = (label, fn) => { const b = document.createElement("button"); b.textContent = label; b.onclick = () => { m.hidden = true; fn(); }; m.appendChild(b); };
  if (ownToken(t)) { // players resize player tokens only
    item("Bigger", () => send({ type: "update", id: t.id, size: t.size + 1 }));
    item("Smaller", () => send({ type: "update", id: t.id, size: t.size - 1 }));
  }
  if (isDM()) item(t.hidden ? "Show to players" : "Hide from players", () => send({ type: "update", id: t.id, hidden: !t.hidden }));
  if (isDM() && !t.sheetId && (t.kind === "monster" || t.kind === "villain") && !t.ambush) item("Lie in wait (ambush)", () => send({ type: "update", id: t.id, ambush: true }));
  if (ownToken(t)) item("Remove", () => { if (sel === t.id) sel = null; send({ type: "remove", id: t.id }); });
  const sh = t.sheetId && (state.sheets || []).find(s => s.id === t.sheetId);
  if (sh && !sh.limited) item("Open character sheet", () => openSheet(sh.id));
  if (!m.children.length) m.hidden = true; // nothing this person may do with that token
}
let menuAt = 0;
document.addEventListener("click", e => { if (Date.now() - menuAt > 400 && !e.target.closest("#menu")) $("#menu").hidden = true; });

// keyboard: arrows move the selected token one square
document.addEventListener("keydown", e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || (isDM() && !$("#sheet").hidden)) return;
  const t = state.tokens.find(t => t.id === sel); if (!t || !canMove(t)) return;
  const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (e.key === "Escape") { sel = null; return renderTokens(); }
  if (!d) return;
  e.preventDefault();
  placeAt(t, t.x * W() + d[0] * cell(), t.y * Hh() + d[1] * cell());
});

// pan (drag) + teleport (click the map while a token is selected) + zoom
const pts = new Map(); let gest = null;
function gestStart() { // (re)start a pan with one finger/mouse, or a pinch with two
  const p = [...pts.values()], r = $("#stage").getBoundingClientRect();
  if (p.length >= 2) {
    const mx = (p[0].x + p[1].x) / 2 - r.left, my = (p[0].y + p[1].y) / 2 - r.top;
    gest = { pinch: true, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, z: view.z, bx: (mx - view.x) / view.z, by: (my - view.y) / view.z, moved: true };
  } else if (p.length === 1) gest = { sx: p[0].x, sy: p[0].y, ox: view.x, oy: view.y, moved: gest ? gest.moved : false };
}
$("#stage").onpointerdown = e => {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (e.target.closest("#initBar,#tokCard,#roomJump,#drawerBtn")) return;
  if (!pts.size) gest = null;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  $("#stage").setPointerCapture(e.pointerId); $("#stage").style.cursor = "grabbing";
  gestStart();
};
$("#stage").onpointermove = e => {
  if (!pts.has(e.pointerId) || !gest) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const p = [...pts.values()], r = $("#stage").getBoundingClientRect();
  if (gest.pinch && p.length >= 2) {
    const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), mx = (p[0].x + p[1].x) / 2 - r.left, my = (p[0].y + p[1].y) / 2 - r.top;
    view.z = Math.min(Math.max(gest.z * d / gest.d, 0.05), 8); view.x = mx - gest.bx * view.z; view.y = my - gest.by * view.z;
  } else if (!gest.pinch) {
    if (Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy) > 6) gest.moved = true;
    view.x = gest.ox + e.clientX - gest.sx; view.y = gest.oy + e.clientY - gest.sy;
  }
  apply();
};
// Does a plain tap on the map walk this player's hero there? what: { selfRun, mine (the hero is on this map), chosen: "" |
// "mine" | "other" (the token selected), fight }.
const walkByTap = what => !!what.selfRun && !!what.mine && (what.fight ? what.chosen === "mine" : what.chosen !== "other");
// the way out a tap landed on (its squares), or null. sq, half: the middle of the square tapped and half a square, as
// fractions of the map; a square is in a way out as the server judges a move into it (engine/map-exits.js over)
const tappedExit = (exits, map, at, sq, half) => (!exits || exits.map !== map ? null : (exits.exits || []).find(x => Array.isArray(x.area) && ((at.x >= x.area[0] && at.x <= x.area[2] && at.y >= x.area[1] && at.y <= x.area[3]) || (!!sq && !!half && [["x", 0, 2], ["y", 1, 3]].every(([k, a, b]) => Math.min(sq[k] + half[k], x.area[b]) - Math.max(sq[k] - half[k], x.area[a]) >= Math.min(half[k], (x.area[b] - x.area[a]) / 2) - 1e-9)))) || null);
function stageUp(e) {
  if (!pts.has(e.pointerId)) return;
  pts.delete(e.pointerId);
  if (pts.size) { gest.pinch = false; return gestStart(); } // lifted one finger of a pinch: keep panning with the other
  $("#stage").style.cursor = "";
  const t = state.tokens.find(t => t.id === sel);
  // a player's tap on the map walks their hero there by a real way (round walls, up stairs): no need to choose the token first
  const mine = !isDM() && typeof playing === "function" && playing() ? state.tokens.find(k => k.sheetId === playing().id && k.map === viewMap()) : null;
  // Only where the table runs itself (no DM). In a fight a tap on the floor moves the hero only once the hero is chosen
  // (tap your hero, then where to go), so a stray tap never spends a turn's movement. A tap on a way out never leaves by
  // itself: it opens that way's own card, which says where it leads and asks.
  const tapWalks = walkByTap({ selfRun: !!state.selfRun, mine: !!mine, chosen: !t ? "" : t === mine ? "mine" : "other", fight: !!(state.init || {})[viewMap()] });
  if (e.type === "pointerup" && gest && !gest.moved && tapWalks && !(e.target.closest && e.target.closest("button, .token, a, input, select"))) {
    const r = $("#map").getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      const at = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
      const sq = typeof currentMapGrid === "function" ? currentMapGrid().snapNormalized({ x: at.x * W(), y: at.y * Hh() }, mine.size) : null, side = sq ? cell() : 0;
      const way = tappedExit(state.playerExits, viewMap(), at, sq, side > 0 ? { x: side / W() / 2, y: side / Hh() / 2 } : null);
      if (way && typeof Interact === "object" && Interact.exitCard) { gest = null; return Interact.exitCard(way); }
      if (sq) Object.assign(at, sq);
      send({ type: "move", id: mine.id, x: at.x, y: at.y, walk: true }).then(async r => {
        if (!r.ok || r.status !== 200) return;
        const result = await r.json();
        if (result.message) refusedHere(result.message);
        if (result.left && typeof Interact === "object" && Interact.leftCard) Interact.leftCard(at, result);
      });
    }
  } else
  if (e.type === "pointerup" && gest && !gest.moved && t && canMove(t)) { // tap/click on the map teleports the selected token
    const r = $("#map").getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)
      placeAt(t, (e.clientX - r.left) / r.width * W(), (e.clientY - r.top) / r.height * Hh());
  }
  gest = null;
}
$("#stage").onpointerup = stageUp; $("#stage").onpointercancel = stageUp;
$("#stage").onwheel = e => {
  e.preventDefault();
  const f = e.deltaY < 0 ? 1.15 : 1 / 1.15, r = $("#stage").getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  view.x = mx - (mx - view.x) * f; view.y = my - (my - view.y) * f; view.z *= f; apply();
};
let lastW = innerWidth; // phones resize when the address bar hides: only re-fit when the width really changes
window.onresize = () => { if (Math.abs(innerWidth - lastW) > 40) { lastW = innerWidth; fit(); } };
$("#gridOn").onchange = e => { localStorage.setItem("dvtt-grid", e.target.checked ? "1" : "0"); drawGrid(); };
$("#gridCols").onchange = e => send({ type: "grid", url: viewMap(), cols: Number(e.target.value) });
$("#gridColour").onchange = $("#gridStrength").onchange = () => send({ type: "gridStyle", url: viewMap(), style: { colour: $("#gridColour").value, strength: $("#gridStrength").value } });

// ---------- palette, maps, monsters, upload ----------
function renderCatalog() {
  const bk = catalog.books || [];
  $("#booksBox").hidden = !bk.length;
  $("#books").innerHTML = bk.map(b => `<a class="book" href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.name)}</a>`).join("");
  $("#maps").innerHTML = catalog.maps.map(m => `<option value="${esc(m.url)}">${esc(m.title || m.name)}${m.navigation ? " (navigation map)" : ""}</option>`).join("");
  $("#maps").value = viewMap();
  $("#maps").onchange = e => jumpTo(e.target.value);
  $("#allHere").onclick = () => { if (mayMeet(viewMap())) sendTold({ type: "map", url: viewMap() }); };
  renderMonsterPick();
  if (isDM()) preloadProfiles();
  renderPalette();
  $("#storyRoom").textContent = "";
}
// The DM's lists show the materials of the map on screen (room-materials.js); a player's screen is filtered by nothing.
// what the collections of this game add to the list: their monsters, a group for each creator (what was made at this table, "Homebrew"), and their NPCs
function homebrewMonsterGroups(list) {
  const groups = new Map(), who = m => (m.collection && m.collection.author !== "Unknown author" && m.collection.id !== "homebrew-builder" && m.collection.author) || "Homebrew";
  for (const m of list) (groups.get(who(m)) || groups.set(who(m), []).get(who(m))).push(m);
  return [...groups].sort(([a], [b]) => (a === "Homebrew") - (b === "Homebrew") || a.localeCompare(b)).map(([name, some]) => `<optgroup label="${esc(name)}">${some.map(m => `<option value="brew:${esc(m.brew)}">${esc(m.name)}</option>`).join("")}</optgroup>`).join("");
}
const homebrewOptions = () => homebrewMonsterGroups(catalog.homebrew || []) + (typeof OwnContent === "object" ? OwnContent.options() : "");
function renderMonsterPick() {
  const pick = $("#monsters"), was = pick.value;
  pick.innerHTML = `<option value="">Pick a monster to see its stats...</option>` +
    catalog.monsters.filter(m => typeof RoomMaterials !== "object" || m.name === was || RoomMaterials.creature(m.name)).map(m => `<option value="${esc(m.name)}">${esc(m.name)}${m.villain ? " (villain)" : ""}</option>`).join("") +
    homebrewOptions();
  pick.value = was;
}
function renderPalette() {
  const pal = $(isDM() ? "#palette" : "#palettePlayer"); pal.innerHTML = "";
  for (const t of catalog.tokens) {
    if (!isDM() && t.kind !== "player") continue; // monster tokens are the DM's to place
    if (t.kind !== "player" && typeof RoomMaterials === "object" && !RoomMaterials.creature(t.name, t.url)) continue; // another map's
    // a button with the token's picture, so a keyboard can place it too; the picture's alt text is the token's name
    const i = document.createElement("button"), pic = document.createElement("img"); i.type = "button"; i.className = "pal"; i.title = t.name;
    pic.src = (typeof ContentKey === "object" ? ContentKey.src(t.url) : t.url); pic.alt = t.name; i.appendChild(pic);
    const mon = catalog.monsters.find(m => m.name === t.name);
    i.onclick = () => sendTold({ type: "add", map: viewMap(), url: t.url, name: t.name, kind: t.kind, x: 0.5, y: 0.5, hidden: isDM() && t.kind !== "player" && t.kind !== "npc",
      hpMax: isDM() && mon ? monsterStats(mon, monsterLevel()).hp : undefined });
    pal.appendChild(i);
  }
  if (!pal.children.length) pal.innerHTML = `<span class="hint span-all">${typeof RoomMaterials === "object" && RoomMaterials.active() ? "No creature tokens belong to this map." : "No tokens yet. Make one from any picture below."}</span>`;
}
async function manageMap(type) {
  if (!isDM()) return;
  const map = catalog.maps.find(m => m.custom && m.url === viewMap()); if (!map) return;
  const name = type === "rename" ? prompt("Rename map", map.name) : null;
  if (type === "rename" && name === null) return;
  if (type === "delete" && !confirm("Delete this uploaded map? Heroes and their companions in it go back to the start room; monsters and other tokens in it are removed.")) return;
  try {
    const r = await fetch("/api/map-manage", { method: "POST", headers: { "Content-Type": "application/json", "X-Role": me.role, "X-Name": me.name, "X-Connection": connection }, body: JSON.stringify({ type, url: map.url, name }) });
    if (!r.ok) throw Error(await refusalText(r));
    $("#mapUploadStatus").textContent = type === "rename" ? "Map renamed." : "Map deleted.";
  } catch (e) { $("#mapUploadStatus").textContent = e.message; }
}
$("#mapRename").onclick = () => manageMap("rename");
$("#mapDelete").onclick = () => manageMap("delete");
$("#mapUploadForm").onsubmit = async e => {
  e.preventDefault();
  if (!isDM()) return;
  const file = $("#mapUploadFile").files[0], status = $("#mapUploadStatus"), button = $("#mapUploadSubmit");
  if (!file) { status.textContent = "Choose a map image first."; return; }
  if (file.size > 20e6) { status.textContent = "The file is larger than 20 MB: a map may be at most 20 MB."; return; }
  button.disabled = true; status.textContent = "Uploading map...";
  try {
    const name = ($("#mapUploadName").value.trim() || file.name.replace(/\.[^.]+$/, "")).replace(/[^\w -]/g, "").slice(0,80) || "Custom map";
    const r = await fetch("/api/map-upload", { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", "X-Role": me.role, "X-Name": me.name, "X-Connection": connection, "X-Map-Name": name }, body: file });
    if (!r.ok) throw Error(await refusalText(r));
    const map = await r.json();
    if (!catalog.maps.some(m => m.url === map.url)) catalog.maps.push(map);
    renderCatalog(); jumpTo(map.url);
    e.target.reset(); status.textContent = "Map uploaded. Adjust Squares across to match your artwork.";
  } catch (err) { status.textContent = "Upload failed: " + err.message; }
  finally { button.disabled = false; }
};
$("#uploadPlayer").onchange = e => $("#upload").onchange(e);
$("#upload").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  const blob = await makeToken(f); if (!blob) return;
  const url = await uploadToken(blob, me.name); if (!url) return;
  sendTold({ type: "add", map: viewMap(), url, name: me.name, kind: "player", x: 0.5, y: 0.5 });
};

// ---------- dice + chat ----------
const secret = () => isDM() && $("#secretRoll").checked;
function roll(expr, label, adv) { send({ type: "roll", expr, label, adv, secret: secret() }); }
document.querySelectorAll(".dice button").forEach(b => b.onclick = () => {
  const q = Math.min(Math.max(Number($("#qty").value) || 1, 1), 50), m = Number($("#dmod").value) || 0;
  roll(`${q}${b.textContent}${m ? (m > 0 ? "+" : "") + m : ""}`);
});
$("#say").onsubmit = e => {
  e.preventDefault(); const v = $("#msg").value.trim(); if (!v) return;
  const r = v.match(/^\/r(oll)?\s+(.+)$/i);
  if (r) roll(r[2]); else send({ type: "chat", text: v });
  $("#msg").value = "";
};
function alertLog(text) { addLog({ sys: true, text }); }
// Why a move, a door or a light did not happen ("A wall is in the way.", "This door is locked."): on the map, where the player
// is looking, as well as in Chat
function refusedHere(text) { if (typeof toast === "function") toast(text, "bad"); alertLog(text); }
// who is connected; the DM can send someone back to the home page
function renderOnline() {
  const box = $("#online"); if (!box) return;
  box.innerHTML = "";
  for (const u of users) {
    const d = document.createElement("div"); d.className = "who";
    d.innerHTML = `<span></span>${u.name === me.name ? " <small>(you)</small>" : `<button class="mini danger">${u.dm ? "Remove" : "Kick player"}</button>`}`;
    d.querySelector("span").textContent = HeroCues.presenceLine(u, state.sheets); // for a player: the hero being played and the others they own
    const b = d.querySelector("button");
    if (b) b.onclick = () => { if (confirm(u.dm ? `Send ${u.name} back to the home page?` : `Kick ${u.name}? Their screen goes back to the home page and their hero steps out of the game. The hero is kept, and comes back when they join again.`)) send({ type: "kick", name: u.name }); };
    box.appendChild(d);
  }
  // the heroes that stepped out (their player left, or was kicked): each is said, with one button to bring it back by hand
  for (const s of (state.sheets || []).filter(s => awayHeroes.includes(s.id))) {
    const d = document.createElement("div"); d.className = "who";
    d.innerHTML = `<span></span><button class="mini">Bring back</button>`;
    d.querySelector("span").textContent = `${s.name} — away (comes back when their player joins again)`;
    d.querySelector("button").onclick = () => send({ type: "place", id: s.id });
    box.appendChild(d);
  }
}
// The running game in the menu header: the players' join code for the DM, and Save to library in a Create session.
function showGame(g) {
  game = g || null;
  if (typeof MapBuilderLoad === "object") MapBuilderLoad.offered(isDM() ? game : null);
  const code = $("#gameCode"), save = $("#saveLibrary");
  code.hidden = !(isDM() && game && game.joinCode && game.mode !== "authoring");
  code.textContent = code.hidden ? "" : "Code " + game.joinCode;
  $("#games").hidden = authMode === "protected" && !isDM(); // Phase 10: a signed-in DM goes back to the dashboard too
  save.hidden = !(isDM() && game && game.mode === "authoring");
  // the Campaign Creator (creator.js): in a Create session, and in a game with a copy of its campaign of its own (all but the server's first)
  const made = $("#openCreator"); made.hidden = !(isDM() && game && (game.mode === "authoring" || (game.id !== "main" && (typeof Capabilities !== "object" || Capabilities.on("creator")))));
  made.textContent = game && game.mode !== "authoring" ? "Add or change" : "Creator";
  $("#mapMaterials").hidden = $("#mapEncounter").hidden = save.hidden;
  if (typeof DmModes === "object" && DmModes && DmModes.building) {
    if (isDM() && typeof Capabilities === "object" && Capabilities.mapsInPlay()) DmModes.building(true); // (a server with no Create sessions: capabilities.js)
    else DmModes.building(!save.hidden); // building tools belong to a Create session, or are asked for in the Map tab (Change this room)
    $("#mapChangeRow").hidden = !(isDM() && game && save.hidden && !(typeof Capabilities === "object" && (Capabilities.mapsInPlay() || !Capabilities.on("maps"))));
  }
  if (typeof Capabilities === "object") $("#mapVisionClear").hidden = !Capabilities.on("maps"); // it takes a saved room setup away
}
// what this server offers this screen, asked again now that the server knows who it is; then the header is drawn with the answer
function askCapabilities() {
  if (typeof Capabilities !== "object") return;
  const key = isDM() && sessionStorage.getItem("dvtt-dm-key");
  Capabilities.load({ "X-Connection": connection, ...(key ? { "x-dm-key": key } : {}) }, () => showGame(game));
}
$("#saveLibrary").onclick = async () => {
  if (!game || typeof Dashboard === "undefined") return;
  const b = $("#saveLibrary"); b.disabled = true;
  try { const r = await Dashboard.saveToLibrary(game); toast(r.text, r.ok ? "" : "bad"); if (!r.ok) alertLog(r.text); document.dispatchEvent(new CustomEvent("library-saved", { detail: r })); }
  catch (e) { toast(e.message, "bad"); document.dispatchEvent(new CustomEvent("library-saved", { detail: { ok: false, text: e.message } })); }
  finally { b.disabled = false; }
};
// The DM's way back to the list of games: the dashboard at Join. The game stays open and saved, and Continue goes back in.
$("#games").onclick = () => { sessionStorage.setItem("dvtt-games", "1"); goHome(); };
addEventListener("load", async () => {
  if (!sessionStorage.getItem("dvtt-games")) return;
  await authKnown; if (authMode === "protected") return; // (protected mode: the session check above opens it)
  sessionStorage.removeItem("dvtt-games"); await runningKnown;
  if (typeof Dashboard !== "undefined") Dashboard.open(() => { const n = $("#name").value.trim() || localStorage.getItem("dvtt-name") || "DM"; joinAs(n, "dm", n === localStorage.getItem("dvtt-guest")); }, "join");
});
// One code for everybody: the DM's page says that it is still there, so that the DM's place is freed when it is not
function dmHere() {
  if (isDM() && connection && typeof Dashboard !== "undefined" && (Dashboard.running() || {}).oneCode) fetch("/api/health", { cache: "no-store", headers: { "x-connection": connection } }).catch(() => {});
}
setInterval(dmHere, 20000);
// The DM at work in the Campaign Creator or a map editor does nothing the game sees, sometimes for minutes. The page says so, at most
// every 15 seconds, or the game would take the DM for gone and play by itself (end a fight, move monsters).
let toldAtWork = 0;
function dmAtWork() {
  const open = ["creatorPanel", "mapBuilder", "mapEditorPanel"].some(id => { const el = document.getElementById(id); return el && !el.hidden; });
  if (!open || !connection || !isDM() || Date.now() - toldAtWork < 15000) return;
  toldAtWork = Date.now(); fetch("/api/health", { cache: "no-store", headers: { "x-connection": connection, "x-at-work": "1" } }).catch(() => {});
}
for (const type of ["pointerdown", "keydown", "wheel"]) addEventListener(type, dmAtWork, { capture: true, passive: true });
// A browser keeps a page that was left for a while, with its connection: the game would still count it as there. So the page
// disconnects when it is left, and one that comes back (the Back button) starts afresh.
addEventListener("pagehide", () => { if (window.es) window.es.close(); });
addEventListener("pageshow", e => { if (e.persisted && window.es) location.reload(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) dmHere(); });
// back to the join screen; drop a ?join=... link from the address so the page does not walk straight back in
function goHome() { if (window.es) window.es.close(); sessionStorage.removeItem("dvtt-in-game"); location.href = location.pathname; }
// protected mode: leaving signs this browser out, or the sign-in screen would walk straight back in
$("#leave").onclick = () => (authMode === "protected" ? fetch("/api/auth/logout", { method: "POST" }).catch(() => {}).then(goHome) : goHome());
// chat channels: public, to the DM, private to one person, groups (+ new group)
function renderChannels() {
  const sel = $("#chan"), keep = sel.value, others = new Set(users.map(u => u.name));
  (state.sheets || []).forEach(s => s.owner && others.add(s.owner)); others.delete(me.name);
  const mine = (state.groups || []).filter(g => g.members.includes(me.name));
  sel.innerHTML = `<option value="public">Public message</option>` +
    (isDM() ? "" : `<option value="dm">To the DM (private)</option>`) +
    [...others].map(n => `<option value="to:${esc(n)}">Private: ${esc(n)}${users.some(u => u.name === n) ? " ●" : ""}</option>`).join("") +
    mine.map(g => `<option value="group:${esc(g.id)}">Group: ${esc(g.name)}</option>`).join("") +
    `<option value="new">+ New group chat...</option>`;
  sel.value = [...sel.options].some(o => o.value === keep) && keep !== "new" ? keep : "public";
  $("#groupMembers").innerHTML = [...others].map(n => `<label><input type="checkbox" value="${esc(n)}"> ${esc(n)}</label>`).join("") || `<span class="hint">Nobody else here yet.</span>`;
  if (isDM()) renderOnline(); // hero names in the Online list follow the sheets
}
$("#chan").onchange = e => { $("#newGroup").hidden = e.target.value !== "new"; };
$("#groupMake").onclick = () => {
  const name = $("#groupName").value.trim(), members = [...document.querySelectorAll("#groupMembers input:checked")].map(i => i.value);
  if (!name || !members.length) return alertLog("Give the group a name and pick at least one person.");
  sendTold({ type: "group", name, members }); $("#groupName").value = ""; $("#newGroup").hidden = true; $("#chan").value = "public";
};
$("#groupCancel").onclick = () => { $("#newGroup").hidden = true; $("#chan").value = "public"; };
function tag(m) {
  if (m.secret) return "🔒 DM only";
  if (m.toDM) return m.who === me.name && !isDM() ? "to the DM" : "private to the DM";
  if (m.to) return m.who === me.name ? `private to ${m.to.join(", ")}` : "private to you";
  if (m.group) return `group: ${m.groupName || "?"}`;
  return "";
}
function addLog(m, old) {
  if (!old && (tabNow() !== "chat" || (phone() && !document.body.classList.contains("drawer-open")))) for (const u of [$("#unread"), $("#unread2")]) { u.hidden = false; u.textContent = Number(u.textContent || 0) + 1; }
  const d = document.createElement("div");
  if (m.sys) { d.className = "sys" + (m.secret ? " private" : ""); d.textContent = m.text; }
  else if (m.roll) {
    const r = m.roll, nat = r.nat ?? (r.dice.length === 1 && /d20/.test(r.expr) ? r.dice[0] : 0);
    d.className = "roll" + (nat === 20 ? " crit" : nat === 1 ? " fumble" : "") + (tag(m) ? " private" : "");
    d.innerHTML = `<u></u><i></i> <em></em>${r.expr}: [${r.dice.join(", ")}]${r.adv ? ` (${r.adv === "adv" ? "advantage" : "disadvantage"}, dropped ${r.dropped})` : ""} = <b>${r.total}</b>`;
    d.querySelector("em").textContent = m.label ? m.label + " " : "rolled ";
    // what the token's conditions did to the roll, in plain words (server: engine/conditions-2014.js)
    if (m.why) { const w = document.createElement("small"); w.className = "roll-why"; w.textContent = " (" + m.why + ")"; d.appendChild(w); }
    d.querySelector("i").textContent = m.who;
  } else { d.innerHTML = "<u></u><i></i>: <span></span>"; d.querySelector("i").textContent = m.who; d.querySelector("span").textContent = m.text; if (tag(m)) d.className = "private"; }
  const u = d.querySelector("u"); if (u) u.textContent = tag(m) ? `[${tag(m)}] ` : "";
  if (m.sys && m.group) d.textContent = `[group: ${m.groupName}] ${m.text}`;
  if(isDM()&&m.secret&&m.hazardSave&&typeof hazardSaveControls==="function")hazardSaveControls(d,m.hazardSave);
  if(isDM()&&m.secret&&m.fall&&typeof fallControls==="function")fallControls(d,m.fall); // a fall to apply or dismiss
  $("#log").appendChild(d); $("#log").scrollTop = 1e9;
}

// ---------- token card: HP and conditions for the selected token ----------
const CONDS = ["blinded", "charmed", "deafened", "frightened", "grappled", "incapacitated", "invisible", "paralyzed", "petrified",
  "poisoned", "prone", "restrained", "stunned", "unconscious", "exhaustion 1", "exhaustion 2", "exhaustion 3", "exhaustion 4",
  "exhaustion 5", "exhaustion 6", "concentrating", "bloodied"];
// short labels for the badge on a token (no icons): "Prone", "Pois", "Exh 2"; "Bloodied" is written out
const CSHORT = c => typeof OwnContent === "object" && OwnContent.own(c) ? OwnContent.short(c) : c.startsWith("exhaustion") ? "Exh " + c.slice(-1) : c === "bloodied" || c.length <= 5 ? c[0].toUpperCase() + c.slice(1) : c[0].toUpperCase() + c.slice(1, 4);
// what the badge on a token reads: "Down" at 0 health (it replaces "Bloodied"), then the conditions
const tokenBadges = (conds, down) => [...(down ? ["Down"] : []), ...(conds || []).filter(c => !(down && c === "bloodied")).map(CSHORT)];
// A token's height off the map's ground level (Phase 16B): its flying height, which anyone who sees the token is sent, else the
// ground under it, which the server sends the DM for every token and a player for their own only ("ground", left out at 0).
const tokenHeight = t => t.afloat ? t.fly + " ft" : Number.isInteger(t.fly) ? "Fly " + t.fly + " ft" : Number.isFinite(t.ground) && t.ground ? t.ground + " ft" : "";
const heightLine = t => t.afloat ? `${t.afloat === "swim" ? "Swimming" : "Drifting"} at ${t.fly} ft` : Number.isInteger(t.fly) ? `Flying at ${t.fly} ft` : levelLine(t) || (Number.isFinite(t.ground) ? `On the ground, ${t.ground} ft` : (isDM() || flyOwner(t) ? "On the ground, 0 ft" : "On the ground"));
// ----- Phase 16F: several levels on one map. The DM is sent the surfaces at a token's place ("levels", whole feet from the
// lowest up) where there is more than one, and puts the token on another one (server: tokenLevel). -----
const levelLine = t => Array.isArray(t.levels) && t.levels.length > 1 ? `On level ${Math.max(1, t.levels.indexOf(Number.isFinite(t.ground) ? t.ground : 0) + 1)} of ${t.levels.length} here, ${Number.isFinite(t.ground) ? t.ground : 0} ft` : "";
const levelButtons = t => isDM() && !Number.isInteger(t.fly) && Array.isArray(t.levels) && t.levels.length > 1 ? " " + t.levels.map(ft => `<button class="mini" data-a="level" data-ft="${Number(ft)}" title="Put it on the ${Number(ft)} ft level here"${ft === (t.ground || 0) ? " disabled" : ""}>${Number(ft)} ft</button>`).join("") : "";
// ----- end Phase 16F -----
// whose flying height this screen may set: the DM's any; a player's own hero or player token (the server decides, ownsToken)
const flyOwner = t => { const sh = cardSheet(t), hero = sh && sh.role ? SheetRoles.companionHero(sh, state.sheets || []) : null; return sh ? (!sh.role && mySheet(sh)) || mySheet(hero) : t.kind === "player" && t.owner === me.name; };
// The card is redrawn from the state on every update, also right after one of its own buttons was used, so it never shows an
// old health or an old "Reveal". The one exception: while a number is being typed in the card its fields are left alone and
// only what stands around them is brought up to date. The buttons always act on the token as it is now, never on a copy
// from an earlier update.
const cardToken = () => { const t = cardAbout(); return t && t.id === $("#tokCard").dataset.id ? t : undefined; };
const cardSheet = t => (t.sheetId && (state.sheets || []).find(s => s.id === t.sheetId)) || null;
const cardMonster = t => (!t.brew && catalog.monsters.find(m => t.name.startsWith(m.name))) || (typeof CreatureProfileView === "object" && CreatureProfileView.monsterOf(t)) || undefined;
const hpPct = t => t.hpMax ? Math.max(0, Math.min(100, 100 * t.hp / t.hpMax)) : 0;
// The light a hero carries (the server's "carryLight", engine/carried-light.js): the DM chooses for any hero's token, a
// player for a hero of their own. It lights a dark room for the players where the DM has vision on; nothing is drawn for it.
const CARRIED_LIGHTS = [["", "None"], ["candle", "Candle"], ["torch", "Torch"], ["lamp", "Lamp"], ["hooded-lantern", "Hooded lantern"], ["light", "Light spell"]];
const carriesLight = (t, sh) => !!sh && SheetRoles.isHero(sh) && t.kind === "player" && (isDM() || mySheet(sh));
const carriedLight = sh => { const of = state.carriedLights || {}; return Object.hasOwn(of, sh.id) ? of[sh.id] : ""; };
// A player's sheet and token card sit in the side panel (My hero), never as a small window over the map: the two elements
// move there once, with all their buttons.
function sideSheet() {
  const at = $("#myHero"), sheet = $("#sheet"), card = $("#tokCard");
  if (!at || !sheet || !card || !at.before || sheet.parentNode === at.parentNode) return;
  at.before(sheet); at.after(card);
}
// the token the card is about: the selected one, and for a player with the sheet open, their hero's when none is selected
function cardAbout() {
  const t = state.tokens.find(t => t.id === sel);
  if (isDM() || (t && t.kind === "player") || !$("#sheet") || $("#sheet").hidden !== false) return t;
  const hero = playing();
  return hero ? state.tokens.find(t => t.sheetId === hero.id && t.map === viewMap()) : undefined;
}
function renderTokCard() {
  const card = $("#tokCard"), t = cardAbout();
  if (!t || t.map !== viewMap() || (!isDM() && t.kind !== "player")) { card.hidden = true; return; }
  const sh = cardSheet(t), focus = document.activeElement;
  if (!card.hidden && card.dataset.id === t.id && focus && card.contains(focus) && /^(INPUT|SELECT|TEXTAREA)$/.test(focus.tagName)) return patchTokCard(card, t, sh);
  const wasOpen = card.querySelector(".tc-fold") && card.dataset.id === t.id ? card.querySelector(".tc-fold").open : null;
  const scroll = card.dataset.id === t.id ? card.scrollTop : 0;
  card.hidden = false; card.dataset.id = t.id;
  const it = (state.init || {})[viewMap()], inInit = it && it.order.some(o => o.tokenId === t.id);
  const mon = cardMonster(t);
  card.innerHTML = `<div class="tc-head"><b></b> <button class="mini" type="button" data-a="close" aria-label="Close the token card" title="Close">✕</button></div>
    ${isDM() && !sh ? `<div class="tc-hp">HP <input type="number" data-a="hp" value="${t.hp ?? ""}" placeholder="—"> / <input type="number" data-a="hpMax" value="${t.hpMax ?? ""}" placeholder="max"></div>
      <div class="bar big"><i></i></div>
      <div class="tc-row"><input type="number" min="0" data-a="amt" placeholder="amount"><button class="mini danger" data-a="dmg">Damage</button><button class="mini" data-a="heal">Heal</button></div>` : ""}
    ${!isDM() && !sh && t.hpMax ? `<div class="tc-row"><span class="tc-monhp">HP ${t.hp} / ${t.hpMax}</span></div>` : ""}
    ${sh ? `<div class="tc-row"><span class="tc-hpline">HP ${sh.hp}/${sh.hpMax}${sh.hp <= 0 ? " · down" : ""}</span> <button class="mini" data-a="sheet">Open sheet</button></div>` : ""}
    ${carriesLight(t, sh) ? `<label class="tc-row">Carrying a light: <select data-a="light">${CARRIED_LIGHTS.map(([k, name]) => `<option value="${k}"${k === carriedLight(sh) ? " selected" : ""}>${name}</option>`).join("")}</select></label>` : ""}
    <div class="tc-row tc-elev"><span class="tc-elevline"></span>${typeof levelButtons === "function" ? levelButtons(t) : "" /* Phase 16F */}${isDM() || (typeof flyOwner === "function" && flyOwner(t)) ? ` <input type="number" min="-500" max="1000" step="5" data-a="flyFt" placeholder="ft" aria-label="Flying height in feet" title="Feet above the map's ground. A flying creature neither climbs nor falls."><button class="mini" data-a="fly" title="${t.floats ? "Go to this height, as far as the water or the empty space reaches." : "Lift the token to this height. A player can lift a creature only when it has a flying speed."}">${t.floats === "swim" ? "Swim" : t.floats ? "Drift" : "Fly"}</button>${t.floats ? `<button class="mini" data-a="up">Up 5 ft</button><button class="mini" data-a="down">Down 5 ft</button>` : ""}${isDM() ? ` <label class="tc-held" title="Hold up a creature that cannot fly now (magic, a rope, a grab)"><input type="checkbox" data-held${t.flyHeld ? " checked" : ""}> Held aloft</label>` /* Phase 16E */ : ""}${Number.isInteger(t.fly) ? `<button class="mini" data-a="land" title="Put it down on the ground under it.">${t.floats ? "To the bottom" : "Land"}</button>` : ""}` : ""}</div>
    <details class="tc-fold" ${phone() ? "" : "open"}><summary>Conditions${(t.conds || []).length ? ": " + t.conds.map(c => typeof OwnContent === "object" ? esc(OwnContent.name(c)) : c).join(", ") : ""}</summary>
    <div class="tc-conds" role="group" aria-label="Conditions">${CONDS.map(c => `<button type="button" class="chip ${(t.conds || []).includes(c) ? "on" : ""}" aria-pressed="${(t.conds || []).includes(c)}" data-c="${c}">${c}</button>`).join("")}</div>${typeof OwnContent === "object" ? OwnContent.chips(t) : ""}</details>
    ${isDM() ? `<div class="tc-row">
      <button class="mini" data-a="hide">${t.hidden ? "Reveal to players" : "Hide"}</button>
      ${it && !inInit ? `<button class="mini" data-a="init">Add to initiative</button>` : ""}
      ${mon ? `<button class="mini" data-a="stats">Open stats</button>` : ""}</div>` : ""}`;
  card.querySelector("b").textContent = t.name;
  if (typeof heightLine === "function") card.querySelector(".tc-elevline").textContent = heightLine(t);
  if (typeof coverLine === "function") coverLine(card, t); // Phase 16D: the DM's cover advice
  if (typeof areaFold === "function") areaFold(card, t); // Phase 16E: who an area of effect from this token touches
  const hpBar = card.querySelector(".bar i"); if (hpBar) hpBar.style.width = hpPct(t) + "%"; // set here, not as a style attribute (the page's Content-Security-Policy)
  if (typeof ActiveEffects === "object") ActiveEffects.decorate(card, t); // the DM's Effects fold under Conditions (active-effects.js)
  if (typeof FormRegionsPanel === "object") FormRegionsPanel.decorate(card, t); // a creature with forms: its form, region switch and powers (creature-forms.js)
  if (typeof CreatureProfileView === "object") CreatureProfileView.decorate(card, t); // a monster's temporary hit points; a pack creature's level, pools, powers and spells (creature-profile-view.js)
  if (typeof TokenQuickActions === "object") TokenQuickActions.decorate(card, t, sh); // a player's own hero: ready attacks and Roll a check (token-quick-actions.js)
  if (wasOpen !== null) card.querySelector(".tc-fold").open = wasOpen;
  card.scrollTop = scroll;
}
// ----- Phase 16D: cover advice on the DM's token card -----
// The cover the selected token has from the token the DM selected before it (GET /api/cover, worked out on the server from
// walls, closed doors, the edges of higher ground and both tokens' heights). Advice only: nothing is applied. Asked again
// only when either token moves, changes height or size, or another pair is selected. Never on a player's screen.
let coverPick = { now: null, before: null }, coverSeen = { key: "", text: "" };
function coverLine(card, t) {
  if (!isDM()) return;
  if (coverPick.now !== t.id) coverPick = { now: t.id, before: coverPick.now };
  const a = state.tokens.find(x => x.id === coverPick.before && x.map === t.map);
  if (!a) return;
  const row = document.createElement("div");
  row.className = "tc-row tc-cover"; row.hidden = true;
  card.querySelector(".tc-elev").after(row);
  const key = [a.id, a.x, a.y, a.fly, a.size, t.id, t.x, t.y, t.fly, t.size].join(",");
  if (coverSeen.key === key) { row.textContent = coverSeen.text; row.hidden = !coverSeen.text; return; }
  coverSeen = { key, text: "" };
  fetch("/api/cover?attacker=" + encodeURIComponent(a.id) + "&target=" + encodeURIComponent(t.id), { cache: "no-store", headers: { "X-Connection": connection } })
    .then(r => (r.ok ? r.json() : null)).then(j => {
      if (coverSeen.key !== key || !j || !j.cover) return;
      coverSeen.text = "Cover from " + a.name + " (advice): " + j.cover.words;
      const now = $("#tokCard").dataset.id === t.id && $("#tokCard").querySelector(".tc-cover");
      if (now) { now.textContent = coverSeen.text; now.hidden = false; }
    }).catch(() => {});
}
// ----- end Phase 16D -----
// ----- Phase 16E: who an area of effect touches, on the DM's token card -----
// A small fold: a sphere or cylinder centred on this token (at its height), or a cone or line from it toward another token on
// the map. The server works out who is in it with heights (GET /api/area, engine/area-3d.js); the answer is the DM's advice.
// The choices are kept here, so the card being drawn again keeps them. Never on a player's screen.
let areaAsk = { kind: "sphere", size: 20, height: 40, toward: "", open: false, text: "", key: "" };
function areaFold(card, t) {
  if (!isDM() || typeof document.createElement !== "function") return; // no fold without a real page (the tests' stand-in card)
  const others = state.tokens.filter(x => x.map === t.map && x.id !== t.id), pointed = areaAsk.kind === "cone" || areaAsk.kind === "line";
  const fold = document.createElement("details");
  fold.className = "tc-area"; fold.open = areaAsk.open;
  fold.innerHTML = `<summary>Area of effect from here</summary><div class="tc-row">
    <select data-area="kind" aria-label="Shape">${["sphere", "cylinder", "cone", "line"].map(k => `<option value="${k}"${k === areaAsk.kind ? " selected" : ""}>${k}</option>`).join("")}</select>
    <input type="number" min="5" max="1000" step="5" data-area="size" aria-label="${pointed ? "Length" : "Radius"} in feet" title="${pointed ? "Length" : "Radius"} in feet">
    ${areaAsk.kind === "cylinder" ? `<input type="number" min="5" max="1000" step="5" data-area="height" aria-label="Height in feet" title="Height in feet">` : ""}
    ${pointed ? `<select data-area="toward" aria-label="Toward"><option value="">toward…</option></select>` : ""}
    <button class="mini" type="button" data-area="ask">Who is in it?</button></div><div class="tc-row tc-arealine"></div>`;
  fold.querySelector('[data-area="size"]').value = areaAsk.size;
  if (areaAsk.kind === "cylinder") fold.querySelector('[data-area="height"]').value = areaAsk.height;
  if (pointed) { const list = fold.querySelector('[data-area="toward"]'); for (const o of others) { const op = document.createElement("option"); op.value = o.id; op.textContent = o.name; list.append(op); } list.value = others.some(o => o.id === areaAsk.toward) ? areaAsk.toward : ""; }
  fold.querySelector(".tc-arealine").textContent = areaAsk.key === t.id ? areaAsk.text : "";
  fold.ontoggle = () => { areaAsk.open = fold.open; };
  fold.onchange = e => { const k = e.target.dataset.area; if (!k) return; areaAsk[k] = k === "size" || k === "height" ? Number(e.target.value) : e.target.value; if (k === "kind") renderTokCard(); };
  fold.onclick = e => {
    if (e.target.dataset.area !== "ask") return;
    e.stopPropagation();
    const q = new URLSearchParams({ shape: areaAsk.kind, size: String(areaAsk.size), origin: t.id });
    if (areaAsk.kind === "cylinder") q.set("height", String(areaAsk.height));
    if (pointed) q.set("toward", areaAsk.toward);
    const say = text => { areaAsk.text = text; areaAsk.key = t.id; const line = $("#tokCard").dataset.id === t.id && $("#tokCard").querySelector(".tc-arealine"); if (line) line.textContent = text; };
    fetch("/api/area?" + q, { cache: "no-store", headers: { "X-Connection": connection } })
      .then(async r => say(r.ok ? (await r.json()).words : await refusalText(r))).catch(() => say("The area could not be worked out."));
  };
  (card.querySelector(".tc-cover") || card.querySelector(".tc-elev")).after(fold);
}
// ----- end Phase 16E -----
// a number is being typed in the card: leave that field alone, bring the rest up to date
function patchTokCard(card, t, sh) {
  const set = (q, fn) => { const e = card.querySelector(q); if (e && e !== document.activeElement) fn(e); };
  set('[data-a="hp"]', e => { e.value = t.hp ?? ""; });
  set('[data-a="hpMax"]', e => { e.value = t.hpMax ?? ""; });
  set(".bar i", e => { e.style.width = hpPct(t) + "%"; });
  set('[data-a="hide"]', e => { e.textContent = t.hidden ? "Reveal to players" : "Hide"; });
  if (typeof heightLine === "function") set(".tc-elevline", e => { e.textContent = heightLine(t); });
  if (!sh && t.hpMax) set(".tc-monhp", e => { e.textContent = `HP ${t.hp} / ${t.hpMax}`; });
  if (sh) set(".tc-hpline", e => { e.textContent = `HP ${sh.hp}/${sh.hpMax}${sh.hp <= 0 ? " · down" : ""}`; });
  if (sh) set('[data-a="light"]', e => { e.value = carriedLight(sh); });
}
$("#tokCard").onclick = e => {
  const card = $("#tokCard"), a = e.target.dataset.a, c = e.target.dataset.c;
  if (a === "close") { sel = null; return renderTokens(); }
  const t = cardToken(); if (!t) return;
  if (c) { const set = new Set(t.conds || []); set.has(c) ? set.delete(c) : set.add(c); return send({ type: "update", id: t.id, conds: [...set] }); }
  if (a === "level") return sendTold({ type: "tokenLevel", id: t.id, feet: Number(e.target.dataset.ft) }).then(async r => { if (r.ok && r.status === 200) { const m = (await r.json()).message; if (m && typeof toast === "function") toast(m, "good"); } }); // Phase 16F
  if (a === "fly" || a === "land" || a === "up" || a === "down") { // the flying height (server: tokenFly); a height at or below the ground lands the token
    const v = card.querySelector('[data-a="flyFt"]').value.trim();
    if (a === "fly" && !v) return;
    const held = isDM() && a === "fly" && card.querySelector("[data-held]") && card.querySelector("[data-held]").checked ? true : undefined; // Phase 16E: the DM holds it aloft
    return sendTold({ type: "tokenFly", id: t.id, feet: a === "land" ? null : a === "up" || a === "down" ? (Number.isInteger(t.fly) ? t.fly : t.ground || 0) + (a === "up" ? 5 : -5) : Number(v), held }).then(async r => { if (r.ok && r.status === 200) { const m = (await r.json()).message; if (m && typeof toast === "function") toast(m, "good"); } });
  }
  if (a === "dmg" || a === "heal") {
    const n = Math.abs(Number(card.querySelector('[data-a="amt"]').value) || 0); if (!n || !t.hpMax) return;
    const kept = a === "dmg" && typeof CreatureProfileView === "object" ? CreatureProfileView.absorb(t, n) : 0; // temporary hit points take damage first
    const hpNew = a === "dmg" ? t.hp - (n - kept) : Math.min(t.hpMax, Math.max(t.hp, 0) + n);
    const conds = new Set(t.conds || []); hpNew <= t.hpMax / 2 ? conds.add("bloodied") : conds.delete("bloodied");
    if (hpNew <= 0) alertLog(`${t.name} drops to ${hpNew} HP.`);
    card.querySelector('[data-a="amt"]').value = "";
    return send({ type: "update", id: t.id, hp: hpNew, conds: [...conds] });
  }
  if (a === "sheet") { const sh = cardSheet(t); return sh && openSheet(sh.id); }
  if (a === "hide") return send({ type: "update", id: t.id, hidden: !t.hidden });
  if (a === "init") return send({ type: "initAdd", map: viewMap(), tokenId: t.id });
  if (a === "stats" && t.brew) { $("#monsters").value = "brew:" + t.brew; $("#monsters").onchange({ target: $("#monsters"), creature: cardMonster(t) }); }
  else if (a === "stats") { const mon = cardMonster(t); if (mon) { $("#monsters").value = mon.name; $("#monsters").onchange({ target: $("#monsters") }); } }
};
$("#tokCard").onchange = e => {
  const a = e.target.dataset.a, t = cardToken(); if (!t) return;
  if (a === "hp" || a === "hpMax") send({ type: "update", id: t.id, [a]: Number(e.target.value) });
  // refused (said by sendTold): the list goes back to what the hero carries
  if (a === "light" && t.sheetId) { const list = e.target; sendTold({ type: "carryLight", id: t.sheetId, source: list.value }).then(r => { const sh = cardSheet(t); if (!r.ok && sh) list.value = carriedLight(sh); }).catch(() => {}); }
};

// ---------- a stream that went quiet ----------
// A connection can die without the browser saying so (a phone or tablet that slept, a change of network), and the screen then
// stands still until it is reloaded. The server says something at least every 25 seconds: a screen that has heard nothing for
// longer connects again, and tells the server its hero again as at any hello.
var lastHeard = 0;
function stillHearing(quietMs = 60000) {
  if (!window.es || !lastHeard || Date.now() - lastHeard <= quietMs) return true;
  window.es.close(); connect(); return false;
}
if (typeof setInterval === "function" && typeof addEventListener === "function") {
  setInterval(() => stillHearing(), 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) stillHearing(35000); });
  addEventListener("online", () => stillHearing(0));
}
