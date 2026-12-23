import { afterEach, expect, it, vi } from 'vitest'
import { isPagesDemo } from './browserTransport'

const accepts = (path: string, origin = 'https://2listic.github.io') =>
  isPagesDemo(new URL(path, origin))

afterEach(() => vi.unstubAllEnvs())

it('only pairs production builds at the official demo path', () => {
  vi.stubEnv('VITE_CORAL_PREVIEW_PR', '')
  expect(accepts('/coral/demo/')).toBe(true)
  expect(accepts('/coral/pr377/demo/')).toBe(false)
})

it('only pairs a preview at its own Pages path', () => {
  vi.stubEnv('VITE_CORAL_PREVIEW_PR', '377')
  expect(accepts('/coral/pr377/demo/')).toBe(true)
  expect(accepts('/coral/pr377/demo/', 'https://other.invalid')).toBe(false)
  expect(accepts('/coral/pr378/demo/')).toBe(false)
  expect(accepts('/coral/demo/')).toBe(false)
  expect(accepts('/coral/pr377/demo/other/')).toBe(false)
})
