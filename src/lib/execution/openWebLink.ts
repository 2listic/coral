import { toastState } from '../stores/toastsStore.svelte'

/** Keep ordinary browser links in the web client and route desktop clicks through main. */
export async function openWebLink(event: MouseEvent, href: string) {
  if (!window.electron) return
  event.preventDefault()
  try {
    await window.electron.invoke('open-web-link', href)
  } catch {
    toastState.add({
      message: 'Could not open the link in your browser.',
      type: 'error',
    })
  }
}
