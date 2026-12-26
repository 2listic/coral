import * as executable from './mockExecutable.mjs'

export const terminal = new Set(['succeeded', 'failed', 'cancelled'])

export function queued(network, registry, resource, plan, source_run_id) {
  return {
    network,
    registry,
    resource,
    plan,
    started: [],
    status: {
      run_id: 'run-' + crypto.randomUUID().replaceAll('-', ''),
      state: 'queued',
      revision: 1,
      nodes: plan.nodes,
      scheduling: { state: 'active', revision: 0 },
      ...(source_run_id && { source_run_id }),
    },
  }
}

export function advance(run, now, evaluate) {
  const { status, plan } = run
  if (terminal.has(status.state)) return
  const setState = (id, state) => {
    status.nodes[id].state = state
    for (const file of plan.files[id] ?? []) status.nodes[file].state = state
  }
  if (status.cancellation_requested) {
    for (const [id, node] of Object.entries(status.nodes))
      if (!terminal.has(node.state) && node.state !== 'skipped')
        setState(id, 'cancelled')
    status.state = 'cancelled'
    delete status.scheduling
    return
  }
  const running = plan.work.filter((id) => status.nodes[id].state === 'running')
  for (const active of running) {
    const configuration = plan.effective[active]
    if (run.readyAt > now) return
    const error = executable.failure(plan, active)
    if (error) {
      const { qualified_id } = error
      status.nodes[active] = { ...status.nodes[active], state: 'failed', error }
      status.error = error
      const propagate = (source) => {
        for (const child of plan.dependents[source] ?? []) {
          const node = status.nodes[child]
          if (terminal.has(node.state) || node.state === 'skipped') continue
          const produced = plan.files[source]?.includes(child)
          if (child === qualified_id && produced) {
            Object.assign(node, { state: 'failed', error })
          } else {
            const outcome = produced ? 'not_produced' : 'blocked'
            Object.assign(node, {
              state: 'cancelled',
              outcome,
              error: {
                code: produced ? 'not_produced' : 'dependency_failed',
                message: 'Dependency ' + source + ' did not complete',
                qualified_id: source,
              },
            })
          }
          propagate(child)
        }
      }
      propagate(active)
    } else {
      const input = plan.transfers?.[active]
      if (input)
        for (const file of plan.files[active] ?? [])
          plan.contents[file] = plan.contents[input]
      setState(active, 'succeeded')
      const node = status.nodes[active]
      if (plan.steps) {
        const { type, inputs, literal } = plan.steps[active]
        const args = Object.fromEntries(
          inputs.map(({ source, output, input }) => [
            input,
            run.values[source][output],
          ])
        )
        const values = evaluate(type, args, literal)
        ;(run.values ??= {})[active] = values
        node.port_values = Object.fromEntries(
          Object.entries(values).filter(
            ([, value]) => typeof value === 'number'
          )
        )
        if (literal !== undefined) {
          const [value] = Object.values(node.port_values)
          if (value !== undefined) node.input_value = value
        }
      }
      if (plan.executables?.[active]) {
        node.port_values = { Duration: plan.executables[active].duration }
      }
      if (Object.hasOwn(plan.scales ?? {}, active)) {
        const { source, port, factor, offset } = plan.scales[active]
        node.input_value = status.nodes[source].port_values[port]
        node.port_values = { Result: factor * node.input_value + offset }
      }
      if (Object.hasOwn(plan.runtimeInputs ?? {}, active)) {
        const { source, port, result } = plan.runtimeInputs[active]
        node.input_value = status.nodes[source].port_values[port]
        node.port_values = { [result]: node.input_value }
      }
      if (
        status.source_run_id &&
        configuration.run_policy?.value === 'if_missing'
      )
        status.nodes[active].reused = true
    }
  }
  const next = plan.work.find((id) => status.nodes[id].state === 'queued')
  if (!next) {
    status.state =
      status.error || plan.unavailable?.length ? 'failed' : 'succeeded'
    delete status.scheduling
  } else if (status.scheduling.state === 'draining') {
    status.scheduling.state = 'paused'
  } else if (status.scheduling.state !== 'paused') {
    status.scheduling.state = 'active'
    status.state = 'running'
    // Timed tasks start together when their inputs are ready. A manually
    // stepped fixture advances one transition per poll for pause/replay tests.
    const ready = plan.steps
      ? plan.work.filter(
          (id) =>
            status.nodes[id].state === 'queued' &&
            plan.steps[id].inputs.every(
              ({ source }) => status.nodes[source].state === 'succeeded'
            )
        )
      : running.length
        ? []
        : [next]
    for (const id of ready) {
      setState(id, 'running')
      ;(run.started ??= []).push(id)
      run.readyAt = now + (plan.executables?.[id]?.wait ?? 0)
    }
  }
}
