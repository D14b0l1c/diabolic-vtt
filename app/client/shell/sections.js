"use strict";
// The five sections on the first screen of the new interface (docs/new-interface.md): Home, Play, Create, Library, Settings.
// The join card, the DM dashboard and the links to the builders are moved whole, with their ids, into the page frame; what
// they do is still done by app.js and dashboard.js. This file only decides what shows in which section. It sends nothing of
// its own but two questions the dashboard asks too (the open game, the saved games), and keeps one
// thing: which game this browser was last the DM's screen of, so that Home's Continue leads its DM straight back in.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.UiSections = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const SECTIONS = Object.freeze([["home", "Home", "Diabolic VTT"], ["play", "Play", "Play"], ["create", "Create", "Create"], ["library", "Library", "Library"], ["settings", "Settings", "Settings"]].map(Object.freeze));
  const ids = SECTIONS.map(s => s[0]);
  // the section an address names (#play), else Home
  const viewOf = hash => { const v = String(hash || "").replace(/^#/, ""); return ids.includes(v) ? v : "home"; };
  // The section the DM dashboard belongs to now: its Start and Join tabs are Play, its Create tab is Create. null: it is shut.
  const dashView = (shut, createShut) => (shut ? null : createShut ? "play" : "create");
  // what Home says about the game that is open on this server; running: the answer of /api/games/running, or null
  function continueLine(running, games = []) {
    if (!running || !running.id) return { text: "No game is open yet.", button: "Play" };
    const g = games.find(x => x.id === running.id), name = (g && g.name) || running.name || "A game";
    if (running.mode === "authoring") return { text: "A campaign is being made: " + (running.title || name) + ".", button: "Go on with it" };
    if (!g && !running.needsCode) return { text: "No game has been started yet.", button: "Play" }; // the server's own first game, never played
    return { text: name + (running.title && running.title !== name ? " (" + running.title + ")" : "") + " is open.", button: "Continue" };
  }
  // Home's Continue goes straight into the open game where this browser is its DM: it holds the game's DM key (the dashboard
  // keeps them, game id -> key), or it was the DM's screen of that game last time (was: the id kept then). The id of that
  // game, else "": then Continue leads to Play, where a player joins.
  function straightIn(running, keys, was) {
    const id = running && running.id;
    if (!id || continueLine(running, [{ id }]).button === "Play") return "";
    return (keys && typeof keys[id] === "string" && keys[id]) || was === id ? id : "";
  }
  // The saved games for Home, the last played first, three at most. One never played comes after those that were.
  // the day of a saved time as this screen's clock has it (the server keeps the time in UTC, which is a day ahead in the evening west of it)
  function localDay(iso) {
    const d = new Date(iso); if (Number.isNaN(d.getTime())) return String(iso || "").slice(0, 10);
    const two = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  }
  function lately(games, n = 3) {
    return (games || []).filter(g => g.mode !== "authoring").sort((a, b) => String(b.lastPlayedAt || "").localeCompare(String(a.lastPlayedAt || ""))).slice(0, n)
      .map(g => ({ id: g.id, name: g.name, note: [(g.campaign && g.campaign.title) || "", g.lastPlayedAt ? "last played " + localDay(g.lastPlayedAt) : "not played yet"].filter(Boolean).join(", ") }));
  }
  // The address that opens this page as a screen that only watches: a player called TV, with no hero. A game that asks for a
  // code gets it from the link.
  function tvLink(pathname, code) {
    const c = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    return pathname + "?join=player&name=TV&screen=tv" + (c ? "&code=" + c : "");
  }
  // true when the open game asks players for a join code and none is typed yet: the TV's link would only be refused
  // Not where everybody signs in (session: the answer of /api/auth/session): a code in the link opens nothing there.
  const signIns = session => !!session && session.mode === "protected";
  const tvWants = (running, code, session) => !signIns(session) && !!(running && running.needsCode) && !tvLink("", code).includes("&code=");
  // What stands at the TV's link where everybody signs in: the TV is a player with a sign-in of its own, and the DM's own
  // browser stays the DM's whatever the link says.
  function tvSignIn(session) {
    if (!signIns(session)) return "";
    const how = "On this server everybody signs in, the TV too. Its DM makes a join code for a player called TV (in the game: Settings, then Sign-ins); on the TV's screen this link asks for that name and code.";
    return session.signedIn && session.role === "dm" ? how + " In this browser, which is signed in as the DM, the link opens the DM's screen: use the TV's own browser, or a private window." : how;
  }
  // What Create offers, in the order of the approved plan: [title, what it is for, the present link that opens it]. Encounters
  // have no page of their own yet; items, spells, classes and races are made in the one Homebrew Builder.
  const CREATE = Object.freeze([["Campaigns", "A whole adventure: make one, bring one in from a file, or change one you have.", "campaigns"],
    ["Maps", "Draw a map or bring in a picture, with walls, doors and light.", "#toMaps"], ["Characters", "Make a hero step by step, or bring in a character sheet.", "#toCharacters"],
    ["Monsters", "Make a monster, or bring in a stat block.", "#toMonsters"], ["Encounters", "For now these are made inside a running game: open the game, then the Map tab.", ""],
    ["Homebrew", "Items, spells, classes, races, feats and more, all in one builder.", "#toHomebrew"]].map(Object.freeze));
  // The buttons of Home, inside the one Diabolic VTT block: [name, a short line, where it leads, the hue of its letter]. Where
  // it leads is a section (#play), "campaigns", or the present link of a builder (#toMaps), which is hidden where that
  // builder is switched off: its button is hidden with it. Settings is not among them: it is the small gear in the corner.
  const TILES = Object.freeze([["Play", "Start a game or join one.", "#play", 350], ["Create", "Make your own adventures.", "#create", 40],
    ["Campaigns", "Whole adventures to play or change.", "campaigns", 275], ["Maps", "Draw rooms with walls, doors and light.", "#toMaps", 150],
    ["Characters", "Make a hero step by step.", "#toCharacters", 205], ["Monsters", "Make a monster or bring one in.", "#toMonsters", 10],
    ["Homebrew", "Items, spells, classes and more.", "#toHomebrew", 300], ["Library", "Everything you have, in one place.", "#library", 25]].map(Object.freeze));
  const isLink = to => /^#to[A-Z]/.test(to); // a builder's own link on the first screen
  // what the quiet line in the corner of Home says; version: the answer of /api/version
  const versionLine = version => (version && version.version ? "Version " + version.version : "");
  // the page of a builder inside the frame: the address of a section from there
  const fromBuilder = id => "./#" + id;
  const LISTS = ".ch-list, #chList, #mlRows", OWN_SEARCH = "#hbSearch";
  // A row of the saved games, from the words the dashboard writes ("name · campaign · open now"): whether it is the open one.
  const gameMark = line => ({ open: /· open now$/.test(String(line || "").trim()) });
  // whether the page before this one was a page of this server: then Back is one step back in the browser's own history
  const cameFromHere = (referrer, origin) => !!origin && String(referrer || "").startsWith(origin + "/");
  const pure = { SECTIONS, CREATE, TILES, versionLine, LISTS, gameMark, fromBuilder, cameFromHere, viewOf, dashView, continueLine, straightIn, lately, localDay, tvLink, tvWants, tvSignIn };
  if (typeof document === "undefined") return Object.freeze(pure);

  // A builder's page (characters, maps, monsters, homebrew): the same frame round it, and Back: one step back to the screen
  // it was opened from (Home or Create), and to Home when it was opened some other way. The page itself is moved whole; its own first line of links and its title are stood for by the frame's.
  function builderPage(doc, Parts) {
    const page = doc.querySelector("body > main"), title = page && page.querySelector("h1");
    if (!page || !title) return null;
    const frame = Parts.pageFrame({ title: title.textContent, current: "create", back: { href: fromBuilder("home"), on: { click: e => { const win = doc.defaultView; if (win && cameFromHere(doc.referrer, win.location.origin) && win.history.length > 1) { e.preventDefault(); win.history.back(); } } } }, sections: SECTIONS.map(([id, label]) => ({ id, label, href: fromBuilder(id) })) });
    page.before(frame.root); page.setAttribute("role", "presentation"); page.classList.add("ui-moved"); frame.main.append(page);
    return { frame, search: listSearch(doc, page, Parts) };
  }
  // One search for the lists of a builder's page. Every builder draws its things as rows of the same kind (li.ch-row, the
  // name and a line about it in .ch-who), in one list or in several. The search hides the rows that do not fit; the builder's
  // script draws its lists again whenever something changes, so the search is put on again each time. A page that has a
  // search of its own (Homebrew) keeps it.
  function listSearch(doc, page, Parts) {
    const lists = [...page.querySelectorAll(LISTS)];
    if (!lists.length || page.querySelector(OWN_SEARCH)) return null;
    const { el } = Parts, count = el("span", { class: "hint", role: "status" });
    const box = el("input", { type: "search", id: "uiListSearch", placeholder: "Search by name", "aria-label": "Search by name", autocomplete: "off", on: { input: () => apply() } });
    const bar = el("div", { class: "ui-row ui-search ui-list-search", role: "search", hidden: true }, box, count);
    (page.querySelector("#chPlaying") || lists[0]).before(bar); // above the first list; the heroes' three lists share it
    function apply() {
      const rows = lists.flatMap(l => [...l.querySelectorAll(":scope > li.ch-row")]), names = rows.map((r, i) => ({ i, name: (r.querySelector(".ch-who") || r).textContent }));
      const fit = new Set(Parts.matching(names, box.value, {}).map(n => n.i));
      rows.forEach((r, i) => r.classList.toggle("ui-out", !fit.has(i)));
      bar.hidden = rows.length < 2 && !box.value; // one thing needs no search
      count.textContent = !box.value.trim() ? "" : fit.size ? fit.size + " of " + rows.length : "Nothing fits. Try fewer words.";
    }
    const seen = new doc.defaultView.MutationObserver(apply);
    for (const l of lists) seen.observe(l, { childList: true });
    apply();
    return { apply, bar };
  }
  function start(doc, win, Parts) {
    const join = doc.querySelector("#join"), card = join && join.querySelector(".card"), dash = doc.querySelector("#dashboard");
    if (!Parts) return null;
    if (!join || !card || !dash) return builderPage(doc, Parts);
    const { el, button } = Parts, $ = s => doc.querySelector(s);
    const frame = Parts.pageFrame({ title: "Diabolic VTT", current: "home", sections: SECTIONS.map(([id, label]) => ({ id, label, href: "#" + id })) });
    const heading = frame.root.querySelector("h1"), links = [...frame.root.querySelectorAll(".ui-sections a")];
    // Back, at the top left of every screen but Home: one step back (an open dashboard is shut first, then Home)
    const back = el("a", { class: "ui-back", id: "uiBack", href: "#home", text: "Back", hidden: true });
    heading.before(back);
    const createPanel = dash.querySelector("[data-dash-panel=create]"), tab = k => dash.querySelector(`[data-dash=${k}]`), dmButton = join.querySelector("[data-role=dm]");
    let view = "home", wantCreate = false;

    // ----- Home -----
    const cont = el("p", { id: "uiContinueLine" }), contGo = button("Continue", () => goOn(), { class: "go", id: "uiContinue" });
    // shown only when there is a game to go back to: with none, the Play button among the others is the way in
    const contBox = el("div", { id: "uiContinueBox", hidden: true }, el("h2", { text: "Continue" }), el("div", { class: "ui-row" }, cont, contGo));
    const latelyList = el("ul", { class: "ui-items", id: "uiLately", "aria-label": "Games played lately" }), latelyBox = el("div", { hidden: true }, el("h2", { text: "Played lately" }), latelyList);
    const versionSays = el("p", { id: "uiVersion", class: "hint ui-version" });
    const home = el("section", { class: "ui-part ui-home", "data-ui-view": "home" }, contBox, latelyBox, versionSays);
    // Home's buttons: one for each thing to do, all of one size, inside the card with the banner. A builder's button takes
    // the address of that builder's own link and is hidden while the link is (the builder is switched off on this server).
    const tiles = TILES.map(([name, line, to, hue]) => {
      const a = el("a", { class: "ui-tile", href: isLink(to) ? "#create" : to === "campaigns" ? "#create" : to, "data-to": to },
        el("img", { src: "/letter/" + name[0] + "-" + hue + ".svg", alt: "", width: "40", height: "40" }), el("span", {}, el("b", { text: name }), el("small", { text: line })));
      return a;
    });
    const tileBox = el("nav", { id: "uiTiles", class: "ui-tiles", "aria-label": "What you can do here" }, tiles);
    const gear = el("a", { id: "uiGear", class: "ui-gear", href: "#settings", title: "Settings", "aria-label": "Settings", text: "\u2699" });
    // ----- Play -----
    const tv = el("a", { id: "uiTv", href: tvLink(win.location.pathname, ""), target: "_blank", rel: "noopener", text: "Open the game on this screen as a TV" });
    // a game with a join code: the TV is a player's screen, so the code is asked for right here and goes into the link
    const tvCode = el("input", { id: "uiTvCode", maxlength: "8", autocomplete: "off", autocapitalize: "characters", placeholder: "Join code" });
    const tvNote = el("p", { id: "uiTvNote", class: "hint", role: "status" });
    const tvWay = el("p", { id: "uiTvSignIn", class: "hint", hidden: true });
    const tvAsk = el("p", { id: "uiTvAsk", hidden: true }, el("label", { for: "uiTvCode", text: "This game has a join code. Type it here for the TV: " }), tvCode);
    const kept = () => { try { return win.sessionStorage.getItem("dvtt-join-code") || ""; } catch (e) { return ""; } }; // what this tab joined with
    const typed = () => tvCode.value || (($("#joinCode") || {}).value || "") || kept();
    tv.addEventListener("click", e => {
      if (!tvWants(openGame, typed(), signedAs)) { tvNote.textContent = ""; return; }
      e.preventDefault(); tvNote.textContent = "Type the game's join code first. Its DM sees it at the top of the game's menu, and under More beside the game in Your games."; tvCode.focus();
    });
    // the open game's backups, one press away on its DM's screen: the game opens at its Settings tab with the backups in view
    const backupsLine = el("p", { id: "uiBackupsLine", hidden: true }, button("Back up or restore the open game", () => goOn({ tab: "settings", show: "#gameBackups" }), { id: "uiBackups" }));
    const play = el("section", { class: "ui-part", "data-ui-view": "play" }, el("h2", { text: "A screen that only watches" }),
      el("p", { class: "hint", text: "For a TV or a second screen at the table: it shows the map and the story, and has no hero. It opens in a new tab." }), tvAsk, tvWay, el("p", {}, tv), tvNote,
      el("h2", { text: "Players and backups" }), el("p", { class: "hint", id: "uiInGame", text: "Who is in a game is shown in the game itself: Menu, then Characters. A game's backups (back up now, restore, save as a file) are kept with the game, for its DM: Menu, then Settings. On the screen of the open game's DM a button here leads straight to them." }), backupsLine);
    // ----- Create -----
    // the campaigns' own page, beside a running game, where the server has it (it says so with the open game)
    const campaignPage = el("p", { id: "uiCampaignPage", hidden: true }, el("a", { href: "/campaign.html", text: "Make or change a campaign on its own page" }), el("span", { class: "hint", text: " The open game goes on meanwhile." }));
    const campaigns = button("Open campaigns", () => { if (dash.hidden) { wantCreate = true; dmButton.click(); } else tab("create").click(); }, { id: "uiCampaigns", class: "go" });
    const off = () => el("p", { class: "hint ui-off", text: "Not switched on on this server." });
    const entry = (title, line, thing, more) => el("div", { class: "ui-entry" }, el("h2", { text: title }), el("p", { class: "hint", text: line }), thing, more);
    const create = el("section", { class: "ui-part", "data-ui-view": "create" }, el("div", { id: "uiCreateWays", class: "ui-entries" }, CREATE.map(([title, line, what]) =>
      what === "campaigns" ? entry(title, line, el("p", {}, campaigns), campaignPage) : what ? entry(title, line, $(what), off()) : entry(title, line))));
    // ----- Library and Settings: filled by shell/library.js and shell/about.js, each read when it is shown -----
    const library = el("section", { class: "ui-part", "data-ui-view": "library" }), settings = el("section", { class: "ui-part", "data-ui-view": "settings" });
    const filled = {
      library: win.UiLibrary ? win.UiLibrary.mount(library, doc, win, Parts, () => { go("create", true); campaigns.click(); }) : null,
      settings: win.UiAbout ? win.UiAbout.mount(settings, doc, win, Parts) : null
    };
    const parts = [home, play, create, library, settings];

    frame.main.append(card, play, create, library, settings);
    // Home is one block: in the card, under the banner, its buttons and what goes on; the gear in its corner. The join strip
    // (name, Join as Player, Join as DM) stays in the card and shows in Play
    dash.before(tileBox, home); card.prepend(gear);
    join.append(frame.root);
    // a builder's button follows that builder's own link: its address, and whether it is there at all
    const follow = () => { for (const a of tiles) { const to = a.dataset.to; if (!isLink(to)) continue; const p = $(to), link = p && p.querySelector("a"); a.hidden = !p || p.hidden || !link; if (link) a.setAttribute("href", link.getAttribute("href")); } };
    for (const a of tiles) { const p = isLink(a.dataset.to) && $(a.dataset.to); if (p) new win.MutationObserver(follow).observe(p, { attributes: true, attributeFilter: ["hidden"] }); }
    follow();
    // headings for the two halves of the dashboard that Play shows together
    for (const [k, words] of [["start", "Start a game"], ["join", "Your games"]]) dash.querySelector(`[data-dash-panel=${k}]`).prepend(el("h3", { class: "ui-added", text: words }));

    function paint() {
      join.dataset.uiView = view;
      for (const p of parts) p.hidden = p.dataset.uiView !== view;
      // the card: Home's block, and the join strip in Play; in Create only while the dashboard is open, for its Create part
      card.hidden = !(view === "home" || view === "play" || (view === "create" && !dash.hidden));
      create.querySelector("#uiCreateWays").hidden = !dash.hidden; // its links stay one press away: Back closes the dashboard
      for (const a of links) { if (a.getAttribute("href") === "#" + view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
      heading.textContent = SECTIONS.find(s => s[0] === view)[2];
      back.hidden = view === "home";
      tv.href = tvLink(win.location.pathname, typed());
    }
    // by: true when a person chose the section; the dashboard's tab then follows it
    function go(to, by) {
      const next = ids.includes(to) ? to : "home", was = view;
      // Home has the join card as it is on arriving: an open dashboard is shut, as its Back does
      if (by && next === "home" && !dash.hidden) $("#dashBack").click();
      // a person who goes to another section leaves the player's choice (Start a campaign, Join a game) behind: it is put away
      if (by && next !== view && typeof Play === "object" && Play && Play.close) Play.close();
      if (by) { wantCreate = false; if (!dash.hidden && next === "create" && createPanel.hidden) tab("create").click(); else if (!dash.hidden && next === "play" && !createPanel.hidden) tab("start").click(); }
      view = next; paint();
      if (filled[view]) filled[view].show();
      // a step a person took is a step the browser's Back takes back
      if (win.location.hash !== "#" + view && (view !== "home" || win.location.hash)) win.history[by && was !== view ? "pushState" : "replaceState"](null, "", "#" + view);
    }
    // the dashboard opened, shut or changed its tab: the section follows it
    new win.MutationObserver(() => {
      if (!dash.hidden && wantCreate) { wantCreate = false; if (createPanel.hidden) return tab("create").click(); }
      const want = dashView(dash.hidden, createPanel.hidden);
      if (want && want !== view && ["home", "play", "create"].includes(view)) return go(want);
      paint();
    }).observe(dash, { attributes: true, attributeFilter: ["hidden"], subtree: true });
    // The saved games: two of the same campaign read alike, so the open one is marked and each shows its join code, which the
    // dashboard keeps under More. The dashboard writes the list anew whenever something changes; the marks are put on again.
    const gamesList = $("#dashGames");
    function markGames() {
      for (const li of gamesList.querySelectorAll(":scope > li")) {
        const line = li.querySelector(":scope > span"), code = li.querySelector(".dash-more b.code");
        if (!line || li.querySelector(":scope > .ui-added")) continue;
        li.classList.toggle("ui-open", gameMark(line.textContent).open);
        if (code) line.after(el("small", { class: "ui-added ui-code" }, "Code ", el("b", { class: "code", text: code.textContent })));
      }
    }
    if (gamesList) { new win.MutationObserver(markGames).observe(gamesList, { childList: true }); markGames(); }
    for (const a of links) a.addEventListener("click", e => { e.preventDefault(); go(a.getAttribute("href").slice(1), true); frame.main.focus(); });
    for (const a of frame.main.querySelectorAll(".ui-part a[href^='#']")) a.addEventListener("click", e => { e.preventDefault(); go(a.getAttribute("href").slice(1), true); });
    // Home's buttons and the gear: a section opens in place, Campaigns opens the campaigns of Create, a builder's page is a link
    for (const a of [...tiles, gear]) a.addEventListener("click", e => {
      const to = a.dataset.to || a.getAttribute("href");
      if (to === "campaigns") { e.preventDefault(); go("create", true); campaigns.click(); frame.main.focus(); }
      else if (to.startsWith("#") && !isLink(to)) { e.preventDefault(); go(to.slice(1), true); toName() || frame.main.focus(); }
    });
    // Play is where a name is typed: the box has the keyboard as soon as Play is open, where it is shown
    const toName = () => { const box = $("#name"); if (view !== "play" || !box || !dash.hidden || box.hidden) return false; box.focus(); return true; };
    // one step back: out of the dashboard where it was opened inside a section, else to Home
    const stepBack = () => { if (view === "home") return false; if (!dash.hidden && $("#dashBack")) { $("#dashBack").click(); if (view !== "home") { go(view); return true; } } go("home", true); frame.main.focus(); return true; };
    back.addEventListener("click", e => { e.preventDefault(); stepBack(); });
    doc.addEventListener("keydown", e => {
      if (e.key !== "Escape" || e.defaultPrevented || join.hidden || win.getComputedStyle(join).display === "none" || doc.querySelector("dialog[open]")) return;
      const at = e.target, typing = at && at.matches && at.matches("input, textarea, select, [contenteditable]");
      if (!typing && stepBack()) e.preventDefault();
    });
    win.addEventListener("hashchange", () => { if (viewOf(win.location.hash) !== view) go(viewOf(win.location.hash), true); });
    const code = $("#joinCode"); if (code) code.addEventListener("input", paint);
    tvCode.addEventListener("input", () => { tvNote.textContent = ""; paint(); });

    // Continue on Home. The DM of the open game goes straight in, by the dashboard's own Continue beside that game, which is
    // pressed for them as soon as the dashboard has listed it. Anybody else comes to Play.
    let openGame = null, signedAs = null;
    const DM_OF = "dvtt-ui-dm"; // the game this browser was last the DM's screen of
    new win.MutationObserver(() => {
      const now = doc.body.classList.contains("dm") && win.Dashboard && win.Dashboard.running && win.Dashboard.running();
      if (now && now.id) try { win.localStorage.setItem(DM_OF, now.id); } catch {}
    }).observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    const mineId = () => {
      let keys = null; try { keys = JSON.parse(win.localStorage.getItem("dvtt-game-keys") || "{}"); } catch {}
      let was = ""; try { was = win.localStorage.getItem(DM_OF) || ""; } catch {}
      return straightIn(openGame, keys, was);
    };
    function goOn(at) {
      if (at && win.UiTable && win.UiTable.open) win.UiTable.open(at.tab, at.show);
      let keys = null; try { keys = JSON.parse(win.localStorage.getItem("dvtt-game-keys") || "{}"); } catch {}
      let was = ""; try { was = win.localStorage.getItem(DM_OF) || ""; } catch {}
      const id = straightIn(openGame, keys, was), mine = () => [...gamesList.querySelectorAll("[data-resume]")].find(b => b.dataset.resume === id);
      go("play", true);
      if (!id || !gamesList) return;
      if (!dash.hidden && mine()) return mine().click();
      const seen = new win.MutationObserver(() => { const b = mine(); if (b) { done(); b.click(); } }), done = () => { seen.disconnect(); win.clearTimeout(late); };
      const late = win.setTimeout(done, 8000); // not listed: the dashboard stays open, with its own words
      seen.observe(gamesList, { childList: true });
      if (dash.hidden) dmButton.click();
    }
    // what Home knows: the open game (anybody may ask), and the saved games where the server tells this browser
    async function fill() {
      const ask = async (url, headers) => { try { const r = await win.fetch(url, { headers }); return r.ok ? await r.json() : null; } catch { return null; } };
      const h = {}; try { const pass = win.sessionStorage.getItem("dvtt-dm-key"); if (pass) h["x-dm-key"] = pass; } catch {}
      const [running, list, session, version] = await Promise.all([ask("/api/games/running"), ask("/api/games", h), ask("/api/auth/session"), ask("/api/version")]), games = (list && list.games) || [];
      versionSays.textContent = versionLine(version); versionSays.hidden = !versionSays.textContent;
      signedAs = session; tvWay.textContent = tvSignIn(session); tvWay.hidden = !tvWay.textContent;
      openGame = running; const line = continueLine(running, games); contBox.hidden = line.button === "Play"; cont.textContent = line.text; if (!contBox.hidden) contGo.textContent = line.button; backupsLine.hidden = !mineId(); tvAsk.hidden = signIns(session) || !(running && running.needsCode); campaignPage.hidden = !(running && running.campaignPage);
      const some = lately(games);
      latelyList.replaceChildren(...some.map(g => el("li", {}, el("span", { class: "ui-name", text: g.name }), el("span", { class: "hint ui-note", text: g.note }))));
      latelyBox.hidden = !some.length;
    }
    // a link that carries a join code, and a tab that joined with one, come straight to Play: the name and Join are one step
    const joining = win.location.search.includes("code=") || !!kept();
    go(joining && !win.location.hash ? "play" : viewOf(win.location.hash));
    fill();
    // shown: the frame calls it once the page is to be seen (a box that is not seen cannot take the keyboard)
    return { go, fill, shown: () => joining && toName(), get view() { return view; } };
  }
  return Object.freeze({ ...pure, start });
});
