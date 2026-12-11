"""Print the Diabolic VTT application version, or check that every place naming it agrees.

Usage (from the repository root or anywhere, Python standard library only):
  python tools/release-version.py            print the version from app/package.json
  python tools/release-version.py check      check the version and exit 1 on any disagreement
  python tools/release-version.py --root <repository folder> check

app/package.json is the only source of the version (docs/versioning.md). check makes sure that:
  - the version is SemVer 2.0.0;
  - docker-compose.yml names the image diabolic-vtt:<version>, labels it diabolic.version "<version>", and passes no
    APP_VERSION build argument that differs;
  - app/Dockerfile copies package.json, checks APP_VERSION against it and sets the OCI version and revision labels;
  - CHANGELOG.md has an [Unreleased] section, and a release version (no pre-release label) has its own dated section.
It never changes a file, creates a tag or talks to the network.
"""
import argparse, json, os, re, sys

SEMVER = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)"
    r"(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?"
    r"(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$"
)
DEFAULT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(root, rel):
    with open(os.path.join(root, rel), encoding="utf-8") as f:
        return f.read().replace("\r\n", "\n")


def version(root):
    return json.loads(read(root, "app/package.json"))["version"]


def problems(root):
    """Every disagreement, as a list of sentences (empty when all is well)."""
    out = []
    try:
        pkg = json.loads(read(root, "app/package.json"))
    except (OSError, ValueError) as e:
        return ["app/package.json cannot be read: %s" % e]
    v = pkg.get("version")
    if not isinstance(v, str) or not SEMVER.match(v):
        return ["app/package.json version %r is not SemVer 2.0.0" % (v,)]
    if "+" in v:
        out.append("app/package.json version %s carries build metadata; the build id belongs to the image, not the version" % v)
    for key in ("dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "bundledDependencies"):
        if pkg.get(key):
            out.append("app/package.json has %s; see docs/dependency-policy.md" % key)

    compose = read(root, "docker-compose.yml")
    images = re.findall(r"^\s*image:\s*[\"']?diabolic-vtt:([^\s\"']+)", compose, re.M)
    if not images:
        out.append("docker-compose.yml names no diabolic-vtt image")
    out += ["docker-compose.yml image tag diabolic-vtt:%s is not %s" % (t, v) for t in images if t != v]
    labels = re.findall(r"^\s*diabolic\.version:\s*[\"']?([^\s\"']+)", compose, re.M)
    if not labels:
        out.append("docker-compose.yml has no diabolic.version label")
    out += ["docker-compose.yml label diabolic.version %s is not %s" % (t, v) for t in labels if t != v]
    out += ["docker-compose.yml build argument APP_VERSION %s is not %s" % (t, v)
            for t in re.findall(r"\bAPP_VERSION:\s*[\"']?([^\s\"',}]+)", compose) if t != v]

    docker = read(root, "app/Dockerfile")
    if not re.search(r"^COPY\b.*\bpackage\.json\b", docker, re.M):
        out.append("app/Dockerfile does not copy package.json")
    for label in ("org.opencontainers.image.version", "org.opencontainers.image.revision"):
        if label not in docker:
            out.append("app/Dockerfile has no %s label" % label)
    if not re.search(r"^ARG APP_VERSION=\s*$", docker, re.M):
        out.append("app/Dockerfile must declare ARG APP_VERSION with an empty default (package.json is the version)")

    log = read(root, "CHANGELOG.md")
    if not re.search(r"^## \[Unreleased\]", log, re.M):
        out.append("CHANGELOG.md has no [Unreleased] section")
    m = SEMVER.match(v)
    if not m.group(4):  # a release: it needs its own dated section
        if not re.search(r"^## \[%s\] - \d{4}-\d{2}-\d{2}\s*$" % re.escape(v), log, re.M):
            out.append("CHANGELOG.md has no dated section for the release %s" % v)
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="Print or check the Diabolic VTT application version.")
    ap.add_argument("command", nargs="?", default="print", choices=["print", "check"])
    ap.add_argument("--root", default=DEFAULT_ROOT, help="the repository folder (default: the one this script is in)")
    args = ap.parse_args(argv)
    if args.command == "print":
        print(version(args.root))
        return 0
    found = problems(args.root)
    for p in found:
        print("VERSION " + p)
    if found:
        return 1
    print("version %s: package.json, docker-compose.yml, Dockerfile and CHANGELOG.md agree" % version(args.root))
    return 0


if __name__ == "__main__":
    sys.exit(main())
