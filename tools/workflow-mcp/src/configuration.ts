import { fail } from './backend.ts'
import type { Discovery, JsonObject } from './backend.ts'

function section(root: JsonObject, path: string[]): JsonObject {
  let current = root
  for (const key of path) {
    const child = Object.hasOwn(current, key) && current[key]
    if (
      key === '__extra' ||
      !child ||
      typeof child !== 'object' ||
      typeof (child as JsonObject).value === 'string'
    ) {
      fail(
        'unknown_configuration_section',
        `No configuration section at ${JSON.stringify(path)}`
      )
    }
    current = child as JsonObject
  }
  return current
}

function configuration(discovery: Discovery): JsonObject {
  if (
    !discovery.header.operations?.includes('configure') ||
    !discovery.header.configuration
  )
    fail(
      'unsupported_operation',
      'The selected service does not advertise an editable configuration'
    )
  return discovery.header.configuration
}

export function readConfiguration(discovery: Discovery, path: string[]) {
  return section(configuration(discovery), path)
}

export function writeConfigurationEntry(
  discovery: Discovery,
  path: string[],
  entry: string,
  definition: JsonObject,
  replace: boolean
) {
  const tree = structuredClone(configuration(discovery))
  const parent = section(tree, path)
  if (entry === '__extra')
    fail(
      'invalid_configuration_entry',
      '__extra is reserved for parameter metadata'
    )
  const exists = Object.hasOwn(parent, entry)
  if (!replace && exists)
    fail(
      'configuration_entry_exists',
      `The configuration already has an entry at ${JSON.stringify([...path, entry])}`
    )
  if (replace) {
    if (!exists)
      fail(
        'configuration_entry_not_found',
        `No configuration entry at ${JSON.stringify([...path, entry])}`
      )
    const previous = section(tree, [...path, entry])
    if (
      discovery.header.id === 'orchestrator' &&
      path.length === 1 &&
      path[0] === 'Executables'
    ) {
      const currentId = parameterValue(previous, 'node_id')
      const nextId = parameterValue(definition, 'node_id')
      const currentFileId =
        parameterValue(previous, 'file_target_id') ?? currentId
      const nextFileId = parameterValue(definition, 'file_target_id') ?? nextId
      if (currentId !== nextId || currentFileId !== nextFileId)
        fail(
          'configuration_entry_identity_changed',
          'Keep the existing node_id and file_target_id when updating an executable'
        )
    }
  }
  // Define an own data property even if a backend uses a key such as "__proto__".
  Object.defineProperty(parent, entry, { value: definition, enumerable: true })
  return tree
}

function parameterValue(definition: JsonObject, key: string) {
  const item = definition[key]
  return item && typeof item === 'object' && 'value' in item
    ? item.value
    : undefined
}
