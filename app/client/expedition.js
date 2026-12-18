// Diabolic VTT - the expedition round in words and steps: how a round is numbered, which group a hero is in and which door it
// rolled, when a door is done for the round, and the DM's "After the fight" checklist.
// Shared by the browser, the server and the tests; pure, no DOM.
(function (root) {
  const isHero = s => !!s && s.role !== "npc" && s.role !== "monster";
  const ROUNDS = 10;
  // The one convention for round numbers. The clock counts the rounds that are over (0 at 7:00 PM, one more each time it strikes);
  // what is shown and announced is the round being played, which is the next one: "Expedition round 3 of 10" after two strikes.
  const roundNow = done => Math.min(ROUNDS, Math.max(0, Number(done) || 0) + 1);
  const roundLabel = done => (Number(done) || 0) >= ROUNDS ? `All ${ROUNDS} expedition rounds are played` : `Expedition round ${roundNow(done)} of ${ROUNDS}`;
  // The mansion's time: 7:00 PM plus 30 minutes for each round that is over, up to midnight. After the Fifth Toll the dawn
  // countdown moves it on, 30 minutes for each final round completed, to 6:00 AM at dawn. The DM's campaign keeps the
  // completed final rounds as finale.dawn (a number), a player's view as finale.dawn.done.
  const DAWN = 12;
  function clockTime(campaign) {
    const c = campaign || {}, f = c.finale, d = f && f.dawn;
    const after = f && f.types ? Math.min(DAWN, Math.max(0, Number(d && typeof d === "object" ? d.done : d) || 0)) : 0;
    const min = 19 * 60 + 30 * Math.min(ROUNDS, Math.max(0, Number(c.round) || 0)) + 30 * after, h = Math.floor(min / 60) % 24;
    return `${((h + 11) % 12) + 1}:${String(min % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
  }

  // ----- groups -----
  // The group a hero is in. After the Devil's Die was rolled this round: the group it rolled in, its door and the lair's name.
  // Before: the stored group number and who shares it. null when the game has told this screen nothing about groups.
  function heroGroup(state, heroId) {
    const st = state || {}, heroes = (st.sheets || []).filter(isHero), names = ids => ids.filter(id => id !== heroId).map(id => (heroes.find(s => s.id === id) || {}).name).filter(Boolean);
    const g = ((st.expedition && st.expedition.groups) || []).find(g => (g.heroes || []).includes(heroId));
    // matching doors: the other groups that rolled the same door go in together with this one
    const same = g && g.door != null ? st.expedition.groups.filter(x => x !== g && x.door === g.door).map(x => ({ n: x.g, heroes: names(x.heroes || []) })) : [];
    if (g) return { n: g.g, mates: names(g.heroes), rolled: true, door: g.door, lair: g.lair || null, together: same };
    if (!st.teams) return null;
    const n = st.teams[heroId] || 1;
    return { n, mates: names(heroes.filter(s => (st.teams[s.id] || 1) === n).map(s => s.id)), rolled: false };
  }
  // "on their own" only when nobody goes through the door with this hero: no group mate and no other group at the same door
  const withMates = g => (g.mates.length ? ` with ${g.mates.join(", ")}` : (g.together || []).length ? "" : " (on their own)");
  const sameDoor = g => ((g.together || []).length ? " · entering together with " + g.together.map(x => `Group ${x.n}${x.heroes.length ? ` (${x.heroes.join(", ")})` : ""}`).join(" and ") : "");
  // "Group 2 with Hero C → Door 9: Haunted Doll House" · "Group 2 with Hero C · waiting for the Devil's Die" ·
  // "Group 2 → Door 9: Haunted Doll House · entering together with Group 1 (Hero C)". Once every round is played nothing is waited for.
  // opts.die === false: the campaign has no Devil's Die (campaign.json), so no roll is waited for.
  function groupLine(state, heroId, opts) {
    const g = heroGroup(state, heroId); if (!g) return "";
    const over = (Number(state && state.campaign && state.campaign.round) || 0) >= ROUNDS;
    return `Group ${g.n}${withMates(g)}` + (g.rolled ? ` → Door ${g.door}${g.lair ? ": " + g.lair : ""}${sameDoor(g)}` : over || (opts && opts.die === false) ? "" : " · waiting for the Devil's Die");
  }
  // the short form for a list of heroes: "Group 2 → Door 9" · "Group 2"
  function groupShort(state, heroId) {
    const g = heroGroup(state, heroId); if (!g) return "";
    return `Group ${g.n}` + (g.rolled ? ` → Door ${g.door}` : "");
  }
  // "Who goes together?": every hero with its player and group number, its companions listed under it. A companion has no
  // group of its own and is never a member: it goes where its hero goes.
  function teamRows(sheets, teams) {
    const all = sheets || [];
    return all.filter(isHero).map(h => ({ id: h.id, name: h.name, owner: h.owner || "", group: (teams || {})[h.id] || 1,
      companions: all.filter(c => c.role === "npc" && c.companionOf === h.id).map(c => c.name) }));
  }
  const groupCount = (sheets, teams) => new Set(teamRows(sheets, teams).map(r => r.group)).size;

  // ----- step 3 of the expedition: one door -----
  // ids: the heroes who rolled this door. inside: they are all in its lair. back: they went in and have all left again, so the
  // door is done for this round (the server keeps sent/back on the door).
  function doorState(door, sheets, viewing) {
    const heroes = (sheets || []).filter(isHero), ids = (door.groups || []).flatMap(g => g.heroes || []);
    const inside = ids.length > 0 && ids.every(id => (heroes.find(s => s.id === id) || {}).room === door.map);
    return { ids, inside, here: door.map === viewing, back: !!door.back && !inside, sent: !!door.sent };
  }

  // ----- after the fight -----
  // For every lair fought in this round (state.fought, or a tracker still running): is the fight over, how many defeated monsters
  // are still on the map, is its Essence ticked, are its heroes back, and what counts as winning there (victory, from the lair note). "here" marks the lair on screen. ready: nobody is in a lair,
  // no fight is running and every door of this round's Devil's Die is done, so the clock can strike (waiting names what is
  // still open). null when no lair was fought in.
  // Who is still busy this round, by name: every lair with heroes in it, every lair whose fight is still running, and every door
  // of this round's Devil's Die whose group has not been in and back yet. Empty: the clock can strike. The one check behind the
  // checklist's "next round" step and the Campaign tracker's "Next round (clock strikes)".
  function stillBusy(state, catalog) {
    const st = state || {}, maps = (catalog && catalog.maps) || [], monsters = (catalog && catalog.monsters) || [];
    const lairMaps = maps.filter(m => monsters.some(x => !x.villain && x.lair && x.lair === m.note)), heroes = (st.sheets || []).filter(isHero);
    const out = lairMaps.filter(m => heroes.some(s => s.room === m.url)).map(m => m.name);
    const fighting = lairMaps.filter(m => (st.init || {})[m.url]).map(m => m.name);
    const doors = ((st.expedition && st.expedition.dest) || []).filter(d => (d.groups || []).some(g => (g.heroes || []).length) && !d.back)
      .map(d => d.lair || "Door " + d.n).filter(n => !out.includes(n) && !fighting.includes(n)).map(n => n + " (not done yet)");
    return [...new Set([...out, ...fighting, ...doors])];
  }
  function afterFight(state, catalog, viewing) {
    const st = state || {}, maps = (catalog && catalog.maps) || [], monsters = (catalog && catalog.monsters) || [];
    const monsterOf = m => monsters.find(x => !x.villain && x.lair && x.lair === m.note), heroes = (st.sheets || []).filter(isHero);
    const hall = maps.find(m => !monsterOf(m)) || null, have = (st.campaign && st.campaign.essences) || [];
    const lairs = maps.filter(m => monsterOf(m) && ((st.fought || {})[m.url] || (st.init || {})[m.url])).map(m => {
      const mon = monsterOf(m), inside = heroes.filter(s => s.room === m.url);
      return { map: m.url, name: m.name, monster: mon.name, essence: mon.essence || null, victory: mon.victory || null, here: m.url === viewing,
        fightOver: !(st.init || {})[m.url],
        defeated: (st.tokens || []).filter(t => t.map === m.url && !t.sheetId && (t.kind === "monster" || t.kind === "villain") && Number.isFinite(t.hp) && t.hp <= 0).length,
        essenceDone: !!mon.essence && have.includes(mon.essence),
        heroes: inside.map(s => ({ id: s.id, name: s.name })), back: !inside.length };
    });
    if (!lairs.length) return null;
    const round = Number(st.campaign && st.campaign.round) || 0, waiting = stillBusy(st, catalog);
    return { hall: hall ? { url: hall.url, name: hall.name } : null, lairs, here: lairs.find(l => l.here) || null, waiting, ready: !waiting.length && round < ROUNDS };
  }

  const api = { ROUNDS, roundNow, roundLabel, clockTime, heroGroup, groupLine, groupShort, teamRows, groupCount, doorState, stillBusy, afterFight };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Expedition = api;
})(this);
