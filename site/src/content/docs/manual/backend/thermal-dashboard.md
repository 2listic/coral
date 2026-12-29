---
title: Build a thermal inspection dashboard
description: Analyze a measurement file through four stages and present a chart, a heat map and controls.
---

A circuit board gets warmer under load. Which regions heat up over a substantial area? The largest reading alone can mislead you. In this example, a single pixel has a larger temperature rise than either of the two warm regions.

![The Coral desktop showing two sliders, a contour switch, a profile chart and the temperature map for board A.](snapshot:thermal-dashboard)

_Board A in Coral Desktop. The orange peak at x = 42 mm corresponds to the small bright pixel on the right. Only the two larger regions receive area labels._

## What you will build

One CSV file drives four processing stages. The dashboard plots two columns from a result CSV and displays a PNG from the same run. Two sliders change detection criteria. A switch controls the threshold contours. You can compare runs without editing the graph.

The scans are synthetic. The detection thresholds illustrate how to explore a dataset. They have no equipment safety significance. Use the Coral checkout matching this manual. The desktop dashboard calls the Coral Python orchestrator to run ordinary Python programs.

## Prepare the workspace

From the repository root, create a fresh environment and generate the graph,
profile and input data.

```sh
lab=$(mktemp -d)
python3 -m venv "$lab/venv"
. "$lab/venv/bin/activate"
python -m pip install -r backends/python/requirements.txt \
  -r backends/python/examples/thermal-dashboard/requirements.txt
python backends/python/examples/thermal-dashboard/prepare.py "$lab/thermal"
```

From the repository root with the virtual environment active, print the two
values for **Settings → Frontend Settings**.

```sh
python -c 'import json, os, sys; print(json.dumps([sys.executable, os.path.abspath("backends/python/src/orchestrator")]))'
printf '%s\n' "$lab/thermal/backend.config.json"
```

Paste the first line into **Backend command** and the second into **Backend
configuration file**. Save and find Prepare, Profile, Segment and Render in
the Nodes panel. In **Backend Settings**, check that **Programs** lists all four as
**General executable** and **Execution environments** contains `local`.
The example keeps stage outputs in `thermal/runs/` and the orchestrator's
run records in `thermal/records/`.
The [example README](https://github.com/2listic/coral/tree/main/backends/python/examples/thermal-dashboard)
also contains a CLI run and a command for launching an isolated desktop.

## Connect the processing stages

Start with **File → Import Graph** and select `graph.json` in the generated workspace. It contains the connected graph with its controls exposed. Use `dashboard.json` to open the completed version instead.

### Define the input

The board has 48 columns and 32 rows of square, 1 mm pixels. Each row of the input file contains `x_mm,y_mm,idle_C,load_C`. Coordinates are integer pixel centers starting at zero. The first stage rejects missing or repeated coordinates.

| Stage   | Reads                                          | Produces                                                                    |
| ------- | ---------------------------------------------- | --------------------------------------------------------------------------- |
| Prepare | Scan selected by the operator                  | `delta.csv` with ΔT = load − idle in kelvin, rounded to 0.001 K.            |
| Profile | The complete ΔT field                          | `profile.csv` with the mean and maximum of the 32 values in each column.    |
| Segment | The same ΔT field and two settings             | `zones.csv` with each retained area and the location and value of its peak. |
| Render  | The ΔT field, region table and contour setting | `map.png` with a fixed 0 to 20 K scale and one label per retained region.   |

### Wire the files

Connect **Scan → Prepare → Rise**. Use **Read by** on Rise to supply Profile, Segment and Render. Send the Segment output to Regions and connect Regions to Render as its second input. Connect the Profile and Render outputs to the Profile and Map files.

The Scan file is a required local input in the working directory. Leave the input path empty for the picker. Use the run directory for each generated file. Enable both input and output roles on Rise and Regions because another stage consumes them.

### Check the detection rule

Segment starts with pixels at or above the threshold. It joins neighbors sharing an edge. Diagonal contact alone does not join regions. A region of six pixels covers 6 mm² here. Keep areas at or above the selected minimum.

Profile and Segment can process Rise independently. Render waits for both Rise and Regions. This explains why changing the area cutoff changes the labels while the column chart stays the same.

## Give the operator control

Open **Dashboard editor** at the graph root. Drag **Panel** from the palette to make room for the input, detection settings, chart, map and result buttons. The figure shows a suggested arrangement.

### Bind the controls

Place the Scan input, **Run controls** and **Run status** in the first panel. In the settings panel, add two **Slider** widgets and a **Switch**. Select the destination exposed by each stage. The input values below are saved as node defaults in the example graph.

| Label                   | Destination              | Range     | Default |
| ----------------------- | ------------------------ | --------- | ------- |
| Temperature rise (K)    | Segment / `threshold_K`  | 3 to 16   | 8       |
| Minimum area (mm²)      | Segment / `min_area_mm2` | 1 to 100  | 6       |
| Show threshold contours | Render / `contours`      | Off or on | On      |

If a destination is missing, check that its configuration field is exposed as an input, has the correct integer or Boolean type and is free of incoming edges or other controls.

### Show both results

1. Drag the Profile file into the chart panel. Open the gear and select **CSV plot**. Set **X column** to `x_mm` and **Y columns** to `mean_K, peak_K`. Save the configuration.
2. Drag the Map file into the adjacent panel. Select **Image preview**. Use the PNG produced by Render.
3. Add Regions and another copy of Profile as **Result button** items. These let the operator check the underlying numbers.
4. Save the workflow and open **Dashboard**. Select `inputs/board-a.csv` when prompted and choose **Start run**. Check the run ID and wait for **succeeded**.

> Changes apply to the next run. The two sliders affect the region table and map. The contour switch affects the PNG only. The chart always uses all measured pixels, including those outside labeled regions.

### Interpret the display

The blue curve averages each column. The orange curve follows its hottest pixel. The cyan contour traces the selected threshold when regions are present. Even a small excluded peak may have a contour. Use the numbered labels and region table to see what passed the area filter.

## Test one change at a time

Begin with Board A and the defaults. After each change, choose **Start run** and record the new ID. Use **Replace file** for the last row. The table reports measured outputs from five local runs in the desktop preview.

| Input   | Rise | Area  | Contours | Retained areas in mm² |
| ------- | ---- | ----- | -------- | --------------------- |
| Board A | 8 K  | 6 mm² | On       | 75 and 17             |
| Board A | 8 K  | 1 mm² | On       | 75, 17 and 1          |
| Board A | 11 K | 6 mm² | On       | 33                    |
| Board A | 8 K  | 6 mm² | Off      | 75 and 17             |
| Board B | 8 K  | 6 mm² | On       | 17                    |

## Explain the difference

At x = 42 mm the mean rise is 1.5632 K and the peak is 19 K on both boards. At x = 14 mm the mean falls from 4.7987 K to 2.0853 K when you change to Board B. The highest single reading would miss that change entirely.

## Recover from a bad scan

Try `inputs/missing.csv`. The file omits one pixel. In the Prepare log, look for “Incomplete grid” and the missing count. The other three stages depend on Prepare. Switch back to a complete input and submit again. Check the new run ID before interpreting the plot.

The desktop test covers the prepared dashboard, cancellation and replacement of a file,
all three controls, the CSV and image, and preservation of the saved graph. Designing
the panels from the supplied graph is an authoring exercise. See
[profiles and installed targets](/manual/backend/profiles/) for the configuration
behind this workflow.

To compare all three CSV files and the PNG from a terminal run with a
Bash replay, follow [Check the thermal example](/manual/backend/execution/#check-the-thermal-example).

Watch the [two-scan comparison](/platform/tutorials/?scope=all#compare-thermal-scans).
