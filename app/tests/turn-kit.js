// Players who end their heroes' turns as soon as they come up, for tests of what a fight does round after round. While a
// DM's screen is connected the table passes no turn for a hero whose player is at a screen: the player ends it. Not a test file.
"use strict";
// players: [{ screen, id }], a player's connected screen (darkness-kit's) and the id of the hero it plays. Stops with the test.
function endsTurns(t, base, map, players) {
  const done = new Map();
  const timer = setInterval(() => {
    for (const { screen, id } of players) {
      let s; try { s = screen.state(); } catch { continue; }
      const it = (s.init || {})[map], o = it && !it.waiting && it.order[it.turn], k = o && (s.tokens || []).find(x => x.id === o.tokenId);
      if (!k || k.sheetId !== id) continue;
      const turn = it.round + ":" + it.turn;
      if (done.get(id) === turn) continue;
      done.set(id, turn);
      fetch(base + "/api/action", { method: "POST", body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, type: "initDone", map, sheetId: id }) }).catch(() => {});
    }
  }, 40);
  t.after(() => clearInterval(timer));
  return () => clearInterval(timer);
}
module.exports = { endsTurns };
