import { expect, it } from 'vitest'
import { openWorkflow, saveWorkflow } from '../../../protocol/workflow.mjs'
import { parameterHandle } from '../graph/handleIds'
import type { WorkflowDocument } from '../types/executionService'
import { NodeType } from '../types/nodeTypes'

const leaf = (value: string) => ({
  value,
  default_value: value,
  pattern: '[Anything]',
  pattern_description: '[Anything]',
  documentation: '',
})

it('round-trips an exposed primitive input and output expression independently of the fallback value', () => {
  const registry = {
    __backend: { id: 'orchestrator' },
    'std::string': {
      type: 'std::string',
      node_type: NodeType.ELEMENTARY_CONSTRUCTOR,
      arguments: [],
      inputs: [],
      outputs: [-1],
      value: '',
      configuration: { value: leaf(''), output_value: leaf('{value}') },
      configuration_exposable: true,
    },
  }
  const network: WorkflowDocument = {
    workflow: {
      nodes: {
        '0': { type: 'std::string', value: 'sample' },
        '1': {
          type: 'std::string',
          configuration: {
            value: leaf('fallback'),
            output_value: leaf('{value}.pvd'),
          },
          configuration_exposures: {
            exposures: [
              { path: ['value'], type: 'string', input: true, output: false },
            ],
          },
        },
      },
      edges: {
        '0': {
          source: 0,
          source_output: 0,
          target: 1,
          target_handle: parameterHandle('input', ['value']),
        },
      },
    },
  }
  const saved = saveWorkflow(network, registry)
  expect(saved.workflow.nodes['0']).toMatchObject({
    configuration: { value: 'sample', output_value: '{value}' },
  })
  expect(saved.workflow.nodes['1']).not.toHaveProperty('value')
  expect(saved.workflow.nodes['1']).toMatchObject({
    configuration: { value: 'fallback', output_value: '{value}.pvd' },
  })
  const opened = openWorkflow(saved, registry, true).network
  expect(saveWorkflow(opened, registry)).toEqual(saved)
})
