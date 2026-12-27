---
title: Installation
description: Install the desktop with its bundled backend or build from source.
---

## Desktop release

Choose the [installer](../../download/) for your OS and architecture.
Current builds include the Node.js orchestrator and its runtime. On first
launch, open **Backend Settings** to configure your programs. Existing
profiles keep their saved command. To use the bundled backend, enter
`builtin:node` in **Frontend Settings → Backend command**.

You can also [select a different backend directory](../../manual/platform/setup/#select-a-backend-directory)
or [install the Python orchestrator](../../manual/backend/profiles/#install-the-python-orchestrator).
To get started, [run your first program](../guides/run-executable-local/)
or [open the browser demo](../../manual/platform/browser/).

## Build from source

Install Git and Node.js with npm. Use the Node.js version in the checkout's application CI workflow. Clone with the three companion submodules, install the app dependencies, and start Electron:

```bash
git clone --recurse-submodules https://github.com/2listic/coral.git
cd coral
npm ci
npm run dev
```

The companion submodule URLs use GitHub HTTPS. The source checkout pins the versions used for that build.

See the [development guide](../development/) for frontend-only development, type checks, tests, and packaging.
