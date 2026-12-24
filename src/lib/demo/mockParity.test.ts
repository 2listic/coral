import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import type { ExecutionRequest } from '../types/executionService'
import { browserMock } from './browserMock'
import { openWorkflow, saveWorkflow } from '../../../protocol/workflow.mjs'
import { canvasRegistry } from '../../../protocol/registry.mjs'

it('runs the same dashboard and serves identical files in Node and the browser', async () => {
  const home = mkdtempSync(join(tmpdir(), 'coral-demo-'))
  vi.useFakeTimers()
  try {
    const { exchange, example } = browserMock('sampling')
    const cli = (request: ExecutionRequest, time = 0) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          [
            '-e',
            "require('./test_files/protocol-mock/exchange.cjs').exchange(undefined, {demo:true,now:()=>Number(process.argv[1])})",
            String(time),
          ],
          {
            env: { ...process.env, XDG_CONFIG_HOME: home },
            timeout: 10000,
            input: JSON.stringify(request),
            encoding: 'utf8',
          }
        )
      )
    const describe = { version: 1, operation: 'describe' } as const
    const registry = await exchange(describe)
    expect(cli(describe)).toEqual(registry)
    if (!('result' in registry) || registry.operation !== 'describe')
      throw new Error('The demo registry is unavailable')
    const { configuration_digest, registry_digest } = registry.result.__backend
    const definitions = canvasRegistry(registry.result)
    const network = saveWorkflow(
      openWorkflow(example, definitions, true).network,
      definitions
    )
    const graph = {
      version: 1,
      configuration_digest,
      registry_digest,
      network,
    } as const
    const validate = { ...graph, operation: 'validate' } as const
    expect(await exchange(validate)).toEqual(cli(validate))
    const submit = {
      ...graph,
      operation: 'submit',
      request_key: 'sample-1',
    } as const
    const node = cli(submit)
    expect(node.error).toBeUndefined()
    const browser = await exchange(submit)
    if (!('result' in browser) || browser.operation !== 'submit')
      throw new Error(JSON.stringify(browser))
    const run_id = browser.result.run_id
    const query = { version: 1, run_id } as const
    const nodeQuery = { version: 1, run_id: node.result.run_id } as const
    for (const time of [0, 600, 1200, 3000, 6000]) {
      vi.advanceTimersByTime(time - performance.now())
      const status = cli({ ...nodeQuery, operation: 'status' }, time)
      expect(status.error).toBeUndefined()
      status.result.run_id = run_id
      expect(await exchange({ ...query, operation: 'status' })).toEqual(status)
    }
    const outputs = cli({ ...nodeQuery, operation: 'outputs' }, 6000)
    outputs.result.run_id = run_id
    expect(await exchange({ ...query, operation: 'outputs' })).toEqual(outputs)
    for (const name of ['profile.csv', 'map.png']) {
      const file = {
        operation: 'artifact' as const,
        node_path: ['5'],
        offset: 0,
        name,
      }
      const result = cli({ ...nodeQuery, ...file }, 6000)
      expect(result.result.data.length).toBeGreaterThan(0)
      expect(await exchange({ ...query, ...file })).toEqual(result)
    }
  } finally {
    vi.useRealTimers()
    rmSync(home, { recursive: true, force: true })
  }
}, 30000)
