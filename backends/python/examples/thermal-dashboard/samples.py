"""Generate two deterministic synthetic thermal scans and one incomplete scan."""

from math import exp
from pathlib import Path
from process import POINTS, write


def generate(folder):
    folder.mkdir(exist_ok=True)
    header = ["x_mm", "y_mm", "idle_C", "load_C"]
    for case, amplitude in [("board-a", 14), ("board-b", 4)]:
        rows = []
        for x, y in POINTS:
            idle = 23 + x * 0.02 + y * 0.01
            rise = (
                1
                + amplitude * exp(-((x - 14) ** 2 / 48 + (y - 18) ** 2 / 24))
                + 11 * exp(-((x - 33) ** 2 / 10 + (y - 10) ** 2 / 18))
            )
            if (x, y) == (42, 24):
                rise = 19
            rows.append((x, y, round(idle, 3), round(idle + rise, 3)))
        write(folder / (case + ".csv"), header, rows)
        if case == "board-a":
            write(folder / "missing.csv", header, rows[:-1])
