let pending = $state<{ id: number; label: string }[]>([])
let sequence = 0

export const canvasActivityState = {
  get label() {
    return pending.at(-1)?.label
  },

  async track<T>(
    label: string,
    action: () => Promise<T>,
    signal?: AbortSignal
  ): Promise<T> {
    const id = ++sequence
    if (!signal?.aborted) pending = [...pending, { id, label }]
    const finish = () => {
      pending = pending.filter((operation) => operation.id !== id)
    }
    signal?.addEventListener('abort', finish, { once: true })
    try {
      return await action()
    } finally {
      signal?.removeEventListener('abort', finish)
      finish()
    }
  },
}
