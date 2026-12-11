import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import * as z from 'zod/v4'
import { saveWorkflow } from '../../../protocol/workflow.mjs'
import type { SavedWorkflow } from '../../../src/lib/types/executionService.js'
import {
  Backend,
  DiagnosticError,
  checkWorkflow,
  definitionFor,
  fail,
  registryAt,
} from './backend.ts'
import type { JsonObject, Registry } from './backend.ts'
import { addConfigurationEntry, readConfiguration } from './configuration.ts'
import { discoverExecutables, inspectExecutable } from './executables.ts'

const { values } = parseArgs({
  options: {
    backend: { type: 'string' },
    'backend-arg': { type: 'string', multiple: true },
    configuration: { type: 'string' },
    'backend-docs': { type: 'string' },
  },
})
if (!values.backend)
  throw new Error(
    'Usage: server.ts --backend PROGRAM [--backend-arg ARG] [--configuration FILE] [--backend-docs FILE]'
  )
const backend = new Backend(
  values.backend,
  values['backend-arg'] ?? [],
  values.configuration
)

function response(data: JsonObject, isError = false) {
  return {
    structuredContent: data,
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
    ...(isError && { isError }),
  }
}

async function tool(call: () => JsonObject | Promise<JsonObject>) {
  try {
    return response(await call())
  } catch (error) {
    if (error instanceof DiagnosticError)
      return response({ error: error.diagnostic }, true)
    throw error
  }
}

const documentationFile =
  values['backend-docs'] && resolve(values['backend-docs'])
const documentationUri = 'dealiix://backend/documentation'
const object = z.record(z.string(), z.unknown())
const documentInput = object.describe(
  'The entire saved workflow v1 JSON document'
)
const identifier = z.string().min(1)
const sectionPath = z
  .array(identifier)
  .describe(
    'Exact configuration keys from the root to a section. Use [] for the root.'
  )
const scopeInput = z
  .array(identifier)
  .default([])
  .describe('Delegated stage type IDs from the root to the desired registry')
const endpoint = z.object({
  node: identifier.describe(
    'Stable node ID, or its graph key when the node has no ID'
  ),
  port: identifier.describe('Public port ID in the corresponding direction'),
})
const annotations = { readOnlyHint: true, openWorldHint: false }

function unusedKey(entries: Record<string, unknown>) {
  let index = 0
  while (Object.hasOwn(entries, String(index))) index++
  return String(index)
}

function nodeIds(nodes: Record<string, unknown>) {
  return new Set(
    Object.entries(nodes).map(
      ([key, node]) => (node as { id?: string }).id ?? key
    )
  )
}

await serveStdio(() => {
  const server = new McpServer(
    { name: 'dealiix-workflow', version: '0.1.0' },
    {
      instructions:
        'Use describe_service for backend capabilities and revisions. To register an executable, use the backend documentation, inspect it with the requested help flag, and send a v1 parameter tree entry with the current configuration digest. Keep the workflow JSON returned by edits and use named port IDs from describe_node.',
    }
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

  server.registerTool(
    'describe_service',
    {
      description:
        'Read service identity, capabilities, and revisions. Request configuration_path to read a section of the editable parameter tree.',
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

  server.registerTool(
    'register_executable',
    {
      description:
        'Persist a new entry in an existing backend configuration section using configure. Use the backend documentation and executable help to construct the entry in v1 parameter tree form. Pass the digest from describe_service.',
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
        const { __backend, ...entries } = reply.result as Registry
        return {
          version: reply.version,
          operation: reply.operation,
          result: {
            entry_path: [...section_path, entry],
            configuration_digest: __backend?.configuration_digest,
            registry_digest: __backend?.registry_digest,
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

  server.registerTool(
    'search_nodes',
    {
      description:
        'Find visible registered nodes by type ID, display name, class, method, or description within one registry.',
      inputSchema: z.object({
        query: z.string().default(''),
        scope: scopeInput,
        offset: z.number().int().min(0).default(0),
        limit: z.number().int().min(1).max(100).default(20),
      }),
      annotations,
    },
    ({ query, scope, offset, limit }) =>
      tool(async () => {
        const { registry } = await backend.describe()
        const active = registryAt(registry, scope)
        const needle = query.trim().toLowerCase()
        const matches = Object.keys(active)
          .filter((key) => !key.startsWith('__'))
          .sort()
          .flatMap((key) => {
            const item = definitionFor(active, key)
            const {
              display_name,
              node_type,
              class_name,
              method_name,
              description,
            } = item
            const matchesQuery = [
              key,
              display_name,
              class_name,
              method_name,
              description,
            ].some(
              (field) =>
                typeof field === 'string' &&
                field.toLowerCase().includes(needle)
            )
            if (item.hidden || !matchesQuery) return []
            return [
              {
                type: key,
                display_name,
                node_type,
                delegated:
                  typeof item.value === 'object' && !!item.value.registry,
              },
            ]
          })
        const next = offset + limit
        return {
          scope,
          nodes: matches.slice(offset, next),
          next_offset: next < matches.length ? next : null,
        }
      })
  )

  const nodeInput = z.object({ type: identifier, scope: scopeInput })
  server.registerTool(
    'describe_node',
    {
      description:
        'Read a registered definition including named typed ports, parameter template, parameter resource and instance port capabilities.',
      inputSchema: nodeInput,
      annotations,
    },
    ({ type, scope }) =>
      tool(async () => {
        const { registry } = await backend.describe()
        const { value, ...definition } = definitionFor(
          registryAt(registry, scope),
          type
        )
        if (typeof value === 'object' && value.registry) {
          return {
            definition,
            child_scope: [...scope, type],
            child_backend: value.registry.__backend,
          }
        }
        return {
          definition: {
            ...definition,
            ...(value === undefined ? {} : { value }),
          },
        }
      })
  )

  server.registerTool(
    'read_node_parameters',
    {
      description:
        'Read the backend-owned parameter resource declared by a registered node.',
      inputSchema: nodeInput,
      annotations: { ...annotations, openWorldHint: true },
    },
    ({ type, scope }) =>
      tool(async () => {
        const discovery = await backend.describe()
        const { parameter_resource } = definitionFor(
          registryAt(discovery.registry, scope),
          type
        )
        if (!parameter_resource)
          fail(
            'no_parameter_resource',
            `${type} has no declared parameter resource`
          )
        const reply = await backend.call(discovery, 'read_parameters', {
          configuration_digest: discovery.digests.configuration_digest,
          ...parameter_resource,
        })
        if ('error' in reply) throw new DiagnosticError(reply.error)
        return reply.result
      })
  )

  server.registerTool(
    'add_workflow_node',
    {
      description:
        'Add a registered node at the root of a saved workflow. Omit document to start a new workflow. Returns the new JSON document.',
      inputSchema: z.object({
        document: documentInput.optional(),
        type: identifier,
        id: identifier,
        settings: object
          .optional()
          .describe(
            'Optional canonical instance fields such as name, configuration, value, choices, and file_inputs'
          ),
      }),
      annotations,
    },
    ({ document, type, id, settings }) =>
      tool(async () => {
        if (document !== undefined) checkWorkflow(document)
        const { registry, header } = await backend.describe()
        const definition = definitionFor(registry, type)
        if (definition.node_type === 'network')
          fail(
            'unsupported_node',
            'Add registered leaves here. Supply an existing document to connect a delegated stage.'
          )
        const entry = saveWorkflow(
          {
            version: 1,
            workflow: { nodes: { '0': { type, stable_id: id } }, edges: {} },
          },
          { __backend: header, [type]: definition }
        )
        const workflow = (document ?? entry) as SavedWorkflow
        const graph = document ? workflow.workflow : { nodes: {}, edges: {} }
        if (nodeIds(graph.nodes).has(id))
          fail('duplicate_node', `Node ID ${id} already exists`)
        const recorded = workflow.registries[workflow.registry] as
          | JsonObject
          | undefined
        if (!recorded || !Object.hasOwn(workflow.registries, workflow.registry))
          fail(
            'invalid_workflow',
            'The document is missing its root registry scope'
          )
        const signature = (entry.registries[entry.registry] as JsonObject)[type]
        const existing = Object.hasOwn(recorded, type)
          ? (recorded[type] as JsonObject)
          : {}
        const current = signature as JsonObject
        // Keep saved ports for existing instances. New IDs can come from the live definition.
        const merged = {
          ...current,
          ...existing,
          inputs: {
            ...(current.inputs as JsonObject),
            ...(existing.inputs as JsonObject),
          },
          outputs: {
            ...(current.outputs as JsonObject),
            ...(existing.outputs as JsonObject),
          },
        }
        const node: JsonObject = {
          ...(entry.workflow.nodes['0'] as JsonObject),
          ...settings,
          kind: 'registered',
          type,
          id,
        }
        // A literal's explicit value must take precedence over the editor's default configuration.
        if (
          definition.scalar &&
          settings &&
          Object.hasOwn(settings, 'value') &&
          !Object.hasOwn(settings, 'configuration')
        )
          delete node.configuration
        return {
          document: checkWorkflow({
            ...workflow,
            registries: {
              ...workflow.registries,
              [workflow.registry]: { ...recorded, [type]: merged },
            },
            workflow: {
              ...graph,
              nodes: { ...graph.nodes, [unusedKey(graph.nodes)]: node },
            },
          }),
        }
      })
  )

  server.registerTool(
    'connect_workflow_ports',
    {
      description:
        'Add a root-level edge from a named output to a named input. Call validate_workflow to check the edited graph against the service.',
      inputSchema: z.object({
        document: documentInput,
        source: endpoint,
        target: endpoint,
      }),
      annotations,
    },
    ({ document, source, target }) =>
      tool(() => {
        const { workflow } = checkWorkflow(document) as SavedWorkflow
        const ids = nodeIds(workflow.nodes)
        for (const id of [source.node, target.node]) {
          if (!ids.has(id)) fail('unknown_node', `The graph has no node ${id}`)
        }
        const edges = {
          ...workflow.edges,
          [unusedKey(workflow.edges)]: { source, target },
        }
        return {
          document: checkWorkflow({
            ...document,
            workflow: { ...workflow, edges },
          }),
        }
      })
  )

  server.registerTool(
    'validate_workflow',
    {
      description:
        'Preflight a saved workflow v1 with the selected service. Returns its validation result or diagnostic including node_path when supplied.',
      inputSchema: z.object({ document: documentInput }),
      annotations: { ...annotations, openWorldHint: true },
    },
    ({ document }) =>
      tool(async () => {
        checkWorkflow(document)
        const discovery = await backend.describe()
        return backend.call(discovery, 'validate', {
          network: document,
          ...discovery.digests,
        })
      })
  )

  return server
})
