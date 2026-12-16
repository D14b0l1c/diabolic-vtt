"""Tests for tools/generate_dm_walkthrough.py: the door directory links to the chapter headings Obsidian-style."""
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

TOOLS = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOLS))
import generate_dm_walkthrough as gen  # noqa: E402

DIRECTORY_LINK = re.compile(r"^- \[\[#([^\]|]+)\|([^\]]+)\]\]$", re.M)


def headings(text):
    """Every Markdown heading text outside fenced code blocks."""
    found, fenced = [], False
    for line in text.splitlines():
        if line.lstrip().startswith(("```", "~~~")):
            fenced = not fenced
        elif not fenced:
            m = re.match(r"^#{1,6} +(.*?)\s*$", line)
            if m:
                found.append(m.group(1))
    return found


def directory_links(text):
    section = text.split("## D. Door directory", 1)[1].split("\n## ", 1)[0]
    return DIRECTORY_LINK.findall(section)


def check_links(case, text, expected_count):
    links = directory_links(text)
    case.assertEqual(len(links), expected_count)
    targets = [target for target, _ in links]
    case.assertEqual(len(set(t.casefold() for t in targets)), len(targets), "directory targets must be unique")
    all_headings = headings(text)
    for target, label in links:
        case.assertEqual(target, label)
        case.assertIsNone(re.search(r"[#|^\[\]:%\\]", target), target)
        exact = [h for h in all_headings if h == target]
        folded = [h for h in all_headings if h.casefold() == target.casefold()]
        case.assertEqual(len(exact), 1, f"{target!r} must match exactly one heading")
        case.assertEqual(len(folded), 1, f"{target!r} must match exactly one heading, ignoring case")
        case.assertIn(f"\n## {target}\n", text)


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def fixture_campaign(root, names):
    """A minimal campaign with the notes the generator reads; door names come from `names`."""
    rows = "\n".join(f"| {n} | [[{name}]] | x |" for n, name in enumerate(names, 1))
    write(root / "Handouts/Monster-List.md", f"# Monsters\n\n| Door | Lair | Monster |\n|---|---|---|\n{rows}\n")
    for name in ["00 Start", *names]:
        image = f"{name.split()[0]}.png"
        write(root / "Lairs/images" / image, "png")
        write(root / f"Lairs/{name}.md",
              f'---\nimage: "[[{image}]]"\n---\n# {name}\n\n![[{image}]]\n\n## Read aloud\n\nText for {name}.\n')
    write(root / "Villain/Umbraeth Final Encounter.md", "# Final\n\n## Setup\n\nFinale text.\n")
    write(root / "Story & Rules/Narrative and Endings.md", "# Endings\n\n## Victory\n\nEnding text.\n")
    template = root.parent / "template.md"
    write(template, "# Walkthrough\n\n## D. Door directory\n\n{{DOOR_DIRECTORY}}\n\n## E. Next\n\n{{CHAPTERS}}")
    return template


class HeadingTextTests(unittest.TestCase):
    def test_plain_titles_are_unchanged(self):
        for title in (gen.ENTRANCE, gen.FINAL, gen.ENDING, "19 Pumpkin-Headed Monster Patch"):
            self.assertEqual(gen.heading(title), title)

    def test_link_breaking_characters_become_spaces(self):
        self.assertEqual(gen.heading("05 Zombie: Graveyard"), "05 Zombie Graveyard")
        self.assertEqual(gen.heading("07 Witch #1 | Ritual ^Chamber [old]"), "07 Witch 1 Ritual Chamber old")
        self.assertEqual(gen.heading("08 50% \\ Crossroad"), "08 50 Crossroad")

    def test_title_with_nothing_linkable_is_refused(self):
        with self.assertRaises(ValueError):
            gen.heading(" #|: ")

    def test_duplicate_directory_headings_are_refused(self):
        with self.assertRaises(ValueError):
            gen.door_directory(["01 Hall", "01 hall"])

    def test_directory_uses_obsidian_heading_links(self):
        self.assertEqual(gen.door_directory(["01 Hall", "Final — End"]),
                         "- [[#01 Hall|01 Hall]]\n- [[#Final — End|Final — End]]")


class RealCampaignTests(unittest.TestCase):
    def test_directory_targets_are_unique_and_match_one_heading_each(self):
        text = gen.build()
        check_links(self, text, 23)
        self.assertNotRegex(text.split("## D. Door directory", 1)[1].split("\n## ", 1)[0], r"\]\(#")


class FixtureCampaignTests(unittest.TestCase):
    def test_unsafe_door_names_get_matching_safe_headings(self):
        names = [f"{n:02d} Lair {n}" for n in range(1, 21)]
        names[4] = "05 Zombie: Graveyard"
        names[6] = "07 Witch #1 Ritual ^Chamber"
        with tempfile.TemporaryDirectory() as tmp:
            campaign = Path(tmp) / "campaign"
            template = fixture_campaign(campaign, names)
            text = gen.build(campaign, template)
        check_links(self, text, 23)
        self.assertIn("- [[#05 Zombie Graveyard|05 Zombie Graveyard]]", text)
        self.assertIn("- [[#07 Witch 1 Ritual Chamber|07 Witch 1 Ritual Chamber]]", text)
        self.assertIn("Canonical source: [[05 Zombie: Graveyard]].", text)

    def test_check_mode_reports_current_and_stale(self):
        names = [f"{n:02d} Lair {n}" for n in range(1, 21)]
        script = str(TOOLS / "generate_dm_walkthrough.py")
        with tempfile.TemporaryDirectory() as tmp:
            campaign = Path(tmp) / "campaign"
            template = fixture_campaign(campaign, names)
            args = [sys.executable, "-I", script, "--campaign", str(campaign), "--template", str(template)]
            stale = subprocess.run([*args, "--check"], capture_output=True, text=True)
            self.assertEqual(stale.returncode, 1, stale.stderr)
            self.assertIn("stale", stale.stderr)
            written = subprocess.run(args, capture_output=True, text=True)
            self.assertEqual(written.returncode, 0, written.stderr)
            current = subprocess.run([*args, "--check"], capture_output=True, text=True)
            self.assertEqual(current.returncode, 0, current.stderr)
            self.assertIn("current", current.stdout)


if __name__ == "__main__":
    unittest.main()
