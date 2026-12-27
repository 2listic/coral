import network from '../../../backends/python/examples/network.json'
import type { SavedWorkflow } from '../types/executionService'

// Keep the Parameters → LocalFile → CountLines chain from the backend example.
export const countLinesExample = {
  version: 1,
  registry: network.registry,
  registries: { orchestrator: network.registries.orchestrator },
  workflow: {
    nodes: {
      '1': { ...network.workflow.nodes['1'], position: { x: 0, y: 0 } },
      '2': { ...network.workflow.nodes['2'], position: { x: 280, y: 0 } },
      '3': { ...network.workflow.nodes['3'], position: { x: 560, y: 0 } },
    },
    edges: {
      '1': network.workflow.edges['1'],
      '2': network.workflow.edges['2'],
    },
  },
} satisfies SavedWorkflow
