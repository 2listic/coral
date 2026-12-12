import { toastState } from '../stores/toastsStore.svelte'

/**
 * Opens a new browser window with the specified URL.
 * @param url - The URL to open in the new window
 * @returns Whether the desktop accepted the URL
 */
export async function openNewWindow(url: string): Promise<boolean> {
  try {
    const result = await window.electron.invoke('open-external-url', url)
    if (result.success) {
      toastState.add({ message: 'New window opened' })
      return true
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
  return false
}
