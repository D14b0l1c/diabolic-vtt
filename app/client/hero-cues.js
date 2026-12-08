// Diabolic VTT - what a player with one or more heroes needs to be told: whose turn it is in every room, which hero is down,
// who may roll a death save, and how the hero chooser is ordered. Also the rule for which monster tokens count as defeated.
// Shared by the browser and the tests; pure, no DOM.
(function (root) {
  const isHero = s => !!s && s.role !== "npc" && s.role !== "monster";
  // the heroes a player answers for: the ones they own, plus the one they chose to play (the honour system lets them pick any)
  const mine = (sheets, name, playingId) => (sheets || []).filter(s => isHero(s) && ((!!name && s.owner === name) || (!!playingId && s.id === playingId)));
  const owned = (sheets, name) => mine(sheets, name, null);
  const roomName = (maps, url, otherwise) => ((maps || []).find(m => m.url === url) || {}).name || otherwise || "another room";

  // whose turn it is in every room that has an initiative order
  function turns(state) {
    const out = [];
    for (const [map, it] of Object.entries((state && state.init) || {})) {
      const act = it && Array.isArray(it.order) ? it.order[it.turn] : null;
      if (!act || !act.tokenId) continue;
      const token = (state.tokens || []).find(t => t.id === act.tokenId);
      out.push({ map, round: it.round, turn: it.turn, tokenId: act.tokenId, sheetId: token ? token.sheetId || null : null });
    }
    return out;
  }
  // the turns that belong to this player's heroes, in any room. key changes with every new turn, so a dismissed cue comes back
  // the next time that hero is up.
  function turnCues(state, name, playingId) {
    const heroes = mine(state && state.sheets, name, playingId), cues = [];
    for (const t of turns(state)) {
      const hero = t.sheetId && heroes.find(h => h.id === t.sheetId);
      if (hero) cues.push({ hero, map: t.map, round: t.round, turn: t.turn, key: [t.map, t.round, t.turn, hero.id].join("|") });
    }
    return cues;
  }
  // The words on a cue. here: the cue is for the hero being played, in the room on screen.
  function cueText(cue, here, room) {
    const h = cue.hero, d = h.death || {};
    if (!here) return `It is ${h.name}'s turn in ${room}.`;
    if (!(h.hp <= 0)) return `Your turn, ${h.name}! Move, then do one thing.`;
    if (d.f >= 3) return `${h.name} has died. Tell the DM: there is nothing to do this turn.`;
    if (d.s >= 3) return `Your turn, but ${h.name} is knocked out (stable). There is nothing to roll.`;
    return `Your turn, but ${h.name} is down. Roll a death save.`;
  }

  // a death save is rolled only by a character at 0 health who is neither stable nor dead
  const canDeathSave = s => !!s && Number.isFinite(s.hp) && s.hp <= 0 && !((s.death || {}).f >= 3) && !((s.death || {}).s >= 3);
  // a token shows as down at 0 health: a sheet's health for a sheet token, the token's own for a monster. Players are not sent a
  // monster's numbers, only a "down" flag.
  const isDown = (t, sheet) => sheet ? Number.isFinite(sheet.hp) && sheet.hp <= 0
    : !!t && (t.down === true || (Number.isFinite(t.hp) && Number.isFinite(t.hpMax) && t.hp <= 0));
  // campaign monster tokens at 0 health in one room: what "Remove defeated monsters" takes away. Never a token with a sheet
  // (hero, NPC, companion), never an NPC token.
  const defeated = (tokens, map) => (tokens || []).filter(t => t.map === map && !t.sheetId && (t.kind === "monster" || t.kind === "villain") && Number.isFinite(t.hp) && t.hp <= 0);

  // the hero chooser: the player's own heroes first, then everybody else's. A hero the DM keeps is not offered.
  function chooser(sheets, name, dmNames) {
    const all = (sheets || []).filter(s => isHero(s) && !(dmNames && dmNames.has(s.owner)));
    return { mine: all.filter(s => s.owner === name), others: all.filter(s => s.owner !== name) };
  }
  // the short status line under a hero's name: room, health, whose it is
  function heroLine(s, maps, name) {
    return [roomName(maps, s.room, "No room yet"), `Health ${s.hp}/${s.hpMax}`, s.owner === name ? "Yours" : s.owner ? `Player: ${s.owner}` : "No player"];
  }

  const api = { isHero, mine, owned, roomName, turns, turnCues, cueText, canDeathSave, isDown, defeated, chooser, heroLine };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HeroCues = api;
})(this);
