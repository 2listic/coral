import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { fail } from './backend.ts'
import { tool } from './tool.ts'
import type { Backend, Discovery, JsonObject, Registry } from './backend.ts'
import type { ExecutionResults } from '../../../src/lib/types/executionService.js'
import {
  configurationEditorFields,
  editConfiguration,
  readConfiguration,
  validateConfiguration,
  writeConfigurationEntry,
} from './configuration.ts'

const documentationUri = 'coral://backend/documentation'

// Use only the selected backend's published metadata. Never resolve a
// filename or fetch a URL supplied by an execution service.
function backendGuide({ header }: Discovery) {
  const schema = header.configuration_schema
  const lines = [
    '# ' + header.id,
    'Operations: ' + (header.operations ?? []).join(', '),
    'Features: ' + (header.features ?? []).join(', '),
  ]
  if (typeof schema === 'object' && schema) {
    if (typeof schema.title === 'string') lines.push('## ' + schema.title)
    if (typeof schema.description === 'string') lines.push(schema.description)
    if (schema.properties && typeof schema.properties === 'object') {
      for (const [name, field] of Object.entries(schema.properties)) {
        if (typeof field?.description === 'string')
          lines.push('**' + name + '** — ' + field.description)
      }
    }
  }
  return lines.join('\n\n')
}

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

export function registerConfigurationTools(
  server: McpServer,
  backend: Backend,
  desktopContext?: ReadConfigurationContext,
  documentationFile?: string
) {
  server.registerResource(
    'backend-documentation',
    documentationUri,
    {
      description: 'Guide to the current backend and its configuration',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'text/markdown',
          text: documentationFile
            ? await readFile(documentationFile, 'utf8')
            : backendGuide(await backend.describe(true)),
        },
      ],
    })
  )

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
  async function candidateDiscovery(digest: string) {
    const discovery = await backend.describe()
    if (digest !== discovery.digests.configuration_digest)
      fail(
        'stale_configuration',
        'The selected configuration changed. Discover nodes again.'
      )
    return discovery
  }

  server.registerTool(
    'discover_nodes',
    {
      description:
        'Find candidate nodes in a backend scope. Use search_nodes for registered types. Narrow a truncated list with query. The backend may contact hosts and load plugins.',
      inputSchema: z.object({
        query: z.string().max(512).optional(),
        scope: identifier.max(256).optional(),
        configuration_digest: z.string(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    (fields) =>
      tool(async () => {
        const discovery = await candidateDiscovery(fields.configuration_digest)
        const reply = await backend.call(discovery, 'discover_nodes', fields)
        if ('error' in reply) return reply
        const { scope, scopes, candidates } =
          reply.result as ExecutionResults['discover_nodes']
        if (
          !scopes.includes(scope) ||
          (fields.scope !== undefined && scope !== fields.scope) ||
          new Set(candidates.map(({ id }) => id)).size !== candidates.length
        )
          fail(
            'invalid_backend_response',
            'The backend returned an inconsistent scope or duplicate candidate IDs'
          )
        return reply.result
      })
  )
  server.registerTool(
    'inspect_discovered_nodes',
    {
      description:
        'Prepare an editable configuration draft for candidate IDs from discover_nodes. Review the changes before calling apply_backend_configuration. This tool never saves. The backend may contact hosts and load plugins.',
      inputSchema: z.object({
        scope: identifier.max(256),
        candidate_ids: z.array(identifier.max(1024)).min(1).max(32),
        configuration_digest: z.string(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    (fields) =>
      tool(async () => {
        const discovery = await candidateDiscovery(fields.configuration_digest)
        const context = await configurationContext(discovery)
        const reply = await backend.call(
          discovery,
          'inspect_discovered_nodes',
          fields
        )
        if ('error' in reply) return reply
        if (context.configuration_revision !== undefined)
          await configurationContext(discovery, context.configuration_revision)
        validateConfiguration(
          discovery,
          reply.result.configuration as JsonObject
        )
        return {
          ...reply.result,
          configuration_digest: fields.configuration_digest,
          ...context,
        }
      })
  )
  server.registerTool(
    'describe_backend_configuration',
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
          backend_documentation: documentationUri,
          ...(await configurationContext(discovery)),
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

  for (const action of ['add', 'replace'] as const) {
    const replacing = action === 'replace'
    const purpose = replacing
      ? 'Replace an existing configuration entry. Supply its full definition and preserve its registered identity.'
      : 'Add a new entry to an existing backend configuration section.'
    server.registerTool(
      `${action}_configuration_entry`,
      {
        description: `${purpose} Pass the configuration digest and any desktop revision from describe_backend_configuration. This updates the active configuration and refreshes the registry. A result with save_required means the active workflow must be saved.`,
        inputSchema: z.object({
          section_path: sectionPath,
          entry: identifier.describe(
            replacing
              ? 'Existing key in that section'
              : 'New key to add to that section'
          ),
          definition: object.describe(
            'The full v1 parameter subtree for this entry in the format documented by the selected backend'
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
              `Refresh the backend configuration before you ${action} an entry`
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
