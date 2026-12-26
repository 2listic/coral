# Workflow dashboard editor

Import a prepared workflow in the desktop app. From the workflow root, use **Dashboard editor** in the sidebar. The editor opens the main dashboard. The left palette collapses and can be pinned with the same control as in the graph editor. Rename the current dashboard using the pencil in the breadcrumb. Drag a **Panel** tile from the left palette onto the dashboard. Drop an item onto an existing panel or onto empty space to create a panel for it.

## Bind results and adapt the layout

The palette lists exposed files. Drag a file tile to create a result button named after its node. Use the gear to show a supported image as a preview or a CSV as a plot with one X column and one or more Y columns. You can also activate a tile with the keyboard and select its destination. Drag a panel by its heading and resize it from its lower-right corner. Rows expand to fill the available height in the editor and player. A taller layout scrolls once its rows reach their minimum height. Resizing the window keeps the saved grid coordinates and sizes. In the player, **Frontend Settings → Dashboard → Layout adaptation** defaults to **Automatic**. Narrow windows temporarily switch to the panel reading order. Choose **Preserve grid** to scroll across the original columns or **Single column** to use the reading order at every width. Use the node-style buttons at the top right of a panel or item. The pencil edits a label, a panel’s reading position, or an item’s destination panel. The gear opens widget configuration. The trash button removes the panel or item from the draft. Removing a group leaves its child available under **Unlinked dashboards**.

## Reuse a dashboard

Drag a standard template onto an empty canvas to fill the current dashboard. Drop it onto a populated canvas to add a group button for a child dashboard. Open the group to edit the child dashboard. A dashboard already stored in the workflow can be placed from **Unlinked dashboards**. The templates provide a blank view and two arrangements with execution controls on the left or at the top. In the player, the same group button opens the child view. The breadcrumb at the bottom returns to any parent.

Under **Subnetwork dashboard templates**, drop the child dashboard onto the parent to keep a live link. Editing a live view updates the child file. Choose **Embed a copy of …** to save an independent set of views in the parent. The graph stays linked. Input and result widgets point to the corresponding nodes under the parent group. Prepared MP4 and CSV previews keep using their original files, which must be inside the parent workflow directory for an embedded dashboard.

## Preview and save

Use **Dashboard** in the view controls to preview the current dashboard. In the view controls on the left, select **Dashboard editor** to return to the draft. The square **Save** button writes the workflow and keeps the current dashboard open for editing. Use **Graph editor** to return to the graph. To place a title on the canvas, add a Text item and set its font size, color, alignment or weight through its gear. From the graph editor, use **Dashboard** to open the saved main dashboard. Changing an input in the player affects the submitted run copy. **Run stages** groups node statuses by subnetwork. Expand a group to see its nodes and any reported diagnostics.

## Developer check with the local mock

Run this from the repository root with Node.js 20.15 or newer.

```sh
npm run dashboard:demo
```

The command builds the desktop app and opens an isolated Electron profile. Use **File → Import Graph** to open the `dashboard-preview.json` printed by the command. Choose **Dashboard** to open **Simulation monitor**, then click **Start run**.

The mock executor replaces `preview.png` and `pressure.csv` in the same run directory as it runs. The chart plots `time` against `inlet_pressure` and `outlet_pressure`. The two files remain available after completion. Use the **Local preview writer** result button to copy the CSV out of the run directory. For another layout, open the **Results** button and use the breadcrumb to return to **Simulation monitor**. Use **Dashboard editor** to edit the views and save the demo workflow. **Frontend Settings → Preview refresh interval** controls how often a visible image or plot checks for a changed revision.

Run the Electron acceptance test against the same mock after building.

```sh
npm run build
npx playwright test e2e/dashboard-preview.spec.ts e2e/workflow-dashboard.spec.ts
```

The [dashboard schema](../schemas/dashboard-v1.schema.json) stores authored views and their artifact references. Follow design and acceptance tasks in [#284](https://github.com/2listic/coral/issues/284).
