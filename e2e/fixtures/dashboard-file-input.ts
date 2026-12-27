import { _electron as electron, expect, type TestInfo } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { readFile } from 'node:fs/promises'

export async function thermalDashboard(info: TestInfo, python = 'python3') {
  const base = info.outputPath('thermal')
  const inputs = join(base, 'inputs')
  const interpreter = execFileSync(
    python,
    ['-c', 'import sys; print(sys.executable)'],
    { encoding: 'utf8' }
  ).trim()
  execFileSync(
    interpreter,
    [resolve('backends/python/examples/thermal-dashboard/prepare.py'), base],
    { stdio: 'inherit' }
  )
  const file = join(base, 'dashboard.json')
  const original = await readFile(file, 'utf8')
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      DEALIIX_E2E_BACKGROUND: '1',
      CORAL_CONFIGURATION: join(base, 'backend.config.json'),
      CORAL_BACKEND_COMMAND: JSON.stringify([
        interpreter,
        resolve('backends/python/src/orchestrator'),
      ]),
      ELECTRON_USERDATA: info.outputPath('userdata'),
    },
  })
  try {
    const page = await app.firstWindow()
    const choose = (path: string) =>
      app.evaluate(({ dialog }, p) => {
        dialog.showOpenDialog = async () => ({
          canceled: !p,
          filePaths: p ? [p] : [],
        })
      }, path)
    await expect(page.getByTestId('sidebar-node').first()).toBeVisible({
      timeout: 15000,
    })
    await page.getByTestId('import-graph-input').setInputFiles(file)
    await expect(page.getByText('New graph was loaded').last()).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    const dashboard = page.getByRole('dialog', {
      name: 'dashboard.json',
      exact: true,
    })
    const status = dashboard
      .getByRole('status')
      .filter({ hasText: 'nodes finished' })
    const start = dashboard.getByRole('button', {
      name: 'Start run',
      exact: true,
    })
    await choose('')
    await start.click()
    await expect(
      dashboard.getByText('No run submitted from this dashboard.')
    ).toBeVisible()
    const limit = dashboard.getByRole('slider', {
      name: 'Temperature rise (K)',
    })
    const area = dashboard.getByRole('slider', { name: 'Minimum area (mm²)' })
    const contours = dashboard.getByRole('checkbox', {
      name: 'Show threshold contours',
    })
    await expect(limit).toHaveValue('8')
    await expect(area).toHaveValue('6')
    await expect(contours).toBeChecked()
    let last = '',
      profile = '',
      initialImage = ''
    async function runScan(
      sample: 'board-a' | 'board-b',
      threshold: number,
      minimum: number,
      lines: boolean,
      areas: number[]
    ) {
      if (!last || sample === 'board-b') {
        await choose(join(inputs, sample + '.csv'))
        if (last)
          await dashboard
            .getByRole('button', { name: 'Replace file', exact: true })
            .click()
      }
      for (const [slider, target, min] of [
        [limit, threshold, 3],
        [area, minimum, 1],
      ] as const) {
        await slider.press('Home')
        for (let i = min; i < target; i++) await slider.press('ArrowRight')
        await expect(slider).toHaveValue(String(target))
      }
      if ((await contours.isChecked()) !== lines) await contours.press('Space')
      await start.click()
      if (last) await expect(status.locator('code')).not.toHaveText(last)
      await expect(status).toContainText('succeeded', { timeout: 30000 })
      last = (await status.locator('code').textContent())!
      await expect(
        dashboard.getByRole('img', { name: 'profile.csv', exact: true })
      ).toBeVisible()
      await expect(
        dashboard.getByRole('img', { name: 'map.png', exact: true })
      ).toBeVisible()
      const run = join(base, 'runs', last)
      const zones = await readFile(join(run, '5', 'zones.csv'), 'utf8')
      expect(
        zones
          .trim()
          .split('\n')
          .slice(1)
          .map((x) => Number(x.split(',')[1]))
      ).toEqual(areas)
      const csv = await readFile(join(run, '3', 'profile.csv'), 'utf8')
      const png = (await readFile(join(run, '7', 'map.png'))).toString('base64')
      if (!profile) {
        profile = csv
        initialImage = png
      } else expect(png === initialImage).toBe(false)
      expect(csv === profile).toBe(sample === 'board-a')
      await expect
        .poll(() =>
          dashboard
            .locator('img[alt="map.png"]')
            .evaluate((img: HTMLImageElement) => img.naturalWidth)
        )
        .toBeGreaterThan(0)
      expect(await readFile(file, 'utf8')).toBe(original)
    }
    return { app, page, start, dashboard, runScan }
  } catch (error) {
    await app.close()
    throw error
  }
}
