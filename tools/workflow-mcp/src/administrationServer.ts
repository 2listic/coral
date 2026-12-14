import { readFile } from 'node:fs/promises'
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { fail } from './backend.ts'
import { tool } from './tool.ts'
import type { Backend, Registry } from './backend.ts'
import { addConfigurationEntry, readConfiguration } from './configuration.ts'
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
      instructions:
        'Use describe_service for backend capabilities and revisions. To register an executable, use the backend documentation, inspect it with the requested help flag, and send a v1 parameter tree entry with the current configuration digest.',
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
          }),
        }
      })
  )

  server.registerTool(
    'register_executable',
    {
      description: `Persist a new entry in an existing backend configuration section using configure, then discover the updated registry. Use the selected backend's v1 parameter tree format and pass the digest from ${describeName}.`,
      inputSchema: z.object({
        section_path: sectionPath,
        entry: identifier.describe('New key to add to that section'),
        definition: object.describe(
          'The v1 parameter subtree for this executable in the format documented by the selected backend'
        ),
        configuration_digest: identifier,
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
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
            'Refresh the backend configuration before registering an executable'
          )
        const configuration = addConfigurationEntry(
          discovery,
          section_path,
          entry,
          definition
        )
        const reply = await backend.configure(discovery, configuration)
        if ('error' in reply) return reply
        let updated = reply.result as Registry
        let refreshError: string | undefined
        try {
          updated = (await backend.describe(true)).registry
        } catch (error) {
          refreshError = error instanceof Error ? error.message : String(error)
        }
        const { __backend, ...entries } = updated
        return {
          version: reply.version,
          operation: reply.operation,
          result: {
            entry_path: [...section_path, entry],
            configuration_digest: __backend?.configuration_digest,
            registry_digest: __backend?.registry_digest,
            registry_refreshed: refreshError === undefined,
            ...(refreshError && { refresh_error: refreshError }),
            added_types: Object.keys(entries)
              .filter(
                (type) =>
                  !type.startsWith('__') &&
                  !Object.hasOwn(discovery.registry, type)
              )
              .sort(),
            unavailable_targets: __backend?.unavailable_targets,
          },
        }
      })
  )
}
