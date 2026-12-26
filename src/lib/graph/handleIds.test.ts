import { expect, it } from 'vitest'

import { edgeHandle, port, protocolEdgeHandles } from './handleIds'

import type { NodeDefinitions } from '../types/nodeTypes'
const node = {
  inputs: { mesh: { name: 'Mesh' }, 'input-0': { name: 'Label' } },
  outputs: { self: { name: 'self' } },
} as unknown as NodeDefinitions

it('treats even numeric-looking port IDs as names', () => {
  expect(port(node, 'inputs', 'input-0')?.name).toBe('Label')
  expect(port(node, 'inputs', 'input-1')).toBeUndefined()
  expect(port(node, 'inputs', 'constructor')).toBeUndefined()
})
it('refuses missing endpoints instead of guessing a default', () => {
  expect(() => edgeHandle({ sourceHandle: null }, 'source')).toThrow(
    'Missing source'
  )
  expect(() => edgeHandle({ targetHandle: '' }, 'target')).toThrow(
    'Missing target'
  )
})
it('resolves native ordinals at the graph boundary and preserves parameter handles', () => {
  const edge = { source: 1, source_output: 0, target: 2, target_input: 0 }
  const defs = { 1: node, 2: node }
  expect(protocolEdgeHandles(edge, defs)).toEqual({
    sourceHandle: 'self',
    targetHandle: 'mesh',
  })
  const handle = 'mesh_size'
  expect(protocolEdgeHandles({ ...edge, target_handle: handle }, defs)).toEqual(
    { sourceHandle: 'self', targetHandle: handle }
  )
})
