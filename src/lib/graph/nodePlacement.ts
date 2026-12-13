type Point = { x: number; y: number }
type Size = { width?: number; height?: number }
type PlacementNode = Size & {
  position: Point
  measured?: Size
  origin?: readonly [number, number]
}

export const DEFAULT_NODE_WIDTH = 240
export const DEFAULT_NODE_HEIGHT = 120
const NODE_CLEARANCE = 24

export function defaultNodePosition(index: number): Point {
  return { x: index * 100, y: index * 100 }
}

function nodeBounds(node: PlacementNode) {
  const width = node.width ?? node.measured?.width ?? DEFAULT_NODE_WIDTH
  const height = node.height ?? node.measured?.height ?? DEFAULT_NODE_HEIGHT
  const [originX, originY] = node.origin ?? [0, 0]
  return {
    x: node.position.x - width * originX,
    y: node.position.y - height * originY,
    width,
    height,
  }
}

/** Workflow documents use top-left coordinates, regardless of the drag origin. */
export function topLeftNodePosition(node: PlacementNode): Point {
  const { x, y } = nodeBounds(node)
  return { x, y }
}

/** Place only the new node, in canvas units, leaving room around existing nodes. */
export function nearestFreePosition(
  node: PlacementNode,
  occupied: readonly PlacementNode[]
): Point {
  const bounds = nodeBounds(node)
  // Each rectangle below contains top-left positions that would overlap a
  // neighbor. A nearest valid position is on one or two of their boundaries.
  const blocked = occupied.map((neighbor) => {
    const other = nodeBounds(neighbor)
    return {
      left: other.x - bounds.width - NODE_CLEARANCE,
      right: other.x + other.width + NODE_CLEARANCE,
      top: other.y - bounds.height - NODE_CLEARANCE,
      bottom: other.y + other.height + NODE_CLEARANCE,
    }
  })
  const overlaps = (x: number, y: number) =>
    blocked.some(
      ({ left, right, top, bottom }) =>
        x > left && x < right && y > top && y < bottom
    )
  if (!overlaps(bounds.x, bounds.y)) return node.position

  const nearestFirst = (values: number[], origin: number) =>
    [...new Set([origin, ...values])].sort(
      (a, b) => Math.abs(a - origin) - Math.abs(b - origin)
    )
  const xs = nearestFirst(
    blocked.flatMap(({ right, left }) => [right, left]),
    bounds.x
  )
  const ys = nearestFirst(
    blocked.flatMap(({ bottom, top }) => [bottom, top]),
    bounds.y
  )
  let distance = Infinity
  let best: Point = bounds
  for (const x of xs) {
    if (Math.abs(x - bounds.x) >= distance) break
    for (const y of ys) {
      const offset = Math.hypot(x - bounds.x, y - bounds.y)
      if (offset >= distance) break
      if (!overlaps(x, y)) {
        best = { x, y }
        distance = offset
        break
      }
    }
  }
  return {
    x: node.position.x + (best.x - bounds.x),
    y: node.position.y + (best.y - bounds.y),
  }
}
