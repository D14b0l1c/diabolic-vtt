"use strict";
// The actions that leave nothing for good: where a token stands, whose turn it is, what is shown, a line of chat. While a server plays
// from the database it keeps what was answered to these for a day only (storage/sqlite/play.js, COMMAND_HOURS). What was answered to any
// other action (rewards, things taken, rests, spells, levels), and to one that is new and not named here, is kept as long as the game.
const PASSING = new Set(("chat roll playing fightCard fightAim npcCard playerDoorMarkers thingLook move map place room pause turnMark carryLight tokenFly tokenLevel " +
  "fightSeen storyRead goalShow itemShow showContent concentrationShow areaEventReadAloud playerDoor playerLight lairGroupOpen monsterTrack " +
  "grid gridStyle drawingAdd drawingMove drawingUpdate drawingRemove drawingsClear pinAdd pinMove pinUpdate pinRead " +
  "initAdd initAsk initDash initDone initFill initMine initMovementRemaining initNext initPrev initRemove initRoll initSet " +
  "autoFight autoStory autoTravel encounterRequest encounterCancel exitAnswer joinAnswer").split(" "));
module.exports = { PASSING };
