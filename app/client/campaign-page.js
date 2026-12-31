// Diabolic VTT - the Campaign Creator's own page (campaign.html; docs/campaign-creator.md, Beside a game): the campaigns of one's own, a
// new one, and the Creator (creator.js) on the Create session of the one chosen. The session is made without being opened, so the game
// that is open at the table stays open. Loaded after campaign-host.js and creator.js. No inline style or handler.
"use strict";
(() => {
  const $ = s => document.querySelector(s), H = CampaignHost;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const say = (text, bad) => { const m = $("#cpMsg"); m.textContent = text || ""; m.classList.toggle("bad", !!bad); };
  let camps = [], games = [], open = "";
  const mine = g => !g.protected || !!H.keyOf(g.id) || !!(H.running() && (H.running().session || H.running().oneCode));
  const sessionOf = c => CampaignFlow.sessionFor(c, games, mine);

  function draw() {
    const own = camps.filter(c => c.kind === "custom");
    $("#cpNone").hidden = own.length > 0;
    $("#cpRows").innerHTML = own.map(c => {
      const s = sessionOf(c), at = s && s.id === open;
      return `<li class="ch-row"><span class="ch-who"><b>${esc(c.title)}</b> <small>${c.status === "draft" ? "not in the library yet" : "in the library, version " + (c.templateVersion || 1)}${at ? ", open at the table now" : s ? ", work in progress" : ""}</small></span>
        ${at ? `<a class="mini" href="/?join=dm">Go to the table</a>` : `<button type="button" class="mini" data-ref="${esc(c.ref)}">${s ? "Go on" : c.status === "draft" ? "Fill it" : "Change it"}</button>`}</li>`;
    }).join("");
  }
  // The lists, or the passphrase asked for. Answers whether they are there.
  async function refresh() {
    const [c, g] = await Promise.all([H.call("GET", "/api/library/campaigns"), H.call("GET", "/api/games")]), bad = [c, g].find(r => !r.ok);
    if (bad) {
      const asks = bad.code === "DM_REQUIRED" || bad.status === 429;
      $("#cpList").hidden = true; $("#cpKey").hidden = !asks;
      say(asks && bad.status !== 429 ? "This server keeps its campaigns behind the DM passphrase." : bad.message, !asks || bad.status === 429);
      if (asks) $("#cpPass").focus();
      return false;
    }
    camps = c.out; games = g.out.games || []; open = g.out.running;
    $("#cpKey").hidden = true; $("#cpList").hidden = false; draw();
    return true;
  }
  // The Creator on a campaign's session: the one left before, or a new one that is made and not opened.
  async function work(ref, part) {
    const c = camps.find(x => x.ref === ref);
    if (!c) return say("That campaign is not in your library any more.", true);
    let s = sessionOf(c);
    if (s && s.id === open) return say(c.title + " is open at the table now. Go on with it there.", true);
    if (!s) {
      say("Getting " + c.title + " ready...");
      const r = await H.call("POST", "/api/games", { campaign: ref, mode: "authoring", name: "Create session", open: false });
      if (!r.ok) return say(r.message, true);
      if (r.out.dmKey) H.remember(r.out.game.id, r.out.dmKey);
      s = r.out.game; games.push(s); part = part || "next";
    }
    say(""); H.use(s); $("#cpList").hidden = true;
    await CreatorPanel.open(part === "next" ? "campaign" : part);
  }
  H.whenClosed(() => { H.use(null); refresh().catch(e => say(e.message, true)); });

  $("#cpRows").addEventListener("click", e => { const b = e.target.closest("button[data-ref]"); if (b) work(b.dataset.ref, "").catch(x => say(x.message, true)); });
  $("#cpKey").addEventListener("submit", e => { e.preventDefault(); try { sessionStorage.setItem("dvtt-dm-key", $("#cpPass").value); } catch {} $("#cpPass").value = ""; begin(); });
  $("#cpNew").addEventListener("submit", async e => {
    e.preventDefault();
    const title = $("#cpTitle").value.trim(); if (!title) return $("#cpTitle").focus();
    const r = await H.call("POST", "/api/library/campaigns", { title });
    if (!r.ok) return say(r.message, true);
    $("#cpTitle").value = ""; camps.push(r.out);
    work(r.out.ref, "next").catch(x => say(x.message, true));
  });
  // Save to library, as the Creator asks for it at the table (a button of the game menu there): the same words afterwards
  $("#saveLibrary").addEventListener("click", async () => {
    if (!game) return;
    const out = await H.Dashboard.saveToLibrary(game);
    document.dispatchEvent(new CustomEvent("library-saved", { detail: out }));
  });

  async function begin() {
    const r = await H.loadRunning();
    if (!r || !r.campaignPage) { $("#cpList").hidden = true; return say("Campaigns are made beside a game only where the builders are switched on (BUILDERS=1). On this server, make them from the first screen, under Create.", true); }
    if (!await refresh()) return;
    const q = new URLSearchParams(location.search), ref = q.get("campaign");
    if (ref) { history.replaceState(null, "", location.pathname); await work(ref, q.get("part") || ""); }
  }
  begin().catch(e => say(e.message, true));
})();
