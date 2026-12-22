import { tutorial } from './tutorials/capture'
import { _electron as electron, chromium, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

test('the Run menu uses the root backend operations and their diagnostics', async ({}, info) => {
  const runClip = tutorial('run-workflow')
  const viewerClip = tutorial('open-vtk')
  const helper = info.outputPath('backend.cjs')
  const profile = info.outputPath('backend.config.json')
  const preset = info.outputPath('preset.json')
  const visualizer =
    viewerClip.enabled && process.env.DEALIIX_TUTORIAL_VISUALIZER_URL
      ? new URL(process.env.DEALIIX_TUTORIAL_VISUALIZER_URL).origin
      : 'http://127.0.0.1:8008'
  const vtkPath = viewerClip.enabled
    ? process.env.DEALIIX_TUTORIAL_VTK_FILE || 'run/dataset.vtu'
    : 'run/dataset.vtu'
  await mkdir(dirname(profile), { recursive: true })
  await writeFile(profile, '{}')
  await writeFile(
    preset,
    JSON.stringify({ settings: { urlVisualizer: visualizer } })
  )
  await writeFile(
    helper,
    `
    const fs = require('node:fs')
    const request = JSON.parse(fs.readFileSync(0, 'utf8'))
    const { version, operation } = request
    if (process.argv.slice(2).join(' ') !== 'exchange') throw Error('Expected exchange without a configuration option')
    const profilePath = process.env.TEST_RUN_STATE
    const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'))
    const configuration_digest = ''
    const registry_digest = 'sha256:' + '2'.repeat(64)
    const source = 'run-' + '3'.repeat(32)
    const replay = 'run-' + '4'.repeat(32)
    const status = (run_id, state, extra = {}) => ({ run_id, revision: state === 'cancelled' ? 4 : 1 + (extra.scheduling?.revision ?? 0), state, nodes: {}, ...extra })
    let result
    let error
    switch (operation) {
      case 'describe':
        result = { __backend: { id: 'independent', version: 'test', configuration_digest, registry_digest,
          operations: profile.operations ?? ['describe', 'validate', 'submit', 'outputs', 'status', 'replay', 'cancel', 'pause', 'resume'] } }
        break
      case 'validate':
      case 'submit':
        if (request.network.registry !== 'independent' || request.configuration_digest !== configuration_digest || request.registry_digest !== registry_digest)
          throw Error('Expected the root workflow and both revisions')
        if (operation === 'submit') result = status(source, 'succeeded')
        else if (profile.reject) error = { code: 'invalid_network', message: 'Rejected by backend' }
        else result = { valid: true }
        break
      case 'outputs':
        if (request.run_id !== source) throw Error('Expected the latest run')
        result = { run_id: source, outputs: { '0': [
          { name: 'results/flow.vtu', media_type: 'application/vnd.vtk', view_path: ${JSON.stringify(vtkPath)} },
          { name: 'result.pvsm', media_type: 'application/vnd.paraview.state+xml', view_path: 'run/scene.pvsm' },
        ] } }
        break
      case 'replay':
        if (request.run_id !== source) throw Error('Expected the successful source run')
        result = status(replay, 'running', { source_run_id: source, scheduling: { revision: 0, state: 'active' } })
        break
      case 'pause':
      case 'resume':
        if (request.run_id !== replay) throw Error('Expected the same replayed run')
        profile.scheduling = operation === 'pause'
          ? { revision: 1, state: 'paused' }
          : { revision: 2, state: 'active' }
        fs.writeFileSync(profilePath, JSON.stringify(profile))
        result = status(replay, 'running', { scheduling: profile.scheduling })
        break
      case 'cancel':
        if (request.run_id !== replay) throw Error('Expected the replayed run')
        profile.cancelled = true
        fs.writeFileSync(profilePath, JSON.stringify(profile))
        result = status(replay, 'cancelled')
        break
      case 'status':
        result = request.run_id === source ? status(source, 'succeeded') : status(replay,
          profile.cancelled ? 'cancelled' : 'running',
          profile.cancelled ? {} : { scheduling: profile.scheduling ?? { revision: 0, state: 'active' } })
        break
    }
    console.log(JSON.stringify(error ? { version, operation, error } : { version, operation, result }))
    `
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      DEALIIX_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
      DEALIIX_CONFIGURATION: profile + '.unused',
      TEST_RUN_STATE: profile,
      DEALIIX_SETTINGS_PRESET: preset,
    },
  })
  try {
    const page = await app.firstWindow()
    await runClip.pinNodesPanel(page)
    await page.getByTitle('Settings', { exact: true }).click()
    await expect(
      page.getByRole('button', { name: 'Backend Settings', exact: true })
    ).toHaveCount(0)
    await page.getByTitle('Settings', { exact: true }).click()
    await app.evaluate(
      ({ ipcMain }, { origin, vtkPath }) => {
        const expected = [vtkPath, 'run/scene.pvsm']
        ipcMain.removeHandler('open-external-url')
        ipcMain.handle('open-external-url', (_event, link: string) => {
          const url = new URL(link)
          const success =
            url.origin === origin &&
            url.pathname === '/api/open' &&
            url.searchParams.get('file') === expected.shift()
          return { success, error: success ? undefined : link }
        })
      },
      { origin: visualizer, vtkPath }
    )
    const run = page.getByTitle('Run', { exact: true })
    await run.click()
    const action = (name: string) =>
      page.getByRole('button', { name, exact: true })
    await expect(action('View latest outputs')).toBeDisabled()
    await expect(action('Replay latest run')).toBeDisabled()
    await expect(action('Cancel latest run')).toBeDisabled()
    await expect(action('Pause latest run')).toBeDisabled()
    await runClip.step(page, 'Choose Run → Validate graph.', {
      target: action('Validate graph'),
    })
    await action('Validate graph').click()
    await expect(
      page.getByText('Workflow is valid', { exact: true })
    ).toBeVisible()
    await runClip.step(page, 'Check that the workflow is valid.')
    await writeFile(profile, '{"reject":true}')
    await run.click()
    await action('Validate graph').click()
    await expect(
      page.getByText('invalid_network: Rejected by backend')
    ).toBeVisible()

    await run.click()
    await runClip.step(page, 'Open Run again and choose Run new job.', {
      target: action('Run new job'),
    })
    await action('Run new job').click()
    const succeeded = page.getByRole('cell', { name: 'succeeded' })
    await expect(succeeded).toBeVisible()
    await runClip.step(page, 'Follow the run in the table until it succeeds.', {
      target: succeeded,
    })
    await runClip.finish()
    await run.click()
    await viewerClip.step(
      page,
      'For a completed run, choose View latest outputs.',
      { target: action('View latest outputs') }
    )
    await action('View latest outputs').click()
    await expect(
      page.getByText('results/flow.vtu', { exact: false })
    ).toBeVisible()
    const opened = page.getByText('New window opened', { exact: true })
    await viewerClip.step(page, 'Choose Open VTK dataset next to the result.', {
      target: action('Open VTK dataset'),
    })
    await action('Open VTK dataset').click()
    await expect(opened).toHaveCount(1)
    if (
      viewerClip.enabled &&
      process.env.DEALIIX_TUTORIAL_VISUALIZER_URL &&
      process.env.DEALIIX_TUTORIAL_VTK_FILE
    ) {
      const url = new URL('/api/open', visualizer)
      url.searchParams.set('file', vtkPath)
      await viewerClip.pause()
      const browser = await chromium.launch()
      try {
        const view = await browser.newPage({
          viewport: { width: 1280, height: 772 },
        })
        await view.goto(url.toString(), { waitUntil: 'domcontentloaded' })
        await expect(
          view
            .getByRole('listbox')
            .getByText(vtkPath.split('/').at(-1)!, { exact: true })
            .first()
        ).toBeVisible({ timeout: 15_000 })
        // The pipeline is populated before the first image arrives from VTK.
        const renderedFrame = view.locator('canvas + img[src^="blob:"]')
        await expect(renderedFrame).toBeVisible()
        await renderedFrame.evaluate((image: HTMLImageElement) =>
          image.decode()
        )
        await view.getByRole('button', { name: /reset camera/i }).click()
        await viewerClip.step(
          view,
          'The dataset is available in the Coral Visualizer pipeline.',
          { seconds: 3 }
        )
        await viewerClip.pause()
      } finally {
        await browser.close()
      }
    } else {
      await viewerClip.step(
        page,
        'The platform hands the result to the configured viewer.'
      )
    }
    await viewerClip.finish()
    await action('Restore ParaView scene').click()
    await expect(opened).toHaveCount(2)
    await action('Close').click()
    await run.click()
    await action('Replay latest run').click()
    await expect(page.getByRole('cell', { name: 'running' })).toBeVisible()
    await run.click()
    await action('Pause latest run').click()
    await expect(
      page.getByRole('cell', { name: 'Paused', exact: true })
    ).toBeVisible()
    await run.click()
    await action('Resume latest run').click()
    await expect(
      page.getByRole('cell', { name: 'running', exact: true })
    ).toBeVisible()
    await run.click()
    await action('Cancel latest run').click()
    await action('Cancel run').click()
    await expect(page.getByRole('cell', { name: 'cancelled' })).toBeVisible()
  } finally {
    await app.close()
  }
})
