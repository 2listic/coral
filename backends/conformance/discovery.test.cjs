const assert = require('node:assert/strict')
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { test } = require('node:test')
const { subprocess } = require('./subprocess.cjs')
const { checkExchange, validates } = require('./client.cjs')

for (const [id, command, script] of [
  ['mock', process.execPath, join(__dirname, '../mock/src/backend.cjs')],
  ['orchestrator', ...require('./orchestrator-command.cjs')],
]) {
  test(
    id + ' / initial discovery, configuration file and isolated overrides',
    (t) => {
      const home = mkdtempSync(join(tmpdir(), 'coral-discovery-'))
      t.after(() => rmSync(home, { recursive: true, force: true }))
      const launch = (...flags) =>
        subprocess(command, [script, ...flags, 'exchange'], {
          ...process.env,
          HOME: home,
          XDG_CONFIG_HOME: home,
          XDG_STATE_HOME: home,
        })
      const request = { operation: 'describe', version: 1 }
      const initial = launch()
      const discover = (exchange) =>
        checkExchange(request, exchange(request)).result.__backend
      const base = discover(initial)
      assert.equal(base.id, id)
      assert.equal(base.configuration_file, true)
      const file = join(home, 'selected.json')
      const profile = {
        backend: { id },
        configuration: structuredClone(base.configuration),
      }
      if (id === 'mock') profile.configuration.Greeting.value = 'changed'
      else
        profile.configuration.General.runs_directory.value = join(
          home,
          'selected-runs'
        )
      validates('backend-settings', profile)
      writeFileSync(file, JSON.stringify(profile))
      const selected = launch('--configuration', file)
      const header = discover(selected)
      assert.equal(header.id, id)
      assert.equal(header.configuration_file, true)
      assert.notEqual(header.configuration_digest, base.configuration_digest)
      if (header.workflow_configuration) {
        const envelope = {
          request,
          backend_profile: {
            backend: { id },
            configuration: base.configuration,
          },
        }
        validates('execution-service', envelope)
        const reply = checkExchange(request, selected(envelope))
        assert.equal(
          reply.result.__backend.configuration_digest,
          base.configuration_digest
        )
        assert.equal(
          discover(selected).configuration_digest,
          header.configuration_digest
        )
      }
      assert.equal(
        discover(initial).configuration_digest,
        base.configuration_digest
      )
      for (const invalid of [
        { ...request, version: 2 },
        { ...request, extra: 1 },
      ]) {
        const diagnostic = checkExchange(invalid, selected(invalid))
        assert.ok(diagnostic.error?.message)
        assert.notEqual(diagnostic.error.code, 'internal_error')
      }
    }
  )
}

test('dashboard preview / discovery matches the saved workflow', (t) => {
  const runs = mkdtempSync(join(tmpdir(), 'coral-preview-'))
  t.after(() => rmSync(runs, { recursive: true, force: true }))
  const exchange = subprocess(process.execPath, [
    join(__dirname, '../../test_files/dashboard-preview/backend.cjs'),
    runs,
    'exchange',
  ])
  const request = { operation: 'describe', version: 1 }
  const registry = checkExchange(request, exchange(request)).result
  const saved = require('../../examples/workflows/dashboard-preview.json')
  assert.equal(registry.__backend.id, saved.registry)
  for (const [type, signature] of Object.entries(
    saved.registries[saved.registry]
  )) {
    const { inputs, outputs, dynamic_ports } = registry[type]
    assert.deepEqual({ inputs, outputs, dynamic_ports }, signature)
  }
})
