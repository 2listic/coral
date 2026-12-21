"""Assemble the public GitHub Pages deployment from successful documentation builds."""

import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
from datetime import datetime, timedelta, timezone
from tempfile import TemporaryDirectory
from zipfile import ZipFile


REPOSITORY = os.environ["GITHUB_REPOSITORY"]
REPOSITORY_ID = int(os.environ["GITHUB_REPOSITORY_ID"])
ARTIFACT_WINDOW = (datetime.now(timezone.utc) - timedelta(days=35)).date()
PREVIEW_DIRECTORY = re.compile(r"pr[1-9][0-9]*")


def github(resource, **params):
    command = [
        "gh", "api", "--method", "GET", "--paginate", "--slurp",
        f"repos/{REPOSITORY}/{resource}", "-f", "per_page=100",
    ]
    for key, value in params.items():
        command.extend(["-f", f"{key}={value}"])
    return json.loads(subprocess.check_output(command))


def find_artifact(workflow, name, branch, events, **filters):
    pages = github(
        f"actions/workflows/{workflow}/runs",
        branch=branch, status="success", created=f">={ARTIFACT_WINDOW}", **filters,
    )
    for page in pages:
        for run in page["workflow_runs"]:
            head = run["head_repository"]
            if not head or head["id"] != REPOSITORY_ID or run["event"] not in events:
                continue
            artifacts = github(f"actions/runs/{run['id']}/artifacts", name=name)
            for result in artifacts:
                for artifact in result["artifacts"]:
                    if artifact["name"] == name and not artifact["expired"]:
                        return artifact["id"]
    return None


def extract_artifact(artifact_id, destination):
    with TemporaryDirectory() as temporary:
        archive = Path(temporary) / "artifact.zip"
        with archive.open("wb") as stream:
            subprocess.run(
                ["gh", "api", f"repos/{REPOSITORY}/actions/artifacts/{artifact_id}/zip"],
                stdout=stream, check=True,
            )
        # Extract into a dedicated directory and never execute contents of the artifact.
        with ZipFile(archive) as files:
            files.extractall(destination)


def main(output):
    production = find_artifact(
        "pages.yml", "documentation-production", "main",
        {"push", "schedule", "workflow_dispatch"},
    )
    previews = {}
    for page in github("pulls", state="open"):
        for pull in page:
            head = pull["head"]
            if not head["repo"] or head["repo"]["id"] != REPOSITORY_ID:
                continue
            name = f"pr{pull['number']}"
            previews[name] = find_artifact(
                "pages.yml", f"documentation-{name}", head["ref"],
                {"pull_request"}, head_sha=head["sha"],
            )

    with TemporaryDirectory() as temporary:
        previous = Path(temporary) / "previous"
        if not production or None in previews.values():
            deployed = find_artifact(
                "publish-pages.yml", "github-pages", "main",
                {"workflow_run", "workflow_dispatch"},
            )
            if deployed:
                extract_artifact(deployed, temporary)
                with tarfile.open(Path(temporary) / "artifact.tar") as archive:
                    archive.extractall(previous, filter="data")

        if production:
            extract_artifact(production, output)
        elif previous.is_dir():
            shutil.copytree(
                previous, output,
                ignore=lambda directory, names: [
                    name for name in names
                    if Path(directory) == previous and PREVIEW_DIRECTORY.fullmatch(name)
                ],
            )
        if not (output / "index.html").is_file():
            raise SystemExit("No successful production site was available to deploy.")

        links = []
        for name, artifact in sorted(previews.items()):
            destination = output / name
            if artifact:
                extract_artifact(artifact, destination)
            elif (previous / name / "index.html").is_file():
                shutil.copytree(previous / name, destination)
            if (destination / "index.html").is_file():
                links.append(f"- [PR #{name[2:]}](https://2listic.github.io/coral/{name}/)")

    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        print("### Previews in this deployment\n", *links, sep="\n", file=summary)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
