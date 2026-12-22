import { describe, expect, it } from 'vitest'
import type { Node } from '@xyflow/svelte'
import { groupPortKey, groupPortLock, setGroupExposure } from './groupExposure'

const pass = (id: string): Node =>
  ({
    id,
    position: { x: 0, y: 0 },
    data: {
      type: 'example::Pass',
      arguments: [
        { name: 'a', type: 'int', connection_type: 'input' },
        { name: 'value', type: 'int', connection_type: 'output' },
      ],
      inputs: [0],
      outputs: [1],
    },
  }) as Node

describe('groupPortLock', () => {
  const lock = { direction: 'inputs' as const, port: 'supplied', reserved: 1 }

  it('applies to a handle that carries the exposure of its port', () => {
    const node = setGroupExposure(pass('1'), 'a', 'supplied', 'inputs')
    const locks = { [groupPortKey(node, 'a', 'inputs')]: lock }
    expect(groupPortLock(locks, node, 'a', 'inputs')).toBe(lock)
  })

  it('ignores a lock left by a removed node whose id was reused', () => {
    const removed = setGroupExposure(pass('1'), 'a', 'supplied', 'inputs')
    const locks = { [groupPortKey(removed, 'a', 'inputs')]: lock }
    expect(groupPortLock(locks, pass('1'), 'a', 'inputs')).toBeUndefined()
  })

  it('ignores a lock whose port differs from the exposure', () => {
    const node = setGroupExposure(pass('1'), 'a', 'other', 'inputs')
    const locks = { [groupPortKey(node, 'a', 'inputs')]: lock }
    expect(groupPortLock(locks, node, 'a', 'inputs')).toBeUndefined()
  })
})
