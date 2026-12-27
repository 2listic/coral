import { createRequire } from 'node:module'
import { afterEach, beforeEach, test, vi } from 'vitest'
import { browserMock } from './browserMock'

const { registerConformance } = createRequire(import.meta.url)(
  '../../../backends/conformance/scenarios/scenarios.cjs'
)

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

registerConformance(test, 'Browser mock', () => ({
  required: ['describe', 'validate', 'submit', 'status', 'outputs', 'artifact'],
  exchange: browserMock('starter').exchange,
  artifactGraph: () => browserMock('sampling').example,
  advance: async () => vi.advanceTimersByTime(600),
}))
