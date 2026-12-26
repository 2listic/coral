import { describe, expect, it } from 'vitest'
import {
  HIDDEN_SIDEBAR_NODE_TYPES,
  getBaseTypes,
  isTypeCompatible,
  NodeType,
  Type,
} from './nodeTypes'

describe('isTypeCompatible', () => {
  it('keeps Python numeric widening and wildcards distinct from C++ spelling rules', () => {
    for (const [source, target] of [
      ['bool', 'int'],
      ['bool', 'float'],
      ['int', 'float'],
      ['any', 'str'],
      ['list', 'any'],
    ])
      expect(isTypeCompatible(source, target, 'coral-python')).toBe(true)
    for (const [source, target] of [
      ['int', 'bool'],
      ['float', 'int'],
      ['str', 'std::string'],
      ['const X', 'X'],
      ['int', 'double'],
    ])
      expect(isTypeCompatible(source, target, 'coral-python')).toBe(false)
  })

  it('only normalizes spelling for a coral-cpp scope', () => {
    expect(
      isTypeCompatible('const std::string &', 'std::string&', 'coral-cpp')
    ).toBe(true)
    for (const [source, target] of [
      ['bool', 'int'],
      ['any', 'float'],
      ['str', 'std::string'],
    ])
      expect(isTypeCompatible(source, target, 'coral-cpp')).toBe(false)
  })
  it('accepts an exact type match', () => {
    expect(isTypeCompatible(Type.STRING, Type.STRING)).toBe(true)
  })

  it('rejects an unrelated type mismatch', () => {
    expect(isTypeCompatible(Type.STRING, 'dealii::Triangulation<2, 2>')).toBe(
      false
    )
  })

  it('rejects unscoped "any" as a wildcard on the source side', () => {
    expect(isTypeCompatible(Type.ANY, Type.FLOAT)).toBe(false)
  })

  it('rejects unscoped "any" as a wildcard on the target side', () => {
    expect(isTypeCompatible(Type.FLOAT, Type.ANY)).toBe(false)
  })

  it('accepts "any" into "any"', () => {
    expect(isTypeCompatible(Type.ANY, Type.ANY)).toBe(true)
  })

  it.each([
    [Type.BOOLEAN, Type.INT],
    [Type.BOOLEAN, Type.FLOAT],
    [Type.INT, Type.FLOAT],
  ])(
    'requires a Python scope for numeric widening %s -> %s',
    (source, target) => {
      expect(isTypeCompatible(source, target)).toBe(false)
    }
  )

  it.each([
    [Type.FLOAT, Type.INT],
    [Type.INT, Type.BOOLEAN],
    [Type.FLOAT, Type.BOOLEAN],
  ])('rejects numeric narrowing %s -> %s', (source, target) => {
    expect(isTypeCompatible(source, target)).toBe(false)
  })

  it('does not widen C++-only numeric types outside the bool/int/float chain', () => {
    expect(isTypeCompatible(Type.INT, Type.DOUBLE)).toBe(false)
    expect(isTypeCompatible(Type.UNSIGNED, Type.INT)).toBe(false)
  })
})

describe('sidebar node visibility', () => {
  it('keeps output-only value types out of the constructor palette', () => {
    expect(HIDDEN_SIDEBAR_NODE_TYPES).toContain(NodeType.OUTPUT_ONLY)
  })
})

describe('inheritance metadata', () => {
  it('preserves the declared bases', () => {
    expect(
      getBaseTypes({
        bases: ['Root', 'Base'],
      })
    ).toEqual(['Root', 'Base'])
  })
})
