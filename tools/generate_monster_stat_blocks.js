"use strict";
// Generated references use the shared scaling engine, not independent formulas.
const fs = require("node:fs");
const path = require("node:path");
const Scaling = require("../app/client/scaling.js");
const ROOT = path.resolve(__dirname, "..");
const PACK = path.join(ROOT, "campaigns", "halloween-haunted-mansion");
const DIR = "Monsters/Stat Blocks";
const INDEX = "DM Secrets/Monster Stat Blocks.md";
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const signed = n => n >= 0 ? "+" + n : String(n);
const front = "---\ntype: generated-reference\naudience: dm\ntags:\n  - audience/dm\n  - campaign/halloween-haunted-mansion\n---\n";
const fileName = p => p.name + " - Stat Blocks.md";
const formatList = a => Array.isArray(a) && a.length ? a.join(", ") : "None listed";
function meta(note, key) {
  const m = note.match(new RegExp("^" + key + ':\\s*"([^"\\n]+)"\\s*$', "m"));
  if (!m) throw new Error("Missing canonical " + key);
  return m[1];
}
function baseLine(note, key) {
  const m = note.match(new RegExp("^[-*] \\*\\*" + key + ":\\*\\* (.+)$", "m"));
  return m ? m[1].trim() : "";
}
function render(p, note) {
  const creature = meta(note, "creature"), speed = meta(note, "speed"), lair = meta(note, "lair");
  const senses = baseLine(note, "Senses").replace(/,?\s*Passive Perception\s+\d+/gi, "").trim().replace(/^;\s*/, "");
  const languages = baseLine(note, "Languages");
  const lines = [front + "# " + p.name + " — printable stat blocks", "",
    "**DM only. Generated; do not edit.** Source: [[" + p.name + "]]. Lair: " + lair + ".",
    "Choose the section for the locked highest active hero level (L). Keep a separate HP record per monster. Apply the shared crushed Trick ledger once after scaling under [[Candy Adjudication]]. Read the room note for terrain, twists, encounter-wide limits and tactics.",
    "Movement and senses quote the canonical reference, including level qualifiers. Never grant a higher-level mode, sense or defense before its unlock. Level-gated defenses appear in unlocked traits. H = half L rounded up. H d6 means H six-sided dice; 2H d10 means twice H ten-sided dice. Special actions replace the Attack action unless specified otherwise.", ""];
  for (let L = 1; L <= 20; L++) {
    const s = Scaling.build(p, L);
    lines.push("## " + p.name + " — Level " + L, "", "*" + creature + "*", "",
      "**L " + L + " · H " + s.H + " · Tier " + s.T + " · PB " + signed(s.pb) + "**", "",
      "| HP | AC | Attack | Save DC | Normal hit damage | Attacks per Attack action | Initiative |",
      "|---:|---:|---:|---:|---|---:|---:|",
      "| " + s.hp + " | " + s.ac + " | " + signed(s.atk) + " | " + s.dc + " | " + s.dmg + " | " + s.attacks + " | " + signed(s.init) + " |", "",
      "| Ability | STR | DEX | CON | INT | WIS | CHA |",
      "|---|---:|---:|---:|---:|---:|---:|",
      "| Score | " + ABIL.map(k => s.abil[k]).join(" | ") + " |",
      "| Modifier | " + ABIL.map(k => signed(Scaling.mod(s.abil[k]))).join(" | ") + " |",
      "| Saving throw | " + ABIL.map(k => signed(s.saves[k])).join(" | ") + " |", "",
      "- **Skills:** " + (s.skills.length ? s.skills.map(x => x.name + " " + signed(x.bonus)).join(", ") : "None proficient listed") + ".",
      "- **Passive Perception:** " + s.passive + ".",
      "- **Movement reference:** " + speed + ".",
      ...(senses ? ["- **Other senses (level qualifiers apply):** " + senses + "."] : []),
      ...(languages ? ["- **Languages:** " + languages + "."] : []),
      "- **Base condition immunities:** " + formatList(s.defenses.conditionImmunities) + ".",
      "- **Base damage immunities:** " + formatList(s.defenses.damageImmunities) + ".",
      "- **Base damage resistances:** " + formatList(s.defenses.resistances) + ".",
      "- **Base vulnerabilities:** " + formatList(s.defenses.vulnerabilities) + ".",
      "- **Special dice:** H d10 = " + s.special + "; 2H d10 = " + s.big + " (only when an ability specifies these dice).", "",
      "### Unlocked abilities (including level-gated defenses)", "");
    for (const a of s.abilities) lines.push("- **L" + a.level + " — " + a.name + " (" + a.kind + "):** " + a.description);
    if (s.spells) {
      lines.push("", "### Spell budget", "", "Casting ability: " + s.spells.ability.toUpperCase() + ". Maximum spell level: " + s.spells.maxSpellLevel + "; leveled uses: " + s.spells.uses + ". Follow profile concentration and shared control limits and 2014 spell text. Cantrips do not spend leveled uses.", "");
      for (const spell of s.spells.list) lines.push("- " + spell.name + " — " + (spell.spellLevel === 0 ? "cantrip" : "spell level " + spell.spellLevel));
    }
    lines.push("", "**At the table:** ID ____ | HP ____ / ____ | shared Trick adjustments ____ | uses / recharge ____ | conditions / expiry ____", "", "---", "");
  }
  return lines.join("\n");
}
function indexText(profiles) {
  const lines = [front + "# Monster Stat Blocks", "",
    "**DM only.** Printable or saved copies work without Diabolic VTT. This generated reference provides 20 creatures × 20 levels = 400 precomputed blocks. Select the locked level; apply shared Tricks once. The same scaling function as the VTT produces every row.",
    "Print the relevant creature level section or keep the full local file. Use the current lair's encounter rules, creature note and ordinary 2014 spell text. See [[Tabletop Play Sheets]].", "", "## Creature directory", ""];
  for (const p of profiles) lines.push("- [" + p.name + " — levels 1–20](../Monsters/Stat%20Blocks/" + encodeURIComponent(fileName(p)) + ")");
  lines.push("", "## Maintenance", "", "Edit the canonical creature note or machine profile, not generated references. From the repository root run node tools/generate_monster_stat_blocks.js and commit changed output. CI verifies freshness with --check.", "");
  return lines.join("\n");
}
function main() {
  const check = process.argv.includes("--check");
  if (process.argv.slice(2).some(a => a !== "--check")) throw new Error("Usage: node tools/generate_monster_stat_blocks.js [--check]");
  const profiles = fs.readdirSync(path.join(ROOT, "app", "monster-profiles")).filter(f => f.endsWith(".json")).sort()
    .map(f => JSON.parse(fs.readFileSync(path.join(ROOT, "app", "monster-profiles", f), "utf8")));
  if (profiles.length !== 20 || new Set(profiles.map(p => p.name)).size !== 20) throw new Error("Expected twenty distinct Halloween profiles");
  const outputs = new Map([[INDEX, indexText(profiles)]]);
  for (const p of profiles) {
    const note = fs.readFileSync(path.join(PACK, "Monsters", p.name + ".md"), "utf8");
    // the shared summoned-ally stats: plain words in the profile (the tabletop shows them as they are), a link in the printed note
    outputs.set(path.join(DIR, fileName(p)), render(p, note).split("the shared summoned-ally stats").join("the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]]"));
  }
  const existing = fs.existsSync(path.join(PACK, DIR)) ? fs.readdirSync(path.join(PACK, DIR)).filter(f => f.endsWith(" - Stat Blocks.md")) : [];
  const allowed = new Set(profiles.map(fileName));
  if (existing.some(f => !allowed.has(f))) throw new Error("Orphaned generated stat blocks; review removal explicitly");
  let stale = false;
  for (const [rel, content] of outputs) {
    const file = path.join(PACK, rel);
    if (check) {
      if (!fs.existsSync(file) || fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") !== content) {
        console.error("Stale monster stat reference: " + rel); stale = true;
      }
    } else {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content, "utf8");
    }
  }
  if (stale) process.exitCode = 1;
  else console.log((check ? "Verified" : "Generated") + " 400 monster stat blocks in 20 files and one index.");
}
module.exports = {render, indexText, fileName};
if (require.main === module) main();
