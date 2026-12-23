"use strict";
// Diabolic VTT - how far the game understands each ability a hero can have. Three lists, and nothing outside them:
//   auto    the sheet or the rules code works it out without anybody pressing anything
//   button  the hero's card offers it, at the moment it can be used
//   ask     not yet understood: the card shows it by name with "Ask the DM" (or "Use", when its uses are counted)
// A feature the builder can give must be in one of the lists (tests/ability-coverage.test.js). One that is not, such as a
// campaign's own, is still shown to the player as "ask".
const list = s => new Set(s.trim().split(/\s+/));
const AUTO = list(`
  unarmored-defense extra-attack fast-movement unarmored-movement brutal-critical improved-divine-smite sneak-attack
  spellcasting pact-magic expertise jack-of-all-trades bonus-proficiencies bonus-proficiency draconic-resilience
  improved-critical superior-critical remarkable-athlete disciple-of-life aura-of-protection
  draconic-ancestry damage-resistance dwarven-resilience heavy-armor-speed dwarven-toughness relentless-endurance
  savage-attacks lucky high-elf-cantrip infernal-legacy skill-versatility
`);
const BUTTON = list(`
  rage reckless-attack frenzy bardic-inspiration cutting-words channel-divinity turn-undead preserve-life second-wind
  action-surge martial-arts ki deflect-missiles stunning-strike divine-sense lay-on-hands divine-smite cunning-action
  uncanny-dodge breath-weapon
`);
// divine-strike is one name for two things: the Life cleric's is rolled by itself
const ASK = list(`
  danger-sense feral-instinct relentless-rage persistent-rage indomitable-might primal-champion mindless-rage
  intimidating-presence retaliation shelter-of-the-faithful song-of-rest font-of-inspiration countercharm magical-secrets
  superior-inspiration additional-magical-secrets peerless-skill destroy-undead divine-intervention blessed-healer
  supreme-healing druidic wild-shape timeless-body beast-spells archdruid bonus-cantrip natural-recovery circle-spells
  lands-stride natures-ward natures-sanctuary fighting-style indomitable additional-fighting-style survivor slow-fall
  ki-empowered-strikes evasion stillness-of-mind purity-of-body tongue-of-the-sun-and-moon diamond-soul empty-body
  perfect-self open-hand-technique wholeness-of-body tranquility quivering-palm divine-health aura-of-courage
  cleansing-touch oath-spells sacred-weapon turn-the-unholy aura-of-devotion purity-of-spirit holy-nimbus favored-enemy
  natural-explorer primeval-awareness hide-in-plain-sight vanish feral-senses foe-slayer hunters-prey defensive-tactics
  multiattack superior-hunters-defense thieves-cant evasion reliable-talent blindsense slippery-mind elusive stroke-of-luck
  fast-hands second-story-work supreme-sneak use-magic-device thiefs-reflexes font-of-magic metamagic
  sorcerous-restoration dragon-ancestor elemental-affinity dragon-wings draconic-presence eldritch-invocations pact-boon
  mystic-arcanum-6th mystic-arcanum-7th mystic-arcanum-8th mystic-arcanum-9th eldritch-master expanded-spell-list
  dark-ones-blessing dark-ones-own-luck fiendish-resilience hurl-through-hell arcane-recovery spell-mastery
  signature-spells evocation-savant sculpt-spells potent-cantrip empowered-evocation overchannel stonecunning
  fey-ancestry trance gnome-cunning artificers-lore tinker brave halfling-nimbleness naturally-stealthy
`);
// feats by name (the open rules list only Grappler; a campaign or a player's own sheet may name others)
const FEAT_AUTO = list("alert grappler observant polearm-master");
const FEAT_BUTTON = list("crossbow-expert defensive-duelist dual-wielder great-weapon-master lucky sharpshooter");
const FEAT_ASK = list("mobile sentinel shield-master war-caster charger heavy-armor-master mage-slayer");
// spells cast in answer to something that the card offers by itself; other reactions are asked of the DM
const REACTION_SPELLS = list("shield hellish-rebuke");
// the fighting styles the sheet or the card works out
const STYLES = list("archery defense dueling two-weapon-fighting");

const slug = s => String(s || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// "auto", "button" or "ask"; null when the feature is in none of the lists
function listed(f) {
  const source = String((f && f.source) || ""), id = f && f.id;
  if (/feat/i.test(source)) { const name = slug(f.name); return FEAT_AUTO.has(name) ? "auto" : FEAT_BUTTON.has(name) ? "button" : FEAT_ASK.has(name) ? "ask" : null; }
  const chosen = JSON.stringify((f && f.choices) || []);
  if (id === "divine-strike") return source.includes("cleric") ? "auto" : "ask";
  if (id === "hunters-prey" && chosen.includes("colossus")) return "auto";
  if (id === "fighting-style" || id === "additional-fighting-style") {
    const picked = ((f && f.choices) || []).map(c => slug(typeof c === "string" ? c : c.id || c.name));
    return picked.length && picked.every(p => STYLES.has(p)) ? "auto" : "ask";
  }
  return AUTO.has(id) ? "auto" : BUTTON.has(id) ? "button" : ASK.has(id) ? "ask" : null;
}
const statusOf = f => listed(f) || "ask";
// a spell: "button" (offered with its slots), or "ask"
const spellStatus = (id, time) => (time === "reaction" && !REACTION_SPELLS.has(id) ? "ask" : "button");

module.exports = Object.freeze({ listed, statusOf, spellStatus });
