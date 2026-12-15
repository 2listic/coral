import { toastState } from '../stores/toastsStore.svelte'

/**
 * Opens a new browser window with the specified URL.
 * @param url - The URL to open in the new window
 * @returns Resolves when the operation is complete
 * @throws Will display error messages via toast notifications if opening fails
 */
export async function openNewWindow(url: string): Promise<void> {
  try {
    const result = await window.electron.invoke('open-external-url', url)
    if (result.success) {
      toastState.add({ message: 'New window opened' })
    } else {
      toastState.add({
        message: `Failed to open new window: ${result.error}`,
        type: 'error',
      })
    }
  } catch (error) {
    toastState.add({
      message: `Failed to open new window: ${error}`,
      type: 'error',
    })
  }
}
