import { afterEach, expect, it } from 'vitest'
import { canvasRunState } from './canvasRun.svelte'
import { graphHistoryState } from './graphStack.svelte'
import type { RunStatus, ValidationResult } from '../types/executionService'

const ready = {
  qualified_id: '11',
  state: 'succeeded',
} as const
const validated: ValidationResult = { valid: true, nodes: { 11: ready } }
const run: RunStatus = {
  run_id: 'run-original',
  revision: 1,
  state: 'succeeded',
  nodes: { 11: ready },
}

afterEach(() => canvasRunState.clear())

it('drops primitive previews after an edit while preserving the node status', async () => {
  const values = () =>
    canvasRunState.values(
      1,
      ['11'],
      () => undefined,
      () => false
    )
  const node = { ...ready, input_value: false, port_values: { result: true } }
  await canvasRunState.track(1, 'workflow', 'validate', async () => ({
    valid: true,
    nodes: { 11: node },
  }))

  expect(values()).toEqual(node)
  graphHistoryState.checkpoint()
  expect(values()).toBeUndefined()
  expect(
    canvasRunState.node(
      1,
      ['11'],
      () => undefined,
      () => false
    )
  ).toEqual(node)
})

it('keeps green validation states while submitting the same workflow', async () => {
  const displayed = () =>
    canvasRunState.node(
      1,
      ['11'],
      () => undefined,
      () => false
    )
  await canvasRunState.track(1, 'workflow', 'validate', async () => validated)

  const matching = canvasRunState.track(
    1,
    'workflow',
    'submit',
    async () => run
  )
  expect(displayed()).toEqual(ready)
  await matching

  await canvasRunState.track(1, 'workflow', 'validate', async () => validated)
  const edited = canvasRunState.track(
    1,
    'edited workflow',
    'submit',
    async () => run
  )
  expect(displayed()).toBeUndefined()
  await edited
})

it('attaches a replay only to the workflow used by its original run', async () => {
  await canvasRunState.track(1, 'workflow', 'submit', async () => run)
  expect(
    canvasRunState.adoptReplay(1, 'workflow', run.run_id, 'run-replay')
  ).toBe(true)
  expect(canvasRunState.runId(1)).toBe('run-replay')

  expect(
    canvasRunState.adoptReplay(
      1,
      'workflow with new CORAL inputs',
      'run-replay',
      'run-next'
    )
  ).toBe(false)
  expect(canvasRunState.runId(1)).toBeUndefined()
})

it('addresses nested nodes and path-only diagnostics by stable segments', async () => {
  const path = ['a_b', 'c']
  const node = { ...ready, qualified_id: 'opaque_record', node_path: path }
  await canvasRunState.track(1, 'workflow', 'validate', async () => ({
    valid: true,
    nodes: { unrelated_key: node },
  }))
  const status = (address: string[]) =>
    canvasRunState.node(
      1,
      address,
      () => undefined,
      () => false
    )
  expect(status(path)).toEqual(node)
  expect(status(['a', 'b_c'])).toBeUndefined()
  const { WorkflowRequestError } = await import('../types/executionService')
  const error = new WorkflowRequestError({
    code: 'bad_input',
    message: 'Bad input',
    node_path: path,
  })
  await expect(
    canvasRunState.track(1, 'workflow', 'validate', async () => {
      throw error
    })
  ).rejects.toBe(error)
  expect(status(path)?.error).toEqual(error.diagnostic)
})
