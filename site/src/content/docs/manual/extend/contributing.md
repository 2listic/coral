---
title: Develop and verify Coral
description: Choose the source repository and run the checks that correspond to your change.
---

## Choose the repository by the observable behavior

| Area | Source |
| --- | --- |
| Canvas, desktop, dashboards and workflow contract | [Coral](https://github.com/2listic/coral) |
| The reference orchestrator and executable adapters | `backends/python/` in Coral |
| Mock backend and shared service checks | `backends/mock/` and `backends/conformance/` in Coral |
| Graph execution and SDK | [Coral C++](https://github.com/2listic/coral-cpp) and [Coral Python](https://github.com/2listic/coral-python) |
| Dataset rendering, selection and editing | [Coral Visualizer](https://github.com/2listic/coral-visualizer) |
| Project storage and accounts | [Coral Remote Server](https://github.com/2listic/coral-remote-server) |

Pin component versions for integration work. Inspect the root release or
submodule revisions and the runtime installation paths before diagnosing a
difference between your development and deployment environments.

## Run the relevant checks

Run `npm run check` and `npm run check:electron` for changes to editor or desktop
types. Run `npm test` for TypeScript behavior and build with `npm run build`
before a Playwright run. Use the existing tests under `e2e/` to verify desktop
interactions. The `e2e-remote/` suite uses a project server.

For the Python backend, install `backends/python/requirements.txt` and run
`PYTHONPATH=backends/python/src python -m unittest discover -s backends/python/tests -v`. For protocol changes, also run
`npm run test:conformance` to check the published contract and regenerate affected schema references with
`schemas/generate-reference.sh`. Verify the numerical or runtime behavior
in its owning project when a wrapper or delegation boundary changes.

## Keep the visible procedure and its source together

Update the affected guide with any user-facing change. Reference CLI options,
schemas or the registry for exhaustive fields. Capture representative
screens after a passing test assertion. Give new screenshots stable IDs
and use the same source Markdown in both editions. Use the
[manual contributor guide](/developers/manual/) and the [video tutorial guide](/developers/video-tutorials/)
for the capture commands. Review the rendered pages and the PDF after
chapter or figure changes.
