import type { KeywordDefinition, SchemaValidateFunction } from 'ajv/dist/types'

export const keysOf = 'x-coral-keys-of'

function isSection(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as Record<string, unknown>).value !== 'string'
  )
}

export function sectionKeys(root: unknown, path: string[]): string[] {
  let current = root
  for (const key of path) {
    if (!isSection(current) || !Object.hasOwn(current, key)) return []
    current = current[key]
  }
  return isSection(current)
    ? Object.keys(current).filter((key) => key !== '__extra')
    : []
}

const validateSectionKey: SchemaValidateFunction = (
  path,
  value,
  _,
  context
) => {
  const keys = sectionKeys(context?.rootData, path)
  validateSectionKey.errors = [
    {
      keyword: keysOf,
      params: { allowedValues: keys },
      message: keys.length
        ? `choose one of ${keys.map((key) => JSON.stringify(key)).join(', ')}`
        : `add an entry to ${path.join(' / ') || 'the root section'} first`,
    },
  ]
  return keys.includes(value)
}

export const configurationKeyKeyword: KeywordDefinition = {
  keyword: keysOf,
  type: 'string',
  schemaType: 'array',
  metaSchema: { type: 'array', items: { type: 'string' } },
  validate: validateSectionKey,
}
