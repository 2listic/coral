import { canvasRegistry } from '../../../protocol/registry.mjs'
import { flattenGroups, openWorkflow } from '../../../protocol/workflow.mjs'
import { validateGraphData } from '../graph/graphParser'
import { inheritedParameters } from '../parameters/configurationPreview'
import { parameterAtPath } from '../parameters/parameterPorts'
import { assertConfiguration } from '../parameters/configurationSchema'
import type {
  ExecutionRequest,
  ExecutionReply,
  NodeRunStatus,
  RegistryDocument,
  RunStatus,
  SavedWorkflow,
  WireWorkflow,
} from '../types/executionService'
import type { StandardNodeDefinition } from '../types/nodeTypes'
import {
  boardScan,
  browserMockFixture,
  type BrowserMockExample,
} from './browserMockExamples'
import type { BrowserExchange } from './browserTransport'
import mapUrl from './board-a/map.png?inline'
import profile from './board-a/profile.csv?raw'

// Fixed outputs from the manual's Board A run. Only registered files can be read.
const scanFiles = [
  {
    name: 'profile.csv',
    media_type: 'text/csv',
    artifact_revision: 'board-a-profile-v1',
    bytes: () => profile,
  },
  {
    name: 'map.png',
    media_type: 'image/png',
    artifact_revision: 'board-a-map-v1',
    bytes: () => atob(mapUrl.split(',')[1]),
  },
]

type SimulatedValue = number | number[]
type Step = {
  type: string
  id: string
  path: string[]
  layer: number
  values: Record<string, SimulatedValue>
}
type Group = { id: string; path: string[]; members: Step[] }
type Plan = { steps: Step[]; groups: Group[] }

function simulate(
  type: string,
  inputs: Record<string, SimulatedValue>,
  configuredValue: string | undefined
): Step['values'] {
  const { samples, threshold, value } = inputs
  switch (type) {
    case 'double':
    case 'int': {
      const scalar = value ?? Number(configuredValue)
      return typeof scalar === 'number' && Number.isFinite(scalar)
        ? { self: scalar }
        : {}
    }
    case 'demo::Sample':
      return { samples: [0.125, 0.25, 0.5, 0.75, 0.875] }
    case 'demo::Filter':
      return Array.isArray(samples) && typeof threshold === 'number'
        ? { samples: samples.filter((sample) => sample >= threshold) }
        : {}
    case 'demo::Mean':
      return Array.isArray(samples) && samples.length > 0
        ? {
            mean: Number(
              (
                samples.reduce((sum, sample) => sum + sample, 0) /
                samples.length
              ).toFixed(6)
            ),
          }
        : {}
    case 'demo::Count':
      return Array.isArray(samples) ? { count: samples.length } : {}
    default:
      return {}
  }
}

function planWorkflow(
  document: WireWorkflow,
  registry: RegistryDocument,
  definitions: RegistryDocument
): Plan {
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
  const incoming = new Map<string, (typeof workflow.edges)[string][]>()
  for (const edge of Object.values(workflow.edges)) {
    const target = String(edge.target)
    dependencies.get(target)!.add(String(edge.source))
    const edges = incoming.get(target) ?? []
    edges.push(edge)
    incoming.set(target, edges)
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

  const steps = new Map<string, Step>()
  const portId = (id: string, side: 'inputs' | 'outputs', index: number) => {
    const definition = definitionFor(workflow.nodes[id].type)
    return definition.arguments[definition[side][index]]?.port_id
  }
  let layer = 0
  const pending = new Set(dependencies.keys())
  while (pending.size) {
    const ready = [...pending].filter((id) =>
      [...dependencies.get(id)!].every((source) => !pending.has(source))
    )
    if (!ready.length) throw new Error('The graph contains a cycle.')
    for (const id of ready) {
      const node = workflow.nodes[id]
      const inputs: Record<string, SimulatedValue> = {}
      for (const edge of incoming.get(id) ?? []) {
        if (edge.source_output === undefined || edge.target_input === undefined)
          continue
        const source = String(edge.source)
        const output = portId(source, 'outputs', edge.source_output)
        const input = portId(id, 'inputs', edge.target_input)
        const value =
          output === undefined ? undefined : steps.get(source)?.values[output]
        if (input && value !== undefined) inputs[input] = value
      }
      const literal =
        (node.configuration &&
          parameterAtPath(node.configuration, ['value'])?.value) ??
        (typeof node.value === 'string' ? node.value : undefined)
      steps.set(id, {
        id,
        type: node.type,
        path: paths[id],
        layer,
        values: simulate(node.type, inputs, literal),
      })
      pending.delete(id)
    }
    layer++
  }
  const scheduled = [...steps.values()]
  const groups = Object.entries(paths).flatMap(([id, path]) => {
    const members = scheduled.filter(
      (step) =>
        step.path.length > path.length &&
        path.every((segment, i) => segment === step.path[i])
    )
    return members.length ? [{ id, path, members }] : []
  })
  return { steps: scheduled, groups }
}

function runStatus(run_id: string, started: number, plan: Plan): RunStatus {
  const { steps, groups } = plan
  const end = steps.at(-1)!.layer + 1
  const layer = Math.min(
    end,
    Math.floor((performance.now() - started) / 600) - 1
  )
  const nodes = Object.fromEntries(
    steps.map(
      ({ id, path, layer: scheduled, values }): [string, NodeRunStatus] => [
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
          ...(scheduled < layer && {
            port_values: Object.fromEntries(
              Object.entries(values).filter(
                (entry): entry is [string, number] =>
                  typeof entry[1] === 'number'
              )
            ),
          }),
        },
      ]
    )
  )
  for (const { id, path, members } of groups) {
    nodes[id] = {
      qualified_id: id,
      node_path: path,
      state: members.every((member) => member.layer < layer)
        ? 'succeeded'
        : members.some((member) => member.layer <= layer)
          ? 'running'
          : 'queued',
    }
  }
  return {
    run_id,
    revision: layer + 2,
    state: layer === end ? 'succeeded' : layer < 0 ? 'queued' : 'running',
    nodes,
  }
}

function scanArtifact(
  request: Extract<ExecutionRequest, { operation: 'artifact' }>,
  ready: Step[]
): ExecutionReply {
  const { version, operation } = request
  const error = (code: string, message: string) => ({
    version,
    operation,
    error: { code, message },
  })
  const { node_path, qualified_id, name, offset, artifact_revision } = request
  const found = ready.some(({ id, path }) =>
    node_path
      ? JSON.stringify(path) === JSON.stringify(node_path)
      : id === qualified_id
  )
  const file = scanFiles.find((entry) => entry.name === name)
  if (!found || !file)
    return error('artifact_not_found', 'No such simulated output.')
  if (
    artifact_revision !== undefined &&
    artifact_revision !== file.artifact_revision
  )
    return error('artifact_changed', 'The prepared file has changed.')
  const bytes = file.bytes()
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > bytes.length)
    return error('invalid_offset', 'Invalid file offset.')
  return {
    version,
    operation,
    result: {
      name,
      media_type: file.media_type,
      artifact_revision: file.artifact_revision,
      data: btoa(bytes.slice(offset)),
      next_offset: null,
    },
  }
}

export function browserMock(selected: BrowserMockExample) {
  const { backend, definitions, workflow, extensions } =
    browserMockFixture(selected)
  const immersx = selected === 'immersx'
  const registry: RegistryDocument = {
    ...definitions,
    __backend: {
      id: backend,
      ...(immersx && { type_matching: 'coral-cpp' }),
      operations: immersx
        ? ['describe', 'validate']
        : ['describe', 'validate', 'submit', 'status', 'outputs', 'artifact'],
      configuration_digest: 'sha256:' + '0'.repeat(64),
      registry_digest: 'sha256:' + (immersx ? '2' : '1').repeat(64),
    },
  }
  const canvas = canvasRegistry(registry)
  const runs = new Map<string, { started: number; plan: Plan }>()
  const example: SavedWorkflow = {
    version: 1,
    registry: backend,
    registries: { [backend]: definitions },
    workflow,
    ...(extensions && { extensions }),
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
    if (
      operation === 'status' ||
      operation === 'outputs' ||
      operation === 'artifact'
    ) {
      const { run_id } = request
      const run = runs.get(run_id)
      if (!run)
        return {
          version,
          operation,
          error: { code: 'unknown_run', message: 'Unknown simulated run.' },
        }
      const result = runStatus(run_id, run.started, run.plan)
      if (operation === 'status') return { version, operation, result }
      const ready = run.plan.steps.filter(
        ({ type, id }) =>
          type === boardScan && result.nodes[id].state === 'succeeded'
      )
      if (request.operation === 'artifact') return scanArtifact(request, ready)
      const files = scanFiles.map(
        ({ name, media_type, artifact_revision }) => ({
          name,
          media_type,
          artifact_revision,
        })
      )
      return {
        version,
        operation: 'outputs',
        result: {
          run_id,
          outputs: Object.fromEntries(ready.map(({ id }) => [id, files])),
          node_paths: Object.fromEntries(
            ready.map(({ id, path }) => [id, path])
          ),
        },
      }
    }
    if (operation !== 'validate' && operation !== 'submit')
      throw new Error('Unknown browser mock operation.')

    try {
      const plan = planWorkflow(request.network, registry, canvas)
      if (operation === 'validate')
        return { version, operation, result: { valid: true } }
      const id = 'run-' + crypto.randomUUID().replaceAll('-', '')
      const started = performance.now()
      runs.set(id, { started, plan })
      return { version, operation, result: runStatus(id, started, plan) }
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
