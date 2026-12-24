import { actionCatalogUri } from '../../../protocol/actionCatalog.ts'
import { registerActionCatalog } from './actionCatalog.ts'
import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { fail } from './backend.ts'
import { tool } from './tool.ts'
import type { Backend, Discovery, JsonObject, Registry } from './backend.ts'
import {
  configurationEditorFields,
  editConfiguration,
  readConfiguration,
  validateConfiguration,
  writeConfigurationEntry,
} from './configuration.ts'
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
type ConfigurationContext = {
  destination: 'active_workflow' | 'backend_profile'
  save_required: boolean
  using_configuration_file: boolean
  configuration_revision?: string
}
type ReadConfigurationContext = () => Promise<unknown>
const configurationRevision = identifier
  .optional()
  .describe(
    'Use the configuration_revision returned by the desktop configuration read.'
  )
const entryPath = z.array(identifier).min(1)
const entryEdit = z.discriminatedUnion('action', [
  z.object({
    action: z.enum(['add', 'replace']),
    path: entryPath,
    entry: object,
  }),
  z.object({ action: z.literal('remove'), path: entryPath }),
  z.object({ action: z.literal('rename'), path: entryPath, name: identifier }),
  z.object({
    action: z.literal('set_value'),
    path: entryPath,
    value: z.string(),
  }),
])

export function createAdministrationServer(
  backend: Backend,
  documentationFile?: string,
  desktopContext?: ReadConfigurationContext,
  desktop?: (request: JsonObject) => Promise<unknown>,
  registerExtraTools?: (server: McpServer, backend: Backend) => string[]
) {
  const server = new McpServer(
    { name: 'dealiix-orchestrator-admin', version: '0.1.0' },
    {
      instructions: [
        'Use the simplest solution that satisfies the request. Check the registry and backend configuration for an equivalent entry. Reuse existing executables, scripts, and node types when they can do the job. Prefer direct arguments and declared ports to wrapper scripts and intermediary files.',
        `Read current action availability and prerequisites at ${actionCatalogUri}.`,
        'Use describe_service for backend capabilities and revisions. To register an executable, use the backend documentation and inspect it with the requested help flag when needed. To update an existing executable, read its definition and preserve its identity. Send the full v1 parameter tree entry and the current configuration digest.',
      ].join(' '),
    }
  )
  registerConfigurationTools(
    server,
    backend,
    'describe_service',
    documentationFile,
    desktopContext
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

  registerActionCatalog(
    server,
    backend,
    desktop,
    'administration',
    registerExtraTools?.(server, backend)
  )
  return server
}

export function registerConfigurationTools(
  server: McpServer,
  backend: Backend,
  describeName: string,
  documentationFile?: string,
  desktopContext?: ReadConfigurationContext
) {
  const writeRevision = desktopContext
    ? configurationRevision.unwrap()
    : configurationRevision
  async function configurationContext(
    discovery: Discovery,
    expectedRevision?: string
  ): Promise<ConfigurationContext> {
    if (!desktopContext || !discovery.header.operations?.includes('configure'))
      return {
        destination: 'backend_profile',
        save_required: false,
        using_configuration_file: discovery.configuration !== undefined,
      }
    const {
      backend: id,
      configuration_digest,
      ...context
    } = (await desktopContext()) as ConfigurationContext & {
      backend: string
      configuration_digest: string
    }
    if (
      id !== discovery.header.id ||
      configuration_digest !== discovery.digests.configuration_digest ||
      (expectedRevision !== undefined &&
        expectedRevision !== context.configuration_revision)
    )
      fail(
        'stale_configuration',
        'The desktop workflow or backend settings changed. Read the configuration again.'
      )
    return context
  }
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
        candidate_configuration: object
          .optional()
          .describe(
            'Read section fields and choices from an unsaved configuration draft'
          ),
      }),
      annotations,
    },
    ({ refresh, configuration_path, candidate_configuration }) =>
      tool(async () => {
        const discovery = await backend.describe(refresh)
        const { header, digests } = discovery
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
          ...(await configurationContext(discovery)),
          ...(documentationFile && { backend_documentation: documentationUri }),
          ...(configuration_path !== undefined && {
            configuration: readConfiguration(
              discovery,
              configuration_path,
              candidate_configuration
            ),
            entries: configurationEditorFields(
              discovery,
              configuration_path,
              candidate_configuration
            ),
            ...(header.configuration_schema !== undefined && {
              configuration_schema: header.configuration_schema,
            }),
          }),
        }
      })
  )

  server.registerTool(
    'preview_backend_configuration',
    {
      description:
        'Preview a batch of edits to individual backend configuration entries. Validate the final configuration with the same schema as the desktop settings editor.',
      inputSchema: z.object({
        edits: z.array(entryEdit).min(1).max(100),
        configuration_digest: identifier,
        configuration_revision: configurationRevision,
      }),
      annotations,
    },
    ({ edits, configuration_digest, configuration_revision }) =>
      tool(async () => {
        const discovery = await backend.describe()
        if (configuration_digest !== discovery.digests.configuration_digest)
          fail(
            'stale_configuration',
            'Reload the backend configuration before preparing changes'
          )
        return {
          valid: true,
          configuration_digest,
          ...(await configurationContext(discovery, configuration_revision)),
          configuration: editConfiguration(discovery, edits),
        }
      })
  )

  server.registerTool(
    'check_backend_configuration',
    {
      description:
        'Check a proposed configuration locally using the settings editor schema. Set validate_only to true to also request backend diagnostics without saving. Requires configure_validation in describe_service features.',
      inputSchema: z.object({
        configuration: object,
        validate_only: z.boolean().default(false),
        configuration_digest: identifier.optional(),
        configuration_revision: configurationRevision,
      }),
      annotations,
    },
    ({
      configuration,
      validate_only,
      configuration_digest,
      configuration_revision,
    }) =>
      tool(async () => {
        const discovery = await backend.describe()
        readConfiguration(discovery, [])
        validateConfiguration(discovery, configuration)
        const digest = discovery.digests.configuration_digest
        if (
          configuration_digest !== undefined &&
          configuration_digest !== digest
        )
          fail(
            'stale_configuration',
            'Reload the backend configuration before checking changes'
          )
        if (!validate_only) return { valid: true, configuration_digest: digest }
        const { configuration_revision: revision } = await configurationContext(
          discovery,
          configuration_revision
        )
        const reply = await backend.call(
          discovery,
          'configure',
          { configuration, configuration_digest: digest, validate_only: true },
          revision
        )
        return 'error' in reply
          ? reply
          : { ...reply.result, configuration_digest: digest }
      })
  )
  server.registerTool(
    'apply_backend_configuration',
    {
      description:
        'Apply the complete v1 settings tree for an advertised configurable backend. Use the digest from the configuration read. Save the active workflow to keep workflow-scoped settings.',
      inputSchema: z.object({
        configuration: object,
        configuration_digest: identifier,
        configuration_revision: writeRevision,
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: true,
      },
    },
    ({ configuration, configuration_digest, configuration_revision }) =>
      tool(async () => {
        const discovery = await backend.describe()
        readConfiguration(discovery, [])
        if (configuration_digest !== discovery.digests.configuration_digest)
          fail(
            'stale_configuration',
            'Reload the backend configuration before applying changes'
          )
        validateConfiguration(discovery, configuration)
        const { configuration_revision: revision, ...destination } =
          await configurationContext(discovery, configuration_revision)
        const reply = await backend.configure(
          discovery,
          configuration,
          revision
        )
        return 'error' in reply ? reply : { ...reply, ...destination }
      })
  )

  for (const action of ['register', 'update'] as const) {
    const replacing = action === 'update'
    const purpose = replacing
      ? 'Replace an existing executable configuration entry. Supply its full definition and preserve its registered identity.'
      : 'Add a new entry to an existing backend configuration section.'
    server.registerTool(
      `${action}_executable`,
      {
        description: `${purpose} Pass the configuration digest and any desktop revision from ${describeName}. This updates the active configuration and refreshes the registry. A result with save_required means the active workflow must be saved.`,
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
          configuration_revision: writeRevision,
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: replacing,
          idempotentHint: false,
          openWorldHint: true,
        },
      },
      ({
        section_path,
        entry,
        definition,
        configuration_digest,
        configuration_revision,
      }) =>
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
          validateConfiguration(discovery, configuration)
          const { configuration_revision: revision, ...destination } =
            await configurationContext(discovery, configuration_revision)
          const reply = await backend.configure(
            discovery,
            configuration,
            revision
          )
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
              ...destination,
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
