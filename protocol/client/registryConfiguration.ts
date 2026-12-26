import Ajv2020 from 'ajv/dist/2020.js'
import { configurationKeyKeyword } from '../configurationKeys.js'

export function registryConfigurationValidator() {
  return new Ajv2020({
    strict: false,
    addUsedSchema: false,
    ownProperties: true,
    allErrors: true,
  }).addKeyword(configurationKeyKeyword)
}

type PublishedConfiguration = {
  configuration?: unknown
  configuration_schema?: object | boolean
}

type RegistryHeader = PublishedConfiguration & {
  id?: string
  unavailable_targets?: Record<string, string>
}

type RegistryNode = PublishedConfiguration & {
  value?: { registry?: Record<string, unknown> }
}

function configurationDiagnostic(entry: PublishedConfiguration, ajv: Ajv2020) {
  if (entry.configuration_schema === undefined) return
  try {
    const validate = ajv.compile(entry.configuration_schema)
    if (!validate(entry.configuration))
      return ajv.errorsText(validate.errors, { dataVar: 'configuration' })
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/**
 * Keep valid types from a structurally valid registry or progress batch.
 * A bad scope header makes that scope unusable.
 */
export function checkRegistryConfiguration<T extends Record<string, unknown>>(
  registry: T,
  ajv: Ajv2020
): T {
  const header = registry.__backend as RegistryHeader | undefined
  const checked: Record<string, unknown> = { ...registry }
  const unavailable = new Map(Object.entries(header?.unavailable_targets ?? {}))
  if (header) {
    const reason = configurationDiagnostic(header, ajv)
    if (reason) throw new Error(`${header.id ?? '__backend'}: ${reason}`)
  }

  for (const [type, value] of Object.entries(registry)) {
    if (type.startsWith('__')) continue
    const node = value as RegistryNode
    const reason = configurationDiagnostic(node, ajv)
    if (reason) {
      delete checked[type]
      unavailable.set(type, reason)
      continue
    }

    if (node.value?.registry) {
      try {
        checked[type] = {
          ...node,
          value: {
            ...node.value,
            registry: checkRegistryConfiguration(node.value.registry, ajv),
          },
        }
      } catch (error) {
        delete checked[type]
        unavailable.set(
          type,
          error instanceof Error ? error.message : String(error)
        )
      }
    }
  }
  if (header && unavailable.size)
    checked.__backend = {
      ...header,
      unavailable_targets: Object.fromEntries(unavailable),
    }
  return checked as T
}
