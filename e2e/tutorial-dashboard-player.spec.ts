import { expect, test, type Page } from '@playwright/test'
import { preview, type PreviewServer } from 'vite'
import { waitForToasts } from './helpers'
import { tutorial } from './tutorials/capture'
import { manualSnapshot } from './tutorials/manual-snapshot'

// Exercise the browser build produced alongside the desktop app. The desktop
// suite does not install Chromium, but both documentation workflows do.
test.skip(
  !process.env.CORAL_MANUAL_CAPTURE && !process.env.CORAL_TUTORIAL_DIR,
  'The documentation jobs supply Chromium for the browser demo.'
)
test.use({
  viewport: { width: 1280, height: 800 },
  launchOptions: { executablePath: process.env.CORAL_CHROMIUM },
  colorScheme: 'light',
})
let server: PreviewServer
test.beforeAll(async () => {
  server = await preview({
    configFile: false,
    preview: { host: '127.0.0.1', port: 0 },
  })
})
test.afterAll(async () => {
  await server?.close()
})

async function analysis(page: Page) {
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  const view = (name: string) =>
    page
      .getByRole('navigation', { name: 'Editor views' })
      .last()
      .getByRole('button', { name, exact: true })
  const address = server.httpServer.address()
  if (!address || typeof address === 'string')
    throw Error('Missing local preview')
  await page.goto('http://127.0.0.1:' + address.port)
  await expect(page.locator('.svelte-flow__node')).toHaveCount(6)
  await view('Dashboard').click()
  await expect(page.getByText('Sample analysis', { exact: true })).toBeVisible()
  await button('Start run').click()
  const map = page.getByRole('img', { name: 'map.png' })
  await expect(map).toBeVisible({ timeout: 15000 })
  await expect(
    page.getByLabel('Dashboard grid').getByText('succeeded', { exact: true })
  ).toBeVisible()
  const settings = page.locator('#frontend-settings-modal')
  const field = (name: string) => settings.getByLabel(name, { exact: true })
  const edit = async (
    clip: ReturnType<typeof tutorial>,
    changes: Record<string, string>
  ) => {
    const graph = view('Graph editor')
    await clip.step(
      page,
      'Return to Graph editor. The completed run stays available.',
      { target: graph }
    )
    await graph.click()
    const menu = page.getByTitle('Settings', { exact: true })
    await clip.step(page, 'Open Settings.', { target: menu, seconds: 1.3 })
    await menu.click()
    await clip.step(page, 'Choose Frontend Settings.', {
      target: button('Frontend Settings'),
    })
    await button('Frontend Settings').click()
    await field('Number format').evaluate((el) =>
      el.closest('details')?.scrollIntoView({ block: 'center' })
    )
    for (const [name, value] of Object.entries(changes)) {
      const input = field(name)
      await clip.step(
        page,
        'Set ' + name + ' to ' + value + (name === 'Font scale' ? '%.' : '.'),
        { target: input }
      )
      if (name === 'Font scale') await input.fill(value)
      else await input.selectOption(value)
      await expect(input).toHaveValue(value)
    }
    const save = settings.getByRole('button', { name: 'Save', exact: true })
    await clip.step(page, 'Save the preferences for this device.', {
      target: save,
    })
    await save.click()
    await expect(settings).toBeHidden()
    const dashboard = view('Dashboard')
    await clip.step(page, 'Open Dashboard to see the same results.', {
      target: dashboard,
    })
    await dashboard.click()
    await waitForToasts(page)
    if (changes['Layout adaptation'] !== 'Single column')
      await expect(map).toBeVisible({ timeout: 10000 })
    await page.mouse.move(8, 8)
  }
  return { edit, field, map }
}

test('choose a dashboard style for Sample analysis', async ({ page }) => {
  const clip = tutorial('dashboard-style')
  const { edit } = await analysis(page)
  await clip.step(page, 'Scientific shows the plot and map side by side.')
  await edit(clip, { 'Dashboard style': 'Presentation' })
  await expect(page.locator('.dashboard-view')).toHaveAttribute(
    'data-style',
    'Presentation'
  )
  await manualSnapshot(page, 'player-presentation')
  await clip.step(
    page,
    'Presentation enlarges the headings, values and axes.',
    { seconds: 3 }
  )
  await clip.finish()
})

test('change Sample analysis numbers and curves', async ({ page }) => {
  const clip = tutorial('dashboard-numbers')
  const { edit } = await analysis(page)
  const value = page.getByLabel('Filtered mean', { exact: true })
  await expect(value).toHaveText('0.708333')
  await clip.step(
    page,
    'Inspect the filtered mean and the two temperature curves.'
  )
  await edit(clip, {
    'Plot color palette': 'High contrast',
    'Number format': 'Engineering',
  })
  await expect(value).toHaveText('708.333e-3')
  await expect(value).toHaveAttribute('title', '0.708333')
  await manualSnapshot(page, 'player-numbers')
  await clip.step(
    page,
    'The exponent changes in steps of three. The run is unchanged.',
    { target: value, seconds: 3 }
  )
  await clip.finish()
})

test('inspect Sample analysis at different sizes', async ({ page }) => {
  const clip = tutorial('dashboard-focus')
  const { edit } = await analysis(page)
  const plot = page.locator('[data-panel="profile"]')
  const header = plot.getByRole('heading')
  await clip.step(page, 'Double-click a panel heading to inspect a result.', {
    target: header,
  })
  await header.dblclick()
  await expect(page.locator('[data-panel]:visible')).toHaveCount(1)
  await manualSnapshot(page, 'player-focus')
  await clip.step(page, 'Press Escape to restore the complete dashboard.', {
    seconds: 3,
  })
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-panel]:visible')).toHaveCount(4)
  await edit(clip, {
    'Dashboard style': 'Compact',
    'Font scale': '110',
    'Run details': 'Expanded',
  })
  await expect(page.locator('.dashboard-view [role=status] code')).toBeVisible()
  await manualSnapshot(page, 'player-details')
  await clip.step(
    page,
    'Compact saves space. Run details include the identifier.',
    { seconds: 3 }
  )
  await clip.finish()
})

test('adapt Sample analysis to a narrow window', async ({ page }) => {
  const clip = tutorial('dashboard-layout')
  const { edit, field, map } = await analysis(page)
  await clip.step(page, 'Automatic keeps the saved grid while the figures fit.')
  await edit(clip, { 'Layout adaptation': 'Single column' })
  const canvas = page.locator('.dashboard-canvas')
  await expect(page.locator('.grid-stack')).toHaveClass(/stacked/)
  await manualSnapshot(page, 'player-column')
  await clip.step(page, 'Read the panels in the order chosen by the author.')
  await page.mouse.move(400, 370)
  await page.mouse.wheel(0, 640)
  await expect(map).toBeVisible()
  await clip.step(
    page,
    'Scroll the results. The dashboard path stays in place.'
  )
  await page.mouse.wheel(0, 700)
  await expect(map).toBeInViewport()
  await clip.step(page, 'The complete map has its own row.')
  await clip.finish()
  if (process.env.CORAL_MANUAL_CAPTURE) {
    await edit(clip, { 'Layout adaptation': 'Automatic', Theme: 'dark' })
    await manualSnapshot(page, 'player-dark')
    await page.setViewportSize({ width: 800, height: 600 })
    await edit(clip, { 'Dashboard style': 'Compact' })
    await expect(canvas.locator('.stacked')).toHaveCount(0)
    await manualSnapshot(page, 'player-compact')
    await page.setViewportSize({ width: 1280, height: 800 })
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .last()
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await page.getByTitle('Settings', { exact: true }).click()
    await page.getByRole('button', { name: 'Frontend Settings' }).click()
    const card = field('Number format').locator('xpath=ancestor::details[1]')
    await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await manualSnapshot(page, 'player-settings', card)
  }
})
