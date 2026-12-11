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
import type { JsonObject } from './backend.ts'

const { values } = parseArgs({
  options: {
    backend: { type: 'string' },
    'backend-arg': { type: 'string', multiple: true },
    configuration: { type: 'string' },
  },
})
if (!values.backend)
  throw new Error(
    'Usage: server.ts --backend PROGRAM [--backend-arg ARG] [--configuration FILE]'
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

const object = z.record(z.string(), z.unknown())
const documentInput = object.describe(
  'The entire saved workflow v1 JSON document'
)
const identifier = z.string().min(1)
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
        'Use describe_service and search_nodes to discover the selected backend. Keep the saved workflow JSON returned by each edit. Use validate_workflow for backend diagnostics. Use named port IDs from describe_node.',
    }
  )

  server.registerTool(
    'describe_service',
    {
      description:
        'Read the selected service identity, advertised operations and features, revisions and unavailable targets.',
      inputSchema: z.object({
        refresh: z
          .boolean()
          .default(false)
          .describe('Refresh the registry and digests before editing again'),
      }),
      annotations,
    },
    ({ refresh }) =>
      tool(async () => {
        const { header, digests, configuration } =
          await backend.describe(refresh)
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
