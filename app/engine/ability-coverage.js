"use strict";
// Diabolic VTT - how far the game works each ability a hero can have, with no DM at the table. Nothing outside these lists:
//   auto    the sheet or the rules code works it out without anybody pressing anything
//   button  the hero's card (or a question that pops up) offers it, at the moment it can be used
//   story   the game does not work it; the reason is written here and in docs/ability-coverage.md
// A feature the builder can give must be in one of the lists (tests/ability-coverage.test.js). One that is not, such as a
// campaign's own, is "story": it is read on the sheet.
const list = s => new Set(s.trim().split(/\s+/));
const AUTO = list(`
  unarmored-defense extra-attack fast-movement unarmored-movement brutal-critical improved-divine-smite sneak-attack
  spellcasting pact-magic expertise jack-of-all-trades bonus-proficiencies bonus-proficiency draconic-resilience
  improved-critical superior-critical remarkable-athlete disciple-of-life aura-of-protection
  draconic-ancestry damage-resistance dwarven-resilience heavy-armor-speed dwarven-toughness relentless-endurance
  savage-attacks lucky high-elf-cantrip infernal-legacy skill-versatility
  danger-sense feral-instinct relentless-rage persistent-rage indomitable-might primal-champion mindless-rage
  song-of-rest font-of-inspiration magical-secrets superior-inspiration additional-magical-secrets destroy-undead
  blessed-healer supreme-healing beast-spells archdruid bonus-cantrip natural-recovery circle-spells natures-ward
  natures-sanctuary additional-fighting-style survivor slow-fall evasion purity-of-body diamond-soul perfect-self
  tranquility aura-of-courage oath-spells aura-of-devotion purity-of-spirit foe-slayer reliable-talent supreme-sneak
  slippery-mind elusive use-magic-device thiefs-reflexes sorcerous-restoration dragon-ancestor elemental-affinity
  mystic-arcanum-6th mystic-arcanum-7th mystic-arcanum-8th mystic-arcanum-9th expanded-spell-list dark-ones-blessing
  arcane-recovery sculpt-spells potent-cantrip empowered-evocation fey-ancestry gnome-cunning brave
`);
const BUTTON = list(`
  rage reckless-attack frenzy bardic-inspiration cutting-words channel-divinity turn-undead preserve-life second-wind
  action-surge martial-arts ki deflect-missiles stunning-strike divine-sense lay-on-hands divine-smite cunning-action
  uncanny-dodge breath-weapon intimidating-presence retaliation shelter-of-the-faithful countercharm peerless-skill
  divine-intervention druidic wild-shape indomitable stillness-of-mind empty-body open-hand-technique wholeness-of-body
  quivering-palm cleansing-touch sacred-weapon turn-the-unholy holy-nimbus primeval-awareness hide-in-plain-sight vanish
  hunters-prey multiattack superior-hunters-defense stroke-of-luck font-of-magic metamagic dragon-wings
  draconic-presence eldritch-invocations pact-boon eldritch-master dark-ones-own-luck fiendish-resilience
  hurl-through-hell stonecunning tinker
`);
// what is left to the table, each with why
const STORY = Object.freeze({
  "timeless-body": "Ageing does not happen in play.",
  "tongue-of-the-sun-and-moon": "Every creature already understands the hero's words here.",
  "divine-health": "The game has no diseases.",
  "favored-enemy": "Tracking and lore only; no number in a fight changes.",
  "natural-explorer": "Travel pace and foraging are not tracked.",
  "lands-stride": "Difficult ground is not lowered for one hero.",
  "ki-empowered-strikes": "Monsters' resistance to non-magic weapons is not tracked.",
  "feral-senses": "Attacks on unseen creatures are not rolled.",
  "defensive-tactics": "Steel Will works by itself; the other two choices are not tracked.",
  "thieves-cant": "A secret language: nothing to roll.",
  "blindsense": "Hidden creatures are found by searching.",
  "fast-hands": "Using objects and picking locks are not counted against the turn.",
  "second-story-work": "Climbing cost and jump length are not changed for one hero.",
  "spell-mastery": "The chosen spells still spend slots; the free casting is not tracked.",
  "signature-spells": "The chosen spells still spend slots; the free casting is not tracked.",
  "evocation-savant": "Copying spells costs nothing here.",
  "overchannel": "Maximum damage and its cost are not tracked.",
  "trance": "A long rest is one press for everybody.",
  "artificers-lore": "A bonus to some History checks; not told apart from others.",
  "halfling-nimbleness": "Tokens may already pass each other.",
  "naturally-stealthy": "Hiding behind a larger creature is not told apart from other cover."
});
// parts of a feature that works, which the game does more simply or not at all
const NOTES = Object.freeze({
  "destroy-undead": "judged by hit points, not by challenge rating",
  "wild-shape": "a short list of beasts",
  "metamagic": "quickened, empowered, twinned and heightened; careful, distant, extended and subtle change nothing here",
  "eldritch-invocations": "the at-will spells and the blast and blade ones; the rest are on the sheet",
  "indomitable-might": "saving throws and Athletics",
  "superior-hunters-defense": "Evasion and standing against the tide; uncanny dodge is offered when hit",
  "intimidating-presence": "frightens for two rounds",
  "divine-intervention": "heals every hero when it is heard"
});
// feats by name (the open rules list only Grappler; a campaign or a player's own sheet may name others)
const FEAT_AUTO = list("alert grappler observant polearm-master mobile heavy-armor-master war-caster");
const FEAT_BUTTON = list("crossbow-expert defensive-duelist dual-wielder great-weapon-master lucky sharpshooter sentinel shield-master");
const FEAT_STORY = Object.freeze({ charger: "The run-and-strike is not offered.", "mage-slayer": "Swinging at a caster is not offered." });
// spells cast in answer to something: each is offered when its moment comes
const REACTION_SPELLS = list("shield hellish-rebuke counterspell feather-fall");
// the fighting styles the sheet or the card works out
const STYLES = list("archery defense dueling two-weapon-fighting great-weapon-fighting protection");

const slug = s => String(s || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// "auto", "button" or "story"; null when the feature is in none of the lists
function listed(f) {
  const source = String((f && f.source) || ""), id = f && f.id;
  if (/feat/i.test(source)) { const name = slug(f.name); return FEAT_AUTO.has(name) ? "auto" : FEAT_BUTTON.has(name) ? "button" : Object.hasOwn(FEAT_STORY, name) ? "story" : null; }
  if (id === "divine-strike") return "auto";
  const chosen = JSON.stringify((f && f.choices) || []);
  if (id === "hunters-prey" && chosen.includes("colossus")) return "auto";
  if (id === "fighting-style" || id === "additional-fighting-style") {
    const picked = ((f && f.choices) || []).map(c => slug(typeof c === "string" ? c : c.id || c.name));
    return picked.every(p => STYLES.has(p)) ? "auto" : "story";
  }
  return AUTO.has(id) ? "auto" : BUTTON.has(id) ? "button" : Object.hasOwn(STORY, id) ? "story" : null;
}
const statusOf = f => listed(f) || "story";
const reason = f => (/feat/i.test(String(f.source)) ? FEAT_STORY[slug(f.name)] : STORY[f.id] || NOTES[f.id]) || "";
// a spell: "button" (offered with its slots, or when its moment comes), or "story"
const spellStatus = (id, time) => (time === "reaction" && !REACTION_SPELLS.has(id) ? "story" : "button");

module.exports = Object.freeze({ listed, statusOf, spellStatus, reason });
