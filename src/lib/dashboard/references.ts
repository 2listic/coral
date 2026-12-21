import type { WorkflowDocument } from '../types/executionService'
import { NodeType } from '../types/nodeTypes'
import {
  dashboardFields,
  validSliderRange,
  type FindInputDefinition,
} from '../parameters/dashboardFields'
import { parameterAtPath } from '../parameters/parameterPorts'
import { dashboardArtifactCatalog, dashboardPortCatalog } from './catalog'
import { dashboardInputKey } from './layout'
import type {
  ArtifactSource,
  DashboardDocument,
  DashboardInputDestination,
  DashboardValueSource,
} from './model'
import { dashboardNodeAtPath, isDashboardFileNode } from './workflowPorts'

type Reference =
  | { kind: 'input' | 'toggle'; source: DashboardInputDestination }
  | {
      kind: 'slider'
      source: DashboardInputDestination
      start: number
      end: number
    }
  | { kind: 'file_input' | 'linked_dashboard'; source: { node_path: string[] } }
  | { kind: 'value'; source: DashboardValueSource }
  | {
      kind: 'image' | 'video' | 'csv_plot' | 'open_artifact'
      source: ArtifactSource
    }

type Location = { view_id: string; panel_id?: string; item_id?: string }
type LocatedReference = Location & Reference
type NodePresence = 'present' | 'missing' | 'unresolved'
type Severity = 'error' | 'pending' | 'unavailable'
export type DashboardReferenceDiagnostic = Location & {
  code: string
  severity: Severity
  node_path: string[]
  configuration_path?: string[]
  artifact_name?: string
  port?: string
  message: string
}

export function dashboardArtifactKey({ node_path, name }: ArtifactSource) {
  return JSON.stringify([node_path, name])
}

export function dashboardFileDisplay(name = '') {
  if (/\.(png|jpe?g|gif|webp)$/i.test(name)) return 'image'
  if (/\.csv$/i.test(name)) return 'csv_plot'
  if (/\.mp4$/i.test(name)) return 'video'
}

function dashboardReferences(layout: DashboardDocument): LocatedReference[] {
  const references: LocatedReference[] = []
  for (const [view_id, view] of Object.entries(layout.views)) {
    if (view.linked_source)
      references.push({
        view_id,
        kind: 'linked_dashboard',
        source: view.linked_source,
      })
    for (const panel of view.panels) {
      for (const item of panel.items) {
        const location = { view_id, panel_id: panel.id, item_id: item.id }
        if ('source' in item) references.push({ ...location, ...item })
        else if (item.kind === 'inputs')
          for (const source of item.fields ?? [])
            references.push({ ...location, kind: 'input', source })
        else if (item.kind === 'toggle' || item.kind === 'slider')
          references.push({ ...location, ...item, source: item.destination })
      }
    }
  }
  return references
}

function diagnostic(
  reference: LocatedReference,
  code: string,
  severity: Severity,
  description: string
): DashboardReferenceDiagnostic {
  const { view_id, panel_id, item_id, source } = reference
  return {
    view_id,
    panel_id,
    item_id,
    code,
    severity,
    node_path: source.node_path,
    ...('configuration_path' in source && {
      configuration_path: source.configuration_path,
    }),
    ...('name' in source && { artifact_name: source.name }),
    ...('port' in source && { port: source.port }),
    message: `${[view_id, panel_id, item_id].filter(Boolean).join(' / ')}: ${description}`,
  }
}

/** When links have not been opened, only report what the saved graph can prove. */
export function dashboardNodeReferenceDiagnostics(
  layout: DashboardDocument,
  presence: (path: string[]) => NodePresence
) {
  return dashboardReferences(layout).flatMap((reference) => {
    const state = presence(reference.source.node_path)
    if (state === 'present') return []
    return [
      state === 'missing'
        ? diagnostic(
            reference,
            'unknown_dashboard_node',
            'error',
            'The referenced workflow node does not exist.'
          )
        : diagnostic(
            reference,
            'unresolved_dashboard_link',
            'pending',
            'Open the linked workflow to verify this reference.'
          ),
    ]
  })
}

/** Check widget references using the same editable fields and outputs as the palette. */
export function dashboardReferenceDiagnostics(
  layout: DashboardDocument,
  workflow: WorkflowDocument,
  findDefinition: FindInputDefinition,
  runArtifacts?: ReadonlySet<string>
) {
  const references = dashboardReferences(layout)
  const controls = references.flatMap((reference) =>
    'configuration_path' in reference.source ? [reference.source] : []
  )
  const fields = new Map(
    dashboardFields(workflow, controls, findDefinition).flatMap(({ fields }) =>
      fields.map((field) => [dashboardInputKey(field.source), field] as const)
    )
  )
  const declaredFields = new Set(
    dashboardFields(workflow, controls, findDefinition, {
      includeOccupied: true,
    }).flatMap(({ fields }) =>
      fields.map(({ source }) => dashboardInputKey(source))
    )
  )
  const fileInputs = new Set(
    dashboardPortCatalog(workflow, findDefinition).flatMap(({ inputs }) =>
      inputs.flatMap((entry) =>
        entry.kind === 'file_input'
          ? [JSON.stringify(entry.source.node_path)]
          : []
      )
    )
  )
  const artifacts = new Set(
    dashboardArtifactCatalog(workflow, findDefinition).map(({ source }) =>
      dashboardArtifactKey(source)
    )
  )
  return references.flatMap((reference) => {
    const { source } = reference
    const node = dashboardNodeAtPath(workflow, source.node_path)
    if (!node)
      return [
        diagnostic(
          reference,
          'unknown_dashboard_node',
          'error',
          'The referenced workflow node does not exist.'
        ),
      ]
    const definition = findDefinition(node.type)
    if (reference.kind === 'linked_dashboard') return []
    if (reference.kind === 'file_input') {
      if (fileInputs.has(JSON.stringify(source.node_path))) return []
      return [
        diagnostic(
          reference,
          isDashboardFileNode(node)
            ? 'unavailable_dashboard_file_input'
            : 'invalid_dashboard_type',
          'error',
          isDashboardFileNode(node)
            ? 'This file node is not an editable input.'
            : 'This widget needs an input file node.'
        ),
      ]
    }
    if (
      reference.kind === 'input' ||
      reference.kind === 'slider' ||
      reference.kind === 'toggle'
    ) {
      const { configuration_path } = reference.source
      const key = dashboardInputKey(reference.source)
      const field = fields.get(key)
      if (!field) {
        if (declaredFields.has(key))
          return [
            diagnostic(
              reference,
              'dashboard_input_occupied',
              'error',
              'A graph connection supplies this input.'
            ),
          ]
        const leaf = parameterAtPath(
          node.configuration ?? {},
          configuration_path
        )
        const exposure =
          'configuration_exposures' in node &&
          node.configuration_exposures?.exposures.some(
            (entry) =>
              entry.input &&
              JSON.stringify(entry.path) === JSON.stringify(configuration_path)
          )
        if (
          !leaf &&
          (definition?.configuration_preview || !definition) &&
          exposure
        )
          return [
            diagnostic(
              reference,
              'dashboard_parameter_pending',
              'pending',
              'The configured template must supply this field.'
            ),
          ]
        return [
          diagnostic(
            reference,
            leaf
              ? 'unavailable_dashboard_input'
              : 'unknown_dashboard_parameter',
            'error',
            leaf
              ? 'The field is no longer exposed as a dashboard input.'
              : 'The referenced configuration field does not exist.'
          ),
        ]
      }
      if (
        (reference.kind === 'toggle' && field.kind !== 'boolean') ||
        (reference.kind === 'slider' &&
          (!(field.kind === 'number' || field.kind === 'integer') ||
            !validSliderRange(field, reference.start, reference.end)))
      )
        return [
          diagnostic(
            reference,
            'invalid_dashboard_type',
            'error',
            'The control does not match the field type or its range.'
          ),
        ]
      return []
    }
    if (reference.kind === 'value') {
      if (
        !definition ||
        (definition.outputs ?? []).some((index) => {
          const port = definition.arguments?.[index]
          return (
            reference.source.port ===
            (index === -1
              ? 'self'
              : (port?.port_id ?? port?.name ?? `arg-${index}`))
          )
        })
      )
        return []
      return [
        diagnostic(
          reference,
          'unknown_dashboard_output',
          'error',
          'The referenced value output does not exist.'
        ),
      ]
    }
    if (!('name' in source)) return []
    const key = dashboardArtifactKey(source)
    if (
      !artifacts.has(key) &&
      !runArtifacts?.has(key) &&
      (fileInputs.has(JSON.stringify(source.node_path)) ||
        definition?.node_type === NodeType.ELEMENTARY_CONSTRUCTOR ||
        definition?.node_type === NodeType.PRIMITIVE)
    )
      return [
        diagnostic(
          reference,
          'invalid_dashboard_type',
          'error',
          'The referenced node does not produce file artifacts.'
        ),
      ]
    const display = dashboardFileDisplay(source.name)
    if (
      reference.kind !== 'open_artifact' &&
      display &&
      reference.kind !== display
    )
      return [
        diagnostic(
          reference,
          'invalid_dashboard_type',
          'error',
          'The widget does not match the file type.'
        ),
      ]
    if (runArtifacts && !runArtifacts.has(key))
      return [
        diagnostic(
          reference,
          'dashboard_output_missing',
          'unavailable',
          'This run did not report the artifact.'
        ),
      ]
    if (!runArtifacts && !artifacts.has(key))
      return [
        diagnostic(
          reference,
          'dashboard_output_pending',
          'pending',
          'Verify this output when the producer reports its artifacts.'
        ),
      ]
    return []
  })
}

/** Leave existing incomplete dashboards editable while rejecting new broken references. */
export function newDashboardReferenceError(
  current: DashboardReferenceDiagnostic[],
  previous: DashboardReferenceDiagnostic[] = []
) {
  const existing = new Set(previous.map((entry) => JSON.stringify(entry)))
  return current.find(
    (entry) =>
      entry.severity === 'error' && !existing.has(JSON.stringify(entry))
  )
}
