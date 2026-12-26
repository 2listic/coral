import type Ajv2020 from 'ajv/dist/2020.js'
import { checkRegistryConfiguration } from './client/registryConfiguration.js'
import {
  executionVersion,
  type ExecutionRequest,
  type ExecutionReply,
} from '../src/lib/types/executionService.js'
import type { SettingsTarget } from '../src/lib/types/settingsFile.js'

export function requireSettingsTarget(
  target: SettingsTarget,
  active: SettingsTarget
) {
  const qualified = ({ id, plugin }: SettingsTarget) =>
    plugin ? `${id}/${plugin}` : id
  if (target.id !== active.id || target.plugin !== active.plugin)
    throw new Error(
      `Settings target ${qualified(target)}. The active backend is ${qualified(active)}.`
    )
  if (target.version !== undefined && target.version !== active.version)
    throw new Error(`Settings require backend version ${target.version}.`)
  for (const plugin of target.plugins ?? []) {
    if (
      !active.plugins?.some(
        ({ id, version }) =>
          id === plugin.id &&
          (plugin.version === undefined || version === plugin.version)
      )
    )
      throw new Error(`Settings require backend plugin ${plugin.id}.`)
  }
}

// A schema-valid response can still belong to another operation or run.
export function executionResponse(
  request: ExecutionRequest,
  document: unknown,
  responseSchema: (value: unknown) => value is ExecutionReply,
  configurationAjv: Ajv2020
): ExecutionReply {
  if (!responseSchema(document)) {
    throw new Error('The backend returned an invalid execution response')
  }
  const response = document
  if (
    response.operation !== undefined &&
    response.operation !== request.operation
  ) {
    throw new Error('The backend replied to a different operation')
  }
  if ('result' in response && 'run_id' in request) {
    const result = response.result
    if (request.operation === 'replay') {
      if ('source_run_id' in result && result.source_run_id !== request.run_id)
        throw new Error('The backend replayed a different run')
    } else if ('run_id' in result && result.run_id !== request.run_id)
      throw new Error('The backend replied for a different run')
    if (
      request.operation === 'artifact' &&
      'name' in result &&
      result.name !== request.name
    )
      throw new Error('The backend returned a different artifact')
  }
  if ('result' in response && response.operation === 'configure') {
    const checked = !('__backend' in response.result)
    if (
      request.operation !== 'configure' ||
      checked !== !!request.validate_only
    )
      throw new Error('Unexpected configuration response from the backend')
    if (checked) return response
  }
  if (
    'result' in response &&
    (response.operation === 'describe' || response.operation === 'configure') &&
    '__backend' in response.result
  ) {
    try {
      return {
        ...response,
        result: checkRegistryConfiguration(response.result, configurationAjv),
      }
    } catch (error) {
      return {
        version: executionVersion,
        operation: response.operation,
        error: {
          code: 'invalid_configuration',
          message: error instanceof Error ? error.message : String(error),
        },
      }
    }
  }
  return response
}
