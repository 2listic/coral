import { expect, it } from 'vitest'
import { canvasRegistry, publicRegistry } from '../../../protocol/registry.mjs'
import { openWorkflow, saveWorkflow } from '../../../protocol/workflow.mjs'
import { bundledEditorRegistry } from '../stores/registryStore.svelte'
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
      arguments: [
        {
          connection_type: 'output',
          port_id: 'text',
          name: 'Text',
          type: 'std::string',
        },
      ],
      inputs: [],
      outputs: [0],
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
    '0': {
      source: { node: '0', port: 'text' },
      target: { node: '1', port: 'value' },
    },
  })
  const opened = openWorkflow(saved, registry, true).network
  expect(saveWorkflow(opened, registry)).toEqual(saved)
})

it('keeps the edges of a native graph saved and reopened offline with the bundled registry', () => {
  const offline = bundledEditorRegistry()
  const edges = {
    '0': { source: 0, source_output: 0, target: 2, target_input: 2 },
    '1': { source: 1, source_output: 0, target: 2, target_input: 1 },
    '2': { source: 3, source_output: 0, target: 4, target_input: 0 },
  }
  const network: WorkflowDocument = {
    workflow: {
      nodes: {
        '0': { type: 'unsigned int', value: '3' },
        '1': { type: 'std::string', value: 'mesh.msh' },
        '2': { type: 'LaplaceProblem::make_grid_from_file<1,2>' },
        '3': { type: 'unsigned int', value: '2' },
        '4': { type: 'unsigned int', value: '5' },
      },
      edges,
    },
  }

  const saved = saveWorkflow(network, offline)
  expect(saved.workflow.edges).toEqual({
    '0': {
      source: { node: '0', port: 'result' },
      target: { node: '2', port: 'n_refinements' },
    },
    '1': {
      source: { node: '1', port: 'result' },
      target: { node: '2', port: 'file_name' },
    },
    '2': {
      source: { node: '3', port: 'result' },
      target: { node: '4', port: 'value' },
    },
  })
  const opened = openWorkflow(saved, offline, true).network
  expect(opened.workflow.edges).toEqual({
    0: {
      source: 0,
      source_handle: 'result',
      target: 2,
      target_handle: 'n_refinements',
    },
    1: {
      source: 1,
      source_handle: 'result',
      target: 2,
      target_handle: 'file_name',
    },
    2: {
      source: 3,
      source_handle: 'result',
      target: 4,
      target_handle: 'value',
    },
  })
  expect(saveWorkflow(opened, offline)).toEqual(saved)
})

it('rejects an instance port shadowing a primitive value input', () => {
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
    instance_ports: {
      inputs: [
        {
          port_id: 'value',
          name: 'Value',
          type: 'string',
          configuration_path: ['value'],
        },
      ],
    },
  }
  expect(() => openWorkflow(saved, registry, true)).toThrow(
    /duplicate configuration port/
  )
})

it('retains both endpoints when a stage setting is renamed and reopened', () => {
  const definitions = {
    ...registry,
    Stage: {
      type: 'Stage',
      node_type: NodeType.VOID_FUNCTION,
      arguments: [],
      inputs: [],
      outputs: [],
      configuration: {
        Solver: { Step: leaf('initial'), Interval: leaf('final') },
      },
      configuration_exposable: true,
    },
  }
  const network: WorkflowDocument = {
    workflow: {
      nodes: {
        0: { type: 'std::string', value: 'override' },
        1: {
          type: 'Stage',
          configuration: { Solver: { Step: leaf('initial') } },
          configuration_exposures: {
            exposures: [
              {
                path: ['Solver', 'Step'],
                type: 'string',
                input: true,
                input_port_id: 'step',
                output: true,
                output_port_id: 'effective_step',
              },
            ],
          },
        },
        2: { type: 'std::string', value: 'fallback' },
      },
      edges: {
        0: { source: 0, source_output: 0, target: 1, target_handle: 'step' },
        1: {
          source: 1,
          source_handle: 'effective_step',
          target: 2,
          target_input: 0,
        },
      },
    },
  }
  const saved = saveWorkflow(network, definitions)
  const reopened = openWorkflow(saved, definitions, true).network
  const stage = reopened.workflow.nodes['1']
  stage.configuration = { Solver: { Interval: leaf('final') } }
  stage.configuration_exposures!.exposures[0].path = ['Solver', 'Interval']
  const renamed = saveWorkflow(reopened, definitions)
  expect(renamed.workflow.edges).toEqual(saved.workflow.edges)
  expect(renamed.workflow.nodes['1']).toMatchObject({
    instance_ports: {
      inputs: [
        {
          port_id: 'step',
          name: 'Interval',
          configuration_path: ['Solver', 'Interval'],
        },
      ],
      outputs: [
        {
          port_id: 'effective_step',
          name: 'Interval',
          configuration_path: ['Solver', 'Interval'],
        },
      ],
    },
  })
  expect(
    saveWorkflow(openWorkflow(renamed, definitions, true).network, definitions)
  ).toEqual(renamed)
})
