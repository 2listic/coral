import { demoService } from '../../../backends/mock/src/mockDemo.mjs'
import { mockDiagnostic } from '../../../backends/mock/src/mockService.mjs'
import Ajv2020 from 'ajv/dist/2020.js'
import parameters from '../../../schemas/parameters.schema.json'
import { configurationKeyKeyword } from '../../../protocol/configurationKeys'
import type {
  ConfigurationSchema,
  ParameterTree,
} from '../types/parameterTypes'
import type { ExecutionReply, SavedWorkflow } from '../types/executionService'
import { browserMockFixture } from './browserMockExamples'
import type { BrowserMockExample } from './browserMockLabels'
import type { BrowserExchange } from './browserTransport'
import mapUrl from '../../../backends/mock/examples/board-a/map.png?inline'
import profile from '../../../backends/mock/examples/board-a/profile.csv?raw'

const validator = new Ajv2020({
  strictTypes: false,
  addUsedSchema: false,
}).addKeyword(configurationKeyKeyword)
const validTree = validator.compile(parameters)

export function browserMock(selected: BrowserMockExample) {
  const { backend, definitions, workflow, extensions } =
    browserMockFixture(selected)
  const example: SavedWorkflow = {
    version: 1,
    registry: backend,
    registries: {
      [backend]: Object.fromEntries(
        Object.entries(definitions).map(([type, { inputs, outputs }]) => [
          type,
          { inputs, outputs },
        ])
      ),
    },
    workflow,
    ...(extensions && { extensions }),
  }
  const dispatch = demoService({
    backend,
    definitions,
    configurationDiagnostic: ({
      configuration,
      configuration_schema,
    }: ParametersForValidation) => {
      if (!configuration_schema) return
      if (!validTree(configuration))
        return validator.errorsText(validTree.errors)
      const valid = validator.compile(configuration_schema)
      if (!valid(configuration)) return validator.errorsText(valid.errors)
    },
    profile: () => profile,
    map: () => atob(mapUrl.split(',')[1]),
  })
  const exchange: BrowserExchange = async (request, profile) => {
    const { version, operation } = request
    if (profile)
      return {
        version,
        error: {
          code: 'unsupported_operation',
          message: 'The browser mock does not support backend profiles.',
        },
      }
    try {
      return {
        version,
        operation,
        result: structuredClone(dispatch(request)),
      } as ExecutionReply
    } catch (reason) {
      return { version, operation, error: mockDiagnostic(reason) }
    }
  }
  return {
    exchange: Object.assign(exchange, { ephemeral: true as const }),
    example,
  }
}

type ParametersForValidation = {
  configuration: ParameterTree
  configuration_schema: ConfigurationSchema | undefined
}
