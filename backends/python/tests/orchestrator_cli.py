"""Select the executable under test, including when a fixture replaces PATH."""
import os
from pathlib import Path
import shutil
import sys

BACKENDS = Path(__file__).resolve().parents[2]
BACKEND = os.environ.get("CORAL_TEST_BACKEND", "python")
COMMAND = {
    "python": [sys.executable, str(BACKENDS / "python/src/orchestrator")],
    "node": [
        shutil.which("node") or "node",
        os.environ.get("CORAL_NODE_ENTRY", str(BACKENDS / "node/src/main.mjs")),
    ],
}[BACKEND]
