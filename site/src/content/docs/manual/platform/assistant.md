---
title: Configure and use AI Assistant
description: Select a Pi profile, review workflow proposals and open the Pi terminal.
---

## Set up Pi and verify the desktop profile

Use a Coral package containing Pi. If building from source, build and package
from the same checkout with `npm run build && npm run package`. Use the Pi CLI
to run `/login` for your provider and `/model` to select a model. An eligible
ChatGPT account can use **Sign in with ChatGPT** under `/login openai`.

In **Frontend Settings → Pi profile directory**, enter an absolute path for
a dedicated profile or leave it empty to use Pi’s default, including
`PI_CODING_AGENT_DIR` if set before launch. Save, select **Reload Pi profile**,
and check the profile path and provider/model shown in the settings.
Configure credentials through Pi. The workflow context used by the assistant
is sent to the configured model provider. Use a synthetic graph to try the
feature and keep confidential data out of prompts and test graphs.

The chat uses Coral’s in-process MCP connection. **Enable MCP**
controls the external client connection. Open chat in the Nodes panel.
To provide it in a dashboard, add **AI Assistant** in the dashboard editor
and save. That widget shares the desktop chat session.

## Manage the chat while editing

In the Nodes panel, **Minimize assistant** leaves the header visible. You can
still press **Stop** while Pi is working. If an error or a proposal arrives,
choose **Restore assistant** to read it. **Expand assistant** gives the chat
the whole panel. Restoring the panel brings back your node filter and keeps
your unsent message. Dashboard widgets keep their assigned size.

While Pi replies, Coral shows plain text. Completed replies support lists,
tables, quotations and code. HTML and images stay as text. For a web link,
check the address in parentheses next to the label. It shows the destination
origin, including the port when needed. The desktop opens the link in your
default browser. Links that include credentials or use another protocol stay
as text.

In **Frontend Settings**, select **MCP connection** or **AI Assistant** to
collapse or expand its card. If the heading shows **Error**, expand the card
to read the message.

## Try a proposal and inspect the effect

1. Open a small mock workflow and ask the assistant to add a node already in
   the palette. Review the staged changes before clicking **Apply to workflow**.
2. Repeat and discard the proposal. Compare the canvas and history before
   and after. If the graph changed during review, ask for a fresh proposal.
3. On a disposable configurable backend, ask to register a known local
   executable. Check the refreshed palette and **Backend Settings**. The
   assistant can register or update a type before you approve a canvas edit.
   Discarding the canvas proposal leaves that backend change in place. Save
   the workflow to persist a workflow-scoped profile.

The chat can read, prepare and propose edits using the current editor state.
Use the editor to write files or launch a run. The two executable
administration tools can apply backend settings. See the Pi column in the
[action reference](/manual/extend/action-reference/) for the allowlist and
effects. The current action catalog also checks prerequisites.

## Open the separate Pi terminal

Use **Open Pi** in the sidebar chat or dashboard widget. Install the Pi CLI on
PATH or set `CORAL_PI_EXECUTABLE` to its absolute path before launching Coral.
The terminal uses the selected profile and starts in the local workflow
directory. Unsaved and remote workflows start in your home directory.
The CLI supplies its own commands and extensions. **Hide Pi** keeps the
session alive and **End session** stops it.

If the settings show **No model configured**, set a model in the same profile
and reload. For a failed model request, check the selected profile, sign-in
and provider output. For a failed proposal, check whether the main editor is
active, the graph is still current, and the backend can validate it. Confirm
the terminal launcher separately if **Open Pi** fails.

Watch the [profile and proposal tutorial](/platform/tutorials/?scope=all#configure-pi-and-review). It uses a test provider.
