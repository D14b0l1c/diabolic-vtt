// An action with a name of its own. When the answer to an action is lost (the server was started again, the network was gone), nobody
// at the table can say whether it was done. A server that plays from its database can: it is sent the same action under the same name
// again and either answers what it answered then, or does it now, once. Only such a server says "at" in its hello; with any other this
// is not used and an action is sent as ever.
//
// Loaded before app.js, which hands it what it needs (NamedActions.use). create() is for the tests.
var NamedActions = (() => {
  // The screen sends these by itself, or they only look: sent as ever.
  const UNNAMED = new Set(["typing", "storyRead", "playing", "fightSeen", "playerDoorMarkers", "npcCard", "fightCard", "fightAim", "thingLook"]);
  const LIMIT_MS = 45000, WAITS_MS = [500, 1000, 2000, 4000], QUIET_MS = 3000;
  const LOST = "The server did not say whether your last action was saved. Look at the game before you do it again.";
  const WAITING = "The server does not answer. Your last action is being sent again. Wait a moment.";
  // The change was not saved, or nobody knows. The server's own sentence says so.
  const UNSAVED = ["SAVE_FAILED", "SAVE_UNCERTAIN", "GAME_PAUSED", "TOO_BUSY", "STOPPING", "COMMAND_EXPIRED"];

  // needs: post(headers, body), a fetch of POST /api/action; connection(), name(); tell(text), shows one short message
  function create({ post, connection, name, tell, now = Date.now, wait = ms => new Promise(r => setTimeout(r, ms)), random = () => crypto.getRandomValues(new Uint8Array(16)) }) {
    let at = "", asking = null, toldAt = -Infinity, waiting = [];
    const newId = () => [...random()].map(b => b.toString(16).padStart(2, "0")).join("");
    const later = (a, b) => { const x = a.split("."), y = b.split("."); return x[0] === y[0] && (Number(x[1]) - Number(y[1]) || Number(x[2]) - Number(y[2])) > 0; };
    function say(text) { if (now() - toldAt >= QUIET_MS) { toldAt = now(); tell(text); } }
    // what is told here is not told again by whoever asked (app.js)
    const told = (thing, text) => { say(text); try { thing.saveTold = true; } catch {} return thing; };
    const refusal = text => new Response(JSON.stringify({ error: { code: "NOT_SENT", message: text } }), { status: 503, headers: { "Content-Type": "application/json" } });
    async function errorOf(r) { try { return JSON.parse(await r.clone().text()).error || {}; } catch { return {}; } }

    async function send(body) {
      // While nobody knows what became of the last action no other is sent: somebody who presses again and again would do it as often.
      if (asking) return told(refusal(WAITING), WAITING);
      let id = newId(), named = at, unsure = false, renamed = false, mine = null;
      const who = name(), began = now();
      const done = () => { if (asking === mine) asking = null; };
      try {
        for (let tries = 0; ; tries++) {
          let r = null, failure = null, error = {};
          try { r = await post({ "X-Connection": connection(), "X-Command-Id": id, "X-Game-At": named }, body); } catch (e) { failure = e; }
          const next = r && r.headers.get("X-Game-At"); if (next && at && later(next, at)) at = next;
          if (r && r.ok) return r;
          if (r) error = await errorOf(r);
          // the first time it is sent nothing can have been done under its name: it gets a new one, from now
          if (error.code === "COMMAND_EXPIRED" && !unsure && !renamed && next) { renamed = true; id = newId(); named = next; continue; }
          // no answer, an answer of something in between, or the server itself cannot say
          if (!r || r.status === 502 || r.status === 504 || (r.status === 503 && !error.code) || error.code === "SAVE_UNCERTAIN") unsure = true;
          const again = error.code === "STALE_CONNECTION" || (unsure && (!r || !error.code || ["SAVE_UNCERTAIN", "GAME_PAUSED", "TOO_BUSY", "STOPPING"].includes(error.code)));
          if (!again) return UNSAVED.includes(error.code) ? told(r, error.message || LOST) : r;
          if (now() - began > LIMIT_MS || name() !== who || !at) { // another person at this screen, or another kind of server
            if (r && !unsure) return r;
            if (r) return told(r, LOST);
            throw told(failure, LOST);
          }
          if (!mine) mine = {}; if (!asking) asking = mine;
          // when the screen is connected again the server is there again
          await Promise.race([wait(WAITS_MS[Math.min(tries, WAITS_MS.length - 1)]), new Promise(r2 => waiting.push(r2))]);
        }
      } finally { done(); }
    }
    return {
      // game: what the server's hello says of the running game
      hello(game) { at = (game && typeof game.at === "string" && game.at) || ""; for (const go of waiting.splice(0)) go(); },
      wants: type => !!at && !UNNAMED.has(type),
      send
    };
  }
  let mine = null;
  return { create, UNNAMED, LOST, WAITING, use(needs) { mine = create(needs); }, hello: g => mine && mine.hello(g), wants: type => !!mine && mine.wants(type), send: body => mine.send(body) };
})();
if (typeof module === "object") module.exports = NamedActions;
