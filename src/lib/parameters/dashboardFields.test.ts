import { expect, it } from 'vitest'
import { parameterHandle } from '../graph/handleIds'
import { dashboardFields } from './dashboardFields'

it('offers only exposed input leaves without an upstream producer', () => {
  const leaf = {
    value: '4',
    default_value: '2',
    documentation: '',
    pattern_description: '[Integer]',
  }
  const input = (path: string[]) => ({
    path,
    type: 'int',
    input: true,
    output: false,
  })
  const configuration = {
    Solver: { steps: leaf, tolerance: leaf },
    hidden: leaf,
    result: leaf,
  }
  const groups = dashboardFields({
    workflow: {
      nodes: {
        0: { type: 'int', value: '3' },
        1: {
          type: 'solver',
          configuration,
          configuration_exposures: {
            exposures: [
              input(['Solver', 'steps']),
              input(['Solver', 'tolerance']),
              input(['removed']),
              { ...input(['result']), input: false, output: true },
            ],
          },
        },
      },
      edges: {
        0: {
          source: 0,
          target: 1,
          target_handle: parameterHandle('input', ['Solver', 'tolerance']),
        },
      },
    },
  })
  expect(
    groups.map((group) =>
      group.fields.map((field) => [field.label, field.kind])
    )
  ).toEqual([[['Solver / steps', 'integer']]])
})
