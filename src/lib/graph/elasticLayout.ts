import type { Edge, InternalNode, Node, XYPosition } from '@xyflow/svelte'
import ELK, { type ElkNode, type ElkPort } from 'elkjs/lib/elk.bundled.js'
import { getNodeHeight, getNodeWidth } from './autoLayout'

type Side = 'source' | 'target'
type HandleBounds = NonNullable<InternalNode['internals']['handleBounds']>
type Route = XYPosition[]
type Segment = [XYPosition, XYPosition]

const elk = new ELK()
const portSides = { top: 'NORTH', right: 'EAST', bottom: 'SOUTH', left: 'WEST' }

function port(
  id: string,
  side: Side,
  handleId: string | null | undefined,
  width: number,
  height: number,
  bounds?: HandleBounds
): ElkPort {
  const handles = bounds?.[side] ?? []
  const handle =
    handleId == null
      ? handles[0]
      : handles.find((candidate) => candidate.id === handleId)
  const position = handle?.position ?? (side === 'source' ? 'right' : 'left')
  const horizontal = position === 'left' || position === 'right'
  return {
    id,
    width: 0,
    height: 0,
    x: horizontal
      ? position === 'left'
        ? 0
        : width
      : handle
        ? handle.x + handle.width / 2
        : width / 2,
    y: horizontal
      ? handle
        ? handle.y + handle.height / 2
        : height / 2
      : position === 'top'
        ? 0
        : height,
    layoutOptions: { 'elk.port.side': portSides[position] },
  }
}

function graphFor(
  nodes: Node[],
  edges: Edge[],
  handles: ReadonlyMap<string, HandleBounds>,
  direction: string,
  spacing: number
): ElkNode {
  const children = new Map<string, ElkNode>(
    nodes.map((node) => [
      node.id,
      {
        id: JSON.stringify(['node', node.id]),
        width: getNodeWidth(node),
        height: getNodeHeight(node),
        ports: [],
        layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
      },
    ])
  )
  const usedPorts = new Set<string>()
  const endpoint = (edge: Edge, side: Side) => {
    const nodeId = edge[side]
    const node = children.get(nodeId)!
    const handle = side === 'source' ? edge.sourceHandle : edge.targetHandle
    const id = JSON.stringify(['port', nodeId, side, handle ?? null])
    if (!usedPorts.has(id)) {
      node.ports!.push(
        port(id, side, handle, node.width!, node.height!, handles.get(nodeId))
      )
      usedPorts.add(id)
    }
    return id
  }
  return {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction,
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': String(spacing),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(spacing * 2),
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.randomSeed': '1',
    },
    children: [...children.values()],
    edges: edges
      .filter((edge) => children.has(edge.source) && children.has(edge.target))
      .map((edge) => ({
        id: JSON.stringify(['edge', edge.id]),
        sources: [endpoint(edge, 'source')],
        targets: [endpoint(edge, 'target')],
      })),
  }
}

const segments = (route: Route): Segment[] =>
  route.slice(1).map((point, index) => [route[index], point])

function crosses([a, b]: Segment, [c, d]: Segment) {
  const orientation = (p: XYPosition, q: XYPosition, r: XYPosition) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  return (
    orientation(a, b, c) * orientation(a, b, d) < 0 &&
    orientation(c, d, a) * orientation(c, d, b) < 0
  )
}

function score(layout: ElkNode) {
  const paths = (layout.edges ?? []).map((edge) =>
    (edge.sections ?? []).flatMap((section) =>
      segments([
        section.startPoint,
        ...(section.bendPoints ?? []),
        section.endPoint,
      ])
    )
  )
  let crossings = 0
  for (const [index, path] of paths.entries()) {
    for (const other of paths.slice(0, index)) {
      for (const segment of path)
        for (const candidate of other)
          crossings += Number(crosses(segment, candidate))
    }
  }
  return { crossings, area: (layout.width ?? 0) * (layout.height ?? 0) }
}

/** Use the fewest proper crossings, breaking ties by the drawing area. */
export async function applyElasticLayout(
  nodes: Node[],
  edges: Edge[],
  handles: ReadonlyMap<string, HandleBounds> = new Map()
): Promise<Node[]> {
  if (!nodes.length) return nodes
  const candidates = []
  for (const direction of ['RIGHT', 'DOWN']) {
    for (const spacing of [24, 36]) {
      const layout = await elk.layout(
        graphFor(nodes, edges, handles, direction, spacing)
      )
      candidates.push({ layout, ...score(layout) })
    }
  }
  const { layout } = candidates.sort(
    (a, b) => a.crossings - b.crossings || a.area - b.area
  )[0]
  const positions = new Map(
    (layout.children ?? []).map((node) => [node.id, { x: node.x!, y: node.y! }])
  )
  return nodes.map((node) => ({
    ...node,
    position: positions.get(JSON.stringify(['node', node.id]))!,
  }))
}
