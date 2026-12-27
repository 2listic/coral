---
title: Create a video tutorial
description: Record, review, and add a Playwright walkthrough to the documentation.
---

The [video tutorials](../../platform/tutorials/) record continuous video from Playwright end-to-end tests. Each clip starts at its first caption and ends at `clip.finish()`. Pointer movements and clicks appear during the recording. FFmpeg encodes the WebM and extracts a poster. Ordinary test runs skip tutorial capture.

## Record from the command line

From the repository root, with the dependencies installed, run:

```sh
./start_recording.sh "Backend setup" "Backend profiles" "Open Frontend Settings"
```

Perform the actions in the Electron test window. The recorder highlights supported controls on replay and records where nodes are dropped when you drag them from the Nodes panel to the canvas. To supply a caption for the next action, type it in the terminal and press Enter. Press **Alt+Shift+S** in Electron, or Enter on an empty line in the terminal, to finish.

For a new title, the command writes an editable test under `e2e/`, adds it to the catalog, and runs it to generate the WebM. Review the locators and add assertions for the intended outcome. For an existing title, the command saves a draft under `test-results/tutorial-drafts/` for you to review and copy into the existing test.

Use `--no-build` with a current desktop build and `--source-only` to skip automatic replay. For native dialogs and gestures that need an explicit fixture or helper, edit the generated test before replaying it.

## 1. Pick a test and an area

Run the commands below from the platform repository root. You need Node.js 24, the root and site dependencies, and FFprobe and FFmpeg with VP9 and WebP support.

```sh
npm ci
npm ci --prefix site
npx playwright install ffmpeg
```

Create a dedicated `e2e/tutorial-*.spec.ts` file. Share its isolated setup and gestures with the matching regression through `e2e/fixtures/` and `e2e/helpers.ts`. Pick an existing `area` and `section` in `site/src/data/video-tutorials.json`, or add a new pair there if the topic needs one.

## 2. Add capture steps to the test

Import `tutorial` from `./tutorials/capture` and create the capture inside the test. Give each visible action a short caption and use a locator for the highlighted control. Keep the existing assertions and finish recording after the action succeeds.

```ts
const clip = tutorial('my-workflow-action')
await clip.pinNodesPanel(page)

const action = page.getByRole('button', { name: 'Action', exact: true })
await clip.step(page, 'Choose Action.', { target: action, seconds: 2 })
await action.click()

await expect(page.getByText('Finished', { exact: true })).toBeVisible()
await clip.step(page, 'The action is complete.')
await clip.finish()
```

Use `clip.dragNodeToCanvas(page, caption, tile)` to show a node moving from the Nodes panel to the canvas. During capture it replays the pointer movement and moves the label with the pointer. You can pass a fourth argument such as `{ x: 0.6, y: 0.4 }` to position the drop relative to the canvas.

Use `clip.frameNodes(canvas, firstNode, secondNode)` when the viewer needs to see both nodes. Adjust the graph fixture or the camera before capturing the interaction. The check compares the full node rectangles with the canvas bounds.

## 3. Add it to the catalog

Add an object to `site/src/data/video-tutorials.json` with these fields.

| Field         | Example                                                     |
| ------------- | ----------------------------------------------------------- |
| `id`          | `my-workflow-action`, the ID passed to `tutorial()`         |
| `title`       | `Edit a workflow action`                                    |
| `description` | One sentence explaining how to perform the action           |
| `area`        | `Workflow editor`                                           |
| `section`     | `Canvas`                                                    |
| `spec`        | `tutorial-my-workflow` for `e2e/tutorial-my-workflow.spec.ts`                 |
| `firstSteps`  | `true` for introductory clips                               |
| `test`        | The exact title from the Playwright `test(...)` declaration |

The catalog order gives the viewing order. **First steps** shows entries marked with `firstSteps`. The gallery derives the navigation from `area` and `section`. The text filter searches titles, descriptions, and topic names within the selected area.

## 4. Generate and review the clip

```sh
npm run tutorials:record -- my-workflow-action
npm run dev --prefix site
```

Open `/coral/platform/tutorials/` at the local address Astro prints. Select the area and subsection, play the clip, and check that the full nodes, control highlights, and final result are visible.

Use `--no-build` when the desktop build is current. Use `--render-only` to encode existing captures from `test-results/video-tutorials/`. Running the command without a tutorial ID records the entire catalog. Raw recordings and rendered clips stay outside Git.

For live editing, run the focused test in the Playwright Inspector.

```sh
CORAL_TUTORIAL_DIR="$PWD/test-results/video-tutorials" \
CORAL_TUTORIAL_INTERACTIVE=1 \
npx playwright test e2e/tutorial-my-workflow.spec.ts --debug \
  --output test-results/video-tutorials/my-workflow-action
```

Edit the test or fixture and rerun it. When the recording looks right, use `npm run tutorials:record -- my-workflow-action --render-only`.

### Capture the Visualizer

Start Docker and run `npm run tutorials:record -- open-vtk`. Both this command and the full catalog recording start a temporary Coral Visualizer on a random loopback port. The recorder mounts `e2e/tutorials/results/` read-only and stops the container after the test. The two Poisson recordings also use Docker.

The test backend reports a completed run with an illustrative channel mesh. Playwright clicks **Open VTK dataset**, follows the Electron window opened by Coral, checks that the pipeline contains `flow.vtu` and selects **Color by → Speed**. The encoder requires both the desktop and Visualizer recordings.

For `open-vtk`, to use your own isolated Visualizer instead of Docker, set both `CORAL_TUTORIAL_VISUALIZER_URL` and `CORAL_TUTORIAL_VTK_FILE`. The latter is a VTU path relative to the viewer's data directory. Opening the file adds a reader to that session. Custom datasets can have different fields, so the recorder skips the Speed selection.

### Recover a failed recording on Pages

Pull request previews and local builds require a fresh recording for each selected clip. The production Pages workflow on `main` sets `CORAL_PUBLISHED_TUTORIALS` to the public tutorial media directory. If a recording fails, produces no clip or cannot be encoded, the recorder retrieves the last published video and poster for that tutorial ID. It checks the video against the published size and version and decodes both files. A missing or invalid fallback blocks publication.

The workflow logs a warning for each recovered clip. The gallery labels it **Previous recording** and shows the version from the published manifest. A successful recording removes the label. When several clips share a failed test, each needs its own valid published copy.

### Generate an artifact on GitHub

Run **Video tutorial preview** from the Actions tab. Leave the tutorial ID blank to record the full catalog, or enter one ID to review a specific change. The workflow uploads the built documentation with the generated recordings.

## Know what a recording shares with the regression test

Playwright excludes the dedicated tutorial specs from ordinary regression runs. Keep captions, camera position and recording-specific layout in the tutorial spec. Use the same helpers for graph setup and user interactions. Keep the regression assertions in the ordinary spec. The manual capture and video catalogs select their dedicated tests by filename and title.

Run `node --test site/scripts/*.test.mjs` and `python3 site/scripts/test_check_publication.py` for the fast checks. The Pages workflow runs these on PRs before recording and retains the complete preview and figure artifacts for review.

`./start_recording.sh` uses Playwright's private recorder method `_enableRecorder`. Run `npx playwright test e2e/tutorial-recorder.spec.ts` after building the app. It clicks Settings in Electron and checks the generated Playwright action. If the bridge changes, update `site/scripts/start-recording.mjs` before upgrading Playwright.


### Record the Poisson edits

Run `npm run tutorials:record -- mesh-2d mesh-3d`. Each clip uses a separate Visualizer container with a writable data directory. The fixtures are the stage 0 outputs of the [two mesh graphs](/platform/guides/poisson-lab/), renamed to match the tutorial IDs with trailing whitespace trimmed. The test selects edges or faces in a fixed viewport, assigns ID 7, computes the point field and saves the Calculator output. Before stopping the container the recorder checks the selected coordinates and point values using VTK and retains `test-results/video-tutorials/<id>/source.vtu` for the solve graph.

### Compare deformation scales

Run `npm run tutorials:record -- warp-by-vector` for the clip and `npm run docs:snapshots -- fourc-displacement fourc-warp` for the guide and manual. Both commands use the same Playwright test and start a temporary Visualizer container. The input is the final single-piece `structure-00005-0.vtu` at pressure −40 from the 4C example. The recorder checks all point coordinates in the scale-10 export before removing the container.

### Trace the Lethe velocity field

Run `npm run tutorials:record -- lethe-streamlines` for the clip and `npm run docs:snapshots -- lethe-velocity lethe-streamlines` for the figures. The recorder mounts the final `out.00001.00000.vtu` from the refinement-4 cavity run as `lethe-cavity.vtu` alongside `lethe.coral.state.json`. It loads the preset in the viewer and checks seed positions and both integration directions in the exported `lines.vtp`.
