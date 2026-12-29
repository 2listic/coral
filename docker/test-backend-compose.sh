#!/usr/bin/env bash
# Exercise the exact download on a Linux host with native bind mounts.
set -euo pipefail
export CORAL_IMAGE=coral-backend:ci
export CORAL_UID=$(id -u) CORAL_GID=$(id -g)
dir=$(mktemp -d)
cp public/manual/examples/compose.yaml "$dir/"
cd "$dir"
mkdir executables work runs
cat > executables/check <<'EOF'
#!/usr/local/bin/python
import errno
from pathlib import Path

Path("/work/output").write_text("OK")
Path("/runs/stages/out").write_text("OK")
for root in ("/opt/programs", "/runs/records"):
    try:
        (Path(root) / "forbidden").write_text("unexpected")
    except OSError as error:
        if error.errno not in (errno.EROFS, errno.EACCES):
            raise
    else:
        raise RuntimeError(f"stage wrote to {root}")
print("Stage confined")
EOF
chmod +x executables/check
trap 'docker compose down' EXIT
docker compose up -d
for i in {1..30}; do
  if docker compose logs | grep -q 'Open demo:'; then break; fi
  sleep 1
done
# Compile only the workflow programs. The bridge must supply its own host and grants.
docker compose exec -T -w /app/backends/python/src backend python - >profile.json <<'PY'
import json
import os
from executable_ports import compile_tree

assert os.getuid() != 0
assert os.statvfs("/opt/programs").f_flag & os.ST_RDONLY
# The backend itself can write records, while its workflow stage must be denied.
assert os.access("/runs/records", os.W_OK)
program = {"kind": "General executable", "target": "local",
           "node_id": "Check", "binary": "/opt/programs/check"}
print(json.dumps({
    "backend": {"id": "orchestrator"},
    "configuration": compile_tree({"Executables": {"Check": program}}),
}))
PY

# Use the published host port and the pairing link, just like the web app.
python3 - <<'PY'
import http.client
import json
import subprocess
import time
from contextlib import closing
from pathlib import Path
from urllib.parse import parse_qs

origin = "https://2listic.github.io"
logs = subprocess.check_output(["docker", "compose", "logs", "--no-log-prefix"], text=True)
prefix = f"Open demo: {origin}/coral/demo/#"
fragment = next((line[len(prefix):] for line in logs.splitlines() if line.startswith(prefix)), None)
assert fragment, "No production pairing link from the Compose service"
pair = parse_qs(fragment)
assert pair["coral-demo-port"] == ["8765"]
headers = {
    "Origin": origin,
    "Authorization": "Bearer " + pair["coral-demo-token"][0],
    "Content-Type": "application/json",
}
profile = json.loads(Path("profile.json").read_text())


def exchange(operation, **fields):
    request = {"version": 1, "operation": operation, **fields}
    body = json.dumps({"request": request, "backend_profile": profile})
    with closing(http.client.HTTPConnection("127.0.0.1", 8765, timeout=30)) as client:
        client.request("POST", "/exchange", body, headers)
        response = client.getresponse()
        assert response.status == 200, (operation, response.status)
        reply = json.load(response)
        assert "result" in reply, (operation, reply.get("error"))
        return reply["result"]


registry = exchange("describe")
name = "orchestrator::Check"
signature = {key: registry[name][key] for key in ("inputs", "outputs")}
network = {
    "version": 1, "registry": "root", "registries": {"root": {name: signature}},
    "workflow": {"nodes": {"0": {"kind": "registered", "type": name}}, "edges": {}},
    "backend_configuration": profile,
}
run = exchange(
    "submit", configuration_digest="", registry_digest=registry["__backend"]["registry_digest"],
    network=network,
)["run_id"]
deadline = time.monotonic() + 60
while time.monotonic() < deadline:
    status = exchange("status", run_id=run)
    if status["state"] not in ("queued", "running"):
        break
    time.sleep(0.25)
else:
    raise TimeoutError(f"Compose workflow {run} did not finish")
output = exchange("logs", run_id=run)["logs"]["0"]
assert status["state"] == "succeeded" and "Stage confined" in output, (status, output)
PY
test "$(cat work/output)" = OK
test "$(cat runs/stages/out)" = OK
test ! -e executables/forbidden
test ! -e runs/records/forbidden
echo "Compose workflow succeeded with the expected stage permissions."
