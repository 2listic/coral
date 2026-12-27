"""Loopback HTTP bridge for the Coral browser demo."""

import argparse
from copy import deepcopy
import hmac
import json
import os
import secrets
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from directory_permissions import POLICY_ENV, PROFILE_ENV, permitted_locations, policy_rules, resolve_profile
from linked_profiles import profile_entries
from workflow_archive import WORKFLOW_BYTES
from protocol import (
    CONFIGURE_VALIDATION, Error, IDENTITY, WORKFLOW_OPERATIONS, LINKED_PROFILE_FEATURE, check, configuration_digest,
    configuration_error, read, validate_configuration,
)


HOST = "127.0.0.1"
PORT = 8765
RESULT_OPERATIONS = {"outputs", "artifact"}
OPERATIONS = {"describe", "validate", "submit", "status"} | RESULT_OPERATIONS
RUN_OPERATIONS = {"logs", "cancel", "pause", "resume", "replay"}
# A profiled request may send the profile twice (inside the workflow and
# in the envelope), plus metadata. The archive still limits each document.
MAX_BODY = 2 * WORKFLOW_BYTES + 1024 * 1024
# The same as backendTimeoutMs in protocol/workflowTimeouts.ts; HTTP clients wait longer.
BACKEND_TIMEOUT = 180
LOOPBACK_NAMES = {"127.0.0.1", "localhost", "::1"}
COUNT_FLAGS = ("-l", "-w", "-c")
COUNT_PATH = ("Executables", "CountLines", "argv", "0")


def port_number(text):
    try:
        port = int(text)
    except ValueError:
        port = 0
    if not 1 <= port <= 65535:
        raise argparse.ArgumentTypeError("the port must be an integer from 1 to 65535")
    return port


def check_profile(document, machine=None, *, restricted=False):
    profile = resolve_profile(document, machine, restricted=restricted)
    if not restricted:
        check_http_candidate(profile)
    return profile


def check_http_candidate(profile):
    for name, program in profile.tree["Executables"].items():
        if name == "__extra":
            continue
        for field, disabled in (("script_directory", ""), ("instance_argv", "false")):
            if program.get(field, {}).get("value", disabled) != disabled:
                raise configuration_error(
                    "The HTTP bridge does not allow workflow-selected scripts or instance argv.",
                    "Executables", name, field,
                )


def demo_count_leaf(configuration):
    try:
        executable = configuration["Executables"]["CountLines"]
        argv = executable["argv"]
        option = argv["0"]
        if (
            executable["binary"]["value"] == "/usr/bin/wc"
            and set(argv) == {"0", "1"}
            and argv["1"]["value"] == "{inputs.document}"
            and option["value"] in COUNT_FLAGS
        ):
            return option
    except (KeyError, TypeError):
        pass
    raise Error("invalid_configuration", "Demo editing requires the bundled CountLines executable")


def check_demo_change(machine, candidate):
    expected = deepcopy(machine.tree)
    demo_count_leaf(expected)["value"] = demo_count_leaf(candidate.tree)["value"]
    if candidate.tree != expected:
        raise Error("invalid_configuration", "Only the demo executable’s count setting can be changed")


def check_linked_profiles(network, machine, *, edit_demo, restricted=False):
    """Apply the bridge's profile policy before the orchestrator discovers any child."""
    for entry in profile_entries(network):
        if machine is None:
            raise Error("invalid_configuration", "This bridge does not accept linked backend profiles")
        if not isinstance(entry, dict) or "document" not in entry:
            raise Error("invalid_configuration", "A linked profile needs a settings document")
        candidate = check_profile(entry["document"], machine, restricted=restricted)
        if edit_demo:
            check_demo_change(machine, candidate)


def demo_configuration_schema(tree, path=()):
    if path == COUNT_PATH:
        return {
            "title": "Counting mode",
            "description": "Count lines (-l), words (-w), or bytes (-c).",
            "properties": {"value": {"enum": list(COUNT_FLAGS)}},
        }
    if not isinstance(tree, dict) or "default_value" in tree:
        return {"const": tree, "readOnly": True}
    return {
        "type": "object",
        "properties": {
            key: demo_configuration_schema(value, (*path, key))
            for key, value in tree.items()
        },
        "required": list(tree),
        "additionalProperties": False,
    }


def main(backend=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", help="Exact origin of the browser demo")
    parser.add_argument("--demo-url", help="Demo page URL, also used to derive its allowed origin")
    parser.add_argument("--container", action="store_true", help="Listen on all interfaces inside a container")
    parser.add_argument("--published-port", type=port_number, default=PORT,
                        help="Host loopback port (bind port for a native bridge)")
    parser.add_argument("--configuration", required=True, type=Path)
    editing = parser.add_mutually_exclusive_group()
    editing.add_argument("--workflow-profiles", action="store_true",
                         help="Trust paired clients to run workflow programs with the execution account's permissions")
    editing.add_argument("--permissions", type=Path,
                         help="Machine-owned filesystem grants for Linux workers. Allow workflow profiles without machine edits.")
    editing.add_argument("--edit-demo-executable", action="store_true", help="Allow changing the counting mode of the bundled executable")
    editing.add_argument("--edit-local-profile", action="store_true", help="Allow profile editing for a trusted loopback page")
    args = parser.parse_args()
    if not args.origin and not args.demo_url:
        parser.error("Provide --origin or --demo-url")
    demo = urlsplit(args.demo_url) if args.demo_url else None
    demo_origin = f"{demo.scheme}://{demo.netloc}" if demo else None
    allowed_origin = args.origin or demo_origin
    origin = urlsplit(allowed_origin)
    if (
        origin.scheme not in {"https", "http"}
        or not origin.hostname
        or origin.username is not None
        or allowed_origin != f"{origin.scheme}://{origin.netloc}"
        or (origin.scheme == "http" and origin.hostname not in LOOPBACK_NAMES)
    ):
        parser.error("--origin must be an HTTPS or local HTTP origin without a path")
    if demo and (demo_origin != allowed_origin or demo.query or demo.fragment):
        parser.error("--demo-url must match the allowed origin and have no query or fragment")
    if args.edit_local_profile and (args.container or origin.hostname not in LOOPBACK_NAMES):
        parser.error("--edit-local-profile requires a native bridge and a loopback origin")
    configuration = args.configuration.resolve()
    try:
        environment = os.environ.copy()
        environment.pop(POLICY_ENV, None)
        environment.pop(PROFILE_ENV, None)
        restricted = args.permissions is not None or args.workflow_profiles
        rules = None
        if args.workflow_profiles:
            environment[PROFILE_ENV] = "1"
        if args.permissions is not None:
            rules = policy_rules(read(args.permissions))
            environment[POLICY_ENV] = json.dumps(rules, separators=(",", ":"))
        profile = check_profile(read(configuration), restricted=restricted)
        if args.edit_demo_executable:
            demo_count_leaf(profile.tree)
    except (Error, OSError, ValueError) as error:
        parser.error(str(error))
    can_configure = args.edit_demo_executable or args.edit_local_profile
    operations = OPERATIONS | {"configure"} if can_configure else OPERATIONS
    if args.edit_local_profile:
        operations |= {"discover_nodes", "inspect_discovered_nodes", "import_workflow_source"}
    locations = []
    if restricted:
        operations = operations | RUN_OPERATIONS
        locations = permitted_locations(profile, rules)
        if locations:
            operations = operations | {"list_workflows", "read_workflow"}
            if any(location["writable"] for location in locations):
                operations.add("write_workflow")
    command = [
        *(backend or [sys.executable, str(Path(__file__).with_name("orchestrator").resolve())]),
        "--configuration", str(configuration), "exchange",
    ]
    token = secrets.token_urlsafe(32)
    authorization = ("Bearer " + token).encode()
    published_host = f"{HOST}:{args.published_port}"
    published_hosts = {published_host, HOST} if args.published_port == 80 else {published_host}

    class Bridge(BaseHTTPRequestHandler):
        timeout = 10

        def allowed(self):
            hosts = self.headers.get_all("Host", [])
            return (
                self.path == "/exchange"
                and len(hosts) == 1
                and hosts[0] in published_hosts
                and self.headers.get_all("Origin") == [allowed_origin]
            )

        def reply(self, status, payload=None):
            body = json.dumps(payload).encode() if payload is not None else b""
            self.send_response(status)
            self.send_header("Access-Control-Allow-Origin", allowed_origin)
            self.send_header("Vary", "Origin")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            if status == 204:
                self.send_header("Access-Control-Allow-Methods", "POST")
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.end_headers()
            if body:
                self.wfile.write(body)

        def do_OPTIONS(self):
            if not self.allowed() or self.headers.get("Access-Control-Request-Method") != "POST":
                self.send_error(403)
                return
            self.reply(204)

        def do_POST(self):
            if not self.allowed():
                self.send_error(403)
                return
            supplied = self.headers.get_all("Authorization")
            if (
                not supplied or len(supplied) != 1
                or not hmac.compare_digest(supplied[0].encode("latin-1"), authorization)
            ):
                self.reply(401)
                return
            sizes = self.headers.get_all("Content-Length", [])
            if (
                self.headers.get_content_type() != "application/json"
                or self.headers.get("Transfer-Encoding") is not None
                or len(sizes) != 1 or not sizes[0].isdigit() or len(sizes[0]) > len(str(MAX_BODY))
            ):
                self.reply(400)
                return
            size = int(sizes[0])
            if not 0 < size <= MAX_BODY:
                self.reply(413)
                return
            try:
                body = self.rfile.read(size)
                request = json.loads(body)
            except (ValueError, RecursionError, TimeoutError):
                self.reply(400)
                return
            wrapped = isinstance(request, dict) and "backend_profile" in request
            message = request.get("request") if wrapped else request
            operation = message.get("operation") if isinstance(message, dict) else None
            if not isinstance(operation, str) or operation not in operations:
                self.reply(403)
                return
            try:
                if (wrapped and not (can_configure or restricted)) or (operation == "configure" and not can_configure):
                    self.reply(403)
                    return
                if restricted and operation in WORKFLOW_OPERATIONS:
                    # Archive IDs are always resolved in the machine profile.
                    check("execution-service#/$defs/profiledRequest" if wrapped else
                          "execution-service#/$defs/request", request, "invalid_request")
                    location = next((item for item in locations if item["id"] == message["location_id"]), None)
                    if not location or (operation == "write_workflow" and not location["writable"]):
                        self.reply(403)
                        return
                    if message["configuration_digest"] == "":
                        message["configuration_digest"] = configuration_digest(profile)
                    body = json.dumps(message).encode()
                    wrapped = False
                if wrapped or operation in {"configure", "validate", "submit"}:
                    machine = check_profile(read(configuration), restricted=restricted)
                if wrapped or operation == "configure":
                    if wrapped:
                        check("execution-service#/$defs/profiledRequest", request, "invalid_request")
                        candidate = check_profile(request["backend_profile"], machine, restricted=restricted)
                        if operation in RESULT_OPERATIONS and candidate.runs_directory != machine.runs_directory:
                            raise Error("invalid_configuration", "Results must belong to the configured runs directory")
                    else:
                        check("execution-service#/$defs/request", request, "invalid_request")
                        if request.get("validate_only"):
                            if not args.edit_local_profile:
                                self.reply(403)
                                return
                            result = validate_configuration(request, machine, check_http_candidate)
                            self.reply(200, {"version": 1, "operation": operation, "result": result})
                            return
                        candidate = check_profile({"backend": IDENTITY, "configuration": request["configuration"]})
                    if args.edit_demo_executable:
                        check_demo_change(machine, candidate)
                if operation in {"validate", "submit"}:
                    if not wrapped:
                        check("execution-service#/$defs/request", message, "invalid_request")
                    check_linked_profiles(message["network"], machine if can_configure or restricted else None,
                                          edit_demo=args.edit_demo_executable, restricted=restricted)
                    if not can_configure and message["configuration_digest"] == "":
                        message["configuration_digest"] = configuration_digest(candidate if wrapped else machine)
                        body = json.dumps(request).encode()
                completed = subprocess.run(
                    command, input=body, env=environment, stdout=subprocess.PIPE, check=True,
                    timeout=BACKEND_TIMEOUT,
                )
                response = json.loads(completed.stdout)
                if operation in {"describe", "configure"} and "result" in response:
                    header = response["result"]["__backend"]
                    header["operations"] = [op for op in header["operations"] if op in operations]
                    if not args.edit_local_profile and "features" in header:
                        header["features"] = [f for f in header["features"] if not f.startswith("source_language:")]
                    if not args.edit_local_profile and CONFIGURE_VALIDATION in header.get("features", []):
                        header["features"].remove(CONFIGURE_VALIDATION)
                    for field in (
                        "configuration_file", "configuration_section_renames",
                        "workflow_locations",
                    ):
                        header.pop(field, None)
                    if args.edit_demo_executable:
                        header["configuration_schema"] = demo_configuration_schema(header["configuration"])
                    elif restricted:
                        if locations:
                            header["workflow_locations"] = locations
                            header["operations"] = sorted(set(header["operations"]) |
                                                          (operations & set(WORKFLOW_OPERATIONS)))
                        # Accept embedded profiles without publishing or editing the machine profile.
                        header["configuration_digest"] = ""
                        header.pop("configuration", None)
                        header.pop("configuration_schema", None)
                    elif not can_configure:
                        if LINKED_PROFILE_FEATURE in header.get("features", []):
                            header["features"].remove(LINKED_PROFILE_FEATURE)
                        header["configuration_digest"] = ""
                        header.pop("configuration", None)
                        header.pop("configuration_schema", None)
                        header.pop("workflow_configuration", None)
            except Error as error:
                response = {
                    "version": 1, "operation": operation,
                    "error": {"code": error.code, "message": str(error)},
                }
            except (OSError, ValueError, subprocess.SubprocessError) as error:
                print(f"Coral exchange failed: {error}", file=sys.stderr)
                message = "Local orchestrator exchange failed"
                if isinstance(error, subprocess.TimeoutExpired):
                    message = f"The local orchestrator did not answer within {BACKEND_TIMEOUT} seconds"
                response = {
                    "version": 1,
                    "error": {"code": "backend_unavailable", "message": message},
                }
            self.reply(200, response)

    listen = "0.0.0.0" if args.container else HOST
    listen_port = PORT if args.container else args.published_port
    with ThreadingHTTPServer((listen, listen_port), Bridge) as server:
        print(f"Coral demo bridge: http://{published_host}/exchange")
        print(f"Allowed origin: {allowed_origin}")
        if args.workflow_profiles:
            print("Trusted workflow mode. Paired clients can run programs as the execution account.")
        if demo:
            fragment = urlencode({"coral-demo-token": token, "coral-demo-port": args.published_port})
            print(f"Open demo: {demo._replace(fragment=fragment).geturl()}")
        print(f"Session token: {token}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
