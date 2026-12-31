// Diabolic VTT - what the Campaign Creator (creator.js) needs around it on its own page (campaign.html; docs/campaign-creator.md, Beside a
// game). At the table the Creator is a panel of the DM's screen and works on the open game. Here no game is behind it: it works on a
// Create session that is not open, named in every request (?session=), and the game that is open is left alone. This file stands for
// the few things of the table's page the Creator asks for, and is loaded before it. No inline style or handler.
"use strict";
/* eslint-disable no-unused-vars */
// what the Creator reads of the table's page: nobody is connected to a game here, and nothing stands on a map
var connection = "", game = null, state = { tokens: [] }, catalog = { maps: [] };
var isDM = () => true, connect = () => {}, viewMap = () => "";

const CampaignHost = (() => {
  const KEYS = "dvtt-game-keys"; // the DM's game keys of this browser, as the dashboard keeps them (dashboard.js)
  const allKeys = () => { try { const k = JSON.parse(localStorage.getItem(KEYS) || "{}"); return k && typeof k === "object" ? k : {}; } catch { return {}; } };
  const keyOf = id => allKeys()[id] || "";
  const remember = (id, key) => { try { const k = allKeys(); k[id] = key; localStorage.setItem(KEYS, JSON.stringify(k)); } catch {} };
  const pass = () => { try { return sessionStorage.getItem("dvtt-dm-key") || ""; } catch { return ""; } };
  // this browser, as the table's page names it (app.js deviceId): where one code lets the DM in, the DM's place belongs to one browser
  const device = () => { try { let id = localStorage.getItem("dvtt-device"); if (!id) { id = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); localStorage.setItem("dvtt-device", id); } return id; } catch { return ""; } };
  let running = null, onClosed = () => {};
  // the headers of a request: the passphrase when one was typed, and the keys of the games named (the session; the open game to leave it)
  function headers(ids = []) {
    const h = { "Content-Type": "application/json" }, ks = [...new Set(ids.filter(Boolean).map(keyOf).filter(Boolean))];
    h["x-device"] = device(); // which browser asks, so the DM's own browser is not taken for somebody else's (dashboard.js sends the same)
    if (pass()) h["x-dm-key"] = pass();
    if (ks.length) h["x-game-key"] = ks.join(",");
    return h;
  }
  async function call(method, path, body, ids) {
    let r; try { r = await plainFetch(path, { method, cache: "no-store", headers: headers(ids), body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { return { ok: false, status: 0, out: null, code: "", message: "The server did not answer. Try again." }; }
    let out = null; try { out = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, out, code: out && out.error && out.error.code, message: (out && out.error && out.error.message) || (r.ok ? "" : "That could not be done.") };
  }
  // Every request of the Creator for the campaign names the session, and carries its key: the Creator itself asks as it does at the table.
  const plainFetch = window.fetch.bind(window);
  const own = path => /^\/api\/creator(\/|\?|$)/.test(path);
  window.fetch = (input, init = {}) => {
    if (typeof input !== "string" || !game || !own(input)) return plainFetch(input, init);
    const { "Content-Type": type, ...mine } = headers([game.id]), given = { ...(init.headers || {}) };
    delete given["X-Connection"];
    return plainFetch(input + (input.includes("?") ? "&" : "?") + "session=" + encodeURIComponent(game.id), { cache: "no-store", ...init, headers: { ...mine, ...given } });
  };
  async function loadRunning() { try { running = await (await plainFetch("/api/games/running", { cache: "no-store" })).json(); } catch { running = null; } return running; }
  // the session the Creator works on from now on
  function use(session) { game = session; }
  // Before a game is started or the session goes to the table: the game that is open is closed for it, so that is asked, with who is in it.
  async function mayLeave(what) {
    const r = await call("GET", "/api/games");
    if (!r.ok) return true; // the server says what it thinks of it when it is asked for
    const open = (r.out.games || []).find(g => g.id === r.out.running);
    if (!open || (game && open.id === game.id) || (!r.out.screens && (open.mode === "authoring" || !open.lastPlayedAt))) return true;
    const name = open.mode === "authoring" ? "the Create session of " + ((open.campaign && open.campaign.title) || open.name) : open.name, n = r.out.players || 0;
    return window.confirm("Only one game can be open at the table. " + what + " opens in place of " + name + ".\n\n" + name + " is saved first, and you find it again under Join." + (n ? "\n\n" + (n === 1 ? "1 player is" : n + " players are") + " in it now and will be sent back to the join screen." : ""));
  }
  // The session at the table, for the parts that need the map. Answers what went wrong, or goes there.
  async function toTable(part) {
    if (!game) return "";
    const title = (game.campaign && game.campaign.title) || "This campaign";
    if (!await mayLeave(title)) return "";
    await loadRunning();
    const r = await call("POST", "/api/games/" + encodeURIComponent(game.id) + "/resume", undefined, [game.id, running && running.id]);
    if (!r.ok) return r.code === "GAME_IN_PROGRESS" || r.code === "DM_SEATED" ? "A game is being played at the table, and only its DM can leave it for another. Ask its DM, or wait until it is over." : r.message;
    try { sessionStorage.setItem("dvtt-creator", part || "maps"); } catch {}
    location.href = "/?join=dm";
    return "";
  }
  // What the Creator asks the dashboard for at the table (dashboard.js), as far as this page has it.
  const Dashboard = {
    headers, running: () => (running && running.mapBuilder ? { mapBuilder: true } : {}), // the Map Builder's library is here; the other builders' things go into a game when that game is opened
    async withPassphrase(fn) { return fn(); },
    async saveToLibrary(session) {
      const r = await call("POST", "/api/games/" + encodeURIComponent(session.id) + "/save-to-library", undefined, [session.id]);
      return r.ok ? { ok: true, text: "Saved to the library as version " + r.out.templateVersion + ": " + r.out.sheets + " monster and NPC sheet(s), " + r.out.tokens + " placed token(s). Games of it are started from the first screen, under Start." } : { ok: false, text: r.message };
    },
    // a new game of the saved campaign: the open game is closed for it (asked before, mayStart)
    async playSaved(ref, name) {
      await loadRunning();
      const r = await call("POST", "/api/games", { campaign: ref, name }, [running && running.id]);
      if (!r.ok) return { message: r.code === "GAME_IN_PROGRESS" || r.code === "DM_SEATED" ? "A game is being played at the table, and only its DM can leave it for another." : r.message };
      if (r.out.dmKey) remember(r.out.game.id, r.out.dmKey);
      return { game: r.out.game, dmKey: r.out.dmKey || "", oneCode: !!(running && running.oneCode), session: !!(running && running.session) };
    },
  };
  // A picture or a file of the campaign: at the table its address is the game's (/content/...); here the session's folder is asked for it.
  const ContentKey = { src: u => (game && typeof u === "string" && u.startsWith("/content/") ? "/api/creator/file?at=" + encodeURIComponent(u) + "&session=" + encodeURIComponent(game.id) + (keyOf(game.id) ? "&gamekey=" + encodeURIComponent(keyOf(game.id)) : "") : u) };
  return { headers, call, keyOf, remember, loadRunning, running: () => running, use, toTable, mayStart: title => mayLeave("A new game of " + title), closed: () => onClosed(), whenClosed(fn) { onClosed = fn; }, Dashboard, ContentKey };
})();
var Dashboard = CampaignHost.Dashboard, ContentKey = CampaignHost.ContentKey;
