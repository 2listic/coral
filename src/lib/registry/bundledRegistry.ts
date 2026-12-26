import { canvasRegistry } from '../../../protocol/registry.mjs'
import published from '../data/defaultNodes.json'
import { filterValidNodes } from './registryValidator'

export const bundledBackend = published.__backend

/**
 * Load the published offline registry into the canvas with CORAL type matching.
 * @returns Fresh node definitions without the service metadata.
 */
export function bundledCanvasNodes() {
  const [nodes] = filterValidNodes(canvasRegistry(published))
  return nodes
}
