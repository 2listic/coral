"""Find standalone node candidates in a host's PATH and prepare an editable profile."""

import hashlib
import json
import os
from pathlib import Path
import re
import sys


def scan(scope, query, selected):
    """Run on the execution host. Never invoke a candidate, even with --help."""
    query = query.casefold()
    paths = {}
    seen = set()
    for directory in os.get_exec_path():
        if not os.path.isabs(directory) or directory in seen:
            continue
        seen.add(directory)
        try:
            names = sorted(os.listdir(directory))
        except OSError:
            continue
        for name in names:
            if query not in name.casefold():
                continue
            path = os.path.join(directory, name)
            if not path.isprintable() or not os.path.isfile(path) or not os.access(path, os.X_OK):
                continue
            key = hashlib.sha256(os.fsencode(scope + "\0" + path)).hexdigest()
            if not selected or key in selected:
                paths[key] = path
            if not selected and len(paths) > 100:
                return paths
    return paths


def node_discovery(config, request):
    from copy import deepcopy
    from execution import Machine
    from executable_ports import compile_tree
    from protocol import (
        FILE_TYPES, JSON_READERS, SELECTION_TYPE, TRANSFER_TYPE, Error,
        configuration, require_configuration,
    )

    require_configuration(request, config)
    scopes = list(config.hosts) or ["local"]
    default = next((name for name, host in config.hosts.items() if not host.ssh), scopes[0])
    scope = request.get("scope", default)
    if scope not in scopes:
        raise Error("unknown_scope", "Choose a host from the current backend configuration")
    host = config.hosts.get(scope)
    selected = request.get("candidate_ids", [])
    args = [scope, request.get("query", ""), selected]
    if host and host.ssh:
        # Keep user input on stdin. The remote interpreter needs only the standard library.
        response = Machine(host).call(
            ["python3", "-I", "-c", Path(__file__).read_text(encoding="utf-8")],
            data=json.dumps(args).encode(),
        )
        paths = json.loads(response.stdout)
    else:
        paths = scan(*args)
    if not selected:
        return {
            "scope": scope, "scopes": scopes, "truncated": len(paths) > 100,
            "candidates": [
                {"id": key, "label": Path(path).name, "description": path}
                for key, path in list(paths.items())[:100]
            ],
        }
    if any(key not in paths for key in selected):
        raise Error("stale_candidate", "A command is no longer available on this host. Discover nodes again.")

    draft = deepcopy(config.tree)
    if host is None:
        draft["Hosts"][scope] = compile_tree({
            "workdir": str(config.runs_directory.parent / "work"),
            "rundir": str(config.runs_directory / "stages"),
        })
    used = set(draft["Executables"]) | {target.name for target in config.targets.values()}
    used.update(key.removeprefix("orchestrator::") for key in config.targets)
    used.update(key.removeprefix("orchestrator::") for key in (*FILE_TYPES, *JSON_READERS, SELECTION_TYPE, TRANSFER_TYPE))
    additions = []
    for key in selected:
        path = paths[key]
        base = re.sub(r"[^a-zA-Z0-9_-]", "_", Path(path).name)
        if not base[0].isalpha():
            base = "Command_" + base
        name = base
        suffix = 2
        while name in used:
            name = f"{base}_{suffix}"
            suffix += 1
        used.add(name)
        draft["Executables"][name] = compile_tree({
            "target": scope, "binary": path, "node_id": name,
            "instance_argv": True, "instance_file_ports": True,
        })
        additions.append(name)
    configuration(draft)
    return {
        "configuration": draft,
        "instructions": (
            f"Review {', '.join(additions)} under Executables and the directories for {scope} under Hosts. "
            "Choose arguments and file ports for each instance. Apply the profile to publish the nodes."
        ),
    }


if __name__ == "__main__":
    print(json.dumps(scan(*json.load(sys.stdin))))
