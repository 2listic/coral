"""Test the publication checker against small staged Pages sites."""

from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


CHECKER = Path(__file__).with_name("check-publication.py").resolve()


class CheckPublicationTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.write("site/src/data/manual.json", json.dumps({
            "sections": [{"id": "start"}, {"id": "workflows"}],
        }))
        self.write("site/src/data/video-tutorials.json", json.dumps([{"id": "first-run"}]))
        self.write("site/dist/index.html", '''
<a href="guide/#first%20run">Relative link</a>
<a href="download/quick%20guide.txt">Download</a>
<a href="https://example.org/not-in-the-build">External link</a>
''')
        self.write("site/dist/guide/index.html", '<h1 id="first run">First run</h1>')
        self.write("site/dist/download/quick guide.txt", "Example download")
        for edition in ("coral-manual", "workflows"):
            self.write(f"site/dist/manual/{edition}.pdf", "%PDF-1.7\n")
        self.write("site/dist/tutorial-media/manifest.json", json.dumps({
            "first-run": {"seconds": 2, "video": "run.webm", "poster": "run.png"},
        }))
        self.write("site/dist/tutorial-media/run.webm", "video")
        self.write("site/dist/tutorial-media/run.png", "poster")

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")

    def run_checker(self, preview=None):
        env = {**os.environ, "GITHUB_REPOSITORY": "2listic/coral-test",
               "GITHUB_EVENT_NAME": "pull_request" if preview else "push"}
        env.pop("CORAL_PREVIEW_PR", None)
        if preview is not None:
            env["CORAL_PREVIEW_PR"] = preview
        return subprocess.run(
            [sys.executable, str(CHECKER)],
            cwd=self.root, env=env, capture_output=True, text=True, timeout=30,
        )

    def assert_rejected(self, result, *diagnostics):
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, "")
        for diagnostic in diagnostics:
            self.assertIn(diagnostic, result.stderr)

    def test_accepts_complete_production_site(self):
        result = self.run_checker()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Verified 2 pages, 2 PDFs and 1 tutorial recordings.", result.stdout)

    def test_reports_broken_local_links_and_anchors(self):
        self.write("site/dist/index.html", '''
<a href="guide/#missing">Broken fragment</a>
<a href="/coral-test/missing/">Missing route</a>
<a href="download/missing.txt">Missing file</a>
''')
        self.assert_rejected(
            self.run_checker(),
            "guide/#missing (missing anchor)",
            "/coral-test/missing/ (missing route or file)",
            "download/missing.txt (missing route or file)",
        )

    def test_preview_checks_its_own_base_not_the_production_site(self):
        name = "site/dist/index.html"
        self.write(name, '''
<a href="/coral-test/pr27/guide/#first%20run">Preview link</a>
<a href="/coral-test/production-only/">Outside the preview</a>
''')
        result = self.run_checker(preview="27")
        self.assertEqual(result.returncode, 0, result.stderr)

        self.write(name, '<a href="/coral-test/pr27/missing/">Broken preview link</a>')
        self.assert_rejected(
            self.run_checker(preview="27"),
            "/coral-test/pr27/missing/ (missing route or file)",
        )

    def test_rejects_retired_branding_in_page_metadata(self):
        self.write("site/dist/index.html", '<meta name="description" content="dealii-X Platform">')
        self.assert_rejected(self.run_checker(), "still uses dealii-X Platform")

    def test_accepts_known_compatibility_names(self):
        self.write("site/dist/index.html", r'''
<p>DEALIIX_BACKEND_COMMAND /opt/dealiix dealiix/orchestrator.json</p>
<a href="https://github.com/2listic/coral/releases/latest/download/coral-linux-x64.deb">Linux</a>
<a href="https://github.com/2listic/coral/releases/latest/download/coral-macos-arm64.dmg">macOS</a>
<a href="https://github.com/2listic/coral/releases/latest/download/coral-windows-x64.exe">Windows</a>
''')
        result = self.run_checker()
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_rejects_missing_or_invalid_pdf_editions(self):
        (self.root / "site/dist/manual/coral-manual.pdf").unlink()
        self.write("site/dist/manual/workflows.pdf", "not a PDF")
        self.assert_rejected(
            self.run_checker(),
            "Missing PDF edition: coral-manual",
            "Missing PDF edition: workflows",
        )

    def test_requires_tutorial_manifest_and_complete_recordings(self):
        manifest = self.root / "site/dist/tutorial-media/manifest.json"
        original = manifest.read_text(encoding="utf-8")
        duration_zero = json.loads(original)
        duration_zero["first-run"]["seconds"] = 0
        poster = manifest.with_name("run.png")
        for problem in ("missing manifest", "zero duration", "empty poster"):
            with self.subTest(problem=problem):
                manifest.write_text(original, encoding="utf-8")
                if problem == "missing manifest":
                    manifest.unlink()
                elif problem == "zero duration":
                    manifest.write_text(json.dumps(duration_zero), encoding="utf-8")
                else:
                    poster.write_bytes(b"")
                self.assert_rejected(self.run_checker(), "Missing or incomplete recording: first-run")

    def test_only_production_accepts_verified_previous_recordings(self):
        media = "site/dist/tutorial-media/"
        self.write(media + "first-run.webm", "video")
        self.write(media + "first-run.webp", "poster")
        self.write(media + "manifest.json", json.dumps({
            "first-run": {
                "seconds": 2, "video": "first-run.webm", "poster": "first-run.webp",
                "previous": True, "bytes": 5, "version": sha256(b"video").hexdigest()[:12],
            },
        }))
        result = self.run_checker()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assert_rejected(self.run_checker(preview="27"),
                             "Preview cannot reuse a previous recording: first-run")
        self.write(media + "first-run.webm", "other")
        self.assert_rejected(self.run_checker(), "Invalid previous recording: first-run")

    def test_reports_that_the_site_must_be_built(self):
        for page in (self.root / "site/dist").rglob("*.html"):
            page.unlink()
        self.assert_rejected(self.run_checker(), "Build the documentation website first.")


if __name__ == "__main__":
    unittest.main()
