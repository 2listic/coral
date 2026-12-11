import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

test('pulses the CORAL logo while opening, validating and running a workflow', async ({}, info) => {
  const graph = info.outputPath('graph.json')
  const profile = info.outputPath('backend.json')
  const helper = info.outputPath('backend.cjs')
  const gate = info.outputPath('continue-import')
  const validation = info.outputPath('validation')
  const finishRun = info.outputPath('finish-run')
  await mkdir(dirname(profile), { recursive: true })
  await writeFile(profile, '{}')
  await writeFile(
    graph,
    JSON.stringify({
      backend: { id: 'loading-test' },
      workflow: {
        nodes: {
          0: { type: 'int', name: 'Verified input', value: '1' },
          1: { type: 'fixture::Stage', name: 'Stage to run' },
        },
        edges: {},
      },
    })
  )
  await writeFile(
    helper,
    `
    const fs = require('node:fs')
    const { version, operation, document, run_id = 'run-' + require('node:crypto').randomUUID().replaceAll('-', '') } = JSON.parse(fs.readFileSync(0, 'utf8'))
    const digest = 'sha256:' + 'a'.repeat(64)
    const reply = (result) => console.log(JSON.stringify({ version, operation, result }))
    const fail = (message) => console.log(JSON.stringify({ version, operation, error: { code: 'invalid_network', message } }))
    const verified = { qualified_id: '0', state: 'succeeded' }
    if (operation === 'describe') {
      reply({ __backend: { id: 'loading-test', version: 'test', operations: ['describe', 'migrate', 'validate', 'submit', 'status'],
        registry_digest: digest, configuration_digest: '' },
        int: { type: 'int', node_type: 'elementary_constructor', class_name: 'Loading fixture',
          value: '0', inputs: {}, outputs: { self: { name: 'self', type: 'int' } } },
        'fixture::Stage': { type: 'fixture::Stage', node_type: 'void_function',
          inputs: {}, outputs: {} },
      })
    } else if (operation === 'validate') {
      const wait = setInterval(() => {
        if (!fs.existsSync(${JSON.stringify(validation)})) return
        const outcome = fs.readFileSync(${JSON.stringify(validation)}, 'utf8')
        if (!outcome) return
        clearInterval(wait)
        if (outcome === 'valid')
          reply({ valid: true, nodes: { 0: verified } })
        else fail('Validation failed')
      }, 25)
    } else if (operation === 'submit') {
      reply({ run_id, revision: 1, state: 'queued', nodes: {} })
    } else if (operation === 'status') {
      const outcome = fs.existsSync(${JSON.stringify(finishRun)})
        ? fs.readFileSync(${JSON.stringify(finishRun)}, 'utf8') || 'running'
        : 'running'
      if (outcome === 'unavailable') fail('Run status unavailable')
      else reply({ run_id, revision: outcome === 'running' ? 2 : 3, state: outcome, nodes: {
        0: verified, 1: { qualified_id: '1', state: outcome },
      } })
    } else if (document.invalid) {
      fail('Invalid fixture')
    } else {
      const wait = setInterval(() => {
        if (!fs.existsSync(${JSON.stringify(gate)})) return
        clearInterval(wait)
        reply({ network: document, changes: [] })
      }, 25)
    }
  `
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      ELECTRON_USERDATA: info.outputPath('userdata'),
      E2E_TEST: '1',
      DEALIIX_CONFIGURATION: profile,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
    },
  })
  try {
    const page = await app.firstWindow()
    const canvas = page.getByTestId('flow-canvas')
    const status = page.getByRole('status', { name: 'Loading network' })
    await expect(
      page.locator('[data-class-name="Loading fixture"]')
    ).toBeAttached()
    await app.evaluate(({ dialog }, path) => {
      let canceled = true
      dialog.showOpenDialog = async () => {
        if (canceled) {
          canceled = false
          return { canceled: true, filePaths: [] }
        }
        return { canceled: false, filePaths: [path] }
      }
    }, graph)

    const open = async () => {
      await page.getByTitle('Import / Export', { exact: true }).click()
      await page
        .getByRole('button', { name: 'Import Graph', exact: true })
        .click()
    }
    await open()
    await expect(status).toHaveCount(0)
    await open()
    const logo = status.locator('img')
    await expect(logo).toBeVisible()
    await expect(logo).toHaveAttribute('src', /coral-orange/)
    await expect(logo).toHaveCSS('animation-name', /coral-pulse/)
    const bounds = await canvas.boundingBox()
    const indicator = await logo.boundingBox()
    expect(bounds).not.toBeNull()
    expect(indicator).not.toBeNull()
    if (!bounds || !indicator) throw new Error('Missing canvas or logo bounds')
    expect(
      Math.abs(indicator.x + indicator.width / 2 - bounds.x - bounds.width / 2)
    ).toBeLessThan(2)
    expect(
      Math.abs(
        indicator.y + indicator.height / 2 - bounds.y - bounds.height / 2
      )
    ).toBeLessThan(2)

    await writeFile(gate, '')
    await expect(status).toHaveCount(0)
    await expect(
      page.getByText('New graph was loaded', { exact: true })
    ).toBeVisible()

    const runAction = async (name: string) => {
      await page.getByTitle('Run', { exact: true }).click()
      await page.getByRole('button', { name, exact: true }).click()
    }
    const validating = page.getByRole('status', { name: 'Validating workflow' })
    const verifiedInput = page.getByRole('group', {
      name: 'Verified input',
      exact: true,
    })
    const stage = page.getByRole('group', { name: 'Stage to run', exact: true })
    await runAction('Validate graph')
    await expect(validating.locator('img')).toHaveCSS(
      'animation-name',
      /coral-pulse/
    )
    await writeFile(validation, 'valid')
    await expect(validating).toHaveCount(0)
    await expect(
      page.getByText('Workflow is valid', { exact: true })
    ).toBeVisible()
    await expect(verifiedInput).toHaveCSS(
      'background-color',
      'rgb(216, 243, 220)'
    )
    await expect(stage).not.toHaveAttribute('data-run-state')

    await runAction('Run new job')
    const running = page.getByRole('status', { name: 'Running workflow' })
    await expect(running.locator('img')).toBeVisible()
    await writeFile(finishRun, 'succeeded')
    await expect(running).toHaveCount(0)
    await expect(stage).toHaveAttribute('data-run-state', 'succeeded')

    await runAction('Validate graph')
    await expect(stage).not.toHaveAttribute('data-run-state')
    await expect(verifiedInput).toHaveAttribute('data-run-state', 'succeeded')

    await unlink(finishRun)
    await runAction('Run new job')
    await expect(running).toBeVisible()
    await writeFile(finishRun, 'unavailable')
    await expect(running).toHaveCount(0)
    await expect(
      page.getByText('invalid_network: Run status unavailable')
    ).toBeVisible()

    await unlink(validation)
    await runAction('Validate graph')
    await expect(validating).toBeVisible()
    await writeFile(validation, 'invalid')
    await expect(
      page.getByText('invalid_network: Validation failed')
    ).toBeVisible()
    await expect(validating).toHaveCount(0)

    await writeFile(graph, '{"invalid":true}')
    await open()
    await expect(
      page.getByText('invalid_network: Invalid fixture')
    ).toBeVisible()
    await expect(status).toHaveCount(0)
  } finally {
    await writeFile(gate, '')
    await writeFile(validation, 'invalid')
    await writeFile(finishRun, 'succeeded')
    await app.close()
  }
})
