"""Check the staged Pages site before it is uploaded."""

from html.parser import HTMLParser
import json
import os
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

site = Path("site/dist")
catalog = Path("site/src/data")
project = os.environ.get("GITHUB_REPOSITORY", "2listic/coral").split("/")[-1]
preview = os.environ.get("CORAL_PREVIEW_PR")
base = f"/{project}/" if not preview else f"/{project}/pr{preview}/"
origin = "https://2listic.github.io"


class Page(HTMLParser):
    def __init__(self, content):
        super().__init__(convert_charrefs=True)
        self.anchors = set()
        self.links = set()
        self.feed(content)

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if "id" in values:
            self.anchors.add(values["id"])
        if tag == "a" and values.get("href"):
            self.links.add(values["href"])


pages = {
    file.relative_to(site).as_posix().removesuffix("index.html"):
    Page(file.read_text(encoding="utf-8"))
    for file in site.rglob("*.html")
}
if not pages:
    raise SystemExit("Build the documentation website first.")

errors = []
for route, page in pages.items():
    for href in page.links:
        url = urlsplit(urljoin(origin + base + route, href))
        if f"{url.scheme}://{url.netloc}" != origin or not url.path.startswith(base):
            continue
        target = unquote(url.path[len(base):])
        anchor = unquote(url.fragment)
        if target in pages:
            if anchor and anchor not in pages[target].anchors:
                errors.append(f"{route} -> {href} (missing anchor)")
        elif not (site / target).is_file():
            errors.append(f"{route} -> {href} (missing route or file)")

manual = json.loads((catalog / "manual.json").read_text())
editions = {"coral-manual"} | {
    section["id"] for section in manual["sections"] if section["id"] != "start"
}
for edition in editions:
    pdf = site / "manual" / f"{edition}.pdf"
    if not pdf.is_file() or not pdf.read_bytes().startswith(b"%PDF-"):
        errors.append(f"Missing PDF edition: {edition}")

media = site / "tutorial-media"
manifest = media / "manifest.json"
videos = json.loads(manifest.read_text()) if manifest.is_file() else {}
tutorials = json.loads((catalog / "video-tutorials.json").read_text())
for tutorial in tutorials:
    name = tutorial["id"]
    clip = videos.get(name, {})
    if not (
        clip.get("seconds", 0) > 0
        and all(
            clip.get(key) and (media / clip[key]).is_file()
            and (media / clip[key]).stat().st_size
            for key in ("video", "poster")
        )
    ):
        errors.append(f"Missing or incomplete recording: {name}")

if errors:
    raise SystemExit("\n".join(sorted(set(errors))))
print(f"Verified {len(pages)} pages, {len(editions)} PDFs and {len(tutorials)} tutorial recordings.")
