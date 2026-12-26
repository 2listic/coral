import { describe, expect, it } from 'vitest'
import {
  checkRegistryConfiguration,
  registryConfigurationValidator,
} from '../../protocol/client/registryConfiguration'

const schema = {
  type: 'object',
  properties: { label: { properties: { value: { const: 'valid' } } } },
}
const configured = (value: string) => ({
  configuration: { label: { value } },
  configuration_schema: schema,
})
const validator = registryConfigurationValidator

describe('registry configuration checks', () => {
  it('omits a bad template and preserves other types, diagnostics and the digest', () => {
    const raw = {
      __backend: {
        id: 'mock',
        registry_digest: 'server-digest',
        unavailable_targets: { offline: 'Not installed' },
        ...configured('valid'),
      },
      healthy: configured('valid'),
      bad: configured('wrong'),
      untyped: {},
    }
    const accepted = checkRegistryConfiguration(raw, validator())

    expect(accepted).not.toHaveProperty('bad')
    expect(accepted).toMatchObject({
      healthy: raw.healthy,
      untyped: {},
      __backend: {
        registry_digest: 'server-digest',
        unavailable_targets: {
          offline: 'Not installed',
          bad: expect.stringContaining('configuration/label/value'),
        },
      },
    })
    expect(raw).toHaveProperty('bad')
  })

  it('rejects a root configuration that fails its schema', () => {
    expect(() =>
      checkRegistryConfiguration(
        { __backend: { id: 'mock', ...configured('wrong') } },
        validator()
      )
    ).toThrow('mock: configuration/label/value')
  })

  it('isolates nested types and removes a delegated node with a bad root', () => {
    const accepted = checkRegistryConfiguration(
      {
        __backend: { id: 'mock' },
        delegated: {
          value: {
            registry: {
              __backend: { id: 'child', ...configured('valid') },
              healthy: configured('valid'),
              bad: configured('wrong'),
            },
          },
        },
        broken: {
          value: {
            registry: { __backend: { id: 'broken', ...configured('wrong') } },
          },
        },
      },
      validator()
    )
    expect(accepted).not.toHaveProperty('broken')
    expect(accepted.delegated.value.registry).not.toHaveProperty('bad')
    expect(accepted).toMatchObject({
      __backend: {
        unavailable_targets: { broken: expect.stringContaining('broken:') },
      },
      delegated: {
        value: {
          registry: {
            healthy: configured('valid'),
            __backend: {
              unavailable_targets: { bad: expect.stringContaining('/label/') },
            },
          },
        },
      },
    })
  })

  it('filters node-only progress batches before display', () => {
    expect(
      checkRegistryConfiguration(
        { healthy: configured('valid'), bad: configured('wrong') },
        validator()
      )
    ).toEqual({ healthy: configured('valid') })
  })

  it('checks published choices against keys from the same configuration', () => {
    const configuration_schema = {
      properties: {
        queue: {
          properties: {
            value: { type: 'string', 'x-coral-keys-of': ['Queues'] },
          },
        },
      },
    }
    const template = (value: string) => ({
      configuration_schema,
      configuration: { queue: { value }, Queues: { short: {}, long: {} } },
    })
    const checked = checkRegistryConfiguration(
      { available: template('short'), missing: template('retired') },
      validator()
    )
    expect(checked).toHaveProperty('available')
    expect(checked).not.toHaveProperty('missing')
  })
})
