---
title: Create a video tutorial
description: Record, review, and add a Playwright walkthrough to the documentation.
---

The [video tutorials](../../platform/tutorials/) use named screenshots from Playwright end-to-end tests. A capture can highlight the actual control and hold its caption for a few seconds. FFmpeg assembles the frames into a compact WebM. Ordinary Playwright runs exercise the same workflow without capturing frames.

## 1. Pick a test and an area

Run the commands below from the platform repository root. You need Node.js 24, the root and site dependencies, and FFmpeg with VP9 and WebP support.

```sh
npm ci
npm ci --prefix site
```

Find a matching test under `e2e/`. Use the test's isolated profile and fixtures. Pick an existing `area` and `section` in `site/src/data/video-tutorials.json`, or add a new pair there if the topic needs one.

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
| `spec`        | `my-workflow` for `e2e/my-workflow.spec.ts`                 |
| `firstSteps`  | `true` for introductory clips                               |
| `test`        | The exact title from the Playwright `test(...)` declaration |

The catalog order gives the viewing order. **First steps** shows entries marked with `firstSteps`. The gallery derives the navigation from `area` and `section`. The text filter searches titles, descriptions, and topic names within the selected area.

## 4. Generate and review the clip

```sh
npm run tutorials:record -- my-workflow-action
npm run dev --prefix site
```

Open `/dealiiX-platform/platform/tutorials/` at the local address Astro prints. Select the area and subsection, play the clip, and check that the full nodes, control highlights, and final result are visible.

Use `--no-build` when the desktop build is current. Use `--render-only` to encode existing captures from `test-results/video-tutorials/`. Running the command without a tutorial ID records the entire catalog. Generated frames and WebM files stay outside Git.

For live editing, run the focused test in the Playwright Inspector.

```sh
DEALIIX_TUTORIAL_DIR="$PWD/test-results/video-tutorials" \
DEALIIX_TUTORIAL_INTERACTIVE=1 \
npx playwright test e2e/my-workflow.spec.ts --debug \
  --output test-results/video-tutorials/my-workflow-action
```

Edit the test or fixture and rerun it. When the screenshots look right, use `npm run tutorials:record -- my-workflow-action --render-only`.

### Capture the Visualizer

Set `DEALIIX_TUTORIAL_VISUALIZER_URL` to a test Visualizer and `DEALIIX_TUTORIAL_VTK_FILE` to a VTU path relative to its data directory. Use an isolated Visualizer session because opening the result adds a reader to its pipeline. Install Chromium with `npx playwright install chromium` before recording this optional final shot.

### Generate an artifact on GitHub

Run **Video tutorial preview** from the Actions tab. Leave the tutorial ID blank to record the full catalog, or enter one ID to review a specific change. The workflow uploads the built documentation with the generated recordings.
