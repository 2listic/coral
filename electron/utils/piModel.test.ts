import { describe, expect, it } from 'vitest'
import { piModelLabel } from './piModel'

describe('piModelLabel', () => {
  it('labels a configured model by provider and id', () => {
    expect(
      piModelLabel({
        provider: 'anthropic',
        id: 'claude-sonnet-5-5',
        api: 'anthropic-messages',
      })
    ).toBe('anthropic/claude-sonnet-5-5')
  })

  it('treats a missing model and the placeholder of an empty profile as none', () => {
    expect(piModelLabel(undefined)).toBeUndefined()
    expect(
      piModelLabel({ provider: 'unknown', id: 'unknown', api: 'unknown' })
    ).toBeUndefined()
  })
})
