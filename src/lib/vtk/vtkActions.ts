import { frontendSettingsState } from '../stores/frontendSettings.svelte'
import { toastState } from '../stores/toastsStore.svelte'
import { openNewWindow } from '../execution/openNewWindow'
import { buildVtkVisualizerUrl } from './vtkVisualizerUrl'

/**
 * Opens a VTK file in the configured coral-visualizer.
 *
 * @param fileName - The dataset path, relative to the visualizer data directory.
 * @returns Resolves once the window opened or the failure was reported.
 */
export const openVtkFile = async (fileName: string): Promise<void> => {
  try {
    if (!frontendSettingsState.visualizerUrl) {
      throw new Error('Set the visualizer URL in Frontend Settings')
    }
    await openNewWindow(
      buildVtkVisualizerUrl(frontendSettingsState.visualizerUrl, fileName)
    )
  } catch (error) {
    toastState.add({
      message:
        error instanceof Error
          ? error.message
          : 'Failed to open the VTK visualizer',
      type: 'error',
    })
  }
}
