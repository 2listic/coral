const assert = require('node:assert/strict')
const { checkTransition, observe } = require('./capabilities.cjs')
const { revision, validates } = require('../client.cjs')

// A running first stage keeps its successor queued until the test releases it.
function controlGraph(registry, type) {
  const id = registry.__backend.id
  assert.ok(
    registry[type],
    'Provide a controlStage with After and Completed ports'
  )
  const { inputs, outputs } = registry[type]
  const signature = {
    inputs: { After: inputs.After },
    outputs: { Completed: outputs.Completed },
  }
  const network = {
    version: 1,
    registry: id,
    registries: { [id]: { [type]: signature } },
    workflow: {
      nodes: {
        0: { kind: 'registered', type, id: 'first' },
        1: { kind: 'registered', type, id: 'second' },
      },
      edges: {
        0: {
          source: { node: 'first', port: 'Completed' },
          target: { node: 'second', port: 'After' },
        },
      },
    },
  }
  validates('workflow-v1', network)
  return network
}

function stage(run, id) {
  return Object.values(run.nodes).find(
    (node) => node.node_path?.length === 1 && node.node_path[0] === id
  )?.state
}

async function activeRun({ registry, adapter, result }, exercise) {
  const network = controlGraph(registry, adapter.controlStage)
  let run = await result('submit', { ...revision(registry), network })
  const query = { run_id: run.run_id }
  async function send(op) {
    run = checkTransition(run, await result(op, query))
    return run
  }
  async function until(reached) {
    run = await observe(run, result, adapter, reached)
    return run
  }
  try {
    await until((r) => r.state === 'running' && stage(r, 'first') === 'running')
    assert.equal(stage(run, 'second'), 'queued')
    const final = await exercise({ send, until, running: run })
    assert.deepEqual(await result('status', query), final)
  } finally {
    if (
      ['running', 'queued'].includes(run.state) &&
      registry.__backend.operations.includes('cancel')
    )
      await result('cancel', query)
  }
}

async function pauseAndResume(context) {
  await activeRun(context, async ({ send, until, running }) => {
    const pause = await send('pause')
    assert.ok(['draining', 'paused'].includes(pause.scheduling.state))
    if (running.scheduling)
      assert.ok(pause.scheduling.revision > running.scheduling.revision)
    await context.adapter.releaseStage?.()
    const paused = await until((r) => r.scheduling?.state === 'paused')
    assert.equal(stage(paused, 'first'), 'succeeded')
    assert.equal(stage(paused, 'second'), 'queued')
    const held = await send('status')
    assert.equal(held.scheduling.state, 'paused')
    assert.equal(stage(held, 'second'), 'queued')
    const resumed = await send('resume')
    if (resumed.state !== 'succeeded') {
      assert.ok(['resuming', 'active'].includes(resumed.scheduling.state))
      assert.ok(resumed.scheduling.revision > held.scheduling.revision)
    }
    const final = await until((r) => r.state === 'succeeded')
    assert.equal(stage(final, 'first'), 'succeeded')
    assert.equal(stage(final, 'second'), 'succeeded')
    return final
  })
}

async function cancelActive(context) {
  await activeRun(context, async ({ send, until }) => {
    const reply = await send('cancel')
    if (reply.state !== 'cancelled')
      assert.equal(reply.cancellation_requested, true)
    if (context.header.operations.includes('resume')) await send('resume')
    const final = await until((r) => r.state === 'cancelled')
    assert.equal(stage(final, 'first'), 'cancelled')
    assert.equal(stage(final, 'second'), 'cancelled')
    return final
  })
}

module.exports = { pauseAndResume, cancelActive }
