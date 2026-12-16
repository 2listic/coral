import { expect, it } from 'vitest'
import { canvasRegistry, publicRegistry } from '../../../protocol/registry.mjs'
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

const registry = canvasRegistry(
  publicRegistry({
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
  })
)

it('round-trips a connected primitive value port and output expression independently of the fallback value', () => {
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
        '0': { source: 0, source_output: 0, target: 1, target_input: 0 },
      },
    },
  }
  const saved = saveWorkflow(network, registry)
  expect(saved.workflow.nodes['0']).toMatchObject({
    configuration: { value: 'sample', output_value: '{value}' },
  })
  expect(saved.workflow.nodes['1']).not.toHaveProperty('value')
  expect(saved.workflow.nodes['1']).not.toHaveProperty(
    'configuration_exposures'
  )
  expect(saved.workflow.nodes['1']).toMatchObject({
    configuration: { value: 'fallback', output_value: '{value}.pvd' },
  })
  expect(saved.workflow.edges).toMatchObject({
    '0': { target: { node: '1', port: 'value' } },
  })
  const opened = openWorkflow(saved, registry, true).network
  expect(saveWorkflow(opened, registry)).toEqual(saved)
})

it('opens a saved primitive value exposure without it, and rejects an edge through it', () => {
  const saved = saveWorkflow(
    {
      workflow: {
        nodes: {
          '0': { type: 'std::string', value: 'sample' },
          '1': { type: 'std::string', value: 'fallback' },
        },
        edges: {},
      },
    },
    registry
  )
  saved.workflow.nodes['1'] = {
    ...(saved.workflow.nodes['1'] as object),
    configuration_exposures: {
      exposures: [
        { path: ['value'], type: 'string', input: true, output: false },
      ],
    },
  }
  const opened = openWorkflow(saved, registry, true).network
  expect(opened.workflow.nodes['1']).not.toHaveProperty(
    'configuration_exposures'
  )

  saved.workflow.edges['0'] = {
    source: { node: '0', port: 'self' },
    target: { node: '1', port: parameterHandle('input', ['value']) },
  }
  expect(() => openWorkflow(saved, registry, true)).toThrow(
    "Reconnect this edge to the primitive's value port"
  )
})
