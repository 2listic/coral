# Workflow dashboard

A workflow author uses the graph editor to prepare a case. A researcher opens the dashboard to choose run inputs and follow execution. The review target in [#284](https://github.com/2listic/dealiiX-platform/issues/284) is 17 December 2026.

## Try the first player

1. Configure the [protocol mock](../test_files/protocol-mock/README.md) as the desktop workflow service. Import [dashboard-mock.json](../examples/workflows/dashboard-mock.json) using **Import / Export → Import Graph**.
2. Open **Dashboard → Open** at the graph root. The four fields come from the stage’s saved input exposures. An input supplied by an edge keeps its producer. Fields such as the stage’s run policy stay in the editor.
3. Change the message or iteration count and select **Start run**. The player displays the returned run ID, service state and the number of nodes finished among those reported. A service that omits submission can still preview the form.
4. Select **Back to dashboard editor** in the breadcrumb, then **Back to editor** in the vertical toolbar. Reopening the player restores the prepared input defaults. The submitted run retains its own values. The Electron regression reads the mock’s saved run document to check them.

To run the demonstration automatically from the repository root:

```sh
npm run build
npx playwright test e2e/workflow-dashboard.spec.ts
```

The test creates an isolated mock profile, opens Electron, checks the submitted values and attaches a screenshot of the completed run.

## Design proposed for review

| Step                            | Interaction                                                                                                                                                                                                                                    | Acceptance                                                                                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · Player (this PR)            | The author exposes root configuration fields using the existing node editor. The operator gets typed inputs grouped by stage.                                                                                                                  | Run the mock example above. Only the run copy changes.                                                                                                        |
| 2 · Prepare the view            | In the editor, choose **Dashboard → Configure**. Select the input or pressure-profile source and the outputs to show, including an output inside a delegated graph. Give panels a label and order them. Preview the operator view before saving. | Save, close and reopen two workflows with different layouts. Preserve both layouts and unrelated extensions. A removed port is identified to the author.      |
| 3 · Follow results              | For the selected run, show progress, advertised pause/resume/cancel actions and the selected results. Display scalars inline. Enable dataset or scene actions when the artifact and viewer are available.                                      | Two simultaneous runs and two instances of one child graph resolve to their own results. Check running, skipped, failed, unavailable viewer and ready states. |
| 4 · Virtual Human demonstration | Select a pressure profile, run the supported case, inspect the chosen output and return to the editor.                                                                                                                                         | Record the input, run ID and output plus the workflow and result screenshots requested in [#248](https://github.com/2listic/dealiiX-platform/issues/248).     |

### Decisions for the design review

- Store the presentation as an optional namespaced workflow extension. Reference a node by its stable path segments and a port by its ID. Use the existing configuration path for a parameter. Match artifact listings through the service’s producer path and artifact name. Confirm how an author selects a file whose final name is determined at runtime. See [the v1 contract](../schemas/workflow-contract-v1.md), [#243](https://github.com/2listic/dealiiX-platform/issues/243) and [#279](https://github.com/2listic/dealiiX-platform/issues/279).
- Start with an ordered layout. For visual placement, prototype [GridStack](https://gridstackjs.com/) with Svelte-rendered inputs and result panels. Check save/reload, resizing and keyboard ordering before adopting it. Keep layout data independent of the library.
- Use the existing workflow service and the run ID returned by submission. Derive controls from discovery and the selected run state. Reuse the editor’s dataset and ParaView scene actions. The desktop editor, run recovery and demonstration are tracked in [#247](https://github.com/2listic/dealiiX-platform/issues/247), [#244](https://github.com/2listic/dealiiX-platform/issues/244) and [#286](https://github.com/2listic/dealiiX-platform/issues/286).
