import { normalizeWorkspacePath } from '../utils/workspacePath'

/**
 * Builds a visualizer deep link without loading the reactive settings store.
 * @param visualizerUrl - Base URL of the visualizer service.
 * @param fileName - Dataset name under the visualizer's shared data directory.
 * @param action - Whether to open the result or download the file.
 * @returns URL that accesses the requested file.
 * @throws Error when the visualizer URL or filename is invalid.
 */
export const buildVtkVisualizerUrl = (
  visualizerUrl: string,
  fileName: string,
  action: 'open' | 'download' = 'open'
): string => {
  if (!visualizerUrl.trim()) {
    throw new Error('A VTK visualizer URL is required')
  }
  const path = fileName.trim().replace(/^\{(?:workdir|workflowdir)\}\//, '')
  if (/[{}]/.test(path)) {
    throw new Error(
      'The visualizer needs a dataset path relative to its shared data directory'
    )
  }
  const relativeFileName = normalizeWorkspacePath(path)
  const baseUrl = visualizerUrl.endsWith('/')
    ? visualizerUrl
    : `${visualizerUrl}/`
  const url = new URL(`api/${action}`, baseUrl)
  url.searchParams.set('file', relativeFileName)
  return url.toString()
}
