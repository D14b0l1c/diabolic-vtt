"use strict";
// Diabolic VTT - the DM's content key (trusted-table mode; docs/security-model.md, player information). The server tells the
// DM's screen, and only the DM's, a key for the DM's campaign files in its hello (you.contentKey). It is kept here, in this
// tab's memory only (never a cookie and never storage another tab can read), so a player's tab in the same browser stays a
// player. src(url) is the one helper every campaign file address goes through: a /content/ address gets ?ck=<key> while a
// key is held, anything else (and every address on a player's screen) is left as it is. The page's fetch takes the same
// helper, so notes and campaign data files read with fetch carry the key too. Protected mode sends no key: the session is it.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ContentKey = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  let key = "";
  // a key as the server makes it (64 hex digits), or none
  function set(k) { key = typeof k === "string" && /^[0-9a-f]{64}$/.test(k) ? k : ""; }
  function src(url) {
    const u = String(url ?? "");
    if (!key || !u.startsWith("/content/") || /[?&]ck=/.test(u)) return u;
    const at = u.indexOf("#"), base = at < 0 ? u : u.slice(0, at), frag = at < 0 ? "" : u.slice(at);
    return base + (base.includes("?") ? "&" : "?") + "ck=" + key + frag;
  }
  // the page's fetch: a /content/ address (a string, or a URL of this page's own origin) is sent through src
  function wrapFetch(win) {
    if (!win || typeof win.fetch !== "function" || win.fetch.contentKey) return;
    const plain = win.fetch.bind(win);
    const wrapped = (input, init) => {
      if (typeof input === "string") return plain(src(input), init);
      if (input && typeof input === "object" && typeof input.href === "string" && win.location && input.origin === win.location.origin)
        return plain(src(input.pathname + input.search + input.hash), init);
      return plain(input, init);
    };
    wrapped.contentKey = true;
    win.fetch = wrapped;
  }
  if (typeof window === "object" && window) wrapFetch(window);
  return Object.freeze({ set, src, has: () => !!key, wrapFetch });
});
