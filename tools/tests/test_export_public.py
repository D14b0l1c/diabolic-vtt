"""tools/export_public.py on synthetic vaults. Run from the repository root:
python -I -m unittest discover -s tools/tests
"""
import json, os, shutil, subprocess, sys, tempfile, unittest

import vault_fixture as fx

sys.path.insert(0, fx.TOOLS)
import export_public  # noqa: E402

LEGACY = os.path.join(os.path.dirname(os.path.abspath(__file__)), "legacy_export_public.py")


def run(vault, campaign, out, scrub, profile=None, dry_run=False, strict=False):
    """(exit code, printed lines) of one export."""
    lines = []
    code = export_public.export(vault, campaign, out, scrub, profile, dry_run, strict, log=lines.append)
    return code, "\n".join(lines)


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


class DefaultProfileIsUnchanged(ExportCase):
    """The built-in profile exports byte-for-byte what the exporter did before profiles existed."""

    def legacy(self, out):
        p = subprocess.run([sys.executable, LEGACY, "--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", out, "--scrub", self.scrub],
                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        return p.stdout

    def assertSameExport(self, readme=False):
        fx.halloween_vault(self.vault, readme=readme)
        old_out, new_out = os.path.join(self.tmp, "legacy"), self.out()
        old_log = self.legacy(old_out)
        code, log = run_cli("--vault", self.vault, "--campaign", fx.CAMPAIGN, "--out", new_out, "--scrub", self.scrub)
        self.assertEqual(code, 0, log)
        old, new = fx.tree(old_out), fx.tree(new_out)
        self.assertEqual(sorted(old), sorted(new))
        for rel in old:
            self.assertEqual(old[rel], new[rel], rel)
        self.assertIn("CHECKS PASSED", old_log)
        self.assertIn("CHECKS PASSED", log)
        return new

    def test_same_files_and_bytes_as_the_legacy_exporter(self):
        new = self.assertSameExport()
        # the things the legacy export does, all still there
        self.assertIn("Story & Rules/Storyline.md", new)
        self.assertIn("Templates/Lair Run.md", new)
        self.assertIn("content/room-scenes.json", new)
        self.assertIn(".obsidian/bookmarks.json", new)
        self.assertNotIn("Views/Heroes.base", new)
        self.assertFalse(any(k.startswith(("Heroes", "Planning", "_raw")) for k in new))
        self.assertIn(b"# Halloween Haunted Mansion", new["README.md"])
        self.assertNotIn(b"Book text", new["Monsters/Banshee.md"])
        self.assertIn(b"the heroes", new["Lairs/01 Test Lair.md"])
        self.assertIn(b"\r\n", new["Lairs/02 Windows Lair.md"])  # untouched notes keep their bytes
        self.assertNotIn(b"\r\n", new["Lairs/03 Windows Hero Lair.md"])  # rewritten notes get \n, as before
        self.assertNotIn(b"roll20", new["00 Campaign Home.md"])
        self.assertNotIn(b"userIgnoreFilters", new[".obsidian/app.json"])

    def test_same_export_when_the_vault_has_its_own_readme(self):
        new = self.assertSameExport(readme=True)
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
        os.remove(os.path.join(self.vault, fx.CAMPAIGN, "Vault Validation.md"))
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        self.assertFalse(os.path.exists(os.path.join(out, "stale.md")))
        self.assertFalse(os.path.exists(os.path.join(out, "Vault Validation.md")))
        self.assertEqual(self.leftovers(), [])


class StagedExport(ExportCase):
    def test_a_failed_export_leaves_the_previous_one_untouched_and_never_prints_the_word(self):
        c = fx.halloween_vault(self.vault)
        out = self.out()
        self.assertEqual(run(self.vault, fx.CAMPAIGN, out, self.scrub)[0], 0)
        before = fx.tree(out)
        fx.write(os.path.join(c, "Lairs", "04 Leak.md"), f"# Leak\n\nline two\nThe {fx.SECRET} was here.\n")
        code, log = run(self.vault, fx.CAMPAIGN, out, self.scrub)
        self.assertEqual(code, 1)
        self.assertEqual(fx.tree(out), before)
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
        self.assertIn("  + Templates/Lair Run.md  (from vault:Templates/Lair Run.md)", log)
        self.assertIn("  + 00 Campaign Home.md  (written by the export)", log)
        self.assertIn("  + README.md  (written by the export)", log)
        self.assertIn("  - Views/Heroes.base: private (heroes)", log)
        self.assertIn("  - Heroes/ (2 files): private (heroes)", log)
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
        self.assertEqual(sorted(k for k in files if k.startswith(".obsidian/")), [".obsidian/", ".obsidian/app.json", ".obsidian/appearance.json",
                                                                                  ".obsidian/bookmarks.json", ".obsidian/core-plugins.json"])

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
        prof["include"] += [{"src": "Heroes/Hero Alpha.md", "dest": "Party.md"}, {"src": "Planning/Sessions/Session 01.md"}, {"src": "Heroes"}]
        code, log = run(self.vault, fx.CAMPAIGN, self.out(), self.scrub, profile=prof)
        self.assertEqual(code, 0, log)
        files = fx.tree(self.out())
        self.assertNotIn("Party.md", files)
        self.assertFalse(any(k.startswith(("Planning", "Heroes")) for k in files))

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
        self.assertEqual(files, [".obsidian/app.json", ".obsidian/bookmarks.json", "00 Campaign Home.md", "DM Secrets/DM Guide.md",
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
    unittest.main()
