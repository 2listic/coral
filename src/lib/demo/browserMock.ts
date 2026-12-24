import { demoService } from '../../../protocol/mockDemo.mjs'
import { mockDiagnostic } from '../../../protocol/mockService.mjs'
import { assertConfiguration } from '../parameters/configurationSchema'
import type { StandardNodeDefinition } from '../types/nodeTypes'
import { validateGraphData } from '../graph/graphParser'
import type {
  ExecutionReply,
  SavedWorkflow,
  WorkflowDocument,
} from '../types/executionService'
import { browserMockFixture } from './browserMockExamples'
import type { BrowserMockExample } from './browserMockLabels'
import type { BrowserExchange } from './browserTransport'
import mapUrl from './board-a/map.png?inline'
import profile from './board-a/profile.csv?raw'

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
    // The exported C++ registry has inheritance and pass-through ports.
    // Reuse the editor's C++ type rules for this validation-only example.
    validateTypes:
      selected !== 'immersx'
        ? undefined
        : (
            workflow: WorkflowDocument['workflow'],
            registry: Record<string, StandardNodeDefinition>
          ) => {
            const [, invalid] = validateGraphData(
              { workflow },
              (type) => registry[type]
            )
            if (invalid.length) throw new Error(invalid[0].error)
          },
    configurationDiagnostic: ({
      configuration,
      configuration_schema,
    }: ParametersForValidation) => {
      if (configuration_schema)
        assertConfiguration(configuration, configuration_schema)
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
  configuration: Parameters<typeof assertConfiguration>[0]
  configuration_schema: Parameters<typeof assertConfiguration>[1]
}
