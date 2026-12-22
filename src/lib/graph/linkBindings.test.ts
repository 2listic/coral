import { describe, expect, it } from 'vitest'
import { bindWorkflowLinks } from '../../../protocol/linkBindings'
import type {
  LinkedDocument,
  LinkedWorkflowFile,
  WorkflowGraph,
  WorkflowNode,
} from '../../../protocol/linkedWorkflows'

const source: LinkedWorkflowFile = {
  path: 'organ.json',
  source: {
    directory: '/project',
    fileName: 'organ.json',
    revision: 'original',
  },
}
const linked = (id: string, file = source): WorkflowNode => ({
  ...group(id, {}),
  metadata: { linked_workflow: file },
})
function group(id: string, nodes: WorkflowGraph['nodes']): WorkflowNode {
  return {
    kind: 'group',
    id,
    inputs: {},
    outputs: {},
    workflow: { nodes, edges: {} },
  }
}
const document = (nodes: WorkflowGraph['nodes']): LinkedDocument => ({
  version: 1,
  registry: 'example',
  registries: { example: {} },
  workflow: { nodes, edges: {} },
})

describe('binding active links', () => {
  it('keeps the authoritative source for two instances of the same file when one moves', () => {
    const active = document({ '0': linked('left'), '1': linked('right') })
    const stale = { ...source, source: { ...source.source, revision: 'stale' } }
    const edited = document({
      '0': group('organs', { '0': linked('left', stale) }),
      '1': linked('right', stale),
    })
    const result = bindWorkflowLinks(active, edited)
    expect(
      result.workflow.nodes['0'].workflow?.nodes['0'].metadata?.linked_workflow
    ).toEqual(source)
    expect(result.workflow.nodes['1'].metadata?.linked_workflow).toEqual(source)
    expect(
      edited.workflow.nodes['1'].metadata?.linked_workflow?.source.revision
    ).toBe('stale')
  })

  it('keeps the original destination even if a document supplies a different source at the same path', () => {
    const active = document({ '0': linked('organ') })
    const different = {
      ...source,
      source: { ...source.source, directory: '/elsewhere' },
    }
    const proposed = document({ '0': linked('organ', different) })
    expect(
      bindWorkflowLinks(active, proposed).workflow.nodes['0'].metadata
        ?.linked_workflow
    ).toEqual(source)
  })

  it('rejects a move that crosses a delegated stage boundary', () => {
    const active = document({ '0': linked('organ') })
    const proposed = document({
      '0': { ...group('stage', { '0': linked('organ') }), kind: 'delegated' },
    })
    expect(() => bindWorkflowLinks(active, proposed)).toThrow(
      'original workflow scope'
    )
  })

  it('rejects an ambiguous move when linked instances share a stable ID', () => {
    const active = document({
      '0': group('left', { '0': linked('organ') }),
      '1': group('right', { '0': linked('organ') }),
    })
    const proposed = document({
      '0': group('combined', { '0': linked('organ') }),
    })
    expect(() => bindWorkflowLinks(active, proposed)).toThrow(
      'Cannot uniquely identify'
    )
  })
})
