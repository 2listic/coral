import { afterEach, expect, it, vi } from 'vitest'
import { openWebLink } from './openWebLink'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('leaves web navigation to the browser and routes desktop links through main', async () => {
  const preventDefault = vi.fn()
  const event = { preventDefault } as unknown as MouseEvent
  const href = 'https://example.org/schema'
  vi.stubGlobal('window', {})
  await openWebLink(event, href)
  expect(preventDefault).not.toHaveBeenCalled()

  const invoke = vi.fn()
  vi.stubGlobal('window', { electron: { invoke } })
  await openWebLink(event, href)
  expect(preventDefault).toHaveBeenCalledOnce()
  expect(invoke).toHaveBeenCalledExactlyOnceWith('open-web-link', href)
})
