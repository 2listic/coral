import type { SavedWorkflow } from '../../../src/lib/types/executionService.js'
import {
  checkWorkflow,
  fail,
  type Discovery,
  type JsonObject,
} from './backend.ts'
import { applyAutoLayout } from '../../../src/lib/graph/autoLayout.ts'
import { registeredNode } from './graph.ts'
import { checkGraph } from './graphEditing.ts'
import {
  fileType,
  matchCommand,
  programsFor,
  type Program,
} from './bashProfile.ts'
import { maxNodes, type Invocation } from './bashWords.ts'

type Step = ReturnType<typeof matchCommand>
type Endpoint = { node: string; port: string }

function reject(message: string): never {
  fail('unsupported_workflow', message)
}

function summary(steps: Step[], discovery: Discovery) {
  const outputs = steps.flatMap((step) => [...step.output.values()])
  const produced = new Set(outputs)
  const inputs = new Set(
    steps
      .flatMap((step) => [...step.input.values()])
      .filter((name) => !produced.has(name))
  )
  if (new Set(steps.map((step) => step.program.host)).size !== 1)
    reject('Use one local host for the entire pipeline.')
  return { inputs: [...inputs], outputs, ...discovery.digests }
}

function dynamicPorts(program: Program, kind: 'input' | 'output') {
  const keys = new Set<string>()
  for (const arg of program.argv) {
    if (typeof arg !== 'string' && arg.kind === kind && arg.dynamic)
      keys.add(arg.key)
  }
  return [...keys].map((id) => ({ id, port_id: id }))
}

export function importCommands(commands: Invocation[], discovery: Discovery) {
  const programs = programsFor(discovery)
  const steps = commands.map((command) => matchCommand(programs, command))
  const result = summary(steps, discovery)
  if (steps.length + result.inputs.length + result.outputs.length > maxNodes)
    fail(
      'unsupported_bash',
      `Import at most ${maxNodes} nodes including files.`
    )
  const registry = discovery.header.id
  const document: SavedWorkflow = {
    version: 1,
    registry,
    registries: { [registry]: {} },
    workflow: { nodes: {}, edges: {} },
  }
  const { nodes, edges } = document.workflow
  const links: { id: string; source: string; target: string }[] = []
  const files = new Map<
    string,
    { id: string; target: string; input_file: boolean; output_file: boolean }
  >()
  function add(type: string, id: string, settings: JsonObject) {
    const { node } = registeredNode(discovery, document, [], type, id, settings)
    nodes[id] = node
  }
  function connect(source: Endpoint, target: Endpoint) {
    const id = String(links.length)
    edges[id] = { source, target }
    links.push({ id, source: source.node, target: target.node })
  }

  for (const [index, step] of steps.entries()) {
    const { program } = step
    const id = String(index)
    const inputs = dynamicPorts(program, 'input')
    const outputs = dynamicPorts(program, 'output')
    add(program.type, id, {
      ...(inputs.length && { file_inputs: inputs }),
      ...(outputs.length && { file_outputs: outputs }),
      ...(step.config.size && {
        configuration: Object.fromEntries(step.config),
      }),
    })
    for (const [port, path] of step.input) {
      const file = files.get(path) ?? {
        id: String(steps.length + files.size),
        target: program.target,
        output_file: false,
        input_file: true,
      }
      file.input_file = true
      files.set(path, file)
      connect({ node: file.id, port: 'Read by' }, { node: id, port })
    }
    for (const [port, path] of step.output) {
      if (files.has(path))
        fail(
          'unsupported_bash',
          `Line ${commands[index].line}: cannot overwrite or reuse ${path} as an output.`
        )
      const file = {
        id: String(steps.length + files.size),
        target: program.target,
        input_file: false,
        output_file: true,
      }
      files.set(path, file)
      connect({ node: id, port }, { node: file.id, port: 'Produced by' })
    }
  }
  for (const [path, { id, ...settings }] of files) {
    add(fileType, id, {
      name: path,
      configuration: {
        ...settings,
        path,
        location: settings.output_file ? 'rundir' : 'workdir',
      },
    })
  }
  const layout = applyAutoLayout(
    Object.keys(nodes).map((id) => ({
      id,
      position: { x: 0, y: 0 },
      data: {},
    })),
    links
  )
  for (const { id, position } of layout)
    (nodes[id] as JsonObject).position = position
  return {
    document: checkGraph(checkWorkflow(document), discovery.registry),
    ...result,
    notes: [
      'Commands use the active profile. Only declared file dependencies impose ordering. Place inputs in the target workdir and validate the document before submission.',
    ],
  }
}
