import { describe, expect, it } from 'vitest'
import {
  allowsConfigurationEntry,
  assertConfiguration,
  configurationEntryAlternatives,
  configurationEntryIssue,
  configurationEntryHints,
  configurationEntryRules,
  configurationKeyChoices,
  preservesConfiguration,
  configurationLeafDefaults,
  seedConfigurationSection,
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
  it('uses the keys of any section in the effective tree as live choices', () => {
    const field = {
      type: 'object',
      properties: { value: { $ref: '#/$defs/queueKey' } },
    }
    const root = {
      $defs: { queueKey: { 'x-coral-keys-of': ['Sources', 'Queues'] } },
      properties: {
        Consumers: {
          patternProperties: {
            '^[a-z]+$': {
              properties: { queue: field },
            },
          },
        },
      },
    }
    const queues = { __extra: true, batch: {}, express: {} }
    const tree = { Sources: { Queues: queues }, Consumers: {} }
    const job = { queue: { ...setting, value: 'batch' } }
    expect(configurationKeyChoices(root, field, tree)).toEqual([
      'batch',
      'express',
    ])
    expect(
      allowsConfigurationEntry(root, tree, ['Consumers'], 'job', job, true)
    ).toBe(true)
    const configured = { ...tree, Consumers: { job } }
    const removed = {
      ...configured,
      Sources: { Queues: { express: {} } },
    }
    expect(preservesConfiguration(root, configured, removed)).toBe(false)
    expect(() => assertConfiguration(removed, root)).toThrow(
      'Consumers / job / queue / value: choose one of "express"'
    )
    expect(
      allowsConfigurationEntry(
        root,
        { Sources: { Queues: {} }, Consumers: {} },
        ['Consumers'],
        'job',
        job,
        true
      )
    ).toBe(false)
  })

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

  it('explains an invalid insertion and preserves field documentation from a reference', () => {
    const rule = {
      ...schema,
      $defs: {
        ...schema.$defs,
        host: {
          ...schema.$defs.host,
          properties: {
            ...schema.$defs.host.properties,
            queue: { $ref: '#/$defs/queue' },
          },
        },
        queue: {
          description: 'Queue used when submitting jobs to this host.',
          externalDocs: { url: 'https://example.com/queues' },
          properties: { value: { enum: ['short', 'long'] } },
        },
      },
    }
    const tree = { Hosts: { work: { slots: { ...setting, value: '0' } } } }
    const queue = { ...setting, value: 'invalid' }
    const issue = configurationEntryIssue(
      rule,
      tree,
      ['Hosts', 'work'],
      'queue',
      queue
    )
    expect(issue).toMatchObject({
      message:
        'Hosts / work / queue / value: choose one of "short", "long". Queue used when submitting jobs to this host.',
      documentationUrl: 'https://example.com/queues',
    })
    expect(() =>
      assertConfiguration({ Hosts: { work: { slots: setting, queue } } }, rule)
    ).toThrow(issue?.message)
    expect(
      configurationEntryIssue(rule, tree, ['Hosts', 'work'], 'queue', {
        ...queue,
        value: 'short',
      })
    ).toBeUndefined()
  })

  it('creates required fields in nested sections without inventing their values', () => {
    const leaf = {
      value: '',
      default_value: '',
      documentation: '',
      editor: { kind: 'text' },
    }
    const profile = {
      type: 'object',
      properties: {
        Executables: { additionalProperties: { $ref: '#/$defs/executable' } },
      },
      $defs: {
        executable: {
          type: 'object',
          required: ['binary', 'limits'],
          additionalProperties: false,
          properties: {
            binary: { properties: { value: { pattern: '^/' } } },
            limits: {
              type: 'object',
              required: ['workers'],
              properties: {
                workers: { properties: { value: { const: '2' } } },
                memory: { properties: { value: { type: 'string' } } },
              },
            },
          },
        },
      },
    }
    const [rule] = configurationEntryRules(profile, ['Executables'])
    const initial = seedConfigurationSection(profile, rule.schema, (schema) =>
      configurationLeafDefaults(profile, schema, leaf)
    )
    expect(initial).toEqual({
      binary: leaf,
      limits: { workers: { ...leaf, value: '2' } },
    })
    expect(
      allowsConfigurationEntry(
        profile,
        { Executables: {} },
        ['Executables'],
        'solver',
        initial,
        true
      )
    ).toBe(true)
    expect(() =>
      assertConfiguration({ Executables: { solver: initial } }, profile)
    ).toThrow('Executables / solver / binary / value')
  })

  it('keeps both leaf and section options in a collection that allows either', () => {
    const schema = {
      type: 'object',
      additionalProperties: {
        anyOf: [
          { properties: { value: { type: 'string' } } },
          { type: 'object', properties: { nested: true } },
        ],
      },
    }
    const [rule] = configurationEntryRules(schema, [])
    expect(
      configurationEntryAlternatives(schema, rule.schema).map(
        (option) => configurationEntryHints(schema, option).leaf
      )
    ).toEqual([true, false])
  })
})
