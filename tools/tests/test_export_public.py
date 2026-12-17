"""tools/export_public.py on synthetic vaults. Run from the repository root:
python -I -m unittest discover -s tools/tests
"""
import json, os, shutil, subprocess, sys, tempfile, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # also when run on its own, isolated, to --freeze
import vault_fixture as fx  # noqa: E402

sys.path.insert(0, fx.TOOLS)
import export_public  # noqa: E402

FROZEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "expected_halloween_export.json")
FROZEN_WINTER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "expected_winter_wonderland_export.json")
WINTER_PROFILE = os.path.join(fx.TOOLS, "publication-profiles", "winter-wonderland.json")
REPO = os.path.dirname(fx.TOOLS)
# an export written with a profile's "obsidian" settings has these in the platform's line endings
PLATFORM_NEWLINES = (".obsidian/app.json", ".obsidian/bookmarks.json")


def frozen_form(tree):
    """An export as JSON can hold it: folders as null, text files as text (\\r\\n kept), other files as {"hex": ...}."""
    out = {}
    for rel, data in tree.items():
        if data is None:
            out[rel] = None
            continue
        if rel in PLATFORM_NEWLINES:
            data = data.replace(b"\r\n", b"\n")
        try:
            out[rel] = data.decode("utf-8")
        except UnicodeDecodeError:
            out[rel] = {"hex": data.hex()}
    return out


def freeze():
    """Write expected_halloween_export.json and expected_winter_wonderland_export.json from the current exporter (only
    after checking its output by hand)."""
    frozen = {}
    for key, readme in (("default", False), ("readme", True)):
        tmp = tempfile.mkdtemp(prefix="export-freeze-")
        try:
            fx.halloween_vault(os.path.join(tmp, "vault"), readme=readme)
            out = os.path.join(tmp, "out")
            code = export_public.export(os.path.join(tmp, "vault"), fx.CAMPAIGN, out, fx.scrub_file(tmp), log=lambda s: None)
            assert code == 0, "the export failed"
            frozen[key] = frozen_form(fx.tree(out))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    with open(FROZEN, "w", encoding="utf-8", newline="\n") as f:
        json.dump(frozen, f, indent=1, ensure_ascii=False, sort_keys=True)
        f.write("\n")
    tmp = tempfile.mkdtemp(prefix="export-freeze-")
    try:
        fx.winter_vault(os.path.join(tmp, "vault"))
        out = os.path.join(tmp, "out")
        code = export_public.export(os.path.join(tmp, "vault"), fx.WINTER, out, fx.scrub_file(tmp),
                                    export_public.load_profile(WINTER_PROFILE), log=lambda s: None)
        assert code == 0, "the Winter Wonderland export failed"
        winter = frozen_form(fx.tree(out))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    with open(FROZEN_WINTER, "w", encoding="utf-8", newline="\n") as f:
        json.dump(winter, f, indent=1, ensure_ascii=False, sort_keys=True)
        f.write("\n")


def run(vault, campaign, out, scrub, profile=None, dry_run=False, strict=False, prune_unknown=False):
    """(exit code, printed lines) of one export."""
    lines = []
    code = export_public.export(vault, campaign, out, scrub, profile, dry_run, strict, log=lines.append, prune_unknown=prune_unknown)
    return code, "\n".join(lines)


def snapshot(root):
    """{relative path: (bytes, mtime_ns)} for every file and folder under root (folders: (None, None))."""
    out = {}
    for rel, data in fx.tree(root).items():
        out[rel] = (None, None) if data is None else (data, os.stat(os.path.join(root, rel)).st_mtime_ns)
    return out


def same_folder(a, b):
    """Two os.stat results of the same folder (st_ino is the inode on POSIX and the file ID on Windows)."""
    return a.st_ino != 0 and (a.st_ino, a.st_dev) == (b.st_ino, b.st_dev)


def link_folder(target, link):
    """A link to a folder: a symbolic link, or on Windows without the privilege for one a junction. False if neither."""
    try:
        os.symlink(target, link, target_is_directory=True)
        return True
    except OSError:
        if os.name != "nt":
            return False
    import _winapi
    _winapi.CreateJunction(target, link)
    return True


def run_cli(*args):
    p = subprocess.run([sys.executable, "-I", os.path.join(fx.TOOLS, "export_public.py"), *args], capture_output=True, text=True, encoding="utf-8")
    return p.returncode, p.stdout + p.stderr


class ExportCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="export-test-")
        self.vault = os.path.join(self.tmp, "vault")
        self.repo = os.path.join(self.tmp, "repo", "campaigns")
        os.makedirs(self.repo)
        self.scrub = fx.scrub_file(self.tmp)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def out(self, name="halloween-haunted-mansion"):
        return os.path.join(self.repo, name)

    def leftovers(self):
        return [f for f in os.listdir(self.repo) if f.startswith(".export")]


class DefaultProfile(ExportCase):
    """The built-in profile on a vault in the folder layout gives exactly the frozen export in expected_halloween_export.json.
    After a deliberate change to the profile or the exporter, check the new export by hand and refreeze it:
    python -I tools/tests/test_export_public.py --freeze"""

    def assertFrozenExport(self, readme=False):
        fx.halloween_vault(self.vault, readme=readme)
        code, log = run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", self.out(), "--scrub", self.scrub)
        self.assertEqual(code, 0, log)
        self.assertIn("CHECKS PASSED", log)
        new = fx.tree(self.out())
        with open(FROZEN, encoding="utf-8") as f:
            frozen = json.load(f)["readme" if readme else "default"]
        got = frozen_form(new)
        self.assertEqual(sorted(got), sorted(frozen))
        for rel in frozen:
            self.assertEqual(got[rel], frozen[rel], rel)
        return new

    def test_the_folder_layout_gives_the_frozen_export(self):
        new = self.assertFrozenExport()
        self.assertIn("Player Guide/Player's Guide.md", new)
        self.assertIn("DM Secrets/Dungeon Master's Guide.md", new)
        self.assertIn("DM Secrets/First-Time Dungeon Master Guide.md", new)
        self.assertIn("Planning/Vault Validation.md", new)
        self.assertIn("Planning/Campaign Search Index.md", new)
        self.assertIn("Planning/Views/Lairs.base", new)
        self.assertIn("Planning/Views/Monsters.base", new)
        self.assertIn("Story & Rules/Storyline.md", new)
        self.assertIn("Templates/Lair Run.md", new)
        self.assertNotIn("Templates/Vault Template.md", new)  # templates are the campaign's own, not the vault root's
        self.assertIn("content/room-scenes.json", new)
        # the master-vault sections: hubs and index notes, and of Characters only its index note
        for rel in ("Locations/00 Test Locations.md", "Locations/01 Test Lair/00 Main.md", "Locations/01 Test Lair/Banshee - Creature.md",
                    "Storyline/00 Test Storyline.md", "Maps/00 Test Maps.md", "Mechanics/00 Test Mechanics.md",
                    "Artwork/00 Test Artwork.md", "Characters/00 Haunted Mansion Characters.md"):
            self.assertIn(rel, new)
        self.assertEqual(sorted(k for k in new if k.startswith("Characters")), ["Characters/", "Characters/00 Haunted Mansion Characters.md"])
        # the private map-making notes beside the Maps index stay in the vault
        self.assertFalse(any(k.startswith("Maps/Map Breakdowns") for k in new))
        # the pack sits inside the repository's master vault: no Obsidian settings of its own
        self.assertFalse(any(k.startswith(".obsidian") for k in new))
        # nothing private, and nothing of Planning but the notes the profile names
        self.assertEqual(sorted(k for k in new if k.startswith("Planning")),
                         ["Planning/", "Planning/Campaign Search Index.md", "Planning/Vault Validation.md", "Planning/Views/",
                          "Planning/Views/Lairs.base", "Planning/Views/Monsters.base"])
        self.assertFalse(any(k.startswith(("Characters/Heroes", "Heroes", "Sessions", "_raw")) for k in new))
        self.assertIn(b"# Halloween Haunted Mansion", new["README.md"])
        self.assertIn(b"(Player%20Guide/Player's%20Guide.md)", new["README.md"])
        self.assertIn(b"(DM%20Secrets/Dungeon%20Master's%20Guide.md)", new["README.md"])
        self.assertNotIn(b"Book text", new["Monsters/Banshee.md"])
        self.assertIn(b"the heroes", new["Lairs/01 Test Lair.md"])
        self.assertIn(b"the heroes", new["Player Guide/Player's Guide.md"])
        self.assertIn(b"\r\n", new["Lairs/02 Windows Lair.md"])  # untouched notes keep their bytes
        self.assertNotIn(b"\r\n", new["Lairs/03 Windows Hero Lair.md"])  # rewritten notes get \n
        self.assertNotIn(b"roll20", new["00 Campaign Home.md"])
        self.assertNotIn(b"| Views |", new["00 Campaign Home.md"])
        self.assertIn(b"| Planning | release review", new["00 Campaign Home.md"])
        self.assertEqual(new["Planning/Views/Lairs.base"], b"filters: Lairs\n")

    def test_the_vaults_own_readme_is_used(self):
        new = self.assertFrozenExport(readme=True)
        self.assertEqual(new["README.md"], b"# Own readme\n")

    def test_the_default_profile_as_a_file_gives_the_same_export(self):
        fx.halloween_vault(self.vault)
        prof = os.path.join(self.tmp, "default.json")
        with open(prof, "w", encoding="utf-8") as f:
            json.dump(export_public.DEFAULT_PROFILE, f, indent=2, ensure_ascii=False)
        self.assertEqual(run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", self.out("a"), "--scrub", self.scrub)[0], 0)
        self.assertEqual(run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", self.out("b"), "--scrub", self.scrub, "--profile", prof)[0], 0)
        self.assertEqual(fx.tree(self.out("a")), fx.tree(self.out("b")))

    def test_a_second_export_replaces_the_first_one_completely(self):
        fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        fx.write(os.path.join(out, "stale.md"), "# left from an older export\n")
        os.remove(os.path.join(self.vault, fx.CAMPAIGN, "Planning", "Campaign Search Index.md"))
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        self.assertFalse(os.path.exists(os.path.join(out, "stale.md")))
        self.assertFalse(os.path.exists(os.path.join(out, "Planning", "Campaign Search Index.md")))
        self.assertEqual(self.leftovers(), [])

    def test_a_repeat_export_writes_and_removes_nothing(self):
        fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        before = snapshot(out)
        for _ in range(2):
            code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub)
            self.assertEqual(code, 0, log)
            self.assertRegex(log, r"updated .* in place: 0 written, 0 removed, \d+ unchanged")
            self.assertEqual(snapshot(out), before)  # byte for byte, timestamps included
        self.assertEqual(self.leftovers(), [])


class WinterWonderlandProfile(ExportCase):
    """The bundled profile tools/publication-profiles/winter-wonderland.json: a vault laid out like the Winter Wonderland
    campaign's gives exactly the frozen export in expected_winter_wonderland_export.json, and the pack in this repository,
    exported with it, comes out as it went in. Refreeze as for the Halloween profile."""

    def export_vault(self):
        fx.winter_vault(self.vault)
        out = self.out("winter-wonderland")
        code, log = run_cli("--vault", self.vault, "--campaign", fx.WINTER, "--out", out, "--scrub", self.scrub, "--profile", "winter-wonderland")
        self.assertEqual(code, 0, log)
        self.assertIn("CHECKS PASSED", log)
        return fx.tree(out)

    def test_the_vault_layout_gives_the_frozen_export(self):
        new = self.export_vault()
        with open(FROZEN_WINTER, encoding="utf-8") as f:
            frozen = json.load(f)
        got = frozen_form(new)
        self.assertEqual(sorted(got), sorted(frozen))
        for rel in frozen:
            self.assertEqual(got[rel], frozen[rel], rel)

    def test_what_the_tabletop_plays_is_exported_and_what_is_private_is_not(self):
        new = self.export_vault()
        for rel in ("00 Campaign Home.md", "README.md", "campaign.json", "content/area-events.json", "content/monster-profiles/Frost Imp.json",
                    "content/map-configs/00-frost-hall.json", "Lairs/00 Frost Hall.md", "Lairs/images/00 Frost Hall map.webp",
                    "Monsters/images/Frost Imp token.webp", "Artwork/Tokens/Frost/Frost Imp - Token - 512.webp", "Library/Book of Snow.md",
                    "Library/images/Book of Snow cover.png", "Player Guide/Player Guide.md", "DM Secrets/DM Guide.md", "Characters/Old Elf.md",
                    "Feats/Winter Feat.md", "Magic/Snow Magic.md", "Relics/Snow Globe.md", "Templates/00 Winter Template Index.md",
                    "Locations/Frost Hall/Frost Hall - Area Events.md", "Maps/Map index.md", "Mechanics/Travel.md", "NPCs/Baker.md",
                    "Storyline/Opening scene.md"):
            self.assertIn(rel, new)
        self.assertEqual(sorted(k for k in new if k.startswith("Planning")), ["Planning/"] + ["Planning/" + f for f in fx.WINTER_PLANNING])
        self.assertFalse([k for k in new if k.lower().endswith(".pdf")], "rulebook files are never exported")
        self.assertFalse([k for k in new if "Heroes" in k or "Rulebooks" in k or "Sessions" in k or k.startswith(("_raw", ".obsidian"))])
        self.assertNotIn("DM Secrets/Table Notes.md", new)  # marked private in its front matter
        self.assertNotIn(b"house rule", new["DM Secrets/DM Guide.md"])  # a private block is cut out
        self.assertIn(b"the heroes", new["Characters/Old Elf.md"])
        everything = b"".join(v for v in new.values() if v)
        for word in (fx.SECRET, *fx.HEROES):
            self.assertNotIn(word.encode(), everything)

    def test_a_repeat_export_writes_and_removes_nothing(self):
        self.export_vault()
        out = self.out("winter-wonderland")
        before = snapshot(out)
        code, log = run(self.vault, fx.WINTER, out, self.scrub, export_public.load_profile("winter-wonderland"))
        self.assertEqual(code, 0, log)
        self.assertRegex(log, r"updated .* in place: 0 written, 0 removed, \d+ unchanged")
        self.assertEqual(snapshot(out), before)

    def test_the_repository_pack_is_exported_whole_and_unchanged(self):
        # the profile names every folder and file of the pack: a publication can neither lose nor rewrite one of them
        import package_campaign
        pack = os.path.join(REPO, "campaigns", "winter-wonderland")
        out = self.out("winter-wonderland")
        code, log = run(os.path.join(REPO, "campaigns"), "winter-wonderland", out, self.scrub, export_public.load_profile(WINTER_PROFILE))
        self.assertEqual(code, 0, log)
        exported = sorted(k for k, v in fx.tree(out).items() if v is not None)
        # every file the repository holds is exported (a file kept only on this machine may be private, and is not required)
        self.assertEqual([rel for rel in package_campaign.pack_files(pack) if rel not in exported], [])
        self.assertGreater(len(exported), 600)
        for rel in exported:
            self.assertTrue(export_public._same_bytes(os.path.join(pack, rel), os.path.join(out, rel)), rel)
        code, log = run(os.path.join(REPO, "campaigns"), "winter-wonderland", out, self.scrub, export_public.load_profile(WINTER_PROFILE), dry_run=True)
        self.assertEqual(code, 0, log)
        self.assertNotIn("not in the publication profile", log)

    def test_an_unknown_profile_name_is_refused(self):
        fx.winter_vault(self.vault)
        code, log = run_cli("--vault", self.vault, "--campaign", fx.WINTER, "--out", self.out("x"), "--scrub", self.scrub, "--profile", "no-such-pack")
        self.assertEqual(code, 1)
        self.assertIn("no bundled profile named 'no-such-pack'", log)
        self.assertFalse(os.path.exists(self.out("x")))


class UnknownFiles(ExportCase):
    """Published files the profile does not know are never deleted silently."""

    def test_an_unknown_published_file_stops_the_export_until_pruned(self):
        c = fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        fx.write(os.path.join(out, "Hand Made", "Hub.md"), "# added in the repo, not in the vault\n")
        fx.write(os.path.join(out, "Characters", "Repo Only.md"), "# Characters is only known by its index note\n")
        fx.write(os.path.join(c, "NPCs", "New Face.md"), "# New Face\n")
        before = snapshot(out)
        code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub)
        self.assertEqual(code, 1)
        self.assertIn("REFUSED: 2 published files", log)
        self.assertIn("  x Hand Made/Hub.md", log)
        self.assertIn("  x Characters/Repo Only.md", log)
        self.assertIn("left as it was", log)
        self.assertEqual(snapshot(out), before)
        self.assertEqual(self.leftovers(), [])
        code, log = run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", out, "--scrub", self.scrub, "--dry-run")
        self.assertEqual(code, 0, log)
        self.assertIn("  x Hand Made/Hub.md  (not in the publication profile: removed only with --prune-unknown)", log)
        self.assertEqual(snapshot(out), before)
        code, log = run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", out, "--scrub", self.scrub, "--prune-unknown")
        self.assertEqual(code, 0, log)
        self.assertFalse(os.path.lexists(os.path.join(out, "Hand Made")))
        self.assertFalse(os.path.lexists(os.path.join(out, "Characters", "Repo Only.md")))
        self.assertTrue(os.path.isfile(os.path.join(out, "NPCs", "New Face.md")))

    def test_files_in_folders_the_profile_writes_are_removed_as_before_and_listed_by_dry_run(self):
        c = fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        os.remove(os.path.join(c, "Locations", "01 Test Lair", "Banshee - Creature.md"))
        fx.write(os.path.join(c, "Locations", "01 Test Lair", "00 Main.md"), "# 01 Test Lair hub\n\n![[01 Test Lair]]\n")
        code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub, dry_run=True)
        self.assertEqual(code, 0, log)
        self.assertIn("WOULD REMOVE FROM", log)
        self.assertIn("  x Locations/01 Test Lair/Banshee - Creature.md\n", log + "\n")
        code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub)
        self.assertEqual(code, 0, log)
        self.assertFalse(os.path.exists(os.path.join(out, "Locations", "01 Test Lair", "Banshee - Creature.md")))

    def test_the_legacy_profile_cannot_wipe_the_master_vault_sections(self):
        fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        legacy = json.loads(json.dumps(export_public.DEFAULT_PROFILE))
        legacy["include"] = [i for i in legacy["include"] if i["src"].split("/")[0] not in export_public.LAYOUT_DIRS + ["Characters"]]
        before = snapshot(out)
        code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub, profile=legacy)
        self.assertEqual(code, 1)
        self.assertIn("  x Locations/01 Test Lair/00 Main.md", log)
        self.assertEqual(snapshot(out), before)


class StagedExport(ExportCase):
    def test_a_failed_export_leaves_the_previous_one_untouched_and_never_prints_the_word(self):
        c = fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        before, ident = snapshot(out), os.stat(out)
        fx.write(os.path.join(c, "Lairs", "04 Leak.md"), f"# Leak\n\nline two\nThe {fx.SECRET} was here.\n")
        fx.write(os.path.join(c, "NPCs", "Changed.md"), "# Changed\n")  # a change that a passing export would write
        code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub)
        self.assertEqual(code, 1)
        self.assertEqual(snapshot(out), before)  # byte for byte, timestamps included
        self.assertTrue(same_folder(os.stat(out), ident))
        self.assertEqual(self.leftovers(), [])
        self.assertIn("WORD  Lairs/04 Leak.md:4", log)
        self.assertNotIn(fx.SECRET, log)
        self.assertNotIn(fx.SECRET.lower(), log.lower())
        self.assertIn("left as it was", log)

    def test_a_hero_name_left_in_a_note_fails_without_printing_it(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "NPCs", "Gossip.md"), "# Gossip\n\nShe talks about Hero Beta a lot.\n")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub)
        self.assertEqual(code, 1)
        self.assertIn("HERO  NPCs/Gossip.md:3", log)
        self.assertNotIn("Hero Beta", log)
        self.assertFalse(os.path.exists(self.out()))

    def test_a_broken_link_fails_the_export(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "Villain", "Big Bad.md"), "# Big Bad\n\n[[Missing Note]] and [map](../Lairs/images/none.webp)\n")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub)
        self.assertEqual(code, 1)
        self.assertIn("LINK  Villain/Big Bad.md:3: [[Missing Note]]", log)
        self.assertIn("LINK  Villain/Big Bad.md:3: link (../Lairs/images/none.webp)", log)

    def test_a_missing_required_folder_stops_before_anything_is_written(self):
        c = fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        before = fx.tree(out)
        shutil.rmtree(os.path.join(c, "Villain"))
        code, log = run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", out, "--scrub", self.scrub)
        self.assertEqual(code, 1)
        self.assertIn("EXPORT FAILED: missing: Villain", log)
        self.assertEqual(fx.tree(out), before)
        self.assertEqual(self.leftovers(), [])

    def test_scrub_damage_is_flagged_and_fails_only_with_strict(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "NPCs", "Scrubbed.md"), "# Scrubbed\n\nNote:  grouped them.\n\n> \n\n- \n\nSource:\n")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub)
        self.assertEqual(code, 0, log)
        for line in (5, 7, 9):
            self.assertIn(f"SCRUB NPCs/Scrubbed.md:{line}", log)
        self.assertIn("SCRUB NPCs/Scrubbed.md:3", log)
        shutil.rmtree(self.out())
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub, strict=True)
        self.assertEqual(code, 1)
        self.assertFalse(os.path.exists(self.out()))


class InPlaceUpdate(ExportCase):
    """An existing --out stays the same folder (a running game may have it mounted) and is updated in place."""

    def first_export(self):
        c = fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        return c, out

    def assertMatchesAFreshExport(self, out):
        fresh = self.out("fresh")
        self.assertEqual(run(self.vault, fx.CAMPAIGN, fresh, self.scrub)[0], 0)
        self.assertEqual(fx.tree(out), fx.tree(fresh))
        shutil.rmtree(fresh)

    def assertNoTempFiles(self, out):
        self.assertEqual([k for k in fx.tree(out) if os.path.basename(k.rstrip("/")).startswith(".export")], [])
        self.assertEqual(self.leftovers(), [])

    def test_the_folder_is_kept_unchanged_files_keep_their_time_and_removed_files_go(self):
        c, out = self.first_export()
        ident = os.stat(out)
        handle = os.open(out, os.O_RDONLY) if os.name != "nt" else None  # an open handle on the folder, as a mount holds
        try:
            same, changed = os.path.join(out, "Villain", "Big Bad.md"), os.path.join(out, "Lairs", "01 Test Lair.md")
            os.utime(same, ns=(10**18, 10**18))
            os.utime(changed, ns=(10**18, 10**18))
            fx.write(os.path.join(out, "stale.md"), "# left from an older export\n")
            fx.write(os.path.join(out, "Old", "Deep", "gone.md"), "# a folder the export no longer has\n")
            os.remove(os.path.join(c, "Planning", "Campaign Search Index.md"))
            fx.write(os.path.join(c, "Lairs", "01 Test Lair.md"), "# Test Lair\n\nRewritten.\n")
            fx.write(os.path.join(c, "NPCs", "New Face.md"), "# New Face\n")
            code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub, prune_unknown=True)  # Old/ is not in the profile
            self.assertEqual(code, 0, log)
            self.assertIn(f"updated {out} in place:", log)
            self.assertTrue(same_folder(os.stat(out), ident))
            if handle is not None:
                self.assertTrue(same_folder(os.fstat(handle), os.stat(out)))
            self.assertEqual(os.stat(same).st_mtime_ns, 10**18)  # identical bytes: left alone
            self.assertNotEqual(os.stat(changed).st_mtime_ns, 10**18)
            with open(changed, encoding="utf-8") as f:
                self.assertIn("Rewritten.", f.read())
            self.assertTrue(os.path.isfile(os.path.join(out, "NPCs", "New Face.md")))
            for gone in ("stale.md", "Old", os.path.join("Planning", "Campaign Search Index.md")):
                self.assertFalse(os.path.lexists(os.path.join(out, gone)), gone)
            self.assertMatchesAFreshExport(out)
            self.assertNoTempFiles(out)
        finally:
            if handle is not None:
                os.close(handle)

    def test_an_export_into_an_existing_folder_gives_the_frozen_export(self):
        os.makedirs(self.out())
        ident = os.stat(self.out())
        DefaultProfile.assertFrozenExport(self)
        self.assertTrue(same_folder(os.stat(self.out()), ident))

    def test_a_folder_where_the_export_has_a_file_and_a_file_where_it_has_a_folder(self):
        c, out = self.first_export()
        os.remove(os.path.join(out, "README.md"))
        fx.write(os.path.join(out, "README.md", "inner.md"), "# in the way\n")
        shutil.rmtree(os.path.join(out, "Villain"))
        fx.write(os.path.join(out, "Villain"), "a file in the way\n")
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        self.assertMatchesAFreshExport(out)

    def test_links_inside_out_are_never_followed(self):
        c, out = self.first_export()
        outside = os.path.join(self.tmp, "outside")
        fx.write(os.path.join(outside, "keep.md"), "# outside\n")
        fx.write(os.path.join(self.tmp, "outside.md"), "# outside file\n")
        shutil.rmtree(os.path.join(out, "Villain"))
        if not (link_folder(outside, os.path.join(out, "Linked"))  # not in the export
                and link_folder(outside, os.path.join(out, "Villain"))):  # a folder of the export
            self.skipTest("this system cannot make links to folders")
        try:
            os.remove(os.path.join(out, "README.md"))
            os.symlink(os.path.join(self.tmp, "outside.md"), os.path.join(out, "README.md"))  # a file the export writes
        except OSError:
            pass  # no file links without the privilege on Windows; the folder links are still checked
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        self.assertEqual(fx.tree(outside), {"keep.md": b"# outside\n"})
        with open(os.path.join(self.tmp, "outside.md"), "rb") as f:
            self.assertEqual(f.read(), b"# outside file\n")
        for p in ("README.md", "Linked", "Villain"):
            self.assertFalse(os.path.islink(os.path.join(out, p)), p)
        self.assertMatchesAFreshExport(out)

    def test_a_write_that_fails_part_way_is_reported_and_a_re_run_completes_it(self):
        c, out = self.first_export()
        for name in ("A", "B", "C"):
            fx.write(os.path.join(c, "NPCs", f"New {name}.md"), f"# New {name}\n")
        real, calls = os.replace, []

        def flaky(src, dst):
            calls.append(dst)
            if len(calls) == 2:
                raise PermissionError(13, "in use", dst)
            return real(src, dst)
        with mock.patch.object(export_public.os, "replace", flaky):
            code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub)
        self.assertEqual(code, 1)
        self.assertIn("EXPORT INCOMPLETE: writing NPCs/New B.md: in use", log)
        self.assertIn("  + NPCs/New A.md", log)
        self.assertIn("run the export again to complete it", log)
        self.assertNotIn("left as it was", log)
        self.assertTrue(os.path.exists(os.path.join(out, "NPCs", "New A.md")))
        self.assertFalse(os.path.exists(os.path.join(out, "NPCs", "New B.md")))
        self.assertNoTempFiles(out)
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        self.assertMatchesAFreshExport(out)

    def test_an_out_that_is_a_file_or_a_link_is_refused_before_anything_is_written(self):
        fx.halloween_vault(self.vault)
        fx.write(self.out(), "not a folder\n")
        code, log = run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", self.out(), "--scrub", self.scrub)
        self.assertEqual(code, 1)
        self.assertIn("--out is not a folder", log)
        with open(self.out(), encoding="utf-8") as f:
            self.assertEqual(f.read(), "not a folder\n")
        target = os.path.join(self.tmp, "real")
        os.makedirs(target)
        if not link_folder(target, self.out("linked")):
            self.skipTest("this system cannot make links to folders")
        code, log = run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", self.out("linked"), "--scrub", self.scrub)
        self.assertEqual(code, 1)
        self.assertIn("--out is a link", log)
        self.assertEqual(os.listdir(target), [])
        self.assertEqual(self.leftovers(), [])


class DryRun(ExportCase):
    def test_dry_run_lists_included_excluded_and_flagged_and_writes_nothing(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "NPCs", "Scrubbed.md"), "# Scrubbed\n\nNote:  grouped them.\n")
        code, log = run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", self.out(), "--scrub", self.scrub, "--dry-run")
        self.assertEqual(code, 0, log)
        self.assertFalse(os.path.exists(self.out()))
        self.assertEqual(os.listdir(self.repo), [])
        self.assertIn("DRY RUN: nothing is written", log)
        self.assertIn("  + Story & Rules/Storyline.md  (from Planning/Storyline.md)", log)
        self.assertIn("  + Templates/Lair Run.md\n", log)
        self.assertIn("  + Locations/01 Test Lair/00 Main.md\n", log)
        self.assertIn("  + 00 Campaign Home.md  (written by the export)", log)
        self.assertIn("  + README.md  (written by the export)", log)
        self.assertIn("  + Planning/Views/Lairs.base", log)
        self.assertIn("  - Planning/Views/Heroes.base: private (heroes)", log)
        self.assertIn("  - Characters/Heroes/ (2 files): private (heroes)", log)
        self.assertIn("  - Characters/Party Notes.md: not in the publication profile", log)
        self.assertIn("WOULD REMOVE FROM", log)
        self.assertIn("  - _raw/ (1 files): private (raw sources)", log)
        self.assertIn("  - Planning/Campaign Status.md: private planning", log)
        self.assertIn("  - Planning/Sessions/ (1 files): private (sessions)", log)
        self.assertIn("SCRUB NPCs/Scrubbed.md:3", log)
        self.assertNotIn("Hero Alpha", log)
        self.assertNotIn(fx.SECRET, log)

    def test_dry_run_reports_problems_with_a_failing_exit_code(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "Lairs", "04 Leak.md"), f"{fx.SECRET}\n")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub, dry_run=True)
        self.assertEqual(code, 1)
        self.assertIn("WORD  Lairs/04 Leak.md:1", log)
        self.assertFalse(os.path.exists(self.out()))


class PrivateContent(ExportCase):
    def test_private_paths_inside_allowed_folders_are_never_exported(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "Lairs", "Heroes", "Party.md"), "# Party\n")
        fx.write(os.path.join(c, "Monsters", "Sessions", "Fight log.md"), "# Log\n")
        fx.write(os.path.join(c, "Handouts", "_raw", "dump.md"), "# Dump\n")
        fx.write(os.path.join(c, "Handouts", "Rulebooks", "index.md"), "# Index\n")
        fx.write(os.path.join(c, "Handouts", "Core rules.pdf"), "%PDF fake")
        fx.write(os.path.join(c, "NPCs", "Planning", "Secret plan.md"), "# Plan\n")
        fx.write(os.path.join(c, "NPCs", "Private", "Notes.md"), "# Notes\n")
        fx.write(os.path.join(c, "Rulebooks.md"), "# Rulebooks\n")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub)
        self.assertEqual(code, 0, log)
        files = fx.tree(self.out())
        for gone in ["Lairs/Heroes/", "Monsters/Sessions/", "Handouts/_raw/", "Handouts/Rulebooks/", "Handouts/Core rules.pdf",
                     "NPCs/Planning/", "NPCs/Private/", "Rulebooks.md"]:
            self.assertFalse(any(k.startswith(gone) for k in files), gone)
        self.assertIn("Lairs/01 Test Lair.md", files)

    def test_secrets_version_control_trash_and_marked_notes_are_never_exported(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "Lairs", "Hall of Heroes.md"), "# Hall of Heroes\n")  # only whole names count
        fx.write(os.path.join(c, "Lairs", ".git", "config"), "[core]\n")
        fx.write(os.path.join(c, "Lairs", ".env"), "TOKEN=x\n")
        fx.write(os.path.join(c, "Lairs", ".env.local"), "TOKEN=x\n")
        fx.write(os.path.join(c, "Monsters", "credentials.json"), "{}\n")
        fx.write(os.path.join(c, "Monsters", ".trash", "Old.md"), "# Old\n")
        fx.write(os.path.join(c, "Handouts", ".obsidian", "workspace.json"), "{}\n")
        fx.write(os.path.join(c, "NPCs", "Spy.md"), "---\ntype: npc\nprivate: true\n---\n# Spy\n")
        fx.write(os.path.join(c, "NPCs", "Draft.md"), "---\npublish: false\n---\n# Draft\n")
        fx.write(os.path.join(c, "NPCs", "Open.md"), "---\ntype: npc\n---\n# Open\n\nprivate: true is just text here.\n")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub)
        self.assertEqual(code, 0, log)
        files = fx.tree(self.out())
        self.assertIn("Lairs/Hall of Heroes.md", files)
        self.assertIn("NPCs/Open.md", files)
        for gone in ["Lairs/.git/", "Lairs/.env", "Lairs/.env.local", "Monsters/credentials.json", "Monsters/.trash/",
                     "Handouts/.obsidian/", "NPCs/Spy.md", "NPCs/Draft.md"]:
            self.assertNotIn(gone, files)
        self.assertFalse(any(k.startswith(".obsidian") for k in files))

    def test_links_to_elsewhere_are_never_followed(self):
        c = fx.halloween_vault(self.vault)
        outside = os.path.join(self.tmp, "outside")
        fx.write(os.path.join(outside, "secret.md"), "# Outside the vault\n")
        try:
            os.symlink(os.path.join(outside, "secret.md"), os.path.join(c, "Lairs", "linked.md"))
            os.symlink(outside, os.path.join(c, "Lairs", "linked dir"), target_is_directory=True)
        except (OSError, NotImplementedError):
            self.skipTest("this system cannot make symbolic links")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub)
        self.assertEqual(code, 0, log)
        files = fx.tree(self.out())
        self.assertNotIn("Lairs/linked.md", files)
        self.assertFalse(any(k.startswith("Lairs/linked dir") for k in files))

    def test_a_profile_cannot_list_a_private_file_by_name(self):
        fx.halloween_vault(self.vault)
        prof = json.loads(json.dumps(export_public.DEFAULT_PROFILE))
        prof["include"] += [{"src": "Characters/Heroes/Hero Alpha.md", "dest": "Party.md"}, {"src": "Planning/Sessions/Session 01.md"},
                            {"src": "Characters/Heroes"}, {"src": "Planning/Views/Heroes.base"}, {"src": "Planning/Views"}]
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub, profile=prof)
        self.assertEqual(code, 0, log)
        files = fx.tree(self.out())
        self.assertNotIn("Party.md", files)
        self.assertNotIn("Planning/Views/Heroes.base", files)
        self.assertFalse(any(k.startswith(("Planning/Sessions", "Characters/Heroes")) for k in files))

    def test_private_blocks_are_cut_out_whole(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "NPCs", "Baker.md"),
                 "# Baker\n\nSells bread.\n<!-- private:start -->\nSecretly the villain's cousin.\n\n- clue one\n<!-- private:end -->\n"
                 "Open at dawn. <!-- PRIVATE:START -->inline secret<!-- private:end --> Closed at dusk.\n")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub)
        self.assertEqual(code, 0, log)
        with open(os.path.join(self.out(), "NPCs", "Baker.md"), encoding="utf-8") as f:
            text = f.read()
        self.assertEqual(text, "# Baker\n\nSells bread.\nOpen at dawn. Closed at dusk.\n")

    def test_private_block_edge_cases(self):
        cut = export_public.cut_private
        self.assertEqual(cut("no markers\n"), ("no markers\n", None))
        self.assertEqual(cut("a <!-- PRIVATE:START -->s<!--private:end--> b\n"), ("a b\n", None))
        # two blocks never merge into one that eats the public text between them
        self.assertEqual(cut("<!-- private:start -->\na\n<!-- private:end -->\nkeep\n<!-- private:start -->\nb\n<!-- private:end -->\n")[0], "keep\n")
        self.assertEqual(cut("<!-- private:start -->\n<!-- private:start -->\nx\n<!-- private:end -->\n")[1], "unpaired private:start marker")
        self.assertEqual(cut("a\n<!-- private:end -->\n")[1], "unpaired private:end marker")

    def test_an_unpaired_private_marker_fails_the_export(self):
        c = fx.halloween_vault(self.vault)
        fx.write(os.path.join(c, "NPCs", "Baker.md"), "# Baker\n<!-- private:start -->\nThe secret never ends.\n")
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub)
        self.assertEqual(code, 1)
        self.assertIn("PRIV  NPCs/Baker.md: unpaired private:start marker", log)
        self.assertFalse(os.path.exists(self.out()))


class Profiles(ExportCase):
    def test_the_example_guide_folders_profile(self):
        fx.guide_folders_vault(self.vault)
        prof = os.path.join(fx.TOOLS, "publication-profiles", "guide-folders.example.json")
        code, log = run_cli("--vault", self.vault, "--campaign", "Winter Test", "--out", self.out("winter-test"), "--scrub", self.scrub, "--profile", prof)
        self.assertEqual(code, 0, log)
        files = sorted(k for k, v in fx.tree(self.out("winter-test")).items() if v is not None)
        self.assertEqual(files, ["00 Campaign Home.md", "DM Secrets/DM Guide.md",
                                 "Handouts/Map.md", "Lairs/01 Bell Hall.md", "Monsters/Frost Imp.md", "NPCs/Baker.md",
                                 "Planning/Vault Validation.md", "Player Guide/Player Guide.md", "Villain/Ice Witch.md"])
        with open(os.path.join(self.out("winter-test"), "Player Guide", "Player Guide.md"), encoding="utf-8") as f:
            self.assertEqual(f.read(), "# Player Guide\n\nWelcome.\nHave fun.\n")

    def test_bad_profiles_are_refused(self):
        fx.halloween_vault(self.vault)
        for bad in [{"include": []}, {"include": [{"src": "../outside"}]}, {"include": [{"src": "Lairs"}], "surprise": 1},
                    {"include": [{"src": "Lairs", "dest": "C:/x"}]}, {"include": [{"src": "Lairs", "from": "elsewhere"}]}]:
            with self.assertRaises(export_public.ExportError, msg=bad):
                run(self.vault, fx.CAMPAIGN, self.out(), self.scrub, profile=bad)
        self.assertFalse(os.path.exists(self.out()))


if __name__ == "__main__":
    if sys.argv[1:] == ["--freeze"]:
        freeze()
    else:
        unittest.main()
