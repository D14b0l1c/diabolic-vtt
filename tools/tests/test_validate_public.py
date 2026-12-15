"""tools/validate_public.py on synthetic public folders. Run from the repository root:
python -I -m unittest discover -s tools/tests
"""
import os, shutil, subprocess, sys, tempfile, unittest

import vault_fixture as fx

sys.path.insert(0, fx.TOOLS)
import validate_public as vp  # noqa: E402


class FolderCase(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="validate-test-")
        self.put("00 Campaign Home.md", "# Home\n")
        self.put("Lairs/01 Hall.md", "# Hall\n")
        self.put("Lairs/images/01 Hall map.webp", "x")
        self.put("Player Guide/Player Guide.md", "# Player Guide\n")
        self.put("DM Secrets/DM Guide.md", "# DM Guide\n")

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def put(self, rel, text):
        fx.write(os.path.join(self.root, rel), text)

    def found(self, words=(), heroes=()):
        return [str(p) for p in vp.validate(self.root, words, heroes)]

    def kinds(self, rel, **kw):
        return [(p.kind, p.line) for p in vp.validate(self.root, **kw) if p.rel == rel]


class Links(FolderCase):
    def test_wiki_links_and_embeds_resolve_by_name_or_path(self):
        self.put("Notes.md", "[[01 Hall]] [[Lairs/01 Hall]] [[DM Secrets/DM Guide|guide]] [[Player Guide#Start]] ![[01 Hall map.webp|300]]\n"
                             "| a | [[01 Hall\\|hall]] |\n")
        self.assertEqual(self.kinds("Notes.md"), [])

    def test_a_wiki_link_to_nothing_is_an_error(self):
        self.put("Notes.md", "line\n[[Nowhere]] and ![[missing.png]]\n")
        self.assertEqual(self.kinds("Notes.md"), [("LINK", 2), ("LINK", 2)])

    def test_a_wiki_link_whose_folder_path_is_wrong_is_flagged(self):
        self.put("Notes.md", "[[Old Folder/DM Guide]]\n")
        problems = [p for p in vp.validate(self.root) if p.rel == "Notes.md"]
        self.assertEqual([(p.kind, p.error) for p in problems], [("LINK?", False)])
        self.assertFalse(vp.failed(problems))
        self.assertTrue(vp.failed(problems, strict=True))

    def test_an_ambiguous_wiki_link_is_an_error_unless_its_folder_path_decides(self):
        self.put("Player Guide/Overview.md", "# Overview\n")
        self.put("DM Secrets/Overview.md", "# Overview\n")
        self.put("Notes.md", "[[Overview]]\n[[DM Secrets/Overview]]\n[[Old/Overview]]\n")
        self.assertEqual(self.kinds("Notes.md"), [("LINK", 1), ("LINK", 3)])

    def test_relative_markdown_links_and_images(self):
        self.put("Player Guide/Intro.md", "[guide](../DM%20Secrets/DM%20Guide.md) [same](Player%20Guide.md#top) "
                                          "[angle](<../Lairs/01 Hall.md>) ![map](../Lairs/images/01%20Hall%20map.webp \"Map\") "
                                          "[web](https://example.org/x) [mail](mailto:a@b) [anchor](#here) `[code](nowhere.md)`\n"
                                          "```\n[fenced](nowhere.md)\n```\n")
        self.assertEqual(self.kinds("Player Guide/Intro.md"), [])

    def test_broken_relative_links_and_images_are_errors(self):
        self.put("Player Guide/Intro.md", "[gone](Missing.md)\n![img](../Lairs/images/none.png)\n[out](../../outside.md)\n[abs](/Lairs/01%20Hall.md)\n")
        self.assertEqual(self.kinds("Player Guide/Intro.md"), [("LINK", 1), ("LINK", 2), ("LINK", 3), ("LINK", 4)])

    def test_a_link_in_the_wrong_letter_case_is_flagged(self):
        self.put("Notes.md", "[hall](lairs/01%20hall.md)\n")
        self.assertEqual(self.kinds("Notes.md"), [("LINK?", 1)])

    def test_templates_are_not_link_checked(self):
        self.put("Templates/Lair Run.md", "[[ ]] [[Placeholder]] [x](nowhere.md)\n- \n")
        self.assertEqual(self.kinds("Templates/Lair Run.md"), [])


class ScrubDamage(FolderCase):
    def test_each_kind_of_scrub_damage_is_flagged(self):
        self.put("Notes.md", "\n".join([
            "# Notes",
            "Note:  grouped them by district.",  # 2: a word taken out
            "> ",  # 3: a quote left empty
            "",
            "> kept line",  # 5
            ">",  # 6: empty at the end
            "",
            "**Source:**",  # 8
            "- Source: ",  # 9
            "- ",  # 10
            "3.",  # 11
            "- [ ]",  # 12
            "> one",  # 13
            ">",
            ">",  # 15: two empty in a row
            "> two",
        ]) + "\n")
        got = [(p.kind, p.line) for p in vp.validate(self.root) if p.rel == "Notes.md"]
        self.assertEqual(sorted(got), sorted([("SCRUB", n) for n in (2, 3, 6, 8, 9, 10, 11, 12, 15)]))
        self.assertTrue(all(not p.error for p in vp.validate(self.root)))

    def test_ordinary_text_is_not_flagged(self):
        self.put("Notes.md", "\n".join([
            "> *Read aloud:* The door slams.",
            ">",
            "> *Turn it down:* The door closes.",
            "",
            "| Name    | Value |",
            "|---------|-------|",
            "End of a sentence.  Next one.",
            "![[a.webp|300]]  ![[b.png|120]]",
            "-   wide list item",
            "1.  numbered item",
            "Source: the SRD 5.1",
            "Hard line break at the end  ",
            "    indented code   with  spaces",
            "`code  with  spaces`",
            "```",
            "- ",
            "Note:  inside a fence",
            "```",
        ]) + "\n")
        self.put("a.webp", "x")
        self.put("b.png", "x")
        self.assertEqual(self.kinds("Notes.md"), [])


class ForbiddenWords(FolderCase):
    def test_a_forbidden_word_is_reported_by_file_and_line_only(self):
        self.put("Lairs/02 Den.md", "# Den\n\nA {} lives here.\n".format(fx.SECRET.lower()))
        self.put("content/data.json", '{"path": "C:\\\\Users\\\\someone"}\n')
        self.put("NPCs/Contact.md", "Write to someone@example.org\n")
        found = self.found([fx.SECRET])
        self.assertIn("WORD  Lairs/02 Den.md:3: forbidden word, Windows path or e-mail address", found)
        self.assertIn("WORD  content/data.json:1: forbidden word, Windows path or e-mail address", found)
        self.assertIn("WORD  NPCs/Contact.md:1: forbidden word, Windows path or e-mail address", found)
        self.assertFalse(any(fx.SECRET.lower() in f.lower() for f in found))

    def test_the_projects_own_public_repository_address_is_not_a_forbidden_word(self):
        owner = "D14b0l1c"
        url = "https://github.com/" + owner + "/diabolic-vtt/blob/main/README.md#join-as-a-player"
        self.put("README.md", "# Read me\n\n[Join a game](" + url + ") and [License](https://github.com/" + owner + "/diabolic-vtt).\n")
        self.assertEqual([f for f in self.found([owner]) if f.startswith("WORD")], [])
        self.put("NPCs/Owner.md", "Made by " + owner + ", see " + url + "\n")
        self.put("NPCs/Other.md", "https://github.com/" + owner + "/another-project\n")
        found = self.found([owner])
        self.assertIn("WORD  NPCs/Owner.md:1: forbidden word, Windows path or e-mail address", found)
        self.assertIn("WORD  NPCs/Other.md:1: forbidden word, Windows path or e-mail address", found)
        self.assertFalse(any(f.startswith("WORD  README.md") for f in found))

    def test_a_forbidden_word_in_a_file_name_or_link_target_is_masked(self):
        self.put(f"Lairs/{fx.SECRET} Den.md", "# Den\n")
        self.put("Notes.md", f"[[{fx.SECRET} Gone]]\n")
        found = self.found([fx.SECRET])
        self.assertIn("NAME  Lairs/*** Den.md: forbidden word in the file name", found)
        self.assertIn("LINK  Notes.md:1: [[*** Gone]] names no file in the folder", found)
        self.assertFalse(any(fx.SECRET.lower() in f.lower() for f in found))

    def test_hero_names_are_reported_without_the_name(self):
        self.put("NPCs/Gossip.md", "# Gossip\nShe met Hero Alpha.\n")
        found = self.found(heroes=["Hero Alpha"])
        self.assertEqual(found, ["HERO  NPCs/Gossip.md:2: a hero's name"])

    def test_the_command_line_fails_without_printing_the_word(self):
        self.put("Lairs/02 Den.md", f"The {fx.SECRET} den.\n")
        scrub = fx.scrub_file(tempfile.mkdtemp(prefix="validate-scrub-"))
        p = subprocess.run([sys.executable, "-I", os.path.join(fx.TOOLS, "validate_public.py"), self.root, "--scrub", scrub],
                           capture_output=True, text=True, encoding="utf-8")
        shutil.rmtree(os.path.dirname(scrub))
        self.assertEqual(p.returncode, 1)
        self.assertIn("WORD  Lairs/02 Den.md:1", p.stdout)
        self.assertIn("CHECKS FAILED", p.stdout)
        self.assertNotIn(fx.SECRET, p.stdout + p.stderr)

    def test_a_clean_folder_passes_on_the_command_line(self):
        p = subprocess.run([sys.executable, "-I", os.path.join(fx.TOOLS, "validate_public.py"), self.root], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        self.assertIn("CHECKS PASSED (0 errors, 0 flags)", p.stdout)


if __name__ == "__main__":
    unittest.main()
