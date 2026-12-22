import type { InstanceConfigurationEdit } from './instanceConfigurationSchema.js'

export type { InstanceConfigurationEdit } from './instanceConfigurationSchema.js'

type Values = Record<string, unknown>

const section = (value: unknown): value is Values =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

export class InstanceConfigurationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly configurationPath: string[]
  ) {
    super(`${configurationPath.join(' / ')}: ${message}`)
  }
}

/** Patch the wire overrides without copying inherited fields into the document. */
export function patchInstanceConfiguration(
  configuration: Values | undefined,
  edits: InstanceConfigurationEdit[],
  isLeaf?: (path: string[]) => boolean
): Values {
  let result = configuration ?? {}
  for (const edit of edits) {
    const path = edit.configuration_path
    function patch(tree: Values, depth: number): Values {
      const key = path[depth]
      const present = Object.hasOwn(tree, key)
      const entry = present ? tree[key] : undefined
      if (depth === path.length - 1) {
        if (section(entry) && !isLeaf?.(path))
          throw new InstanceConfigurationError(
            'invalid_configuration_path',
            'Select a field inside this section',
            path
          )
        if (edit.action === 'reset') {
          if (!present) return tree
          const next = { ...tree }
          delete next[key]
          return next
        }
        // Keep a saved native JSON value when its text representation is unchanged.
        if (
          present &&
          (entry === edit.value || JSON.stringify(entry) === edit.value)
        )
          return tree
        return { ...tree, [key]: edit.value }
      }
      if (!present && edit.action === 'reset') return tree
      if (present && (!section(entry) || isLeaf?.(path.slice(0, depth + 1))))
        throw new InstanceConfigurationError(
          'invalid_configuration_path',
          'A parent in this path is already a configuration field',
          path
        )
      const child = section(entry) ? entry : {}
      const updated = patch(child, depth + 1)
      if (updated === child) return tree
      const next = { ...tree }
      if (Object.keys(updated).length) next[key] = updated
      else delete next[key]
      return next
    }
    result = patch(result, 0)
  }
  return result
}
