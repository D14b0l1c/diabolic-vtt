"""Build a stand-alone package of a published campaign pack, to hand to a Dungeon Master or to the players.

Usage:
  python package_campaign.py <repo>/campaigns/<slug> --audience dm|player --out <folder outside the repository>
         [--zip] [--scrub <private file with one forbidden word per line>] [--heroes-dir <folder of hero notes>] [--strict]

The package is the folder <out>/<slug>-<audience>/ and, with --zip, the file <out>/<slug>-<audience>.zip next to it. It
opens as an Obsidian vault or in any Markdown reader and needs neither the tabletop application nor the network.

  dm      every file of the pack (guides, lairs, maps, monsters, handouts, worksheets, templates, runtime content), plus
          the licence notices in Licenses/.
  player  only the notes whose front matter says "audience: player", the pictures those notes show, the cover the pack's
          own README shows, a start page (README.md) written by this tool, and the licence notices. A player note that
          links to a note or shows a picture of another audience stops the build: nothing a player may not see is copied
          to make a link work.

The pack is read as the repository holds it: its tracked files when it lies in a git work tree, otherwise every file in
the folder. Whatever the audience, the names the exporter never publishes (Heroes, Sessions, raw sources, rulebooks,
secrets, PDFs, notes marked private) are left out. The finished folder is checked with validate_public.py; a package that
fails is deleted and no ZIP is written. --out must not hold a package of that name already: nothing is overwritten.
The ZIP is the same bytes for the same files (sorted names, fixed dates), so two builds of one commit can be compared.
"""
import argparse, os, re, shutil, subprocess, sys, zipfile
from urllib.parse import quote, unquote

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import export_public as ep  # noqa: E402
import validate_public as vp  # noqa: E402

AUDIENCES = ("dm", "player")
NOTICES = ("LICENSE-CONTENT", "LICENSE-SRD.md")
LICENSES_DIR = "Licenses"
AUDIENCE = re.compile(r"^audience:[ \t]*[\"']?([A-Za-z-]+)[\"']?[ \t]*$", re.M)
WIKI_ANY = re.compile(r"(!?)\[\[([^\]|#]+)")
ZIP_DATE = (1980, 1, 1, 0, 0, 0)


class PackageError(Exception):
    """A package that cannot be built; the message is for the user."""


def pack_files(pack):
    """The pack's files as paths from its folder: the tracked ones inside a git work tree, otherwise all of them."""
    try:
        out = subprocess.run(["git", "-c", "core.quotepath=off", "ls-files", "-z"], cwd=pack, capture_output=True, check=True).stdout
        tracked = [f for f in out.decode("utf-8").split("\0") if f]
    except (OSError, subprocess.CalledProcessError):
        tracked = []
    if tracked:
        return sorted(tracked)
    found = []
    for d, dirs, files in os.walk(pack):
        dirs[:] = sorted(x for x in dirs if not x.startswith("."))
        found += [os.path.relpath(os.path.join(d, f), pack).replace(os.sep, "/") for f in files]
    return sorted(found)


def public_files(pack):
    """The files of the pack that may be published at all (the exporter's never-published rules apply to a package too)."""
    keep = []
    for rel in pack_files(pack):
        path = os.path.join(pack, rel)
        if rel.split("/")[0].startswith(".") or not os.path.isfile(path):
            continue
        if ep.file_reason(path, rel, True, False, ()) is None:
            keep.append(rel)
    return keep


def audience_of(text):
    """The audience a note's front matter gives it (dm, player, public), or None."""
    m = vp.FRONT.match(text.replace("\r\n", "\n"))
    a = AUDIENCE.search(m.group(1)) if m else None
    return a.group(1).lower() if a else None


def _references(rel, text, index):
    """(line, what, target file or None) for every file a note links to or shows: wiki links by name or folder path and
    relative Markdown links, read the way validate_public.py reads them."""
    for n, line in vp._prose_lines(text):
        for m in WIKI_ANY.finditer(line):
            target = m.group(2).strip().rstrip("\\").strip()
            if not target:
                continue
            t = target.lstrip("/")
            near = vp._join(rel, t)
            found = [p for p in (t, t + ".md", near, (near or "") + ".md") if p in index.paths] if "/" in t else []
            found = found or index.candidates(os.path.basename(t))
            yield n, f"[[{target}]]", (found[0] if len(found) == 1 else None)
        for m in vp.MDLINK.finditer(line):
            raw = m.group(2)
            raw = raw[1:-1].strip() if raw.startswith("<") else raw
            if not raw or raw.startswith(("#", "//", "/")) or vp.SCHEME.match(raw):
                continue
            path = unquote(re.split(r"[?#]", raw, 1)[0])
            target = vp._join(rel, path) if path else None
            if path:
                yield n, f"({raw})", (target if target in index.paths else None)


def player_plan(pack, files):
    """What a player package holds: (notes, other files, cover). Raises PackageError when a player note reaches past the
    player notes, so a spoiler is never copied and a link is never left dangling."""
    index, notes, extra, wrong = vp._Index(pack), [], set(), []
    allowed = set(files)
    for rel in files:
        if rel.endswith(".md") and audience_of(vp._read(os.path.join(pack, rel))) == "player":
            notes.append(rel)
    if not notes:
        raise PackageError('no note of the pack has "audience: player" in its front matter')
    for rel in notes:
        for n, what, target in _references(rel, vp._read(os.path.join(pack, rel)), index):
            if target is None or target not in allowed:
                wrong.append(f"{rel}:{n}: {what} leads to no file of the pack")
            elif target.endswith((".md", ".base")):
                if target not in notes:
                    wrong.append(f"{rel}:{n}: {what} opens a note that is not for players")
            else:
                extra.add(target)
    if wrong:
        raise PackageError("the player notes reach outside the player package:\n  " + "\n  ".join(wrong))
    cover = None
    readme = os.path.join(pack, "README.md")
    if "README.md" in allowed and audience_of(vp._read(readme)) == "public":
        for _, what, target in _references("README.md", vp._read(readme), index):
            if target and target.lower().endswith((".webp", ".png", ".jpg", ".jpeg")):
                cover = target
                break
    return notes, sorted(extra | ({cover} if cover else set())), cover


def _title(pack):
    readme = os.path.join(pack, "README.md")
    m = re.search(r"^# +(.+?)\s*$", vp._read(readme), re.M) if os.path.isfile(readme) else None
    return m.group(1) if m else os.path.basename(os.path.normpath(pack)).replace("-", " ").title()


def player_readme(title, notes, cover):
    link = lambda rel: quote(rel, safe="/")
    lines = [f"# {title}: player package", ""]
    if cover:
        lines += [f"![{title}]({link(cover)})", ""]
    lines += ["Everything in this folder is for players. It holds no Dungeon Master notes, no monster statistics and no story "
              "secrets, so it is safe to read before the first session.", "", "## Read before you play", ""]
    lines += [f"- [{os.path.splitext(os.path.basename(rel))[0]}]({link(rel)})" for rel in notes]
    lines += ["", "## Licenses", "",
              f"The licence notices for the writing, the art and the rules material are in the `{LICENSES_DIR}` folder: "
              f"[{NOTICES[0]}]({LICENSES_DIR}/{NOTICES[0]}) and [{NOTICES[1]}]({LICENSES_DIR}/{NOTICES[1]}).", ""]
    return "\n".join(lines)


def find_notices(pack):
    """The licence notices: in the repository root, two folders above campaigns/<slug>."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(pack)))
    missing = [f for f in NOTICES if not os.path.isfile(os.path.join(root, f))]
    if missing:
        raise PackageError(f"licence notices not found in {root}: {', '.join(missing)}")
    return [(os.path.join(root, f), f"{LICENSES_DIR}/{f}") for f in NOTICES]


def spoilers(stage):
    """Notes of a built player package that are not player notes (the start page and the notices excepted)."""
    bad = []
    for path, rel in vp._walk(stage):
        if rel.endswith((".md", ".base")) and rel != "README.md" and not rel.startswith(LICENSES_DIR + "/"):
            if audience_of(vp._read(path)) != "player":
                bad.append(rel)
    return bad


def write_zip(stage, zip_path):
    name = os.path.basename(stage)
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for path, rel in sorted(vp._walk(stage), key=lambda x: x[1]):
            info = zipfile.ZipInfo(f"{name}/{rel}", ZIP_DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(path, "rb") as f:
                z.writestr(info, f.read())


def package(pack, audience, out, make_zip=False, words=(), heroes=(), strict=False, log=print):
    """Build the package; returns {"folder", "zip", "files", "bytes", "zip_bytes"}. Raises PackageError on any problem."""
    pack = os.path.abspath(pack)
    if audience not in AUDIENCES:
        raise PackageError(f"audience is one of {', '.join(AUDIENCES)}")
    if not os.path.isdir(pack):
        raise PackageError(f"not a folder: {pack}")
    name = f"{os.path.basename(os.path.normpath(pack))}-{audience}"
    stage, zip_path = os.path.join(out, name), os.path.join(out, name + ".zip")
    if os.path.lexists(stage) or (make_zip and os.path.lexists(zip_path)):
        raise PackageError(f"{out} already holds a package named {name}: remove it or choose another --out")
    files = public_files(pack)
    notices = find_notices(pack)
    if any(rel.split("/")[0] == LICENSES_DIR for rel in files):
        raise PackageError(f"the pack has its own {LICENSES_DIR} folder; the package writes the notices there")
    readme = None
    if audience == "player":
        notes, extra, cover = player_plan(pack, files)
        files, readme = notes + extra, player_readme(_title(pack), notes, cover)
        if "README.md" in files:
            raise PackageError("a player note is named README.md at the pack root; the package writes its own start page there")
    try:
        for rel in files:
            dest = os.path.join(stage, rel)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            shutil.copyfile(os.path.join(pack, rel), dest)
        for src, rel in notices:
            dest = os.path.join(stage, rel)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            shutil.copyfile(src, dest)
        if readme is not None:
            ep._write(os.path.join(stage, "README.md"), readme)
        problems = vp.validate(stage, words, heroes)
        if audience == "player":
            problems += [vp.Problem("SPOIL", rel, 0, "not a player note") for rel in spoilers(stage)]
        shown = [p for p in problems if p.error or strict]
        if shown:
            raise PackageError("the package does not pass the checks:\n  " + "\n  ".join(str(p) for p in shown))
        if make_zip:
            write_zip(stage, zip_path)
    except BaseException:
        shutil.rmtree(stage, ignore_errors=True)
        if make_zip and os.path.isfile(zip_path):
            os.remove(zip_path)
        raise
    sizes = [os.path.getsize(p) for p, _ in vp._walk(stage)]
    result = {"folder": stage, "zip": zip_path if make_zip else None, "files": len(sizes), "bytes": sum(sizes),
              "zip_bytes": os.path.getsize(zip_path) if make_zip else None, "flags": len(problems)}
    log(f"PACKAGE {name}: {result['files']} files, {result['bytes']} bytes, checks passed ({len(problems)} flags)")
    log(f"  folder: {stage}")
    if make_zip:
        log(f"  zip:    {zip_path} ({result['zip_bytes']} bytes)")
    return result


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Build a stand-alone DM or player package of a published campaign pack.")
    ap.add_argument("pack", help="the campaign pack, campaigns/<slug>")
    ap.add_argument("--audience", required=True, choices=AUDIENCES)
    ap.add_argument("--out", required=True, help="the folder the package is written into (outside the repository)")
    ap.add_argument("--zip", action="store_true", help="also write <slug>-<audience>.zip")
    ap.add_argument("--scrub", help="file with one forbidden word per line (# starts a comment)")
    ap.add_argument("--heroes-dir", help="folder of hero notes: their names must not appear in any note")
    ap.add_argument("--strict", action="store_true", help="flags (SCRUB, LINK?) stop the build too")
    a = ap.parse_args(argv)
    words = vp.read_words(a.scrub) if a.scrub else []
    heroes = [os.path.splitext(f)[0] for f in os.listdir(a.heroes_dir) if f.endswith(".md")] if a.heroes_dir else []
    try:
        os.makedirs(a.out, exist_ok=True)
        package(a.pack, a.audience, a.out, a.zip, words, heroes, a.strict)
    except (PackageError, OSError) as e:
        print(f"PACKAGE FAILED: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
