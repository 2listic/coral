# Backend Settings media review

The profile redesign affects **three of 24 tutorial videos** and **one of
20 manual figures** directly. A fourth video and two figures depend on a
generated profile. All seven assets retained their IDs.

## Local verification

The four Electron capture tests passed and produced fresh WebM previews and
three PNGs in isolated test directories. Sample frames show the program type
selector, the SSH environment and both save destinations. The program tutorial
now uses the Python orchestrator. It registers `printf` and verifies the saved
profile and palette. The independent fixture remains available for generic
editor tests. The thermal example ran both scans with Matplotlib 3.9.0 and
checked their separate CSV and heat-map outputs.

The table below records the earlier material and the changes that prompted
the new captures. The previews have not been published.

## Dependencies outside the manual

- The separate dealii-X Virtual Human generator
  (`workflows/virtual-human/make_network.py`) still emits a root
  `runs_directory` and flat host paths in its demo and full profiles.
  Follow the [porting checklist](migrate-v1-ports.md) in that checkout
  before using regenerated workflows for a recording.
- The [C++ conformance job](../.github/workflows/conformance.yml) checks out
  upstream `coral-cpp` independently. Confirm that the installed runtime
  supports v1 `exchange` with the selected plugin before recording that
  exercise. For Python, check named ports and `exchange` in the same CLI
  installation used by the profile.

## What the previous recordings showed

I checked the [video catalog](../site/src/data/video-tutorials.json),
[figure catalog](../site/src/data/manual.json) and their capture sources
against the working tree based on `e389d9fe`. The timecodes below are
samples from a local documentation preview at `799a808e`. The video hashes
match that preview's manifest. They identify the exact recordings reviewed,
independently of which version is live on Pages.

| Asset and version                            | Observed evidence                                                                                                                                                                                                                | Required change                                                                                                                                                                                              |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `register-executable` · `c73469638c84`       | At 00:06 the caption says “Under Executables, choose + → Executable.” At 00:12 it asks for `target`, `binary` and `node_id`. An orange discovery warning for the independent test backend is visible at 00:06 and on the poster. | Record **Programs → + → Program**, select **General executable**, choose an execution environment, enter a command and check the draft. Save and confirm the new palette entry.                              |
| `save-backend-workflow` · `1bfb10ab90f7`     | At 00:01 the host shows flat `workdir`, `rundir` and `scheduler` fields.                                                                                                                                                         | Show the SSH execution environment and **General → Maximum parallel stages**. Keep **Check** and **Save to workflow**. Reopen the workflow and verify that the installation profile did not change.          |
| `save-backend-file` · `41adade5bd80`         | At 00:01 the top level shows `runs_directory`, `max_parallel_stages`, Hosts, Executables and Parameters.                                                                                                                         | Show **General**, **Execution environments**, **Programs** and **Default node settings**. Keep the installation file selected and verify that **Save to backend settings** updates it.                       |
| `remote-setup-ssh-host` · PNG `3ded91078022` | The crop shows a Host with `scheduler = slurm` and both paths directly under the host.                                                                                                                                           | Capture the expanded **SSH** environment, its root, account and port 2222. Match the directory overrides in the [Docker lab](run-coral-docker.md). Show a named Slurm profile only if the exercise uses one. |

### Capture sources and text

- [Executable tutorial](../e2e/tutorial-workflow-service.spec.ts) originally
  used the [independent backend fixture](../e2e/fixtures/workflow-service.ts).
  Its schema requires a node ID and an absolute binary and has no program
  selector. A successful replay of that fixture can still teach the wrong
  procedure. Use an isolated orchestrator profile for this clip. Keep the
  fixture for generic schema tests. Use **Programs** in the catalog section,
  adjust the description and captions, and match the catalog test title to
  the Playwright title. Verify the saved `Executables.<name>.kind`, `target`
  and `binary` keys. Demonstrate Node ID as an optional setting.
- [Both save videos and the SSH figure](../e2e/tutorial-backend-settings-destination.spec.ts)
  share the [destination fixture](../e2e/fixtures/backend-settings-destination.ts).
  The screenshot happens before the first video caption. Inspect the crop and
  the opening frame separately. Confirm that **Check** leaves both files
  untouched. The [configuration chapter](../site/src/content/docs/manual/platform/configuration.md)
  links to both clips. Keep the two distinct save destinations in the text.
- The [Docker lab](run-coral-docker.md) supplies the figure caption for
  `/platform/guides/run-coral-docker/`. Cross-check the setup instructions in
  [remote setup](remote-setup.md), [remote executable](run-executable-remote.md)
  and [the SSH and Slurm chapter](../site/src/content/docs/manual/backend/remote-and-hpc.md).
  Check named Slurm profiles, `Hosts.<name>.directories` and
  `General.runs_directory`. For delegated programs, check the
  [C++ exercise](run-coral-local.md) and [ImmersX lab](run-dealiix-tutorial-stack.md)
  against the installed backend's exchange support before demonstrating MPI,
  Slurm or parameter files.

## Regression checks and unaffected material

The [thermal capture](../e2e/tutorial-dashboard-file-input.spec.ts) runs
[prepare.py](../backends/python/examples/thermal-dashboard/prepare.py) through
the [dashboard fixture](../e2e/fixtures/dashboard-file-input.ts). The
`compare-thermal-scans` sample at 00:15 shows only the dashboard. Replay the
two scans and check their separate CSV and heat-map outputs. Review
`thermal-dashboard` and `thermal-graph` after the profile migration. The
capture already applies **Layout → Horizontal** before the graph snapshot.

The remaining 20 video scripts and 17 figure entries teach other actions.
The two Poisson mesh videos, Lethe streamlines and 4C warp use existing Visualizer datasets. Their capture scripts do not configure programs. The lab profile generators now use the new schema.
`configure-backend` at 00:07 changes the profile path in **Frontend Settings**.
`configure-pi-and-review` at 00:06 shows a proposal and `build-typed-workflow`
at 00:14 uses mock nodes. The four Sample analysis clips concern dashboard
presentation. The other scripts cover the canvas, ports, groups, execution,
VTK and MCP. I also checked the static editor, workflow, lung and Sample
analysis images under `site/src/assets/`. None shows Backend Settings.

## Reproduce the captures and check publication

Use the [recording prerequisites](../site/src/content/docs/developers/video-tutorials.md)
and install the Python orchestrator and thermal example requirements. From
the repository root, run a focused preview with fallback disabled.

```sh
unset CORAL_PUBLISHED_TUTORIALS
npm run tutorials:record -- register-executable save-backend-workflow save-backend-file compare-thermal-scans
npm run docs:snapshots -- --no-build remote-setup-ssh-host thermal-dashboard thermal-graph
```

Inspect the four WebM files and their WebP posters in `public/tutorial-media/`.
The [encoder](../site/scripts/record-tutorials.mjs) samples the poster
0.2 seconds before the end. Let transient warnings disappear before finishing
the clip. Check that the selected manifest entries have fresh hashes and no
`previous: true` marker. The [Pages workflow](../.github/workflows/pages.yml)
can reuse older clips on the main branch after a capture failure.

Read the current PNG names from `public/manual-media/manifest.json`. The
focused run covers only part of the catalog. For publication, use the full
Pages workflow to capture every asset, build the web and PDF manuals and run
`site/scripts/check-publication.py`. Check the published hashes separately
after deployment.
