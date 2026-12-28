"use strict";
// What this server offers (GET /api/capabilities, engine/server-tools.js): the page asks once when it loads and again when it
// knows who it is, and hides the controls of a tool that is off. Hiding is only tidiness: the server refuses the tool itself.
// Until the answer is here, and with a server that does not know the address, every tool counts as on, as it always has.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.Capabilities = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  let tools = null, asked = 0;
  const on = name => !tools || tools[name] !== false;
  // headers: who asks (the DM's connection, the deployment's passphrase); then: run once the answer is in. The last question wins.
  async function load(headers = {}, then) {
    const mine = ++asked;
    let out = null;
    try { const r = await fetch("/api/capabilities", { cache: "no-store", headers }); if (r.ok) out = await r.json(); } catch {}
    if (mine !== asked) return;
    if (out && out.tools && typeof out.tools === "object") tools = out.tools;
    if (then) then();
  }
  // The room setup tools without the Campaign Creator: there is no Create session to set a map up in, so the DM of a game being
  // played has them there.
  const mapsInPlay = () => !!tools && tools.maps === true && tools.creator !== true;
  if (typeof document === "object") load();
  return { on, load, mapsInPlay };
});
