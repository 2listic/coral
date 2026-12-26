import { runControls, runQueries } from '../../../protocol/serviceActions.ts'
import { registerConfigurationTools } from './configurationTools.ts'
import { registerWorkflowSource } from './workflowSource.ts'
import { actionCatalogUri } from '../../../protocol/actionCatalog.ts'
import { registerActionCatalog } from './actionCatalog.ts'
import {
  instanceConfigurationEdits,
  parameterExposureEdit,
} from '../../../protocol/instanceConfigurationSchema.ts'
import {
  asLinkedDocument,
  hasWorkflowLinks,
} from '../../../protocol/linkedWorkflows.ts'
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import type { SavedWorkflow } from '../../../src/lib/types/executionService.js'
import {
  DiagnosticError,
  checkWorkflow,
  definitionFor,
  fail,
  registryAt,
} from './backend.ts'
import type { Backend, JsonObject } from './backend.ts'
import { tool } from './tool.ts'
import { registerArtifactPreview } from './artifactPreview.ts'
import { filterRunNodes } from './runObservation.ts'
import { checkGraph, registerGraphEditing } from './graphEditing.ts'
import { registerDashboardTools } from './dashboard.ts'
import {
  registerServiceOperations,
  serviceOperations,
} from './serviceOperations.ts'
import { registerSavedWorkflowTools } from './savedWorkflows.ts'
import {
  addNode,
  appendWorkflowNode,
  graphAt,
  locateNode,
  unusedKey,
} from './graph.ts'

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

export function createWorkflowServer(
  backend: Backend,
  desktop?: (request: JsonObject) => Promise<unknown>,
  documentationFile?: string
) {
  const server = new McpServer(
    { name: 'coral-workflow', version: '0.1.0' },
    {
      instructions: [
        'Use the simplest solution that satisfies the request. Look for an equivalent node on the canvas or in the registry before adding one. Use search_nodes for registered nodes. Use discover_nodes and inspect_discovered_nodes for candidates when advertised. Review configuration drafts before applying them.',
        `Use describe_service for backend capabilities and revisions. Read current action availability and prerequisites at ${actionCatalogUri}. Inspect registered nodes and named ports before editing a workflow. In desktop mode, read the active workflow and apply the edited document with the revision you read.`,
      ].join(' '),
    }
  )

  async function prepareWorkflow(document: JsonObject) {
    const checked = asLinkedDocument(checkWorkflow(document) as SavedWorkflow)
    if (!hasWorkflowLinks(checked.workflow)) return checked
    if (!desktop)
      fail(
        'unresolved_workflow_link',
        'Open the linked workflow in the desktop or pass its prepared execution document.'
      )
    return checkWorkflow(
      await desktop({ action: 'prepare_workflow', document: checked })
    )
  }

  async function preflightWorkflow(document: JsonObject) {
    const network = await prepareWorkflow(document)
    const discovery = await backend.describe()
    return backend.call(discovery, 'validate', {
      network,
      ...discovery.digests,
    })
  }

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
          service_operations: serviceOperations.filter((operation) =>
            operations?.includes(operation)
          ),
          ...digests,
          ...(!desktop && {
            using_configuration_file: configuration !== undefined,
          }),
          mode: desktop ? 'desktop' : 'standalone',
        }
      })
  )

  server.registerTool(
    'search_nodes',
    {
      description:
        'Find visible registered nodes by type ID, name, class, method, description, operation, category, overload group or variant within one registry.',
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
              operation,
              palette_section,
              overload_group,
              variant_name,
            } = item
            const matchesQuery = [
              key,
              display_name,
              class_name,
              method_name,
              description,
              operation,
              palette_section,
              overload_group,
              variant_name,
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
                palette_section,
                overload_group,
                variant_name,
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
        'Add a registered node or a delegated stage with an empty child graph at the nearest free canvas position. Omit document to start a workflow.',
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
        'Connect one named output to one named input in the selected graph. Check the endpoints against the workflow codec. Use validate_workflow for backend preflight.',
      inputSchema: z.object({ ...edit, source: endpoint, target: endpoint }),
      annotations,
    },
    ({ document, path, source, target }) =>
      tool(async () => {
        const updated = structuredClone(
          checkWorkflow(document)
        ) as SavedWorkflow
        const { graph } = graphAt(updated, path)
        locateNode(graph, source.node)
        locateNode(graph, target.node)
        graph.edges[unusedKey(graph.edges)] = { source, target }
        const { registry } = await backend.describe()
        return { document: checkGraph(checkWorkflow(updated), registry) }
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
        'Create a transparent group with an empty child graph at the nearest free canvas position.',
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
        const { graph, scope } = graphAt(updated, path)
        appendWorkflowNode(graph, updated.registries[scope] as JsonObject, {
          kind: 'group',
          id,
          name,
          position,
          inputs: {},
          outputs: {},
          workflow: { nodes: {}, edges: {} },
        })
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
    ({ document }) => tool(() => preflightWorkflow(document))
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
        const network = await prepareWorkflow(document)
        const discovery = await backend.describe()
        return backend.call(discovery, 'submit', {
          network,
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
        'Read status, logs or outputs for a run ID. Filter a node or group by its stable path. When reading logs, keep paging with next_cursor even if a filtered page is empty.',
      inputSchema: z.object({
        run_id: identifier,
        operation: z.enum(runQueries).default('status'),
        cursor: identifier.optional(),
        limit: z.number().int().positive().optional(),
        document: documentInput.optional(),
        node_path: z.array(identifier).min(1).optional(),
      }),
      annotations: { ...annotations, openWorldHint: true },
    },
    ({ run_id, operation, cursor, limit, document, node_path }) =>
      tool(async () => {
        if (
          (cursor !== undefined || limit !== undefined) &&
          operation !== 'logs'
        )
          fail(
            'invalid_request',
            'Cursor and limit are only available for logs'
          )
        if (document !== undefined && operation !== 'status')
          fail(
            'invalid_request',
            'Pass a workflow document only to verify run status'
          )
        const reply = await backend.call(await backend.describe(), operation, {
          run_id,
          ...(cursor !== undefined && { cursor }),
          ...(limit !== undefined && { limit }),
          ...(document !== undefined && {
            network: await prepareWorkflow(document),
          }),
        })
        if ('error' in reply || !node_path) return reply
        return {
          ...reply,
          result: filterRunNodes(operation, reply.result, node_path),
        }
      })
  )

  server.registerTool(
    'control_workflow_run',
    {
      description:
        'Cancel, pause, resume or replay a run when the selected service advertises the operation.',
      inputSchema: z.object({
        run_id: identifier,
        operation: z.enum(runControls),
      }),
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    ({ run_id, operation }) =>
      tool(async () =>
        backend.call(await backend.describe(), operation, { run_id })
      )
  )

  if (desktop) {
    registerSavedWorkflowTools(server, backend, desktop)
    server.registerTool(
      'get_known_workflow_runs',
      {
        description:
          'List runs currently known to the desktop session, newest observed first. This reports the renderer session’s run list.',
        inputSchema: z.object({
          limit: z.number().int().min(1).max(100).default(20),
        }),
        annotations,
      },
      ({ limit }) =>
        tool(
          async () =>
            (await desktop({ action: 'known_runs', limit })) as JsonObject
        )
    )
    server.registerTool(
      'follow_workflow_run',
      {
        description:
          'Reconnect to a verified run and follow its status in the desktop. Use the active canvas revision to reconnect its graph indicators, or supply the original execution document to follow the run from the jobs list.',
        inputSchema: z
          .object({
            run_id: identifier,
            revision: identifier.optional(),
            document: documentInput.optional(),
          })
          .refine(
            ({ revision, document }) =>
              (revision === undefined) !== (document === undefined),
            'Provide either a canvas revision or an execution document.'
          ),
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      (args) =>
        tool(
          async () =>
            (await desktop({ action: 'follow_run', ...args })) as JsonObject
        )
    )
    server.registerTool(
      'get_active_workflow',
      {
        description:
          'Read the canonical document, graph path and revision of the desktop canvas.',
        inputSchema: z.object({}),
        annotations,
      },
      () =>
        tool(async () => (await desktop({ action: 'snapshot' })) as JsonObject)
    )
    server.registerTool(
      'get_active_graph_nodes',
      {
        description:
          'Read a page of nodes from the visible graph scope without changing the canvas. Filter by stable IDs and use the returned revision when continuing.',
        inputSchema: z.object({
          revision: identifier.optional(),
          ids: z.array(identifier).max(100).optional(),
          offset: z.number().int().nonnegative().default(0),
          limit: z.number().int().min(1).max(100).default(25),
        }),
        annotations,
      },
      (args) =>
        tool(
          async () =>
            (await desktop({ action: 'graph_nodes', ...args })) as JsonObject
        )
    )
    server.registerTool(
      'navigate_active_graph',
      {
        description:
          'Enter a child graph or move up from the current graph, or select a set of nodes to highlight. The graph editor must be visible. Pass its current revision.',
        inputSchema: z.object({
          revision: identifier,
          operation: z.enum(['up', 'enter', 'select']),
          id: identifier.optional(),
          ids: z.array(identifier).max(100).optional(),
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      (args) =>
        tool(
          async () =>
            (await desktop({ action: 'graph_view', ...args })) as JsonObject
        )
    )

    const activeInstance = z.object({
      node_path: z
        .array(identifier)
        .min(1)
        .describe(
          'Stable instance IDs from the root to the node, including groups'
        ),
      revision: identifier.optional(),
    })
    server.registerTool(
      'inspect_active_instance',
      {
        description:
          'Read one desktop node without changing the open canvas. Resolve its effective configuration, connected template files, bound fields and backend profile.',
        inputSchema: activeInstance,
        annotations,
      },
      (args) =>
        tool(
          async () =>
            (await desktop({ action: 'instance', ...args })) as JsonObject
        )
    )
    const instanceEdit = activeInstance.extend({
      revision: identifier,
      edits: instanceConfigurationEdits,
    })
    for (const apply of [false, true]) {
      server.registerTool(
        apply
          ? 'apply_active_parameter_exposure'
          : 'prepare_active_parameter_exposure',
        {
          description: apply
            ? 'Apply a parameter input and output exposure in one undo step. Use disconnect only after reviewing the connections returned by the preview.'
            : 'Preview a parameter input and output exposure change for a desktop instance. The result lists connections that would be removed. Set input and output to false to remove the exposure.',
          inputSchema: activeInstance.extend({
            revision: identifier,
            edit: parameterExposureEdit,
            ...(apply && { disconnect: z.boolean().optional() }),
          }),
          annotations: {
            readOnlyHint: !apply,
            destructiveHint: apply,
            openWorldHint: false,
          },
        },
        (args) =>
          tool(
            async () =>
              (await desktop({
                action: 'edit_parameter_exposure',
                ...args,
                apply,
              })) as JsonObject
          )
      )
      server.registerTool(
        apply
          ? 'apply_active_instance_configuration'
          : 'prepare_active_instance_configuration',
        {
          description: apply
            ? 'Validate and apply field-level instance configuration edits against the current canvas revision, in one undo step. Reset removes the override so the field inherits its value again.'
            : 'Preview field-level instance configuration edits at the current canvas revision. Resolve the owning backend schema and template and return the proposed document without modifying the canvas.',
          inputSchema: instanceEdit,
          annotations: {
            readOnlyHint: !apply,
            destructiveHint: apply,
            openWorldHint: false,
          },
        },
        (args) =>
          tool(
            async () =>
              (await desktop({
                action: 'edit_instance_configuration',
                ...args,
                apply,
              })) as JsonObject
          )
      )
    }
    server.registerTool(
      'read_active_parameter_resource',
      {
        description:
          'Read the parameter resource explicitly bound to a desktop node through its owning backend. Returns a resource revision required to save changes.',
        inputSchema: activeInstance,
        annotations,
      },
      (args) =>
        tool(
          async () =>
            (await desktop({
              action: 'read_instance_parameters',
              ...args,
            })) as JsonObject
        )
    )
    server.registerTool(
      'write_active_parameter_resource',
      {
        description:
          'Save a desktop node’s parameter resource by its last read resource revision. This writes the resource file and does not change canvas history.',
        inputSchema: activeInstance.extend({
          revision: identifier,
          expected_revision: identifier,
          parameters: object,
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      (args) =>
        tool(
          async () =>
            (await desktop({
              action: 'write_instance_parameters',
              ...args,
            })) as JsonObject
        )
    )

    server.registerTool(
      'run_workflow_editor_action',
      {
        description:
          'Run an existing desktop editor action. Link, embed and new-link use the native file chooser. Reload asks for confirmation. Supply the active canvas revision.',
        inputSchema: z.object({
          revision: identifier,
          operation: z.enum([
            'new_link',
            'link',
            'embed',
            'reload_links',
            'layout_horizontal',
            'layout_vertical',
            'layout_elastic',
          ]),
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      (args) =>
        tool(
          async () =>
            (await desktop({
              action: 'editor_operation',
              ...args,
            })) as JsonObject
        )
    )
    server.registerTool(
      'get_active_dashboard',
      {
        description:
          'Read the current dashboard page, run, draft and dashboard history revision without changing the open view.',
        inputSchema: z.object({}),
        annotations,
      },
      () =>
        tool(
          async () =>
            (await desktop({ action: 'dashboard_state' })) as JsonObject
        )
    )
    server.registerTool(
      'choose_active_dashboard_input',
      {
        description:
          'Ask the user to select a local file for a dashboard input. Coral stages the file and applies its path to the open dashboard. Read the dashboard revision first.',
        inputSchema: z.object({
          revision: identifier,
          node_path: z.array(identifier).min(1),
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      (args) =>
        tool(
          async () =>
            (await desktop({
              action: 'choose_dashboard_input',
              ...args,
            })) as JsonObject
        )
    )
    server.registerTool(
      'prepare_active_dashboard_run',
      {
        description:
          'Validate a run draft using the current temporary values and staged input files in the desktop dashboard. Read its revision with get_active_dashboard. The result may include a partial execution offer that requires explicit user consent before submission.',
        inputSchema: z.object({ revision: identifier }),
        annotations,
      },
      ({ revision }) =>
        tool(
          async () =>
            (await desktop({
              action: 'prepare_dashboard_run',
              revision,
            })) as JsonObject
        )
    )
    server.registerTool(
      'submit_active_dashboard_run',
      {
        description:
          'Submit an unchanged dashboard draft from prepare_active_dashboard_run. Reuse the draft ID after a connection loss. Pass a partial offer token only after the user explicitly accepts the omitted nodes.',
        inputSchema: z.object({
          draft_id: identifier,
          consent: identifier.optional(),
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      (args) =>
        tool(
          async () =>
            (await desktop({
              action: 'submit_dashboard_run',
              ...args,
            })) as JsonObject
        )
    )
    server.registerTool(
      'step_active_history',
      {
        description:
          'Undo or redo a graph or dashboard edit in its own history. Read the corresponding active revision first.',
        inputSchema: z.object({
          scope: z.enum(['graph', 'dashboard']),
          direction: z.enum(['undo', 'redo']),
          revision: identifier,
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      (args) =>
        tool(
          async () =>
            (await desktop({ action: 'history', ...args })) as JsonObject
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
          summary: z
            .string()
            .optional()
            .describe(
              'Short description of the canvas edit to show in the desktop notification.'
            ),
        }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      ({ document, revision, summary }) =>
        tool(
          async () =>
            (await desktop({
              action: 'apply',
              document: checkWorkflow(document),
              revision,
              summary,
            })) as JsonObject
        )
    )
  }

  registerGraphEditing(server, backend, preflightWorkflow, desktop)
  registerConfigurationTools(
    server,
    backend,
    desktop ? () => desktop({ action: 'configuration_context' }) : undefined,
    documentationFile
  )
  registerWorkflowSource(server, backend)
  registerActionCatalog(server, backend, desktop)
  registerServiceOperations(server, backend)
  registerArtifactPreview(server, backend)
  registerDashboardTools(server, backend, desktop)
  return server
}
