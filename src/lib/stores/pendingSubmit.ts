/** Persist a retry key before contacting the backend. Several open workflows can
 * each have an unacknowledged submit, including an accepted partial run. */
export async function pendingSubmit(
  backend: string,
  request: unknown,
  consent?: string
) {
  const serialized = JSON.stringify([backend, request], (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]])
        )
      : value
  )
  const hash = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized))
  )
  const storageKey =
    'dealiix.submit.' +
    Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
  const saved = localStorage.getItem(storageKey)
  const prior: { key: string; consent?: string } | null = saved
    ? JSON.parse(saved)
    : null
  const attempt =
    prior && (!consent || prior.consent === consent)
      ? prior
      : { key: crypto.randomUUID(), consent }
  const record = JSON.stringify(attempt)
  localStorage.setItem(storageKey, record)
  return {
    ...attempt,
    acknowledge() {
      if (localStorage.getItem(storageKey) === record)
        localStorage.removeItem(storageKey)
    },
  }
}
