"""Resolve the resources of linked workflows for a single execution."""

from protocol import Error, configuration, configuration_digest, profile_configuration, values


def execution_profile(root, workflow, machine=None):
    profiles = workflow.get("extensions", {}).get("linked_workflow_profiles", [])
    if not profiles:
        return root
    if not isinstance(profiles, list):
        raise Error("invalid_configuration", "Expected an array of linked workflow profiles")
    sections = ("Hosts", "Executables", "Parameters")
    tree = {**root.tree, **{section: dict(root.tree.get(section, {})) for section in sections}}
    for entry in profiles:
        path = entry.get("node_path") if isinstance(entry, dict) else None
        if not isinstance(path, list) or not path or not all(isinstance(part, str) for part in path):
            raise Error("invalid_configuration", "A linked workflow profile needs a node path")
        try:
            profile = profile_configuration(entry.get("document"), machine or root)
            if "digest" in entry and entry["digest"] != configuration_digest(profile):
                raise Error("workflow_profile_mismatch", "The linked workflow's external profile changed")
            for section in sections:
                for name, value in profile.tree.get(section, {}).items():
                    before = tree[section].get(name)
                    if before is not None and values(before) != values(value):
                        raise Error(
                            "linked_profile_conflict",
                            f"Conflicting definitions for {section}.{name}",
                        )
                    tree[section].setdefault(name, value)
        except Error as error:
            error.node_path = path
            raise
    return configuration(tree)
