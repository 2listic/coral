import { parseArgs } from 'node:util'
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import * as z from 'zod/v4'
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
import { tool } from './tool.ts'
import { desktopRequest } from './desktop.ts'
import { addNode, graphAt, locateNode, unusedKey } from './graph.ts'

const { values } = parseArgs({
  options: {
    backend: { type: 'string' },
    'backend-arg': { type: 'string', multiple: true },
    configuration: { type: 'string' },
    'desktop-socket': { type: 'string' },
  },
})
const socket = values['desktop-socket']
if (
  Boolean(socket) === Boolean(values.backend) ||
  (socket && (values.configuration || values['backend-arg']))
)
  throw new Error(
    'Use --desktop-socket PATH or --backend PROGRAM [--backend-arg ARG] [--configuration FILE]'
  )
const backend = new Backend(
  values.backend ?? '',
  values['backend-arg'] ?? [],
  values.configuration,
  socket
    ? (request) => desktopRequest(socket, { action: 'exchange', request })
    : undefined
)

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

await serveStdio(() => {
  const server = new McpServer(
    { name: 'dealiix-workflow', version: '0.1.0' },
    {
      instructions:
        'Use describe_service for backend capabilities. Inspect registered nodes and named ports before editing a workflow. In desktop mode, read the active workflow and apply the edited document with the revision you read.',
    }
  )

  server.registerTool(
    'describe_service',
    {
      description:
        'Read the selected service identity, operations, features and workflow digests.',
      inputSchema: z.object({ refresh: z.boolean().default(false) }),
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
          ...(!socket && {
            using_configuration_file: configuration !== undefined,
          }),
          mode: socket ? 'desktop' : 'standalone',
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

  const graphPath = z
    .array(identifier)
    .default([])
    .describe('Workflow instance IDs from the root to the graph being edited')
  const position = z.object({ x: z.number(), y: z.number() })
  const edit = { document: documentInput, path: graphPath }

  server.registerTool(
    'add_workflow_node',
    {
      description:
        'Add a registered node or a delegated stage with an empty child graph. Omit document to start a workflow.',
      inputSchema: z.object({
        ...edit,
        document: documentInput.optional(),
        type: identifier,
        id: identifier,
        settings: object
          .optional()
          .describe(
            'Canonical instance fields such as name, position, configuration, value and file_outputs'
          ),
      }),
      annotations,
    },
    ({ document, path, type, id, settings }) =>
      tool(async () => ({
        document: addNode(
          await backend.describe(),
          document,
          path,
          type,
          id,
          settings
        ),
      }))
  )

  server.registerTool(
    'connect_workflow_ports',
    {
      description:
        'Connect one named output to one named input in the selected graph. Validate the edited document with the execution service.',
      inputSchema: z.object({ ...edit, source: endpoint, target: endpoint }),
      annotations,
    },
    ({ document, path, source, target }) =>
      tool(() => {
        const updated = structuredClone(
          checkWorkflow(document)
        ) as SavedWorkflow
        const { graph } = graphAt(updated, path)
        locateNode(graph, source.node)
        locateNode(graph, target.node)
        graph.edges[unusedKey(graph.edges)] = { source, target }
        return { document: checkWorkflow(updated) }
      })
  )

  server.registerTool(
    'disconnect_workflow_ports',
    {
      description:
        'Remove the edge with the given key from the selected graph.',
      inputSchema: z.object({ ...edit, edge: identifier }),
      annotations,
    },
    ({ document, path, edge }) =>
      tool(() => {
        const updated = structuredClone(
          checkWorkflow(document)
        ) as SavedWorkflow
        const { graph } = graphAt(updated, path)
        if (!Object.hasOwn(graph.edges, edge))
          fail('unknown_edge', 'The selected graph has no such edge')
        delete graph.edges[edge]
        return { document: checkWorkflow(updated) }
      })
  )

  server.registerTool(
    'add_workflow_group',
    {
      description:
        'Create a transparent group with an empty child graph in the selected workflow.',
      inputSchema: z.object({
        ...edit,
        id: identifier,
        name: identifier.optional(),
        position: position.optional(),
      }),
      annotations,
    },
    ({ document, path, id, name, position }) =>
      tool(() => {
        const updated = structuredClone(
          checkWorkflow(document)
        ) as SavedWorkflow
        const { graph } = graphAt(updated, path)
        graph.nodes[unusedKey(graph.nodes)] = {
          kind: 'group',
          id,
          name,
          position,
          inputs: {},
          outputs: {},
          workflow: { nodes: {}, edges: {} },
        }
        if (
          Object.entries(graph.nodes).filter(
            ([key, node]) => (node.id ?? key) === id
          ).length !== 1
        )
          fail('duplicate_node', `Node ID ${id} already exists`)
        return { document: checkWorkflow(updated) }
      })
  )

  server.registerTool(
    'set_group_ports',
    {
      description:
        'Set the named input and output bindings of a transparent group. Each endpoint identifies a direct child and its port.',
      inputSchema: z.object({
        ...edit,
        id: identifier,
        inputs: z.record(identifier, endpoint),
        outputs: z.record(identifier, endpoint),
      }),
      annotations,
    },
    ({ document, path, id, inputs, outputs }) =>
      tool(() => {
        const updated = structuredClone(
          checkWorkflow(document)
        ) as SavedWorkflow
        const group = locateNode(graphAt(updated, path).graph, id)
        if (group.kind !== 'group' || !group.workflow)
          fail('unsupported_node', 'Select a transparent group')
        for (const binding of [
          ...Object.values(inputs),
          ...Object.values(outputs),
        ])
          locateNode(group.workflow, binding.node)
        Object.assign(group, { inputs, outputs })
        return { document: checkWorkflow(updated) }
      })
  )

  server.registerTool(
    'move_workflow_node',
    {
      description:
        'Set the canvas coordinates of a node in the selected graph.',
      inputSchema: z.object({ ...edit, id: identifier, position }),
      annotations,
    },
    ({ document, path, id, position }) =>
      tool(() => {
        const updated = structuredClone(
          checkWorkflow(document)
        ) as SavedWorkflow
        locateNode(graphAt(updated, path).graph, id).position = position
        return { document: checkWorkflow(updated) }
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

  server.registerTool(
    'submit_workflow',
    {
      description:
        'Submit a saved workflow. Reuse the same request_key for retries. Supply accept_partial only with the token from validation after the user consents.',
      inputSchema: z.object({
        document: documentInput,
        request_key: identifier.max(200),
        accept_partial: identifier.optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    ({ document, request_key, accept_partial }) =>
      tool(async () => {
        checkWorkflow(document)
        const discovery = await backend.describe()
        return backend.call(discovery, 'submit', {
          network: document,
          ...discovery.digests,
          request_key,
          ...(accept_partial && { accept_partial }),
        })
      })
  )

  server.registerTool(
    'inspect_workflow_run',
    {
      description:
        'Read status, logs or outputs for a run ID. The backend must advertise the selected operation.',
      inputSchema: z.object({
        run_id: identifier,
        operation: z.enum(['status', 'logs', 'outputs']).default('status'),
      }),
      annotations: { ...annotations, openWorldHint: true },
    },
    ({ run_id, operation }) =>
      tool(async () =>
        backend.call(await backend.describe(), operation, { run_id })
      )
  )

  server.registerTool(
    'control_workflow_run',
    {
      description:
        'Cancel, pause, resume or replay a run when the selected service advertises the operation.',
      inputSchema: z.object({
        run_id: identifier,
        operation: z.enum(['cancel', 'pause', 'resume', 'replay']),
      }),
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    ({ run_id, operation }) =>
      tool(async () =>
        backend.call(await backend.describe(), operation, { run_id })
      )
  )

  if (socket) {
    server.registerTool(
      'get_active_workflow',
      {
        description:
          'Read the canonical document and revision of the desktop canvas.',
        inputSchema: z.object({}),
        annotations,
      },
      () =>
        tool(
          async () =>
            (await desktopRequest(socket, { action: 'snapshot' })) as JsonObject
        )
    )

    server.registerTool(
      'apply_active_workflow',
      {
        description:
          'Apply an edited canonical document to the open desktop workflow if its revision still matches.',
        inputSchema: z.object({
          document: documentInput,
          revision: identifier,
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      ({ document, revision }) =>
        tool(
          async () =>
            (await desktopRequest(socket, {
              action: 'apply',
              document: checkWorkflow(document),
              revision,
            })) as JsonObject
        )
    )
  }

  return server
})
