import type { Viewport } from '@xyflow/system'

const savedViewports = new Map<string, Viewport>()

/** The last canvas viewport for each graph in the current workflow. */
export const graphViewportState = {
  get(scope: string): Viewport | undefined {
    return savedViewports.get(scope)
  },
  save(scope: string, viewport: Viewport): void {
    savedViewports.set(scope, { ...viewport })
  },
  clear(): void {
    savedViewports.clear()
  },
}
