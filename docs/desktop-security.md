# Desktop security checks

## Windows and requests

The packaged editor loads the bundled document, ignores the development URL
and disables DevTools. Its preload exposes specific operations. Main checks
the active editor, top frame and document URL for each IPC request, including
desktop session replies. The viewer has no preload. It uses a separate
in-memory partition, stays on its initial origin and denies permission
requests and new windows. Both windows enable sandboxing, context isolation
and web security.

The build adds a Content Security Policy before scripts load. Dynamic Ajv
schema compilation still requires `unsafe-eval`. The graph and dashboard use
inline styles. Inline scripts, frames, objects and form submission are
disabled. The editor needs HTTP(S) for configurable project endpoints.
Packaged Electron additionally restricts those requests to the configured
origin. Use HTTPS for a remote service. Development and the browser build
do not have this main-process network filter.

## Project login

Sign in again after upgrading from plaintext storage. Those keys do not
identify the issuing server and are removed. A new session contains the
username, server and bearer token. Main stores it through Electron
[safeStorage](https://github.com/electron/electron/blob/v36.9.5/docs/api/safe-storage.md)
when a supported OS keyring is available. Linux basic text storage is
excluded. With no protected storage the session lasts until the app exits.

The editor needs the token in memory for API requests. Changing the server
invalidates the login. Login and authenticated requests reject redirects.
Logout clears local state and the stored session. Server-side expiry and
revocation are separate concerns.

## Files and execution

Local workflow, settings and dashboard readers check file types and paths.
The desktop uses typed workflow requests for execution. SSH transport
belongs to the backend. The preload exposes no general SSH or raw parameter
file command. A configured executable, backend and native assistant remain
trusted code. Review those settings before using a new profile.

## Verify a package

1. Install a release candidate with an isolated user profile. Check the
   DevTools shortcut in the editor and viewer. Confirm the editor still
   opens its bundled document with a development URL in the environment.
2. Use a disposable project account. Restart with an unlocked keyring and
   check that the session returns. Verify the profile contains no plaintext
   credentials. Log out, restart and verify that login is required.
3. Repeat with no keyring. Expect a new login after restart. Switch project
   servers and verify that the previous account is absent.
4. Open a workflow and a viewer. Confirm that external links use the system
   browser and the editor still responds. Run
   `npm run test:e2e:build -- e2e/desktop-boundaries.spec.ts` to check the
   build policy and the two windows using a temporary loopback viewer.

See the [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security).
