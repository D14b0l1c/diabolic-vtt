"use strict";
// The beasts a druid may turn into here: a short list of SRD 5.1 (CC BY 4.0, see LICENSE-SRD.md) animals with their numbers.
const beast = (id, name, cr, level, ac, hp, speed, attacks, more = {}) => ({ id, name, cr, level, ac, hp, speed, attacks, ...more });
const bite = (hit, dmg, type = "piercing") => ({ name: "Bite", hit, dmg, type });
const BEASTS = Object.freeze([
  beast("cat", "Cat", 0, 2, 12, 2, 40, [{ name: "Claws", hit: 0, dmg: "1", type: "slashing" }], { sneaky: 4 }),
  beast("wolf", "Wolf", 0.25, 2, 13, 11, 40, [bite(4, "2d4+2")]),
  beast("boar", "Boar", 0.25, 2, 11, 11, 40, [{ name: "Tusk", hit: 3, dmg: "1d6+1", type: "slashing" }]),
  beast("black-bear", "Black Bear", 0.5, 4, 11, 19, 40, [bite(3, "1d6+2"), { name: "Claws", hit: 3, dmg: "2d4+2", type: "slashing" }]),
  beast("warhorse", "Warhorse", 0.5, 4, 11, 19, 60, [{ name: "Hooves", hit: 6, dmg: "2d6+4", type: "bludgeoning" }]),
  beast("brown-bear", "Brown Bear", 1, 8, 11, 34, 40, [bite(5, "1d8+4"), { name: "Claws", hit: 5, dmg: "2d6+4", type: "slashing" }]),
  beast("dire-wolf", "Dire Wolf", 1, 8, 14, 37, 50, [bite(5, "2d6+3")]),
  beast("giant-eagle", "Giant Eagle", 1, 8, 13, 26, 80, [{ name: "Beak", hit: 5, dmg: "1d6+3", type: "piercing" }, { name: "Talons", hit: 5, dmg: "2d6+3", type: "slashing" }], { flies: true })
]);
const forLevel = level => BEASTS.filter(b => level >= b.level);
module.exports = Object.freeze({ BEASTS, forLevel });
