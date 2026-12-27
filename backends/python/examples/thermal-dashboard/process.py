"""One local executable with four independent entry points for the Coral example."""

import argparse
import csv
from math import isfinite
from pathlib import Path
from statistics import mean

# The example models a 48 by 32 array of square 1 mm pixels.
W, H = 48, 32
POINTS = [(x, y) for y in range(H) for x in range(W)]


def write(path, fields, records):
    with path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(fields)
        writer.writerows(records)


def prepare(source, destination):
    delta = {}
    with source.open(encoding="utf-8-sig", newline="") as stream:
        rows = csv.DictReader(stream)
        if rows.fieldnames != ["x_mm", "y_mm", "idle_C", "load_C"]:
            raise ValueError("Expected x_mm,y_mm,idle_C,load_C")
        for line, row in enumerate(rows, 2):
            x, y = int(row["x_mm"]), int(row["y_mm"])
            d = float(row["load_C"]) - float(row["idle_C"])
            if None in row or not isfinite(d) or not (0 <= x < W and 0 <= y < H):
                raise ValueError(f"Invalid measurement at row {line}")
            if (x, y) in delta:
                raise ValueError(f"Duplicate pixel at ({x}, {y})")
            delta[x, y] = round(d, 3)
    if len(delta) != W * H:
        raise ValueError(f"Incomplete grid: {W * H - len(delta)} missing pixels")
    write(
        destination,
        ["x_mm", "y_mm", "delta_K"],
        ((x, y, delta[x, y]) for x, y in POINTS),
    )


def read_field(path):
    with path.open(newline="", encoding="utf-8") as stream:
        return {
            (int(row["x_mm"]), int(row["y_mm"])): float(row["delta_K"])
            for row in csv.DictReader(stream)
        }


def profile(source, destination):
    field = read_field(source)

    def columns():
        for x in range(W):
            values = [field[x, y] for y in range(H)]
            yield x, round(mean(values), 4), max(values)

    write(destination, ["x_mm", "mean_K", "peak_K"], columns())


def segment(source, destination, limit, area):
    limit, area = int(str(limit)), int(str(area))
    if not (3 <= limit <= 16 and 1 <= area <= 100):
        raise ValueError("Threshold must be 3 to 16 K and minimum area 1 to 100 mm²")
    field = read_field(source)
    pending = {p for p, d in field.items() if d >= limit}
    regions = []
    while pending:
        start = min(pending)
        pending.remove(start)
        region = [start]
        for x, y in region:
            for p in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if p in pending:
                    pending.remove(p)
                    region.append(p)
        if len(region) >= area:
            regions.append(region)
    regions.sort(key=lambda r: (-len(r), min(r)))

    def summaries():
        for i, region in enumerate(regions, 1):
            x, y = max(region, key=field.get)
            yield i, len(region), x, y, field[x, y], limit, area

    write(
        destination,
        [
            "zone",
            "area_mm2",
            "peak_x_mm",
            "peak_y_mm",
            "peak_K",
            "threshold_K",
            "min_area_mm2",
        ],
        summaries(),
    )


def render(source, zones, destination, contours):
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    field = read_field(source)
    with zones.open(newline="", encoding="utf-8") as stream:
        rows = list(csv.DictReader(stream))
    data = [[field[x, y] for x in range(W)] for y in range(H)]
    fig, ax = plt.subplots(figsize=(7.1, 4.65), layout="constrained")
    im = ax.imshow(
        data, origin="lower", cmap="inferno", vmin=0, vmax=20, interpolation="nearest"
    )
    if rows and str(contours).lower() == "true":
        limit = float(rows[0]["threshold_K"])
        ax.contour(data, levels=[limit], colors=["#73e0ed"], linewidths=1)
    for row in rows:
        xy = int(row["peak_x_mm"]), int(row["peak_y_mm"])
        ax.annotate(
            f"Z{row['zone']}   {row['area_mm2']} mm²",
            xy=xy,
            xytext=(0, 18),
            textcoords="offset points",
            ha="center",
            color="#102636",
            fontsize=9,
            bbox=dict(boxstyle="round,pad=0.36", fc="white", ec="none"),
            arrowprops=dict(arrowstyle="-", color="white"),
        )
    if not rows:
        ax.text(
            0.5,
            0.95,
            "No qualifying region",
            transform=ax.transAxes,
            ha="center",
            color="white",
        )
    ax.set(xlabel="x (mm)", ylabel="y (mm)")
    ax.set_title("Temperature rise under load", loc="left", pad=12, weight="bold")
    fig.colorbar(im, ax=ax, label="Temperature rise (K)", shrink=0.88, extend="both")
    fig.savefig(destination, dpi=175)
    plt.close(fig)


if __name__ == "__main__":
    actions = {
        "prepare": prepare,
        "profile": profile,
        "segment": segment,
        "render": render,
    }
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=actions)
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    actions[args.stage](*args.files)
