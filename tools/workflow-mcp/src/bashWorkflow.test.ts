import { expect, it } from 'vitest'
import type { Discovery, JsonObject } from './backend.ts'
import { fileType } from './bashProfile.ts'
import { parseBash } from './bashWords.ts'
import { importCommands } from './bashWorkflow.ts'

const leaf = (value: string) => ({
  value,
  default_value: value,
  pattern_description: '',
})
const argv = (...words: string[]) =>
  Object.fromEntries(words.map((word, i) => [i, leaf(word)]))
const file = { type: 'orchestrator::file' }
const source = { name: 'Read by', ...file }
const target = { name: 'Produced by', ...file }
const family = { ...file, binding: 'alias' }
const local = { target: leaf('local'), binary: leaf('/bin/filter') }
const copy = {
  ...local,
  node_id: leaf('Copy'),
  instance_file_ports: leaf('true'),
  argv: argv('copy', '{input:src}', '{output:dst}', '{config.n}'),
  config: { n: leaf('2') },
}

function discovery(): Discovery {
  return {
    digests: { configuration_digest: 'settings', registry_digest: 'registry' },
    header: {
      id: 'orchestrator',
      operations: ['configure'],
      configuration: {
        Hosts: { local: { address: leaf(''), workdir: leaf('/work') } },
        Executables: {
          Copy: structuredClone(copy),
          Combine: {
            ...local,
            node_id: leaf('Combine'),
            argv: argv('combine', '{inputs.a}', '{inputs.b}', '{outputs.out}'),
            inputs: { a: { type: leaf('file') }, b: { type: leaf('file') } },
            outputs: { out: { type: leaf('file'), path: leaf('result.txt') } },
          },
        },
      },
    },
    registry: {
      [fileType]: {
        type: fileType,
        inputs: { 'Produced by': target },
        outputs: { 'Read by': source },
      },
      'orchestrator::Copy': {
        type: 'orchestrator::Copy',
        inputs: {},
        outputs: {},
        dynamic_ports: {
          inputs: { ...family, label: 'Input file' },
          outputs: { ...family, label: 'Output file' },
        },
        configuration: copy.config,
      },
      'orchestrator::Combine': {
        type: 'orchestrator::Combine',
        inputs: { a: { name: 'a', ...file }, b: { name: 'b', ...file } },
        outputs: { out: { name: 'out', ...file } },
      },
    },
  }
}

const pipeline = `#!/usr/bin/env bash
set -euo pipefail
scan="$1"
filter copy "$scan" 'left branch' 7
filter copy "$scan" right 9 # sibling
/bin/filter combine 'left branch' right result.txt
`

function translate(script: string, service = discovery()) {
  return importCommands(parseBash(script, ["Ada's notes.txt"]), service)
}

it('imports file fan-out and fan-in, fixed and dynamic ports, and per-node overrides', () => {
  const { document, inputs, outputs } = translate(pipeline)
  expect(inputs).toEqual(["Ada's notes.txt"])
  expect(outputs).toEqual(['left branch', 'right', 'result.txt'])
  expect(Object.keys(document.workflow.nodes)).toHaveLength(7)
  expect(Object.keys(document.workflow.edges)).toHaveLength(7)
  const x = (id: string) =>
    (document.workflow.nodes[id] as { position: { x: number } }).position.x
  for (const edge of Object.values(document.workflow.edges)) {
    const { source, target } = edge as {
      source: { node: string }
      target: { node: string }
    }
    expect(x(source.node)).toBeLessThan(x(target.node))
  }
  expect(document.workflow.nodes['0']).toMatchObject({
    configuration: { n: '7' },
  })
  expect(document.workflow.nodes['4']).toMatchObject({
    configuration: {
      path: 'left branch',
      location: 'rundir',
      input_file: true,
      output_file: true,
    },
  })
})

it('preserves quotes and literal shell metacharacters without interpreting them', () => {
  const value = "a'b$(false);$HOME *"
  const { document } = importCommands(
    parseBash('filter copy "$1" "out file" 7', [value]),
    discovery()
  )
  expect(Object.values(document.workflow.nodes)).toContainEqual(
    expect.objectContaining({
      configuration: expect.objectContaining({ path: value }),
    })
  )
})

it.each([
  'filter copy data temp 1 | cat',
  'filter copy data temp 1 >out',
  'filter copy data temp 1; echo more',
  'filter copy "$HOME" temp 1',
  'filter copy "${scan:-default}" temp 1',
  'filter copy "`date`" temp 1',
  'filter copy $(date) temp 1',
  'filter copy *.csv temp 1',
  'filter copy "oops temp 1',
  'filter copy data ../temp 1',
  'filter copy data data 1',
  'filter copy data out 1\nfilter copy other out 2',
  'filter copy data out 1\nfilter copy other data 2',
  'filter combine data a wrong-output',
  'filter unknown data temp 1',
  'filter copy data out "$2"',
])('rejects unsupported syntax or file bindings in %s', (script) => {
  expect(() => translate(script)).toThrow()
})

it('rejects ambiguous matches and non-local profile execution', () => {
  const d = discovery()
  const specs = d.header.configuration!.Executables as JsonObject
  specs.Second = { ...copy, node_id: leaf('Second') }
  d.registry['orchestrator::Second'] = d.registry['orchestrator::Copy']
  expect(() => translate('filter copy input foo 1', d)).toThrow(/ambiguous/)
  const other = discovery()
  const hosts = other.header.configuration!.Hosts as JsonObject
  hosts.local = { address: leaf('remote'), workdir: leaf('/work') }
  expect(() => translate(pipeline, other)).toThrow(/no matching/)
})

it('bounds expansion of local variables', () => {
  const prefix = 'data="12345678"\n'
  expect(() =>
    parseBash(
      prefix + 'data="$data$data"\n'.repeat(20) + 'filter copy "$data" out 1',
      []
    )
  ).toThrow(/exceeds/)
})
