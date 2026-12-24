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
#!/bin/sh
set -eu
echo OK >/work/output
echo OK >/runs/stages/out
if touch /opt/programs/fail || touch /runs/records/fail; then exit 1; fi
EOF
chmod +x executables/check
trap 'docker compose down' EXIT
docker compose up -d
for i in {1..30}; do
  if docker compose logs | grep -q 'Open demo:'; then break; fi
  sleep 1
done
docker compose logs | grep -q 'Open demo: https://2listic.github.io/coral/demo/'
docker compose exec -T backend python - <<'PY'
import json
import os
import subprocess

assert os.getuid() != 0
assert os.statvfs("/opt/programs").f_flag & os.ST_RDONLY
with open("backend/examples/browser.permissions.json") as source:
    grants = json.load(source)["permissions"]
program = "/opt/programs/check"
checks = [[program, "execute"]]
subprocess.run(["python", "backend/directory_guard.py", json.dumps([grants, checks]), program], check=True)
PY
test "$(cat work/output)" = OK
test "$(cat runs/stages/out)" = OK
