"""Compatibility launcher for the Python service profiles and coral-serve."""

import argparse
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

from protocol import Error
from service_policy import ServicePolicy


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin")
    parser.add_argument("--demo-url")
    parser.add_argument("--container", action="store_true")
    parser.add_argument("--published-port", default="8765")
    parser.add_argument("--configuration", required=True, type=Path)
    editing = parser.add_mutually_exclusive_group()
    editing.add_argument("--workflow-profiles", dest="mode", action="store_const", const="workflow")
    editing.add_argument("--permissions", type=Path)
    editing.add_argument("--edit-demo-executable", dest="mode", action="store_const", const="demo")
    editing.add_argument("--edit-local-profile", dest="mode", action="store_const", const="editable")
    args = parser.parse_args()
    if not args.origin and not args.demo_url:
        parser.error("Provide --origin or --demo-url")
    if args.mode == "editable":
        host = urlsplit(args.origin or args.demo_url).hostname
        if args.container or host not in ("127.0.0.1", "localhost", "::1"):
            parser.error("--edit-local-profile requires a native bridge and a loopback origin")
    try:
        ServicePolicy(args.configuration, args.mode or "fixed", args.permissions)
    except (Error, OSError, ValueError) as error:
        parser.error(str(error))

    here = Path(__file__).resolve()
    server = here.parents[3] / "tools" / "coral-serve" / "coral-serve"
    command = [sys.executable, str(server), "--port", args.published_port,
               "--configuration", str(args.configuration)]
    if args.container:
        command.append("--container")
    if args.origin:
        command.extend(["--origin", args.origin])
    if args.demo_url:
        command.extend(["--demo-url", args.demo_url])
    command.extend(["--", sys.executable, str(here.with_name("orchestrator"))])
    if args.permissions:
        command.extend(["--permissions", str(args.permissions.resolve())])
    else:
        command.extend(["--service-mode", args.mode or "fixed"])
    os.execv(sys.executable, command)


if __name__ == "__main__":
    main()
