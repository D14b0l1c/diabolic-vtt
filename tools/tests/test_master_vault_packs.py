"""The repository's own campaign packs as the master vault holds them. Run from the repository root:
python -I -m unittest discover -s tools/tests

Each folder under campaigns/ opens on its own as a vault and inside the master vault (the repository root), so:
  - a pack checks clean on its own (tools/validate_public.py: no errors);
  - from the root, a wiki link of a pack never resolves to a note of another pack or of the rest of the vault: a name two
    packs share is linked by a relative Markdown link or by a folder path only that pack has (docs/campaign-publication.md,
    campaigns/01 Campaign Layout Standard.md);
  - an Obsidian Bases view lists only its own pack's folders, by either form of the folder path;
  - each pack has its own Templates folder with notes in it.
The exporter's guard (a legacy profile cannot wipe the master-vault sections) and the repeat export that writes and removes
nothing are in test_export_public.py.
"""
import os, re, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import validate_public as vp  # noqa: E402

CAMPAIGNS = os.path.join(ROOT, "campaigns")
PACKS = sorted(d for d in os.listdir(CAMPAIGNS) if os.path.isdir(os.path.join(CAMPAIGNS, d)) and not d.startswith("."))
SKIP_DIRS = {".git", ".github", ".obsidian", ".trash", "node_modules", "__pycache__"}


def vault_files():
    """Every file of the master vault, as a path from the repository root with forward slashes."""
    for d, dirs, files in os.walk(ROOT):
        dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS)
        for f in files:
            yield os.path.relpath(os.path.join(d, f), ROOT).replace(os.sep, "/")


class Vault:
    """Wiki link resolution as Obsidian does it in the master vault: a folder path matches the end of a file's path, a
    name alone a file of that name (or a note of that name or alias); a match in the linking note's own folder wins."""
    def __init__(self):
        self.files = list(vault_files())
        self.by_name = {}
        for rel in self.files:
            base = rel.rsplit("/", 1)[-1]
            self.by_name.setdefault(base, []).append(rel)
            if base.endswith(".md"):
                self.by_name.setdefault(base[:-3], []).append(rel)
                for alias in vp._aliases(vp._read(os.path.join(ROOT, rel))):
                    self.by_name.setdefault(alias, []).append(rel)

    def resolve(self, source, target):
        target = target.strip().lstrip("/")
        if "/" in target:
            tails = ("/" + target, "/" + target + ".md")
            found = [f for f in self.files if f.endswith(tails)]
        else:
            found = list(dict.fromkeys(self.by_name.get(target, [])))
        here = source.rsplit("/", 1)[0] + "/"
        near = [f for f in found if f.rsplit("/", 1)[0] + "/" == here]
        return near or found


def wiki_links(path):
    for n, line in vp._prose_lines(vp._read(path)):
        for m in vp.WIKI.finditer(line):
            target = m.group(1).strip().rstrip("\\").strip()
            if target:
                yield n, target


class Packs(unittest.TestCase):
    def test_there_are_packs(self):
        self.assertIn("halloween-haunted-mansion", PACKS)

    def test_each_pack_checks_clean_on_its_own(self):
        for pack in PACKS:
            with self.subTest(pack=pack):
                errors = [str(p) for p in vp.validate(os.path.join(CAMPAIGNS, pack)) if p.error]
                self.assertEqual(errors, [])

    def test_from_the_root_every_wiki_link_stays_in_its_own_pack(self):
        vault, wrong = Vault(), []
        for pack in PACKS:
            prefix = "campaigns/" + pack + "/"
            for rel in vault.files:
                if not (rel.startswith(prefix) and rel.endswith(".md")) or vp._in_templates(rel):
                    continue
                for n, target in wiki_links(os.path.join(ROOT, rel)):
                    found = vault.resolve(rel, target)
                    outside = [f for f in found if not f.startswith(prefix)]
                    if outside:
                        wrong.append(f"{rel}:{n}: [[{target}]] may open {outside[0]}")
        self.assertEqual(wrong, [], f"{len(wrong)} links: give the folder path or a relative Markdown link")

    def test_bases_list_only_their_own_pack(self):
        found = 0
        for pack in PACKS:
            for d, _, files in os.walk(os.path.join(CAMPAIGNS, pack)):
                for f in files:
                    if not f.endswith(".base"):
                        continue
                    found += 1
                    rel = os.path.relpath(os.path.join(d, f), CAMPAIGNS).replace(os.sep, "/")
                    folders = re.findall(r'inFolder\("([^"]*)"\)', vp._read(os.path.join(d, f)))
                    self.assertTrue(folders, rel + " filters by folder")
                    for folder in folders:
                        with self.subTest(base=rel, folder=folder):
                            inside = folder[len("campaigns/" + pack + "/"):] if folder.startswith("campaigns/" + pack + "/") else folder
                            self.assertFalse(inside.startswith("campaigns/"), "another pack's folder")
                            self.assertTrue(os.path.isdir(os.path.join(CAMPAIGNS, pack, inside)), "a folder of its own pack")
        self.assertGreater(found, 0, "the packs have Bases views")

    def test_each_pack_has_its_own_templates(self):
        for pack in PACKS:
            with self.subTest(pack=pack):
                t = os.path.join(CAMPAIGNS, pack, "Templates")
                self.assertTrue(os.path.isdir(t))
                self.assertTrue([f for f in os.listdir(t) if f.endswith(".md")])


if __name__ == "__main__":
    unittest.main()
