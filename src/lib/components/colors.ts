import { NodeType } from '../types/nodeTypes'

export const fallbackColor = 'gray'

export const nodeColors = {
  [NodeType.ELEMENTARY_CONSTRUCTOR]: 'yellowgreen',
  [NodeType.EMPTY_CONSTRUCTOR]: fallbackColor,
  [NodeType.CONSTRUCTOR]: fallbackColor,
  [NodeType.ABSTRACT]: fallbackColor,
  [NodeType.VOID_METHOD]: 'skyblue',
  [NodeType.VOID_CONST_METHOD]: 'skyblue',
  [NodeType.METHOD]: 'skyblue',
  [NodeType.CONST_METHOD]: 'skyblue',
  [NodeType.VOID_FUNCTION]: 'skyblue',
  [NodeType.FUNCTION]: 'skyblue',
  [NodeType.NETWORK]: 'darkorchid',
  [NodeType.OVERLOAD]: 'skyblue',
  [NodeType.PRIMITIVE]: 'yellowgreen',
}

export function nodeColor(type: string) {
  return Object.hasOwn(nodeColors, type)
    ? nodeColors[type as keyof typeof nodeColors]
    : fallbackColor
}

/** Border colours of the dashboard palette's tiles, by kind of tile. */
export const dashboardTileColors = {
  layout: 'darkorchid',
  widget: '#c2410c',
  port: 'skyblue',
}
