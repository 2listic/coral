import * as executable from './mockExecutable.mjs'
import { mockInterface, nativeGroups } from './mockDecode.mjs'
import { portAt } from './mockRegistry.mjs'

const isFile = (type) =>
  ['mock::LocalFile', 'mock::RemoteFile', 'mock::GenericFile'].includes(type)
const parameterType = {
  string: 'std::string',
  selection: 'std::string',
  int: 'int',
  'unsigned int': 'unsigned int',
  double: 'double',
  bool: 'bool',
}

function fail(code, message, qualified_id) {
  throw Object.assign(new Error(message), { code, qualified_id })
}

function order(keys, edges) {
  const pending = new Set(keys)
  const result = []
  while (pending.size) {
    const ready = [...pending].filter((key) =>
      edges.every(
        ({ source, target }) =>
          String(target) !== key || !pending.has(String(source))
      )
    )
    if (!ready.length) fail('cyclic_network', 'The graph contains a cycle')
    for (const key of ready) {
      result.push(key)
      pending.delete(key)
    }
  }
  return result
}

function parameter(tree, path) {
  return path.reduce(
    (section, key) =>
      section && Object.hasOwn(section, key) ? section[key] : undefined,
    tree
  )
}

function mergeConfiguration(defaults, overrides) {
  const section = (entry) =>
    entry && typeof entry === 'object' && typeof entry.value !== 'string'
  const result = { ...defaults, ...overrides }
  for (const [key, value] of Object.entries(overrides))
    if (
      Object.hasOwn(defaults, key) &&
      section(value) &&
      section(defaults[key])
    )
      result[key] = mergeConfiguration(defaults[key], value)
  return result
}

function selectionChoices(template, values, path) {
  const declaration = parameter(template, path)
  if (declaration?.editor)
    return declaration.editor.kind === 'selection'
      ? declaration.editor.choices
      : undefined
  if (declaration?.selection_options) {
    const parent = parameter(values, path.slice(0, -1))
    return parent?.[declaration.selection_options]?.value
      .split('|')
      .map((option) => option.trim())
      .filter(Boolean)
  }
  const pattern = [declaration?.pattern_description, declaration?.pattern]
    .map((text) => text?.match(/^\[Selection\s+(.*?)\]$/))
    .find(Boolean)
  return pattern?.[1]
    .split('|')
    .map((option) => option.trim())
    .filter(Boolean)
}

function checkDomain(offered, accepted, id) {
  if (
    accepted &&
    (!offered?.length || !offered.every((choice) => accepted.includes(choice)))
  )
    fail(
      'invalid_edge',
      'Selection output offers choices outside the input domain',
      id
    )
}

function literalValue(item, definition, qualified_id) {
  for (const field of ['node_type', 'arguments', 'inputs', 'outputs'])
    if (
      field in item &&
      JSON.stringify(item[field]) !== JSON.stringify(definition[field])
    )
      fail(
        'invalid_network',
        'Literal does not match its registry definition',
        qualified_id
      )
  const keys = Object.keys(item.configuration ?? {})
  if (
    keys.some((key) => key !== 'value' && key !== 'output_value') ||
    (item.parameter_resource && item.type !== 'std::string')
  )
    fail('invalid_network', 'Literal nodes use value', qualified_id)

  const value =
    item.configuration?.value?.value ?? item.value ?? definition.value
  if (item.type === 'std::string') return value
  if (item.type === 'bool' && (value === 'true' || value === 'false'))
    return value
  if (item.type === 'int' && /^[+-]?[0-9]+$/.test(value))
    return BigInt(value).toString()
  if (
    item.type === 'double' &&
    /^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/.test(value)
  )
    return value
  fail(
    'invalid_parameters',
    'Invalid value for ' + item.type + ' literal',
    qualified_id
  )
}

function exposure(node, handle, direction) {
  const port = node.instance_ports?.[direction]?.find(
    (item) => item.port_id === handle && item.configuration_path
  )
  if (!port) fail('invalid_edge', 'Parameter exposure is undeclared')
  return { ...port, path: port.configuration_path }
}

function configurationInput(node, port, definition) {
  if (port === 'value' && definition?.node_type === 'elementary_constructor')
    return { path: ['value'], type: node.type, primitive: true }
  return exposure(node, port, 'inputs')
}

// A connected primitive reports its value as a typed scalar.
function typedScalar(type, text) {
  if (type === 'int' || type === 'double') return Number(text)
  if (type === 'bool') return text === 'true'
  return text
}

function workflowInput(node, { address, port }, childRegistry) {
  const child = node.value.workflow.nodes[address]
  return configurationInput(child, port, childRegistry[child.type])
}

function setFileParameter(tree, [key, ...path], value) {
  if (path.length && !Object.hasOwn(tree, key))
    Object.defineProperty(tree, key, { value: {}, enumerable: true })
  if (path.length) setFileParameter(tree[key], path, value)
  else
    Object.defineProperty(tree, key, {
      value: { value },
      enumerable: true,
      configurable: true,
    })
}

function checkIdentity(target, header) {
  if (!target) return
  if (
    target.id !== header.id ||
    (target.plugin && target.plugin !== header.plugin)
  )
    fail('incompatible_backend', 'Document targets a different backend')
  if (
    target.registry_digest &&
    target.registry_digest !== header.registry_digest
  )
    fail('stale_registry', 'Document registry revision no longer matches')
  if (target.version && target.version !== header.version)
    fail('incompatible_backend', 'Document targets a different backend version')
  for (const plugin of target.plugins ?? []) {
    if (
      !header.plugins?.some(
        ({ id, version }) =>
          id === plugin.id && (!plugin.version || version === plugin.version)
      )
    )
      fail(
        'incompatible_backend',
        'Required plugin is unavailable: ' + plugin.id
      )
  }
}

// The C++ demo preserves the concrete type of an object that passes through
// a base-class input. Follow only unambiguous connections, never a cycle.
function cppType(type) {
  return type
    .replace(/\bconst\b|\s+|\b(?:__cxx11|__1)::/g, '')
    .replace(
      /std::basic_string<char(?:,std::char_traits<char>(?:,std::allocator<char>)?)?>/g,
      'std::string'
    )
    .replace(/,std::monostate(?=[,>])/g, '')
}

function accepts(edge, requested, interfaces, edges, matching) {
  const cpp = matching === 'coral-cpp'
  const normalize = cpp ? cppType : (type) => type
  const seen = new Set()
  while (edge && !seen.has(edge)) {
    seen.add(edge)
    const source = interfaces[edge.source]
    const port = portAt(source, source.outputs[edge.source_output])
    if (!port) return false
    if (
      [port.type, ...(port.bases ?? [])].some(
        (t) => normalize(t) === normalize(requested)
      )
    )
      return true
    if (!cpp || !port.passthrough_input) return false
    const input = source.inputs.findIndex(
      (slot) => source.arguments[slot].port_id === port.passthrough_input
    )
    const producers = edges.filter(
      (e) => e.target === edge.source && e.target_input === input
    )
    if (producers.length !== 1) return false
    edge = producers[0]
  }
  return false
}

function prepare(network, registry, resource, checks) {
  const { configurationDiagnostic, validateNetwork, tasks } = checks
  const steps = {}
  const nodes = {}
  const work = []
  const dependents = {}
  const files = {}
  const effective = {}
  const executables = {}
  const contents = {}
  const transfers = {}
  const scales = {}
  const runtimeInputs = {}
  const unavailable = []
  const fileInputs = new Map()
  const walk = (graph, definitions, prefix = '') => {
    checkIdentity(graph.backend, definitions.__backend)
    const { nodes: graphNodes, edges: graphEdges } = nativeGroups(
      graph.workflow,
      definitions
    )
    const keys = Object.keys(graphNodes)
    const edges = Object.values(graphEdges).map((edge) => ({ ...edge }))
    if (tasks && !keys.length)
      fail('invalid_network', 'Add at least one node to the graph.')
    const runtime = []
    const bindings = []
    const parameters = {}
    const literals = {}
    const domains = {}
    const connections = new Map()

    const interfaces = Object.fromEntries(
      Object.entries(graphNodes).map(([key, item]) => [
        key,
        definitions[item.type]?.arguments &&
          mockInterface(definitions[item.type], item, {
            qualified_id: prefix + key,
          }).layout,
      ])
    )
    const checkConfiguration = (key) => {
      const reason = configurationDiagnostic({
        configuration: parameters[key],
        configuration_schema: interfaces[key].configuration_schema,
      })
      if (reason) fail('invalid_parameters', reason, prefix + key)
    }
    for (const [key, item] of Object.entries(graphNodes)) {
      const qualified_id = prefix + key
      const definition = interfaces[key]
      if (!definition?.arguments)
        fail('unknown_node', 'Unknown type: ' + item.type, qualified_id)
      for (const side of ['inputs', 'outputs']) {
        if (definition.dynamic_ports?.[side]?.binding !== 'path') continue
        for (const entry of item['file_' + side] ?? []) {
          const path = entry.path
          if (!path || path.startsWith('/') || path.split('/').includes('..'))
            fail(
              'incompatible_port',
              'Expected a relative fixture file path',
              qualified_id
            )
        }
      }
      if (item.run_when !== undefined && !definition.supports_run_when)
        fail(
          'unsupported_feature',
          'This node does not support run_when',
          qualified_id
        )
      if (item.qualified_id !== undefined && item.qualified_id !== qualified_id)
        fail(
          'invalid_network',
          'Qualified ID does not match the workflow level',
          qualified_id
        )
      const exposed = Object.values(item.instance_ports ?? {})
        .flat()
        .filter((port) => port.configuration_path)
      const resourceNode =
        item.parameter_resource || definition.parameter_resource
      if (
        exposed.length &&
        !resourceNode &&
        !definition.configuration_exposable
      )
        fail(
          'invalid_parameters',
          'Node cannot expose configuration',
          qualified_id
        )
      if (!prefix && definition.node_type === 'elementary_constructor')
        literals[key] = literalValue(item, definition, qualified_id)
      parameters[key] = structuredClone(
        mergeConfiguration(
          definition.configuration ?? {},
          item.configuration ?? {}
        )
      )
      for (const { configuration_path: path } of resourceNode ? [] : exposed) {
        if (
          typeof parameter(definition.configuration, path)?.value !== 'string'
        )
          fail(
            'invalid_parameters',
            'Unknown configuration exposure',
            qualified_id
          )
      }
      if (item.choices && !definition.selection_source)
        fail(
          'invalid_parameters',
          'Only a selection literal can specialize its choices',
          qualified_id
        )
      if (definition.selection_source) {
        const supplied = item.choices !== undefined || item.value !== undefined
        const options = supplied
          ? (item.choices ?? definition.arguments[0].choices)
          : selectionChoices(definition.configuration, parameters[key], [
              'choice',
            ])
        const value = supplied
          ? (item.value ?? definition.value)
          : parameters[key].choice.value
        if (!options?.includes(value))
          fail(
            'invalid_parameters',
            'Selection value is outside its choices',
            qualified_id
          )
        domains[key] = options
        parameters[key].choice.value = value
      }
      if (resourceNode) {
        if (
          (definition.parameter_resource?.resource_id ?? item.value) !==
          'demo-controls'
        )
          fail('unknown_resource', 'Unknown parameter resource', qualified_id)
        parameters[key] = structuredClone(resource)
        for (const { path, value } of fileInputs.get(qualified_id) ?? [])
          setFileParameter(parameters[key], path, value)
      }
      checkConfiguration(key)
    }
    for (const edge of edges) {
      const source = graphNodes[edge.source]
      const target = graphNodes[edge.target]
      if (!source || !target) fail('invalid_edge', 'Edge endpoint is absent')
      // Task registries expose the literal input as a runtime port. Other
      // profiles can bind it before scheduling, while resolving configuration.
      if (
        tasks &&
        edge.target_handle === 'value' &&
        interfaces[edge.target].node_type === 'elementary_constructor'
      ) {
        const def = interfaces[edge.target]
        edge.target_input = def.inputs.findIndex(
          (i) => def.arguments[i].port_id === 'value'
        )
        delete edge.target_handle
      }
      for (const [direction, key, index, field, fallback] of [
        ['source', edge.source, edge.source_output, 'outputs', null],
        ['target', edge.target, edge.target_input, 'inputs', 1],
      ]) {
        if (index === undefined) continue
        const definition = interfaces[key]
        const argument = definition[field][index]
        const qualifiedId = prefix + key
        if (argument === undefined)
          fail('invalid_edge', 'Unknown ' + direction + ' port', qualifiedId)
        const port = definition.arguments[argument]
        const limit =
          port && 'max_connections' in port ? port.max_connections : fallback
        const address = direction + ':' + key + ':' + index
        const count = (connections.get(address) ?? 0) + 1
        connections.set(address, count)
        if (limit !== null && count > limit)
          fail(
            'invalid_edge',
            direction + ' port accepts at most ' + limit + ' connections',
            qualifiedId
          )
      }
      if (edge.source_handle || edge.target_handle) {
        bindings.push(edge)
      } else {
        const out = interfaces[edge.source]
        const into = interfaces[edge.target]
        const output = out.outputs[edge.source_output]
        const input = into.inputs[edge.target_input]
        const type = out.arguments[output]?.type
        if (into.arguments[input]?.type === 'selection')
          checkDomain(
            domains[edge.source] ?? out.arguments[output]?.choices,
            into.arguments[input].choices,
            prefix + edge.target
          )
        const accepted = into.arguments[input]?.type
        if (
          !type ||
          !accepted ||
          !accepts(
            edge,
            accepted,
            interfaces,
            edges,
            definitions.__backend?.type_matching
          )
        )
          fail('invalid_edge', 'Type mismatch: ' + type + ' to ' + accepted)
        runtime.push(edge)
      }
    }

    for (const key of Object.keys(graphNodes)) {
      const definition = interfaces[key]
      for (const [side, field] of [
        ['source', 'outputs'],
        ['target', 'inputs'],
      ]) {
        definition[field].forEach((arg, index) => {
          const port = definition.arguments[arg]
          const minimum =
            port?.min_connections ??
            (tasks && side === 'target' && !port?.configuration_path ? 1 : 0)
          if ((connections.get(side + ':' + key + ':' + index) ?? 0) < minimum)
            fail(
              'invalid_edge',
              tasks
                ? 'Missing required input: ' +
                    (graphNodes[key].name ??
                      definition.display_name ??
                      definition.type) +
                    ' / ' +
                    port.name
                : field + ' port requires at least ' + minimum + ' connections',
              prefix + key
            )
        })
      }
    }

    // Resolve static configuration before scheduling. A producer can read the
    // configured destination of a file whose contents it will later supply.
    const usedInputs = new Set()
    const inputValues = {}
    for (const key of order(keys, bindings)) {
      const item = graphNodes[key]
      const config = parameters[key]
      let changed = false
      for (const edge of bindings.filter(
        ({ target }) => String(target) === key
      )) {
        const binding = Object.hasOwn(
          item.stage_bindings ?? {},
          edge.target_handle
        )
          ? item.stage_bindings[edge.target_handle]
          : undefined
        const address = binding?.address
        const input = binding
          ? workflowInput(item, binding, definitions[item.type].value.registry)
          : configurationInput(item, edge.target_handle, definitions[item.type])
        const inputKey = JSON.stringify([key, address, input.path])
        if (usedInputs.has(inputKey))
          fail('invalid_edge', 'Duplicate parameter input')
        usedInputs.add(inputKey)
        const destination = parameter(config, input.path)
        const source = graphNodes[edge.source]
        const definition = definitions[source.type]
        const output = edge.source_handle
          ? exposure(source, edge.source_handle, 'outputs')
          : definition.arguments[definition.outputs[edge.source_output]]
        if (
          address === undefined &&
          input.primitive &&
          !edge.source_handle &&
          (output?.runtime_value ||
            Object.hasOwn(runtimeInputs, prefix + edge.source))
        ) {
          // The primitive waits for the value its producer reports on success.
          if ((output?.type ?? source.type) !== input.type)
            fail(
              'invalid_edge',
              'Parameter binding types or paths are incompatible'
            )
          runtime.push(edge)
          runtimeInputs[prefix + key] = {
            source: prefix + edge.source,
            port: output.port_id,
            result:
              interfaces[key].arguments[interfaces[key].outputs[0]].port_id,
          }
          continue
        }
        let sourceType = parameterType[output?.type] ?? output?.type
        const path = output?.path ?? output?.configuration_path
        const offered =
          domains[edge.source] ??
          (path
            ? selectionChoices(
                definition.configuration,
                parameters[edge.source],
                path
              )
            : output?.choices)
        checkDomain(
          offered,
          selectionChoices(
            address === undefined
              ? definitions[item.type].configuration
              : resource,
            config,
            input.path
          ) ?? input.choices,
          prefix + key
        )
        if (sourceType === 'selection') sourceType = 'std::string'
        const value = path
          ? parameter(parameters[edge.source], path)?.value
          : (literals[edge.source] ?? source.value)
        if (
          sourceType !==
            (input.primitive ? input.type : parameterType[input.type]) ||
          typeof value !== 'string' ||
          (!destination && address === undefined && !input.primitive)
        )
          fail(
            'invalid_edge',
            'Parameter binding types or paths are incompatible'
          )
        if (address === undefined && input.primitive) {
          // The connected value replaces the literal for every consumer.
          if (Object.hasOwn(literals, key)) literals[key] = value
          inputValues[key] = typedScalar(item.type, value)
        } else if (address === undefined) {
          destination.value = value
          changed = true
        } else {
          const qualified_id = prefix + key + '_' + address
          const values = fileInputs.get(qualified_id) ?? []
          values.push({ path: input.path, value })
          fileInputs.set(qualified_id, values)
        }
      }
      if (changed) checkConfiguration(key)
    }

    for (const { source, target } of runtime)
      (dependents[prefix + source] ??= []).push(prefix + target)

    for (const key of order(keys, runtime)) {
      const item = graphNodes[key]
      const qualified_id = prefix + key
      const file = isFile(item.type)
      const produced =
        file && runtime.some(({ target }) => String(target) === key)
      const checked =
        (!produced && file) ||
        item.type === 'mock::Selection' ||
        (!tasks &&
          Object.hasOwn(literals, key) &&
          !Object.hasOwn(runtimeInputs, qualified_id))
      const condition = item.run_when
      let outcome
      if (condition) {
        const value = parameter(parameters[key], condition.path)?.value
        if (
          typeof parameter(interfaces[key].configuration, condition.path)
            ?.value !== 'string' ||
          typeof value !== 'string'
        )
          fail('invalid_parameters', 'Unknown run_when path', qualified_id)
        if (value !== condition.equals) outcome = 'condition_false'
      }
      if (
        !outcome &&
        runtime.some(
          (e) =>
            String(e.target) === key &&
            nodes[prefix + e.source].state === 'skipped'
        )
      )
        outcome = 'dependency_skipped'
      if (file && !parameters[key].path?.value)
        fail('invalid_parameters', 'Missing file path', qualified_id)
      if (file && !produced && parameters[key].available?.value === 'false')
        fail('missing_input', 'Required file is missing', qualified_id)
      nodes[qualified_id] = {
        qualified_id,
        state: outcome ? 'skipped' : checked ? 'succeeded' : 'queued',
        ...(outcome && { outcome }),
        ...(Object.hasOwn(inputValues, key) && {
          input_value: inputValues[key],
          port_values: {
            [interfaces[key].arguments[interfaces[key].outputs[0]].port_id]:
              inputValues[key],
          },
        }),
      }
      effective[qualified_id] = parameters[key]
      if (tasks) {
        const inputs = runtime
          .filter((e) => String(e.target) === key)
          .map((edge) => {
            const source = interfaces[edge.source]
            const target = interfaces[key]
            return {
              source: prefix + edge.source,
              output:
                source.arguments[source.outputs[edge.source_output]].port_id,
              input: target.arguments[target.inputs[edge.target_input]].port_id,
            }
          })
        steps[qualified_id] = {
          type: item.type,
          inputs,
          literal: literals[key],
        }
      }
      if (['mock::Executable', 'mock::Stage'].includes(item.type)) {
        const spec = executable.settings(
          parameters[key],
          interfaces[key].configuration,
          fail,
          qualified_id
        )
        executables[qualified_id] = spec
        if (!outcome && spec.outcome === 'unavailable')
          unavailable.push(qualified_id)
      }
      if (item.type === 'mock::Transfer') {
        const source = runtime.find((e) => String(e.target) === key)
        if (source) transfers[qualified_id] = prefix + source.source
      }
      if (item.type === 'mock::Scale' || item.type === 'mock::Gain') {
        const input = runtime.find((e) => String(e.target) === key)
        if (
          !input ||
          !interfaces[input.source].arguments[
            interfaces[input.source].outputs[input.source_output]
          ]?.runtime_value
        )
          fail('invalid_edge', 'Scale needs a runtime source', qualified_id)
        const factor = Number(parameters[key].factor.value)
        const offset = Number(parameters[key].offset.value)
        if (!Number.isFinite(factor) || !Number.isFinite(offset))
          fail(
            'invalid_parameters',
            'Expected a numeric factor and offset',
            qualified_id
          )
        scales[qualified_id] = {
          source: prefix + input.source,
          port: interfaces[input.source].arguments[
            interfaces[input.source].outputs[input.source_output]
          ].port_id,
          factor,
          offset,
        }
      }
      if (file) {
        if (produced) {
          const writer = runtime.find(
            ({ target }) => String(target) === key
          ).source
          const list = (files[prefix + writer] ??= [])
          if (
            list.some(
              (id) => effective[id].path.value === parameters[key].path.value
            )
          )
            fail(
              'invalid_parameters',
              'Ambiguous output name for producer',
              prefix + writer
            )
          list.push(qualified_id)
        } else contents[qualified_id] = parameters[key].contents.value
      } else if (!outcome && !checked) {
        work.push(qualified_id)
      }
      if (item.node_type === 'network') {
        const child = definitions[item.type].value?.registry
        if (!child) fail('unknown_node', 'Missing child registry', qualified_id)
        walk(item.value, child, qualified_id + '_')
      }
    }
    const connectionsByStage = new Map()
    for (const edge of runtime) {
      for (const [side, field, peer, index] of [
        ['source', 'outputs', 'target', 'source_output'],
        ['target', 'inputs', 'source', 'target_input'],
      ]) {
        const id = prefix + edge[side]
        if (!executables[id] || !isFile(graphNodes[edge[peer]].type)) continue
        const def = interfaces[edge[side]]
        // Aggregate file ports accept multiple files keyed by path. Members
        // of a dynamic family have a binding and an individual settings key.
        const argument = def.arguments[def[field][edge[index]]]
        const port = argument.binding ? argument.port_id : undefined
        const connections = connectionsByStage.get(id) ?? {
          inputs: [],
          outputs: [],
        }
        connections[field].push({ port, file: prefix + edge[peer] })
        connectionsByStage.set(id, connections)
      }
    }
    for (const key of keys) {
      const id = prefix + key
      if (executables[id])
        executable.connect(
          { executables, effective, contents },
          id,
          connectionsByStage.get(id) ?? { inputs: [], outputs: [] },
          fail
        )
    }
  }
  if (validateNetwork && !validateNetwork(network))
    fail('invalid_network', 'Invalid saved workflow')
  walk(network, registry)
  return {
    nodes,
    work,
    ...(tasks && { steps }),
    files,
    effective,
    dependents,
    executables,
    contents,
    transfers,
    scales,
    runtimeInputs,
    unavailable,
  }
}

export { fail, checkIdentity, prepare }
