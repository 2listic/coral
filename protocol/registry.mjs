function isMetadata(key) {
  if (key.startsWith('__') && key !== '__backend')
    throw new Error('Unknown registry metadata: ' + key)
  return key === '__backend'
}

function copyPorts(ports) {
  return Object.fromEntries(
    Object.entries(ports).map(([id, port]) => [id, { ...port }])
  )
}

/** Keep the published port IDs and declarations intact in the editor. */
export function canvasRegistry(registry) {
  return Object.fromEntries(
    Object.entries(registry).map(([key, entry]) => {
      if (isMetadata(key)) return [key, entry]
      for (const output of Object.values(entry.outputs)) {
        if (
          output.passthrough_input !== undefined &&
          !Object.hasOwn(entry.inputs, output.passthrough_input)
        )
          throw new Error(
            'Unknown pass-through input: ' + output.passthrough_input
          )
      }
      const node = {
        node_type: 'function',
        ...entry,
        type: key,
        inputs: copyPorts(entry.inputs),
        outputs: copyPorts(entry.outputs),
        type_matching: registry.__backend?.type_matching ?? 'exact',
      }
      if (entry.value?.registry) {
        node.node_type = 'network'
        node.value = { registry: canvasRegistry(entry.value.registry) }
      }
      return [key, node]
    })
  )
}

// The native adapter and canvas can share a declaration only when a
// pass-through's input and output metadata agree, including their limits.
export function sharedPort(inputs, id, port) {
  const { passthrough_input, ...output } = port
  const input = inputs[id]
  return (
    id === passthrough_input &&
    Object.hasOwn(inputs, id) &&
    Object.keys(input).length === Object.keys(output).length &&
    Object.entries(input).every(
      ([key, value]) =>
        Object.hasOwn(output, key) &&
        JSON.stringify(value) === JSON.stringify(output[key])
    )
  )
}

/** Lower named ports only for the native execution and workflow adapters. */
export function nativeRegistry(registry) {
  return Object.fromEntries(
    Object.entries(registry).map(([key, entry]) => {
      if (isMetadata(key)) return [key, entry]
      const node = {
        node_type: 'function',
        ...entry,
        type: key,
        type_matching: registry.__backend?.type_matching ?? 'exact',
        arguments: [],
        inputs: [],
        outputs: [],
      }
      const inputIndices = new Map()
      for (const [id, port] of Object.entries(entry.inputs)) {
        inputIndices.set(id, node.arguments.length)
        node.inputs.push(node.arguments.length)
        node.arguments.push({ ...port, port_id: id, connection_type: 'input' })
      }
      for (const [id, port] of Object.entries(entry.outputs)) {
        if (port.passthrough_input !== undefined) {
          const index = inputIndices.get(port.passthrough_input)
          if (index === undefined)
            throw new Error(
              'Unknown pass-through input: ' + port.passthrough_input
            )
          const argument = node.arguments[index]
          if (sharedPort(entry.inputs, id, port)) {
            argument.connection_type = 'pass_through'
            node.outputs.push(index)
            continue
          }
        }
        node.outputs.push(node.arguments.length)
        node.arguments.push({ ...port, port_id: id, connection_type: 'output' })
      }
      if (entry.value?.registry) {
        node.node_type = 'network'
        node.value = { registry: nativeRegistry(entry.value.registry) }
      }
      return [key, node]
    })
  )
}

/** Publish a reference backend's native definitions through discovery. */
export function publicRegistry(registry) {
  return Object.fromEntries(
    Object.entries(registry).map(([key, entry]) => {
      if (isMetadata(key)) return [key, entry]
      const { arguments: args, ...node } = entry
      delete node.type
      delete node.type_matching
      for (const side of ['inputs', 'outputs']) {
        const ids = new Set()
        node[side] = Object.fromEntries(
          entry[side].map((index) => {
            const argument = args[index]
            if (!argument?.port_id || !argument.name)
              throw new Error(
                `Invalid ${side} port on ${entry.type} at ${index}`
              )
            const { connection_type, port_id: id, ...port } = argument
            if (ids.has(id))
              throw new Error(`Duplicate ${side} port on ${entry.type}: ${id}`)
            ids.add(id)
            if (
              side === 'inputs' &&
              connection_type === 'pass_through' &&
              [
                'function',
                'void_function',
                'method',
                'void_method',
                'const_method',
                'void_const_method',
                'constructor',
              ].includes(entry.node_type)
            )
              port.min_connections ??= 1
            if (
              side === 'outputs' &&
              entry.inputs.includes(index) &&
              connection_type === 'pass_through'
            )
              port.passthrough_input = id
            if (entry.selection_source) delete port.configuration_path
            return [id, port]
          })
        )
      }
      if (['abstract', 'output_only'].includes(entry.node_type))
        node.hidden = true
      const value = primitiveValuePort(entry)
      if (value) {
        if (Object.hasOwn(node.inputs, 'value'))
          throw new Error(`Duplicate inputs port on ${entry.type}: value`)
        node.inputs.value = value
      }
      if (entry.value?.registry)
        node.value = { registry: publicRegistry(entry.value.registry) }
      if (entry.selection_source) {
        delete node.configuration
        delete node.configuration_exposable
      }
      return [key, node]
    })
  )
}

export const PRIMITIVE_NODE_TYPES = ['elementary_constructor', 'primitive']
export const PRIMITIVE_VALUE_PATH = ['value']

/**
 * The `value` input a primitive publishes: its configuration leaf, replaced while connected.
 * @param {object} definition native node definition
 * @returns {object | undefined} the named port, or undefined when the definition is not a primitive
 */
export function primitiveValuePort(definition) {
  if (!PRIMITIVE_NODE_TYPES.includes(definition.node_type)) return undefined
  return {
    name: 'value',
    type: definition.type,
    configuration_path: [...PRIMITIVE_VALUE_PATH],
  }
}

/** Expose native templates using their declared port IDs. */
export function publishTemplate(entry) {
  if (!Array.isArray(entry.inputs)) return entry
  const node = entry
  const result = { ...publicRegistry({ node }).node, type: entry.type }
  if (entry.value?.workflow) {
    const { workflow } = entry.value
    const nodes = Object.fromEntries(
      Object.entries(workflow.nodes).map(([id, node]) => [
        id,
        publishTemplate(node),
      ])
    )
    result.value = { ...entry.value, workflow: { ...workflow, nodes } }
  }
  return result
}
