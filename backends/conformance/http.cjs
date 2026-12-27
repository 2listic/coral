const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { join } = require('node:path')
const { createInterface } = require('node:readline')

// Run the same scenarios against the same fixture through a real loopback server.
function served(connect) {
  return async (t, profile) => {
    const adapter = await connect(t, profile)
    const server = spawn(
      process.env.PYTHON || 'python3',
      [
        join(__dirname, '../../tools/coral-serve/coral-serve'),
        '--port', '0', ...adapter.serve,
      ],
      { stdio: ['ignore', 'pipe', 'inherit'], env: adapter.env }
    )
    const lines = createInterface({ input: server.stdout })
    t.after(async () => {
      lines.close()
      if (server.exitCode === null && server.signalCode === null) {
        const closed = once(server, 'close')
        server.kill()
        await closed
      }
    })
    for await (const line of lines) {
      if (!line.startsWith('Open demo: ')) continue
      const page = new URL(line.slice('Open demo: '.length))
      const params = new URLSearchParams(page.hash.slice(1))
      const endpoint = 'http://127.0.0.1:' + params.get('coral-demo-port') + '/exchange'
      const exchange = async (request) => {
        const response = await fetch(endpoint, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
          headers: {
            Origin: page.origin,
            Authorization: 'Bearer ' + params.get('coral-demo-token'),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(request),
        })
        assert.equal(response.status, 200)
        return response.json()
      }
      const describe = { version: 1, operation: 'describe' }
      assert.deepEqual(await exchange(describe), await adapter.exchange(describe))
      return { ...adapter, exchange }
    }
    assert.fail('coral-serve exited before pairing')
  }
}
module.exports = { served }
