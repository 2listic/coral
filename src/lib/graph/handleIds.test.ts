import { describe, expect, it } from 'vitest'

import {
  edgeHandle,
  portIndex,
  portName,
  isParameterHandle,
  parameterHandle,
  parameterHandlePath,
  protocolEdgeHandles,
} from './handleIds'

import type { NodeDefinitions } from '../types/nodeTypes'
const node = {
  arguments: [
    { port_id: 'input-0', name: 'Label' },
    { port_id: 'mesh', name: 'Mesh' },
    { port_id: 'self', name: 'self' },
  ],
  inputs: [1, 0],
  outputs: [2],
} as NodeDefinitions

it('treats even numeric-looking port IDs as names', () => {
  expect(portIndex(node, 'inputs', 'input-0')).toBe(1)
  expect(portIndex(node, 'inputs', 'input-1')).toBe(-1)
  expect(portName(node, 'inputs', 0)).toBe('mesh')
  expect(portName(node, 'outputs', 0)).toBe('self')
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
  const handle = parameterHandle('input', ['Mesh', 'Size'])
  expect(protocolEdgeHandles({ ...edge, target_handle: handle }, defs)).toEqual(
    { sourceHandle: 'self', targetHandle: handle }
  )
})

describe('parameter handles', () => {
  it('round-trips a parameter path', () => {
    const handle = parameterHandle('output', ['Mesh', 'Refinements'])
    expect(parameterHandlePath(handle)).toEqual({
      direction: 'output',
      path: ['Mesh', 'Refinements'],
    })
    expect(isParameterHandle(handle)).toBe(true)
  })

  it('returns null for ordinary handles', () => {
    expect(parameterHandlePath('input-0')).toBeNull()
    expect(isParameterHandle('output-1')).toBe(false)
  })
})
