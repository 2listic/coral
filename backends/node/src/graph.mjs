import { savedChildren } from './v1.mjs'
import {
  flattenGroups,
  openWorkflow,
  stageInputBindings,
  withInstanceFilePorts,
} from '../../../protocol/workflow.mjs'
import { bindFiles, stageFor } from './bindings.mjs'
import { profile } from './configuration.mjs'
import {
  SELECTION,
  TRANSFER,
  at,
  order,
  check,
  compile,
  entries,
  fail,
  files,
  isLeaf,
  map,
  readers,
} from './core.mjs'
import { validateChild } from './delegated.mjs'
import { registryFor } from './registry.mjs'
import {
  checkValues,
  evaluate,
  kind,
  literal,
  nodeChoices,
  pointerParts,
} from './values.mjs'

function identify(graph, groups, seen = new Map(), prefix = '') {
  for (const [key, n] of entries(graph.nodes)) {
    const id = (n.qualified_id ??= prefix + key)
    if (
      !/^[A-Za-z0-9_-]+$/.test(id) ||
      Object.hasOwn(Object.prototype, id) ||
      seen.has(id)
    )
      fail('invalid_network', 'Invalid or duplicate qualified_id ' + id)
    seen.set(id, n)
    if (n.node_type === 'network') {
      if (!n.value?.workflow) fail('invalid_network', 'Missing workflow', id)
      identify(n.value.workflow, groups, seen, id + '_')
      if (n.type === 'coral::Network')
        groups.push([
          id,
          Object.values(n.value.workflow.nodes).map((v) => v.qualified_id),
        ])
    } else if (n.value == null) delete n.value
  }
}

function ports(node, def) {
  const result = withInstanceFilePorts(def, node, {
    qualified_id: node.qualified_id,
  })
  const sides = {}
  for (const side of ['inputs', 'outputs']) {
    const declared = entries(result[side]).map(([port_id, v]) => ({
      port_id,
      ...v,
    }))
    for (const p of declared)
      if (node['file_' + side]?.some((v) => v.port_id === p.port_id))
        p.min_connections = 1
    const named = [...declared, ...(node.instance_ports?.[side] ?? [])]
    if (side === 'inputs')
      for (const [port_id, handle] of entries(node[stageInputBindings])) {
        const child = node.value.workflow.nodes[handle.address]
        const port =
          child.instance_ports?.inputs?.find(
            (v) => v.port_id === handle.port
          ) ?? def.value.registry[child.type]?.inputs?.[handle.port]
        if (!port)
          fail('invalid_edge', 'Unknown child input', node.qualified_id)
        named.push({ ...port, port_id, child })
      }
    sides[side] = { declared, named }
  }
  return sides
}

function connections(nodes, graph) {
  const counts = new Map(),
    seen = new Set()
  function endpoint(edge, side, field, handle) {
    const n = nodes[edge[side]],
      direction = side === 'source' ? 'outputs' : 'inputs'
    const ports = n?.ports[direction]
    const port =
      edge[handle] != null
        ? ports?.named.find((p) => p.port_id === edge[handle])
        : ports?.declared[edge[field]]
    if (!port)
      fail(
        'invalid_edge',
        'Unknown ' + side + ' port ' + (edge[handle] ?? edge[field]),
        n?.qid
      )
    const count = (counts.get(port) ?? 0) + 1
    const limit =
      port.max_connections === undefined
        ? side === 'target'
          ? 1
          : null
        : port.max_connections
    if (limit !== null && count > limit)
      fail(
        'invalid_edge',
        side + ' port accepts at most ' + limit + ' connections',
        n.qid
      )
    counts.set(port, count)
    return [n, port]
  }
  const edges = Object.values(graph.edges).map((e) => {
    const [a, out] = endpoint(e, 'source', 'source_output', 'source_handle')
    const [b, input] = endpoint(e, 'target', 'target_input', 'target_handle')
    const key = JSON.stringify([a.qid, out.port_id, b.qid, input.port_id])
    if (seen.has(key)) fail('invalid_edge', 'Duplicate connection', b.qid)
    seen.add(key)
    if (
      out.type !== input.type &&
      !(input.configuration_path && kind(out.type) === kind(input.type)) &&
      !out.bases?.includes(input.type)
    )
      fail(
        'invalid_edge',
        out.type + ' is incompatible with ' + input.type,
        b.qid
      )
    return {
      a,
      out,
      b,
      input,
      static: Boolean(out.configuration_path || input.configuration_path),
    }
  })
  for (const n of Object.values(nodes))
    for (const side of Object.values(n.ports))
      for (const p of side.declared) {
        if ((counts.get(p) ?? 0) < (p.min_connections ?? 0))
          fail(
            'invalid_edge',
            p.name + ' requires at least ' + p.min_connections + ' connections',
            n.qid
          )
      }
  return edges
}

function sorted(nodes, edges) {
  const parents = map(nodes, () => [])
  for (const { a, b } of edges) parents[b.key].push(a.key)
  return order(Object.keys(nodes), parents).map((k) => nodes[k])
}

function bindValues(nodes, edges, plan) {
  for (const n of sorted(
    nodes,
    edges.filter((e) => e.static)
  )) {
    const { node, choices, qid } = n
    if (n.unavailable) continue
    let upstream
    for (const edge of edges.filter((e) => e.static && e.b === n)) {
      const { a, out, input } = edge,
        path = input.configuration_path
      if (!path) fail('invalid_edge', 'Expected a configuration input', qid)
      if (a.unavailable) {
        n.unavailable = true
        continue
      }
      const target = at(input.child?.configuration ?? choices, path)
      const accepted = target?.editor?.choices ?? input.choices,
        offered =
          a.domain ??
          at(a.choices, out.configuration_path ?? [])?.editor?.choices ??
          out.choices
      if (accepted && (!offered || offered.some((v) => !accepted.includes(v))))
        fail('invalid_edge', 'Incompatible selection', qid)
      if ((out.runtime_value || a.runtime) && !out.configuration_path) {
        if (!literal(node.type) || path.join('.') !== 'value')
          fail(
            'invalid_edge',
            'A runtime value requires a typed primitive input',
            qid
          )
        n.runtime = [a.qid, out.port_id]
        edge.static = false
        continue
      }
      const v = out.configuration_path
        ? at(a.choices, out.configuration_path)?.value
        : a.text
      if (v == null)
        fail('invalid_edge', 'Expected a configuration output', qid)
      if (input.child) {
        const child = input.child
        n.childInputs ??= new Map()
        if (!n.childInputs.has(child.qualified_id))
          n.childInputs.set(child.qualified_id, [])
        n.childInputs.get(child.qualified_id).push({ path, value: v })
        child.configuration ??= {}
        let section = child.configuration
        for (const k of path.slice(0, -1)) section = section[k] ??= {}
        section[path.at(-1)] = { ...target, value: v }
      } else {
        if (!isLeaf(target))
          fail(
            'invalid_parameters',
            'Missing parameter ' + path.join(' / '),
            qid
          )
        target.value = v
        upstream = a.choices
      }
    }
    if (n.unavailable) continue
    if (literal(node.type) && !n.runtime) {
      const result = evaluate(node.type, choices, upstream, qid)
      plan.primitive_values[qid] = result
      n.text =
        node.type === 'double' && choices.output_value.value === '{value}'
          ? choices.value.value
          : String(result.port_values.result)
    } else if (node.type === SELECTION) {
      n.text = choices.choice.value
      n.domain =
        node.choices ?? choices.options.value.split('|').map((v) => v.trim())
    } else if (readers[node.type]) {
      pointerParts(choices.pointer.value, qid)
      if (choices.options) {
        try {
          n.domain = JSON.parse(choices.options.value)
        } catch {
          fail('invalid_parameters', 'Invalid selection choices', qid)
        }
        if (
          !Array.isArray(n.domain) ||
          !n.domain.length ||
          new Set(n.domain).size !== n.domain.length ||
          n.domain.some((v) => !v || typeof v !== 'string')
        )
          fail('invalid_parameters', 'Invalid selection choices', qid)
      }
    }
  }
}

async function resolve(document, config, registry, partial, machine) {
  const contexts = {},
    linked = {},
    defs = { ...registry }
  if (!document.registries) {
    check('network', document, 'invalid_network')
    if (
      document.backend &&
      (document.backend.id !== 'orchestrator' || document.backend.plugin)
    )
      fail('incompatible_backend', 'Expected orchestrator')
    if (
      document.backend?.registry_digest &&
      document.backend.registry_digest !== registry.__backend.registry_digest
    )
      fail('stale_registry', 'The network was saved with a different registry')
    if (document.plugin)
      fail('invalid_network', 'Plugin initialization belongs to a child')
    return {
      network: structuredClone(document),
      paths: {},
      contexts,
      linked,
      defs,
    }
  }
  check('workflow-v1', document, 'invalid_network')
  const profiles = document.extensions?.linked_workflow_profiles ?? []
  if (!Array.isArray(profiles))
    fail(
      'invalid_configuration',
      'Expected an array of linked workflow profiles'
    )
  for (const entry of profiles) {
    let graph = document.workflow,
      id = ''
    const node_path = entry.node_path
    if (!Array.isArray(node_path) || !node_path.length)
      fail('invalid_configuration', 'Expected a linked group path')
    for (const part of node_path) {
      const pair = entries(graph.nodes).find(
        ([key, n]) => (n.id ?? key) === part && n.kind === 'group'
      )
      if (!pair)
        fail('invalid_configuration', 'Expected a linked group', undefined, {
          node_path,
        })
      id += (id ? '_' : '') + pair[0]
      graph = pair[1].workflow
    }
    if (contexts[id])
      fail('invalid_configuration', 'Duplicate linked profile', id, {
        node_path,
      })
    const local = profile(entry.document, machine ?? config)
    if (entry.digest && entry.digest !== local.digest)
      fail('workflow_profile_mismatch', 'The linked profile changed', id, {
        node_path,
      })
    linked[id] = await registryFor(local)
    contexts[id] = local
    for (const [key, d] of entries(linked[id]))
      if (!key.startsWith('__')) defs[key] ??= d
  }
  if (partial)
    for (const [key, signature] of entries(
      document.registries[document.registry]
    )) {
      const target = config.targets[key]
      if (!defs[key] && target) {
        defs[key] = {
          ...signature,
          node_type: 'void_function',
          unavailable: true,
        }
        if (target.delegated) {
          const item = Object.values(document.workflow.nodes).find(
            (n) => n.type === key
          )
          if (item?.registry)
            defs[key].value = { registry: document.registries[item.registry] }
        }
      }
    }
  function checkGroups(graph, prefix = '', parent = []) {
    const nodes = Object.fromEntries(
      entries(graph.nodes).map(([k, n]) => [n.id ?? k, [k, n]])
    )
    for (const e of Object.values(graph.edges))
      for (const side of ['source', 'target']) {
        const ep = e[side],
          pair = nodes[ep.node]
        if (
          pair?.[1].kind === 'group' &&
          !Object.hasOwn(
            pair[1][side === 'source' ? 'outputs' : 'inputs'] ?? {},
            ep.port
          )
        )
          fail(
            'invalid_edge',
            'Unknown group port ' + ep.port,
            prefix + pair[0],
            { node_path: [...parent, ep.node] }
          )
      }
    for (const [k, n] of entries(graph.nodes))
      if (n.workflow) {
        if (
          n.kind === 'delegated' &&
          !Object.hasOwn(document.registries, n.registry)
        )
          fail('invalid_network', 'Missing registry scope', prefix + k, {
            node_path: [...parent, n.id ?? k],
          })
        checkGroups(n.workflow, prefix + k + '_', [...parent, n.id ?? k])
      }
  }
  checkGroups(document.workflow)
  const { network, paths } = openWorkflow(document, defs)
  function typed(graph, saved) {
    for (const [k, n] of entries(graph.nodes)) {
      const original = saved.nodes[k]
      if (n.configuration?.parameters && original.configuration?.parameters)
        n.configuration.parameters = compile(original.configuration.parameters)
      if (n.value?.workflow) typed(n.value.workflow, original.workflow)
    }
  }
  typed(network.workflow, document.workflow)
  return { network, paths, contexts, linked, defs }
}

/** Resolve linked profiles, validate group boundaries and bind static values. The remaining graph contains only executable stages and their dependencies. */
export async function planGraph(
  document,
  config,
  registry,
  { partial, machine } = {}
) {
  let paths = {}
  try {
    const children = savedChildren(document)
    const data = await resolve(document, config, registry, partial, machine)
    paths = data.paths
    const { network, defs, contexts, linked } = data
    const plan = {
      stages: {},
      parents: {},
      groups: [],
      primitive_values: {},
      skipped: {},
      excluded: {},
      verified_inputs: [],
      evaluated: [],
      max_parallel_stages: config.limit,
    }
    const identified = new Map()
    identify(network.workflow, plan.groups, identified)
    if (!document.registries)
      for (const [id] of plan.groups) {
        const n = identified.get(id)
        for (const arg of n?.arguments ?? []) {
          let ref
          try {
            ref = JSON.parse(arg.port_id)
          } catch {
            continue
          }
          const child = n.value.workflow.nodes[ref[0]]
          const declared = child?.arguments?.find((a) => a.port_id === ref[1])
          if (declared && declared.name !== arg.name)
            fail('invalid_network', 'Group interface disagrees with child', id)
        }
      }
    const graph = flattenGroups(
      structuredCloneWithBindings(network.workflow),
      defs
    )
    const nodes = map(graph.nodes, (node, key) => {
      const qid = node.qualified_id
      const scope = Object.keys(contexts)
        .filter((k) => qid.startsWith(k + '_'))
        .sort((a, b) => b.length - a.length)[0]
      const local = contexts[scope] ?? config
      const def =
        (linked[scope] ?? registry)[node.type] ??
        (defs[node.type]?.unavailable ? defs[node.type] : undefined)
      if (def && node.type.startsWith('preset::'))
        node.type = node.type.slice(8, node.type.lastIndexOf('::'))
      if (!def || node.type.startsWith('__'))
        fail('unknown_node', 'Unknown node ' + node.type, qid)
      if (
        node.node_type === 'network' &&
        def.value?.registry &&
        def.value.registry.__backend?.id !== 'orchestrator' &&
        !def.unavailable
      )
        validateChild(node.value, def.value.registry)
      for (const side of ['inputs', 'outputs'])
        for (const p of node.instance_ports?.[side] ?? []) {
          if (!p.configuration_path) continue
          const arg = at(def.configuration, p.configuration_path)
          const editor = arg?.editor
          if (!editor) continue
          const expected =
            editor.port_type ??
            {
              integer: 'int',
              number: 'double',
              boolean: 'bool',
              selection: 'selection',
            }[editor.kind] ??
            'string'
          if (
            kind(p.type) !== kind(expected) ||
            (document.registries &&
              expected === 'selection' &&
              p.type !== 'selection')
          )
            fail(
              'invalid_parameters',
              'Incompatible exposure type for ' + p.name,
              qid
            )
        }
      const choices = def.unavailable
        ? {}
        : nodeChoices(node, def, local.options)
      return {
        node,
        key,
        qid,
        config: local,
        def,
        choices,
        unavailable: def.unavailable,
        ports: ports(node, def),
      }
    })
    const edges = connections(nodes, graph)
    bindValues(nodes, edges, plan)
    const runtime = edges.filter((e) => !e.static)
    for (const n of sorted(nodes, runtime)) {
      const { node, def, qid, choices } = n
      const parents = runtime.filter((e) => e.b === n).map((e) => e.a)
      if (n.unavailable || parents.some((p) => p.unavailable)) {
        n.unavailable = true
        plan.excluded[qid] = paths[qid]
        continue
      }
      if (n.config.targets[node.type] || node.type === TRANSFER)
        checkValues(choices, qid)
      if (node.run_when) {
        if (!def.supports_run_when)
          fail(
            'unsupported_feature',
            'This node does not support run_when',
            qid
          )
        const arg = at(choices, node.run_when.path)
        if (!isLeaf(arg))
          fail('invalid_parameters', 'Unknown condition path', qid)
        if (arg.value !== node.run_when.equals)
          plan.skipped[qid] = 'condition_false'
      }
      if (parents.some((p) => p.inactive))
        plan.skipped[qid] ??= 'dependency_skipped'
      if (plan.skipped[qid]) {
        n.inactive = true
        continue
      }
      if (files.includes(node.type)) continue
      if (n.text != null) {
        plan.evaluated.push(qid)
        continue
      }
      n.stage = await stageFor(n)
      n.stage.childInputs = n.childInputs
      if (children.has(qid)) n.stage.child_document = children.get(qid)
      plan.stages[qid] = n.stage
      plan.parents[qid] = []
    }
    bindFiles(nodes, edges, plan)
    return { network, paths, plan, linked, document, registry, config }
  } catch (e) {
    if (e.message.startsWith('Group port exceeds'))
      fail('invalid_edge', 'Group port accepts at most 1 connection')
    if (
      !e.diagnostic &&
      /^((invalid|incompatible|unknown|unsupported)_)/.test(e.code)
    )
      fail(
        e.code,
        e.message,
        e.qualified_id,
        e.node_path ? { node_path: e.node_path } : undefined
      )
    if (e.diagnostic && paths[e.diagnostic.qualified_id])
      e.diagnostic.node_path = paths[e.diagnostic.qualified_id]
    throw e
  }
}

// Symbols carry the resolved input handles across the adapter boundary.
function structuredCloneWithBindings(graph) {
  const copy = structuredClone(graph)
  for (const [key, node] of entries(graph.nodes)) {
    const child = copy.nodes[key]
    if (node[stageInputBindings])
      child[stageInputBindings] = node[stageInputBindings]
    if (node.value?.workflow)
      child.value.workflow = structuredCloneWithBindings(node.value.workflow)
  }
  return copy
}
