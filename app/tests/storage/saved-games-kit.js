"use strict";
// Data folders of today's layout for the tests of the import, written by hand from the saves of earlier versions
// (tests/fixtures/saves). Not a test file.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const SAVES = path.join(__dirname, "../fixtures/saves");
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
const save = name => fs.readFileSync(path.join(SAVES, name + ".json"));
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
// what must never be in a report or a log
const SECRETS = { joinCode: "QX7RT9", otherCode: "ZZ8YY7", keyHash: sha("the key of the DM"), signIn: sha("a session"), chat: "Mira whispers about the bell" };
const VERSIONS = ["v0.4.0", "v0.5.0", "v0.6.0", "v0.7.0", "before-die-rename", "before-die-rename-finale", "before-discovered", "before-held-candy"]; // each a game of its own
const idOf = i => "g-0000000a" + String(i).padStart(2, "0");

const put = (dir, name, data, date = 1700000000000) => {
  const file = path.join(dir, ...name.split("/"));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data));
  fs.utimesSync(file, new Date(), new Date(date));
  return file;
};
const record = (id, more = {}) => ({ version: 1, id, name: "Night of " + id, layout: id === "main" ? "root" : "folder", mode: "play", campaign: { ref: "custom/lantern", title: "Lantern", schemaVersion: 1, templateVersion: 1, fingerprint: null },
  joinCode: SECRETS.joinCode, dmKeyHash: SECRETS.keyHash, createdAt: "2026-01-02T03:04:05.006Z", lastPlayedAt: null, ...more });
const asServer = value => JSON.stringify(value, null, 2) + "\n";
const setup = (map, more = {}) => ({ version: 1, map, vision: { ambient: "bright", walls: [], windows: [], lights: [] }, doorIds: [], lightIds: [], ...more });
const hero = (id, more = {}) => ({ version: 1, id, player: "Player One", gameName: "Night", updatedAt: "2026-01-02T03:04:05.006Z", picture: "", token: "", sheet: { id, name: "Mira", hpMax: 9 }, seen: { main: sha("m" + id) }, ...more });
const heroPath = id => "saved-heroes/" + sha(id).slice(0, 32) + ".json";
const setupPath = map => "map-configs/" + sha(map) + ".json";
const custom = (id, name, more = {}) => ({ id, kind: "item", name, text: "Made at the table.", creator: "Player One", ...more });

// One installation with everything: the first game at the root, and a game in a folder of its own for each earlier version's save.
function installation(dir) {
  const p = (name, data, date) => put(dir, name, data, date), hall = "/content/Lairs/images/00%20Hall%20map.png", mine = "/map-uploads/0123-My%20cave.png";
  const state = { ...JSON.parse(save("v0.7.0")), customContent: [custom("rope-aaaaaa", "Rope", { homemade: { by: ["Mira", null, -1.5] } })], tokens: [{ id: "t1", name: "Mira", url: "/uploads/ab12-mira%20%C3%A9.png" }, { id: "t2", name: "Gone", url: "/uploads/gone.png" }],
    chat: [{ who: "Mira", text: SECRETS.chat, to: ["Player Two"] }], laterField: { deep: [0, "", null, false, { "2": "b", "1": "a" }], "ключ": "\ud83d\ude00 \u0000 \u2028" } };
  p("state.json", state);
  p("games/main/game.json", asServer(record("main", { campaign: { ref: "mounted/hall", title: "Hall", templateVersion: null, fingerprint: "live" }, colour: { of: ["the", "cover"] } })));
  p("games/active.json", asServer({ id: idOf(2), at: "2026-02-03T04:05:06.007Z", because: "a field of later" }));
  p(setupPath(hall), setup(hall, { laterField: [1, 2.5, "\u00e9 e\u0301"] })); p(setupPath(mine), JSON.stringify(setup(mine), null, 4));
  p("map-names.json", { "0123-My cave.png": "My cave", "gone.png": "Not there \ud83d\ude00" });
  p("map-uploads/0123-My cave.png", PNG); p("uploads/ab12-mira \u00e9.png", PNG); p("uploads/a..b 'c' #1 %41.png", Buffer.concat([PNG, Buffer.from("x")])); p("uploads/empty.png", "");
  p("backups/game-2026-01-01T00-00-00-000Z.json", save("v0.5.0"), 1690000000000); p("backups/before-restore-2026-01-02T00-00-00-000Z.json", save("v0.4.0"), 1690000001000);
  p("backups/game-damaged.json", '{"half":'); p("state-before-reset-2026-01-03T00-00-00-000Z.json", save("before-held-candy"), 1690000002000);
  p("state.corrupt-2026-01-04T00-00-00-000Z.json", "\u0000\u0000");
  p("auth.json", { version: 1, players: [], sessions: [{ hash: SECRETS.signIn }] });
  fs.chmodSync(path.join(dir, "auth.json"), 0o600);
  const picture = sha(PNG) + ".png";
  p("saved-heroes/pictures/" + picture, PNG);
  p(heroPath("hero-1"), hero("hero-1", { picture, seen: { main: sha("a"), "g-deletedgam": sha("b") }, laterField: { a: 1 } }));
  p(heroPath("hero-2 \u00e9"), hero("hero-2 \u00e9", { player: "", gameName: "", sheet: {}, removed: true }));
  p("campaigns/custom/lantern/campaign.json", { version: 1, id: "lantern" }); p("campaigns/custom/old.old-01234567/campaign.json", { version: 1, id: "old" });
  p("notes of the owner.txt", "Do not lose this.");
  VERSIONS.forEach((name, i) => {
    const at = "games/" + idOf(i) + "/", more = name === "v0.6.0" ? { customContent: [custom("rope-aaaaaa", "Rope", { text: "Another rope." })] } : {};
    p(at + "state.json", more.customContent ? { ...JSON.parse(save(name)), ...more } : save(name), 1700000000000 + i);
    p(at + "game.json", asServer(record(idOf(i), { joinCode: i ? "ABCDE" + "23456789"[i] : SECRETS.otherCode })));
    p(at + "campaign/campaign.json", { version: 1, ruleset: "5e-2014", id: "lantern", title: "Lantern", features: {} });
    p(at + "campaign/Lairs/00 Hall.md", "# Hall\n"); p(at + "campaign/.hidden", "x");
  });
  // what a stopped server left of unfinished work: not data
  p("state.json.tmp", '{"to'); p("games/.new-g-0123456789/game.json", "{}"); p("games/" + idOf(0) + "/map-uploads/.map-upload-abc/x.png", PNG);
  return { hall, mine, state };
}
const LEFT_OUT = 3;
// a small one: the first game and one of its own folder
function small(dir) {
  put(dir, "state.json", save("v0.5.0")); put(dir, "games/main/game.json", asServer(record("main"))); put(dir, "games/active.json", asServer({ id: "main", at: "2026-02-03T04:05:06.007Z" }));
  put(dir, "games/" + idOf(1) + "/state.json", save("v0.4.0")); put(dir, "games/" + idOf(1) + "/game.json", asServer(record(idOf(1)))); put(dir, "games/" + idOf(1) + "/campaign/a.md", "a");
  put(dir, "uploads/a.png", PNG); put(dir, heroPath("hero-1"), hero("hero-1")); put(dir, setupPath("/content/x.png"), setup("/content/x.png")); put(dir, "map-names.json", { "a.png": "A" });
}

module.exports = { SECRETS, VERSIONS, LEFT_OUT, PNG, idOf, put, sha, save, record, asServer, setup, hero, heroPath, setupPath, custom, installation, small };
