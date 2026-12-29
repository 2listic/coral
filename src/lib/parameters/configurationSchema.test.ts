import { renameParameterSection } from './parameterSectionRename'
import { configurationEditors } from './configurationEntryDraft'
import { describe, expect, it } from 'vitest'
import backendSchema from '../../../backends/python/configuration.schema.json'
import parameterTreeSchema from '../../../schemas/parameters.schema.json'
import type {
  ConfigurationSchema,
  ParameterTree,
} from '../types/parameterTypes'
import {
  allowsConfigurationEntry,
  assertConfiguration,
  completeConfigurationEntries,
  configurationEntryAlternatives,
  configurationEntryIssue,
  configurationEntryHints,
  configurationEntryRules,
  configurationFieldHelp,
  configurationKeyChoices,
  configurationKeyRules,
  configurationProblems,
  configurationRequiredBlanks,
  configurationSchemaHelp,
  joinConfigurationEntryRules,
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
const textLeaf = (value: string) => ({
  value,
  default_value: '',
  documentation: '',
  editor: { kind: 'text' },
})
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
  it('uses the declared boolean for a generic saved parameter without changing its metadata', () => {
    const leaf = {
      value: 'false',
      default_value: 'false',
      documentation: '',
      pattern: '[Anything]',
      pattern_description: '[Anything]',
    }
    const tree = {
      'Default node settings': {
        Parameters: { Parameters: { dependency_ports: leaf } },
      },
    }
    const path = [
      'Default node settings',
      'Parameters',
      'Parameters',
      'dependency_ports',
    ]
    const before = structuredClone(tree)
    const editor = configurationEditors(
      backendSchema as ConfigurationSchema,
      tree
    ).get(JSON.stringify(path))
    expect(editor?.type).toBe('bool')
    expect(editor?.conflict).toBeUndefined()
    expect(tree).toEqual(before)
    expect(configurationEditors(undefined, tree).size).toBe(0)
  })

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

  it('explains invalid entry names on insert and rename using the published rule', () => {
    const description = 'Use a lowercase queue name.'
    const schema = {
      properties: {
        Queues: {
          propertyNames: { pattern: '^[a-z]+$', description },
          additionalProperties: { type: 'object' },
        },
      },
    }
    const original = { Queues: { slow: {} } }
    const rule = { path: ['Queues'], key_pattern: '^[a-z]+$' }
    expect(configurationProblems({ Queues: { A: {}, B: {} } }, schema)).toEqual(
      [
        { path: ['Queues', 'A'], message: description },
        { path: ['Queues', 'B'], message: description },
      ]
    )
    expect(
      configurationEntryIssue(schema, original, rule.path, 'A', {})?.message
    ).toBe('Queues / A: ' + description)
    expect(() =>
      renameParameterSection(original, rule, 'slow', 'A', schema)
    ).toThrow('Queues / A: ' + description)
    expect(() => renameParameterSection(original, rule, 'slow', 'A')).toThrow(
      'must match'
    )
    expect(
      renameParameterSection(original, rule, 'slow', 'fast', schema)
    ).toEqual({ Queues: { fast: {} } })
    expect(original).toEqual({ Queues: { slow: {} } })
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

  it('lists each problem at the entry it concerns', () => {
    const rule = {
      ...schema,
      $defs: {
        ...schema.$defs,
        host: {
          ...schema.$defs.host,
          properties: {
            ...schema.$defs.host.properties,
            queue: {
              description: 'Queue used when submitting jobs to this host.',
              properties: { value: { enum: ['short', 'long'] } },
            },
          },
        },
      },
    }
    const queue = { ...setting, value: 'invalid' }
    const tree = {
      Hosts: {
        work: { slots: { ...setting, value: '0' }, queue },
        spare: {},
        'big one': { slots: setting },
      },
    }

    const problems = configurationProblems(tree, rule)
    expect(problems).toHaveLength(4)
    expect(problems).toEqual(
      expect.arrayContaining([
        {
          path: ['Hosts', 'work', 'slots'],
          message: 'must match pattern "^[1-9][0-9]*$"',
        },
        {
          path: ['Hosts', 'work', 'queue'],
          message: 'choose one of "short", "long"',
        },
        {
          path: ['Hosts', 'spare', 'slots'],
          message: 'slots is required',
        },
        {
          path: ['Hosts', 'big one'],
          message: 'the name must match ^[a-z]+$',
        },
      ])
    )
    expect(
      configurationProblems({ Hosts: { work: { slots: setting } } }, rule)
    ).toEqual([])
  })

  it('words the problems of a new executable by its schema', () => {
    const tree = {
      Hosts: { local: {} },
      Executables: {
        tool: {
          target: textLeaf(''),
          binary: textLeaf('python3'),
          outputs: { result: { type: textLeaf('int') } },
        },
      },
    }
    const problems = configurationProblems(
      tree,
      backendSchema as ConfigurationSchema
    ).filter(({ path }) => path[0] === 'Executables')

    expect(problems).toHaveLength(3)
    expect(problems).toEqual(
      expect.arrayContaining([
        {
          path: ['Executables', 'tool', 'kind'],
          message: 'kind is required',
        },
        {
          path: ['Executables', 'tool', 'target'],
          message: 'choose one of "local"',
        },
        {
          path: ['Executables', 'tool', 'outputs', 'result', 'from'],
          message: 'from is required',
        },
      ])
    )
  })

  it('marks the empty leaves the rules in force require', () => {
    const tree = {
      Hosts: { local: {} },
      Executables: {
        tool: {
          target: textLeaf('local'),
          binary: textLeaf(''),
          node_id: textLeaf(''),
          display_name: textLeaf(''),
          outputs: {
            report: { type: textLeaf('file'), path: textLeaf('') },
            count: {
              type: textLeaf('int'),
              from: { stdout_json: textLeaf('') },
            },
            mode: {
              type: textLeaf('selection'),
              from: { stdout_json: textLeaf('/mode') },
              choices: textLeaf(''),
            },
          },
        },
      },
    }

    expect(
      configurationRequiredBlanks(backendSchema as ConfigurationSchema, tree)
    ).toEqual([
      ['Executables', 'tool', 'binary'],
      ['Executables', 'tool', 'outputs', 'report', 'path'],
      ['Executables', 'tool', 'outputs', 'mode', 'choices'],
    ])
  })

  it('adds the entries an output port needs for each type it takes', () => {
    const root = backendSchema as ConfigurationSchema
    const result: ParameterTree = { type: textLeaf('file') }
    const tree = {
      Hosts: { local: {} },
      Executables: {
        tool: {
          target: textLeaf('local'),
          binary: textLeaf('/usr/bin/python3'),
          node_id: textLeaf('tool'),
          outputs: { result },
        },
        other: { target: textLeaf('local'), binary: textLeaf('/usr/bin/env') },
      },
    }
    const port = ['Executables', 'tool', 'outputs', 'result']
    const complete = () =>
      completeConfigurationEntries(root, tree, port, () => textLeaf(''))

    expect(complete()).toEqual([[...port, 'path']])
    expect(result.path).toEqual(textLeaf(''))

    result.type = textLeaf('int')
    expect(complete()).toEqual([[...port, 'from']])
    // The section's default takes the one-field form, so its branch asks for nothing more.
    expect(result.from).toEqual(
      backendSchema.$defs.port.properties.from.default
    )
    expect(Object.keys(result)).toContain('path')

    result.type = textLeaf('selection')
    expect(complete()).toEqual([[...port, 'choices']])
    expect(complete()).toEqual([])
    // Entries outside the section stay as they are.
    expect(tree.Executables.other).not.toHaveProperty('node_id')
  })

  it('offers a new output port before the fields its type requires', () => {
    const root = backendSchema as ConfigurationSchema
    const tree = {
      Hosts: { local: {} },
      Executables: {
        tool: {
          target: textLeaf('local'),
          binary: textLeaf('/usr/bin/python3'),
          node_id: textLeaf('tool'),
          outputs: {},
        },
      },
    }
    const outputs = ['Executables', 'tool', 'outputs']
    const allows = (entry: ParameterTree) =>
      allowsConfigurationEntry(root, tree, outputs, 'result', entry, true)

    expect(allows({ type: textLeaf('file') })).toBe(true)
    expect(allows({ type: textLeaf('int') })).toBe(true)
    // A field the type forbids still blocks the entry.
    expect(allows({ type: textLeaf('int'), path: textLeaf('out.json') })).toBe(
      false
    )
  })

  it('offers one output port entry with the help and seed of all its rules', () => {
    const root = backendSchema as ConfigurationSchema
    const outputs = ['Executables', 'tool', 'outputs']
    const rules = configurationEntryRules(root, outputs)
    const ports = joinConfigurationEntryRules(rules).filter(
      ({ pattern }) => pattern
    )

    // The section's own conditional rule and the shared port rule share a pattern.
    expect(rules.filter(({ pattern }) => pattern)).toHaveLength(2)
    expect(ports).toHaveLength(1)
    expect(configurationSchemaHelp(root, ports[0].schema).title).toBe('Port')
    // An added port's header and ⓘ take the same help.
    expect(configurationFieldHelp(root, outputs, 'result').title).toBe('Port')
    expect(
      Object.keys(
        seedConfigurationSection(root, ports[0].schema, () => setting)
      )
    ).toEqual(['type'])
  })

  it('limits program fields to the selected kind', () => {
    const problems = (kind: string, options: Record<string, string>) =>
      configurationProblems(
        {
          Hosts: { local: {} },
          Executables: {
            tool: Object.fromEntries(
              Object.entries({
                kind,
                target: 'local',
                binary: 'printf',
                ...options,
              }).map(([k, v]) => [k, textLeaf(v)])
            ),
          },
        },
        backendSchema as ConfigurationSchema
      ).filter(({ path }) => path[0] === 'Executables')
    expect(problems('General executable', {})).toEqual([])
    for (const key of [
      'plugin',
      'plugin_id',
      'python_plugins',
      'script_directory',
    ]) {
      expect(
        problems('General executable', { [key]: '/old' }).map((x) => x.path)
      ).toEqual([['Executables', 'tool', key]])
    }
    expect(
      problems('General interpreter', {
        script_source: 'Instance',
        script_directory: '/opt',
      })
    ).toEqual([])
    expect(problems('V1 compatible backend', { transport: 'CLI' })).toEqual([])
  })

  it('picks the rules that apply to a key', () => {
    const named = { name: 'mesh', schema: { title: 'named' } }
    const patterned = { pattern: '^m', schema: { title: 'patterned' } }
    const other = { schema: { title: 'other' } }
    const rules = [patterned, named, other]

    // Every rule naming or matching the key applies, in the section's order.
    expect(configurationKeyRules(rules, 'mesh')).toEqual([patterned, named])
    expect(configurationKeyRules(rules, 'mode')).toEqual([patterned])
    // The rule for other keys applies only when none names or matches it.
    expect(configurationKeyRules(rules, 'solver')).toEqual([other])
    expect(configurationKeyRules([named, patterned], 'solver')).toEqual([])
    // The help prefers the rule naming the key to a pattern listed first.
    const patternFirst: ConfigurationSchema = {
      allOf: [
        { patternProperties: { '^m': { title: 'patterned' } } },
        { properties: { mesh: { title: 'named' } } },
      ],
    }
    expect(
      configurationEntryRules(patternFirst, []).map(({ schema }) => schema)
    ).toEqual([{ title: 'patterned' }, { title: 'named' }, true])
    expect(configurationFieldHelp(patternFirst, [], 'mesh').title).toBe('named')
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

  it('gives each entry its own help, never the shared tree schema text', () => {
    const leaf = { $ref: `${parameterTreeSchema.$id}#/$defs/leaf` }
    const rule = {
      ...schema,
      properties: {
        ...schema.properties,
        Executables: {
          type: 'object',
          patternProperties: {
            '^[a-z]+$': {
              type: 'object',
              properties: {
                target: {
                  ...leaf,
                  description: 'Host that runs the program.',
                  properties: { value: { 'x-coral-keys-of': ['Hosts'] } },
                },
                binary: {
                  description: 'Program to run.',
                  $ref: '#/$defs/absolutePath',
                  properties: { value: { examples: ['/usr/bin/python3'] } },
                },
                argv: {
                  type: 'object',
                  patternProperties: { '^[0-9]+$': leaf },
                },
              },
            },
          },
        },
      },
      $defs: {
        ...schema.$defs,
        absolutePath: {
          ...leaf,
          properties: {
            value: {
              description: 'An absolute path, starting with /',
              pattern: '^/',
            },
          },
        },
      },
    }
    const tree = { Hosts: { work: { slots: setting } } }

    expect(
      configurationFieldHelp(rule, ['Executables', 'tool'], 'binary')
    ).toEqual({
      description: 'Program to run.',
      form: 'An absolute path, starting with /',
      example: '/usr/bin/python3',
    })
    expect(
      configurationFieldHelp(rule, ['Executables', 'tool'], 'target', tree)
    ).toEqual({ description: 'Host that runs the program.', choices: ['work'] })
    expect(configurationFieldHelp(rule, ['Hosts'], 'work')).toEqual({
      title: 'Host',
    })
    expect(
      configurationFieldHelp(rule, ['Executables', 'tool', 'argv'], '0')
    ).toEqual({})
  })

  it('describes the backend configuration without the tree format text', () => {
    const root = backendSchema as ConfigurationSchema
    const binary = backendSchema.$defs.executable.properties.binary

    expect(
      configurationFieldHelp(root, ['Executables', 'tool'], 'binary')
    ).toEqual({
      description: binary.description,
      form: binary.properties.value.description,
      title: 'Executable',
      example: 'printf',
    })
    expect(
      configurationFieldHelp(root, ['Hosts', 'local', 'ssh'], 'port').form
    ).toBe('A whole number from 1, with at most 10 digits.')
    expect(configurationFieldHelp(root, ['Hosts'], 'local').title).toBe(
      'Execution environment'
    )
    // The root's "no hosts, no executables" condition adds no second rule.
    expect(
      configurationEntryRules(root, ['Executables', 'tool', 'environment'])
    ).toEqual([
      expect.objectContaining({
        pattern: '^(?!__extra$)[A-Za-z_][A-Za-z0-9_]*$',
      }),
    ])
    expect(
      configurationFieldHelp(root, ['Executables', 'tool', 'argv'], '0')
    ).toEqual({})
    expect(
      configurationFieldHelp(
        root,
        ['Executables', 'tool', 'environment'],
        'OMP_NUM_THREADS'
      )
    ).toEqual({})
  })
})
