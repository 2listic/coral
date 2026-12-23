# Workflow dashboard

A workflow author uses the graph editor to prepare a case. A researcher opens the dashboard to choose run inputs and follow execution.

## Try the first player

1. Configure the [protocol mock](../test_files/protocol-mock/README.md) as the desktop workflow service. Import [dashboard-mock.json](../examples/workflows/dashboard-mock.json) using **Import / Export → Import Graph**.
2. Select **Dashboard** at the graph root. The four fields come from the stage’s saved input exposures. An input supplied by an edge keeps its producer. Fields such as the stage’s run policy stay in the editor.
3. Change the message or iteration count and select **Start run**. The player displays the returned run ID, service state and the number of nodes finished among those reported. A service that omits submission can still preview the form.
4. Use **Dashboard editor** to edit the view or **Graph editor** to return to the workflow. Reopening the player restores the prepared input defaults. The submitted run retains its own values. The Electron regression reads the mock’s saved run document to check them.

To run the demonstration automatically from the repository root:

```sh
npm run build
npx playwright test e2e/workflow-dashboard.spec.ts
```

The test creates an isolated mock profile, opens Electron, checks the submitted values and attaches a screenshot of the completed run.

## Authoring and result references

Use the [dashboard editor walkthrough](workflow-dashboard-gridstack.md) to
arrange panels and bind controls and results. The [dashboard schema](../schemas/dashboard-v1.schema.json)
stores layouts and connects widgets to stable workflow paths. A result link
matches the producing node and the artifact name exposed by the execution
service. Verify the bindings on a new run after moving nodes or changing a
filename.
