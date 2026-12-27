"""Resolve the installation profile of each linked workflow in a run."""

from directory_permissions import resolve_profile
from protocol import LINKED_PROFILE_FEATURE, Error, check, configuration_digest


def profile_entries(workflow):
    entries = workflow.get("extensions", {}).get(LINKED_PROFILE_FEATURE, [])
    if not isinstance(entries, list):
        raise Error("invalid_configuration", "Expected an array of linked workflow profiles")
    return entries


def linked_profiles(workflow, machine):
    entries = profile_entries(workflow)
    if not entries:
        return {}
    if "registries" not in workflow:
        raise Error("invalid_configuration", "Linked profiles require a canonical workflow")
    check("workflow-v1", workflow, "invalid_network")

    def groups(graph, parent=(), prefix=""):
        for key, node in graph["nodes"].items():
            if node["kind"] == "group" and "workflow" in node:
                path = (*parent, node.get("id", key))
                qid = prefix + key
                yield path, qid
                yield from groups(node["workflow"], path, qid + "_")

    slots = dict(groups(workflow["workflow"]))
    profiles = {}
    for entry in entries:
        path = entry.get("node_path") if isinstance(entry, dict) else None
        if not isinstance(path, list) or not path or not all(isinstance(part, str) and part for part in path):
            raise Error("invalid_configuration", "A linked workflow profile needs a node path")
        try:
            qid = slots.get(tuple(path))
            if qid is None:
                raise Error("invalid_configuration", "The linked profile must name an expanded transparent group")
            if qid in profiles:
                raise Error("invalid_configuration", "The linked group declares more than one profile")
            profile = resolve_profile(entry.get("document"), machine)
            if "digest" in entry and entry["digest"] != configuration_digest(profile):
                raise Error("workflow_profile_mismatch", "The linked workflow's external profile changed")
            profiles[qid] = profile
        except Error as error:
            error.node_path = path
            raise
    return profiles
