---
title: Share projects with Coral Remote Server
description: Sign in, manage project access and run a persistent project service.
---

## Work with shared projects

Coral Remote Server manages user accounts and project sharing. Use the
server URL provided by your administrator. The service has a web interface
and a desktop connection. Set the project server URL in **Frontend Settings**,
then sign in from the desktop.

1. Open a known workflow and use **Project → Save Project**.
2. Open **Load Projects** and confirm that the saved project is listed and opens. Keep a local export for handoff if required.
3. Grant a collaborator the appropriate read or write permission through the project interface. Check what the collaborator sees using a separate account.
4. When removing access, verify that the former collaborator can no longer read the saved project through the service. Manage access to any separate input or result files through their own storage.

Project access describes the server-stored document. The execution backend
controls submission and run storage. If you send a project for someone else
to run, include or advertise the required data, profiles and installed
targets separately.

## Operate a local or shared instance

For a local test, follow the [server quick start](https://github.com/2listic/coral-remote-server#quick-start)
using Docker Compose or the source build. Visit the displayed service port
and create test accounts with separate permissions. For deployment, use
persistent storage for the SQLite database and configure the port, database
path and application secret through the supported environment variables.
Use your deployment's access and HTTPS configuration for a shared service.

Back up the database using a method consistent with SQLite and the server's
write activity. Test restore to a separate instance before relying on the
backup. Upgrade the desktop and server together where their API compatibility
requires it. See [the server environment variables](https://github.com/2listic/coral-remote-server#environment-variables)
and [OpenAPI reference](https://github.com/2listic/coral-remote-server#api-documentation)
for the exact endpoint and settings definitions.

## Check a backup before using it

Record the service and schema version and create a disposable shared project.
Take a SQLite backup using the online backup command, or stop writes before
copying the database. Start a second instance with `DB_PATH` pointing to the
backup and a separate `PORT`. Keep the instance local while testing. Sign in
and check that the project opens and the expected collaborator retains access.
Confirm that an account without access cannot open it. Back up deployment
configuration separately from the database, and follow the service’s upgrade
instructions before restoring to another version.
