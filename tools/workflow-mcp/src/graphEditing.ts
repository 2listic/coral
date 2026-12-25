import type { McpServer } from '@modelcontextprotocol/server'
import { isDeepStrictEqual } from 'node:util'
import * as z from 'zod/v4'
import { editorDefinitions, openWorkflow } from '../../../protocol/workflow.mjs'
import { asLinkedDocument } from '../../../protocol/linkedWorkflows.ts'
import type {
  WorkflowGraph,
  WorkflowNode,
} from '../../../protocol/linkedWorkflows.ts'
import {
  groupWorkflowNodes,
  ungroupWorkflowNode,
  WorkflowGroupingError,
} from '../../../protocol/workflowGroups.ts'
import {
  dashboardKey,
  parseDashboards,
} from '../../../src/lib/dashboard/model.ts'
import { remapDashboardPaths } from '../../../src/lib/dashboard/templates.ts'
import type { SavedWorkflow } from '../../../src/lib/types/executionService.js'
import {
  InstanceConfigurationError,
  patchInstanceConfiguration,
} from '../../../protocol/instanceConfiguration.ts'
import { instanceConfigurationEdits } from '../../../protocol/instanceConfigurationSchema.ts'
import { summarizeWorkflowEdit } from '../../../src/lib/graph/workflowEditSummary.ts'
import { checkWorkflow, DiagnosticError, fail } from './backend.ts'
import type { Backend, Discovery, JsonObject, Registry } from './backend.ts'
import {
  appendWorkflowNode,
  graphAt,
  locateNode,
  registeredNode,
  unusedKey,
} from './graph.ts'
import { tool } from './tool.ts'

const key = z.string().min(1)
const path = z.array(key).default([])
const position = z.object({ x: z.number(), y: z.number() })
const point = z.object({ node: key, port: key })
const object = z.record(z.string(), z.unknown())
const editableKeys = [
  'name',
  'position',
  'value',
  'choices',
  'configuration',
  'parameter_resource',
  'file_inputs',
  'file_outputs',
  'instance_ports',
  'run_when',
  'inputs',
  'outputs',
] as const
const allowedSettings = new Set<string>(editableKeys)
const operation = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update'),
    path,
    node: key,
    settings: object,
    unset: z.array(z.enum(editableKeys)).default([]),
  }),
  z.object({
    action: z.literal('patch_configuration'),
    path,
    node: key,
    edits: instanceConfigurationEdits,
  }),
  z.object({
    action: z.literal('duplicate'),
    path,
    node: key,
    id: key,
    position: position.optional(),
  }),
  z.object({
    action: z.literal('replace'),
    path,
    node: key,
    type: key,
    settings: object.default({}),
  }),
  z.object({ action: z.literal('remove'), path, node: key }),
  z.object({
    action: z.literal('group'),
    path,
    id: key,
    nodes: z.array(key).min(1),
    name: z.string().optional(),
    position: position.optional(),
  }),
  z.object({ action: z.literal('ungroup'), path, node: key }),
  z.object({
    action: z.literal('bind_ports'),
    path,
    node: key,
    inputs: z.record(key, point),
    outputs: z.record(key, point).optional(),
  }),
  z.object({
    action: z.literal('connect'),
    path,
    source: point,
    target: point,
  }),
  z.object({ action: z.literal('disconnect'), path, edge: key }),
])

const editInput = z.object({
  operations: z.array(operation).min(1).max(200),
  preflight: z
    .boolean()
    .default(false)
    .describe('Validate the final batch with the workflow backend'),
})

type Graph = SavedWorkflow['workflow']
type GraphChange = {
  path: string[]
  nodes: {
    id: string
    change: 'added' | 'removed' | 'updated'
    fields?: string[]
  }[]
  edges: { key: string; before?: unknown; after?: unknown }[]
}

function graphChanges(
  before: Graph,
  after: Graph,
  path: string[] = []
): GraphChange[] {
  type Node = JsonObject & { id?: string; workflow?: Graph }
  const index = (graph: Graph) =>
    new Map(
      Object.entries(graph.nodes).map(([key, n]) => {
        const node = n as Node
        return [node.id ?? key, node] as const
      })
    )
  const previous = index(before)
  const next = index(after)
  const nodes: GraphChange['nodes'] = []
  const children: GraphChange[] = []
  for (const id of new Set([...previous.keys(), ...next.keys()])) {
    const old = previous.get(id)
    const node = next.get(id)
    if (!old || !node) {
      nodes.push({ id, change: old ? 'removed' : 'added' })
      continue
    }
    const fields = [...new Set([...Object.keys(old), ...Object.keys(node)])]
      .filter(
        (key) => key !== 'workflow' && !isDeepStrictEqual(old[key], node[key])
      )
      .sort()
    if (fields.length) nodes.push({ id, change: 'updated', fields })
    if (old.workflow && node.workflow)
      children.push(...graphChanges(old.workflow, node.workflow, [...path, id]))
  }
  const edges = [
    ...new Set([...Object.keys(before.edges), ...Object.keys(after.edges)]),
  ]
    .filter((key) => !isDeepStrictEqual(before.edges[key], after.edges[key]))
    .map((key) => ({ key, before: before.edges[key], after: after.edges[key] }))
  return nodes.length || edges.length
    ? [{ path, nodes, edges }, ...children]
    : children
}

export function checkGraph(document: SavedWorkflow, registry: Registry) {
  try {
    const definitions = editorDefinitions(document, {
      ...registry,
      __backend: registry.__backend ?? { id: document.registry },
    })
    openWorkflow(document, definitions, true)
    return document
  } catch (error) {
    if (error instanceof Error) {
      const details = error as Error & {
        code?: string
        node_path?: string[]
        qualified_id?: string
      }
      throw new DiagnosticError({
        code: details.code ?? 'invalid_network',
        message: details.message,
        node_path: details.node_path,
        qualified_id: details.qualified_id,
      })
    }
    throw error
  }
}

function editGraph(
  before: SavedWorkflow,
  operations: z.infer<typeof editInput>['operations'],
  discovery: Discovery
) {
  const edited = asLinkedDocument(structuredClone(before))
  for (const edit of operations) {
    const { graph, scope, owner } = graphAt(edited, edit.path)
    if (edit.action === 'group' || edit.action === 'ungroup') {
      const current = graph as WorkflowGraph
      const enclosing = owner as WorkflowNode | undefined
      try {
        if (edit.action === 'group')
          groupWorkflowNodes(current, enclosing, edit.id, edit.nodes, {
            name: edit.name,
            position: edit.position,
          })
        else ungroupWorkflowNode(current, enclosing, edit.node)
      } catch (error) {
        if (error instanceof WorkflowGroupingError)
          throw new DiagnosticError({
            code: error.code,
            message: error.message,
            node_path: edit.path,
          })
        throw error
      }
      const source = edited.extensions?.[dashboardKey]
      if (source !== undefined) {
        const dashboard = parseDashboards(source)
        if (!dashboard)
          fail(
            'invalid_dashboard',
            'Repair the dashboard before moving nodes across scopes'
          )
        const depth = edit.path.length
        edited.extensions = {
          ...edited.extensions,
          [dashboardKey]: remapDashboardPaths(dashboard, (path) => {
            if (!edit.path.every((part, index) => path[index] === part))
              return path
            const node = path[depth]
            if (edit.action === 'group' && edit.nodes.includes(node))
              return [...edit.path, edit.id, ...path.slice(depth)]
            if (edit.action === 'ungroup' && node === edit.node) {
              if (path.length === depth + 1)
                fail(
                  'dashboard_group_reference',
                  'A dashboard widget or view still references the group itself'
                )
              return [...edit.path, ...path.slice(depth + 1)]
            }
            return path
          }),
        }
      }
      continue
    }
    if (edit.action === 'connect') {
      locateNode(graph, edit.source.node)
      locateNode(graph, edit.target.node)
      const edges = Object.values(graph.edges) as {
        source: z.infer<typeof point>
        target: z.infer<typeof point>
      }[]
      if (
        edges.some(
          ({ source, target }) =>
            source.node === edit.source.node &&
            source.port === edit.source.port &&
            target.node === edit.target.node &&
            target.port === edit.target.port
        )
      )
        fail('duplicate_edge', 'An edge already connects these ports')
      graph.edges[unusedKey(graph.edges)] = {
        source: edit.source,
        target: edit.target,
      }
      continue
    }
    if (edit.action === 'disconnect') {
      if (!Object.hasOwn(graph.edges, edit.edge))
        fail('unknown_edge', 'The selected graph has no such edge')
      delete graph.edges[edit.edge]
      continue
    }
    const node = locateNode(graph, edit.node)
    if (edit.action === 'bind_ports') {
      if (
        !node.workflow ||
        (node.kind !== 'group' && node.kind !== 'delegated')
      )
        fail(
          'unsupported_node',
          'Select a transparent group or a delegated stage'
        )
      if (node.kind === 'delegated' && edit.outputs !== undefined)
        fail(
          'unsupported_node',
          'A delegated stage declares its outputs through the backend registry'
        )
      node.inputs = edit.inputs
      if (edit.outputs !== undefined) node.outputs = edit.outputs
    } else if (edit.action === 'update') {
      for (const field of Object.keys(edit.settings))
        if (!allowedSettings.has(field))
          fail('invalid_setting', `Cannot change ${field} on a node`)
      for (const field of edit.unset) delete node[field]
      Object.assign(node, edit.settings)
    } else if (edit.action === 'patch_configuration') {
      if (node.kind !== 'registered' && node.kind !== 'delegated')
        fail('unsupported_node', 'Select a configurable instance')
      try {
        const overrides = patchInstanceConfiguration(
          node.configuration as JsonObject | undefined,
          edit.edits
        )
        if (
          Object.keys(overrides).length ||
          (!node.parameter_resource &&
            Object.values(node.instance_ports ?? {}).some((ports) =>
              ports.some((port) => port.configuration_path)
            ))
        )
          node.configuration = overrides
        else delete node.configuration
      } catch (error) {
        if (error instanceof InstanceConfigurationError)
          throw new DiagnosticError({
            code: error.code,
            message: error.message,
            node_path: [...edit.path, edit.node],
            configuration_path: error.configurationPath,
          })
        throw error
      }
    } else if (edit.action === 'replace') {
      if (node.kind !== 'registered' || node.workflow || node.link)
        fail('unsupported_node', 'Select a registered leaf to replace')
      for (const field of Object.keys(edit.settings))
        if (!allowedSettings.has(field))
          fail('invalid_setting', `Cannot change ${field} on a node`)
      const replacement = registeredNode(
        discovery,
        edited,
        edit.path,
        edit.type,
        edit.node,
        { name: node.name, position: node.position, ...edit.settings }
      ).node
      if (replacement.kind !== 'registered')
        fail('unsupported_node', 'Replace the leaf with a registered leaf type')
      const index = Object.keys(graph.nodes).find(
        (key) => graph.nodes[key] === node
      )!
      graph.nodes[index] = replacement
    } else if (edit.action === 'duplicate') {
      if (node.link || node.metadata || node.workflow)
        fail(
          'unsupported_node',
          'Duplicate only a registered leaf node with this operation'
        )
      appendWorkflowNode(graph, edited.registries[scope] as JsonObject, {
        ...structuredClone(node),
        id: edit.id,
        position: edit.position ?? node.position,
      })
    } else {
      const index = Object.keys(graph.nodes).find(
        (key) => graph.nodes[key] === node
      )!
      delete graph.nodes[index]
      for (const [edge, connection] of Object.entries(graph.edges)) {
        const { source, target } = connection as {
          source: { node: string }
          target: { node: string }
        }
        if (source.node === edit.node || target.node === edit.node)
          delete graph.edges[edge]
      }
    }
  }
  return asLinkedDocument(checkGraph(checkWorkflow(edited), discovery.registry))
}

export function registerGraphEditing(
  server: McpServer,
  backend: Backend,
  preflightWorkflow: (document: JsonObject) => Promise<unknown>,
  desktop?: (request: JsonObject) => Promise<unknown>
) {
  async function preview(
    document: JsonObject,
    inputs: z.infer<typeof editInput>
  ) {
    const before = checkWorkflow(document) as SavedWorkflow
    const after = editGraph(before, inputs.operations, await backend.describe())
    return {
      document: after,
      summary: summarizeWorkflowEdit(before, after),
      changes: graphChanges(before.workflow, after.workflow),
      dashboard_changed: !isDeepStrictEqual(
        asLinkedDocument(before).extensions?.[dashboardKey],
        after.extensions?.[dashboardKey]
      ),
      ...(inputs.preflight && { validation: await preflightWorkflow(after) }),
    }
  }

  server.registerTool(
    'edit_workflow_graph',
    {
      description:
        'Preview a batch of canonical graph edits. Returns the candidate and the changed nodes and connections. Update, replace, duplicate, group, ungroup or remove nodes, patch configuration, and connect or disconnect ports. Validate with the backend using preflight.',
      inputSchema: editInput.extend({ document: object }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ document, ...inputs }) => tool(() => preview(document, inputs))
  )

  if (desktop)
    server.registerTool(
      'preview_active_workflow_graph',
      {
        description:
          'Preview a batch on the active canvas at the supplied revision. Inspect the changes, then use apply_active_workflow with the returned document and revision to apply in one undo step.',
        inputSchema: editInput.extend({ revision: key }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      ({ revision, ...inputs }) =>
        tool(async () => {
          const current = (await desktop({ action: 'snapshot' })) as
            | { document: JsonObject; revision: string }
            | undefined
          if (current?.revision !== revision)
            fail(
              'workflow_conflict',
              'The canvas changed. Read the current workflow before previewing edits'
            )
          return { ...(await preview(current.document, inputs)), revision }
        })
    )
}
