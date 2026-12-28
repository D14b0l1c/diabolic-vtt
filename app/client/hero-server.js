// Diabolic VTT - the heroes this server keeps, for the Character Builder page (docs/character-builder.md): asked for without
// joining a game. The server's saved heroes are the one library: a hero made here is offered by "Load a saved hero" in every
// game, and a hero that is played is found here by itself.
"use strict";
const HeroServer = (() => {
  const stored = (box, key) => { try { return box().getItem(key) || ""; } catch { return ""; } };
  const code = () => stored(() => sessionStorage, "dvtt-join-code").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const player = () => stored(() => localStorage, "dvtt-name").slice(0, 30);
  function headers(more = "") {
    const h = AddTo.headers(), codes = [h["x-game-key"], code(), more].filter(Boolean).join(",");
    return { ...h, "x-builder": "characters", ...(codes ? { "x-game-key": codes } : {}), ...(player() ? { "x-player": encodeURIComponent(player()) } : {}) };
  }
  // { ok, status, out, code, message }; status 0: no answer at all (no server, or no network)
  async function ask(method, path, body, more) {
    let r; try { r = await fetch("/api/saved-heroes" + path, { method, cache: "no-store", headers: headers(more), body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }); }
    catch { return { ok: false, status: 0, out: null, code: "NO_ANSWER", message: "The server did not answer. Check the connection and try again." }; }
    let out = null; try { out = await r.json(); } catch {}
    const e = (out && out.error) || {};
    return { ok: r.ok, status: r.status, out, code: e.code || "", message: e.message || (r.ok ? "" : "That did not work. Try again.") };
  }
  const at = id => "/" + encodeURIComponent(id);
  return {
    player, setCode: c => { try { sessionStorage.setItem("dvtt-join-code", c); } catch {} },
    list: () => ask("GET", ""),
    file: id => ask("GET", at(id) + "/file"),
    add: text => ask("POST", "/import?step=apply", text),
    change: (id, text, base, games) => ask("PUT", at(id) + "?base=" + encodeURIComponent(base || "") + (games ? "&games=change" : ""), text),
    remove: id => ask("DELETE", at(id)),
    place: (id, p) => ask("POST", at(id) + "/add", p.kind === "campaign" ? { campaign: p.ref } : { game: p.id, player: p.player || "" }, p.code),
  };
})();
