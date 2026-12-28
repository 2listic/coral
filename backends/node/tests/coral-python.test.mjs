import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const binary = process.env.CORAL_PYTHON_BINARY
test(
  'discover the installed Python math registry and delegate a named result',
  {
    skip:
      !binary &&
      'Set CORAL_PYTHON_BINARY to the coral-python CLI with math installed',
  },
  (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'coral-math-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const examples = resolve(import.meta.dirname, '../../python/examples')
    const config = join(dir, 'config.json')
    const profile = JSON.parse(
      readFileSync(join(examples, 'coral-python.config.json'), 'utf8'),
      (_, value) =>
        typeof value === 'string'
          ? value
              .replace('/tmp/coral-python-demo', () => dir)
              .replace('/opt/coral-python/.venv/bin/coral', () =>
                resolve(binary)
              )
          : value
    )
    writeFileSync(config, JSON.stringify(profile))
    const result = JSON.parse(
      execFileSync(
        process.execPath,
        [
          resolve(import.meta.dirname, '../src/main.mjs'),
          '--configuration',
          config,
          'run',
          join(examples, 'coral-python.network.json'),
        ],
        {
          cwd: dir,
          encoding: 'utf8',
          env: { ...process.env, XDG_STATE_HOME: join(dir, 'state') },
        }
      )
    )
    assert.equal(result.state, 'succeeded')
    assert.equal(result.nodes['0_1'].state, 'succeeded')
    assert.match(
      readFileSync(join(dir, 'records', result.run_id, '0/run.log'), 'utf8'),
      /\b42\b/
    )
  }
)
