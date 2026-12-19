"""Loopback HTTP bridge for the Coral browser demo."""

import argparse
import hmac
import json
import secrets
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from protocol import Error, profile_configuration, read


HOST = "127.0.0.1"
PORT = 8765
OPERATIONS = {"describe", "validate", "submit", "status"}
MAX_BODY = 2 * 1024 * 1024


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", help="Exact origin of the browser demo")
    parser.add_argument("--demo-url", help="Demo page URL, also used to derive its allowed origin")
    parser.add_argument("--container", action="store_true", help="Listen on all interfaces inside a container")
    parser.add_argument("--configuration", required=True, type=Path)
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
        or (origin.scheme == "http" and origin.hostname not in {"127.0.0.1", "localhost"})
    ):
        parser.error("--origin must be an HTTPS or local HTTP origin without a path")
    if demo and (demo_origin != allowed_origin or demo.query or demo.fragment):
        parser.error("--demo-url must match the allowed origin and have no query or fragment")
    configuration = args.configuration.resolve()
    try:
        profile = profile_configuration(read(configuration))
    except (Error, OSError, ValueError) as error:
        parser.error(str(error))
    if any(target.script_directory or target.instance_argv for target in profile.targets.values()):
        parser.error("Use a profile without workflow-selected scripts or instance argv")
    command = [
        sys.executable, str(Path(__file__).with_name("orchestrator").resolve()),
        "--configuration", str(configuration), "exchange",
    ]
    token = secrets.token_urlsafe(32)
    authorization = ("Bearer " + token).encode()

    class Bridge(BaseHTTPRequestHandler):
        timeout = 10

        def allowed(self):
            return (
                self.path == "/exchange"
                and self.headers.get_all("Host") == [f"{HOST}:{PORT}"]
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
                or len(sizes) != 1 or not sizes[0].isdigit() or len(sizes[0]) > 7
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
            operation = request.get("operation") if isinstance(request, dict) else None
            if not isinstance(operation, str) or operation not in OPERATIONS:
                self.reply(403)
                return
            try:
                completed = subprocess.run(
                    command, input=body, stdout=subprocess.PIPE, check=True, timeout=75,
                )
                response = json.loads(completed.stdout)
                if operation == "describe" and "result" in response:
                    header = response["result"]["__backend"]
                    header["operations"] = [op for op in header["operations"] if op in OPERATIONS]
                    for field in (
                        "configuration", "configuration_schema", "configuration_file",
                        "configuration_section_renames", "workflow_locations",
                    ):
                        header.pop(field, None)
            except (OSError, ValueError, subprocess.SubprocessError) as error:
                print(f"Coral exchange failed: {error}", file=sys.stderr)
                response = {
                    "version": 1,
                    "error": {"code": "backend_unavailable", "message": "Local orchestrator exchange failed"},
                }
            self.reply(200, response)

    listen = "0.0.0.0" if args.container else HOST
    with ThreadingHTTPServer((listen, PORT), Bridge) as server:
        print(f"Coral demo bridge: http://{HOST}:{PORT}/exchange")
        print(f"Allowed origin: {allowed_origin}")
        if demo:
            print(f"Open demo: {demo._replace(fragment=f'coral-demo-token={token}').geturl()}")
        print(f"Session token: {token}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
