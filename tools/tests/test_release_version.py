"""tools/release-version.py on the repository and on altered copies of its version files. Run from the repository root:
python -I -m unittest discover -s tools/tests
"""
import importlib.util, json, os, shutil, tempfile, unittest

TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(TOOLS)
spec = importlib.util.spec_from_file_location("release_version", os.path.join(TOOLS, "release-version.py"))
rv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rv)

FILES = ("app/package.json", "app/Dockerfile", "docker-compose.yml", "CHANGELOG.md")


class ReleaseVersion(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="release-version-test-")
        for rel in FILES:
            os.makedirs(os.path.dirname(os.path.join(self.root, rel)), exist_ok=True)
            shutil.copyfile(os.path.join(REPO, rel), os.path.join(self.root, rel))
        self.version = rv.version(self.root)

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def edit(self, rel, old, new):
        p = os.path.join(self.root, rel)
        with open(p, encoding="utf-8") as f:
            text = f.read()
        self.assertIn(old, text)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text.replace(old, new))

    def test_repository_agrees(self):
        self.assertEqual(rv.problems(REPO), [])
        self.assertEqual(rv.main(["--root", REPO, "check"]), 0)

    def test_compose_tag_label_and_argument_must_match(self):
        self.edit("docker-compose.yml", "image: diabolic-vtt:" + self.version, "image: diabolic-vtt:9.9.9")
        self.edit("docker-compose.yml", 'diabolic.version: "%s"' % self.version, 'diabolic.version: "9.9.8"')
        self.edit("docker-compose.yml", 'APP_VERSION: "%s"' % self.version, 'APP_VERSION: "9.9.7"')
        found = " | ".join(rv.problems(self.root))
        for v in ("9.9.9", "9.9.8", "9.9.7"):
            self.assertIn(v, found)
        self.assertEqual(rv.main(["--root", self.root, "check"]), 1)

    def test_version_must_be_semver_without_build_metadata(self):
        self.edit("app/package.json", '"version": "%s"' % self.version, '"version": "0.5"')
        self.assertIn("not SemVer", rv.problems(self.root)[0])

    def test_dependencies_are_refused(self):
        p = os.path.join(self.root, "app/package.json")
        with open(p, encoding="utf-8") as f:
            pkg = json.load(f)
        pkg["dependencies"] = {"left-pad": "1.3.0"}
        with open(p, "w", encoding="utf-8") as f:
            json.dump(pkg, f)
        self.assertTrue(any("dependencies" in x for x in rv.problems(self.root)))

    def test_a_release_needs_a_dated_changelog_section(self):
        core = self.version.split("-")[0]
        for rel in ("app/package.json", "docker-compose.yml"):
            p = os.path.join(self.root, rel)
            with open(p, encoding="utf-8") as f:
                text = f.read()
            with open(p, "w", encoding="utf-8") as f:
                f.write(text.replace(self.version, core))
        draft = f"## [{core}] - unreleased draft"
        with open(os.path.join(self.root, "CHANGELOG.md"), "w", encoding="utf-8") as f:
            f.write(f"# Changelog\n\n## [Unreleased]\n\n{draft}\n")
        self.assertEqual(rv.problems(self.root), [f"CHANGELOG.md has no dated section for the release {core}"])
        self.edit("CHANGELOG.md", draft, f"## [{core}] - 2027-01-01")
        self.assertEqual(rv.problems(self.root), [])

    def test_dockerfile_must_copy_package_json_and_label_the_image(self):
        self.edit("app/Dockerfile", "COPY package.json ", "COPY ")
        self.edit("app/Dockerfile", "org.opencontainers.image.revision", "org.example.revision")
        found = " | ".join(rv.problems(self.root))
        self.assertIn("does not copy package.json", found)
        self.assertIn("org.opencontainers.image.revision", found)


if __name__ == "__main__":
    unittest.main()
