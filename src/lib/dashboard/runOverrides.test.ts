import { expect, it } from 'vitest'
import type { SavedWorkflow } from '../types/executionService'
import { carryRunOverrides } from './runOverrides'

function workflow(
  input: string,
  untouched: string,
  childKey = '1'
): SavedWorkflow {
  return {
    version: 1,
    registry: 'test',
    registries: { test: {} },
    workflow: {
      nodes: {
        '0': {
          kind: 'group',
          id: 'linked',
          workflow: {
            nodes: {
              [childKey]: {
                id: 'input',
                kind: 'registered',
                type: 'orchestrator::LocalFile',
                configuration: { path: input, location: untouched },
              },
            },
            edges: {},
          },
        },
      },
      edges: {},
    },
  }
}

it('keeps temporary file paths in a linked group by stable ID', () => {
  const refreshed = workflow('original.txt', 'workflowdir', '2')
  expect(
    carryRunOverrides(
      workflow('original.txt', 'workdir'),
      workflow('selected.txt', 'workdir'),
      refreshed
    )
  ).toEqual(workflow('selected.txt', 'workflowdir', '2'))
  expect(refreshed).toEqual(workflow('original.txt', 'workflowdir', '2'))
})

it('reports a concurrent change to the same linked input', () => {
  expect(() =>
    carryRunOverrides(
      workflow('original.txt', 'workdir'),
      workflow('selected.txt', 'workdir'),
      workflow('changed-on-disk.txt', 'workdir')
    )
  ).toThrow('linked / input / configuration / path')
})
