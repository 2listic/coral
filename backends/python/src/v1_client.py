"""Delegate one saved subnetwork through the v1 exchange protocol."""
import json
import os
import time
from copy import deepcopy
from urllib.request import Request, HTTPRedirectHandler, build_opener

from directory_permissions import binds_machine_resources
from protocol import Error, check, digest, encode


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def exchange(machine, target, operation, *, profile=None, **fields):
    from execution import launch_environment

    request = {"version": 1, "operation": operation, **fields}
    envelope = {"backend_profile": profile, "request": request} if profile else request
    data = encode(envelope).encode()
    if target.endpoint:
        if binds_machine_resources():
            raise Error("invalid_configuration", "HTTP delegation requires a trusted local profile")
        post = Request(target.endpoint, data, {"Content-Type": "application/json"})
        with build_opener(NoRedirect).open(post, timeout=45) as stream:
            reply = json.load(stream)
    else:
        chain = os.environ.get("CORAL_EXCHANGE_CHAIN", "").split()
        identity = digest([target.host_name, target.binary, target.environment, profile])
        if identity in chain:
            raise Error("invalid_configuration", "Recursive backend configuration")
        command = launch_environment(target, [target.binary, "exchange"],
                                     CORAL_EXCHANGE_CHAIN=" ".join([*chain, identity]),
                                     CORAL_REGISTRY_PROGRESS="0", DEALIIX_REGISTRY_PROGRESS="0")
        reply = json.loads(machine.call(command, data=data).stdout)
    return checked_result(reply, operation)


def checked_result(reply, operation):
    check("execution-service#/$defs/response", reply, "invalid_response")
    if reply.get("operation") != operation:
        raise Error("invalid_response", "Unexpected operation in backend reply")
    if "error" in reply:
        raise Error(reply["error"]["code"], reply["error"]["message"])
    return reply["result"]


def describe(machine, target, profile=None):
    registry = exchange(machine, target, "describe", profile=profile)
    header = registry.get("__backend", {})
    missing = {"describe", "validate", "submit", "status"} - set(header.get("operations", []))
    if missing:
        raise Error("invalid_registry", "Missing operations: " + ", ".join(sorted(missing)))
    return registry


def native_registry(public):
    """Provide the planner's positional view while retaining wire signatures verbatim."""
    registry = {}
    for key, entry in public.items():
        if key.startswith("__"):
            registry[key] = entry
            continue
        node = {"node_type": "function", **entry, "type": key, "inputs": [], "outputs": [],
                "arguments": [], "_wire": entry}
        if isinstance(entry.get("value"), dict) and "registry" in entry["value"]:
            node.update(node_type="network", value={"registry": native_registry(entry["value"]["registry"])})
        for side in ("inputs", "outputs"):
            for name, port in entry[side].items():
                if side == "inputs" and name == "value" and node["node_type"] in ("elementary_constructor", "primitive"):
                    continue
                node[side].append(len(node["arguments"]))
                node["arguments"].append({**port, "port_id": name, "connection_type": side[:-1]})
        registry[key] = node
    return registry


def saved_children(document, prefix=""):
    """Keep delegated workflows in the child's own registry scope."""
    if "registries" not in document:
        return
    for key, node in document["workflow"]["nodes"].items():
        if node["kind"] == "group":
            yield from saved_children({**document, "workflow": node["workflow"]}, prefix + key + "_")
        elif node["kind"] == "delegated":
            yield prefix + key, {**node.get("metadata", {}), "version": 1, "registry": node["registry"],
                                 "registries": document["registries"], "workflow": node["workflow"]}


def bind_child_inputs(document, prefix, bindings):
    """Apply parent connections only to the canonical copy sent to the child."""
    if not bindings:
        return document
    result = {**document, "workflow": deepcopy(document["workflow"])}

    def apply(workflow, scope):
        for key, node in workflow["nodes"].items():
            qid = scope + "_" + key
            if "workflow" in node:
                apply(node["workflow"], qid)
            for binding in bindings.get(qid, ()):
                path, value = binding["path"], binding["value"]
                if path == ["value"] and "value" in node:
                    node["value"] = value
                    if "value" not in node.get("configuration", {}):
                        continue
                section = node.setdefault("configuration", {})
                for part in path[:-1]:
                    section = section.setdefault(part, {})
                section[path[-1]] = value

    apply(result["workflow"], prefix)
    return result


def validate(machine, stage, header):
    document = stage.child_document or stage.node["value"]
    if stage.child_document:
        document = bind_child_inputs(document, stage.qid, stage.workflow_inputs)
    profile = document.get("backend_configuration")
    if profile:
        if "path" in profile:
            raise Error("unresolved_workflow_link", "Resolve the child profile before submitting")
        header = describe(machine, stage.target, profile)["__backend"]
    stage.child_header = header
    result = request_run(machine, stage, document, "validate")
    if not result.get("valid"):
        raise Error("invalid_network", f"{stage.qid}: child workflow failed validation")
    return {"network.json": encode(document)}


def request_run(machine, stage, document, operation):
    header = stage.child_header
    return exchange(machine, stage.target, operation, network=document,
                    profile=document.get("backend_configuration"),
                    configuration_digest=header.get("configuration_digest", ""),
                    registry_digest=header["registry_digest"])


def submission(stage, document):
    header = stage.child_header
    request = {"version": 1, "operation": "submit", "network": document,
               "configuration_digest": header.get("configuration_digest", ""),
               "registry_digest": header["registry_digest"]}
    profile = document.get("backend_configuration")
    return encode({"backend_profile": profile, "request": request} if profile else request)


def run_child(machine, stage, document, stopped, update, reply=None):
    state = (checked_result(json.loads(reply), "submit") if reply is not None
             else request_run(machine, stage, document, "submit"))
    run_id = state["run_id"]
    cancelled = False
    while True:
        update(state)
        if state["state"] == "succeeded":
            return 0
        if state["state"] in {"failed", "cancelled"}:
            raise Error("child_failed", state.get("error", {}).get("message", f"Child run {run_id} {state['state']}"))
        operation = "status"
        if stopped() and not cancelled and "cancel" in stage.child_header["operations"]:
            operation, cancelled = "cancel", True
        time.sleep(0.25)
        state = exchange(machine, stage.target, operation, profile=document.get("backend_configuration"), run_id=run_id)
