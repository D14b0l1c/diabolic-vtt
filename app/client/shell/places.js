"use strict";
// Where every present panel goes in the new interface (docs/new-interface.md). The one table for it: the frame reads it, and
// tests/new-interface.test.js fails when a panel or a control of index.html, or a script that draws controls, is not in it.
// A panel moves whole, so what is inside a listed panel needs no row; a part that goes somewhere else has a row of its own.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.UiPlaces = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  // the places of the approved navigation, each with the words for it
  const PLACES = Object.freeze({
    "join": "Join screen", "home": "Home",
    "play.start": "Play: start a game", "play.games": "Play: your games", "play.backups": "Play: a game's backups",
    "create": "Create", "create.campaigns": "Create: Campaigns", "create.maps": "Create: Maps", "create.characters": "Create: Characters",
    "create.monsters": "Create: Monsters", "create.encounters": "Create: Encounters", "create.homebrew": "Create: Homebrew",
    "library.rules": "Library: Rules", "library.homebrew": "Library: Homebrew and packages",
    "settings.screen": "Settings: this screen", "settings.people": "Settings: people and access", "settings.server": "Settings: server",
    "table.map": "Table: the map", "table.top": "Table: top bar", "table.menu": "Table: game menu", "table.strip": "Table: turn strip",
    "table.tools": "Table: left tools", "table.actions": "Table: action bar", "table.card": "Table: card on the thing",
    "table.notice": "Table: notice", "table.window": "Table: window",
    "panel": "Table: the panel itself", "panel.scene": "Panel: Scene", "panel.party": "Panel: Party", "panel.fight": "Panel: Fight",
    "panel.map": "Panel: Map", "panel.build": "Panel: Build mode", "panel.journal": "Panel: Journal", "panel.chat": "Panel: Chat",
  });
  // [who, place, what]. who: "dm", "player" (also the player of a game without a DM) or "both".
  const ROWS = Object.freeze([
    // the first screen
    ["both", "join", "#title #name #joinCode #secret[type=password] [data-role=player] [data-role=dm] #joinHint #joinMsg #dashBack #dashKey #dashMsg #dashTrusted"],
    ["both", "play.start", "#playChoice #dashNone #dashNew [data-dash=start]"],
    ["both", "play.games", "#dashRunning #dashGames #dashGameId #dashJoin [data-dash=join]"],
    ["both", "create.campaigns", "#dashCreateTab #flowMake #flowBring #flowPick #creatorPanel"],
    ["both", "create", "#toCharacters #toMonsters #toHomebrew #toMaps"],
    // the bars round the map
    ["both", "table.map", "#board #mapNone #mapError #toastAnnounce #roomJump"],
    ["both", "table.notice", "#toast #heroPreviewBanner #fightBanner #pausedBanner"],
    ["dm", "table.notice", "#storageNotice #guideBack"],
    ["both", "table.strip", "#turn #initBar"],
    ["dm", "table.top", "#dmMode #mapMode #heroPreview"],
    ["player", "table.top", "#whereNow #nextCard"],
    ["both", "table.top", "#findBtn #lookupBox #clock #sessionStatus #tabAnnounce"],
    ["dm", "table.tools", "#rulerBtn #diceBtn #dmDiceGuide #mapPinTools #sketchTools #areaTools #palette #upload"],
    ["player", "table.actions", "#rulerBtn #diceBtn #palettePlayer #uploadPlayer #sheetBtn #fightCard #fightAsk #fightPick #turnHelp #myHero #playerCombat #encounterRequests #playAs #charPick #heroAsk"],
    ["dm", "table.actions", "#monsterGo"],
    ["dm", "panel.party", "#sheetBtn"],
    ["dm", "panel.fight", "#fightAsk #fightCard"],
    ["both", "table.card", "#selInfo #tokCard #pinCard #npcCard #menu #exitCard #doorTries #mapEditorLightChoice #mpanel"],
    ["dm", "table.card", "#mapCard"],
    ["both", "table.window", "#reader #levelDialog #addDialog #audience #villageDialog #sheet #printableSheet"],
    ["both", "table.menu", "#gtitle #me #leave #tabKeysHelp"],
    ["dm", "table.menu", "#pauseGame #gameCode #openCreator #saveLibrary #games [data-scaling=settings] [data-improv-dm=settings]"],
    ["both", "panel", "#menuShow #menuHide #drawerBtn [data-tab=party] [data-tab=map] [data-tab=tokens] [data-tab=combat] [data-tab=chat]"],
    ["dm", "panel", "#sceneShow #sceneHide #sceneModeDivider"],
    // the DM's Scene panel
    ["dm", "panel.scene", "#sceneRoomLine #roomReminder #dmGuide #dmStart #tracker #roomItems #heldShow #givenList #roomBox #referenceBox #libraryBox #areaEventsBox #partyNotesFold #storySteps #thisRoomNotes .rm-switch"],
    ["both", "panel.scene", "#roomName"],
    ["dm", "panel.party", "#lairGroups #partyBox"],
    ["dm", "panel.map", "#villageTravel"],
    ["dm", "panel.fight", "#lairCombatGuide #monsterCombat #encounterControls"],
    // the menu: Characters or My hero
    ["player", "panel.journal", "#tellBox #tellCard #playerCampaign #playerJournal #playerLibrary #playerGiven #playerHandouts #playerGuide #howTo"],
    ["player", "panel.party", "#playerParty"],
    ["both", "panel.party", "#newChar #online"],
    ["dm", "panel.party", "#charFilter #buildChar #loadHero #charList #charFilterEmpty [data-kind=hero] #openPlayerGroups #partyInfo #restAll #restOffer #levelUp #milestoneAuto"],
    ["dm", "panel.scene", "[data-kind=monster]"],
    ["both", "panel.map", "#regionMapBox"],
    ["dm", "play.backups", "#gameBackups"],
    ["dm", "library.homebrew", "#workshop"],
    ["dm", "settings.people", "#signIns"],
    ["dm", "settings.server", "#localAi"],
    ["both", "library.rules", "#booksBox"],
    ["both", "library.homebrew", "#homebrewShelf"],
    // Map
    ["dm", "panel.map", "#maps #allHere #exitRow #finaleToggle #mapVisionStatus #mapVisionSwitch #mapVisionCheck #exitSealControls #roomLightPanel #mapForgetRow"],
    ["dm", "panel.build", "#mapChangeRow #mapMaterials #mapManage #gridRowSquares #gridRowLines #gridAlignment #formRegionTools #mapEditor #mapSetups [data-improv-dm=things]"],
    ["dm", "create.maps", "#mapDraw #mapUploadBox"],
    ["dm", "create.encounters", "#mapEncounter [data-scaling=encounter]"],
    // Combat and Chat
    ["dm", "panel.fight", "#initAsk #initRoll #removeDefeated #autoFight #monsterHp #combatTurns #combatEffects [data-scene=monsterCombat] [data-scene=encounterControls] [data-scene=encounterHPBox]"],
    ["both", "panel.chat", ".qty .dice #log #newGroup #chan #say"],
    ["both", "settings.screen", "#settingsBox"],
  ].map(([who, place, what]) => Object.freeze({ who, place, what: Object.freeze(what.split(" ")) })));
  // What only holds panels today and is replaced by the new frame. A panel or control straight inside one needs a row.
  const FRAMES = Object.freeze(["#join", "#dashboard", "#app", "#scene", "#stageCol", "#dock", "#stage", "#sidePanel", "#tabs",
    "[data-dash-panel=start]", "[data-dash-panel=join]", "[data-dash-panel=create]",
    ".tab[data-tab=party]", ".tab[data-tab=map]", ".tab[data-tab=chat]", ".tab[data-tab=tokens]", ".tab[data-tab=combat]"]);
  // The pages of their own, and the scripts that draw controls, each with the place most of its controls go to. What a script
  // draws inside a panel of ROWS goes with that panel; a window it opens over the page comes here.
  const PAGES = Object.freeze({ "characters.html": "create.characters", "maps.html": "create.maps", "monsters.html": "create.monsters", "campaign.html": "create.campaigns",
    "homebrew.html": "create.homebrew", "send-homebrew.html": "create.homebrew", "api-docs.html": "settings.server" });
  const SCRIPTS = Object.freeze(Object.fromEntries([
    ["play.games", "dashboard"], ["play.backups", "game-backups"],
    ["create", "add-to import-gaps"], ["create.campaigns", "campaign-flow creator campaign-page campaign-board"],
    ["create.maps", "map-builder map-import maps region-builder"],
    ["create.characters", "builder builder-core builder-equipment builder-spells characters hero-file-card hero-shelf saved-heroes"],
    ["create.monsters", "monster-builder monster-library"], ["create.encounters", "scaling-form scaling-panel"],
    ["create.homebrew", "homebrew-draft homebrew-page own-content send-homebrew"],
    ["library.homebrew", "homebrew-list workshop"], ["settings.people", "sign-ins"], ["settings.server", "api-docs local-ai"],
    ["table.top", "lookup"], ["table.strip", "initiative"], ["table.tools", "dm-dice"],
    ["table.actions", "fight hero-editor heal-ask improvised lore-boosts player sheet spell-buttons standard-sheet turn-helper"],
    ["table.card", "active-effects app creature-profile-view interact map-cards monsters token-quick-actions"],
    ["table.window", "homebrew-pictures level-up tokenmaker"],
    ["panel.scene", "area-events-panel campaign-ledger-panel counterplay-panel dm-guide library-panel notes story"],
    ["panel.party", "lair-groups party-ledger"], ["panel.fight", "combat-tab encounter-controls lair-combat-guide monster-combat"],
    ["panel.map", "map-exits region-map room-light-controls village-travel"], ["panel.build", "creature-forms map-editor map-setups"],
    ["panel.journal", "given handouts player-campaign player-guide player-journal"],
  ].flatMap(([place, names]) => names.split(" ").map(n => [n + ".js", place]))));
  return Object.freeze({ PLACES, ROWS, FRAMES, PAGES, SCRIPTS });
});
