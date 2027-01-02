"use strict";
// The Library section of the new interface (docs/new-interface.md): one entrance to the rules, the campaigns, what was made
// with the builders and the homebrew by creator (client/homebrew-list.js, which is fetched when that is first shown), each as a
// list with a search and the filters its data allows. It reads what the server already tells
// (the rules catalog, the campaign library, the builders' library, the Map Builder's library) and changes nothing: a thing
// is opened where it is made. Where the data has a source or a license, the row says it.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.UiLibrary = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const SRD = Object.freeze({ name: "System Reference Document 5.1", license: "CC BY 4.0", href: "/srd/SRD_CC_v5.1.pdf" });
  // the three lists, in the order of the buttons
  const SHELVES = Object.freeze([["rules", "Rules"], ["campaigns", "Campaigns"], ["made", "Made here"], ["homebrew", "Homebrew"]].map(Object.freeze));
  // where a thing of the builders' library is made: the page that opens it
  const PAGE = Object.freeze({ monster: "monsters.html", map: "maps.html" });
  const pageOf = thing => (thing.kind === "monster" && thing.id ? PAGE.monster + "#" + encodeURIComponent(thing.id) : PAGE[thing.kind] || "homebrew.html");
  const words = s => String(s || "").replace(/-/g, " ").replace(/^./, c => c.toUpperCase());
  // a source as the lists say it: the free rules with their license, homebrew, or the name the data gives
  const sourceWords = s => (s === "srd" ? "SRD 5.1 (" + SRD.license + ")" : s === "homebrew" ? "Homebrew" : s ? String(s) : "");
  const money = c => (c && c.amount != null ? c.amount + " " + (c.unit || "gp") : "");
  // the few facts of a rules entry that tell it from its neighbours
  function ruleNote(o) {
    const level = o.level === 0 ? "Cantrip" : o.level ? "Level " + o.level : "";
    return [level, o.school, Array.isArray(o.rarity) ? o.rarity.join(" or ") : o.rarity, o.kind === "magic-item" ? o.category : "", o.damage && o.damage + " " + (o.damageType || ""), o.ac, o.prerequisite, money(o.cost)]
      .filter(Boolean).map(s => String(s).trim()).join(", ");
  }
  // The rows of each list, as the shared item list takes them: { name, note, tags, can, href? }. Nothing but Open is offered.
  const ruleItems = options => (options || []).map(o => ({ name: o.name, note: ruleNote(o), tags: { source: sourceWords(o.by || o.source) }, can: [] }));
  function campaignItems(list) {
    return (list || []).map(c => ({ name: c.title || c.id, note: c.description || "", ref: c.ref, can: ["open"],
      tags: { kind: c.kind === "custom" ? "Your own" : "Ready-made", state: c.status === "draft" ? "Draft" : "Published" } }));
  }
  // origin: { source, author, license, attribution }, kept with a thing and its copies
  function originWords(origin) {
    const o = origin || {}, by = o.author && o.author !== o.source ? "by " + o.author : "";
    return [o.source, by, o.license, o.attribution && o.attribution !== o.source && o.attribution !== o.author ? o.attribution : ""].filter(Boolean).join(", ");
  }
  function madeItems(things, maps) {
    const made = (things || []).map(t => ({ name: t.name, note: [originWords(t.origin), t.keeper ? "shared by " + t.keeper : ""].filter(Boolean).join(", "), href: pageOf(t), can: ["open"],
      tags: { kind: words(t.kind), source: (t.origin && (t.origin.source || t.origin.author)) || "Made here", license: (t.origin && t.origin.license) || "" } }));
    const drawn = (maps || []).map(m => ({ name: m.name, note: (m.boards || m.rooms || []).length ? (m.boards || m.rooms).length + " rooms" : "", href: pageOf({ kind: "map" }), can: ["open"], tags: { kind: "Map", source: "Made here", license: "" } }));
    return [...made, ...drawn].sort((a, b) => a.name.localeCompare(b.name));
  }
  // what a refused list says, in the words of this screen
  function refusal(status, name) {
    if (status === 401 || status === 403) return "This server asks for the DM passphrase before it shows " + name + ". Press Join as DM once, then come back.";
    if (status === 404) return "Not switched on on this server.";
    return "The server did not answer. Try again.";
  }
  const pure = { SRD, SHELVES, pageOf, sourceWords, ruleNote, ruleItems, campaignItems, originWords, madeItems, refusal };

  // ---------- the section ----------
  // into: the Library section. openCampaigns(): the way to the campaigns' own place (Create). Answers { show() }: the lists are
  // read when the section is first shown, and again each time it is shown after that.
  function mount(into, doc, win, Parts, openCampaigns) {
    const { el, button } = Parts;
    const say = el("p", { class: "hint", role: "status" });
    const ask = async (url, more) => {
      const headers = { ...more }; try { const pass = win.sessionStorage.getItem("dvtt-dm-key"); if (pass) headers["x-dm-key"] = pass; } catch {}
      try { const r = await win.fetch(url, { headers, cache: "no-store" }); return r.ok ? { out: await r.json() } : { status: r.status }; } catch { return { status: 0 }; }
    };
    const screen = "library" + Math.random().toString(36).slice(2, 12); // the Map Builder's library wants a name for the page that asks
    // rules: one kind at a time
    const kindPick = el("select", { id: "uiRuleKind", "aria-label": "Kind of rule" });
    const rules = Parts.itemList({ label: "rules", items: [], filters: [{ id: "source", label: "Source" }], act: () => {}, empty: "Nothing of this kind." });
    const rulesBox = el("div", { "data-ui-shelf": "rules" },
      el("p", { class: "hint" }, "The game uses the 2014 fifth edition rules from the free rules, the " + SRD.name + ", under " + SRD.license + ". ", el("a", { href: SRD.href, target: "_blank", rel: "noopener noreferrer", text: "Open the free rules (PDF)" })),
      el("p", { class: "hint", text: "With a game open, the homebrew of that game is listed here too." }),
      el("div", { class: "ui-row" }, el("label", { for: "uiRuleKind", text: "Show" }), kindPick), rules.root);
    // campaigns
    const campaigns = Parts.itemList({ label: "campaigns", items: [], filters: [{ id: "kind", label: "Kind" }, { id: "state", label: "State" }], act: (a, item) => { if (a === "open") openCampaigns(item); }, empty: "No campaign yet. Make or import one in Create." });
    const campaignsBox = el("div", { "data-ui-shelf": "campaigns", hidden: true }, el("p", { class: "hint", text: "Every campaign this server has. Opening one leads to Create, where it is checked, changed, copied and saved as a file." }), campaigns.root);
    // made here
    const made = Parts.itemList({ label: "things made here", items: [], filters: [{ id: "kind", label: "Kind" }, { id: "source", label: "Source" }, { id: "license", label: "License" }], act: (a, item) => { if (a === "open" && item.href) win.location.href = item.href; }, empty: "Nothing yet. Make something in Create." });
    const madeBox = el("div", { "data-ui-shelf": "made", hidden: true }, el("p", { class: "hint", text: "Monsters, homebrew and maps made with the builders, kept on this server apart from every game. Opening one leads to its builder." }), made.root);
    // homebrew by creator: the one list of the Homebrew Builder's page, to read
    const brewList = el("div", {}), brewBox = el("div", { "data-ui-shelf": "homebrew", hidden: true }, el("p", { class: "hint" }, "Homebrew under the name of who made it: what is installed on this server and what was made here. Open an entry to read it. Things are made and changed in the ", el("a", { href: "homebrew.html", text: "Homebrew Builder" }), "."), brewList);
    let brew = null, brewAsked = null;
    // the list's script and style are the page's own files, fetched once
    const brewReady = () => brewAsked || (brewAsked = new Promise((done, failed) => {
      if (win.HomebrewList) return done(win.HomebrewList);
      doc.head.append(el("link", { rel: "stylesheet", href: "homebrew-list.css" }));
      const s = el("script", { src: "homebrew-list.js" }); s.onload = () => (win.HomebrewList ? done(win.HomebrewList) : failed(Error())); s.onerror = () => failed(Error()); doc.head.append(s);
    }).catch(e => { brewAsked = null; throw e; }));
    const boxes = { rules: rulesBox, campaigns: campaignsBox, made: madeBox, homebrew: brewBox };
    let shelf = "rules";
    const picks = SHELVES.map(([id, label]) => button(label, () => choose(id), { "data-ui-shelf-pick": id, "aria-pressed": String(id === shelf) }));
    into.replaceChildren(el("div", { class: "ui-row ui-shelves", role: "group", "aria-label": "What the Library shows" }, picks), say, rulesBox, campaignsBox, madeBox, brewBox);

    async function readRules() {
      const kind = kindPick.value; if (!kind) return rules.set([]);
      const got = await ask("/api/rules-catalog?kind=" + encodeURIComponent(kind));
      if (kindPick.value !== kind) return; // another kind was chosen meanwhile
      say.textContent = got.out ? "" : refusal(got.status, "the rules"); rules.root.hidden = !got.out; rules.set(got.out ? ruleItems(got.out.options) : []);
    }
    async function read() {
      say.textContent = "";
      if (shelf === "rules") {
        if (!kindPick.options.length) {
          const got = await ask("/api/rules-catalog"), kinds = (got.out && got.out.kinds) || [];
          if (!got.out) { say.textContent = refusal(got.status, "the rules"); return; }
          kindPick.replaceChildren(...kinds.filter(k => k.count > 0).map(k => el("option", { value: k.kind, text: k.label + " (" + k.count + ")" })));
          if ([...kindPick.options].some(o => o.value === "spell")) kindPick.value = "spell"; // the longest list, and the one most looked up
        }
        return readRules();
      }
      if (shelf === "homebrew") {
        try { const List = await brewReady(); brew = brew || List.mount(brewList, List.reader(win)); await brew.refresh(); } catch { say.textContent = refusal(0, "the homebrew"); }
        return;
      }
      // a list the server refused is not shown as an empty one
      if (shelf === "campaigns") { const got = await ask("/api/library/campaigns"); say.textContent = got.out ? "" : refusal(got.status, "the campaigns"); campaigns.root.hidden = !got.out; return campaigns.set(campaignItems(Array.isArray(got.out) ? got.out : [])); }
      const [things, maps] = await Promise.all([ask("/api/builder"), ask("/api/builder/map", { "x-screen": screen })]);
      say.textContent = things.out || maps.out ? "" : refusal(things.status, "what was made here");
      made.root.hidden = !things.out && !maps.out;
      made.set(madeItems(things.out && things.out.things, maps.out && maps.out.projects));
    }
    function choose(id) {
      shelf = id;
      for (const [k, box] of Object.entries(boxes)) box.hidden = k !== id;
      for (const b of picks) b.setAttribute("aria-pressed", String(b.dataset.uiShelfPick === id));
      return read();
    }
    kindPick.addEventListener("change", readRules);
    return { show: () => read(), choose, get shelf() { return shelf; } };
  }
  return Object.freeze({ ...pure, mount });
});
