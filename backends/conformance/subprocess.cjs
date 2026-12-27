const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')

// Each request starts a fresh process. Only the backend's persisted state survives.
function subprocess(command, args, env = process.env) {
  return (request) => {
    const child = spawnSync(command, args, {
      input: JSON.stringify(request),
      encoding: 'utf8',
      timeout: 15000,
      maxBuffer: 8 * 1024 * 1024,
      env,
    })
    assert.ifError(child.error)
    assert.equal(child.status, 0, child.stderr)
    return JSON.parse(child.stdout)
  }
}
module.exports = { subprocess }
