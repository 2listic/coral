import { instancePortId } from '../../../protocol/dynamicPorts.mjs'
import { portName } from '../graph/handleIds'
import { parameterAtPath } from '../parameters/parameterPorts'
import type { FindInputDefinition } from '../parameters/dashboardFields'
import type {
  DashboardInputFile,
  WorkflowDocument,
} from '../types/executionService'
import {
  isSubGraphNodeDefinition,
  NodeType,
  ORCHESTRATOR_FILE_NODES,
  type LeanNodes,
  type NetworkEdge,
} from '../types/nodeTypes'
import type { ArtifactSource, DashboardValueSource } from './model'

type Graph = WorkflowDocument['workflow']
type Node = LeanNodes[string]
type Endpoint = { node: string; port: string }
type Path = { key: string; name: string }[]
type Output =
  | { kind: 'value'; source: DashboardValueSource; label: string }
  | {
      kind: 'file_output'
      source: ArtifactSource
      label: string
      nodeName: string
    }
  | { kind: 'file_input'; nodePath: string[]; label: string; optional: boolean }

export const isDashboardFileNode = (node: Node) =>
  ORCHESTRATOR_FILE_NODES.has(node.type) ||
  /^mock::(?:Generic|Local|Remote)File$/.test(node.type)
const keys = (path: Path) => path.map(({ key }) => key)
const field = (node: Node, name: string) =>
  node.configuration && parameterAtPath(node.configuration, [name])?.value

export function dashboardNodeAtPath(
  workflow: WorkflowDocument,
  path: string[]
) {
  return dashboardNodeContext(workflow, path)?.node
}

export function dashboardNodeContext(
  workflow: WorkflowDocument,
  path: string[]
) {
  let graph = workflow.workflow
  let linkedProfile: DashboardInputFile['linked_profile']
  for (const [index, id] of path.entries()) {
    const node = Object.entries(graph.nodes).find(
      ([key, node]) => (node.stable_id ?? key) === id
    )?.[1]
    if (!node) return
    if (index === path.length - 1) return { node, linkedProfile }
    if (!isSubGraphNodeDefinition(node)) return
    linkedProfile = node.value.linked_workflow?.backend_profile ?? linkedProfile
    graph = node.value.workflow
  }
}

/** Group output and file widgets by the canvas level that owns the visible port. */
export function dashboardOutputSections(
  workflow: WorkflowDocument,
  findDefinition: FindInputDefinition
) {
  const sections: { path: Path; items: Output[] }[] = []
  const producers = new Map<string, string[]>()

  function resolvePort(
    direction: 'inputs' | 'outputs',
    node: Node | undefined,
    id: string,
    parents: string[],
    port: string | number | undefined
  ): string[] {
    const path = [...parents, node?.stable_id ?? id]
    if (!node || !isSubGraphNodeDefinition(node)) return path
    const index =
      typeof port === 'number'
        ? port
        : port === undefined
          ? -1
          : (node.group_ports?.[direction].indexOf(port) ?? -1)
    const child = node.group_bindings?.[direction][index]
    if (!child) return path
    const inner = Object.entries(node.value.workflow.nodes).find(
      ([key, entry]) => (entry.stable_id ?? key) === child.node
    )
    if (!inner) return path
    const [key, entry] = inner
    return resolvePort(direction, entry, key, path, child.port)
  }

  function collectProducers(graph: Graph, parents: string[]) {
    for (const edge of Object.values(graph.edges)) {
      const target = resolvePort(
        'inputs',
        graph.nodes[edge.target],
        String(edge.target),
        parents,
        edge.target_handle ?? edge.target_input
      )
      producers.set(
        JSON.stringify(target),
        resolvePort(
          'outputs',
          graph.nodes[edge.source],
          String(edge.source),
          parents,
          edge.source_handle ?? edge.source_output
        )
      )
    }
    for (const [key, node] of Object.entries(graph.nodes)) {
      if (isSubGraphNodeDefinition(node))
        collectProducers(node.value.workflow, [
          ...parents,
          node.stable_id ?? key,
        ])
    }
  }
  collectProducers(workflow.workflow, [])

  function collect(
    graph: Graph,
    path: Path,
    covered: Endpoint[],
    exposed?: Endpoint
  ): Output[] {
    const edges = Object.values(graph.edges)
    return Object.entries(graph.nodes).flatMap(([key, node]): Output[] => {
      const id = node.stable_id ?? key
      if (exposed && exposed.node !== id) return []
      const visible = (port: string) =>
        (!exposed || exposed.port === port) &&
        !covered.some((binding) => binding.node === id && binding.port === port)
      const name = node.name || node.type
      const pathToNode = [...path, { key: id, name }]
      if (isSubGraphNodeDefinition(node)) {
        return (node.group_bindings?.outputs ?? []).flatMap(
          (binding, index) => {
            const alias = node.group_ports?.outputs[index]
            return alias && visible(alias)
              ? collect(node.value.workflow, pathToNode, [], binding).filter(
                  (item) =>
                    item.kind !== 'value' ||
                    !hasOutputEdge(edges, key, index, alias)
                )
              : []
          }
        )
      }

      const definition = findDefinition(node.type)
      if (isDashboardFileNode(node)) {
        const label = node.name || definition?.display_name || name
        const port = definition?.arguments?.[definition.outputs?.[0] ?? -1]
        if (!visible(port?.port_id ?? port?.name ?? 'Read by')) return []
        const nodePath = keys(pathToNode)
        const producer = producers.get(JSON.stringify(nodePath))
        if (field(node, 'output_file') === 'true' || producer) {
          const filename = field(node, 'path')?.replace(
            /^\{(?:workdir|workflowdir|rundir)\}\//,
            ''
          )
          return filename
            ? [
                {
                  kind: 'file_output',
                  source: { node_path: producer ?? nodePath, name: filename },
                  label,
                  nodeName: label,
                },
              ]
            : []
        }
        return field(node, 'input_file') === 'true'
          ? [
              {
                kind: 'file_input',
                nodePath,
                label,
                optional: field(node, 'optional') === 'true',
              },
            ]
          : []
      }
      // Executable outputs declared directly on a stage can also be
      // forwarded without an intervening File node.
      if (exposed && visible(exposed.port)) {
        const output = node.file_outputs?.find(
          (entry, index) =>
            instancePortId(entry, 'outputs', index) === exposed.port
        )
        const fixed = definition?.outputs
          ?.map((index) => definition.arguments?.[index])
          .find(
            (argument) => (argument?.port_id ?? argument?.name) === exposed.port
          )
        const filename =
          (typeof output === 'string' ? output : output?.path) ??
          fixed?.file_path
        if (filename) {
          return [
            {
              kind: 'file_output',
              source: { node_path: keys(pathToNode), name: filename },
              label: `${name} · ${filename}`,
              nodeName: name,
            },
          ]
        }
      }
      if (
        definition?.node_type !== NodeType.ELEMENTARY_CONSTRUCTOR &&
        definition?.node_type !== NodeType.PRIMITIVE
      )
        return []
      return (definition.outputs ?? []).flatMap((index, ordinal) => {
        const argument = definition.arguments?.[index]
        const port = portName(definition, 'outputs', ordinal)
        return visible(port) && !hasOutputEdge(edges, key, ordinal, port)
          ? [
              {
                kind: 'value',
                source: { node_path: keys(pathToNode), port },
                label: `${name} · ${argument?.name ?? port}`,
              },
            ]
          : []
      })
    })
  }

  function visit(graph: Graph, path: Path, covered: Endpoint[]) {
    const items = collect(graph, path, covered)
    if (items.length) sections.push({ path, items })
    for (const [key, node] of Object.entries(graph.nodes)) {
      if (!isSubGraphNodeDefinition(node)) continue
      visit(
        node.value.workflow,
        [...path, { key: node.stable_id ?? key, name: node.name || node.type }],
        node.group_bindings?.outputs ?? []
      )
    }
  }
  visit(workflow.workflow, [], [])
  return sections
}

const hasOutputEdge = (
  edges: NetworkEdge[],
  node: string,
  ordinal: number,
  port: string
) =>
  edges.some(
    (edge) =>
      String(edge.source) === node &&
      (edge.source_handle !== undefined
        ? edge.source_handle === port
        : edge.source_output === ordinal)
  )
