import { test, expect } from '@playwright/test'
import { launchRun, runScene } from './fixtures/run-scene'
import { readFile, writeFile } from 'node:fs/promises'
import { connectHandles } from './helpers'

test('workflow actions use the root backend operations and their diagnostics', async ({}, info) => {
  const { app, profile } = await launchRun(info)
  try {
    const page = await app.firstWindow()
    const {
      checkExternalLinks,
      latestRun,
      action,
      canvas,
      nodes,
      output,
      pane,
    } = await runScene(app, page)
    await checkExternalLinks(['run/dataset.vtu', 'run/scene.pvsm'])
    await connectHandles(page, output, pane)
    const choice = page.getByRole('combobox', { name: 'Node type' })
    await expect(choice).toBeVisible()
    await choice.selectOption({ label: 'Solve flow (mesh)' })
    await action('Create').click()
    await expect(nodes).toHaveCount(2)
    await expect(canvas.locator('.svelte-flow__edge')).toHaveCount(1)
    await page.getByTitle('Layout', { exact: true }).click()
    await action('Horizontal').click()
    const layout = page.getByText('Horizontal graph layout updated')
    await expect(layout).toBeVisible()

    await latestRun.click()
    await expect(action('View latest outputs')).toBeDisabled()
    await expect(action('Export replay script')).toBeDisabled()
    await expect(action('Replay latest run')).toBeDisabled()
    await expect(action('Cancel latest run')).toBeDisabled()
    await expect(action('Pause latest run')).toBeDisabled()
    await action('Validate').click()
    const valid = page.getByText('Workflow is valid', { exact: true })
    await expect(valid).toBeVisible()

    await action('Run').click()
    const succeeded = page.getByRole('cell', { name: 'succeeded' })
    await expect(succeeded).toBeVisible()
    await expect(nodes.locator('[data-run-state="succeeded"]')).toHaveCount(2)
    await latestRun.click()
    await action('View latest outputs').click()
    await expect(
      page.getByText('results/flow.vtu', { exact: false })
    ).toBeVisible()
    const opened = page.getByText('New window opened', { exact: true })
    await action('Open VTK dataset').click()
    await expect(opened).toHaveCount(1, { timeout: 15_000 })
    await action('Restore ParaView scene').click()
    await expect(opened).toHaveCount(2)
    await action('Close').click()

    await writeFile(profile, '{"reject":true}')
    await action('Validate').click()
    await expect(
      page.getByText('invalid_network: Rejected by backend')
    ).toBeVisible()
    await writeFile(profile, '{}')

    await latestRun.click()
    const destination = info.outputPath('replay.sh')
    await app.evaluate(({ session }, path) => {
      session.defaultSession.once('will-download', (_, item) => {
        item.setSavePath(path)
      })
    }, destination)
    await action('Export replay script').click()
    await expect
      .poll(() => readFile(destination, 'utf8').catch(() => ''))
      .toBe('echo recorded')
    await latestRun.click()
    await action('Replay latest run').click()
    await expect(page.getByRole('cell', { name: 'running' })).toBeVisible()
    await latestRun.click()
    await action('Pause latest run').click()
    await expect(
      page.getByRole('cell', { name: 'Paused', exact: true })
    ).toBeVisible()
    await latestRun.click()
    await action('Resume latest run').click()
    await expect(
      page.getByRole('cell', { name: 'running', exact: true })
    ).toBeVisible()
    await latestRun.click()
    await action('Cancel latest run').click()
    await action('Cancel run').click()
    await expect(page.getByRole('cell', { name: 'cancelled' })).toBeVisible()
  } finally {
    await app.close()
  }
})
