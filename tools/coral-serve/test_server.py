"""Loopback transport tests with a standalone, backend-independent command."""

from contextlib import closing
from http.client import HTTPConnection
from pathlib import Path
import runpy
import subprocess
import sys
import unittest
from urllib.parse import parse_qs, urlsplit

SERVER = Path(__file__).resolve().with_name("coral-serve")
ORIGIN = "https://2listic.github.io"
ECHO = "import sys; assert sys.argv[1:] == ['exchange']; sys.stdout.buffer.write(sys.stdin.buffer.read())"


class ServerTests(unittest.TestCase):
    def start(self, program=ECHO, *, timeout=None):
        command = [sys.executable, str(SERVER)]
        if timeout is not None:
            command = [sys.executable, "-c",
                       "import runpy, sys; main = runpy.run_path(sys.argv.pop(1))['main']; "
                       f"main.__globals__['BACKEND_TIMEOUT'] = {timeout}; main()", str(SERVER)]
        server = subprocess.Popen(
            [*command, "--port", "0", "--", sys.executable, "-c", program],
            stdout=subprocess.PIPE, text=True,
        )
        self.addCleanup(server.stdout.close)
        self.addCleanup(server.wait, timeout=5)
        self.addCleanup(server.terminate)
        for line in server.stdout:
            if line.startswith("Open demo: "):
                url = urlsplit(line.split()[-1])
                self.assertEqual(url._replace(fragment="").geturl(), ORIGIN + "/coral/demo/")
                args = parse_qs(url.fragment)
                return int(args["coral-demo-port"][0]), args["coral-demo-token"][0]
        self.fail("Server exited before pairing")

    def send(self, session, body=b"{}", *, method="POST", path="/exchange", **headers):
        port, token = session
        fields = {"Authorization": "Bearer " + token, "Content-Type": "application/json",
                  "Origin": ORIGIN, **headers}
        with closing(HTTPConnection("127.0.0.1", port, timeout=5)) as client:
            client.request(method, path, body=body, headers=fields)
            reply = client.getresponse()
            return reply.status, reply.headers, reply.read()

    def test_authentication_and_pairing_are_per_server(self):
        a, b = self.start(), self.start()
        self.assertNotEqual(a[0], b[0])
        self.assertNotEqual(a[1], b[1])
        self.assertEqual(self.send((b[0], a[1]))[0], 401)
        self.assertEqual(self.send(a, Host="other.example")[0], 403)
        status, headers, _ = self.send(a, Origin="https://other.example")
        self.assertEqual(status, 403)
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(self.send(a, path="/exchange?token=other")[0], 403)
        status, headers, _ = self.send(a, method="OPTIONS", **{
            "Authorization": "", "Access-Control-Request-Method": "POST",
        })
        self.assertEqual(status, 204)
        self.assertEqual(headers["Access-Control-Allow-Origin"], ORIGIN)
        self.assertEqual(self.send(b)[0], 200)

    def test_profile_and_diagnostic_bytes_are_opaque(self):
        session = self.start()
        body = b' { "request": {"version":1,"operation":"describe"}, "backend_profile": {} }\n'
        status, headers, result = self.send(session, body)
        self.assertEqual(status, 200)
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(result, body)
        failure = b'{"version":1,"error":{"code":"example","message":"diagnostic"}}'
        self.assertEqual(self.send(session, failure)[2], failure)
        self.assertEqual(self.send(session, b'{"bad":NaN}')[0], 400)
        self.assertEqual(self.send(session, **{"Content-Length": "99999999"})[0], 413)
        self.assertEqual(self.send(session, **{"Content-Type": "text/plain"})[0], 400)

    def test_transport_failures(self):
        limits = (SERVER.parents[2] / "protocol/workflowTimeouts.ts").read_text()
        timeout = runpy.run_path(str(SERVER))["BACKEND_TIMEOUT"]
        self.assertIn(f"backendTimeoutMs = {timeout}_000\n", limits)
        self.assertEqual(self.send(self.start("import time; time.sleep(2)", timeout=0.05))[0], 504)
        self.assertEqual(self.send(self.start("print('not JSON')"))[0], 502)
        self.assertEqual(self.send(self.start("raise SystemExit(1)"))[0], 502)


if __name__ == "__main__":
    unittest.main()
