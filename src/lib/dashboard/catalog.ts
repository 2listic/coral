import type { WorkflowDocument } from '../types/executionService'
import {
  dashboardInputSections,
  type DashboardField,
  type FindInputDefinition,
} from '../parameters/dashboardFields'
import { dashboardOutputSections } from './workflowPorts'
import {
  declaredArtifacts,
  type ArtifactSource,
  type DashboardInputSource,
  type DashboardValueSource,
} from './model'

type DashboardCatalogInput =
  | {
      kind: 'inputs'
      fields: DashboardInputSource[]
      field: DashboardField
      label: string
    }
  | {
      kind: 'file_input'
      source: { node_path: string[] }
      label: string
      optional: boolean
    }

type DashboardCatalogOutput =
  | { kind: 'file'; source: ArtifactSource; label: string }
  | { kind: 'value'; source: DashboardValueSource; label: string }

/** Build the dashboard palette in canvas order, including empty ancestor sections. */
export function dashboardPortCatalog(
  workflow: WorkflowDocument,
  findDefinition: FindInputDefinition,
  outputSections = dashboardOutputSections(workflow, findDefinition)
) {
  const sections = new Map<
    string,
    {
      path: { key: string; name: string }[]
      inputs: DashboardCatalogInput[]
      outputs: DashboardCatalogOutput[]
    }
  >()
  const section = (path: { key: string; name: string }[]) => {
    const key = JSON.stringify(path.map((part) => part.key))
    let found = sections.get(key)
    if (!found) {
      if (path.length) section(path.slice(0, -1))
      found = { path, inputs: [], outputs: [] }
      sections.set(key, found)
    }
    return found
  }
  for (const { path, groups } of dashboardInputSections(
    workflow,
    findDefinition
  )) {
    const scope = path.length
      ? path.map(({ name }) => name).join(' / ') + ' / '
      : ''
    for (const { name, fields } of groups) {
      for (const field of fields) {
        section(path).inputs.push({
          kind: 'inputs',
          fields: [field.source],
          field,
          label: `${name.slice(scope.length)} · ${field.label}`,
        })
      }
    }
  }
  for (const { path, items } of outputSections) {
    for (const item of items) {
      if (item.kind === 'file_input')
        section(path).inputs.push({
          kind: 'file_input',
          source: { node_path: item.nodePath },
          optional: item.optional,
          label: item.label,
        })
      else if (item.kind === 'file_output')
        section(path).outputs.push({
          kind: 'file',
          source: item.source,
          label: item.label,
        })
      else section(path).outputs.push(item)
    }
  }
  const ordered = [...sections].map(([key, value]) => ({ key, ...value }))
  const children = new Map<string, typeof ordered>()
  for (const entry of ordered) {
    const key = JSON.stringify(entry.path.slice(0, -1).map(({ key }) => key))
    if (!entry.path.length) continue
    const siblings = children.get(key) ?? []
    siblings.push(entry)
    children.set(key, siblings)
  }
  const flatten = (parents: typeof ordered): typeof ordered =>
    parents.flatMap((entry) => [
      entry,
      ...flatten(children.get(entry.key) ?? []),
    ])
  return flatten(ordered.filter((entry) => entry.path.length === 0))
}

/** Find both direct executable outputs and files referenced via graph connections. */
export function dashboardArtifactCatalog(
  workflow: WorkflowDocument,
  findDefinition: FindInputDefinition,
  outputSections = dashboardOutputSections(workflow, findDefinition)
) {
  const files = declaredArtifacts(workflow.workflow, findDefinition)
  const key = ({ node_path, name }: ArtifactSource) =>
    JSON.stringify([node_path, name])
  const bySource = new Map(files.map((file) => [key(file.source), file]))
  for (const { path, items } of outputSections) {
    for (const item of items) {
      if (item.kind !== 'file_output') continue
      bySource.set(key(item.source), {
        source: item.source,
        label: [
          ...path.map(({ name }) => name),
          item.nodeName,
          item.source.name,
        ].join(' / '),
        nodeName: item.nodeName,
      })
    }
  }
  return [...bySource.values()]
}
