import { expect, it } from 'vitest'
import type { LinkedDocument } from '../../../protocol/linkedWorkflows'
import { subnetworkExport } from './subnetworkExport'

const profile = { backend: { id: 'demo' }, configuration: {} }
const owner = {
  source: { directory: '/workspace', fileName: 'owner.json', revision: '1' },
  path: 'owner.json',
  backend_profile: { document: profile },
}
const group = {
  kind: 'group',
  id: 'selected',
  inputs: {},
  outputs: {},
  workflow: { nodes: { 0: { kind: 'registered', type: 'solve' } }, edges: {} },
}
const parent: LinkedDocument = {
  version: 1,
  registry: 'demo',
  registries: {
    demo: { outer: {} },
    scoped: { solve: { inputs: {}, outputs: {} }, unused: {} },
  },
  required_features: ['file_ports'],
  extensions: { 'dealiix.linked_interface.v1': '5' },
  workflow: {
    nodes: {
      5: {
        kind: 'group',
        id: 'linked',
        metadata: { linked_workflow: owner },
        workflow: {
          nodes: {
            0: {
              kind: 'delegated',
              type: 'outer',
              registry: 'scoped',
              workflow: { nodes: { 3: group }, edges: {} },
            },
          },
          edges: {},
        },
      },
    },
    edges: {},
  },
}

it('keeps the active scope, features and nearest profile without leaking parent bindings', () => {
  const result = subnetworkExport(parent, ['linked', '0', 'selected'])
  expect(result.key).toBe('3')
  expect(result.owner).toEqual(owner)
  expect(result.document).toEqual({
    version: 1,
    registry: 'demo',
    registries: { demo: { solve: { inputs: {}, outputs: {} } } },
    required_features: ['file_ports'],
    backend_configuration: profile,
    workflow: { nodes: { 3: group }, edges: {} },
  })
})

it('rejects links, delegated stages, missing selections and stale stable IDs', () => {
  for (const path of [[], ['linked'], ['linked', '0'], ['linked', '0', '3']])
    expect(() => subnetworkExport(parent, path)).toThrow('embedded subnetwork')
})
