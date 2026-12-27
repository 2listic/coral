const assert = require('node:assert/strict')
const { test } = require('node:test')
const { exerciseCapabilities } = require('./scenarios/capabilities.cjs')
const { validates } = require('./client.cjs')

const source = 'run-' + '1'.repeat(32)
const copy = 'run-' + '2'.repeat(32)
const digest = 'sha256:' + '0'.repeat(64)

async function exerciseReplay(
  replayFields,
  statusFields,
  requireReplaySource = false
) {
  const header = {
    id: 'sample',
    operations: ['validate', 'submit', 'status', 'replay'],
    configuration_digest: digest,
    registry_digest: digest,
  }
  const completed = new Set()
  const original = {
    run_id: source,
    revision: 1,
    state: 'succeeded',
    nodes: {},
  }
  await exerciseCapabilities({
    adapter: { advance() {}, requireReplaySource },
    header,
    registry: { __backend: header },
    completed,
    async result(operation, { run_id }) {
      completed.add(operation)
      if (operation === 'validate') return { valid: true, nodes: {} }
      if (
        operation === 'submit' ||
        (operation === 'status' && run_id === source)
      )
        return original
      const result =
        operation === 'replay'
          ? {
              run_id: copy,
              revision: 0,
              state: 'queued',
              nodes: {},
              ...replayFields,
            }
          : { ...original, run_id: copy, ...statusFields }
      validates(
        'execution-service',
        { version: 1, operation, result },
        '#/$defs/response'
      )
      return result
    },
  })
}

test('OPS-01 accepts optional provenance independently on replay and status', async () => {
  const linked = { source_run_id: source }
  await exerciseReplay({}, {})
  await exerciseReplay(linked, {})
  await exerciseReplay({}, linked)
})

test('OPS-01 rejects wrong sources and enforces reference fixture provenance', async () => {
  const wrong = { source_run_id: copy }
  const linked = { source_run_id: source }
  await assert.rejects(
    exerciseReplay(wrong, linked),
    /Unexpected replay source_run_id/
  )
  await assert.rejects(
    exerciseReplay(linked, wrong),
    /Unexpected replay source_run_id/
  )
  await assert.rejects(
    exerciseReplay({}, linked, true),
    /Unexpected replay source_run_id/
  )
  await assert.rejects(
    exerciseReplay(linked, {}, true),
    /Unexpected replay source_run_id/
  )
})
