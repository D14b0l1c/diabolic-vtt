// Diabolic VTT - who a character sheet is for: a hero (a player's character), an NPC or a monster the DM built by hand.
// A sheet without a role is a hero; the server stores the field only for "npc" and "monster".
// An NPC can also be the companion of one hero (a familiar, pet, mount or ally): companionOf holds that hero's sheet id.
// These hand-built characters are extras: the campaign's own monsters and their profiles are not touched by any of this.
// Shared by the browser and the tests; pure, no DOM.
(function (root) {
  const ROLES = ["hero", "npc", "monster"];
  const LABELS = { hero: "Heroes", npc: "NPCs", monster: "Monsters" };
  const role = s => (s && (s.role === "npc" || s.role === "monster") ? s.role : "hero");
  const isHero = s => role(s) === "hero";
  // the party: only these count for the scaling level, party size, levelling up and expedition groups
  const heroes = sheets => (sheets || []).filter(isHero);
  // the heroes that are in the game now: not one that stepped out because its player left or was kicked (app.js awayHeroes)
  const present = (sheets, away = typeof awayHeroes === "undefined" ? [] : awayHeroes) => heroes(sheets).filter(s => !away.includes(s.id));
  const partyLevel = sheets => { const h = heroes(sheets); return h.length ? Math.max(1, Math.round(h.reduce((n, s) => n + (Number(s.level) || 1), 0) / h.length)) : 1; }; // the average, halves up
  // the heroes offered to a player as "Who is your hero?": never an NPC or a monster, and not a hero the DM keeps
  const pickable = (sheets, dmNames) => heroes(sheets).filter(s => !(dmNames && dmNames.has(s.owner)));
  // the hero an NPC travels with; null for a plain NPC, and when that hero was deleted or is no longer a hero
  const companionHero = (s, sheets) => (role(s) === "npc" && s.companionOf && heroes(sheets).find(h => h.id === s.companionOf)) || null;
  const companions = (hero, sheets) => (sheets || []).filter(s => hero && isHero(hero) && (companionHero(s, sheets) || {}).id === hero.id);
  // the DM's list: every hero with its companions under it, then the other NPCs, then the monsters
  function groups(sheets) {
    const all = sheets || [];
    return {
      heroes: heroes(all).map(sheet => ({ sheet, companions: companions(sheet, all) })),
      npcs: all.filter(s => role(s) === "npc" && !companionHero(s, all)),
      monsters: all.filter(s => role(s) === "monster"),
    };
  }
  // players the game knows: connected right now, or the owner of a hero. Never a DM.
  function players(users, sheets) {
    const dms = new Set((users || []).filter(u => u.dm).map(u => u.name));
    const names = [...(users || []).map(u => u.name), ...heroes(sheets).map(s => s.owner)];
    return [...new Set(names.filter(n => n && !dms.has(n)))];
  }
  // What the builder adds for the DM's choice of "who is this for": { sheet: fields for the sheet, owner: the player's name or "" }.
  // A hero gets no role field at all, so a hero built by the DM is the same sheet a player would have made.
  function assign(target) {
    const t = target || {}, r = role({ role: t.role });
    if (r === "hero") return { sheet: {}, owner: String(t.owner || "").trim() };
    return { sheet: { role: r, ...(r === "npc" && t.companionOf ? { companionOf: t.companionOf } : {}) }, owner: "" };
  }
  // the kind of map token a sheet gets, and whether it starts hidden from the players (monsters do, like campaign monsters)
  const tokenFor = s => ({ kind: isHero(s) ? "player" : role(s), hidden: role(s) === "monster" });

  const api = { ROLES, LABELS, role, isHero, heroes, present, partyLevel, pickable, companionHero, companions, groups, players, assign, tokenFor };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SheetRoles = api;
})(this);
