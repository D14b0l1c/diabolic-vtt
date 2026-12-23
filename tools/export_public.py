"""Export a campaign from a private Obsidian vault into the public Diabolic VTT repo.

Usage:
  python export_public.py --vault <vault root> --campaign "<campaign folder>" \
         --out <repo>/campaigns/<slug> --scrub <private file with one forbidden word per line> \
         [--profile <publication profile .json>] [--dry-run] [--strict] [--prune-unknown]

Publication is default-deny: only what the publication profile lists is exported. --profile is a profile file, or the
name of one kept in tools/publication-profiles/ (--profile winter-wonderland is the Winter Wonderland pack's). Without
--profile the built-in profile for the Halloween Haunted Mansion is used: it exports the vault's folder layout (guides in Player Guide/ and
DM Secrets/, housekeeping notes and Views in Planning/, heroes in Characters/Heroes, the campaign's own Templates/, and the
master-vault sections Locations/, Storyline/, Maps/, Mechanics/, Artwork/ and the Characters index note) as the repo
folder. The repo folder is a campaign pack inside the repository's master vault: no Obsidian settings are written into
it (the repository root holds the vault settings). Player characters
(any Heroes folder), sessions, raw sources, rulebooks and private planning notes are never exported, even inside an
allowed folder, and so are secrets (.env, credentials), .git, .trash, symbolic links and notes whose front matter says
private: true or publish: false. <!-- private:start --> ... <!-- private:end --> blocks are cut out of every note.

The export is built in a staging folder next to --out and checked (validate_public.py: forbidden words, hero names,
links, images, scrub damage). Only when every check passes is --out touched: a new --out is the stage renamed; an
existing --out stays the same folder (a running game may have it mounted) and is updated in place: new and changed files
are written, identical files are left alone, and files and folders the export no longer has are removed. A published
file the profile does not know (outside every folder and file the profile writes, such as a folder added to the repo
by hand) is never removed silently: the export refuses and lists it, and --prune-unknown removes it. A failed check
leaves the previous export untouched; a write that fails part-way is reported and a re-run completes it. --dry-run
lists what would be included, excluded, flagged and removed from --out, and writes nothing to --out.
See docs/campaign-publication.md.
"""
import argparse, copy, fnmatch, json, os, re, shutil, stat, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import validate_public  # noqa: E402  (next to this script; found even when Python runs isolated)

# ---------- the built-in publication profile: the Halloween Haunted Mansion, from its vault's folder layout ----------
PLANNING_KEEP = ["Storyline.md", "Campaign Rules.md", "Lair Scaling.md", "Dynamic Monster Profiles.md", "Essence Collection and Corruption.md", "Candy Adjudication.md",
                 "NPC Assistance and Trust.md", "Campaign Clock and Progression.md", "Narrative and Endings.md", "Gameplay Balance Review.md", "DM Dice and Checks.md"]
# vault housekeeping notes in Planning: published where they are (the tabletop hides them from the reference menu)
HOUSEKEEPING = ["Campaign Release Review.md", "Campaign Search Index.md", "Vault Validation.md", "Vault Redundancy Audit.md",
                "Playtest Validation Record.md", "Map Audit.md"]
# the Obsidian Bases views shown on the campaign home, named one by one (Planning/Views/Heroes.base stays private)
VIEWS = ["Lairs.base", "Monsters.base"]
STORY_DIR = "Story & Rules"
# master-vault authoring sections (campaigns/01 Campaign Layout Standard.md): location hubs and index notes, published
# whole. Characters/ also holds the heroes, so only its index note is named.
LAYOUT_DIRS = ["Locations", "Storyline", "Maps", "Mechanics", "Artwork"]
LAYOUT_NOTES = ["Characters/00 Haunted Mansion Characters.md"]
DEFAULT_PROFILE = {
    "name": "halloween-haunted-mansion",
    "heroes": "Characters/Heroes",
    "include": [{"src": d} for d in ["Lairs", "Monsters", "Villain", "NPCs", "Handouts", "Player Guide", "DM Secrets"]]
    + [{"src": "Planning/Views/" + f} for f in VIEWS]
    + [{"src": "Planning/" + f, "optional": True} for f in HOUSEKEEPING]
    + [{"src": "Planning/" + f, "dest": STORY_DIR + "/" + f} for f in PLANNING_KEEP]
    + [{"src": d} for d in LAYOUT_DIRS]
    + [{"src": f} for f in LAYOUT_NOTES]
    + [{"src": "Templates"},  # the campaign's own templates, in the campaign folder
       {"src": "content", "optional": True},  # structured room data for the tabletop (room checks, room scenes)
       {"src": "*.md"}],  # top-level notes (Home is rewritten below)
    # folder README so GitHub shows the cover (only if the vault has none of its own)
    "readme": "# Halloween Haunted Mansion\n\n"
              "![Halloween Haunted Mansion](Handouts/Mansion%20Cover.webp)\n\n"
              "A D&D 5E (2014) horror campaign for levels 1-10. Open this folder as an Obsidian vault and start at "
              "[00 Campaign Home](00%20Campaign%20Home.md).\n\n"
              "- Players: [Player's Guide](Player%20Guide/Player's%20Guide.md)\n"
              "- DM: [Dungeon Master's Guide](DM%20Secrets/Dungeon%20Master's%20Guide.md)\n",
    # no "obsidian" key: the pack sits inside the repository's master vault, whose settings live at the repository root
    # non-SRD text -> original summaries
    "swaps": [
        {"file": "Monsters/Banshee.md", "lines": {
            "Detect Life": "She can feel the heartbeat of every living thing for miles around.",
            "Incorporeal Movement": "She drifts through walls, furniture and people as if they were fog (counts as difficult terrain).",
            "Horrifying Visage": "She shows her true, ruined face. Every living creature within 60 ft that sees it: Wis save (DC 13) or frightened for 1 minute.",
            "Wail (1/day)": "A scream of pure grief. Creatures within 30 ft: Con save (DC 13). In this campaign, a failed save deals 2 × H d10 psychic (half on a success) instead of anything deadlier; see Lair Scaling.",
        }},
        {"file": "Monsters/Scarecrow.md", "lines": {
            "False Appearance": "Standing still in the field, it looks exactly like an ordinary scarecrow.",
            "Terrifying Glare": "It locks its button eyes on one creature within 30 ft. Wis save (DC 11) or the target freezes in terror (paralyzed) until the end of the scarecrow's next turn; a target that saves can't be glared at again this night.",
            "Frightful Gaze (Recharge 5-6)": "One creature within 30 ft: Wis save (DC 11) or frightened for 1 minute, repeating the save at the end of each of its turns.",
        }},
        {"file": "NPCs/Alistair Drevan.md", "lines": {
            "Eldritch Invocation: Gift of the Ever-Living Ones": "While his familiar is close, his dark patron makes every healing he receives as strong as it can be.",
        }},
    ],
    # the private map-making notes kept beside the published Maps index stay in the vault
    "exclude": ["Maps/Map Breakdowns"],
    "strip": ["Halloween Haunted Mansion/"],
    # public Campaign Home
    "home": {"src": "00 Campaign Home.md", "rewrite": [
        {"pattern": r"## Players\n.*?(?=\n## Heroes)", "flags": "s", "replace": ""},
        {"pattern": r"## Heroes\n.*?(?=\n## NPCs)", "flags": "s",
         "replace": "## Heroes\nPlayers bring their own characters (any 2014 5E class, level 1–4 to start). "
                    "The campaign scales to the average hero level; see [[Lair Scaling]].\n"},
        {"pattern": r"\| (?:Characters/)?Heroes \| .*\|\n", "replace": ""},
        {"pattern": r"\| Characters \| .*\|\n", "replace": ""},  # in this campaign it only holds the heroes
        {"pattern": r"\| Sessions \| .*\|\n", "replace": "| Templates | Session and Lair Run note templates |\n"},
        {"pattern": r"\| _raw \| .*\|\n", "replace": ""},
        {"pattern": r"\| Views \| .*\|\n", "replace": "| Player Guide | Player's Guide (the only file to give players) |\n"
                                                     "| DM Secrets | Dungeon Master's Guide, First-Time Dungeon Master Guide |\n"
                                                     "| Planning | release review, search index, vault validation; Views: the tables shown on this page (don't edit) |\n"},
        {"text": "| Planning | Storyline, Campaign Rules, Lair Scaling, Campaign Status |",
         "replace": f"| {STORY_DIR} | Storyline, Campaign Rules, Lair Scaling |"},
        {"pattern": r"## Planning & sessions\n.*?(?=\n## Folders)", "flags": "s",
         "replace": "## Running a game\n- Before each lair, fill in a *Lair Run* note from the Templates folder.\n"},
        {"pattern": r"^.*roll20\.net.*\n", "flags": "m", "replace": ""},  # private game links stay private
        {"pattern": r"^.*\[\[Rulebooks\]\].*\n", "flags": "m", "replace": ""},  # private rulebook PDFs are never exported
    ]},
}

# ---------- what is never published, whatever a profile lists ----------
# a folder or file with one of these names (a whole path part, any letter case, with or without its extension), at any
# depth: "Heroes/" and "Heroes.md" are private, "Hall of Heroes.md" is not
PRIVATE_NAMES = {"heroes": "heroes", "sessions": "sessions", "_raw": "raw sources", "raw": "raw sources",
                 "raw sources": "raw sources", "raw-sources": "raw sources", "rulebooks": "rulebooks", "private": "private",
                 "credentials": "secrets", "secrets": "secrets", ".env": "secrets",
                 ".git": "version control", ".trash": "Obsidian trash", ".obsidian": "Obsidian settings"}
# a note whose front matter says one of these is private wherever it is
MARKED_PRIVATE = re.compile(r"\A\ufeff?---[ \t]*\r?\n(?:(?!---)[^\n]*\n)*?(?:private:[ \t]*true|publish:[ \t]*false)[ \t]*\r?$", re.I | re.M)
PRIVATE_EXT = {".pdf": "PDF (rulebooks are never published)"}
# a Planning folder holds private planning notes: its notes are only exported when a profile names them one by one
PLANNING = "planning"
PROFILE_KEYS = {"name", "heroes", "include", "exclude", "readme", "obsidian", "swaps", "strip", "home", "allow_pdf"}
INCLUDE_KEYS = {"src", "dest", "from", "optional"}
FLAGS = {"s": re.S, "m": re.M, "i": re.I}


class ExportError(Exception):
    pass


def _read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def _write(p, text, newline="\n"):
    with open(p, "w", encoding="utf-8", newline=newline) as f:
        f.write(text)


BUNDLED_PROFILES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "publication-profiles")


def profile_path(name):
    """The file --profile means: the path as given when it is a file, else the bundled profile of that name."""
    if os.path.isfile(name) or os.sep in name or "/" in name or name.endswith(".json"):
        return name
    bundled = os.path.join(BUNDLED_PROFILES, name + ".json")
    if not os.path.isfile(bundled):
        known = sorted(f[:-5] for f in os.listdir(BUNDLED_PROFILES) if f.endswith(".json"))
        raise ExportError(f"no profile file and no bundled profile named {name!r} (bundled: {', '.join(known)})")
    return bundled


def load_profile(path):
    path = profile_path(path)
    prof = json.loads(_read(path))
    check_profile(prof, path)
    return prof


def check_profile(prof, where="profile"):
    if not isinstance(prof, dict):
        raise ExportError(f"{where}: a profile is a JSON object")
    unknown = set(prof) - PROFILE_KEYS
    if unknown:
        raise ExportError(f"{where}: unknown keys {sorted(unknown)}")
    if not isinstance(prof.get("include"), list) or not prof["include"]:
        raise ExportError(f"{where}: 'include' must list what to export (publication is default-deny)")
    for inc in prof["include"]:
        if not isinstance(inc, dict) or not isinstance(inc.get("src"), str) or set(inc) - INCLUDE_KEYS:
            raise ExportError(f"{where}: bad include entry {inc!r}")
        for key in ("src", "dest"):
            p = inc.get(key)
            if p is not None and (p.startswith(("/", "\\")) or ".." in re.split(r"[/\\]", p) or re.match(r"^[A-Za-z]:", p)):
                raise ExportError(f"{where}: {key} must be a relative path inside the folder: {p!r}")
        if inc.get("from", "campaign") not in ("campaign", "vault"):
            raise ExportError(f"{where}: 'from' is 'campaign' or 'vault': {inc!r}")


def _posix(p):
    return p.replace(os.sep, "/").strip("/")


def private_reason(rel, explicit=False, allow_pdf=False):
    """Why a source path is never published, or None. rel is relative to the campaign (or vault) folder.
    explicit = the profile names this very file, which lets a single planning note through (never a private one)."""
    parts = [p for p in _posix(rel).split("/") if p]
    for i, part in enumerate(parts):
        name = os.path.splitext(part)[0] if i == len(parts) - 1 else part
        for key in (part.lower(), name.lower()):
            if key.startswith(".env"):
                key = ".env"
            if key in PRIVATE_NAMES:
                return f"private ({PRIVATE_NAMES[key]})"
    if not explicit and any(part.lower() == PLANNING for part in parts[:-1]):
        return "private planning (list a planning note by its own path to publish it)"
    ext = os.path.splitext(parts[-1])[1].lower() if parts else ""
    if ext in PRIVATE_EXT and not allow_pdf:
        return "private " + PRIVATE_EXT[ext]
    return None


class Plan:
    """What an export copies: files (source -> destination), folders to create, and what it leaves out and why."""
    def __init__(self):
        self.files, self.dirs, self.excluded = [], [], []

    def add(self, src, dest, label):
        self.files.append((src, dest, label))


def file_reason(path, rel, explicit, allow_pdf, patterns):
    """Why one source file is left out, or None: a private path, a link, a note marked private, the profile's excludes."""
    why = private_reason(rel, explicit, allow_pdf)
    if why:
        return why
    if os.path.islink(path):
        return "private (a link to elsewhere is never followed)"
    if path.endswith(".md"):
        with open(path, encoding="utf-8", errors="replace") as f:
            if MARKED_PRIVATE.match(f.read(4096)):
                return "private (marked in its front matter)"
    return "excluded by the profile" if _excluded_by_profile(rel, patterns) else None


def _excluded_by_profile(rel, patterns):
    return any(fnmatch.fnmatchcase(rel, p) or fnmatch.fnmatchcase(rel, p.rstrip("/") + "/*") for p in patterns)


def make_plan(vault, campaign, prof):
    """Every file the profile lets through, in profile order. Raises ExportError when a required source is missing."""
    src_root, plan = os.path.join(vault, campaign), Plan()
    allow_pdf, patterns = bool(prof.get("allow_pdf")), [_posix(p) for p in prof.get("exclude", [])]
    home = (prof.get("home") or {}).get("src")
    for inc in prof["include"]:
        base = vault if inc.get("from") == "vault" else src_root
        src, dest = _posix(inc["src"]), _posix(inc.get("dest", "" if any(c in inc["src"] for c in "*?[") else inc["src"]))
        tag = "vault:" if inc.get("from") == "vault" else ""  # how a vault-level source is shown in reports
        label = tag + src
        if any(c in src for c in "*?["):  # a pattern: matching files in one folder, not its subfolders
            folder, pat = os.path.split(src)
            fdir = os.path.join(base, folder)
            if not os.path.isdir(fdir):
                if inc.get("optional"):
                    continue
                raise ExportError(f"missing folder for {src}")
            for f in sorted(os.listdir(fdir)):
                rel = _posix(os.path.join(folder, f))
                if not fnmatch.fnmatchcase(f, pat) or not os.path.isfile(os.path.join(fdir, f)):
                    continue
                if not tag and rel == home:
                    continue  # written by the home rewrite
                why = file_reason(os.path.join(fdir, f), rel, False, allow_pdf, patterns)
                if why:
                    plan.excluded.append((tag + rel, why))
                else:
                    plan.add(os.path.join(fdir, f), _posix(os.path.join(dest, f)), tag + rel)
            continue
        path = os.path.join(base, src)
        if os.path.isfile(path):
            why = file_reason(path, src, True, allow_pdf, patterns)
            if why:
                plan.excluded.append((label, why))
            else:
                plan.add(path, dest, label)
            continue
        if not os.path.isdir(path):
            if inc.get("optional"):
                continue
            raise ExportError(f"missing: {label}")
        why = private_reason(src + "/x", False, allow_pdf) or ("private (a link to elsewhere is never followed)" if os.path.islink(path) else None)
        if why or _excluded_by_profile(src, patterns):
            plan.excluded.append((label + "/", why or "excluded by the profile"))
            continue
        plan.dirs.append(dest)
        for d, dirs, files in os.walk(path):
            dirs.sort()
            rel_dir = _posix(os.path.relpath(d, path))
            rel_dir = "" if rel_dir == "." else rel_dir
            keep = []
            for sub in dirs:
                rel = _posix(os.path.join(src, rel_dir, sub))
                why = (private_reason(rel + "/x", False, allow_pdf) or ("private (a link to elsewhere is never followed)" if os.path.islink(os.path.join(d, sub)) else None)
                       or ("excluded by the profile" if _excluded_by_profile(rel, patterns) else None))
                if why:
                    plan.excluded.append((tag + rel + "/", why))
                else:
                    keep.append(sub)
                    plan.dirs.append(_posix(os.path.join(dest, rel_dir, sub)))
            dirs[:] = keep
            for f in sorted(files):
                rel = _posix(os.path.join(src, rel_dir, f))
                why = file_reason(os.path.join(d, f), rel, False, allow_pdf, patterns)
                if why:
                    plan.excluded.append((tag + rel, why))
                else:
                    plan.add(os.path.join(d, f), _posix(os.path.join(dest, rel_dir, f)), tag + rel)
    return plan


def unlisted(src_root, plan, home):
    """Campaign files the profile does not list (default-deny), a whole untouched folder as one line."""
    used = {os.path.normcase(os.path.abspath(s)) for s, _, _ in plan.files}
    if home:
        used.add(os.path.normcase(os.path.abspath(os.path.join(src_root, home))))
    seen = {lbl.rstrip("/") for lbl, _ in plan.excluded}
    out = []

    def walk(d, rel):
        for name in sorted(os.listdir(d)):
            p, r = os.path.join(d, name), _posix(os.path.join(rel, name))
            if r in seen:
                continue
            if os.path.isdir(p):
                inside = [os.path.normcase(os.path.abspath(os.path.join(x, f))) for x, _, fs in os.walk(p) for f in fs]
                if not any(i in used for i in inside):
                    if inside:
                        # a folder that only holds private files (Characters/ around Heroes/) says why
                        inner = {private_reason(_posix(os.path.relpath(os.path.join(x, f), src_root))) for x, _, fs in os.walk(p) for f in fs}
                        why = private_reason(r + "/x") or (inner.pop() if len(inner) == 1 and None not in inner else "not in the publication profile")
                        out.append((f"{r}/ ({len(inside)} files)", why))
                else:
                    walk(p, r)
            elif os.path.normcase(os.path.abspath(p)) not in used:
                out.append((r, private_reason(r) or "not in the publication profile"))
    walk(src_root, "")
    return out


# a block on lines of its own goes with its lines; a block inside a line goes with the spaces before it
_BODY = r"<!--\s*private:start\s*-->(?:(?!<!--\s*private:(?:start|end)\s*-->).)*<!--\s*private:end\s*-->"  # no marker inside
PRIVATE_LINES = re.compile(r"^[ \t]*" + _BODY + r"[ \t]*(?:\n|\Z)", re.S | re.I | re.M)
PRIVATE_INLINE = re.compile(r"[ \t]*" + _BODY, re.S | re.I)
PRIVATE_MARK = re.compile(r"<!--\s*private:(start|end)\s*-->", re.I)


def cut_private(text):
    """text without its <!-- private:start --> ... <!-- private:end --> blocks; error when a marker is left unpaired."""
    if not PRIVATE_MARK.search(text):
        return text, None
    out = PRIVATE_INLINE.sub("", PRIVATE_LINES.sub("", text))
    left = PRIVATE_MARK.search(out)
    return out, (f"unpaired private:{left.group(1).lower()} marker" if left else None)


def build(stage, vault, campaign, prof, plan, log=print):
    """Write the export into the (empty) stage folder. Returns problems found while building (unpaired private markers)."""
    src_root, problems = os.path.join(vault, campaign), []
    heroes_dir = os.path.join(src_root, prof["heroes"]) if prof.get("heroes") else None
    heroes = [os.path.splitext(f)[0] for f in os.listdir(heroes_dir) if f.endswith(".md")] if heroes_dir and os.path.isdir(heroes_dir) else []
    for d in plan.dirs:
        os.makedirs(os.path.join(stage, d), exist_ok=True)
    for src, dest, _ in plan.files:
        out = os.path.join(stage, dest)
        os.makedirs(os.path.dirname(out) or stage, exist_ok=True)
        shutil.copy2(src, out)

    if prof.get("readme") is not None and not os.path.exists(os.path.join(src_root, "README.md")):
        _write(os.path.join(stage, "README.md"), prof["readme"])

    ob_prof = prof.get("obsidian")
    if ob_prof is not None:
        ob = os.path.join(stage, ".obsidian")
        os.makedirs(ob)
        for f in ob_prof.get("copy", []):
            p = os.path.join(vault, ".obsidian", f)
            if os.path.exists(p):
                shutil.copy2(p, ob)
        app_json = os.path.join(vault, ".obsidian", "app.json")
        if not os.path.exists(app_json):
            raise ExportError("missing: vault:.obsidian/app.json")
        app = json.loads(_read(app_json))
        for k in ob_prof.get("drop", []):
            app.pop(k, None)
        # written with the platform's line endings, as the export always has
        _write(os.path.join(ob, "app.json"), json.dumps(app, indent=2), newline=None)
        _write(os.path.join(ob, "bookmarks.json"), json.dumps({"items": [{"type": "file", "ctime": 0, "path": b["path"], "title": b["title"]}
                                                                         for b in ob_prof.get("bookmarks", [])]}, indent=2), newline=None)

    for sw in prof.get("swaps", []):
        p = os.path.join(stage, sw["file"])
        if not os.path.exists(p):
            raise ExportError(f"SWAP FAILED: {sw['file']} is not in the export")
        fname = os.path.basename(sw["file"])
        t = _read(p)
        for name, text in sw["lines"].items():
            pat = re.compile(r"^(- \*\*" + re.escape(name) + r"\*\* [-–—] ).*$", re.M)
            t, k = pat.subn(lambda m: m.group(1) + text, t)
            if k > 1:
                raise ExportError(f"SWAP FAILED: {fname} / {name} ({k} matches)")
            if k == 0:
                log(f"swap not needed (book text gone): {fname} / {name}")
        _write(p, t)

    strip = prof["strip"] if "strip" in prof else [_posix(campaign) + "/"]

    def fix(t, rel):
        for h in heroes:
            t = t.replace(f"[[{h}]]", "the heroes")
        for s in strip:
            t = t.replace(s, "")
        if rel.endswith(".md"):
            t, err = cut_private(t)
            if err:
                problems.append(validate_public.Problem("PRIV", rel, 0, err))
        return t

    for root, _, files in os.walk(stage):
        for f in files:
            if f.endswith((".md", ".base")):
                p = os.path.join(root, f)
                t = _read(p)
                n = fix(t, _posix(os.path.relpath(p, stage)))
                if n != t:
                    _write(p, n)

    home = prof.get("home")
    if home:
        hp = os.path.join(src_root, home["src"])
        if not os.path.exists(hp):
            raise ExportError(f"missing: {home['src']}")
        t = _read(hp)
        for rw in home.get("rewrite", []):
            if "text" in rw:
                t = t.replace(rw["text"], rw["replace"])
            else:
                fl = 0
                for c in rw.get("flags", ""):
                    fl |= FLAGS[c]
                t = re.sub(rw["pattern"], rw["replace"], t, flags=fl)
        dest = home.get("dest", home["src"])
        t = fix(t, dest)
        _write(os.path.join(stage, dest), t)
    return problems, heroes


def generated(stage, plan):
    """Files in the stage that no plan entry copied (README, Obsidian settings, the rewritten home)."""
    copied = {d for _, d, _ in plan.files}
    out = []
    for root, _, files in os.walk(stage):
        for f in files:
            rel = _posix(os.path.relpath(os.path.join(root, f), stage))
            if rel not in copied:
                out.append(rel)
    return sorted(out)


class SyncError(Exception):
    """Writing the checked export into --out failed part-way: out holds part of the new export."""


def _is_link(st):
    """A symbolic link, a Windows junction or any other reparse point: never followed, never written through."""
    return stat.S_ISLNK(st.st_mode) or bool(getattr(st, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0))


def check_out(out):
    """Refuse an --out that is a link or not a folder (before anything is built or written)."""
    try:
        st = os.lstat(out)
    except FileNotFoundError:
        return
    if _is_link(st):
        raise ExportError(f"--out is a link; give the folder itself: {out}")
    if not stat.S_ISDIR(st.st_mode):
        raise ExportError(f"--out is not a folder: {out}")


def _entries(root):
    """{relative path: "dir", "file" or "other"} under root, without following links ("other": links and special files)."""
    found = {}

    def walk(d, rel):
        with os.scandir(d) as it:
            for e in sorted(it, key=lambda e: e.name):
                r = e.name if not rel else rel + "/" + e.name
                st = e.stat(follow_symlinks=False)
                if _is_link(st):
                    found[r] = "other"
                elif stat.S_ISDIR(st.st_mode):
                    found[r] = "dir"
                    walk(e.path, r)
                else:
                    found[r] = "file" if stat.S_ISREG(st.st_mode) else "other"
    walk(root, "")
    return found


def _same_bytes(a, b):
    if os.path.getsize(a) != os.path.getsize(b):
        return False
    with open(a, "rb") as fa, open(b, "rb") as fb:
        while True:
            x, y = fa.read(1 << 20), fb.read(1 << 20)
            if x != y:
                return False
            if not x:
                return True


def sync_dir(stage, out):
    """Make the existing folder out hold exactly what the checked stage holds, keeping out itself (the same folder, so a
    bind mount or an open handle on it stays valid). Identical files are left alone, timestamps included; new and changed
    files are written (each one whole, through a temporary file and a rename); then files, links and empty folders the
    export no longer has are removed. Links inside out are never followed: one in the way is removed as an entry.
    Returns (written, removed, unchanged). Raises SyncError, naming what was already done, when a step fails."""
    try:
        new, old = _entries(stage), _entries(out)
    except OSError as e:  # nothing is written yet
        raise ExportError(f"cannot read {out}: {e.strerror or e}") from e
    fold = {k.casefold(): k for k in new}
    # out entries in the way of the export: a different kind, or the same name in another letter case (one file on a
    # case-insensitive disk); removed first, with everything under them
    blocking = {k for k, kind in old.items() if fold.get(k.casefold()) is not None and (fold[k.casefold()] != k or new[k] != kind)}
    blocking |= {k for k in old if any(k.startswith(b + "/") for b in blocking if old[b] == "dir")}
    stale = {k for k in old if k not in new} - blocking
    written, removed, unchanged = [], [], 0

    def remove(keys):
        for k in sorted(keys, key=lambda k: (old[k] == "dir", -k.count("/"), k)):  # files and links first, deepest folders next
            p = os.path.join(out, *k.split("/"))
            (os.rmdir if old[k] == "dir" else os.unlink)(p)  # unlink removes a link itself, never what it points to
            removed.append(k)

    step = "removing"
    try:
        remove(blocking)
        for k in sorted(new):
            target = os.path.join(out, *k.split("/"))
            if new[k] == "dir":
                if old.get(k) != "dir" or k in blocking:
                    step = f"creating {k}/"
                    os.mkdir(target)
                    written.append(k + "/")
                continue
            if old.get(k) == "file" and k not in blocking and _same_bytes(os.path.join(stage, *k.split("/")), target):
                unchanged += 1
                continue
            step = f"writing {k}"
            fd, tmp = tempfile.mkstemp(prefix=".export-tmp-", dir=os.path.dirname(target))
            os.close(fd)
            try:
                shutil.copy2(os.path.join(stage, *k.split("/")), tmp)
                os.replace(tmp, target)  # replaces a link at target as an entry; never writes through it
            except BaseException:
                if os.path.exists(tmp):
                    os.unlink(tmp)
                raise
            written.append(k)
        step = "removing"
        remove(stale)
    except OSError as e:
        raise SyncError(f"{step}: {e.strerror or e}", written, removed) from e
    return written, removed, unchanged


def profile_paths(prof):
    """What a profile writes into --out: (folders and files by path, (folder, file-name pattern) pairs)."""
    paths, patterns = set(), []
    for inc in prof["include"]:
        src = _posix(inc["src"])
        if any(c in src for c in "*?["):
            patterns.append((_posix(inc.get("dest", "")), os.path.basename(src)))
        else:
            paths.add(_posix(inc.get("dest", src)))
    if prof.get("readme") is not None:
        paths.add("README.md")
    if prof.get("home"):
        paths.add(_posix(prof["home"].get("dest", prof["home"]["src"])))
    if prof.get("obsidian") is not None:
        paths.add(".obsidian")
    return paths, patterns


def known_to_profile(rel, paths, patterns):
    """True when rel (a path inside --out) lies in a folder or file the profile writes."""
    parts = rel.split("/")
    if any("/".join(parts[:i]) in paths for i in range(1, len(parts) + 1)):
        return True
    folder, name = (rel.rsplit("/", 1) if "/" in rel else ("", rel))
    return any(folder == d and fnmatch.fnmatchcase(name, pat) for d, pat in patterns)


def removals(stage, out, prof):
    """Files in an existing out that the checked stage does not have: (all of them, those the profile does not know).
    Links and special files are not published files: the sync removes them as entries and they are not listed."""
    if not os.path.isdir(out) or os.path.islink(out):
        return [], []
    new, old = _entries(stage), _entries(out)
    fold = {k.casefold() for k in new}
    gone = sorted(k for k, kind in old.items() if kind == "file" and k.casefold() not in fold)
    paths, patterns = profile_paths(prof)
    return gone, [k for k in gone if not known_to_profile(k, paths, patterns)]


def put_in_place(stage, out, log=print):
    """Put the checked stage at out: a new out is the stage renamed; an existing out is updated in place (sync_dir)."""
    if not os.path.lexists(out):
        os.replace(stage, out)
        return
    written, removed, unchanged = sync_dir(stage, out)
    log(f"updated {out} in place: {len(written)} written, {len(removed)} removed, {unchanged} unchanged")


def export(vault, campaign, out, scrub, profile=None, dry_run=False, strict=False, log=print, prune_unknown=False):
    """Run an export. Returns the exit code: 0 when it passed (and, unless dry_run, was put in place at out), 1 otherwise.
    Published files in out that the profile does not know stop the export unless prune_unknown is set."""
    prof = copy.deepcopy(profile if profile is not None else DEFAULT_PROFILE)
    check_profile(prof)
    words = validate_public.read_words(scrub)
    mask_re = validate_public.forbidden_pattern(words)
    mask = lambda s: mask_re.sub("***", s)
    src_root = os.path.join(vault, campaign)
    if not os.path.isdir(src_root):
        raise ExportError(f"no campaign folder: {campaign}")
    out = os.path.abspath(out)
    if not dry_run:
        check_out(out)
    plan = make_plan(vault, campaign, prof)
    if dry_run:
        stage = tempfile.mkdtemp(prefix="export-dry-run-")
    else:
        os.makedirs(os.path.dirname(out), exist_ok=True)
        stage = tempfile.mkdtemp(prefix=".export-", dir=os.path.dirname(out))
        umask = os.umask(0)
        os.umask(umask)
        os.chmod(stage, 0o777 & ~umask)  # the published folder gets ordinary permissions, not mkdtemp's private ones
    try:
        problems, heroes = build(stage, vault, campaign, prof, plan, log=lambda s: log(mask(s)))
        problems += validate_public.validate(stage, words, heroes)
        count = sum(len(fs) for _, _, fs in os.walk(stage))
        size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(stage) for f in fs)
        errors = [p for p in problems if p.error or strict]
        flags = [p for p in problems if not (p.error or strict)]
        if dry_run:
            log(f"DRY RUN: nothing is written to {out}")
            made = generated(stage, plan)
            log(f"INCLUDED ({len(plan.files) + len(made)} files):")
            for _, dest, label in plan.files:
                log(mask(f"  + {dest}" + (f"  (from {label})" if label != dest else "")))
            for rel in made:
                log(mask(f"  + {rel}  (written by the export)"))
            skipped = plan.excluded + unlisted(src_root, plan, (prof.get("home") or {}).get("src"))
            log(f"EXCLUDED ({len(skipped)}):")
            for what, why in skipped:
                log(mask(f"  - {what}: {why}"))
            gone, unknown = removals(stage, out, prof)
            log(f"WOULD REMOVE FROM {out} ({len(gone)}):")
            for k in gone:
                log(mask(f"  x {k}" + ("  (not in the publication profile: removed only with --prune-unknown)" if k in unknown else "")))
        log(f"{'would export' if dry_run else 'exported'} {count} files, {size/1024/1024:.1f} MB -> {out}")
        if errors:
            log("PROBLEMS:")
            for p in errors:
                log("   " + str(p))
        if flags:
            log("FLAGGED (check by hand; --strict makes these fail):")
            for p in flags:
                log("   " + str(p))
        if not errors:
            log("CHECKS PASSED")
        if errors or dry_run:
            if not dry_run:
                log(f"export failed: {out} is left as it was")
            return 1 if errors else 0
        unknown = removals(stage, out, prof)[1]
        if unknown and not prune_unknown:
            log(f"REFUSED: {len(unknown)} published files in {out} are not in the publication profile, and the export would delete them:")
            for k in unknown:
                log(mask(f"  x {k}"))
            log("add them to the private vault and the profile, or run again with --prune-unknown to delete them")
            log(f"export failed: {out} is left as it was")
            return 1
        try:
            put_in_place(stage, out, log=lambda s: log(mask(s)))
        except SyncError as e:
            msg, written, removed = e.args
            log(mask(f"EXPORT INCOMPLETE: {msg}"))
            log(f"{out} now holds part of the new export: {len(written)} written, {len(removed)} removed before the failure:")
            for k in written:
                log(mask(f"  + {k}"))
            for k in removed:
                log(mask(f"  - {k}"))
            log("run the export again to complete it")
            return 1
        return 0  # the stage, if it was not renamed into place, is deleted below
    finally:
        if stage and os.path.exists(stage):
            shutil.rmtree(stage)


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Export a campaign from a private vault into the public repo.")
    ap.add_argument("--vault", required=True)
    ap.add_argument("--campaign", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--scrub", required=True)
    ap.add_argument("--profile", help="publication profile: a .json file, or the name of one in tools/publication-profiles "
                                      "(winter-wonderland); default: the built-in Halloween Haunted Mansion profile")
    ap.add_argument("--dry-run", action="store_true", help="list included, excluded and flagged files; write nothing to --out")
    ap.add_argument("--strict", action="store_true", help="flagged scrub damage fails the export too")
    ap.add_argument("--prune-unknown", action="store_true",
                    help="also delete published files in --out that the profile does not know (listed by --dry-run)")
    a = ap.parse_args(argv)
    try:
        prof = load_profile(a.profile) if a.profile else None
        return export(a.vault, a.campaign, a.out, a.scrub, prof, a.dry_run, a.strict, prune_unknown=a.prune_unknown)
    except ExportError as e:
        print(f"EXPORT FAILED: {e}")
        print(f"{a.out} is left as it was")
        return 1


if __name__ == "__main__":
    sys.exit(main())
