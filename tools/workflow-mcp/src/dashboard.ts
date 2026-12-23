import { PRIMITIVE_NODE_TYPES } from '../../../protocol/registry.mjs'
import { readFile } from 'node:fs/promises'
import * as z from 'zod/v4'
import type { McpServer } from '@modelcontextprotocol/server'
import {
  dashboardArtifactCatalog,
  dashboardPortCatalog,
} from '../../../src/lib/dashboard/catalog.ts'
import {
  dashboardArtifactKey,
  dashboardNodeReferenceDiagnostics,
  dashboardReferenceDiagnostics,
  newDashboardReferenceError,
} from '../../../src/lib/dashboard/references.ts'
import {
  configurationPortId,
  editorDefinitions,
  openWorkflow,
  saveWorkflow,
} from '../../../protocol/workflow.mjs'
import { dashboardNodeAtPath } from '../../../src/lib/dashboard/workflowPorts.ts'
import { parameterAtPath } from '../../../src/lib/parameters/parameterPorts.ts'
import {
  importSubnetworkDashboard,
  subnetworkDashboardTemplates,
} from '../../../src/lib/dashboard/templates.ts'

import {
  dashboardColumns,
  dashboardKey,
  dashboardInputKey,
  dashboardLayoutError,
  dashboardTemplates,
  templateDashboard,
} from '../../../src/lib/dashboard/layout.ts'
import {
  dashboardWidgetKinds,
  parseDashboards,
  type DashboardView,
  type DashboardPanel,
  type DashboardDocument,
} from '../../../src/lib/dashboard/model.ts'
import type {
  ExecutionResults,
  SavedWorkflow,
} from '../../../src/lib/types/executionService.js'
import {
  checkDashboard,
  checkWorkflow,
  dashboardSchemaUrl,
  DiagnosticError,
  registryAt,
  fail,
} from './backend.ts'
import type { Backend, JsonObject } from './backend.ts'
import type { StandardNodeDefinition } from '../../../src/lib/types/nodeTypes.js'
import { graphAt, locateNode } from './graph.ts'
import { tool } from './tool.ts'

type Workflow = SavedWorkflow & { extensions?: JsonObject }
const object = z.record(z.string(), z.unknown())
const id = z.string().min(1)
const grid = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1),
  h: z.number().int().min(1),
})
const index = z.number().int().min(0).optional()
const template = z.enum(['blank', 'execution_left', 'execution_top'])
const schemaUri = 'dealiix://workflow/dashboard-v1.schema.json'
const pure = { readOnlyHint: true, openWorldHint: false }

function dashboard(value: unknown): DashboardDocument {
  const validated = checkDashboard(value)
  const error = dashboardLayoutError(validated)
  if (error) fail('invalid_dashboard', error)
  return validated
}

function referenceDiagnostics(
  document: Workflow,
  layout: DashboardDocument,
  context?: Awaited<ReturnType<typeof dashboardContext>>,
  artifacts?: ReadonlySet<string>
) {
  if (context)
    return dashboardReferenceDiagnostics(
      layout,
      context.network,
      context.findDefinition,
      artifacts
    )
  return dashboardNodeReferenceDiagnostics(layout, (path) => {
    let graph = document.workflow as ReturnType<typeof graphAt>['graph']
    for (const [index, id] of path.entries()) {
      const match = Object.entries(graph.nodes).find(
        ([key, node]) => (node.id ?? key) === id
      )?.[1]
      if (!match) return 'missing'
      if (index === path.length - 1) return 'present'
      if (match.link) return 'unresolved'
      if (!match.workflow) return 'missing'
      graph = match.workflow
    }
    return 'missing'
  })
}

async function save(
  document: Workflow,
  layout: unknown,
  backend: Backend,
  context?: Awaited<ReturnType<typeof dashboardContext>>
) {
  const checked = dashboard(layout)
  const resolved =
    context ??
    (unresolvedLinks(document.workflow).length
      ? undefined
      : await dashboardContext(document, backend))
  const previous = parseDashboards(document.extensions?.[dashboardKey])
  const issue = newDashboardReferenceError(
    referenceDiagnostics(document, checked, resolved),
    previous ? referenceDiagnostics(document, previous, resolved) : []
  )
  if (issue)
    throw new DiagnosticError({
      ...issue,
      code:
        issue.code === 'unknown_dashboard_node'
          ? 'invalid_dashboard_reference'
          : issue.code,
    })
  return checkWorkflow({
    ...document,
    extensions: { ...document.extensions, [dashboardKey]: checked },
  })
}

function requiredView(layout: DashboardDocument, view: string) {
  if (!Object.hasOwn(layout.views, view))
    fail('unknown_dashboard_view', `Unknown dashboard page ${view}`)
  return layout.views[view]
}

function replaceById<T extends { id: string }>(
  entries: T[],
  entry: T,
  at?: number
) {
  const existing = entries.findIndex((item) => item.id === entry.id)
  if (existing >= 0) entries.splice(existing, 1)
  entries.splice(at ?? (existing >= 0 ? existing : entries.length), 0, entry)
}

// Saved linked workflows have references where the editor expects child graphs.
function unresolvedLinks(
  graph: Workflow['workflow'],
  parent: string[] = []
): { node_path: string[]; link: unknown }[] {
  return Object.entries(graph.nodes).flatMap(([key, entry]) => {
    const node = entry as ReturnType<typeof graphAt>['graph']['nodes'][string]
    const node_path = [...parent, node.id ?? key]
    if (node.link) return [{ node_path, link: node.link }]
    return node.workflow ? unresolvedLinks(node.workflow, node_path) : []
  })
}

function defaultLayout() {
  return {
    version: 1,
    default_view: 'dashboard',
    views: { dashboard: { name: 'Dashboard', panels: [] } },
  } satisfies DashboardDocument
}

async function dashboardContext(workflow: Workflow, backend: Backend) {
  const links = unresolvedLinks(workflow.workflow)
  if (links.length)
    fail(
      'unresolved_workflow_link',
      'Open the linked workflow before editing its dashboard sources.'
    )
  const discovery = await backend.describe().catch(() => undefined)
  const definitions = editorDefinitions(
    workflow,
    discovery
      ? { ...discovery.registry, __backend: discovery.header }
      : { __backend: { id: workflow.registry } }
  )
  const { network } = openWorkflow(workflow, definitions, true)
  const findDefinition = (type: string) =>
    definitions[type] as StandardNodeDefinition | undefined
  return {
    network,
    definitions,
    sections: dashboardPortCatalog(network, findDefinition),
    findDefinition,
  }
}

const edit = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('put_view'),
    view: id,
    name: id,
    template: template.optional(),
  }),
  z.object({ action: z.literal('remove_view'), view: id }),
  z.object({ action: z.literal('set_default_view'), view: id }),
  z.object({
    action: z.literal('put_panel'),
    view: id,
    panel: id,
    label: id.optional(),
    grid: grid.optional(),
    items: z.array(object).optional(),
    index,
  }),
  z.object({ action: z.literal('remove_panel'), view: id, panel: id }),
  z.object({
    action: z.literal('put_item'),
    view: id,
    panel: id,
    item: object,
    index,
  }),
  z.object({ action: z.literal('remove_item'), view: id, panel: id, item: id }),
  z.object({
    action: z.literal('move_item'),
    view: id,
    panel: id,
    item: id,
    destination: id,
    index,
  }),
])

function panelIn(view: DashboardView, panel: string) {
  const entry = view.panels.find((item) => item.id === panel)
  if (!entry)
    fail('unknown_dashboard_panel', `Unknown dashboard panel ${panel}`)
  return entry
}

function applyEdits(layout: DashboardDocument, edits: z.infer<typeof edit>[]) {
  for (const action of edits) {
    if (action.action === 'put_view') {
      const view = action.template
        ? templateDashboard(action.template)
        : Object.hasOwn(layout.views, action.view)
          ? layout.views[action.view]
          : { panels: [] }
      Object.defineProperty(layout.views, action.view, {
        value: { ...view, name: action.name },
        enumerable: true,
        configurable: true,
        writable: true,
      })
      continue
    }
    const view = requiredView(layout, action.view)
    switch (action.action) {
      case 'remove_view':
        delete layout.views[action.view]
        break
      case 'set_default_view':
        layout.default_view = action.view
        break
      case 'put_panel': {
        const previous = view.panels.find((item) => item.id === action.panel)
        replaceById(
          view.panels,
          {
            items: [],
            ...previous,
            id: action.panel,
            ...(action.label && { label: action.label }),
            ...(action.grid && { grid: action.grid }),
            ...(action.items && { items: action.items }),
          } as DashboardPanel,
          action.index
        )
        break
      }
      case 'remove_panel':
        panelIn(view, action.panel)
        view.panels = view.panels.filter((item) => item.id !== action.panel)
        break
      case 'put_item':
        replaceById(
          panelIn(view, action.panel).items,
          action.item as DashboardPanel['items'][number],
          action.index
        )
        break
      case 'remove_item':
      case 'move_item': {
        const panel = panelIn(view, action.panel)
        const item = panel.items.find((entry) => entry.id === action.item)
        if (!item)
          fail(
            'unknown_dashboard_item',
            `Unknown dashboard item ${action.item}`
          )
        panel.items = panel.items.filter((entry) => entry.id !== action.item)
        if (action.action === 'move_item') {
          const destination = panelIn(view, action.destination)
          if (destination.items.some((entry) => entry.id === item.id))
            fail(
              'invalid_dashboard',
              `The destination already contains item ${item.id}`
            )
          replaceById(destination.items, item, action.index)
        }
        break
      }
    }
  }
}

export function registerDashboardTools(
  server: McpServer,
  backend: Backend,
  desktop?: (request: JsonObject) => Promise<unknown>
) {
  server.registerResource(
    'dashboard-schema',
    schemaUri,
    {
      description:
        'JSON Schema for the dashboard document and all widget types',
      mimeType: 'application/schema+json',
    },
    async () => ({
      contents: [
        {
          uri: schemaUri,
          mimeType: 'application/schema+json',
          text: await readFile(dashboardSchemaUrl, 'utf8'),
        },
      ],
    })
  )

  server.registerTool(
    'inspect_workflow_dashboard',
    {
      description:
        'Read the dashboard, editable run inputs and declared file paths. Bind free literal values directly by node_path and configuration_path, including values inside delegated stages. Pass a run ID to discover the actual output artifacts, including VTU viewer URLs.',
      inputSchema: z.object({ document: object, run_id: id.optional() }),
      annotations: { ...pure, openWorldHint: true },
    },
    ({ document, run_id }) =>
      tool(async () => {
        const workflow = checkWorkflow(document) as Workflow
        const links = unresolvedLinks(workflow.workflow)
        const context = links.length
          ? undefined
          : await dashboardContext(workflow, backend)
        const sections = context?.sections ?? []
        const inputs = sections.flatMap((section) =>
          section.inputs.flatMap((entry) =>
            entry.kind === 'inputs'
              ? [
                  {
                    ...entry.field.source,
                    label: entry.label,
                    type: entry.field.type,
                    choices: entry.field.choices,
                    minimum: entry.field.minimum,
                    kind: entry.field.kind,
                  },
                ]
              : []
          )
        )
        const declared = context
          ? dashboardArtifactCatalog(context.network, context.findDefinition)
          : []
        const sources = new Map<string, JsonObject>(
          declared.map((entry) => [dashboardArtifactKey(entry.source), entry])
        )
        const reported = run_id ? new Set<string>() : undefined
        if (run_id) {
          const reply = await backend.call(
            await backend.describe(),
            'outputs',
            { run_id }
          )
          if ('error' in reply) throw new DiagnosticError(reply.error)
          const { outputs, node_paths } =
            reply.result as ExecutionResults['outputs']
          for (const [key, files] of Object.entries(outputs)) {
            for (const artifact of files) {
              const source = {
                node_path: node_paths?.[key] ?? [key],
                name: artifact.name,
              }
              const encoded = dashboardArtifactKey(source)
              reported?.add(encoded)
              sources.set(encoded, {
                ...artifact,
                source,
                label: sources.get(encoded)?.label ?? artifact.name,
              })
            }
          }
        }
        const layout = parseDashboards(workflow.extensions?.[dashboardKey])
        return {
          dashboard: workflow.extensions?.[dashboardKey] ?? null,
          columns: dashboardColumns,
          templates: dashboardTemplates,
          widgets: dashboardWidgetKinds,
          schema: schemaUri,
          inputs,
          sections,
          ...(links.length && { unresolved_links: links }),
          artifacts: [...sources.values()],
          diagnostics: layout
            ? referenceDiagnostics(workflow, layout, context, reported)
            : [],
        }
      })
  )

  server.registerTool(
    'set_workflow_dashboard',
    {
      description:
        'Set a complete v1 dashboard on a workflow. Read the dashboard-schema resource for the full widget format. Pages are keyed by ID. Panels contain dashboard widgets.',
      inputSchema: z.object({ document: object, dashboard: object }),
      annotations: pure,
    },
    ({ document, dashboard: layout }) =>
      tool(async () => ({
        document: await save(
          checkWorkflow(document) as Workflow,
          layout,
          backend
        ),
      }))
  )

  server.registerTool(
    'edit_workflow_dashboard',
    {
      description:
        'Apply a batch of dashboard edits. Use put_panel with an existing panel ID and new grid coordinates to resize or move it while keeping its items. Pages use a 12-column grid. Validate after the entire batch.',
      inputSchema: z.object({ document: object, edits: z.array(edit).min(1) }),
      annotations: pure,
    },
    ({ document, edits }) =>
      tool(async () => {
        const workflow = checkWorkflow(document) as Workflow
        const layout = structuredClone(
          dashboard(workflow.extensions?.[dashboardKey] ?? defaultLayout())
        )
        applyEdits(layout, edits)
        return { document: await save(workflow, layout, backend) }
      })
  )

  server.registerTool(
    'prepare_dashboard_run',
    {
      description:
        'Apply temporary overrides to free dashboard inputs and prepare a document for validate_workflow or submit_workflow. File values refer to files already staged for the execution service.',
      inputSchema: z.object({
        document: object,
        inputs: z
          .array(
            z.object({
              node_path: z.array(id).min(1),
              configuration_path: z.array(id).min(1),
              value: z.string(),
            })
          )
          .default([]),
        files: z
          .array(
            z.object({
              node_path: z.array(id).min(1),
              path: id,
            })
          )
          .default([]),
      }),
      annotations: pure,
    },
    ({ document, inputs, files }) =>
      tool(async () => {
        const workflow = checkWorkflow(document) as Workflow
        const { network, definitions, sections } = await dashboardContext(
          workflow,
          backend
        )
        const catalog = sections.flatMap(({ inputs }) => inputs)
        for (const value of inputs) {
          const field = catalog.find(
            (entry) =>
              entry.kind === 'inputs' &&
              dashboardInputKey(entry.field.source) === dashboardInputKey(value)
          )
          if (!field || field.kind !== 'inputs')
            fail(
              'unavailable_dashboard_input',
              `Unavailable input ${value.node_path.join(' / ')} / ${value.configuration_path.join(' / ')}`
            )
          if (
            field.field.choices.length &&
            !field.field.choices.includes(value.value)
          )
            fail(
              'invalid_dashboard_input',
              `Choose one of ${field.field.choices.join(', ')}`
            )
          field.field.leaf.value = value.value
        }
        for (const file of files) {
          if (
            !catalog.some(
              (entry) =>
                entry.kind === 'file_input' &&
                JSON.stringify(entry.source.node_path) ===
                  JSON.stringify(file.node_path)
            )
          )
            fail(
              'unavailable_dashboard_input',
              `Unavailable file input ${file.node_path.join(' / ')}`
            )
          const node = dashboardNodeAtPath(network, file.node_path)
          const leaf =
            node?.configuration && parameterAtPath(node.configuration, ['path'])
          if (!leaf)
            fail('invalid_dashboard_input', 'This file has no editable path')
          leaf.value = file.path
        }
        return {
          document: checkWorkflow({
            ...workflow,
            ...saveWorkflow(network, definitions),
          }),
        }
      })
  )

  server.registerTool(
    'import_subnetwork_dashboard',
    {
      description:
        'Copy a child dashboard into the root document with the same view and source remapping as the dashboard editor.',
      inputSchema: z.object({
        document: object,
        node_path: z.array(id).min(1),
      }),
      annotations: pure,
    },
    ({ document, node_path }) =>
      tool(async () => {
        const workflow = checkWorkflow(document) as Workflow
        const context = await dashboardContext(workflow, backend)
        const { network, sections } = context
        const child = subnetworkDashboardTemplates(network.workflow.nodes).find(
          ({ path }) => JSON.stringify(path) === JSON.stringify(node_path)
        )
        if (!child)
          fail(
            'unknown_dashboard_view',
            'The selected subnetwork has no importable dashboard'
          )
        const config = dashboard(
          workflow.extensions?.[dashboardKey] ?? defaultLayout()
        )
        const fields = sections
          .flatMap(({ inputs }) =>
            inputs.flatMap((entry) =>
              entry.kind === 'inputs' ? [entry.field.source] : []
            )
          )
          .filter((field) =>
            node_path.every((id, i) => field.node_path[i] === id)
          )
        const imported = importSubnetworkDashboard(config, child, fields)
        return {
          document: await save(
            workflow,
            {
              ...config,
              views: { ...config.views, ...imported.views },
            },
            backend,
            context
          ),
          view: imported.entry,
        }
      })
  )

  server.registerTool(
    'expose_dashboard_input',
    {
      description:
        'Expose a configurable parameter as a dashboard input. For free literal values, use the binding from inspect_workflow_dashboard directly.',
      inputSchema: z.object({
        document: object,
        node_path: z.array(id).min(1),
        parameter_path: z.array(id).min(1),
        type: id,
        choices: z.array(id).min(1).optional(),
      }),
      annotations: pure,
    },
    ({ document, node_path, parameter_path, type, choices }) =>
      tool(async () => {
        const updated = structuredClone(checkWorkflow(document)) as Workflow
        const { graph, scope, delegated } = graphAt(
          updated,
          node_path.slice(0, -1)
        )
        const target = locateNode(graph, node_path.at(-1)!)
        if (
          parameter_path.length === 1 &&
          parameter_path[0] === 'value' &&
          target.type &&
          !unresolvedLinks(updated.workflow).length
        ) {
          const { definitions, sections } = await dashboardContext(
            updated,
            backend
          )
          const definition = registryAt(definitions, delegated)[target.type] as
            | StandardNodeDefinition
            | undefined
          if (
            definition &&
            PRIMITIVE_NODE_TYPES.includes(definition.node_type) &&
            !definition.parameter_resource
          ) {
            const key = dashboardInputKey({
              node_path,
              configuration_path: parameter_path,
            })
            if (
              sections.some((section) =>
                section.inputs.some(
                  (entry) =>
                    entry.kind === 'inputs' &&
                    dashboardInputKey(entry.field.source) === key
                )
              )
            )
              return { document: updated }
            fail(
              'unavailable_dashboard_input',
              'The literal value is not a free dashboard input. Inspect the dashboard inputs and incoming connections.'
            )
          }
        }
        let value = target.configuration
        for (const key of parameter_path) {
          if (!value || typeof value !== 'object' || !Object.hasOwn(value, key))
            fail(
              'unknown_parameter',
              'The selected configuration path does not exist'
            )
          value = (value as JsonObject)[key]
        }
        if (!['boolean', 'string', 'number'].includes(typeof value))
          fail('invalid_parameter', 'Select a scalar configuration value')
        const signature = (
          updated.registries[scope] as Record<
            string,
            {
              inputs?: Record<string, { configuration_path?: string[] }>
            }
          >
        )?.[target.type ?? '']
        const declared = signature?.inputs ?? {}
        const matches = (port: { configuration_path?: string[] }) =>
          JSON.stringify(port.configuration_path) ===
          JSON.stringify(parameter_path)
        // The registry already exposes some fields, including a literal's value.
        if (Object.values(declared).some(matches)) return { document: updated }
        const inputs = target.instance_ports?.inputs ?? []
        const existing = inputs.find(matches)
        const entry = {
          port_id:
            existing?.port_id ??
            configurationPortId(parameter_path, [
              ...Object.keys(declared),
              ...inputs.map((port) => port.port_id),
            ]),
          name: existing?.name ?? parameter_path.at(-1)!,
          configuration_path: parameter_path,
          type,
          ...(choices && { choices }),
        }
        target.instance_ports = {
          ...target.instance_ports,
          inputs: existing
            ? inputs.map((port) => (port === existing ? entry : port))
            : [...inputs, entry],
        }
        return { document: checkWorkflow(updated) }
      })
  )

  if (desktop)
    server.registerTool(
      'open_active_dashboard',
      {
        description:
          'Open the selected page in the active desktop dashboard. Pass a run ID to show its results.',
        inputSchema: z.object({ view: id.optional(), run_id: id.optional() }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      ({ view, run_id }) =>
        tool(
          async () =>
            (await desktop({
              action: 'open_dashboard',
              view,
              run_id,
            })) as JsonObject
        )
    )
  if (desktop)
    server.registerTool(
      'open_workflow_artifact',
      {
        description:
          'Open a published run artifact, such as a VTU dataset, in the desktop viewer. Discover run output paths and names with inspect_workflow_run.',
        inputSchema: z.object({
          run_id: id,
          node_path: z.array(id).min(1),
          name: id,
        }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      (source) =>
        tool(
          async () =>
            (await desktop({
              action: 'open_artifact',
              ...source,
            })) as JsonObject
        )
    )
}
