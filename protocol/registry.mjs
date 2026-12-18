/** Translate between the named service interface and the editor's canvas model. */
export function canvasRegistry(registry) {
  return Object.fromEntries(
    Object.entries(registry).map(([key, entry]) => {
      if (key.startsWith('__')) return [key, entry]
      const node = {
        node_type: 'function',
        ...entry,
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
          // The canvas shares a row only when both endpoint declarations agree.
          const input = entry.inputs[id]
          const { passthrough_input, ...output } = port
          if (
            id === passthrough_input &&
            Object.keys(input).length === Object.keys(output).length &&
            Object.keys(input).every(
              (key) =>
                Object.hasOwn(output, key) &&
                JSON.stringify(input[key]) === JSON.stringify(output[key])
            )
          ) {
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
        node.value = { registry: canvasRegistry(entry.value.registry) }
      }
      return [key, node]
    })
  )
}

/** Publish a reference backend's native definitions through discovery. */
export function publicRegistry(registry) {
  return Object.fromEntries(
    Object.entries(registry).map(([key, entry]) => {
      if (key.startsWith('__')) return [key, entry]
      // eslint-disable-next-line no-unused-vars
      const { arguments: args, type_matching: _scope, ...node } = entry
      for (const side of ['inputs', 'outputs']) {
        const ids = new Set()
        node[side] = Object.fromEntries(
          entry[side].map((index) => {
            const argument =
              index === -1
                ? { name: 'self', type: entry.output_type ?? entry.type }
                : args[index]
            const { connection_type, port_id, ...port } = argument
            const id = port_id || port.name || `arg-${index}`
            if (ids.has(id))
              throw new Error(`Duplicate ${side} port on ${entry.type}: ${id}`)
            ids.add(id)
            port.name ||= id
            if (
              side === 'outputs' &&
              entry.inputs.includes(index) &&
              connection_type === 'pass_through'
            )
              port.passthrough_input = id
            if (index === -1 && !entry.output_type && entry.bases)
              port.bases = entry.bases
            if (entry.selection_source) delete port.configuration_path
            return [id, port]
          })
        )
      }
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
    type: definition.output_type ?? definition.type,
    configuration_path: [...PRIMITIVE_VALUE_PATH],
  }
}
