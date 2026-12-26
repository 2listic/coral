// Adapt the fixture's private execution slots to the wire contract.
// A renderer may share a visual row for two ports. Mock tasks always keep
// separate input and output slots, even for a pass-through.
export function taskRegistry(published) {
  const result = { __backend: published.__backend }
  for (const [type, task] of Object.entries(published)) {
    if (type.startsWith('__')) continue
    const slots = []
    function allocate(ports, connection_type) {
      return Object.entries(ports).map(
        ([port_id, port]) =>
          slots.push({ ...port, port_id, connection_type }) - 1
      )
    }
    result[type] = {
      node_type: 'function',
      ...task,
      type_matching: published.__backend?.type_matching ?? 'exact',
      arguments: slots,
      inputs: allocate(task.inputs, 'input'),
      outputs: allocate(task.outputs, 'output'),
    }
    if (task.value?.registry)
      result[type].value = { registry: taskRegistry(task.value.registry) }
  }
  return result
}

export function portAt(definition, index) {
  if (index === -1)
    return { name: 'self', type: definition.output_type ?? definition.type }
  return definition.arguments[index]
}

export function portId(port, slot) {
  return port.port_id || port.name || 'arg-' + slot
}

export function describeMock(definitions) {
  const registry = {}
  for (const [type, definition] of Object.entries(definitions)) {
    if (type.startsWith('__')) {
      registry[type] = definition
      continue
    }
    const published = { ...definition }
    delete published.arguments
    for (const side of ['inputs', 'outputs']) {
      const ports = new Map()
      for (const slot of definition[side]) {
        const port = { ...portAt(definition, slot) }
        const id = portId(port, slot)
        if (ports.has(id)) throw new Error('Duplicate mock port: ' + id)
        if (side === 'outputs' && port.connection_type === 'pass_through')
          port.passthrough_input = id
        delete port.connection_type
        delete port.port_id
        if (definition.selection_source) delete port.configuration_path
        ports.set(id, port)
      }
      published[side] = Object.fromEntries(ports)
    }
    if (definition.node_type === 'elementary_constructor')
      published.inputs.value = {
        name: 'value',
        type: definition.output_type ?? type,
        configuration_path: ['value'],
      }
    if (definition.selection_source) {
      delete published.configuration
      delete published.configuration_exposable
    }
    if (definition.value?.registry)
      published.value = { registry: describeMock(definition.value.registry) }
    registry[type] = published
  }
  return registry
}
