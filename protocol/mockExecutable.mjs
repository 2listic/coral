// Fixture-only behavior. No shell, real files, network or host sleeps.
function template(greeting, logField = 'log_message') {
  const field = (value, documentation, editor = { kind: 'text' }) => ({
    value,
    default_value: value,
    documentation,
    editor,
  })
  const integer = (value, description, maximum) =>
    field(value, description, { kind: 'integer', minimum: 0, maximum })
  const choice = (value, description, choices) =>
    field(value, description, { kind: 'selection', choices })
  return {
    wait_ms: integer(
      '0',
      'Minimum time in running state in milliseconds. Poll status to advance.',
      600000
    ),
    [logField]: {
      ...field(
        greeting.value,
        'Text written to logs. Use {start} and {end} to echo settings.'
      ),
      default_value: greeting.default_value,
    },
    exit_status: integer(
      '0',
      'Nonzero fails this stage and blocks its dependents.',
      255
    ),
    expected_inputs: field(
      '{}',
      'JSON object mapping connected input IDs to required UTF-8 text or null for presence.'
    ),
    output_ports: field(
      '{}',
      'JSON object mapping connected output IDs to UTF-8 text. Use null to omit a result.'
    ),
    outcome: choice(
      'success',
      'Simulate a missing result or an unavailable worker.',
      ['success', 'missing_output', 'unavailable']
    ),
    mode: choice('replay', 'Fixture mode for conditional branches.', [
      'solve',
      'replay',
    ]),
    start: field('0.100', 'Start time in seconds.', { kind: 'number' }),
    end: field('0.105', 'End time in seconds.', { kind: 'number' }),
    run_policy: choice('always', 'Replay policy.', ['always', 'if_missing']),
    exclusive: field('false', 'Exclusive scheduling flag for editor tests.', {
      kind: 'boolean',
    }),
    label: field('', 'String input for log templates.'),
    enabled: field('false', 'Boolean input for log templates.', {
      kind: 'boolean',
    }),
    iterations: integer('0', 'Integer input for log templates.', 1000000),
    tolerance: field('0', 'Numeric input for log templates.', {
      kind: 'number',
    }),
  }
}

function settings(tree, definition, fail, id) {
  const invalid = (key) =>
    fail('invalid_parameters', 'Invalid executable setting: ' + key, id)
  for (const key of Object.keys(tree))
    if (!Object.hasOwn(definition, key)) invalid(key)
  const values = {}
  for (const [key, { editor }] of Object.entries(definition)) {
    const value = tree[key]?.value
    if (typeof value !== 'string') invalid(key)
    switch (editor.kind) {
      case 'integer':
        if (
          !/^\d+$/.test(value) ||
          Number(value) < editor.minimum ||
          Number(value) > editor.maximum
        )
          invalid(key)
        break
      case 'number':
        if (!value.trim() || !Number.isFinite(Number(value))) invalid(key)
        break
      case 'selection':
        if (!editor.choices.includes(value)) invalid(key)
        break
      case 'boolean':
        if (!['true', 'false'].includes(value)) invalid(key)
    }
    values[key] = value
  }
  for (const key of ['expected_inputs', 'output_ports']) {
    let map
    try {
      map = JSON.parse(values[key])
    } catch {
      invalid(key)
    }
    if (
      !map ||
      typeof map !== 'object' ||
      Array.isArray(map) ||
      Object.entries(map).some(
        ([port, text]) => !port || (text !== null && typeof text !== 'string')
      )
    )
      invalid(key)
    values[key] = map
  }
  const duration = Number(values.end) - Number(values.start)
  if (!Number.isFinite(duration) || duration <= 0) invalid('start/end')
  const message = (values.log_message ?? values.message).replace(
    /\{(start|end|label|enabled|exclusive|iterations|tolerance|mode)\}/g,
    (_, key) => values[key]
  )
  return {
    message,
    duration,
    wait: Number(values.wait_ms),
    exit: Number(values.exit_status),
    expected: values.expected_inputs,
    outputs: values.output_ports,
    inputs: [],
    outcome: values.outcome,
  }
}

// Resolve the configured keys against actual edges, after configuration binding.
// Named ports use their stable ID. Aggregate ports use the connected file path.
function connect(plan, id, ports, fail) {
  const spec = plan.executables[id]
  for (const [side, settings] of [
    ['inputs', spec.expected],
    ['outputs', spec.outputs],
  ]) {
    const byPort = new Map()
    for (const { port, file } of ports[side]) {
      const key = port ?? plan.effective[file].path.value
      if (byPort.has(key))
        fail('invalid_parameters', 'Ambiguous ' + side + ' key: ' + key, id)
      byPort.set(key, file)
      if (side === 'outputs') {
        plan.contents[file] = Object.hasOwn(settings, key)
          ? settings[key]
          : spec.message + '\n'
      }
    }
    for (const [key, value] of Object.entries(settings)) {
      if (!byPort.has(key))
        fail('invalid_parameters', 'Unconnected ' + side + ' key: ' + key, id)
      if (side === 'inputs')
        spec.inputs.push({ port: key, file: byPort.get(key), expected: value })
    }
  }
}

function failure(plan, id) {
  const spec = plan.executables[id]
  if (!spec) return
  for (const { port, file, expected } of spec.inputs) {
    const contents = plan.contents[file]
    if (
      typeof contents !== 'string' ||
      (expected !== null && contents !== expected)
    )
      return {
        code: 'input_mismatch',
        message:
          'Unexpected contents at ' +
          port +
          ': ' +
          plan.effective[file].path.value,
        qualified_id: id,
      }
  }
  if (spec.exit !== 0)
    return {
      code: 'nonzero_exit',
      message: 'Executable exited with status ' + spec.exit,
      qualified_id: id,
    }
  const files = plan.files[id] ?? []
  const missing = files.find((file) => plan.contents[file] === null)
  if (missing || spec.outcome === 'missing_output')
    return {
      code: 'missing_output',
      message: 'Expected artifact was not produced',
      qualified_id: missing ?? files[0] ?? id,
    }
}
export { template, settings, connect, failure }
