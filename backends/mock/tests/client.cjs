const assert = require('node:assert/strict')
const { subprocess } = require('../../conformance/subprocess.cjs')
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { leaf } = require('../src/definitions.cjs')
const {
  checkExchange,
  revision,
  validates,
  coveredSchemas,
  success,
} = require('../../conformance/client.cjs')

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const write = (path, value) => writeFileSync(path, JSON.stringify(value))
function fixture(t, { now } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'dealiix-wire-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const profile = join(directory, 'backend.config.json')
  write(profile, {
    backend: { id: 'mock' },
    configuration: {
      Greeting: leaf('hello'),
    },
  })
  const exchange = (request) => {
    const args = now
      ? [
          '-e',
          'require(process.argv[1]).exchange(process.argv[2], { now: () => Number(process.argv[3]) })',
          join(__dirname, '../src/exchange.cjs'),
          profile,
          String(now()),
        ]
      : [join(__dirname, '../src/backend.cjs'), '--configuration', profile, 'exchange']
    return subprocess(process.execPath, args)(request)
  }
  const send = (request) => checkExchange(request, exchange(request))
  const call = (operation, args) => send({ version: 1, operation, ...args })
  const result = (operation, args) => {
    const response = call(operation, args)
    assert.ok('result' in response, JSON.stringify(response))
    return response.result
  }
  const rejection = (operation, args, code) => {
    const response = call(operation, args)
    assert.equal(response.error?.code, code, JSON.stringify(response))
    return response.error
  }
  return { call, result, rejection, send, exchange, profile }
}

module.exports = {
  fixture,
  read,
  write,
  revision,
  validates,
  coveredSchemas,
  success,
}
