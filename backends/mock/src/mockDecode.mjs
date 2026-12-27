import { portAt, portId } from './mockRegistry.mjs'

const directions = ['inputs', 'outputs']
const text = (value) =>
  typeof value === 'string' ? value : JSON.stringify(value)

function reject(code, message, location) {
  throw Object.assign(new Error(message), { code, ...location })
}

// A configuration template tells us whether an object is a section or a
// single JSON-valued setting (for instance the executable's output_ports).
function parameters(settings, template = {}) {
  const values = []
  for (const [key, value] of Object.entries(settings)) {
    const field = Object.hasOwn(template, key) ? template[key] : undefined
    const section =
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof field?.value !== 'string'
    if (section) {
      values.push([key, parameters(value, field)])
      continue
    }
    // An open schema may allow a new setting with no registry template.
    const serialized = text(value)
    const metadata = field ?? {
      default_value: serialized,
      documentation: '',
      pattern: '[Anything]',
      pattern_description: '',
    }
    values.push([key, { ...metadata, value: serialized }])
  }
  return Object.fromEntries(values)
}

// Resolve instance families against discovery, never against a saved argument
// array. Map both static and instance endpoint IDs to the scheduler's slots.
export function mockInterface(def, item, location, signature) {
  const layout = { ...def, arguments: [...def.arguments] }
  const exposures = new Map()
  const endpoints = {}
  const primitive = def.node_type === 'elementary_constructor'
  function incompatible(reason) {
    reject('incompatible_port', reason + ' on ' + def.type, location)
  }
  for (const side of directions) {
    const slots = []
    const ports = new Map()
    const field = 'file_' + side
    const family = def.dynamic_ports?.[side]
    const recorded = signature?.dynamic_ports?.[side]
    const placed = item.instance_ports?.[side] ?? []
    const named = placed.filter((p) => !p.configuration_path)
    const files = item[field] ?? def[field] ?? []
    if (files.length && named.length) incompatible('Conflicting instance ports')
    const members = named.length ? named : files
    const replaced = new Set()
    if (members.length) {
      if (
        !family ||
        (signature &&
          (!recorded ||
            recorded.type !== family.type ||
            recorded.binding !== family.binding))
      )
        incompatible('Incompatible dynamic ' + side)
      for (const id of family.replace ?? []) replaced.add(id)
      for (const entry of def[field] ?? []) replaced.add(entry.port_id)
    }
    function add(id, endpoint) {
      if (ports.has(id) || /^parameter-(input|output)-/.test(id))
        incompatible('Duplicate or reserved ' + side + ' port ' + id)
      ports.set(id, endpoint)
    }
    for (const slot of def[side]) {
      const port = portAt(def, slot)
      const id = portId(port, slot)
      if (replaced.has(id)) continue
      add(id, { index: slots.length, type: port.type, declared: true })
      slots.push(slot)
    }
    if (side === 'inputs' && primitive) {
      // The CLI resolves literal overrides before scheduling. Demo tasks
      // already have an explicit value slot and read it at execution time.
      ports.set('value', {
        handle: 'value',
        type: def.type,
        declared: true,
      })
    }
    const roles = new Set()
    for (const member of members) {
      if (!member?.port_id) incompatible('Missing ' + side + ' port ID')
      const binding = named.length
        ? 'name'
        : 'path' in member
          ? 'path'
          : 'alias'
      const name = member.path ?? member.id ?? member.name
      if (
        binding !== family.binding ||
        (named.length ? member.type !== family.type : roles.has(name))
      )
        incompatible('Invalid ' + side + ' member ' + name)
      roles.add(name)
      const { port_id } = member
      add(port_id, { index: slots.length, type: family.type })
      slots.push(layout.arguments.length)
      layout.arguments.push({ ...family, port_id, name })
    }
    const seen = new Set()
    for (const port of placed) {
      if (!port.configuration_path) continue
      if (primitive && !item.parameter_resource)
        incompatible('Duplicate primitive configuration')
      const path = JSON.stringify(port.configuration_path)
      const identity = JSON.stringify([port.type, port.choices?.slice().sort()])
      if (
        seen.has(path) ||
        (exposures.has(path) && exposures.get(path) !== identity)
      )
        incompatible('Conflicting configuration ' + side)
      seen.add(path)
      exposures.set(path, identity)
      add(port.port_id, { handle: port.port_id, type: port.type })
    }
    layout[side] = slots
    endpoints[side] = ports
  }
  return { layout, endpoints }
}

// Public documents use sibling-local names. Resolve a group's public map
// directly to leaf slots, so every consumer counts against the same limit.
// Delegated stages, unlike groups, start a separate scheduling graph.
export function decodeMock(document, registry) {
  const required = document.required_features ?? []
  for (const id of required)
    if (!registry.__backend.features?.includes(id))
      reject('unsupported_feature', 'Unsupported required feature: ' + id)
  const paths = {}
  function scope(graph, definitions, label, parent = [], prefix = '') {
    if (!Object.hasOwn(document.registries, label))
      reject('invalid_network', 'Missing registry scope: ' + label)
    const signatures = document.registries[label]
    const nodes = {}
    const edges = {}
    function visit(graph, parent, local) {
      const siblings = new Map()
      for (const [key, saved] of Object.entries(graph.nodes)) {
        const name = saved.id ?? key
        const address = local + key
        const qualified_id = prefix + address
        const node_path = [...parent, name]
        const location = { qualified_id, node_path }
        paths[qualified_id] = node_path
        if (siblings.has(name))
          reject(
            'invalid_network',
            'Duplicate node identity: ' + name,
            location
          )
        if (saved.kind === 'group') {
          if (!saved.workflow)
            reject(
              'invalid_network',
              'Resolve workflow links before execution',
              location
            )
          const child = visit(saved.workflow, node_path, address + '_')
          const bindings = { inputs: new Map(), outputs: new Map() }
          for (const side of directions)
            for (const [port, endpoint] of Object.entries(saved[side]))
              bindings[side].set(port, child(endpoint, side))
          siblings.set(name, { bindings, location })
          continue
        }

        const { type } = saved
        if (type.startsWith('__') || !Object.hasOwn(definitions, type))
          reject('unknown_node', 'Unknown type: ' + type, location)
        const def = definitions[type]
        const delegated = saved.kind === 'delegated'
        if (delegated !== Boolean(def.value?.registry))
          reject('invalid_network', 'Wrong stage kind for ' + type, location)
        if (!Object.hasOwn(signatures, type))
          reject('invalid_network', 'Missing signature for ' + type, location)
        if (def.selection_source && (!saved.choices || saved.configuration))
          reject(
            'invalid_parameters',
            'Selection literals require choices and value',
            location
          )
        const signature = signatures[type]
        const { endpoints } = mockInterface(def, saved, location, signature)
        siblings.set(name, { address, endpoints, signature, location })
        const item = { type }
        for (const field of [
          'file_inputs',
          'file_outputs',
          'instance_ports',
          'name',
          'position',
          'choices',
          'run_when',
          'parameter_resource',
        ])
          if (Object.hasOwn(saved, field)) item[field] = saved[field]
        if (saved.configuration)
          item.configuration = parameters(
            saved.configuration,
            def.configuration
          )
        if (!delegated) {
          if (saved.value !== undefined)
            item.value = saved.value === null ? null : text(saved.value)
        } else {
          const child = scope(
            saved.workflow,
            def.value.registry,
            saved.registry,
            node_path,
            qualified_id + '_'
          )
          item.node_type = 'network'
          item.value = { ...saved.metadata, workflow: child.workflow }
          const inputs = []
          for (const [port, target] of Object.entries(saved.inputs ?? {})) {
            if (!def.workflow_inputs || endpoints.inputs.has(port))
              reject(
                'invalid_network',
                'Invalid delegated input: ' + port,
                location
              )
            const endpoint = child.resolve(target, 'inputs', true)
            if (!endpoint.handle)
              reject(
                'invalid_edge',
                port + ' must bind a configuration input',
                location
              )
            if (
              Object.values(child.workflow.edges).some(
                (e) =>
                  e.target === endpoint.address &&
                  e.target_handle === endpoint.handle
              )
            )
              reject(
                'invalid_edge',
                port + ' is connected inside the stage',
                location
              )
            inputs.push([
              port,
              { address: endpoint.address, port: endpoint.handle },
            ])
            endpoints.inputs.set(port, { handle: port })
          }
          if (inputs.length) item.stage_bindings = Object.fromEntries(inputs)
        }
        nodes[address] = item
      }
      function resolve({ node, port }, side, stage = false) {
        const child = siblings.get(node)
        if (!child) reject('invalid_edge', 'Unknown endpoint node: ' + node)
        if (child.bindings) {
          if (stage || !child.bindings[side].has(port))
            reject(
              'invalid_network',
              'Invalid group port: ' + port,
              child.location
            )
          return child.bindings[side].get(port)
        }
        const endpoint = child.endpoints[side].get(port)
        if (stage && !endpoint?.handle)
          reject(
            'invalid_edge',
            port + ' must bind a configuration input',
            child.location
          )
        if (
          !endpoint ||
          (endpoint.declared &&
            child.signature[side]?.[port]?.type !== endpoint.type)
        )
          reject(
            'incompatible_port',
            'Incompatible ' + side + ' port: ' + port,
            child.location
          )
        return { address: child.address, ...endpoint }
      }
      for (const [key, edge] of Object.entries(graph.edges)) {
        const from = resolve(edge.source, 'outputs')
        const into = resolve(edge.target, 'inputs')
        edges[local + key] = {
          source: from.address,
          target: into.address,
          ...(from.handle
            ? { source_handle: from.handle }
            : { source_output: from.index }),
          ...(into.handle
            ? { target_handle: into.handle }
            : { target_input: into.index }),
        }
      }
      return resolve
    }
    const resolve = visit(graph, parent, '')
    return { workflow: { nodes, edges }, resolve }
  }
  const { workflow } = scope(document.workflow, registry, document.registry)
  return { network: { version: 1, workflow }, paths }
}

// Native edges use ordinals into the declared group interface. Bind those
// entries to exact child endpoints, preserving the remaining slot capacity.
// Named workflow documents bypass this adapter.
export function nativeGroups(graph, definitions) {
  function transparent(node) {
    return node.type === 'coral::Network' && node.node_type === 'network'
  }
  if (!Object.values(graph.nodes).some(transparent)) return graph
  const nodes = {}
  const edges = {}
  function collect(graph, prefix) {
    const children = new Map()
    const free = { inputs: [], outputs: [] }
    for (const [key, node] of Object.entries(graph.nodes)) {
      const id = prefix + key
      if (transparent(node)) {
        const candidates = collect(node.value.workflow, id + '_')
        const boundary = {}
        for (const side of directions) {
          const available = new Map(candidates[side].map((p) => [p.port, p]))
          boundary[side] = (node[side] ?? []).map((slot) => {
            const declared = node.arguments?.[slot]
            const endpoint = available.get(declared?.port_id)
            if (!endpoint || endpoint.type !== declared.type)
              reject('invalid_edge', 'Unknown native group endpoint: ' + id)
            available.delete(declared.port_id)
            return {
              ...endpoint,
              port: JSON.stringify([key, declared.port_id]),
            }
          })
          free[side].push(...boundary[side])
        }
        children.set(key, boundary)
        continue
      }
      nodes[id] = node
      const def = definitions[node.type]
      if (!def?.arguments)
        reject('unknown_node', 'Unknown type: ' + node.type, {
          qualified_id: id,
        })
      const { layout, endpoints } = mockInterface(def, node, {
        qualified_id: id,
      })
      for (const side of directions) {
        for (const [name, endpoint] of endpoints[side]) {
          const { handle, index } = endpoint
          const port = handle ? {} : portAt(layout, layout[side][index])
          const remaining =
            'max_connections' in port
              ? port.max_connections
              : side === 'inputs'
                ? 1
                : null
          const path =
            handle &&
            node.instance_ports?.[side]?.find((entry) => entry.port_id === name)
              ?.configuration_path
          free[side].push({
            ...endpoint,
            id,
            port: JSON.stringify([key, path || name]),
            remaining,
          })
        }
      }
    }
    for (const [key, edge] of Object.entries(graph.edges)) {
      const result = {}
      for (const [role, side, field] of [
        ['source', 'outputs', 'source_output'],
        ['target', 'inputs', 'target_input'],
      ]) {
        const node = String(edge[role])
        const handle = role + '_handle'
        const endpoint = children.has(node)
          ? children.get(node)[side][edge[field]]
          : free[side].find(
              (port) =>
                port.id === prefix + node &&
                port.index === edge[field] &&
                port.handle === edge[handle]
            )
        if (!endpoint)
          reject('invalid_edge', 'Unknown native group endpoint: ' + node)
        if (endpoint.remaining !== null) endpoint.remaining--
        result[role] = endpoint.id
        if (endpoint.handle) result[handle] = endpoint.handle
        else result[field] = endpoint.index
      }
      edges[prefix + key] = result
    }
    // A literal's named value handle is valid on direct edges but does
    // not occupy a numbered input on the enclosing group.
    for (const side of directions)
      free[side] = free[side].filter(
        (port) =>
          !(port.handle && port.declared) &&
          (port.remaining === null || port.remaining > 0)
      )
    return free
  }
  collect(graph, '')
  return { nodes, edges }
}
