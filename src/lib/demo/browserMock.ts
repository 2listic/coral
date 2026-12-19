import { canvasRegistry } from '../../../protocol/registry.mjs'
import { flattenGroups, openWorkflow } from '../../../protocol/workflow.mjs'
import { validateGraphData } from '../graph/graphParser'
import { inheritedParameters } from '../parameters/configurationPreview'
import { assertConfiguration } from '../parameters/configurationSchema'
import type {
  NodeRunStatus,
  RegistryDocument,
  RunStatus,
  SavedWorkflow,
  WireWorkflow,
} from '../types/executionService'
import type { StandardNodeDefinition } from '../types/nodeTypes'
import {
  browserMockFixture,
  type BrowserMockExample,
} from './browserMockExamples'
import type { BrowserExchange } from './browserTransport'

type Step = { id: string; path: string[]; layer: number }

function planWorkflow(
  document: WireWorkflow,
  registry: RegistryDocument,
  definitions: RegistryDocument
): Step[] {
  if (
    !('registries' in document) ||
    document.registry !== registry.__backend.id
  )
    throw new Error('Load a workflow for the active demo registry.')

  const { network, paths } = openWorkflow(document, definitions)
  const workflow = flattenGroups(network.workflow, definitions)
  const entries = Object.entries(workflow.nodes)
  if (!entries.length) throw new Error('Add at least one node to the graph.')

  const definitionFor = (type: string) =>
    definitions[type] as StandardNodeDefinition
  const [, invalid] = validateGraphData({ workflow }, definitionFor)
  if (invalid.length) throw new Error(invalid[0].error)

  const dependencies = new Map<string, Set<string>>()
  const inputCounts = new Map<string, number>()
  const outputCounts = new Map<string, number>()
  for (const id of Object.keys(workflow.nodes)) dependencies.set(id, new Set())
  for (const edge of Object.values(workflow.edges)) {
    dependencies.get(String(edge.target))!.add(String(edge.source))
    if (edge.target_input !== undefined) {
      const key = `${edge.target}:${edge.target_input}`
      inputCounts.set(key, (inputCounts.get(key) ?? 0) + 1)
    }
    if (edge.source_output !== undefined) {
      const key = `${edge.source}:${edge.source_output}`
      outputCounts.set(key, (outputCounts.get(key) ?? 0) + 1)
    }
  }

  for (const [id, node] of entries) {
    const definition = definitionFor(node.type)
    if (node.configuration || definition.configuration_schema)
      assertConfiguration(
        inheritedParameters(
          definition.configuration ?? {},
          node.configuration ?? {}
        ),
        definition.configuration_schema
      )
    for (const [index, argument] of definition.inputs.entries()) {
      const port = definition.arguments[argument]
      const count = inputCounts.get(`${id}:${index}`) ?? 0
      const min = port.min_connections ?? (port.configuration_path ? 0 : 1)
      const max = port.max_connections === undefined ? 1 : port.max_connections
      const name = `${node.name ?? definition.display_name ?? node.type} / ${port.name}`
      if (count < min) throw new Error(`Missing required input: ${name}.`)
      if (max !== null && count > max)
        throw new Error(`Too many connections to ${name}.`)
    }
    for (const [index, argument] of definition.outputs.entries()) {
      const max = definition.arguments[argument]?.max_connections
      if (max != null && (outputCounts.get(`${id}:${index}`) ?? 0) > max)
        throw new Error(
          `Too many connections from node ${node.name ?? node.type}.`
        )
    }
  }

  const steps: Step[] = []
  const pending = new Set(dependencies.keys())
  while (pending.size) {
    const ready = [...pending].filter((id) =>
      [...dependencies.get(id)!].every((source) => !pending.has(source))
    )
    if (!ready.length) throw new Error('The graph contains a cycle.')
    const layer = (steps.at(-1)?.layer ?? -1) + 1
    for (const id of ready) {
      steps.push({ id, path: paths[id], layer })
      pending.delete(id)
    }
  }
  return steps
}

function runStatus(run_id: string, started: number, steps: Step[]): RunStatus {
  const end = steps.at(-1)!.layer + 1
  const layer = Math.min(end, Math.floor((Date.now() - started) / 600) - 1)
  const nodes = Object.fromEntries(
    steps.map(({ id, path, layer: scheduled }): [string, NodeRunStatus] => [
      id,
      {
        qualified_id: id,
        node_path: path,
        state:
          scheduled < layer
            ? 'succeeded'
            : scheduled === layer
              ? 'running'
              : 'queued',
      },
    ])
  )
  return {
    run_id,
    revision: layer + 2,
    state: layer === end ? 'succeeded' : layer < 0 ? 'queued' : 'running',
    nodes,
  }
}

export function browserMock(selected: BrowserMockExample = 'starter') {
  const { backend, definitions, workflow } = browserMockFixture(selected)
  const immersx = selected === 'immersx'
  const registry: RegistryDocument = {
    ...definitions,
    __backend: {
      id: backend,
      ...(immersx && { type_matching: 'coral-cpp' }),
      operations: immersx
        ? ['describe', 'validate']
        : ['describe', 'validate', 'submit', 'status'],
      configuration_digest: 'sha256:' + '0'.repeat(64),
      registry_digest: 'sha256:' + (immersx ? '2' : '1').repeat(64),
    },
  }
  const canvas = canvasRegistry(registry)
  const runs = new Map<string, { started: number; steps: Step[] }>()
  const example: SavedWorkflow = {
    version: 1,
    registry: backend,
    registries: { [backend]: definitions },
    workflow,
  }
  const exchange: BrowserExchange = async (request, profile) => {
    const { version, operation } = request
    if (profile || !registry.__backend.operations?.includes(operation))
      return {
        version,
        error: {
          code: 'unsupported_operation',
          message: profile
            ? 'The browser mock does not support backend profiles.'
            : immersx
              ? 'The ImmersX browser example supports graph validation only.'
              : 'This operation is unavailable in the browser mock.',
        },
      }

    if (operation === 'describe')
      return { version, operation, result: registry }
    if (operation === 'status') {
      const run = runs.get(request.run_id)
      return run
        ? {
            version,
            operation,
            result: runStatus(request.run_id, run.started, run.steps),
          }
        : {
            version,
            operation,
            error: { code: 'unknown_run', message: 'Unknown simulated run.' },
          }
    }
    if (operation !== 'validate' && operation !== 'submit')
      throw new Error('Unknown browser mock operation.')

    try {
      const steps = planWorkflow(request.network, registry, canvas)
      if (operation === 'validate')
        return { version, operation, result: { valid: true } }
      const id = 'run-' + crypto.randomUUID().replaceAll('-', '')
      const started = Date.now()
      runs.set(id, { started, steps })
      return { version, operation, result: runStatus(id, started, steps) }
    } catch (reason) {
      return {
        version,
        operation,
        error: {
          code: 'invalid_workflow',
          message: reason instanceof Error ? reason.message : String(reason),
        },
      }
    }
  }
  return { exchange, example }
}
