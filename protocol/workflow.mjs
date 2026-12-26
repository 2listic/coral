import { instanceFileName } from './dynamicPorts.mjs'
// Named endpoints are resolved against the live registry only at the adapter boundary.
import {
  canvasRegistry,
  nativeRegistry,
  publicRegistry,
  PRIMITIVE_VALUE_PATH,
  primitiveValuePort,
} from './registry.mjs'

// The native adapter still needs positional arguments for the executable graph.
// Carry the same scoped definitions when lowering an offline editor registry.
function adapterRegistry(registry) {
  function lower(entries) {
    const definition = Object.entries(entries).find(
      ([key]) => !key.startsWith('__')
    )?.[1]
    return definition && !Array.isArray(definition.inputs)
      ? nativeRegistry(entries)
      : entries
  }
  const result = lower(registry)
  if (result !== registry && registry[editorScopes])
    Object.defineProperty(result, editorScopes, {
      value: new Map(
        [...registry[editorScopes]].map(([key, scope]) => [key, lower(scope)])
      ),
    })
  return result
}
const sides = [
  ['source', 'outputs', 'source_output'],
  ['target', 'inputs', 'target_input'],
]
const instanceFields = [
  'name',
  'position',
  'configuration',
  'choices',
  'file_inputs',
  'file_outputs',
  'instance_ports',
  'run_when',
]
const pick = (object, fields) =>
  Object.fromEntries(
    fields
      .filter((key) => object[key] !== undefined)
      .map((key) => [key, object[key]])
  )
const entries = (object = {}) => Object.entries(object)
const mapValues = (object, fn) =>
  Object.fromEntries(
    entries(object).map(([key, value]) => [key, fn(value, key)])
  )
const has = (obj, key) => Object.hasOwn(obj ?? {}, key)
const error = (message, code = 'invalid_network', location = {}) => {
  throw Object.assign(new Error(message), { code, ...location })
}

// Allocate once, when a port is first exposed. Subsequent edits keep its ID.
export function configurationPortId(path, usedIds) {
  const base =
    path
      .at(-1)
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'parameter'
  const used = new Set(usedIds)
  let id = base
  for (let suffix = 2; used.has(id); ++suffix) id = base + '_' + suffix
  return id
}

const isConfiguration = (entry) => has(entry, 'configuration_path')
const legacyHandle = (id) =>
  typeof id === 'string' && /^parameter-(input|output)-/.test(id)
const samePath = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const migrationGuide = 'See docs/migrate-v1-ports.md.'
const legacyFields =
  'Replace configuration_exposures and parameter_bindings with named instance_ports. Mark file resources with parameter_resource: true. ' +
  migrationGuide
const legacyEdge =
  'Replace path-based handles with the matching instance_ports port_id. ' +
  migrationGuide

// Check the public representation before decoding it to private editor metadata.
// Only descend through workflow containers, never through arbitrary parameters.
export function assertCurrentPortFormat(document) {
  function check(graph, parent) {
    for (const [key, node] of entries(graph?.nodes)) {
      const node_path = [...parent, node?.id ?? key]
      if (
        has(node, 'configuration_exposures') ||
        has(node, 'parameter_bindings')
      )
        error(
          'Node ' + node_path.join(' / ') + ': ' + legacyFields,
          'invalid_network',
          { node_path }
        )
      if (node?.workflow || node?.value?.workflow) {
        for (const direction of ['inputs', 'outputs'])
          for (const [, endpoint] of entries(node[direction]))
            if (legacyHandle(endpoint?.port))
              error(
                'Binding on ' + node_path.join(' / ') + ': ' + legacyEdge,
                'invalid_edge',
                { node_path }
              )
        check(node.workflow ?? node.value.workflow, node_path)
      }
    }
    for (const [key, edge] of entries(graph?.edges)) {
      for (const [side] of sides)
        if (
          legacyHandle(edge?.[side + '_handle']) ||
          legacyHandle(edge?.[side]?.port)
        )
          error(
            'Edge ' + [...parent, key].join(' / ') + ': ' + legacyEdge,
            'invalid_edge'
          )
    }
  }
  check(document?.workflow, [])
}

function reservePort(id, used, location) {
  if (!id || legacyHandle(id) || used.has(id))
    error(
      'Invalid or duplicate configuration port: ' + id,
      'incompatible_port',
      location
    )
  used.add(id)
}

export function configurationInstancePorts(exposures, reserved = {}) {
  const result = {}
  for (const [, direction] of sides) {
    const field = direction.slice(0, -1)
    const active = exposures.filter((entry) => entry[field])
    if (!active.length) continue
    const used = new Set(reserved[direction])
    for (const entry of active) {
      const id = entry[field + '_port_id']
      if (id !== undefined) reservePort(id, used)
    }
    result[direction] = active.map((entry) => {
      const port_id =
        entry[field + '_port_id'] ?? configurationPortId(entry.path, used)
      used.add(port_id)
      return {
        port_id,
        name: entry[field + '_name'] ?? entry.path.at(-1),
        type: entry.type,
        configuration_path: entry.path,
        ...(entry.choices && { choices: entry.choices }),
      }
    })
  }
  return result
}

export function configurationExposures(
  instancePorts,
  reserved = {},
  location = {}
) {
  const fields = new Map()
  for (const direction of ['inputs', 'outputs']) {
    const side = direction.slice(0, -1)
    const used = new Set(reserved[direction])
    const entries = instancePorts?.[direction] ?? []
    for (const port of entries)
      if (!isConfiguration(port)) used.add(port.port_id)
    for (const port of entries) {
      if (!isConfiguration(port)) continue
      const { port_id, name, type, configuration_path: path, choices } = port
      reservePort(port_id, used, location)
      if (
        !Array.isArray(path) ||
        !path.length ||
        path[0] === '$workflow' ||
        !path.every((key) => typeof key === 'string' && key.length)
      )
        error(
          'Invalid configuration path for ' + port_id,
          'invalid_parameters',
          location
        )
      const key = JSON.stringify(path)
      const entry = fields.get(key) ?? {
        path,
        type,
        ...(choices && { choices }),
        input: false,
        output: false,
      }
      if (
        entry[side] ||
        entry.type !== type ||
        !samePath(entry.choices, choices)
      )
        error(
          'Conflicting configuration ports for ' + key,
          'incompatible_port',
          location
        )
      entry[side] = true
      entry[side + '_port_id'] = port_id
      if (name !== path.at(-1)) entry[side + '_name'] = name
      fields.set(key, entry)
    }
  }
  return [...fields.values()]
}

function instanceConfiguration(node, reserved) {
  const metadata = node.configuration_exposures ?? node.parameter_bindings
  return metadata
    ? configurationInstancePorts(metadata.exposures, reserved)
    : node.instance_ports
}

// Forwarding targets a named input on a child, even when its configuration path moves.
function stageInputHandles(saved, definition, childDefinitions, location) {
  if (!definition.workflow_inputs)
    error(
      saved.type + ' does not expose child inputs',
      'invalid_network',
      location
    )
  const declared = ports(definition, 'inputs')
  const children = identities(saved.workflow.nodes)
  return mapValues(saved.inputs, (target, label) => {
    if (declared.has(label))
      error(
        'Stage input ' + label + ' repeats a declared input',
        'invalid_network',
        location
      )
    const key = children.get(target.node)
    if (key === undefined)
      error('Unknown node: ' + target.node, 'invalid_edge', location)
    const child = saved.workflow.nodes[key]
    const childDefinition =
      child.kind === 'registered' && childDefinitions[child.type]
    const path =
      child.instance_ports?.inputs?.find(
        (entry) => entry.port_id === target.port
      )?.configuration_path ??
      (childDefinition
        ? (ports(childDefinition, 'inputs').get(target.port)
            ?.configuration_path ??
          (target.port === 'value' && primitiveValuePort(childDefinition)
            ? PRIMITIVE_VALUE_PATH
            : undefined))
        : undefined)
    if (!path)
      error(
        'Stage input ' + label + ' must bind a configuration input',
        'invalid_edge',
        location
      )
    if (
      Object.values(saved.workflow.edges).some(
        (edge) =>
          edge.target.node === target.node && edge.target.port === target.port
      )
    )
      error(
        'Stage input ' + label + ' is connected inside the stage',
        'invalid_edge',
        location
      )
    return { address: key, port: target.port }
  })
}

function parameterValues(tree, original = {}) {
  return mapValues(
    Object.fromEntries(entries(tree).filter(([key]) => key !== '__extra')),
    (entry, key) =>
      typeof entry?.value === 'string'
        ? originalValue(entry.value, original?.[key])
        : parameterValues(entry, original?.[key])
  )
}

function primitiveTemplate(type, configuration, scalar) {
  return (
    (scalar ||
      ['int', 'unsigned int', 'double', 'bool', 'std::string'].includes(
        type
      )) &&
    typeof configuration?.value?.value === 'string' &&
    typeof configuration?.output_value?.value === 'string'
  )
}

function parameterTree(values, template = {}) {
  return mapValues(values, (value, key) => {
    const entry = template[key]
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof entry?.value !== 'string'
    )
      return parameterTree(value, entry)
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    return {
      ...(entry ?? {
        default_value: text,
        pattern: '[Anything]',
        pattern_description: '',
        documentation: '',
      }),
      value: text,
    }
  })
}

function ports(definition, direction) {
  const map = new Map()
  for (const index of definition[direction] ?? []) {
    const argument = definition.arguments[index]
    const id = argument?.port_id
    if (!id || map.has(id))
      error('Missing or ambiguous port ID on ' + definition.type + ': ' + id)
    map.set(id, {
      ...pick(argument, [
        'type',
        'max_connections',
        'min_connections',
        'file_path',
        'configuration_path',
        'bases',
        'passthrough_input',
      ]),
      ...(direction === 'outputs' &&
        definition.inputs.includes(index) &&
        argument.connection_type === 'pass_through' && {
          passthrough_input: id,
        }),
      ...(argument.choices && { choices: [...argument.choices] }),
      ...(argument.runtime_value && { runtime_value: true }),
      ...(argument.runtime_input && { runtime_input: true }),
      name: argument.name || id,
    })
  }
  return map
}

function signature(definition) {
  return {
    ...pick(definition, ['dynamic_ports', 'file_inputs', 'file_outputs']),
    inputs: Object.fromEntries(ports(definition, 'inputs')),
    outputs: Object.fromEntries(ports(definition, 'outputs')),
  }
}

function namedInstanceEntries(entries, family, direction, location = {}) {
  if (
    family?.binding !== 'name' ||
    entries.some((entry) => entry.type !== family.type)
  )
    error(`Incompatible instance ${direction}`, 'incompatible_port', location)
  return entries.map(({ port_id, name }) => ({ port_id, id: name }))
}

export function withInstanceFilePorts(definition, node, location = {}) {
  let result = definition
  for (const [direction, field] of [
    ['inputs', 'file_inputs'],
    ['outputs', 'file_outputs'],
  ]) {
    const family = definition.dynamic_ports?.[direction]
    const dynamic = node.instance_ports?.[direction]?.filter(
      (entry) => !isConfiguration(entry)
    )
    const entries = dynamic?.length
      ? namedInstanceEntries(dynamic, family, direction, location)
      : node[field]
    if (!entries?.length) continue
    if (!family)
      error(
        `Unsupported instance ${direction} on ${definition.type}`,
        'incompatible_port',
        location
      )
    const replaced = new Set(family.replace ?? [])
    // Discovery may already expose the backend's required path entries.
    for (const entry of definition[field] ?? []) replaced.add(entry.port_id)
    const named = !Array.isArray(result[direction])
    const arguments_ = named ? [] : [...result.arguments]
    const declared = named
      ? new Map(
          Object.entries(result[direction]).filter(([id]) => !replaced.has(id))
        )
      : undefined
    const indices = named
      ? []
      : result[direction].filter((index) => {
          const arg = arguments_[index]
          return !replaced.has(arg.port_id)
        })
    const side = direction.slice(0, -1)
    const ids = new Set(
      declared?.keys() ?? indices.map((index) => arguments_[index].port_id)
    )
    const names = new Set()
    entries.forEach((entry, index) => {
      const id = entry?.port_id
      if (typeof id !== 'string' || !id)
        error(
          `Missing instance port ID on ${definition.type}`,
          'incompatible_port',
          location
        )
      const name = instanceFileName(entry)
      if (legacyHandle(id))
        error(
          `Reserved instance port ID on ${definition.type}: ${id}`,
          'incompatible_port',
          location
        )
      if (ids.has(id) || (family.binding !== 'name' && names.has(name)))
        error(
          `Duplicate instance ${side} port on ${definition.type}: ${id} (${name})`,
          'incompatible_port',
          location
        )
      ids.add(id)
      names.add(name)
      const path = entry.path
      const port = {
        name: `${family.label} ${index + 1} · ${name}`,
        type: family.type,
        ...(family.binding === 'path' && path && { file_path: path }),
        ...(direction === 'inputs' && { max_connections: 1 }),
        ...pick(family, ['min_connections', 'max_connections', 'choices']),
      }
      if (declared) declared.set(id, port)
      else {
        indices.push(arguments_.length)
        arguments_.push({ ...port, port_id: id, connection_type: side })
      }
    })
    result = {
      ...result,
      ...(declared
        ? { [direction]: Object.fromEntries(declared) }
        : { arguments: arguments_, [direction]: indices }),
      [field]: entries,
    }
  }
  return result
}

function definitionFor(registry, node) {
  if (!has(registry, node.type)) error('Unknown type: ' + node.type)
  return withInstanceFilePorts(registry[node.type], node)
}

function identities(nodes) {
  const result = new Map()
  for (const [key, node] of entries(nodes)) {
    const id = node.id ?? key
    if (result.has(id)) error('Duplicate node ID: ' + id)
    result.set(id, key)
  }
  return result
}

function connectionLimit(argument, direction) {
  return argument.max_connections === undefined && direction === 'inputs'
    ? 1
    : argument.max_connections
}

// The native canvas orders free arguments by child and merges pass-through
// arguments. Bind the resulting group ports to their actual child endpoints.
function groupBoundary(graph, definitions, editor = false) {
  const args = []
  const result = {
    arguments: args,
    inputs: [],
    outputs: [],
    bindings: { inputs: [], outputs: [] },
    locations: { inputs: [], outputs: [] },
  }
  for (const [key, node] of entries(graph.nodes)) {
    const def =
      node.node_type === 'network' ? node : definitionFor(definitions, node)
    const free = new Map()
    for (const [side, direction, indexField] of [sides[1], sides[0]]) {
      const candidates = (def[direction] ?? []).map((arg, index) => {
        const a = def.arguments[arg]
        const id = def.group_ports?.[direction]?.[index] ?? a?.port_id
        if (!id) error('Missing port ID on ' + def.type)
        const argument =
          def.selection_source && node.choices
            ? { ...a, choices: node.choices }
            : a
        return { argument, identity: arg, port: id, field: indexField, index }
      })
      const exposed = instanceConfiguration(node, {
        [direction]: candidates.map((c) => c.port),
      })
      for (const port of exposed?.[direction] ?? []) {
        if (!isConfiguration(port)) continue
        candidates.push({
          argument: {
            name: port.name,
            type: port.type === 'string' ? 'std::string' : port.type,
            ...(port.choices && { choices: port.choices }),
          },
          identity: JSON.stringify(port.configuration_path),
          path: port.configuration_path,
          port: port.port_id,
          field: side + '_handle',
          index: port.port_id,
        })
      }
      for (const c of candidates) {
        const used = Object.values(graph.edges).filter(
          (e) =>
            String(e[side]) === key &&
            (e[side + '_handle'] != null
              ? e[side + '_handle'] === c.port
              : e[c.field] === c.index)
        ).length
        const limit = connectionLimit(c.argument, direction)
        if (limit != null && used >= limit) continue
        // Keep the opposite side of a pass-through at its original capacity.
        const reduced = used > 0 && limit != null
        const identity = reduced ? Symbol() : c.identity
        const argument = reduced
          ? { ...c.argument, max_connections: limit - used }
          : c.argument
        // Stable IDs and user aliases belong to the public workflow. Native
        // group slots point to child keys and the child's own port ID or path.
        const record = free.get(identity) ?? {
          argument,
          port_id: groupPortId({
            node: key,
            port: c.path ?? c.argument.port_id,
          }),
        }
        record[direction] = {
          binding: { node: node.stable_id ?? key, port: c.port },
          location: { key, field: c.field, index: c.index },
        }
        free.set(identity, record)
      }
    }
    for (const r of free.values()) {
      const ix = args.length
      args.push({
        port_id: r.port_id,
        ...pick(r.argument, [
          'name',
          'type',
          'bases',
          'choices',
          'runtime_value',
          'runtime_input',
          'max_connections',
        ]),
        ...(editor &&
          pick(r.argument, [
            'passthrough_input',
            'min_connections',
            'file_path',
            'configuration_path',
          ])),
        connection_type:
          r.inputs && r.outputs
            ? 'pass_through'
            : r.inputs
              ? 'input'
              : 'output',
      })
      for (const [, direction] of sides)
        if (r[direction]) {
          result[direction].push(ix)
          result.bindings[direction].push(r[direction].binding)
          result.locations[direction].push(r[direction].location)
        }
    }
  }
  return result
}

function consumeGroupPort(uses, key, direction, position, limit) {
  if (limit == null) return
  const address = JSON.stringify([key, direction, position])
  const count = (uses.get(address) ?? 0) + 1
  if (count > limit)
    error('Group port exceeds its connection limit on ' + key, 'invalid_edge')
  uses.set(address, count)
}

export function groupPortId(endpoint) {
  return JSON.stringify([endpoint.node, endpoint.port])
}

function groupPortIds(bindings) {
  return bindings.map(groupPortId)
}

// Compact the editor's positional interface without changing the saved
// endpoint IDs or the native boundary used by the execution adapters.
function editorBoundary(boundary, bindings) {
  const selected = {}
  const argumentDirections = new Map()
  for (const [, direction] of sides) {
    const candidates = groupPortIds(boundary.bindings[direction])
    selected[direction] = groupPortIds(bindings[direction]).map((id) => {
      const index = candidates.indexOf(id)
      if (index < 0) error('Invalid group binding: ' + id)
      const argument = boundary[direction][index]
      const directions = argumentDirections.get(argument) ?? new Set()
      directions.add(direction)
      argumentDirections.set(argument, directions)
      return argument
    })
  }
  const argumentsArray = []
  const indexMap = new Map()
  for (const [index, argument] of boundary.arguments.entries()) {
    const directions = argumentDirections.get(index)
    if (!directions) continue
    indexMap.set(index, argumentsArray.length)
    argumentsArray.push({
      ...argument,
      connection_type:
        directions.size === 2
          ? 'pass_through'
          : directions.has('inputs')
            ? 'input'
            : 'output',
    })
  }
  return {
    arguments: argumentsArray,
    inputs: selected.inputs.map((i) => indexMap.get(i)),
    outputs: selected.outputs.map((i) => indexMap.get(i)),
    bindings,
  }
}

// Group slots are local presentation positions. A native document can
// reorder or expose only some of the free endpoints in its child graph.
function nativeBoundary(candidate, node) {
  const result = { arguments: candidate.arguments, bindings: {}, locations: {} }
  for (const [, direction] of sides) {
    const positions = new Map(
      candidate[direction].map((slot, index) => [
        candidate.arguments[slot].port_id,
        index,
      ])
    )
    const selected = (node[direction] ?? []).map((slot) => {
      const declared = node.arguments?.[slot]
      const index = positions.get(declared?.port_id)
      if (
        index === undefined ||
        candidate.arguments[candidate[direction][index]].type !== declared.type
      )
        error(
          'Unknown native group endpoint: ' + declared?.port_id,
          'invalid_edge'
        )
      positions.delete(declared.port_id)
      return index
    })
    result[direction] = selected.map((index) => candidate[direction][index])
    result.bindings[direction] = selected.map(
      (index) => candidate.bindings[direction][index]
    )
    result.locations[direction] = selected.map(
      (index) => candidate.locations[direction][index]
    )
  }
  return result
}

/** Inline transparent groups for services whose scheduler executes leaves. */
export function flattenGroups(workflow, registry) {
  registry = adapterRegistry(registry)
  const groups = (node) =>
    node.type === 'coral::Network' && node.value?.workflow
  if (!Object.values(workflow.nodes).some(groups)) return workflow
  const nodes = {},
    edges = {}
  function mount(graph, prefix) {
    const boundaries = new Map()
    for (const [key, node] of entries(graph.nodes)) {
      if (!groups(node)) {
        nodes[prefix + key] = node
        continue
      }
      const child = node.value.workflow
      const boundary = nativeBoundary(groupBoundary(child, registry), node)
      const endpoint = mount(child, prefix + key + '_')
      boundaries.set(key, { boundary, endpoint })
    }
    function endpoint(key, side, direction, indexField, field, port) {
      const group = boundaries.get(key)
      if (!group) return { [side]: prefix + key, [field]: port }
      const location = group.boundary.locations[direction][port]
      if (!location) error('Unknown group port on ' + key)
      return group.endpoint(
        location.key,
        side,
        direction,
        indexField,
        location.field,
        location.index
      )
    }
    for (const [key, edge] of entries(graph.edges)) {
      const moved = {}
      for (const [side, direction, indexField] of sides) {
        const field = has(edge, indexField) ? indexField : side + '_handle'
        Object.assign(
          moved,
          endpoint(
            String(edge[side]),
            side,
            direction,
            indexField,
            field,
            edge[field]
          )
        )
      }
      edges[prefix + key] = moved
    }
    return endpoint
  }
  mount(workflow, '')
  return { nodes, edges }
}

// Keep the source alongside editor objects. Symbols survive object spread but
// never enter JSON when submitting a native document or saving a project.
export const stageInputBindings = Symbol('resolved child inputs')
export const editorSource = Symbol('saved workflow')
export const editorScopes = Symbol('editor registry scopes')

function savedDefinition(node, signature) {
  const { type } = node
  // A saved signature omits node_type. Recover a scalar constructor only
  // when its stored literal and its sole output agree with the type.
  const literal =
    node.kind === 'registered' &&
    !node.parameter_resource &&
    !node.choices &&
    ['int', 'unsigned int', 'double', 'bool', 'std::string'].includes(type) &&
    node.value != null &&
    String(node.configuration?.value) === String(node.value) &&
    Object.keys(signature.outputs).length === 1 &&
    Object.values(signature.outputs)[0].type === type &&
    Object.keys(signature.inputs).every((port) => port === 'value')
  return canvasRegistry({
    [type]: {
      node_type: literal ? 'elementary_constructor' : 'void_function',
      hidden: true,
      ...signature,
    },
  })[type]
}

export function editorDefinitions(document, registry) {
  const first = Object.entries(registry).find(
    ([key]) => !key.startsWith('__')
  )?.[1]
  if (first && Array.isArray(first.inputs))
    registry = canvasRegistry(publicRegistry(registry))
  const scopes = new Map()
  function scopeRegistry(graph, scope, live) {
    const signatures = document.registries[scope]
    if (!signatures) error('Missing registry scope: ' + scope)
    const result = scopes.get(scope) ?? Object.assign(Object.create(null), live)
    scopes.set(scope, result)
    function add(nodes) {
      for (const node of Object.values(nodes)) {
        if (node.kind === 'group') {
          add(node.workflow.nodes)
          continue
        }
        if (!has(signatures, node.type))
          error('Missing saved signature: ' + node.type)
        const definition =
          result[node.type] ?? savedDefinition(node, signatures[node.type])
        if (node.choices && !live?.[node.type])
          definition.selection_source = true
        if (node.kind === 'delegated') {
          const child = scopeRegistry(
            node.workflow,
            node.registry,
            live?.[node.type]?.value?.registry
          )
          result[node.type] = {
            ...definition,
            node_type: 'network',
            ...(!live?.[node.type] &&
              Object.keys(node.inputs ?? {}).length && {
                workflow_inputs: true,
              }),
            value: { ...definition.value, registry: child },
          }
        } else {
          result[node.type] = definition
        }
      }
    }
    add(graph.nodes)
    return result
  }
  const root = scopeRegistry(document.workflow, document.registry, registry)
  Object.defineProperty(root, editorScopes, { value: scopes })
  return root
}

function originalValue(value, previous) {
  return previous !== undefined &&
    typeof previous !== 'string' &&
    typeof value === 'string' &&
    value === JSON.stringify(previous)
    ? previous
    : value
}

// Resolve an editor group's bindings in the native boundary's presentation order.
function adapterGraph(graph) {
  const nodes = mapValues(graph.nodes, (node) => {
    if (!node.value?.workflow) return node
    const value = { ...node.value, workflow: adapterGraph(node.value.workflow) }
    if (!node.inputs || Array.isArray(node.inputs)) return { ...node, value }
    const lowered = nativeRegistry({ [node.type]: node })[node.type]
    const bindings = node.group_bindings
    if (!bindings) return { ...lowered, value }
    const groups = {}
    const endpoints = {}
    for (const [, direction] of sides) {
      const ids = Object.keys(node[direction])
      if (
        ids.length !== Object.keys(bindings[direction]).length ||
        ids.some((id) => !Object.hasOwn(bindings[direction], id))
      )
        error('Group interface does not match its bindings: ' + node.name)
      groups[direction] = ids
      endpoints[direction] = ids.map((id) => bindings[direction][id])
    }
    return { ...lowered, value, group_ports: groups, group_bindings: endpoints }
  })
  return { ...graph, nodes }
}

export function saveWorkflow(network, registry) {
  registry = adapterRegistry(registry)
  const origin = network[editorSource]
  const root = origin?.registry ?? registry.__backend.id
  const registries = Object.create(null)
  function save(graph, scope, definitions, original) {
    const signatures = (registries[scope] ??= Object.create(null))
    const source = graph.nodes
    const groupLimits = new Map()
    const groupUses = new Map()
    const interfaces = Object.create(null)
    const nodes = mapValues(source, (node, key) => {
      const prior = original?.nodes[key]
      const child = node.value?.workflow
      const group = child && node.type === 'coral::Network'
      const sameType =
        prior && (group ? prior.kind === 'group' : prior.type === node.type)
      const previous =
        sameType && (prior.id ?? key) === (node.stable_id ?? key)
          ? prior
          : undefined
      const definition = group ? node : definitionFor(definitions, node)
      const delegated = Boolean(definition.value?.registry)
      if (!group && Boolean(child) !== delegated)
        error('Node kind does not match the child registry of ' + node.type)
      const candidate = group
        ? groupBoundary(child, definitions, Boolean(node.group_bindings))
        : undefined
      const boundary =
        group && node.group_bindings
          ? editorBoundary(candidate, node.group_bindings)
          : group
            ? nativeBoundary(candidate, node)
            : undefined
      interfaces[key] = Object.fromEntries(
        sides.map(([, d]) => [
          d,
          group
            ? (node.group_ports?.[d] ?? groupPortIds(boundary.bindings[d]))
            : [
                ...ports(definition, d).keys(),
                // The editor draws a stage's inputs after its registry ports.
                ...(delegated && d === 'inputs'
                  ? Object.keys(node.stage_inputs ?? {})
                  : []),
              ],
        ])
      )
      if (group)
        groupLimits.set(
          key,
          Object.fromEntries(
            sides.map(([, direction]) => [
              direction,
              boundary[direction].map((i) =>
                connectionLimit(boundary.arguments[i], direction)
              ),
            ])
          )
        )
      if (!group) {
        const typeSignature = signature(
          node.file_inputs || node.file_outputs || node.instance_ports
            ? definitions[node.type]
            : definition
        )
        const previousSignature = signatures[node.type]
        signatures[node.type] = previousSignature
          ? {
              ...typeSignature,
              inputs: { ...previousSignature.inputs, ...typeSignature.inputs },
              outputs: {
                ...previousSignature.outputs,
                ...typeSignature.outputs,
              },
            }
          : typeSignature
      }
      const saved = {
        kind: group ? 'group' : delegated ? 'delegated' : 'registered',
        ...(!group && { type: node.type }),
        ...pick(node, instanceFields),
      }
      const resource =
        node.parameter_resource === true ||
        node.parameter_bindings ||
        definition.parameter_resource
      if (resource && !definition.parameter_resource)
        saved.parameter_resource = true
      const exposed = instanceConfiguration(node, interfaces[key])
      delete saved.instance_ports
      for (const direction of ['inputs', 'outputs']) {
        const field = `file_${direction}`
        const family = definition.dynamic_ports?.[direction]
        let dynamic =
          node.instance_ports?.[direction]?.filter(
            (entry) => !isConfiguration(entry)
          ) ?? []
        if (family?.binding === 'name' && saved[field]) {
          dynamic = saved[field].map((entry) => ({
            port_id: entry.port_id,
            name: instanceFileName(entry),
            type: family.type,
          }))
          delete saved[field]
        }
        const entries = [
          ...dynamic,
          ...(exposed?.[direction]?.filter(isConfiguration) ?? []),
        ]
        if (entries.length) {
          saved.instance_ports ??= {}
          saved.instance_ports[direction] = entries
        }
      }
      if (saved.instance_ports)
        configurationExposures(saved.instance_ports, interfaces[key])
      const configuration = { ...node.configuration }
      const primitive = primitiveTemplate(
        node.type,
        { ...definition.configuration, ...configuration },
        definition.scalar
      )
      if (
        (!primitive || !resource) &&
        (node.configuration || (primitive && node.value != null))
      ) {
        if (primitive) {
          configuration.output_value ??= definition.configuration?.output_value
          if (!configuration.value && node.value != null)
            configuration.value = {
              ...definition.configuration?.value,
              value: String(node.value),
            }
        }
        saved.configuration = parameterValues(
          configuration,
          previous?.configuration
        )
      } else if (node.configuration_exposures) {
        saved.configuration = {}
      }
      if (node.stable_id !== undefined) saved.id = node.stable_id
      if (child) {
        const childScope = delegated
          ? (previous?.registry ?? JSON.stringify([scope, node.type]))
          : scope
        if (delegated) saved.registry = childScope
        const childDefinitions = delegated
          ? (registry[editorScopes]?.get(childScope) ??
            definition.value.registry)
          : definitions
        saved.workflow = save(
          child,
          childScope,
          childDefinitions,
          previous?.workflow
        )
        if (
          delegated &&
          definition.workflow_inputs &&
          Object.keys(node.stage_inputs ?? {}).length
        )
          saved.inputs = { ...node.stage_inputs }
        const metadata = pick(node.value, [
          'plugin',
          'backend',
          'linked_workflow',
          'dashboard_template',
        ])
        if (metadata.backend)
          metadata.backend = pick(metadata.backend, ['id', 'plugin'])
        if (Object.keys(metadata).length) saved.metadata = metadata
        if (group) {
          for (const [, direction] of sides) {
            saved[direction] = Object.fromEntries(
              interfaces[key][direction].map((id, i) => [
                id,
                boundary.bindings[direction][i],
              ])
            )
          }
        }
      } else if (
        (!primitive || resource) &&
        (configuration.value?.value !== undefined ||
          node.value !== undefined ||
          definition.value !== undefined)
      ) {
        const elementary =
          !resource &&
          ['elementary_constructor', 'primitive'].includes(definition.node_type)
        const value = elementary
          ? (configuration.value?.value ?? node.value)
          : node.value
        saved.value = originalValue(
          value ?? definition.value ?? null,
          previous?.value
        )
      }
      return saved
    })
    identities(nodes)
    const edges = mapValues(graph.edges, (edge) =>
      Object.fromEntries(
        sides.map(([side, direction, index]) => {
          const key = String(edge[side])
          const port =
            edge[side + '_handle'] ?? interfaces[key][direction][edge[index]]
          if (!port || legacyHandle(port))
            error('Unknown ' + side + ' endpoint at ' + key)
          consumeGroupPort(
            groupUses,
            key,
            direction,
            port,
            groupLimits.get(key)?.[direction][
              interfaces[key][direction].indexOf(port)
            ]
          )
          return [side, { node: nodes[key].id ?? key, port }]
        })
      )
    )
    return { nodes, edges }
  }
  const workflow = save(
    adapterGraph(network.workflow),
    root,
    registry,
    origin?.workflow
  )
  return {
    version: 1,
    registry: root,
    registries,
    workflow,
    ...pick(network, ['extensions', 'required_features']),
  }
}

// The executable adapter computes limits and validates bindings using the
// native graph. Keep only the published IDs when returning to the editor.
function namedDeclaration(argument) {
  const port = { ...argument }
  delete port.port_id
  delete port.connection_type
  return port
}

function nameEditorGraph(graph, saved) {
  for (const [id, edge] of entries(graph.edges)) {
    for (const [side, , ordinal] of sides) {
      edge[side + '_handle'] = saved.edges[id][side].port
      delete edge[ordinal]
    }
  }
  for (const [id, node] of entries(graph.nodes)) {
    if (!node.value?.workflow) continue
    const source = saved.nodes[id]
    nameEditorGraph(node.value.workflow, source.workflow)
    const { arguments: args, group_ports, group_bindings } = node
    if (group_ports) {
      const ids = new Map()
      for (const [, d] of [sides[1], sides[0]]) {
        node[d] = Object.fromEntries(
          node[d].map((index, i) => {
            const name = group_ports[d][i]
            const port = namedDeclaration(args[index])
            if (d === 'inputs') ids.set(index, name)
            else if (ids.has(index)) port.passthrough_input = ids.get(index)
            return [name, port]
          })
        )
        group_bindings[d] = Object.fromEntries(
          group_ports[d].map((name, i) => [name, group_bindings[d][i]])
        )
      }
      delete node.group_ports
    } else {
      const { inputs, outputs } = publicRegistry({ node }).node
      Object.assign(node, { inputs, outputs })
    }
    delete node.arguments
  }
}

export function openWorkflow(document, registry, editor = false) {
  registry = adapterRegistry(registry)
  if (
    !editor &&
    document.required_features?.some(
      (id) => !registry.__backend.features?.includes(id)
    )
  )
    error('Unsupported required feature', 'unsupported_feature')
  const paths = Object.create(null)
  function open(graph, scope, definitions, prefix, parent, group) {
    const savedTypes = document.registries[scope]
    if (!has(document.registries, scope))
      error('Missing registry scope: ' + scope)
    const ids = identities(graph.nodes)
    const interfaces = Object.create(null)
    const stageInputs = Object.create(null)
    const nodes = mapValues(graph.nodes, (saved, key) => {
      const id = saved.id ?? key
      const qid = prefix + key
      paths[qid] = [...parent, id]
      const location = { qualified_id: qid, node_path: paths[qid] }
      if (saved.kind === 'group' && has(saved, 'type'))
        error('Groups do not declare a type', 'invalid_network', location)
      const type = saved.kind === 'group' ? 'coral::Network' : saved.type
      if (
        saved.kind !== 'group' &&
        (!has(definitions, type) || type.startsWith('__'))
      )
        error('Unknown type: ' + type, 'unknown_node', location)
      if (
        !editor &&
        saved.kind !== 'group' &&
        (saved.kind === 'delegated') !==
          Boolean(definitions[type].value?.registry)
      )
        error(
          'Node kind does not match the child registry of ' + type,
          'invalid_network',
          location
        )
      if (
        has(saved, 'configuration_exposures') ||
        has(saved, 'parameter_bindings')
      )
        error(legacyFields, 'invalid_network', location)
      let fileShape =
        'file_inputs' in saved
          ? { file_inputs: saved.file_inputs }
          : definitions[type]?.file_inputs
            ? { file_inputs: definitions[type].file_inputs }
            : {}
      if (saved.file_outputs)
        fileShape = { ...fileShape, file_outputs: saved.file_outputs }
      for (const [direction, all] of Object.entries(
        saved.instance_ports ?? {}
      )) {
        const entries = all.filter((entry) => !isConfiguration(entry))
        if (!entries.length) continue
        const family = definitions[type]?.dynamic_ports?.[direction]
        if (saved[`file_${direction}`]?.length)
          error(
            `Duplicate instance ${direction} on ${type}`,
            'incompatible_port',
            location
          )
        fileShape[`file_${direction}`] = namedInstanceEntries(
          entries,
          family,
          direction,
          location
        )
      }
      for (const direction of ['inputs', 'outputs']) {
        const recorded = savedTypes[type]?.dynamic_ports?.[direction]
        const family = definitions[type]?.dynamic_ports?.[direction]
        const field = `file_${direction}`
        if (
          saved[field]?.some(
            (entry) =>
              !entry?.port_id ||
              family?.binding !== ('path' in entry ? 'path' : 'alias')
          ) ||
          (fileShape[field]?.length &&
            (!recorded ||
              !family ||
              recorded.type !== family.type ||
              recorded.binding !== family.binding))
        )
          error(
            `Incompatible instance ${direction} on ${type}`,
            'incompatible_port',
            location
          )
      }
      const def =
        saved.kind === 'group'
          ? { type }
          : withInstanceFilePorts(definitions[type], fileShape, location)
      if (saved.kind !== 'group' && !has(savedTypes, type))
        error('Missing saved signature: ' + type, 'invalid_network', location)
      if (
        !editor &&
        def.selection_source &&
        (saved.configuration || !saved.choices)
      )
        error(
          'Selection literals store choices and value on the instance',
          'invalid_parameters',
          location
        )
      interfaces[key] = def
      const node = { type, ...pick(saved, instanceFields), ...fileShape }
      const reserved =
        saved.kind === 'group'
          ? {}
          : {
              inputs: [
                ...ports(def, 'inputs').keys(),
                ...Object.keys(saved.inputs ?? {}),
              ],
              outputs: ports(def, 'outputs').keys(),
            }
      const exposures = configurationExposures(
        saved.instance_ports,
        reserved,
        location
      )
      const resource = saved.parameter_resource || def.parameter_resource
      if (exposures.length && !resource && primitiveValuePort(def))
        error(
          "Use the primitive's declared value input and declared output",
          'incompatible_port',
          location
        )
      if (editor) {
        delete node.instance_ports
        if (resource) node.parameter_bindings = { exposures }
        else if (exposures.length) node.configuration_exposures = { exposures }
      } else if (saved.parameter_resource) node.parameter_resource = true
      if (!editor && Object.keys(fileShape).length) {
        Object.assign(node, pick(def, ['arguments', 'inputs', 'outputs']))
        if (saved.instance_ports) {
          node.instance_ports = saved.instance_ports
          for (const [direction, entries] of Object.entries(
            saved.instance_ports
          ))
            if (entries.some((entry) => !isConfiguration(entry)))
              delete node[`file_${direction}`]
        }
      }
      if (saved.configuration)
        node.configuration = parameterTree(
          saved.configuration,
          def.configuration
        )
      if (saved.id !== undefined) node.stable_id = id
      if (saved.kind === 'registered') {
        if (saved.value !== undefined)
          node.value =
            saved.value === null || typeof saved.value === 'string'
              ? saved.value
              : JSON.stringify(saved.value)
      } else {
        const nested = saved.kind === 'delegated'
        Object.assign(node, {
          node_type: 'network',
          ...pick(def, ['arguments', 'inputs', 'outputs']),
        })
        const childDefinitions = nested
          ? (registry[editorScopes]?.get(saved.registry) ?? def.value?.registry)
          : definitions
        node.value = {
          ...saved.metadata,
          ...(editor && nested && { editor_scope: saved.registry }),
          workflow: open(
            saved.workflow,
            nested ? saved.registry : scope,
            childDefinitions,
            qid + '_',
            paths[qid],
            nested ? undefined : saved
          ),
        }
        if (nested && saved.inputs && Object.keys(saved.inputs).length) {
          const handles = stageInputHandles(
            saved,
            def,
            childDefinitions,
            location
          )
          if (editor) {
            // The editor draws each stage input as an argument after the registry ports.
            const labels = Object.keys(saved.inputs)
            const boundary = editorBoundary(
              groupBoundary(node.value.workflow, childDefinitions, true),
              { inputs: Object.values(saved.inputs), outputs: [] }
            )
            node.stage_inputs = { ...saved.inputs }
            const stagePorts = boundary.inputs.map((index, i) => ({
              ...boundary.arguments[index],
              name: labels[i],
              port_id: labels[i],
              connection_type: 'input',
            }))
            node.arguments = [...def.arguments, ...stagePorts]
            node.inputs = [
              ...def.inputs,
              ...stagePorts.map((_, i) => def.arguments.length + i),
            ]
            const declared = ports(def, 'inputs').size
            stageInputs[key] = Object.fromEntries(
              labels.map((label, i) => [label, declared + i])
            )
          } else {
            stageInputs[key] = handles
            node[stageInputBindings] = handles
          }
        }
        if (!nested) {
          const candidate = groupBoundary(
            node.value.workflow,
            definitions,
            editor
          )
          const bindings = editor
            ? Object.fromEntries(
                sides.map(([, direction]) => [
                  direction,
                  Object.values(saved[direction]),
                ])
              )
            : candidate.bindings
          const boundary = editor
            ? editorBoundary(candidate, bindings)
            : candidate
          Object.assign(
            node,
            pick(boundary, ['inputs', 'outputs', 'arguments'])
          )
          const named = {}
          for (const [, direction] of sides) {
            const endpoints = boundary.bindings[direction]
            named[direction] = groupPortIds(endpoints)
            for (const [id, ep] of entries(saved[direction])) {
              const i = endpoints.findIndex(
                (b) => b.node === ep.node && b.port === ep.port
              )
              if (i < 0) error('Invalid group binding: ' + id)
              named[direction][i] = id
            }
          }
          node.group_ports = named
          if (editor) {
            node.group_bindings = bindings
            // A differently named pass-through has separate declarations.
            // Rebind it at each boundary, before its parent reads these ports.
            node.outputs.forEach((index, i) => {
              const output = node.arguments[index]
              if (output.passthrough_input === undefined) return
              const child = bindings.outputs[i].node
              const upstream = bindings.inputs.findIndex(
                (e) => e.node === child && e.port === output.passthrough_input
              )
              if (upstream >= 0)
                output.passthrough_input = named.inputs[upstream]
              else delete output.passthrough_input
            })
          }
          interfaces[key] = node
        }
      }
      return node
    })
    function configurationEndpoint(key, direction, id) {
      return graph.nodes[key].instance_ports?.[direction]?.some(
        (entry) => isConfiguration(entry) && entry.port_id === id
      )
    }
    function checkedPort(endpoint, direction, key) {
      const definition = interfaces[key]
      const port = endpoint.port
      const current = ports(definition, direction)
      const node = graph.nodes[key]
      const instance =
        node[`file_${direction}`] ?? node.instance_ports?.[direction]
      const saved = instance?.some((entry) => entry.port_id === port)
        ? current.get(port)
        : savedTypes[definition.type]?.[direction]?.[port]
      const live = current.get(port)
      if (!saved || !live || saved.type !== live.type)
        error(
          'Incompatible port: ' + endpoint.node + ' / ' + port,
          'incompatible_port',
          { qualified_id: prefix + key, node_path: paths[prefix + key] }
        )
      return [...current.keys()].indexOf(port)
    }
    for (const [, direction] of sides) {
      for (const endpoint of Object.values(group?.[direction] ?? {})) {
        const key = ids.get(endpoint.node)
        if (
          key !== undefined &&
          graph.nodes[key].kind !== 'group' &&
          !configurationEndpoint(key, direction, endpoint.port) &&
          !(direction === 'inputs' && has(stageInputs[key], endpoint.port))
        )
          checkedPort(endpoint, direction, key)
      }
    }
    const groupUses = new Map()
    const edges = mapValues(graph.edges, (edge) => {
      const decoded = {}
      for (const [side, direction, index] of sides) {
        const endpoint = edge[side]
        const key = ids.get(endpoint.node)
        if (key === undefined) error('Unknown node: ' + endpoint.node)
        decoded[side] = Number(key)
        const port = endpoint.port
        const location = {
          qualified_id: prefix + key,
          node_path: paths[prefix + key],
        }
        if (direction === 'inputs' && has(stageInputs[key], port)) {
          // The editor reaches a stage input by its position, adapters by its child handle.
          if (editor) decoded[index] = stageInputs[key][port]
          else decoded.target_handle = port
          continue
        }
        if (legacyHandle(port)) error(legacyEdge, 'invalid_edge', location)
        if (configurationEndpoint(key, direction, port)) {
          decoded[side + '_handle'] = port
          continue
        }
        const valuePort =
          !editor &&
          direction === 'inputs' &&
          port === 'value' &&
          graph.nodes[key].kind === 'registered' &&
          primitiveValuePort(interfaces[key])
        if (valuePort) {
          if (
            savedTypes[interfaces[key].type]?.inputs?.value?.type !==
            valuePort.type
          )
            error(
              'Incompatible port: ' + endpoint.node + ' / ' + port,
              'incompatible_port',
              location
            )
          decoded.target_handle = port
          continue
        }
        const definition = interfaces[key]
        if (graph.nodes[key].kind === 'group') {
          if (!has(graph.nodes[key][direction], port))
            error('Unknown group port: ' + port)
          const position = definition.group_ports[direction].indexOf(port)
          consumeGroupPort(
            groupUses,
            key,
            direction,
            position,
            connectionLimit(
              definition.arguments[definition[direction][position]],
              direction
            )
          )
          decoded[index] = position
          continue
        }
        decoded[index] = checkedPort(endpoint, direction, key)
      }
      return decoded
    })
    return { nodes, edges }
  }
  const workflow = open(document.workflow, document.registry, registry, '', [])
  if (editor) nameEditorGraph(workflow, document.workflow)
  else {
    function strip(graph) {
      for (const node of Object.values(graph.nodes)) {
        delete node.stable_id
        delete node.group_ports
        if (node.value?.workflow) strip(node.value.workflow)
      }
    }
    strip(workflow)
  }
  return {
    network: {
      version: 1,
      workflow,
      ...(editor && pick(document, ['extensions', 'required_features'])),
    },
    paths,
  }
}
