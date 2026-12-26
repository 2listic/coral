---
title: Installation
description: Choose a desktop and backend from the same release or build both from source.
---

## Desktop release

For Coral 2.0, use the [download page](../../download/) to pair the desktop
installer with a backend from the same release. Check the [release assets](https://github.com/2listic/coral/releases)
for your OS and architecture. If the release lacks a matching pair, use the source
build below and the [Python orchestrator from that checkout](../../manual/backend/profiles/#install-the-python-orchestrator).

After installation, [select a backend directory](../../manual/platform/setup/#select-a-backend-directory)
and [run your first program](../guides/run-executable-local/). For a simulated
workflow, [open the browser demo](../../manual/platform/browser/).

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
