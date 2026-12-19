import { readFile } from 'node:fs/promises'
import * as z from 'zod/v4'
import type { McpServer } from '@modelcontextprotocol/server'
import {
  dashboardColumns,
  dashboardKey,
  dashboardLayoutError,
} from '../../../src/lib/dashboard/layout.ts'
import {
  dashboardTemplates,
  templateDashboard,
} from '../../../src/lib/dashboard/templates.ts'
import type {
  ArtifactSource,
  DashboardDocument,
  DashboardPanel,
  DashboardView,
} from '../../../src/lib/dashboard/model.js'
import type {
  ExecutionResults,
  SavedWorkflow,
} from '../../../src/lib/types/executionService.js'
import {
  checkDashboard,
  checkWorkflow,
  dashboardSchemaUrl,
  DiagnosticError,
  fail,
} from './backend.ts'
import type { Backend, JsonObject } from './backend.ts'
import { graphAt, locateNode } from './graph.ts'
import { tool } from './tool.ts'

type Workflow = SavedWorkflow & { extensions?: JsonObject }
type Graph = ReturnType<typeof graphAt>['graph']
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
const schemaWidgets = [
  'inputs',
  'slider',
  'toggle',
  'run_controls',
  'run_status',
  'stages',
  'text',
  'image',
  'csv_plot',
  'open_artifact',
  'dashboard_link',
]
const schemaUri = 'dealiix://workflow/dashboard-v1.schema.json'
const pure = { readOnlyHint: true, openWorldHint: false }

function dashboard(value: unknown): DashboardDocument {
  const validated = checkDashboard(value)
  const error = dashboardLayoutError(validated)
  if (error) fail('invalid_dashboard', error)
  return validated
}

function save(document: Workflow, layout: DashboardDocument) {
  const checked = dashboard(layout)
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

function artifacts(
  graph: Graph,
  registries: Workflow['registries'],
  scope: string,
  parents: string[] = []
) {
  const sources: { source: ArtifactSource; label: string }[] = []
  const signatures = registries[scope] as
    | Record<string, { outputs?: Record<string, { file_path?: string }> }>
    | undefined
  for (const [key, node] of Object.entries(graph.nodes)) {
    const nodeId = node.id ?? key
    const nodePath = [...parents, nodeId]
    if (node.workflow)
      sources.push(
        ...artifacts(
          node.workflow,
          registries,
          node.registry ?? scope,
          nodePath
        )
      )
    const portOutputs = node.file_outputs as
      | Array<string | { path?: string }>
      | undefined
    const names = new Set([
      ...Object.values(signatures?.[node.type ?? '']?.outputs ?? {}).map(
        (port) => port.file_path
      ),
      ...(portOutputs ?? []).map((port) =>
        typeof port === 'string' ? port : port.path
      ),
    ])
    for (const name of names)
      if (name)
        sources.push({
          source: { node_path: nodePath, name },
          label: String(node.name ?? nodeId),
        })
  }
  return sources
}

type Endpoint = { node: string; port: string }

function availableInputs(
  graph: Graph,
  parent: string[] = [],
  connected: Endpoint[] = []
): JsonObject[] {
  return Object.entries(graph.nodes).flatMap(([key, node]) => {
    const nodeId = node.id ?? key
    const nodePath = [...parent, nodeId]
    const exposed = node.configuration_exposures as
      | {
          exposures?: Array<{
            path: string[]
            input: boolean
            type: string
            choices?: string[]
          }>
        }
      | undefined
    const occupied = new Set(
      [
        ...connected,
        ...Object.values(graph.edges).map(
          (edge) => (edge as { target: Endpoint }).target
        ),
      ]
        .filter((target) => target.node === nodeId)
        .map((target) => target.port)
    )
    const fields = (exposed?.exposures ?? [])
      .filter(
        (entry) =>
          entry.input &&
          !occupied.has(
            'parameter-input-' + encodeURIComponent(JSON.stringify(entry.path))
          )
      )
      .map(({ path, type, choices }) => ({
        node_path: nodePath,
        label: node.name ?? nodeId,
        configuration_path: path,
        type,
        choices,
      }))
    if (!node.workflow) return fields
    const bindings =
      node.kind === 'group'
        ? (node.inputs as Record<string, Endpoint> | undefined)
        : undefined
    const blocked = Object.entries(bindings ?? {}).filter(([port]) =>
      occupied.has(port)
    )
    return [
      ...fields,
      ...availableInputs(
        node.workflow,
        nodePath,
        blocked.map(([, target]) => target)
      ),
    ]
  })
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
        'Read the dashboard, editable run inputs and declared file paths. Pass a run ID to discover the actual output artifacts, including VTU viewer URLs.',
      inputSchema: z.object({ document: object, run_id: id.optional() }),
      annotations: { ...pure, openWorldHint: true },
    },
    ({ document, run_id }) =>
      tool(async () => {
        const workflow = checkWorkflow(document) as Workflow
        const { graph } = graphAt(workflow, [])
        const declared = artifacts(
          graph,
          workflow.registries,
          workflow.registry
        )
        const sources = new Map(
          declared.map((entry) => [JSON.stringify(entry.source), entry])
        )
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
              const encoded = JSON.stringify(source)
              sources.set(encoded, {
                ...artifact,
                source,
                label: sources.get(encoded)?.label ?? artifact.name,
              })
            }
          }
        }
        return {
          dashboard: workflow.extensions?.[dashboardKey] ?? null,
          columns: dashboardColumns,
          templates: dashboardTemplates,
          widgets: schemaWidgets,
          schema: schemaUri,
          inputs: availableInputs(graph),
          artifacts: [...sources.values()],
        }
      })
  )

  server.registerTool(
    'set_workflow_dashboard',
    {
      description:
        'Set a complete v1 dashboard on a workflow. Read the dashboard-schema resource for the full widget format. Pages are keyed by ID. Panels can contain inputs, run controls, status, stages, text, image, csv_plot, open_artifact or dashboard_link items.',
      inputSchema: z.object({ document: object, dashboard: object }),
      annotations: pure,
    },
    ({ document, dashboard: layout }) =>
      tool(() => ({
        document: save(checkWorkflow(document) as Workflow, dashboard(layout)),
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
      tool(() => {
        const workflow = checkWorkflow(document) as Workflow
        const layout = structuredClone(
          dashboard(
            workflow.extensions?.[dashboardKey] ?? {
              version: 1,
              default_view: 'dashboard',
              views: { dashboard: { name: 'Dashboard', panels: [] } },
            }
          )
        )
        applyEdits(layout, edits)
        return { document: save(workflow, layout) }
      })
  )

  server.registerTool(
    'expose_dashboard_input',
    {
      description:
        'Expose an existing node configuration value as a dashboard input. Use its stable node path and add that reference to an inputs widget.',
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
      tool(() => {
        const updated = structuredClone(checkWorkflow(document)) as Workflow
        const { graph } = graphAt(updated, node_path.slice(0, -1))
        const target = locateNode(graph, node_path.at(-1)!)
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
        const previous = target.configuration_exposures as
          | { exposures?: (JsonObject & { path: string[] })[] }
          | undefined
        const exposures = previous?.exposures ?? []
        const existing = exposures.find(
          (entry) =>
            JSON.stringify(entry.path) === JSON.stringify(parameter_path)
        )
        const entry = {
          ...existing,
          path: parameter_path,
          type,
          input: true,
          output: existing?.output ?? false,
          ...(choices && { choices }),
        }
        target.configuration_exposures = {
          ...previous,
          exposures: existing
            ? exposures.map((item) => (item === existing ? entry : item))
            : [...exposures, entry],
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
