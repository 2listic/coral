import type { FrontendPreferences } from '../types/frontendSettings'

interface Toast {
  id: number
  type: 'success' | 'error' | 'warning' | 'info'
  dismissible: boolean
  timeout: number
  message: string
}

type DurationPreferences = Pick<
  FrontendPreferences,
  'Success notification duration (ms)' | 'Error notification duration (ms)'
>

let toasts = $state<Toast[]>([])
let nextId = 0
let successDuration: number | undefined
let errorDuration: number | undefined

function notificationDuration(milliseconds: string | undefined) {
  const duration = Number(milliseconds)
  return Number.isInteger(duration) && duration >= 1 && duration <= 300_000
    ? duration
    : undefined
}

export const toastState = {
  useFrontendDurations(preferences: DurationPreferences) {
    successDuration = notificationDuration(
      preferences['Success notification duration (ms)']?.value
    )
    errorDuration = notificationDuration(
      preferences['Error notification duration (ms)']?.value
    )
  },
  /**
   * Removes a toast from the queue by ID.
   * @param id - The ID of the toast to remove.
   */
  dismiss(id: number) {
    const newToasts = toasts.filter((t) => {
      return t.id !== id
    })
    toasts = newToasts
  },
  /**
   * Queues a notification. A configured success or error duration overrides
   * timed notifications of that type. A zero timeout still requires dismissal.
   */
  add(toast: Partial<Toast> & { message: string }) {
    const id = ++nextId
    const type = toast.type ?? 'success'
    // Warnings linger as long as errors: they report something the user has to act on.
    const timeoutDefault = type === 'error' || type === 'warning' ? 10000 : 5000
    const configured =
      type === 'success'
        ? successDuration
        : type === 'error'
          ? errorDuration
          : undefined
    const timeout =
      toast.timeout === 0 ? 0 : (configured ?? toast.timeout ?? timeoutDefault)
    const newToast = { dismissible: true, ...toast, id, type, timeout }
    toasts.push(newToast)

    if (newToast.timeout) {
      setTimeout(() => this.dismiss(id), newToast.timeout)
    }
  },
  /**
   * Looks up a toast by ID without removing it.
   * @param id - The ID of the toast to find.
   * @returns The matching toast, or `undefined` if not found.
   */
  getToast(id: number) {
    return toasts.find((toast) => toast.id === id)
  },
  /** The reactive list of active toasts, consumed by `ToastsWrapper.svelte`. */
  get current() {
    return toasts
  },
}
