"""Check a public campaign folder before it is published.

Usage:
  python validate_public.py <campaign folder> [--scrub <file with one forbidden word per line>]
         [--heroes-dir <folder of hero notes>] [--strict]

Errors (the folder must not be published):
  WORD  a forbidden word, a Windows path or an e-mail address in a file. Only the file and line are printed, never the word.
  NAME  a forbidden word in a file name (printed with the word masked).
  HERO  a hero's name left in a note (file and line only).
  LINK  a wiki link, relative Markdown link or image that leads nowhere in the folder, or a wiki link that several files
        answer to when no folder path picks one.
  BIG   a file over 50 MB.
Flags (printed; errors only with --strict):
  SCRUB text that looks damaged by scrubbing: an empty quote line at the edge of a quote block or next to another one,
        a double space where a word was taken out ("Note:  grouped"), an empty "Source:" label, an empty list item.
  LINK? a wiki link with a folder path that only resolves by its note name (to exactly one file), or a link whose
        letter case differs from the file.

Notes under a Templates folder are not checked for links or scrub damage: templates hold placeholders.
Also used by export_public.py, which validates every export before it replaces the published folder.
"""
import argparse, os, re, sys
from urllib.parse import unquote

MAX_BYTES = 50 * 1024 * 1024
TEXT_EXT = (".md", ".base", ".json")


class Problem:
    """One finding: kind (WORD, LINK, SCRUB, ...), file, line (0 = the whole file), a short message, error or flag."""
    def __init__(self, kind, rel, line, message, error=True):
        self.kind, self.rel, self.line, self.message, self.error = kind, rel, line, message, error

    def __str__(self):
        where = f"{self.rel}:{self.line}" if self.line else self.rel
        return f"{self.kind:<5} {where}" + (f": {self.message}" if self.message else "")


def read_words(path):
    """Forbidden words from a scrub file: one per line; blank lines and lines starting with # are skipped."""
    with open(path, encoding="utf-8") as f:
        return [w.strip() for w in f if w.strip() and not w.startswith("#")]


# The project's own public repository address (README links, "join a game" links) names its owner and is meant to be public:
# it is not searched for forbidden words. The same word anywhere else in a line still is.
PROJECT_URL = re.compile(r"https://github\.com/D14b0l1c/diabolic-vtt(?:[/#?][^\s)\]>\"']*)?", re.I)


def forbidden_pattern(words):
    """The forbidden words as whole words, plus Windows paths (as written in JSON) and e-mail addresses."""
    alts = [r"\b" + re.escape(w) + r"\b" for w in words] + [r"[A-Za-z]:\\\\", r"[\w.+-]+@[\w-]+\.[\w.]+"]
    return re.compile(r"(?i)(" + "|".join(alts) + r")")


def _posix(rel):
    return rel.replace(os.sep, "/")


def _walk(root):
    for d, dirs, files in os.walk(root):
        dirs.sort()
        for f in sorted(files):
            p = os.path.join(d, f)
            yield p, _posix(os.path.relpath(p, root))


def _read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def _in_templates(rel):
    return "Templates" in rel


FENCE = re.compile(r"^\s*(```|~~~)")


def _prose_lines(text):
    """(line number, line) of the lines outside fenced code blocks, with inline `code` masked so its text is not checked."""
    out, fenced = [], False
    for n, line in enumerate(text.split("\n"), 1):
        if FENCE.match(line):
            fenced = not fenced
            continue
        if not fenced:
            out.append((n, re.sub(r"`[^`\n]*`", lambda m: "x" * len(m.group(0)), line)))
    return out


WIKI = re.compile(r"!?\[\[([^\]|#]+)")
# [text](target) and ![alt](target); a target is <anything but >> or a run without spaces holding one level of brackets
MDLINK = re.compile(r"(!?)\[(?:[^\]\[]|\[[^\]]*\])*\]\(\s*(<[^>\n]*>|(?:[^()\s]|\([^()\s]*\))+)(?:\s+\"[^\"]*\")?\s*\)")
SCHEME = re.compile(r"^[A-Za-z][A-Za-z0-9+.-]*:")


FRONT = re.compile(r"\A---[ \t]*\n(.*?)\n---[ \t]*(?:\n|\Z)", re.S)


def _aliases(text):
    """The aliases a note's front matter gives it (aliases: [a, b], aliases: a, or a "- a" list), as Obsidian reads them."""
    m = FRONT.match(text.replace("\r\n", "\n"))
    if not m:
        return []
    lines, out = m.group(1).split("\n"), []
    for i, line in enumerate(lines):
        k = re.match(r"^(?:aliases|alias)\s*:\s*(.*)$", line)
        if not k:
            continue
        v = k.group(1).strip()
        if v.startswith("[") and v.endswith("]"):
            out += [a.strip() for a in v[1:-1].split(",")]
        elif v:
            out.append(v)
        else:
            for item in lines[i + 1:]:
                b = re.match(r"^\s*-\s*(.*)$", item)
                if not b:
                    break
                out.append(b.group(1).strip())
    return [a.strip("\"'") for a in out if a.strip("\"'")]


class _Index:
    """Every file of the folder by relative path, by name and by name without extension, to resolve links against; a note's
    front matter aliases answer to a wiki link by name too, as in Obsidian."""
    def __init__(self, root):
        self.paths, self.lower, self.names, self.by_name, self.md_by_stem = set(), {}, set(), {}, {}
        for p, rel in _walk(root):
            self.paths.add(rel)
            self.lower.setdefault(rel.lower(), rel)
            base = rel.rsplit("/", 1)[-1]
            stem = os.path.splitext(base)[0]
            self.names.add(base)
            self.names.add(stem)
            self.by_name.setdefault(base, []).append(rel)
            if base.endswith(".md"):
                self.md_by_stem.setdefault(stem, []).append(rel)
                for alias in _aliases(_read(p)):
                    if alias != stem:
                        self.names.add(alias)
                        self.md_by_stem.setdefault(alias, []).append(rel)

    def has_path(self, rel):
        return rel in self.paths or rel + ".md" in self.paths

    def candidates(self, base):
        """The files a wiki link by name alone may mean: that file name, else the notes of that name."""
        return self.by_name.get(base) or self.md_by_stem.get(base) or []


def _join(note_rel, target):
    """target resolved against the note's folder, as a relative path inside the folder; None when it leaves the folder."""
    parts = note_rel.split("/")[:-1]
    for seg in target.split("/"):
        if seg in ("", "."):
            continue
        if seg == "..":
            if not parts:
                return None
            parts.pop()
        else:
            parts.append(seg)
    return "/".join(parts)


def check_links(rel, text, index):
    problems = []
    for n, line in _prose_lines(text):
        for m in WIKI.finditer(line):
            target = m.group(1).strip().rstrip("\\").strip()
            if not target:
                continue
            base = os.path.basename(target)
            if not (base in index.names or base + ".md" in index.names):
                problems.append(Problem("LINK", rel, n, f"[[{target}]] names no file in the folder"))
                continue
            if "/" in target:
                t = target.lstrip("/")
                near = _join(rel, t)
                if index.has_path(t) or (near is not None and index.has_path(near)):
                    continue  # the folder path decides
            many = index.candidates(base)
            if len(many) > 1:
                problems.append(Problem("LINK", rel, n, f"[[{target}]] is ambiguous: {len(many)} files have that name; give its folder path"))
            elif "/" in target:
                problems.append(Problem("LINK?", rel, n, f"[[{target}]] resolves by its name only, not by its folder path", False))
        for m in MDLINK.finditer(line):
            image, raw = m.group(1) == "!", m.group(2)
            if raw.startswith("<"):
                raw = raw[1:-1].strip()
            if not raw or raw.startswith(("#", "//")) or SCHEME.match(raw):
                continue  # in-page anchors, web links, mailto: and the like are not files of the folder
            what = "image" if image else "link"
            if raw.startswith("/"):
                problems.append(Problem("LINK", rel, n, f"{what} ({raw}) is an absolute path; use a path relative to the note"))
                continue
            path = unquote(re.split(r"[?#]", raw, 1)[0])
            if not path:
                continue
            target = _join(rel, path)
            if target is None:
                problems.append(Problem("LINK", rel, n, f"{what} ({raw}) leaves the campaign folder"))
            elif target in index.paths:
                continue
            elif target.lower() in index.lower:
                problems.append(Problem("LINK?", rel, n, f"{what} ({raw}) differs in letter case from {index.lower[target.lower()]}", False))
            else:
                problems.append(Problem("LINK", rel, n, f"{what} ({raw}) leads to no file in the folder"))
    return problems


EMPTY_QUOTE = re.compile(r"^\s*>\s*$")
# two spaces after a word or a colon; not after a sentence, a table bar, or an embed/link ("![[a]]  ![[b]]")
DOUBLE_SPACE = re.compile(r"[^\s.!?|>\])]( {2,})(?=\S)")
EMPH = r"(?:\*\*|__|\*|_)?"
EMPTY_SOURCE = re.compile(r"^\s*(?:[-*+]\s+|>\s*)*" + EMPH + r"Sources?(?::" + EMPH + r"|" + EMPH + r":)\s*(?:[-–—.,;]\s*)?$", re.I)
LEAD = re.compile(r"^\s*(?:>\s*)*(?:(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?)?")
EMPTY_ITEM = re.compile(r"^\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])(?:\s+\[[ xX]\])?\s*$")


def check_scrub(rel, text):
    """Flags for text that looks damaged by scrubbing words or lines out."""
    problems, lines = [], _prose_lines(text)
    flag = lambda n, msg: problems.append(Problem("SCRUB", rel, n, msg, False))
    # quote blocks: runs of consecutive lines starting with ">"
    blocks, cur, prev = [], [], None
    for n, line in lines:
        if line.lstrip().startswith(">"):
            if cur and prev != n - 1:
                blocks.append(cur)
                cur = []
            cur.append((n, line))
        elif cur:
            blocks.append(cur)
            cur = []
        prev = n
    if cur:
        blocks.append(cur)
    for block in blocks:
        empty = [EMPTY_QUOTE.match(l) is not None for _, l in block]
        if all(empty):
            flag(block[0][0], "quote block with nothing left in it")
            continue
        if empty[0]:
            flag(block[0][0], "empty quote line at the start of a quote block")
        if empty[-1]:
            flag(block[-1][0], "empty quote line at the end of a quote block")
        for k in range(1, len(empty)):
            if empty[k] and empty[k - 1]:
                flag(block[k][0], "two empty quote lines in a row")
    for n, line in lines:
        body = line.rstrip()
        if not body.strip() or body.lstrip().startswith("|"):
            continue  # blank lines and table rows (padded cells) are not prose
        code = re.match(r"^(?: {4}|\t)", body) and not re.match(r"^\s*(?:[-*+]|\d{1,9}[.)])\s", body)  # indented code block
        if not code and DOUBLE_SPACE.search(LEAD.sub("", body)):
            flag(n, "double space inside a line (a word taken out?)")
        if EMPTY_SOURCE.match(body):
            flag(n, 'empty "Source:" label')
        if EMPTY_ITEM.match(body):
            flag(n, "empty list item")
    return problems


def validate(root, words=(), heroes=()):
    """Every problem in the folder, errors and flags, in file order."""
    bad = forbidden_pattern(list(words))
    heroes = [h for h in heroes if h]
    index, problems = _Index(root), []
    for p, rel in _walk(root):
        f = rel.rsplit("/", 1)[-1]
        if bad.search(f):
            problems.append(Problem("NAME", bad.sub("***", rel), 0, "forbidden word in the file name"))
        if os.path.getsize(p) > MAX_BYTES:
            problems.append(Problem("BIG", rel, 0, "over 50 MB"))
        if not f.endswith(TEXT_EXT):
            continue
        text = _read(p)
        for n, line in enumerate(text.split("\n"), 1):
            if bad.search(PROJECT_URL.sub("", line)):
                problems.append(Problem("WORD", rel, n, "forbidden word, Windows path or e-mail address"))
            if f.endswith(".md") and any(h in line for h in heroes):
                problems.append(Problem("HERO", rel, n, "a hero's name"))
        if f.endswith(".md") and not _in_templates(rel):
            problems += check_links(rel, text, index)
            problems += check_scrub(rel, text)
    # nothing printed may show a forbidden word or a hero's name, not even inside a link target
    for pr in problems:
        pr.message = bad.sub("***", pr.message)
        for h in heroes:
            pr.message = pr.message.replace(h, "***")
    return problems


def failed(problems, strict=False):
    return any(p.error or strict for p in problems)


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Check a public campaign folder before it is published.")
    ap.add_argument("folder")
    ap.add_argument("--scrub", help="file with one forbidden word per line (# starts a comment)")
    ap.add_argument("--heroes-dir", help="folder of hero notes: their names must not appear in any note")
    ap.add_argument("--strict", action="store_true", help="flags (SCRUB, LINK?) fail the check too")
    a = ap.parse_args(argv)
    if not os.path.isdir(a.folder):
        ap.error(f"not a folder: {a.folder}")
    words = read_words(a.scrub) if a.scrub else []
    heroes = [os.path.splitext(f)[0] for f in os.listdir(a.heroes_dir) if f.endswith(".md")] if a.heroes_dir else []
    problems = validate(a.folder, words, heroes)
    errors = [p for p in problems if p.error]
    flags = [p for p in problems if not p.error]
    for title, group in (("ERRORS:", errors), ("FLAGS:", flags)):
        if group:
            print(title)
            for p in group:
                print("  ", p)
    bad = failed(problems, a.strict)
    print("CHECKS FAILED" if bad else "CHECKS PASSED", f"({len(errors)} errors, {len(flags)} flags)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
