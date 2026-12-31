"use strict";
// The Settings section of the new interface (docs/new-interface.md): this screen, people and access, and the server. What is
// about the server is shown only, with the name of the line that changes it: its settings are read from .env when it starts.
// Everything here is read from addresses the pages already use; nothing is sent but questions.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.UiAbout = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const span = seconds => { const m = Math.floor((seconds || 0) / 60), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? d + (d === 1 ? " day" : " days") : h ? h + (h === 1 ? " hour" : " hours") : m ? m + (m === 1 ? " minute" : " minutes") : "less than a minute"; };
  const onOff = v => (v ? "On" : "Off");
  // Who may do what on this server. session: /api/auth/session; running: /api/games/running. Each line: { what, is, line }.
  function accessLines(session, running) {
    const s = session || {}, r = running || {}, signIns = s.mode === "protected";
    return [
      { what: "Sign-ins", is: signIns ? "On: everybody signs in" + (s.signedIn ? ". This browser is signed in as " + (s.name || "somebody") + (s.role === "dm" ? " (DM)" : " (player)") : ". This browser is not signed in") : "Off: a home table, nobody signs in", line: "AUTH_MODE" },
      { what: "The DM's dashboard", is: signIns ? "For a signed-in DM" : r.dmProtected ? "Asks for the DM passphrase or the game's DM key" : "Open to anyone who reaches this page", line: "DVTT_PASSPHRASE" },
      { what: "One code for players and the DM", is: onOff(r.oneCode), line: "DVTT_ONE_CODE" }
    ];
  }
  // What the server is and has switched on. version: /api/version; health: /api/health; caps: /api/capabilities.
  function serverLines(version, health, caps, running) {
    const v = version || {}, h = health || {}, tools = (caps && caps.tools) || {}, r = running || {};
    const made = Object.entries({ play: "the table", maps: "maps", characters: "characters", creator: "the Campaign Creator" }).filter(([k]) => tools[k]).map(([, w]) => w);
    return [
      { what: "Version", is: v.version ? v.version + (v.build ? " (" + v.build + ")" : "") : "Not told", line: "" },
      { what: "Running for", is: h.uptimeS != null ? span(h.uptimeS) : "Not told", line: "" },
      { what: "Saving", is: h.lastSaveOk === false ? "The last save failed. Look at the server's log" : h.lastSaveAt ? "Works, last at " + String(h.lastSaveAt).replace("T", " ").slice(0, 16) + " (UTC)" : "Works, nothing to save yet", line: "" },
      { what: "Where games are kept", is: "In files, or in the database when the server was started for it. The server's start log says which", line: "DVTT_GAME_STORAGE" },
      { what: "Tools", is: made.length ? made.join(", ").replace(/^./, c => c.toUpperCase()) : "Not told", line: "DVTT_TOOLS" },
      { what: "The builders' library", is: onOff(r.builders), line: "DVTT_BUILDERS" },
      { what: "Map Builder", is: onOff(r.mapBuilder), line: "DVTT_MAP_BUILDER" },
      { what: "New screens", is: "On", line: "DVTT_NEW_UI" },
      { what: "Local AI", is: "Optional. Its state and steps are shown to the DM in a game, under Settings", line: "" },
      { what: "API", is: "Version " + (v.api || "1"), line: "", href: "/api/docs", link: "Open the API description" }
    ];
  }
  const pure = { span, accessLines, serverLines };

  // into: the Settings section, which already holds the choice of screens. Answers { show() }.
  function mount(into, doc, win, Parts) {
    const { el } = Parts, $ = s => doc.querySelector(s);
    // text size and motion: the same two settings a game's Settings box has; they are set through that box, which keeps them
    const through = (id, set) => { const real = $(id); if (!real) return; set(real); real.dispatchEvent(new win.Event("change", { bubbles: true })); };
    const size = el("select", { id: "uiTextSize" }, el("option", { value: "normal", text: "Normal" }), el("option", { value: "large", text: "Large" }));
    const calm = el("input", { type: "checkbox", id: "uiReduceMotion" });
    size.addEventListener("change", () => through("#setTextSize", r => { r.value = size.value; }));
    calm.addEventListener("change", () => through("#setReduceMotion", r => { r.checked = calm.checked; }));
    const screenBox = el("div", { class: "ui-row", id: "uiScreenSettings" }, el("label", { for: "uiTextSize", text: "Text size" }), size, el("label", { for: "uiReduceMotion" }, calm, " Reduce motion"));
    const table = (id, label) => el("table", { class: "ui-facts", id, "aria-label": label });
    const access = table("uiAccess", "People and access"), server = table("uiServer", "The server");
    const say = el("p", { class: "hint", role: "status" });
    const choice = into.querySelector("#uiChoice") || $("#uiChoice") || el("span");
    into.replaceChildren(el("h2", { text: "This screen" }), screenBox, el("p", { class: "hint", text: "Kept in this browser only. In a game the same settings, and the look of the grid, are under Menu, Settings." }), choice,
      el("h2", { text: "People and access" }), access, el("p", { class: "hint", text: "Sign-ins, when they are on, are managed by the DM in a game, under Settings." }),
      el("h2", { text: "The server" }), el("p", { class: "hint", text: "Shown only. The server reads its settings from the file .env when it starts: change the line named here, then start it again." }), server, say);
    const rows = lines => lines.map(l => el("tr", {}, el("th", { scope: "row", text: l.what }), el("td", {}, l.is, l.href && " ", l.href && el("a", { href: l.href, target: "_blank", rel: "noopener", text: l.link })), el("td", {}, l.line && el("code", { text: l.line }))));
    const ask = async url => { try { const r = await win.fetch(url, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; } };
    async function show() {
      const real = { size: $("#setTextSize"), calm: $("#setReduceMotion") };
      if (real.size) size.value = real.size.value; if (real.calm) calm.checked = real.calm.checked;
      screenBox.hidden = !real.size || !real.calm;
      const [session, running, version, health, caps] = await Promise.all(["/api/auth/session", "/api/games/running", "/api/version", "/api/health", "/api/capabilities"].map(ask));
      access.replaceChildren(...rows(accessLines(session, running))); server.replaceChildren(...rows(serverLines(version, health, caps, running)));
      say.textContent = session && running && version ? "" : "The server did not answer everything. Try again.";
    }
    return { show };
  }
  return Object.freeze({ ...pure, mount });
});
