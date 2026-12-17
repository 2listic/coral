---
title: Installation
description: Download the desktop editor, build it from source, or try the containerized tutorial.
---

## Desktop release

Open [GitHub Releases](https://github.com/2listic/coral/releases) and check the assets for your operating system and architecture. The published desktop packages include a macOS disk image and a Debian package for Linux.

Choose an execution mode in [Platform documentation](../#choose-an-execution-mode) to configure the runtime and working directory. To try the editor, a CORAL backend and the visualizer together, follow the [ImmersX tutorial stack](../guides/tutorial-stack/).

## Build from source

Install Git and Node.js with npm. The app's CI uses Node.js 20. Clone with the three companion submodules, install the app dependencies, and start Electron:

```bash
git clone --recurse-submodules https://github.com/2listic/coral.git
cd coral
npm ci
npm run dev
```

The submodule URLs use GitHub SSH. Configure GitHub SSH access first if your Git installation has no URL rewrite for those remotes.

See the [development guide](../development/) for frontend-only development, type checks, tests, and packaging.
