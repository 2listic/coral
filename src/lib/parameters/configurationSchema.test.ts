import { describe, expect, it } from 'vitest'
import {
  allowsConfigurationEntry,
  assertConfiguration,
  configurationEntryRules,
} from './configurationSchema'

const setting = {
  value: '2',
  default_value: '1',
  documentation: '',
  editor: { kind: 'integer' },
}
const schema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    Hosts: {
      type: 'object',
      additionalProperties: false,
      patternProperties: { '^[a-z]+$': { $ref: '#/$defs/host' } },
    },
  },
  $defs: {
    host: {
      type: 'object',
      title: 'Host',
      required: ['slots'],
      additionalProperties: false,
      properties: {
        slots: {
          type: 'object',
          properties: { value: { pattern: '^[1-9][0-9]*$' } },
        },
      },
    },
  },
}

describe('registry configuration schema', () => {
  it('validates every leaf and keeps the general fallback', () => {
    const tree = { Hosts: { work: { slots: { ...setting, value: '0' } } } }
    expect(() => assertConfiguration(tree)).not.toThrow()
    expect(() => assertConfiguration(tree, schema)).toThrow(
      'Hosts / work / slots / value'
    )
    expect(() =>
      assertConfiguration({ Hosts: { work: { slots: setting } } }, schema)
    ).not.toThrow()
    expect(() => assertConfiguration({ bogus: setting }, schema)).toThrow(
      'bogus'
    )
  })

  it('limits entries in each context and lets the user finish a new section', () => {
    expect(
      configurationEntryRules(schema, ['Hosts', 'work']).map(({ name }) => name)
    ).toEqual(['slots'])
    expect(
      allowsConfigurationEntry(schema, { Hosts: {} }, ['Hosts'], 'work', {})
    ).toBe(true)
    expect(
      allowsConfigurationEntry(schema, { Hosts: {} }, ['Hosts'], 'work 1', {})
    ).toBe(false)
    expect(
      allowsConfigurationEntry(
        schema,
        { Hosts: {} },
        ['Hosts'],
        'work',
        setting
      )
    ).toBe(false)
    expect(
      allowsConfigurationEntry(
        schema,
        { Hosts: { work: {} } },
        ['Hosts', 'work'],
        'slots',
        setting
      )
    ).toBe(true)
  })
})
