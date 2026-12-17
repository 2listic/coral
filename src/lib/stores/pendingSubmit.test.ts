import { expect, it, vi } from 'vitest'

it('recovers the accepted consent and key after reloading the renderer', async () => {
  const entries = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  })
  try {
    const { pendingSubmit } = await import('./pendingSubmit')
    const original = await pendingSubmit('service', { a: 1, b: 2 }, 'offer')
    vi.resetModules()
    const { pendingSubmit: reopen } = await import('./pendingSubmit')
    const retry = await reopen('service', { b: 2, a: 1 })
    expect(retry).toMatchObject({ key: original.key, consent: 'offer' })
    const independent = await reopen('service', { a: 2 })
    expect(independent.key).not.toBe(retry.key)
    retry.acknowledge()
    expect((await reopen('service', { a: 1, b: 2 })).key).not.toBe(original.key)
  } finally {
    vi.unstubAllGlobals()
  }
})
