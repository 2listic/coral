import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('recovers a submit whose reply was lost before the desktop restarted', async ({}, info) => {
  const profile = info.outputPath('profile.json')
  const wrapper = info.outputPath('backend.cjs')
  const receipt = info.outputPath('accepted-key')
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
    const request = JSON.parse(fs.readFileSync(0,'utf8'))
    const run_id = 'run-' + 'e'.repeat(32)
    if (request.operation !== 'submit') {
      const result = require('node:child_process').spawnSync(process.execPath, [
        ${JSON.stringify(resolve('test_files/protocol-mock/backend.cjs'))}, ...process.argv.slice(2)
      ], {input: JSON.stringify(request)})
      process.stdout.write(result.stdout)
      process.exit(result.status)
    }
    const receipt = ${JSON.stringify(receipt)}
    if (!fs.existsSync(receipt)) {
      fs.writeFileSync(receipt, request.request_key)
      process.exit(1)
    }
    if (request.request_key !== fs.readFileSync(receipt, 'utf8')) throw Error('New key on retry')
    console.log(JSON.stringify({version: 1, operation:'submit', result:{run_id, revision:1, state:'succeeded', nodes:{}}}))
  `
  )
  const launch = () =>
    electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: info.outputPath('userdata'),
        DEALIIX_CONFIGURATION: profile,
        DEALIIX_BACKEND_COMMAND: JSON.stringify([process.execPath, wrapper]),
      },
    })
  for (const firstAttempt of [true, false]) {
    const app = await launch()
    try {
      const page = await app.firstWindow()
      await expect(page.getByTestId('sidebar-node').first()).toBeVisible()
      await page.getByTitle('Run', { exact: true }).click()
      await expect(
        page.getByRole('button', { name: 'Validate graph', exact: true })
      ).toBeVisible({ timeout: 15000 })
      await page
        .getByRole('button', { name: 'Run new job', exact: true })
        .click()
      if (firstAttempt) {
        await expect
          .poll(() => readFile(receipt, 'utf8').catch(() => ''))
          .toMatch(/^[a-f0-9-]{36}$/)
      } else {
        await expect(page.getByText('succeeded', { exact: true })).toBeVisible()
      }
    } finally {
      await app.close()
    }
  }
})
