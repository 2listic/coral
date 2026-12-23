import { expect, test } from './fixtures'

test('searches and copies folded node definitions independently of the canvas', async ({
  page,
}) => {
  const childName = '<strong>Needle</strong> [needle]'
  const workflow = {
    version: 1,
    registry: 'example',
    registries: { example: { 'example::Stage': { inputs: {}, outputs: {} } } },
    workflow: {
      nodes: {
        0: {
          kind: 'group',
          name: 'Nested',
          position: { x: 0, y: 0 },
          inputs: {},
          outputs: {},
          workflow: {
            nodes: {
              0: {
                kind: 'registered',
                type: 'example::Stage',
                name: childName,
                position: { x: 0, y: 0 },
              },
            },
            edges: {},
          },
        },
      },
      edges: {},
    },
  }
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'nested.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workflow)),
  })

  const open = page.getByRole('button', {
    name: 'Show node definition for Nested',
  })
  await open.click()
  const dialog = page.getByRole('dialog', {
    name: 'Node definition for Nested',
  })
  const search = dialog.getByRole('searchbox')
  const expand = dialog.getByRole('button', {
    name: 'Expand workflow',
    exact: true,
  })
  const collapse = dialog.getByRole('button', {
    name: 'Collapse workflow',
    exact: true,
  })
  await expect(search).toBeFocused()
  await expect(dialog).toHaveCSS('resize', 'both')
  const key = dialog.locator('code .key').first()
  const color = await key.evaluate((el) => getComputedStyle(el).color)
  await expect(dialog.locator('code .string').first()).not.toHaveCSS(
    'color',
    color
  )
  const bounds = (await dialog.boundingBox())!
  const right = bounds.x + bounds.width - 4
  const bottom = bounds.y + bounds.height - 4
  await page.mouse.move(right, bottom)
  await page.mouse.down()
  await page.mouse.move(right - 70, bottom - 50, { steps: 4 })
  await page.mouse.up()
  expect((await dialog.boundingBox())!.width).toBeLessThan(bounds.width - 50)
  expect((await dialog.boundingBox())!.height).toBeLessThan(bounds.height - 30)
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await expect(dialog).not.toContainText(childName)
  await expand.click()
  await expect(dialog).toContainText(childName)
  await expect(dialog.locator('strong')).toHaveCount(0)
  const rendered = await dialog.locator('code').allTextContents()
  const json = rendered.join('\n')
  expect(JSON.parse(json).value.workflow.nodes['0'].name).toBe(childName)
  await collapse.click()

  // Intercept writes so a local run always leaves the user's clipboard intact.
  let copied = ''
  await page.exposeFunction('captureJson', (value: string) => {
    copied = value
  })
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: Reflect.get(window, 'captureJson') },
    })
  })
  await dialog.getByRole('button', { name: 'Copy JSON' }).click()
  await expect(dialog.getByText('Copied')).toBeVisible()
  expect(copied).toBe(json)
  await page.evaluate(() => Reflect.deleteProperty(navigator, 'clipboard'))

  await page.keyboard.press('ControlOrMeta+f')
  await expect(search).toBeFocused()
  await expect(
    page.getByRole('searchbox', { name: 'Find canvas nodes' })
  ).toHaveCount(0)
  await search.fill('NEEDLE')
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  await expect(dialog.locator('mark')).toHaveText('Needle')
  await expect(dialog.locator('mark')).toBeInViewport()
  await search.press('Enter')
  await expect(dialog.locator('mark')).toHaveText('needle')
  await search.press('Shift+Enter')
  await expect(dialog.locator('mark')).toHaveText('Needle')
  await search.fill('[]?missing')
  await expect(dialog.getByText('No matches')).toBeVisible()
  await search.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(open).toBeFocused()

  await page.getByTitle('Switch between light and dark modes').click()
  await open.click()
  await expect(key).not.toHaveCSS('color', color)
  await expect(expand).toBeVisible()
  await page.mouse.click(3, 3)
  await expect(dialog).toHaveCount(0)
})
