import { _electron as electron, expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

test('keeps assistant actions and settings errors visible and opens links outside the editor', async ({}, info) => {
  const browserLog = info.outputPath('browser.log')
  const app = await electron.launch({
    args: [
      '-r',
      resolve('e2e/fixtures/assistant-ui.cjs'),
      process.cwd(),
      '--no-sandbox',
    ],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      E2E_BROWSER_LOG: browserLog,
    },
  })
  try {
    const page = await app.firstWindow()
    const chat = page.getByTestId('sidebar').getByTestId('workflow-assistant')
    const pin = page.getByTitle('Switch between fixed and collapsible menu')
    if ((await pin.getAttribute('aria-pressed')) === 'false') await pin.click()
    const button = (name: string) =>
      chat.getByRole('button', { name, exact: true })
    const input = chat.getByRole('textbox', { name: 'Message' })
    await input.fill('wait')
    await button('Send').click()
    await button('Minimize assistant').click()
    await expect(chat.getByRole('status')).toHaveText('Working…')
    await button('Stop').click()
    await expect(chat.getByRole('alert')).toHaveText('Assistant error')
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Frontend Settings' })
      .click()
    const settings = page.locator('#frontend-settings-modal')
    for (const [region, title, detail] of [
      ['Pi profile', 'AI Assistant', 'Fixture stopped'],
      ['MCP connection', 'MCP connection', 'Fixture connection failed'],
    ]) {
      const card = settings.getByRole('region', { name: region })
      await expect(
        card.getByRole('heading', { name: title, level: 3 })
      ).toBeVisible()
      await expect(card.getByText(detail, { exact: false })).toBeVisible()
      await card.locator('summary').click()
      await expect(card.getByRole('alert')).toBeVisible()
      await expect(card.getByText(detail, { exact: false })).toBeHidden()
    }
    await settings.getByRole('button', { name: 'Cancel', exact: true }).click()
    await button('Restore assistant').click()
    await input.fill('proposal')
    await button('Send').click()
    await expect(chat.getByRole('log')).toContainText('**Details**')
    await expect(chat.getByRole('link')).toHaveCount(0)
    await button('Minimize assistant').click()
    await page.evaluate(() => window.electron.invoke('fixture:finish-reply'))
    await expect(chat.getByRole('status')).toHaveText('Review proposed changes')
    await button('Expand assistant').click()
    await expect(button('Apply to workflow')).toBeVisible()
    await expect(button('Discard')).toBeVisible()
    await page.addStyleTag({ content: 'html { font-size: 125% }' })
    await expect
      .poll(
        async () =>
          (await chat.boundingBox())!.y -
          (await pin.boundingBox())!.y -
          (await pin.boundingBox())!.height
      )
      .toBeGreaterThanOrEqual(0)
    const log = chat.getByRole('log')
    await expect(log).toContainText('<strong> & α')
    await expect(log.locator('p code')).toHaveText('&lt;')
    await expect(log.locator('blockquote strong')).toHaveText('Details')
    await expect(log.locator('li li')).toHaveText('inner')
    await expect(log.locator('pre code')).toHaveText('a < b')
    await expect(log.locator('td').first()).toBeEmpty()
    await expect(log.getByRole('link')).toHaveCount(3)
    const link = log.getByRole('link', { name: /trusted\.example/ })
    await expect(link).toContainText('(https://other.example)')
    const editor = page.url()
    const popups: string[] = []
    app.on('window', (child) => popups.push(child.url()))
    await link.click({ button: 'middle' })
    await link.focus()
    await link.press('Enter')
    await expect
      .poll(() => readFile(browserLog, 'utf8').catch(() => ''))
      .toBe('https://other.example/guide?a=1&lang=it\n')
    await link.click()
    await expect
      .poll(() => readFile(browserLog, 'utf8'))
      .toBe('https://other.example/guide?a=1&lang=it\n'.repeat(2))
    await page.evaluate(() => window.location.assign('?navigation-check'))
    await expect.poll(() => readFile(browserLog, 'utf8')).toMatch(/blocked$/)
    expect(popups).toEqual([])
    expect(page.url()).toBe(editor)
  } finally {
    await app.close()
  }
})
