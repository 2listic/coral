import { extname, resolve } from 'node:path'
import { flattenGroups } from '../../../protocol/workflow.mjs'
import { order, at, check, encode, entries, fail, map, pick } from './core.mjs'
import { get } from './machine.mjs'
import { references } from './materialize.mjs'
import { parameterText, parsePrm } from './parameters.mjs'
import { kind } from './values.mjs'

const primitive = (def) =>
  ['primitive', 'elementary_constructor'].includes(def.node_type)
function nativeType(type) {
  let key = type
    .replace(/\bconst\b|\s|__cxx11::|__1::/g, '')
    .replaceAll(',std::monostate', '')
  for (;;) {
    const start = key.indexOf('basic_string<char')
    if (start < 0) return key
    let depth = 1,
      i = start + 13
    while (i < key.length && depth) {
      depth += Number(key[i] === '<') - Number(key[i] === '>')
      i++
    }
    if (depth) return key
    key = key.slice(0, start) + 'string' + key.slice(i)
  }
}

export function compatible(types, expected, registry) {
  if (registry.__backend?.type_matching === 'coral-python')
    return (
      expected === 'any' ||
      types.some(
        (t) =>
          t === 'any' ||
          t === expected ||
          (t === 'bool' && ['int', 'float'].includes(expected)) ||
          (t === 'int' && expected === 'float')
      )
    )
  return types.some((t) => nativeType(t) === nativeType(expected))
}

function resolvePort(n, def, side, edge) {
  const name = side === 'inputs' ? 'target' : 'source',
    handle = edge[name + '_handle']
  if (handle != null)
    return (
      n.instance_ports?.[side]?.find((p) => p.port_id === handle) ??
      def[side][handle]
    )
  const index = edge[name + '_' + side.slice(0, -1)]
  return Object.values(def[side])[index]
}

/** Check native ports and value types before handing a workflow to a delegated backend. */
export function validateChild(network, registry) {
  const { nodes, edges } = flattenGroups(network.workflow, registry)
  const parents = map(nodes, () => []),
    counts = new Map(),
    seen = new Set(),
    types = new Map()
  for (const n of Object.values(nodes)) {
    const def = registry[n.type],
      qid = n.qualified_id
    if (!def || n.type.startsWith('__'))
      fail('unknown_node', 'Unknown native type ' + n.type, qid)
    if (n.run_when)
      fail(
        'unsupported_feature',
        'Native CORAL nodes do not support run_when',
        qid
      )
    if (['abstract', 'output_only'].includes(def.node_type))
      fail('invalid_network', n.type + ' has no constructor', qid)
    if (n.node_type === 'network')
      validateChild(n.value, def.value?.registry ?? registry)
    else if (n.node_type && n.node_type !== def.node_type)
      fail('invalid_network', 'Node type disagrees with child registry', qid)
    if (n.choices && (!def.selection_source || !n.choices.includes(n.value)))
      fail('invalid_parameters', 'Invalid selection literal', qid)
  }
  function endpoint(key, side, e) {
    const n = nodes[key],
      def = registry[n.type]
    const p = resolvePort(n, def, side, e)
    if (!p) fail('invalid_edge', 'Unknown child port', n.qualified_id)
    const id =
      Object.keys(def[side]).find((k) => def[side][k] === p) ?? p.port_id
    const address = JSON.stringify([String(key), side, id])
    const count = (counts.get(address) ?? 0) + 1
    const limit =
      p.max_connections === undefined
        ? side === 'inputs'
          ? 1
          : null
        : p.max_connections
    if (limit !== null && count > limit)
      fail(
        'invalid_edge',
        side + ' accepts at most ' + limit + ' connections',
        n.qualified_id
      )
    counts.set(address, count)
    return { p, id, address }
  }
  const links = []
  for (const e of Object.values(edges)) {
    if (!nodes[e.source] || !nodes[e.target])
      fail('invalid_edge', 'Unknown child node')
    parents[e.target].push(String(e.source))
    const out = endpoint(e.source, 'outputs', e),
      input = endpoint(e.target, 'inputs', e)
    const address = JSON.stringify([out.address, input.address])
    if (seen.has(address))
      fail('invalid_edge', 'Duplicate connection', nodes[e.target].qualified_id)
    seen.add(address)
    links.push({ out, input, e })
  }
  for (const key of order(Object.keys(nodes), parents)) {
    const node = nodes[key],
      def = registry[node.type],
      qid = node.qualified_id
    for (const side of ['inputs', 'outputs'])
      for (const [id, p] of entries(def[side])) {
        if (
          (counts.get(JSON.stringify([key, side, id])) ?? 0) <
          (p.min_connections ?? 0)
        )
          fail(
            'invalid_edge',
            id + ' requires at least ' + p.min_connections + ' connections',
            qid
          )
      }
    for (const { out, input, e } of links.filter(
      (l) => String(l.e.target) === key
    )) {
      const candidates = types.get(out.address) ?? [
        out.p.type,
        ...(out.p.bases ?? []),
      ]
      if (!compatible(candidates, input.p.type, registry))
        fail(
          'invalid_edge',
          out.p.type + ' is incompatible with ' + input.p.type,
          qid
        )
      if (
        input.p.type === 'selection' &&
        !(nodes[e.source].choices ?? out.p.choices)?.every((v) =>
          input.p.choices.includes(v)
        )
      )
        fail('invalid_edge', 'Incompatible selection', qid)
      for (const [id, port] of entries(def.outputs))
        if (port.passthrough_input === input.id)
          types.set(JSON.stringify([key, 'outputs', id]), candidates)
    }
  }
}

async function lower(network, registry, s, artifacts) {
  const { nodes, edges } = network.workflow
  const parents = map(nodes, () => []),
    resources = {}
  for (const e of Object.values(edges)) parents[e.target].push(String(e.source))
  for (const key of order(Object.keys(nodes), parents)) {
    const n = nodes[key],
      def = registry[n.type],
      qid = n.qualified_id
    if (n.node_type === 'network') {
      await lower(n.value, def?.value?.registry ?? registry, s, artifacts)
      continue
    }
    const incoming = entries(edges).filter(
      ([, e]) => String(e.target) === key && e.target_handle != null
    )
    if (n.parameter_resource || def?.parameter_resource) {
      const suffix = extname(n.value),
        name = 'parameter-' + qid + suffix
      if (!['.prm', '.json'].includes(suffix) || n.value.includes('{rundir}'))
        fail(
          'invalid_parameters',
          'Expected a parameter source available before execution',
          qid
        )
      const file = resolve(
        s.target.directory,
        references(s, 'run-preview')(n.value)
      )
      const content = (await get(s.target, file)).toString()
      if (!n.instance_ports) artifacts[name] = content
      else {
        let tree = suffix === '.prm' ? parsePrm(content) : JSON.parse(content),
          wrapper
        if (typeof tree.files?.['parameters.prm'] === 'string') {
          wrapper = tree
          tree = parsePrm(wrapper.files['parameters.prm'])
        }
        check('parameters', tree, 'invalid_parameters')
        const field = (port) => at(tree, port.configuration_path)
        for (const port of [
          ...(n.instance_ports.inputs ?? []),
          ...(n.instance_ports.outputs ?? []),
        ])
          if (!field(port))
            fail('invalid_parameters', 'Missing parameter ' + port.name, qid)
        for (const p of n.instance_ports.inputs ?? []) {
          const binding = incoming.find(
            ([, e]) => e.target_handle === p.port_id
          )
          let value = at(n.configuration, p.configuration_path)?.value
          if (binding) {
            const [id, e] = binding,
              src = nodes[e.source]
            const port = src.instance_ports?.outputs?.find(
              (a) => a.port_id === e.source_handle
            )
            value = port
              ? at(resources[e.source], port.configuration_path)?.value
              : src.value
            if (!port && !primitive(registry[src.type]))
              fail(
                'invalid_edge',
                'Expected a literal or parameter output',
                qid
              )
            delete edges[id]
          }
          if (value == null)
            fail('invalid_edge', 'Missing binding for ' + p.name, qid)
          field(p).value = String(value)
        }
        resources[key] = tree
        if (wrapper) {
          wrapper.files['parameters.prm'] = parameterText(
            tree,
            'parameters.prm'
          )
          artifacts[name] = encode(wrapper)
        } else artifacts[name] = parameterText(tree, name)
      }
      n.value = name
      delete n.parameter_resource
      delete n.configuration
    } else if (primitive(def)) {
      for (const [id, provider] of incoming) {
        const src = nodes[provider.source],
          origin = registry[src.type]
        const port = resolvePort(src, origin, 'outputs', provider)
        if (
          !primitive(origin) &&
          !port?.configuration_path &&
          !port?.runtime_value
        )
          fail(
            'invalid_edge',
            'The value input requires a literal, configuration output or runtime value',
            qid
          )
        delete edges[id]
        for (const e of Object.values(edges))
          if (String(e.source) === key && e.source_output === 0) {
            delete e.source_output
            Object.assign(
              e,
              pick(provider, ['source', 'source_output', 'source_handle'])
            )
          }
      }
      if (n.configuration?.value) n.value = n.configuration.value.value
      delete n.configuration
    }
  }
  let next = Math.max(-1, ...Object.keys(nodes).map(Number)) + 1
  for (const e of Object.values(edges))
    if (e.source_handle) {
      const src = nodes[e.source],
        p = src.instance_ports?.outputs?.find(
          (a) => a.port_id === e.source_handle
        )
      const value = at(resources[e.source], p?.configuration_path ?? [])?.value
      if (value == null)
        fail('invalid_edge', 'Missing parameter output', src.qualified_id)
      const type = kind(p.type)
      if (!registry[type])
        fail('unknown_node', 'Missing constructor for ' + type)
      nodes[next] = {
        type,
        qualified_id: src.qualified_id + '_parameter_' + next,
        value,
      }
      e.source = next++
      e.source_output = 0
      delete e.source_handle
    }
  for (const n of Object.values(nodes)) delete n.instance_ports
}

/** Write the native request and parameter files using the effective child configuration. */
export async function materializeChild(s) {
  const child = structuredClone(s.node.value),
    artifacts = {}
  if (s.target.plugin) {
    child.plugin ??= {}
    child.plugin.MPI ??= {}
    child.plugin.MPI.enabled =
      s.choices.mpi_enabled.value === 'true' && s.target.mpi_mode === 'backend'
    if (child.plugin.MPI.enabled) child.plugin.MPI.max_num_threads ??= 1
  }
  await lower(child, s.registry, s, artifacts)
  check('network-execution', child, 'invalid_network')
  validateChild(child, s.registry)
  artifacts['network.json'] = encode(child)
  return artifacts
}
