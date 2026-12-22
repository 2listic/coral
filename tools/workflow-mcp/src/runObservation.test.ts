import { describe, expect, it } from 'vitest'
import { filterRunNodes } from './runObservation.ts'

describe('run observations', () => {
  it('keeps the original node status and dependency information', () => {
    const node = {
      node_path: ['group', 'stage'],
      state: 'succeeded',
      waiting_for: ['upstream'],
      reused: true,
      outcome: 'succeeded',
      output_value: 11,
      port_values: { count: 11 },
    }
    const result = {
      run_id: 'run',
      revision: 3,
      state: 'running',
      nodes: {
        stage: node,
        'other-stage': { node_path: ['other', 'stage'], state: 'running' },
        legacy: { state: 'queued' },
      },
    }
    expect(filterRunNodes('status', result, ['group'])).toEqual({
      ...result,
      nodes: { stage: node },
    })
    expect(filterRunNodes('status', result, ['legacy']).nodes).toEqual({
      legacy: result.nodes.legacy,
    })
  })

  it('keeps the backend continuation when a log page has no matching nodes', () => {
    const result = {
      run_id: 'run',
      logs: { a: 'first', b: 'second' },
      node_paths: { a: ['group', 'a'], b: ['group', 'b'] },
      next_cursor: '2.0',
    }
    expect(filterRunNodes('logs', result, ['group', 'a'])).toEqual({
      ...result,
      logs: { a: 'first' },
      node_paths: { a: ['group', 'a'] },
    })
    expect(filterRunNodes('logs', result, ['elsewhere'])).toEqual({
      ...result,
      logs: {},
      node_paths: {},
    })
  })

  it('filters output references with no path metadata by node ID', () => {
    expect(
      filterRunNodes(
        'outputs',
        {
          run_id: 'run',
          outputs: { a: [{ name: 'report.csv' }], b: [] },
        },
        ['a']
      )
    ).toEqual({ run_id: 'run', outputs: { a: [{ name: 'report.csv' }] } })
  })
})
