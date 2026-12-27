---
title: Maintain the user manual
description: Capture figures from Playwright and publish the same chapters online and as a PDF.
---

Keep the English chapter in Markdown. The [manual catalog](https://github.com/2listic/coral/blob/main/site/src/data/manual.json) orders the chapters and maps figure IDs to existing Playwright tests. Keep platform instructions independent of the execution service. Put Coral backend procedures in their own chapters.

## Update the introduction

Edit [What is Coral?](../../manual/what-is-coral/) in `site/src/content/docs/manual/what-is-coral.md`.
The blocks between `<!-- readme -->` and `<!-- /readme -->` also appear in
the repository README. Use relative images from `site/src/assets/` in those
blocks so GitHub can display them before the site is built. Keep generated
Playwright snapshots outside them. Run `node site/scripts/sync-intro.mjs`
from the repository root and commit both Markdown files together. Pages
checks that the excerpt matches.

## Add a figure to a chapter

1. Use a dedicated `e2e/tutorial-*.spec.ts` test that shares setup with the regression for that procedure. After the assertion that confirms the visible state, call `await manualSnapshot(page, 'figure-id')`. Pass a locator as the third argument to crop to one part of the window.
2. Register the figure ID, existing spec path and test title in the catalog.
3. Put the figure in a paragraph of its own using Markdown.

   ```markdown
   ![The node palette shows the operations supplied by the active backend.](snapshot:figure-id)
   ```

The Markdown caption appears in both editions. A capture requires one passing test and one PNG attachment with the given ID. The capture runner starts a fresh Electron process for each selected test. Use synthetic data for captures. Wait for a meaningful state with assertions and prefer named controls when identifying elements.

## Build a preview

Install the root and site dependencies and use Node.js 24 or later. Run the following from the repository root in an environment with Python 3.10 or later. Install FFmpeg and FFprobe for the video catalog. Start Docker or [configure a test Visualizer](../video-tutorials/#capture-the-visualizer) for the VTK clip. Use an isolated Xvfb display for the Electron capture steps on Linux.

```sh
python -m pip install -r backends/python/requirements.txt \
  -r backends/python/examples/thermal-dashboard/requirements.txt
npx playwright install chromium ffmpeg
npm run docs:actions -- --check
npm run docs:settings -- --check
npm run tutorials:record
npm run docs:snapshots -- --no-build
CORAL_REQUIRE_MANUAL_SNAPSHOTS=1 npm run build --prefix site
npm run docs:pdf
VITE_CORAL_PREVIEW_PR="$CORAL_PREVIEW_PR" npx vite build --outDir site/dist/demo
python3 site/scripts/check-publication.py
npm run test:web
```

Build the demo after Astro writes `site/dist/` and before checking the links from the home page. To reproduce a pull request preview, export `CORAL_PREVIEW_PR` with its number before building the site and running the tests.

Preview the site for the web edition. The complete PDF and the section volumes are written to `site/dist/manual/`. The download page lists the volumes from the shared catalog.
Review the chapter text alongside the images. The screenshots verify the captured application states. An editor still needs to check that the instructions and captions explain those states correctly.

Pass figure IDs to `docs:snapshots` to update selected captures during editing.
With `--changed <git-ref>`, a change limited to registered specs selects their figures. Other changes can affect shared code and capture the full set. The strict build requires all figures from the current revision. Use the full capture for publishing. Existing video recording still runs through `tutorials:record`.

Review the **manual-preview** artifact in CI to inspect the site, PDF, and generated figures. The manifest identifies the commit and records a SHA-256 digest for each published PNG. The Pages workflow compares the captures with the last successful push build
on the pull request's base branch when that build has a figure artifact.
The comparison is included at `manual/figure-review.html` in the preview.
Keep the generated PNGs in the build output.

Run `npm run docs:settings` when the settings schema or desktop defaults change. The Pages build records the complete video catalog before publishing. See [the video workflow](../video-tutorials/) for targeted previews.
