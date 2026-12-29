// Diabolic VTT - the DM's three ways of working: Play, Build and Combat (Phase 3 modes). Presentation only: a mode opens the
// matching menu tab and brings its own Scene panel sections to the top; the other sections stay below a divider that folds them
// away and opens again with one press. Switching never sends anything to the server, so no game, encounter, token or player
// changes with it. The mode and the fold are remembered on this DM screen (localStorage).
// - Play: the tracker, groups, This room, Events, Library and Party; the Chat tab.
// - Build: the tracker (where an encounter is built), groups and This room; the Map tab in Build (the Map Builder).
// - Combat: Run this encounter, Monster combat, Dice and Checks, Ask a hero to roll; the Combat tab.
// The Map tab's own Play | Build follows: Build here is Build there, Play or Combat here is Play there, and choosing Build or
// Play in the Map tab moves this switch the same way.
// Combat by itself (on unless the DM switches it off in Settings): when initiative starts in the room on screen the mode turns to
// Combat, and when that fight is over (or the DM goes to a room with no fight) it goes back to the mode the DM had, unless the
// DM chose a mode by hand in the meantime. Off: only the Combat button and tab are marked while a fight is on.
// The encounter workspace follows the room: when the room on screen or its lair changes, whatever was prepared for the old room
// and not sent (a roll request's purpose, DC, skill and mode, a chosen room check, status lines) is cleared. Requests that were
// sent, their results, the fight, hit points and the records are the server's and are left alone. The Scene panel names the
// room and its lair at the top.
// Never on a player's screen: every control here is .dm-only, and nothing runs unless isDM().
(function (root) {
  const KEY = "dvtt-dm-mode", AUTO_KEY = "dvtt-dm-mode-auto", FOLD_KEY = "dvtt-dm-mode-fold", MODES = ["play", "build", "combat"];
  // the Scene panel sections each mode brings to the top, in this order
  const SECTIONS = Object.freeze({
    play: ["dmStart", "lairGroups", "villageTravel", "tracker", "roomBox", "areaEventsBox", "libraryBox", "partyBox", "referenceBox"],
    build: ["tracker", "lairGroups", "villageTravel", "roomBox", "referenceBox"],
    combat: ["lairCombatGuide", "monsterCombat", "encounterControls", "dmDiceGuide", "roomBox"],
  });
  const TABS = Object.freeze({ play: "chat", build: "map", combat: "combat" });
  const LABELS = Object.freeze({ play: "Play", build: "Build", combat: "Combat" });
  const valid = v => (MODES.includes(v) ? v : "play");
  const doc = () => (typeof document === "object" ? document : null);
  const byId = id => { const d = doc(); return d ? d.getElementById(id) : null; };
  const store = () => { try { return localStorage; } catch (e) { return null; } };
  const read = (k, fallback) => { const s = store(); try { const v = s && s.getItem(k); return v === null || v === undefined ? fallback : v; } catch (e) { return fallback; } };
  const write = (k, v) => { const s = store(); try { if (s) s.setItem(k, String(v)); } catch (e) {} };
  const dm = () => typeof isDM === "function" && isDM();
  // Building the map (Build, here and in the Map tab) belongs to a Create session. index.html starts with "no-build", and
  // app.js says which kind of game this is: a game being played shows none of it (style.css), until the DM presses "Change this
// room" in the Map tab. That is for this screen, and until "Back to playing" is pressed or the page is loaded again.
  const canBuild = () => { const d = doc(), c = d && d.body && d.body.classList; return !(c && c.contains("no-build")); };
  let changing = false;
  function change(on) {
    // the wall editor closes with the tools, and asks about what is not saved; with a No the tools stay
    const editor = on ? null : byId("mapEditorPanel"); if (editor && !editor.hidden) { byId("mapEditorCancel").click(); if (!editor.hidden) return; }
    changing = !!on; building(changing); if (changing) set("build", "click");
  }
  function building(on) {
    const b = byId("mapChange"); if (b) { b.textContent = changing ? "Back to playing" : "Change this room"; b.setAttribute("aria-pressed", String(changing)); }
    on = on || changing;
    const d = doc(); if (d && d.body) d.body.classList.toggle("no-build", !on);
    if (typeof MapTabMode === "object" && MapTabMode) MapTabMode.set(on && mode === "build" ? "build" : "play", true);
    if (!on && mode === "build") { mode = "play"; write(KEY, mode); }
    paint();
  }

  // no mode stored yet: the Map tab's own Play or Build is the start
  let mode = valid(read(KEY, typeof MapTabMode === "object" && MapTabMode && MapTabMode.current() === "build" ? "build" : "play"));
  let auto = null; // { from, room }: Combat was chosen by itself, from this mode, for the fight in this room
  let fightSeen = { room: null, on: false };

  function stored() { return valid(read(KEY, "play")); }
  function current() { return mode; }
  function autoOn() { return read(AUTO_KEY, "1") !== "0"; }
  function folded() { return read(FOLD_KEY, "1") !== "0"; }

  // the switch, the Scene panel's order and the divider, from the mode
  function paint() {
    for (const m of MODES) {
      const b = byId("dmMode" + LABELS[m]);
      if (b) { b.classList.toggle("on", m === mode); b.setAttribute("aria-pressed", String(m === mode)); }
    }
    const scene = byId("scene");
    if (scene) {
      scene.dataset.dmMode = mode;
      const top = SECTIONS[mode];
      for (const el of scene.children ? [...scene.children] : []) {
        if (el.tagName === "HEADER") continue;
        if (el.id === "sceneModeDivider") { el.style.order = "50"; continue; }
        // the map's reminder and the "show everything" switch are never folded away
        const keep = el.id === "roomReminder" || el.id === "dmGuide" || /\brm-switch\b/.test(el.className || ""), i = el.id ? top.indexOf(el.id) : -1;
        el.style.order = keep ? "0" : i >= 0 ? String(i + 1) : "100";
        el.classList.toggle("mode-other", !keep && i < 0);
      }
      scene.classList.toggle("others-folded", folded());
    }
    const div = byId("sceneModeToggle");
    if (div) {
      div.setAttribute("aria-expanded", String(!folded()));
      div.textContent = (folded() ? "Show" : "Fold") + " the other tools";
      div.title = folded() ? "The Scene panel's tools for the other modes are folded away: press to show them" : "Fold away the tools that are not for " + LABELS[mode];
    }
  }
  // choose a mode. how: "click" (the DM's press: opens the tab), "auto" (combat by itself: opens the tab), "map" (the Map
  // tab's own toggle: no tab change), "load" (no tab change)
  function set(next, how) {
    next = valid(next);
    if (next === "build" && !canBuild()) next = "play";
    if (how === "click" || how === "map") auto = null; // the DM chose: that stands
    mode = next; write(KEY, mode); paint();
    if ((how === "click" || how === "auto") && dm()) {
      if (typeof showTab === "function") showTab(TABS[mode]);
      if (mode === "combat" && typeof sceneOpen === "function" && typeof phone === "function" && !phone()) { const s = byId("scene"), kept = typeof sceneNarrow === "function" && sceneNarrow() && !sceneWanted(); // a narrow screen keeps the DM's fold
        if (s && s.hidden && !kept) sceneOpen(true); }
    }
    if (how !== "map" && typeof MapTabMode === "object" && MapTabMode) {
      const want = mode === "build" ? "build" : "play";
      if (MapTabMode.current() !== want) MapTabMode.set(want, true);
    }
    return mode;
  }
  // map-tab-mode.js: the DM chose Play or Build in the Map tab
  function mapModeChanged(m) {
    if (m === "build" && mode !== "build") set("build", "map");
    else if (m === "play" && mode === "build") set("play", "map");
  }
  function fold(on) { write(FOLD_KEY, on ? "1" : "0"); paint(); }
  // something is about to be shown in the Scene panel (a button that opens it at a place, an event, a note): a folded section
  // comes back first
  function reveal(el) {
    const scene = byId("scene"); if (!scene || !el || !folded()) return false;
    for (let up = el; up && up !== scene; up = up.parentElement) if (up.classList && up.classList.contains("mode-other")) { fold(false); return true; }
    return false;
  }

  // the fight in the room on screen (state.init[room] with an order); an initiative still waiting for rolls counts
  function fightIn(room) { const it = typeof state === "object" && state && state.init ? state.init[room] : null; return !!(it && Array.isArray(it.order) && it.order.length); }
  // called on every update (renderAll): Combat by itself, its marker, and the encounter workspace
  function render() {
    if (!dm()) return;
    const room = typeof viewMap === "function" ? viewMap() : null, on = fightIn(room);
    const started = on && fightSeen.room === room && !fightSeen.on;
    fightSeen = { room, on };
    const cb = byId("dmModeCombat");
    if (cb) { cb.classList.toggle("fight", on); cb.title = on ? "A fight is on in this room" : "Initiative, turns, monsters' attacks and rolls"; }
    if (started && autoOn() && mode !== "combat") { auto = { from: mode, room }; set("combat", "auto"); }
    else if (auto && !on) { // the fight is over here, or the DM is looking at a room without one
      const back = auto.from; auto = null; if (mode === "combat") set(back, "auto");
    }
    workspace();
  }

  // ---------- the encounter workspace follows the room ----------
  let roomKey = null;
  function lairOf(room) {
    const maps = typeof catalog === "object" && catalog && catalog.maps ? catalog.maps : [];
    const m = maps.find(x => x.url === room) || null;
    const monster = typeof lairMonster === "function" ? lairMonster(room) : null;
    return { map: m, lair: (m && m.note) || "", monster: monster ? monster.name : "" };
  }
  // what the DM prepared for one room and did not send: cleared when another room or lair comes on screen
  const PREPARED = { encounterLabel: "", encounterTargetDC: "15", encounterSkill: "", encounterAdv: "", encounterKind: "check", encounterAbility: "str", encounterAmount: "1", dmDiceLabel: "" };
  const STATUS = ["encounterStatus", "roomCheckStatus", "mcStatus", "dmDiceStatus", "lcStatus"];
  function clearPrepared() {
    for (const [id, v] of Object.entries(PREPARED)) { const el = byId(id); if (el && "value" in el) el.value = v; }
    const pick = byId("roomCheckPick"); if (pick && "value" in pick) pick.value = "";
    const detail = byId("roomCheckDetail"); if (detail && detail.replaceChildren) detail.replaceChildren();
    const use = byId("roomCheckUse"); if (use) use.disabled = true;
    for (const id of STATUS) { const el = byId(id); if (el && id !== "roomCheckStatus") el.textContent = ""; }
    const label = byId("encounterLabel"); if (label && "placeholder" in label) label.placeholder = "Trap, spell or check";
    if (typeof encounterBonus === "function") try { encounterBonus(); } catch (e) {}
  }
  function workspace() {
    const room = typeof viewMap === "function" ? viewMap() : null, l = lairOf(room);
    const key = JSON.stringify([room, l.lair, l.monster]);
    const line = byId("sceneRoomLine");
    if (line) line.textContent = l.map ? "Room: " + (l.map.name || "") + (l.monster ? " · Lair of " + l.monster : "") : "No room on screen";
    if (roomKey === null) { roomKey = key; return false; } // the first room: nothing was prepared yet
    if (key === roomKey) return false;
    roomKey = key; clearPrepared(); return true;
  }

  // ---------- the page ----------
  for (const m of MODES) { const b = byId("dmMode" + LABELS[m]); if (b && b.addEventListener) b.addEventListener("click", () => set(m, "click")); }
  const ch = byId("mapChange"); if (ch && ch.addEventListener) ch.addEventListener("click", () => change(!changing));
  const toggle = byId("sceneModeToggle"); if (toggle && toggle.addEventListener) toggle.addEventListener("click", () => fold(!folded()));
  const autoBox = byId("setDmModeAuto");
  if (autoBox) { autoBox.checked = autoOn(); if (autoBox.addEventListener) autoBox.addEventListener("change", () => { write(AUTO_KEY, autoBox.checked ? "1" : "0"); if (!autoBox.checked) auto = null; }); }
  paint();
  if (typeof MapTabMode === "object" && MapTabMode) { const want = mode === "build" ? "build" : "play"; if (MapTabMode.current() !== want) MapTabMode.set(want, true); }
  root.DmModes = Object.freeze({ KEY, AUTO_KEY, FOLD_KEY, MODES, SECTIONS, TABS, stored, current, set, mapModeChanged, fold, folded, reveal, autoOn, render, workspace, clearPrepared, canBuild, building, change });
})(this);
