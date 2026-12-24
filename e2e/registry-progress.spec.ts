import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { simulateDragToCanvas } from './helpers'

test('verified nodes appear and can be dragged while registry discovery continues', async ({}, info) => {
  const helper = info.outputPath('backend.cjs')
  const ready = info.outputPath('ready')
  await mkdir(dirname(helper), { recursive: true })
  await writeFile(
    helper,
    `
    const fs = require('node:fs')
    const { version, operation } = JSON.parse(fs.readFileSync(0, 'utf8'))
    const backend = { id: 'gated' }
    const literal = (type) => ({
      type, node_type: 'elementary_constructor', inputs: {},
      outputs: { self: { name: 'self', type } }, value: '0',
    })
    const nodes = { int: literal('int') }
    if (process.env.CORAL_REGISTRY_PROGRESS === '1' && process.env.DEALIIX_REGISTRY_PROGRESS === '1') {
      const batch = { version, backend, completed: 0, total: 1, nodes }
      const line = 'dealiix-registry-progress ' + JSON.stringify(batch) + '\\n'
      process.stderr.write(line.slice(0, 28))
      process.stderr.write(line.slice(28))
    }
    const wait = setInterval(() => {
      if (!fs.existsSync(${JSON.stringify(ready)})) return
      clearInterval(wait)
      const digest = 'sha256:' + 'a'.repeat(64)
      console.log(JSON.stringify({ version, operation, result: {
        __backend: { ...backend, version: 'test', operations: ['describe'],
          configuration_digest: '', registry_digest: digest },
        ...nodes, double: literal('double'),
      }}))
    }, 25)
  `
  )
  const launch = () =>
    electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: info.outputPath('userdata'),
        CORAL_CONFIGURATION: '',
        CORAL_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
      },
    })
  let app = await launch()
  try {
    const page = await app.firstWindow()
    const sidebar = page.getByTestId('sidebar')
    const tiles = sidebar.getByTestId('sidebar-node')
    const activity = sidebar.getByRole('status', {
      name: 'Checking backend nodes',
    })
    await expect(tiles).toHaveCount(1)
    await expect(activity.locator('img')).toHaveClass(/pulse/)
    const canvas = page.getByTestId('flow-canvas')
    await simulateDragToCanvas(page, '[data-testid=sidebar-node]')
    await expect(canvas.locator('.svelte-flow__node')).toHaveCount(1)
    await writeFile(ready, '')
    await expect(tiles).toHaveCount(2)
    await expect(activity).toHaveCount(0)
    await expect(canvas.locator('.svelte-flow__node')).toHaveCount(1)

    await page.evaluate(async () => {
      const { configuration } = await window.electron.frontendSettings.get()
      const setting = configuration['Activity animation']
      if (!setting) throw new Error('Missing activity animation setting')
      await window.electron.frontendSettings.save({
        ...configuration,
        'Activity animation': { ...setting, value: 'spin' },
      })
    })
    await app.close()
    await unlink(ready)
    app = await launch()
    const reopened = await app.firstWindow()
    await expect(
      reopened
        .getByRole('status', { name: 'Checking backend nodes' })
        .locator('img')
    ).toHaveClass(/spin/)
  } finally {
    await writeFile(ready, '')
    await app.close()
  }
})
