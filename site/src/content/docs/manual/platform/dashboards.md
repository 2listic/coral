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
