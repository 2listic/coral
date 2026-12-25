---
title: Installation
description: Download the desktop editor, build it from source, or try the containerized tutorial.
---

## Desktop release

[Download Coral](../../download/) for Linux (Debian or Ubuntu x64), macOS (Apple silicon) or Windows (x64). See the [latest GitHub release](https://github.com/2listic/coral/releases/latest) for release notes and available installers.

To [connect an existing backend](../reference/backend-integration/#select-a-backend-in-coral), open **Settings → Frontend Settings → Select backend…**, choose the directory containing `bin/` and click **Save**. You can also [download the standalone Python backend](../../download/#python-backend-only) for Linux or macOS.

Choose an execution mode in [Using Coral](../#choose-an-execution-mode) to configure the runtime and working directory. To try the editor, the coral-cpp backend and the visualizer together, follow the [ImmersX tutorial stack](../guides/tutorial-stack/).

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
