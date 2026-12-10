# Reference copy of tools/export_public.py as it was before publication profiles, staged export and validate_public.py.
# test_export_public.py runs it next to the current exporter on a synthetic vault to prove that the built-in default
# profile still produces byte-for-byte the same export. Do not change it: it is the baseline, not a tool.
"""Export a campaign from a private Obsidian vault into the public Diabolic VTT repo.

Usage:
  python export_public.py --vault <vault root> --campaign "<campaign folder>" \
         --out <repo>/campaigns/<slug> --scrub <private file with one forbidden word per line>

Leaves out player characters (Heroes/), raw exports, sessions and private planning notes,
rewrites paths for a stand-alone vault, swaps non-SRD book text for original summaries,
and fails if any forbidden word (real names, handles, paths) is left in the export.
"""
import argparse, json, os, re, shutil, sys

sys.stdout.reconfigure(encoding="utf-8")
ap = argparse.ArgumentParser()
ap.add_argument("--vault", required=True)
ap.add_argument("--campaign", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--scrub", required=True)
a = ap.parse_args()

SRC = os.path.join(a.vault, a.campaign)
OUT = a.out
KEEP = ["Lairs", "Monsters", "Villain", "NPCs", "Handouts", "Views"]
PLANNING_KEEP = ["Storyline.md", "Campaign Rules.md", "Lair Scaling.md", "Dynamic Monster Profiles.md", "Essence Collection and Corruption.md", "Candy Adjudication.md",
                 "NPC Assistance and Trust.md", "Campaign Clock and Progression.md", "Narrative and Endings.md", "Gameplay Balance Review.md", "DM Dice and Checks.md"]
HERO_DIR = "Heroes"
STORY_DIR = "Story & Rules"

if os.path.exists(OUT):
    shutil.rmtree(OUT)
os.makedirs(OUT)

heroes = [os.path.splitext(f)[0] for f in os.listdir(os.path.join(SRC, HERO_DIR)) if f.endswith(".md")]

for d in KEEP:
    shutil.copytree(os.path.join(SRC, d), os.path.join(OUT, d))
os.remove(os.path.join(OUT, "Views", "Heroes.base"))
os.makedirs(os.path.join(OUT, STORY_DIR))
for f in PLANNING_KEEP:
    shutil.copy2(os.path.join(SRC, "Planning", f), os.path.join(OUT, STORY_DIR, f))
shutil.copytree(os.path.join(a.vault, "Templates"), os.path.join(OUT, "Templates"))
# structured room data for the tabletop (room checks, room scenes), if the campaign has any
if os.path.isdir(os.path.join(SRC, "content")):
    shutil.copytree(os.path.join(SRC, "content"), os.path.join(OUT, "content"))

# --- ROOT NOTES: guides and other top-level notes (Home is rewritten below) ---
for f in os.listdir(SRC):
    if f.endswith(".md") and f != "00 Campaign Home.md":
        shutil.copy2(os.path.join(SRC, f), os.path.join(OUT, f))

# --- folder README so GitHub shows the cover (only if the vault has none of its own) ---
if not os.path.exists(os.path.join(SRC, "README.md")):
  open(os.path.join(OUT, "README.md"), "w", encoding="utf-8", newline="\n").write(
    "# Halloween Haunted Mansion\n\n"
    "![Halloween Haunted Mansion](Handouts/Mansion%20Cover.webp)\n\n"
    "A D&D 5E (2014) horror campaign for levels 1-10. Open this folder as an Obsidian vault and start at "
    "[00 Campaign Home](00%20Campaign%20Home.md).\n\n"
    "- Players: [Player's Guide](Player's%20Guide.md)\n"
    "- DM: [Dungeon Master's Guide](Dungeon%20Master's%20Guide.md)\n")

# --- Obsidian settings for a stand-alone vault ---
ob = os.path.join(OUT, ".obsidian")
os.makedirs(ob)
for f in ("core-plugins.json", "templates.json", "appearance.json"):
    p = os.path.join(a.vault, ".obsidian", f)
    if os.path.exists(p):
        shutil.copy2(p, ob)
app = json.load(open(os.path.join(a.vault, ".obsidian", "app.json"), encoding="utf-8"))
app.pop("userIgnoreFilters", None)
json.dump(app, open(os.path.join(ob, "app.json"), "w", encoding="utf-8"), indent=2)
json.dump({"items": [{"type": "file", "ctime": 0, "path": "00 Campaign Home.md", "title": "Campaign Home"}]},
          open(os.path.join(ob, "bookmarks.json"), "w", encoding="utf-8"), indent=2)

# --- non-SRD text -> original summaries ---
SWAP = {
    ("Monsters", "Banshee.md"): {
        "Detect Life": "She can feel the heartbeat of every living thing for miles around.",
        "Incorporeal Movement": "She drifts through walls, furniture and people as if they were fog (counts as difficult terrain).",
        "Horrifying Visage": "She shows her true, ruined face. Every living creature within 60 ft that sees it: Wis save (DC 13) or frightened for 1 minute.",
        "Wail (1/day)": "A scream of pure grief. Creatures within 30 ft: Con save (DC 13). In this campaign, a failed save deals 2 × H d10 psychic (half on a success) instead of anything deadlier; see Lair Scaling.",
    },
    ("Monsters", "Scarecrow.md"): {
        "False Appearance": "Standing still in the field, it looks exactly like an ordinary scarecrow.",
        "Terrifying Glare": "It locks its button eyes on one creature within 30 ft. Wis save (DC 11) or the target freezes in terror (paralyzed) until the end of the scarecrow's next turn; a target that saves can't be glared at again this night.",
        "Frightful Gaze (Recharge 5-6)": "One creature within 30 ft: Wis save (DC 11) or frightened for 1 minute, repeating the save at the end of each of its turns.",
    },
    ("NPCs", "Alistair Drevan.md"): {
        "Eldritch Invocation: Gift of the Ever-Living Ones": "While his familiar is close, his dark patron makes every healing he receives as strong as it can be.",
    },
}
for (folder, fname), swaps in SWAP.items():
    p = os.path.join(OUT, folder, fname)
    t = open(p, encoding="utf-8").read()
    for name, text in swaps.items():
        pat = re.compile(r"^(- \*\*" + re.escape(name) + r"\*\* [-–—] ).*$", re.M)
        t, k = pat.subn(lambda m: m.group(1) + text, t)
        if k > 1:
            sys.exit(f"SWAP FAILED: {fname} / {name} ({k} matches)")
        if k == 0:
            print(f"swap not needed (book text gone): {fname} / {name}")
    open(p, "w", encoding="utf-8", newline="\n").write(t)

# --- text clean-up in every note ---
def fix(t):
    for h in heroes:
        t = t.replace(f"[[{h}]]", "the heroes")
    t = t.replace("Halloween Haunted Mansion/", "")
    return t

for root, _, files in os.walk(OUT):
    for f in files:
        if f.endswith((".md", ".base")):
            p = os.path.join(root, f)
            t = open(p, encoding="utf-8").read()
            n = fix(t)
            if n != t:
                open(p, "w", encoding="utf-8", newline="\n").write(n)

# --- public Campaign Home ---
HOME = open(os.path.join(SRC, "00 Campaign Home.md"), encoding="utf-8").read()
HOME = re.sub(r"## Players\n.*?(?=\n## Heroes)", "", HOME, flags=re.S)
HOME = re.sub(r"## Heroes\n.*?(?=\n## NPCs)",
              "## Heroes\nPlayers bring their own characters (any 2014 5E class, level 1–4 to start). "
              "The campaign scales to the highest-level hero; see [[Lair Scaling]].\n", HOME, flags=re.S)
HOME = re.sub(r"\| Heroes \| .*\|\n", "", HOME)
HOME = re.sub(r"\| Sessions \| .*\|\n", "| Templates | Session and Lair Run note templates |\n", HOME)
HOME = re.sub(r"\| _raw \| .*\|\n", "", HOME)
HOME = HOME.replace("| Planning | Storyline, Campaign Rules, Lair Scaling, Campaign Status |",
                    f"| {STORY_DIR} | Storyline, Campaign Rules, Lair Scaling |")
HOME = re.sub(r"## Planning & sessions\n.*?(?=\n## Folders)",
              "## Running a game\n- Before each lair, fill in a *Lair Run* note from the Templates folder.\n", HOME, flags=re.S)
HOME = re.sub(r"^.*roll20\.net.*\n", "", HOME, flags=re.M)  # private game links stay private
HOME = re.sub(r"^.*\[\[Rulebooks\]\].*\n", "", HOME, flags=re.M)  # private rulebook PDFs are never exported
HOME = fix(HOME)
open(os.path.join(OUT, "00 Campaign Home.md"), "w", encoding="utf-8", newline="\n").write(HOME)

# --- checks ---
words = [w.strip() for w in open(a.scrub, encoding="utf-8") if w.strip() and not w.startswith("#")]
bad = re.compile(r"(?i)(" + "|".join(r"\b" + re.escape(w) + r"\b" for w in words) + r"|[A-Za-z]:\\\\|[\w.+-]+@[\w-]+\.[\w.]+)")
names, problems = {}, []
for root, _, files in os.walk(OUT):
    for f in files:
        names.setdefault(f, []).append(os.path.join(root, f))
        names.setdefault(os.path.splitext(f)[0], []).append(os.path.join(root, f))
for root, _, files in os.walk(OUT):
    for f in files:
        p = os.path.join(root, f)
        rel = os.path.relpath(p, OUT)
        if bad.search(f):
            problems.append(f"NAME  {rel}")
        if os.path.getsize(p) > 50 * 1024 * 1024:
            problems.append(f"BIG   {rel}")
        if f.endswith((".md", ".base", ".json")):
            t = open(p, encoding="utf-8").read()
            for m in bad.finditer(t):
                problems.append(f"WORD  {rel}: ...{t[max(0, m.start()-30):m.end()+30]!r}")
            if f.endswith(".md") and "Templates" not in rel:
                for m in re.finditer(r"!?\[\[([^\]|#]+)", t):
                    tgt = os.path.basename(m.group(1).strip())
                    if tgt and tgt not in names and tgt + ".md" not in names:
                        problems.append(f"LINK  {rel}: [[{m.group(1)}]]")
for h in heroes:
    for root, _, files in os.walk(OUT):
        for f in files:
            if f.endswith(".md") and h in open(os.path.join(root, f), encoding="utf-8").read():
                problems.append(f"HERO  {os.path.relpath(os.path.join(root, f), OUT)}: {h}")

count = sum(len(fs) for _, _, fs in os.walk(OUT))
size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(OUT) for f in fs)
print(f"exported {count} files, {size/1024/1024:.1f} MB -> {OUT}")
print("PROBLEMS:" if problems else "CHECKS PASSED")
for p in problems:
    print("  ", p)
sys.exit(1 if problems else 0)
