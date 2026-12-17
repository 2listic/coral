import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { fail } from './backend.ts'
import { tool } from './tool.ts'
import type { Backend, Registry } from './backend.ts'
import { readConfiguration, writeConfigurationEntry } from './configuration.ts'
import { discoverExecutables, inspectExecutable } from './executables.ts'

const documentationUri = 'dealiix://backend/documentation'
const object = z.record(z.string(), z.unknown())
const identifier = z.string().min(1)
const sectionPath = z
  .array(identifier)
  .describe(
    'Exact configuration keys from the root to a section. Use [] for the root.'
  )
const annotations = { readOnlyHint: true, openWorldHint: false }

export function createAdministrationServer(
  backend: Backend,
  documentationFile?: string
) {
  const server = new McpServer(
    { name: 'dealiix-orchestrator-admin', version: '0.1.0' },
    {
      instructions: [
        'Use the simplest solution that satisfies the request. Check the registry and backend configuration for an equivalent entry. Reuse existing executables, scripts, and node types when they can do the job. Prefer direct arguments and declared ports to wrapper scripts and intermediary files.',
        'Use describe_service for backend capabilities and revisions. To register an executable, use the backend documentation and inspect it with the requested help flag when needed. To update an existing executable, read its definition and preserve its identity. Send the full v1 parameter tree entry and the current configuration digest.',
      ].join(' '),
    }
  )
  registerConfigurationTools(
    server,
    backend,
    'describe_service',
    documentationFile
  )

  if (documentationFile) {
    server.registerResource(
      'backend-documentation',
      documentationUri,
      {
        description: 'Documentation for the selected execution service',
        mimeType: 'text/markdown',
      },
      async (uri) => ({
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/markdown',
            text: await readFile(documentationFile, 'utf8'),
          },
        ],
      })
    )
  }

  const executableInput = identifier.describe(
    'Command name on the MCP host PATH, or an absolute local path'
  )
  server.registerTool(
    'discover_executables',
    {
      description:
        'Find local executable paths in PATH order without launching them.',
      inputSchema: z.object({ executable: executableInput }),
      annotations,
    },
    ({ executable }) =>
      tool(async () => ({ paths: await discoverExecutables(executable) }))
  )

  server.registerTool(
    'inspect_executable',
    {
      description:
        'Run a local executable with only the requested help flag. A name resolves to the first PATH match. Read stdout and stderr to construct the documented interface.',
      inputSchema: z.object({
        executable: executableInput,
        help_flag: z.enum(['-h', '--help']),
      }),
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    ({ executable, help_flag }) =>
      tool(() => inspectExecutable(executable, help_flag))
  )

  return server
}

export function registerConfigurationTools(
  server: McpServer,
  backend: Backend,
  describeName: string,
  documentationFile?: string
) {
  server.registerTool(
    describeName,
    {
      description:
        'Read backend capabilities and revisions. Request configuration_path to read an editable section such as ["Executables"] or ["Hosts"].',
      inputSchema: z.object({
        refresh: z
          .boolean()
          .default(false)
          .describe('Refresh the registry and digests before editing again'),
        configuration_path: sectionPath.optional(),
      }),
      annotations,
    },
    ({ refresh, configuration_path }) =>
      tool(async () => {
        const discovery = await backend.describe(refresh)
        const { header, digests, configuration } = discovery
        const {
          id,
          version,
          operations,
          features,
          type_matching,
          unavailable_targets,
        } = header
        return {
          id,
          version,
          operations,
          features,
          type_matching,
          unavailable_targets,
          ...digests,
          using_configuration_file: configuration !== undefined,
          ...(documentationFile && { backend_documentation: documentationUri }),
          ...(configuration_path !== undefined && {
            configuration: readConfiguration(discovery, configuration_path),
            ...(header.configuration_schema !== undefined && {
              configuration_schema: header.configuration_schema,
            }),
          }),
        }
      })
  )

  for (const action of ['register', 'update'] as const) {
    const replacing = action === 'update'
    const purpose = replacing
      ? 'Replace an existing executable configuration entry. Supply its full definition and preserve its registered identity.'
      : 'Persist a new entry in an existing backend configuration section.'
    server.registerTool(
      `${action}_executable`,
      {
        description: `${purpose} Use the selected backend's v1 parameter tree format and pass the digest from ${describeName}. This saves immediately and refreshes the registry. It does not place a node on the canvas or need a workflow proposal.`,
        inputSchema: z.object({
          section_path: sectionPath,
          entry: identifier.describe(
            replacing
              ? 'Existing key in that section'
              : 'New key to add to that section'
          ),
          definition: object.describe(
            'The full v1 parameter subtree for this executable in the format documented by the selected backend'
          ),
          configuration_digest: identifier,
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: replacing,
          idempotentHint: false,
          openWorldHint: true,
        },
      },
      ({ section_path, entry, definition, configuration_digest }) =>
        tool(async () => {
          const discovery = await backend.describe()
          if (!discovery.header.operations?.includes('configure'))
            fail(
              'unsupported_operation',
              'The selected service does not advertise configure'
            )
          if (configuration_digest !== discovery.digests.configuration_digest)
            fail(
              'stale_configuration',
              `Refresh the backend configuration before you ${action} an executable`
            )
          const configuration = writeConfigurationEntry(
            discovery,
            section_path,
            entry,
            definition,
            replacing
          )
          const reply = await backend.configure(discovery, configuration)
          if ('error' in reply) return reply
          let updated = reply.result as Registry
          let refreshError: string | undefined
          try {
            updated = (await backend.describe(true)).registry
          } catch (error) {
            refreshError =
              error instanceof Error ? error.message : String(error)
          }
          const { __backend, ...entries } = updated
          const types = Object.keys(entries)
            .filter((type) => !type.startsWith('__'))
            .sort()
          const previous = discovery.registry
          return {
            version: reply.version,
            operation: reply.operation,
            result: {
              configuration_applied: true,
              entry_path: [...section_path, entry],
              configuration_digest: __backend?.configuration_digest,
              registry_digest: __backend?.registry_digest,
              registry_refreshed: refreshError === undefined,
              ...(refreshError !== undefined && {
                refresh_error: refreshError,
              }),
              added_types: types.filter(
                (type) => !Object.hasOwn(previous, type)
              ),
              ...(replacing && {
                updated_types: types.filter(
                  (type) =>
                    Object.hasOwn(previous, type) &&
                    !isDeepStrictEqual(previous[type], entries[type])
                ),
                removed_types: Object.keys(previous)
                  .filter(
                    (type) =>
                      !type.startsWith('__') && !Object.hasOwn(entries, type)
                  )
                  .sort(),
              }),
              unavailable_targets: __backend?.unavailable_targets,
            },
          }
        })
    )
  }
}
