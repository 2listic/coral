---
title: Design and run dashboards
description: Build operator views, bind workflow inputs and outputs, and compare individual runs.
---

## Open a prepared dashboard

1. Open the workflow and choose **Dashboard** from the view controls. If the button is disabled, use its tooltip and return to the required graph level.
2. Set the fields presented for this case. If the backend and input binding support a chooser, select a required file when prompted.
3. Select **Start run**. Inspect the progress and stage diagnostics. Compare results by selecting the run ID corresponding to the chosen inputs. The operator's draft values apply to the submitted run.
4. To change the layout or available controls, go to **Dashboard editor**.

![A prepared dashboard displays the submitted values and a successful run.](snapshot:dashboard-run-succeeded)

## Adjust the dashboard on your device

Open the [browser demo](/demo/), choose **Dashboard** and start **Sample analysis** with the threshold at **0.5**. After the run succeeds, note the filtered mean and compare the two curves with the map.

1. Return to **Graph editor** with the button on the left. Choose **Settings → Frontend Settings** and find **Dashboard**.
2. Change a preference below and choose **Save**.
3. Reopen **Dashboard** to inspect the same run. The settings apply to dashboards on this device. The editor and the positions saved in the workflow stay the same.

![The Dashboard section in Frontend Settings groups six display preferences.](snapshot:player-settings)

### Choose a style and text size

**Scientific** is the default. Try **Presentation** for larger headings, values and axes when sharing a screen. Set **Font scale** between 80% and 150% to adjust text independently. [Watch the style change](/platform/tutorials/?scope=all#dashboard-style).

![Presentation gives the filtered mean and the axis labels more space.](snapshot:player-presentation)

**Compact** reduces the spacing between panels. All three styles follow the global **Theme**. Compare these two dark views. Coral changes the colors of the interface and the CSV plot. The image retains its own background, labels and color scale.

![Scientific in the dark theme shows the original temperature map beside the CSV plot.](snapshot:player-dark)

![Compact keeps both figures side by side in an 800 × 600 window.](snapshot:player-compact)

### Read the results

Use **Plot color palette** to select **Automatic**, **Colorblind friendly** or **High contrast**. Match the line patterns to the legend. **Number format** controls numeric results and plot ticks. Try **Engineering** to see the filtered mean change from `0.708333` to `708.333e-3`. Hover over a result to read its original value. **Automatic**, **Decimal** and **Scientific** offer other ways to read the same data. [Watch the curves and values change](/platform/tutorials/?scope=all#dashboard-numbers).

![High contrast distinguishes the curves and Engineering uses exponents in multiples of three.](snapshot:player-numbers)

Expand **Run details** to read the run identifier. Choose **Expanded** in the settings to show it every time you open a dashboard. Progress and errors remain visible when the identifier is collapsed.

![Compact with 110% text and expanded run details shows the identifier next to the controls.](snapshot:player-details)

### Inspect a panel and resize the window

Select the maximize button in a panel heading or double-click the heading. Press **Escape** or select the restore button to return to the previous scroll position. [Watch the panel expand and return](/platform/tutorials/?scope=all#dashboard-focus).

![The maximized CSV plot shows the mean and peak temperature across the board.](snapshot:player-focus)

With **Layout adaptation** set to **Automatic**, a short window scrolls vertically. A narrow window switches to one column when the panels need more width. Widen it to restore the saved layout. **Preserve grid** keeps the columns and lets you scroll horizontally. **Single column** always follows the reading order set by the author. The view buttons stay on the left and the dashboard path stays at the bottom. [Watch the single-column walkthrough](/platform/tutorials/?scope=all#dashboard-layout).

![In a single column the selection and numeric results come before the plot and map.](snapshot:player-column)

## Make an operator view

1. In **Graph editor**, expose the inputs an operator should be able to set. For dependencies that already supply a value, change the upstream input instead of binding a second control.
2. Open **Dashboard editor**. Start with a layout template or a panel. Add **Run controls**, **Run status** and optional **Run stages**.
3. Add a field, slider or switch from the palette and select its destination. Set slider bounds that the destination accepts. Bind a required file input only when the workflow exposes an appropriate input file at that level.
4. Add result items from the exposed outputs. For a CSV chart, use the exact column headers and numeric X and Y data. For an image or supported video, select the matching preview. Add a result button when the operator also needs to inspect or download bytes.
5. Rename the views, preview the result, save the workflow, and reopen it. Test a valid input, a missing input, and a second run with different inputs.

Dashboards can contain buttons that navigate to another named dashboard. You can reuse dashboards from embedded or linked workflows if their bindings resolve in the current graph. Check the destinations after replacing a child workflow. Reuse an existing view where appropriate and keep enough panels visible at the intended viewport size.

To include chat in a player, place an [AI Assistant](/manual/platform/assistant/) item in the desired view and save. Check the widget after reopening the dashboard.

## Interpret missing widgets

A missing control can indicate an input that is internal, connected, reserved by a different control or incompatible with the selected widget. A missing result can indicate an unavailable operation, a pending artifact, an unmatched filename or a different producing node. Distinguish a stale preview from a stale run by checking the run ID and the available artifact revision. See the [dashboard editor walkthrough](/platform/guides/workflow-dashboard-editor/) and the [complete thermal example](/manual/backend/thermal-dashboard/).

## Compare two layouts on a laptop

Both captures show **Sample analysis** at 1366 × 768 with the same inputs. The earlier demo used five of twelve rows for the controls and results. The bottom of the map fell below the panel edge.

![Earlier layout at 1366 × 768 with a partially visible map.](../../../../assets/sample-analysis-before.png)

The demo now gives four rows to the controls and results and eight to the figures. The complete map, axes and preview buttons fit alongside the plot. This change to the example leaves existing workflows untouched.

![Scientific at 1366 × 768 with both figures and their controls visible.](../../../../assets/sample-analysis-after.png)
