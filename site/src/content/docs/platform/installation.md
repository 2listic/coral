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

### Open Coral on macOS

Open the DMG, drag **Coral** to **Applications**, then open Coral from
**Applications**. Some builds use an ad hoc signature and have no Apple
notarization. Gatekeeper may ask you to verify the source.

**If macOS says Coral is damaged, will damage your Mac or contains malware,
stop.** Discard that copy. Get a newer verified build from
[Coral releases](https://github.com/2listic/coral/releases) or
[build from source](#build-from-source).

If macOS cannot verify the developer or check Coral for malicious software,
only proceed if you trust the source and can verify the download.

1. Check that the DMG came from the expected release of `2listic/coral`.
   In Terminal, type `shasum -a 256` followed by a space, drag the DMG into
   the window and press Return. Compare the result with the SHA-256 digest
   for that exact file under **Assets** on GitHub. Stop if they differ.
2. After trying to open Coral, go to **System Settings → Privacy & Security**.
   Scroll to **Security** and click **Open Anyway** next to Coral.
3. Confirm **Open** when prompted. macOS remembers the exception for this app.

If **Open Anyway** is unavailable, see [Apple’s guide to opening apps safely](https://support.apple.com/en-us/102445)
or ask your Mac administrator.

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
