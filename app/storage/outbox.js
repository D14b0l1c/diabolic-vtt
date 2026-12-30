"use strict";
// Holds back what the server sends while a change is not committed yet. Every answer and every screen's event stream is watched once;
// from then on what the server writes to it during a turn (storage/turns.js) is kept in order, and is sent when the turn is
// committed, or thrown away. A screen's stream belongs to every turn, an answer only to the turn of its own request, so a picture that
// is still being sent when the next turn begins goes on.

function create() {
  let turn = null; // the turn whose messages are held: { held: [{ to, name, args }] }
  const watched = new WeakMap(), holds = to => turn && (to.stream || to.turn === turn);

  function watch(res) {
    if (watched.has(res)) return watched.get(res);
    const to = { res, turn: null, stream: false, began: false, status: 0, body: null, real: { writeHead: res.writeHead, write: res.write, end: res.end } };
    for (const name of ["writeHead", "write", "end"]) res[name] = (...args) => {
      if (res.destroyed) return res;
      if (!holds(to)) { to.began = true; return to.real[name].apply(res, args); }
      if (name === "writeHead") {
        if (to.began) throw new Error("This answer has begun already.");
        to.began = true; to.status = args[0]; to.stream = /^text\/event-stream/.test(args.findLast(a => a && typeof a === "object")?.["Content-Type"] || "");
      } else if (name === "end" && !to.stream) to.body = typeof args[0] === "string" ? args[0] : null;
      turn.held.push({ to, name, args });
      return name === "write" ? true : res;
    };
    const proto = Object.getPrototypeOf(res);
    Object.defineProperty(res, "headersSent", { configurable: true, get: () => to.began || Reflect.get(proto, "headersSent", res) });
    watched.set(res, to);
    return to;
  }
  const send = h => {
    if (h.to.res.destroyed) return;
    try { h.to.real[h.name].apply(h.to.res, h.args); } catch (e) { console.error("An answer could not be sent: " + e.message); h.to.res.destroy(); } // one answer never stops the others
  };
  const forget = h => { if (h.name === "writeHead") Object.assign(h.to, { began: false, stream: false, status: 0, body: null }); };

  return {
    watch,
    // From now on everything belongs to this turn. res: the answer of its request, if it has one.
    hold(t, res) { t.held = []; t.to = res ? watch(res) : null; if (t.to) t.to.turn = t; turn = t; },
    // Is there anything to send? What will the request be told: { status, body }?
    any: t => t.held.length > 0,
    answer: t => (t.to ? { status: t.to.status, body: t.to.body } : { status: 0, body: null }),
    release(t) { turn = null; const held = t.held; t.held = []; for (const h of held) send(h); },
    // Only the request's own answer goes out: a refusal, with nothing told to anybody else.
    releaseAnswer(t) { turn = null; const held = t.held; t.held = []; for (const h of held) if (h.to === t.to && !h.to.stream) send(h); else forget(h); },
    // The request is answered now, while everybody else's messages are still held.
    letGo(t) { if (!t.to) return; for (const h of t.held) if (h.to === t.to) forget(h); t.held = t.held.filter(h => h.to !== t.to); t.to.turn = null; },
    drop(t) { turn = null; for (const h of t.held) forget(h); t.held = []; }
  };
}

module.exports = { create };
