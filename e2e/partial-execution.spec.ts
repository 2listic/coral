import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('aborts locally and submits the accepted preflight offer', async ({}, info) => {
  const profile = info.outputPath('profile.json')
  const wrapper = info.outputPath('backend.cjs')
  const requests = info.outputPath('requests.txt')
  await mkdir(dirname(profile), { recursive: true })
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: {
        Greeting: {
          value: 'hello',
          default_value: 'hello',
          documentation: '',
          pattern: '[Anything]',
          pattern_description: '',
        },
      },
    })
  )
  await writeFile(
    wrapper,
    `
      const fs = require('node:fs')
      const { spawnSync } = require('node:child_process')
      const request = JSON.parse(fs.readFileSync(0, 'utf8'))
      const { operation, version, accept_partial } = request
      if (operation !== 'validate' && operation !== 'submit') {
        const backend = ${JSON.stringify(resolve('test_files/protocol-mock/backend.cjs'))}
        const passThrough = spawnSync(process.execPath, [backend, ...process.argv.slice(2)], {
          input: JSON.stringify(request),
          encoding: 'utf8',
        })
        if (passThrough.error) throw passThrough.error
        process.stdout.write(passThrough.stdout)
        process.stderr.write(passThrough.stderr)
        process.exit(passThrough.status ?? 1)
      }
      fs.appendFileSync(${JSON.stringify(requests)}, (accept_partial ?? operation) + '\\n')
      if (!accept_partial) {
        console.log(JSON.stringify({ version, operation, error: {
          code: 'partial_execution_available',
          message: 'Remote solver unavailable',
          partial: { unavailable: [['simulation', 'solver']], token: 'offer-1' },
        } }))
        process.exit(0)
      }
      if (accept_partial !== 'offer-1') throw Error('Wrong offer')
      console.log(JSON.stringify({ version, operation, result: {
        run_id: 'run-' + '1'.repeat(32), revision: 1, state: 'succeeded', nodes: {},
      } }))
    `
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      DEALIIX_CONFIGURATION: profile,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([process.execPath, wrapper]),
    },
  })
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('sidebar-node').first()).toBeVisible()
    for (const [action, choice] of [
      ['Validate graph', 'Abort'],
      ['Run new job', 'Proceed'],
    ]) {
      await page.getByTitle('Run', { exact: true }).click()
      await page.getByRole('button', { name: action, exact: true }).click()
      await expect(
        page.getByText('simulation / solver', { exact: false })
      ).toBeVisible()
      await page.getByRole('button', { name: choice, exact: true }).click()
    }
    await expect
      .poll(() => readFile(requests, 'utf8'))
      .toBe('validate\nsubmit\noffer-1\n')
  } finally {
    await app.close()
  }
})
