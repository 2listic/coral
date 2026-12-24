import type { ParameterTree } from '../types/parameterTypes'
import { isParameterLeaf, isParameterTree } from './parameterFileFormat'

export function inheritedParameters(
  defaults: ParameterTree,
  overrides: ParameterTree
): ParameterTree {
  const result = { ...defaults, ...overrides }
  for (const [key, value] of Object.entries(overrides)) {
    const base = defaults[key]
    if (isParameterTree(value) && isParameterTree(base))
      result[key] = inheritedParameters(base, value)
  }
  return result
}

/** Drop reset entries from the original overrides before comparing the draft. */
export function withoutParameterOverrides(
  original: ParameterTree,
  paths: string[][]
): ParameterTree {
  if (!paths.length) return original
  const result = structuredClone(original)
  function remove(tree: ParameterTree, [key, ...rest]: string[]) {
    if (key === undefined) return
    if (!rest.length) {
      delete tree[key]
    } else {
      const child = tree[key]
      if (!isParameterTree(child)) return
      remove(child, rest)
      if (Object.keys(child).every((name) => name === '__extra'))
        delete tree[key]
    }
  }
  for (const path of paths) remove(result, path)
  return result
}

/** Preserve existing explicit settings, including overrides equal to the current template. */
export function explicitParameters(
  tree: ParameterTree,
  defaults: ParameterTree,
  original: ParameterTree,
  explicitPaths: string[][] = []
): ParameterTree {
  const result: ParameterTree = {}
  for (const [key, value] of Object.entries(tree)) {
    const base = defaults[key]
    if (isParameterLeaf(value)) {
      if (
        explicitPaths.some((path) => path.length === 1 && path[0] === key) ||
        key in original ||
        !isParameterLeaf(base) ||
        value.value !== base.value
      )
        result[key] = value
    } else if (isParameterTree(value)) {
      const before = original[key]
      const nested = explicitParameters(
        value,
        isParameterTree(base) ? base : {},
        isParameterTree(before) ? before : {},
        explicitPaths
          .filter((path) => path[0] === key)
          .map((path) => path.slice(1))
      )
      if (key in original || Object.keys(nested).length) result[key] = nested
    } else if (value !== base || key in original) {
      result[key] = value
    }
  }
  return result
}
