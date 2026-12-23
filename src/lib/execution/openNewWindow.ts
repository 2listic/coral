import { toastState } from '../stores/toastsStore.svelte'

/**
 * Opens a new browser window with the specified URL.
 * @param url - The URL to open in the new window
 * @returns Whether the URL passed validation and was handed off
 */
export async function openNewWindow(url: string): Promise<boolean> {
  try {
    if (!window.electron) {
      const target = new URL(url)
      if (
        !['http:', 'https:'].includes(target.protocol) ||
        target.username ||
        target.password
      )
        throw new Error('Expected an HTTP(S) viewer URL without credentials.')
      const link = document.createElement('a')
      link.href = target.href
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.click()
      return true
    }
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
