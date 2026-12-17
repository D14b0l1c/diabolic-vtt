"""tools/package_campaign.py on a synthetic pack, and on the repository's own Halloween and Winter Wonderland packs. Run from the repository root:
python -I -m unittest discover -s tools/tests

A synthetic repository is laid out as <root>/campaigns/<slug>/ with the licence notices in <root>, as the real one is.
Every name in it is made up.
"""
import hashlib, os, shutil, sys, tempfile, unittest, zipfile

import vault_fixture as fx

sys.path.insert(0, fx.TOOLS)
import package_campaign as pc  # noqa: E402
import validate_public as vp  # noqa: E402

REPO = os.path.dirname(fx.TOOLS)
DM = "---\naudience: dm\n---\n"
PLAYER = "---\naudience: player\n---\n"


def raw(path):
    with open(path, "rb") as f:
        return f.read()


def files_of(root):
    return sorted(rel for _, rel in vp._walk(root))


class PackCase(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="package-test-")
        self.pack = os.path.join(self.root, "campaigns", "test-manor")
        self.out = os.path.join(self.root, "out")
        os.makedirs(self.out)
        for name in pc.NOTICES:
            fx.write(os.path.join(self.root, name), "Notice " + name + "\n")
        self.put("README.md", "---\naudience: public\n---\n# Test Manor\n\n![Test Manor](Handouts/Cover.webp)\n\n"
                              "[Player Guide](Player%20Guide/Player%20Guide.md) [DM Guide](DM%20Secrets/DM%20Guide.md)\n")
        self.put("00 Campaign Home.md", DM + "# Home\n\n[[DM Guide]] [[Player Guide]] [[01 Hall]] [[Ogre]]\n")
        self.put("DM Secrets/DM Guide.md", DM + "# DM Guide\n\nThe butler did it. [[01 Hall]]\n")
        self.put("Lairs/01 Hall.md", DM + "# Hall\n\n![[01 Hall map.webp]] [[Ogre]]\n")
        self.put("Lairs/images/01 Hall map.webp", "hall-map")
        self.put("Monsters/Ogre.md", DM + "# Ogre\n\n![[Ogre.webp]] [[01 Hall]]\n")
        self.put("Monsters/images/Ogre.webp", "ogre")
        self.put("Player Guide/Player Guide.md", PLAYER + "# Player Guide\n\nBring dice. ![[Sweet.webp|160]]\n\nSee [[Table Rules]].\n")
        self.put("Player Guide/Table Rules.md", PLAYER + "# Table Rules\n\n![card](../Handouts/images/Sour.webp)\n")
        self.put("Handouts/Cover.webp", "cover")
        self.put("Handouts/images/Sweet.webp", "sweet")
        self.put("Handouts/images/Sour.webp", "sour")
        self.put("Handouts/images/Secret Power.webp", "hidden-power")
        self.put("Handouts/Powers.md", DM + "# Powers\n\n![[Secret Power.webp]]\n")
        self.put("content/theme.json", "{}\n")

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def put(self, rel, text):
        fx.write(os.path.join(self.pack, rel), text)

    def build(self, audience, **kw):
        return pc.package(self.pack, audience, self.out, log=lambda *_: None, **kw)

    def refused(self, audience, **kw):
        with self.assertRaises(pc.PackageError) as c:
            self.build(audience, **kw)
        return str(c.exception)


class DmPackage(PackCase):
    def test_it_holds_every_file_of_the_pack_and_the_licence_notices(self):
        r = self.build("dm")
        got = files_of(r["folder"])
        self.assertEqual(got, sorted(files_of(self.pack) + ["Licenses/" + n for n in pc.NOTICES]))
        self.assertEqual(r["files"], len(got))
        self.assertEqual([str(p) for p in vp.validate(r["folder"])], [])
        self.assertIsNone(r["zip"])
        self.assertFalse(os.path.exists(os.path.join(self.out, "test-manor-dm.zip")))

    def test_the_zip_holds_the_same_files_under_one_folder_and_is_the_same_bytes_every_time(self):
        r = self.build("dm", make_zip=True)
        with zipfile.ZipFile(r["zip"]) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(sorted(z.namelist()), ["test-manor-dm/" + f for f in files_of(r["folder"])])
            self.assertEqual(z.read("test-manor-dm/Lairs/images/01 Hall map.webp"), b"hall-map")
        first = hashlib.sha256(raw(r["zip"])).hexdigest()
        self.assertEqual(r["zip_bytes"], os.path.getsize(r["zip"]))
        shutil.rmtree(r["folder"])
        os.remove(r["zip"])
        os.utime(os.path.join(self.pack, "Lairs", "01 Hall.md"), (1_700_000_000, 1_700_000_000))
        again = self.build("dm", make_zip=True)
        self.assertEqual(hashlib.sha256(raw(again["zip"])).hexdigest(), first)

    def test_private_names_and_pdfs_are_never_packaged(self):
        self.put("Characters/Heroes/Hero Alpha.md", "# Hero Alpha\n")
        self.put("Planning/Sessions/Session 1.md", "# Session 1\n")
        self.put("Rulebooks/Core.pdf", "pdf")
        self.put("Handouts/Scan.pdf", "pdf")
        self.put("DM Secrets/Draft.md", "---\nprivate: true\n---\n# Draft\n")
        self.put(".obsidian/app.json", "{}\n")
        self.put("Planning/Release Review.md", DM + "# Release Review\n")
        got = files_of(self.build("dm")["folder"])
        for rel in got:
            self.assertNotRegex(rel, r"Heroes|Sessions|Rulebooks|\.pdf$|Draft|\.obsidian")
        self.assertIn("Planning/Release Review.md", got)

    def test_a_package_that_fails_the_checks_is_deleted(self):
        self.put("DM Secrets/DM Guide.md", DM + "# DM Guide\n\n[[Nowhere]]\n")
        self.assertIn("LINK", self.refused("dm", make_zip=True))
        self.assertEqual(os.listdir(self.out), [])

    def test_a_forbidden_word_or_a_hero_name_stops_the_package(self):
        self.put("DM Secrets/DM Guide.md", DM + "# DM Guide\n\n" + fx.SECRET + " lives here with Hero Alpha.\n")
        self.assertIn("WORD", self.refused("dm", words=[fx.SECRET]))
        self.assertIn("HERO", self.refused("dm", heroes=["Hero Alpha"]))
        self.assertEqual(os.listdir(self.out), [])

    def test_flags_stop_the_package_only_when_strict(self):
        self.put("DM Secrets/DM Guide.md", DM + "# DM Guide\n\nNote:  grouped\n")
        self.assertIn("SCRUB", self.refused("dm", strict=True))
        self.assertEqual(self.build("dm")["flags"], 1)

    def test_an_existing_package_is_never_overwritten(self):
        first = self.build("dm")
        fx.write(os.path.join(first["folder"], "mine.txt"), "keep")
        self.assertIn("already holds", self.refused("dm"))
        self.assertTrue(os.path.isfile(os.path.join(first["folder"], "mine.txt")))
        fx.write(os.path.join(self.out, "test-manor-player.zip"), "keep")
        self.assertIn("already holds", self.refused("player", make_zip=True))
        self.assertEqual(raw(os.path.join(self.out, "test-manor-player.zip")), b"keep")
        self.assertFalse(os.path.exists(os.path.join(self.out, "test-manor-player")))

    def test_missing_licence_notices_stop_the_package(self):
        os.remove(os.path.join(self.root, pc.NOTICES[0]))
        self.assertIn("licence notices", self.refused("dm"))


class PlayerPackage(PackCase):
    def test_it_holds_only_the_player_notes_their_pictures_the_cover_a_start_page_and_the_notices(self):
        r = self.build("player", make_zip=True)
        self.assertEqual(files_of(r["folder"]), [
            "Handouts/Cover.webp", "Handouts/images/Sour.webp", "Handouts/images/Sweet.webp",
            "Licenses/LICENSE-CONTENT", "Licenses/LICENSE-SRD.md",
            "Player Guide/Player Guide.md", "Player Guide/Table Rules.md", "README.md"])
        self.assertEqual([str(p) for p in vp.validate(r["folder"])], [])
        self.assertEqual(pc.spoilers(r["folder"]), [])
        start = vp._read(os.path.join(r["folder"], "README.md"))
        self.assertIn("# Test Manor: player package", start)
        self.assertIn("![Test Manor](Handouts/Cover.webp)", start)
        self.assertIn("[Player Guide](Player%20Guide/Player%20Guide.md)", start)
        self.assertIn("[Table Rules](Player%20Guide/Table%20Rules.md)", start)
        self.assertNotIn("DM Guide", start)
        with zipfile.ZipFile(r["zip"]) as z:
            self.assertEqual(sorted(z.namelist()), ["test-manor-player/" + f for f in files_of(r["folder"])])

    def test_no_dm_text_reaches_it(self):
        r = self.build("player")
        for path, rel in vp._walk(r["folder"]):
            data = raw(path)
            for secret in (b"butler did it", b"ogre", b"Ogre", b"hidden-power", b"hall-map"):
                self.assertNotIn(secret, data, rel)

    def test_a_player_note_that_links_a_dm_note_stops_the_package(self):
        self.put("Player Guide/Player Guide.md", PLAYER + "# Player Guide\n\nAsk about the [[Ogre]].\n")
        message = self.refused("player")
        self.assertIn("Player Guide/Player Guide.md:6: [[Ogre]] opens a note that is not for players", message)
        self.assertEqual(os.listdir(self.out), [])

    def test_a_relative_link_to_a_dm_note_and_a_link_to_nothing_stop_it_too(self):
        self.put("Player Guide/Table Rules.md", PLAYER + "# Table Rules\n\n[guide](../DM%20Secrets/DM%20Guide.md) [[Nowhere]]\n")
        message = self.refused("player")
        self.assertIn("(../DM%20Secrets/DM%20Guide.md) opens a note that is not for players", message)
        self.assertIn("[[Nowhere]] leads to no file of the pack", message)

    def test_a_note_without_an_audience_is_not_a_player_note(self):
        self.put("Player Guide/Extra.md", "# Extra\n")
        self.put("Player Guide/Public.md", "---\naudience: public\n---\n# Public\n")
        got = files_of(self.build("player")["folder"])
        self.assertNotIn("Player Guide/Extra.md", got)
        self.assertNotIn("Player Guide/Public.md", got)

    def test_a_pack_without_player_notes_is_refused(self):
        os.remove(os.path.join(self.pack, "Player Guide", "Player Guide.md"))
        os.remove(os.path.join(self.pack, "Player Guide", "Table Rules.md"))
        self.assertIn("audience: player", self.refused("player"))

    def test_a_private_player_note_stays_out(self):
        self.put("Player Guide/Heroes/Hero Alpha.md", PLAYER + "# Hero Alpha\n")
        self.assertNotIn("Player Guide/Heroes/Hero Alpha.md", files_of(self.build("player")["folder"]))


class Audience(unittest.TestCase):
    def test_audience_is_read_from_the_front_matter_only(self):
        self.assertEqual(pc.audience_of("---\ntype: guide\naudience: player\n---\n# x\n"), "player")
        self.assertEqual(pc.audience_of('---\naudience: "DM"\n---\n'), "dm")
        self.assertIsNone(pc.audience_of("# x\n\naudience: player\n"))
        self.assertIsNone(pc.audience_of("---\ntags:\n  - audience/player\n---\n"))


class CommandLine(PackCase):
    def test_exit_codes_and_report(self):
        import contextlib, io
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = pc.main([self.pack, "--audience", "player", "--out", os.path.join(self.root, "new-out"), "--zip"])
        self.assertEqual(code, 0)
        self.assertIn("PACKAGE test-manor-player: 8 files", buf.getvalue())
        self.assertTrue(os.path.isfile(os.path.join(self.root, "new-out", "test-manor-player.zip")))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = pc.main([self.pack, "--audience", "player", "--out", os.path.join(self.root, "new-out")])
        self.assertEqual(code, 1)
        self.assertIn("PACKAGE FAILED", buf.getvalue())


class HalloweenPack(unittest.TestCase):
    """The repository's own pack: both packages build, and the player package is the player notes and their pictures."""
    PACK = os.path.join(REPO, "campaigns", "halloween-haunted-mansion")

    def setUp(self):
        self.out = tempfile.mkdtemp(prefix="package-halloween-")

    def tearDown(self):
        shutil.rmtree(self.out, ignore_errors=True)

    def test_the_player_package_has_no_dm_note_and_no_dm_picture(self):
        r = pc.package(self.PACK, "player", self.out, log=lambda *_: None, strict=True)
        got = files_of(r["folder"])
        notes = [f for f in got if f.endswith(".md") and f != "README.md" and not f.startswith("Licenses/")]
        self.assertIn("Player Guide/Player's Guide.md", notes)
        for rel in notes:
            self.assertEqual(pc.audience_of(vp._read(os.path.join(self.PACK, rel))), "player", rel)
        for rel in got:
            self.assertNotRegex(rel, r"^(Lairs|Monsters|DM Secrets|Villain|NPCs|Locations|Planning|Templates|content)/")
            self.assertNotRegex(rel, r"(?i)essence|map\.|token")
        names = [os.path.splitext(f)[0] for f in os.listdir(os.path.join(self.PACK, "Monsters")) if f.endswith(".md")]
        names += [f[3:-3] for f in os.listdir(os.path.join(self.PACK, "Lairs")) if f.endswith(".md") and not f.startswith("00")]
        self.assertGreaterEqual(len(names), 40)
        for rel in notes + ["README.md"]:
            text = vp._read(os.path.join(r["folder"], rel))
            for name in names:
                self.assertNotIn(name, text, f"{rel} names {name}")

    def test_the_dm_package_is_the_whole_pack_with_the_notices(self):
        r = pc.package(self.PACK, "dm", self.out, log=lambda *_: None, strict=True)
        got = set(files_of(r["folder"]))
        self.assertEqual(got - set(pc.public_files(self.PACK)), {"Licenses/" + n for n in pc.NOTICES})
        self.assertEqual(set(pc.public_files(self.PACK)) - got, set())
        for rel in ("00 Campaign Home.md", "DM Secrets/First-Time Dungeon Master Guide.md", "Templates/Tabletop Play Sheets.md",
                    "DM Secrets/Monster Stat Blocks.md", "Player Guide/Player's Guide.md"):
            self.assertIn(rel, got)


class WinterWonderlandPack(unittest.TestCase):
    """The repository's Winter Wonderland pack: both packages build, the DM package holds what the tabletop plays, and the
    player package is the player notes and the pictures they show."""
    PACK = os.path.join(REPO, "campaigns", "winter-wonderland")

    def setUp(self):
        self.out = tempfile.mkdtemp(prefix="package-winter-")

    def tearDown(self):
        shutil.rmtree(self.out, ignore_errors=True)

    def test_the_dm_package_is_the_whole_pack_with_the_notices(self):
        r = pc.package(self.PACK, "dm", self.out, log=lambda *_: None, strict=True)
        got = set(files_of(r["folder"]))
        self.assertEqual(got - set(pc.public_files(self.PACK)), {"Licenses/" + n for n in pc.NOTICES})
        self.assertEqual(set(pc.public_files(self.PACK)) - got, set())
        for rel in ("00 Campaign Home.md", "README.md", "campaign.json", "content/area-events.json", "content/game-start.json",
                    "content/room-checks.json", "content/room-scenes.json", "content/theme.json", "Player Guide/Player Guide.md",
                    "DM Secrets/First-Time DM Guide - Winter Wonderland.md", "Maps/Map index.md"):
            self.assertIn(rel, got)
        # what a game of the pack needs: a room setup for every map but the two navigation overviews, the creature profiles
        maps = [f for f in got if f.startswith("Lairs/images/") and f.endswith(" map.webp")]
        setups = [f for f in got if f.startswith("content/map-configs/") and f.endswith(".json")]
        profiles = [f for f in got if f.startswith("content/monster-profiles/") and f.endswith(".json")]
        self.assertGreaterEqual(len(maps), 31)
        self.assertEqual(len(setups), len(maps) - 2)
        self.assertGreaterEqual(len(profiles), 23)
        self.assertFalse([f for f in got if f.lower().endswith(".pdf")], "no rulebook file is packaged")

    def test_the_player_package_has_no_dm_note_and_no_dm_picture(self):
        r = pc.package(self.PACK, "player", self.out, log=lambda *_: None, strict=True)
        got = files_of(r["folder"])
        notes = [f for f in got if f.endswith(".md") and f != "README.md" and not f.startswith("Licenses/")]
        self.assertIn("Player Guide/Player Guide.md", notes)
        for rel in notes:
            self.assertEqual(pc.audience_of(vp._read(os.path.join(self.PACK, rel))), "player", rel)
        self.assertEqual(pc.spoilers(r["folder"]), [])
        for rel in got:
            self.assertNotRegex(rel, r"^(Lairs|Monsters|DM Secrets|NPCs|Locations|Library|Planning|Templates|Relics|Feats|Magic|Mechanics|content)/")
            self.assertNotRegex(rel, r"(?i)map\.|token|campaign\.json")
        # no creature of the pack is named to the players before the table meets it
        names = [os.path.splitext(f)[0] for f in os.listdir(os.path.join(self.PACK, "content", "monster-profiles")) if f.endswith(".json")]
        self.assertGreaterEqual(len(names), 23)
        for rel in notes + ["README.md"]:
            text = vp._read(os.path.join(r["folder"], rel))
            for name in names:
                self.assertNotIn(name, text, f"{rel} names {name}")


if __name__ == "__main__":
    unittest.main()
