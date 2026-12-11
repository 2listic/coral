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

export function addConfigurationEntry(
  discovery: Discovery,
  path: string[],
  entry: string,
  definition: JsonObject
) {
  const tree = structuredClone(configuration(discovery))
  const parent = section(tree, path)
  if (entry === '__extra')
    fail(
      'invalid_configuration_entry',
      '__extra is reserved for parameter metadata'
    )
  if (Object.hasOwn(parent, entry))
    fail(
      'configuration_entry_exists',
      `The configuration already has an entry at ${JSON.stringify([...path, entry])}`
    )
  // Define an own data property even if a backend uses a key such as "__proto__".
  Object.defineProperty(parent, entry, { value: definition, enumerable: true })
  return tree
}
