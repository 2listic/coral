import { expect, test } from '@playwright/test'
import { tutorial } from './tutorials/capture'

// The trace recorder would start an 800 px screencast before the tutorial.
test.use({ trace: 'off', video: 'off' })

for (const dim of [2, 3]) {
  test(`prepares a ${dim}D mesh for Poisson`, async ({ browser }) => {
    const clip = tutorial(`mesh-${dim}d`)
    test.skip(!clip.enabled, 'Only recorded for the Poisson tutorial')
    // Keep the projection of the two fixed deal.II fixtures reproducible.
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
    })
    const button = (name: string) =>
      page.locator(`button:visible:has-text("${name}")`).first()
    const menu = (name: string) =>
      page.locator(`.v-list-item__title:visible:has-text("${name}")`).first()
    const input = (name: string) =>
      page.locator(`div.v-input:visible:has(label:has-text("${name}"))`).first()
    const choose = async (label: string, value: string) => {
      await input(label).click()
      await menu(value).click()
      await page.waitForTimeout(500)
    }
    const save = async (file: string) => {
      await input('Output filename').locator('input').fill(file)
      await clip.step(page, 'Save ' + file)
      await page
        .locator('.v-dialog--active button:visible:has-text("Save")')
        .click()
    }
    const drag = async (x: number, y: number, x2: number, y2: number) => {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x2, y2, { steps: 24 })
      await page.mouse.up()
      await page.waitForTimeout(950)
    }
    try {
      await page.goto(process.env.CORAL_TUTORIAL_VISUALIZER_URL!)
      const edit = button('Enter Edit Mode')
      await edit.waitFor()
      await page.waitForTimeout(1200)
      await clip.step(page, `Edit the ${dim}D deal.II mesh`, { target: edit })
      await edit.click()
      await choose('Select field', 'Create new...')
      await input('Field name').locator('input').fill('BoundaryID')
      await input('Default value').locator('input').fill('0')
      await clip.step(
        page,
        'Create a cell array called BoundaryID with default 0'
      )
      await page
        .locator('.v-dialog--active button:visible:has-text("Create")')
        .click()
      await choose('Geometry mode', 'Surface')
      if (dim === 2) {
        await clip.step(
          page,
          'Drag across the left edges, stopping short of the corners'
        )
        await drag(400, 250, 490, 790)
      } else {
        await clip.step(page, 'Rotate the cube to see the face at x = 0')
        await button('Rotate').click()
        await page.waitForTimeout(500)
        await drag(770, 510, 920, 510)
        await button('Pick').click()
        await choose('Geometry mode', 'Surface')
        await page.locator('label:has-text("Grow selection")').click()
        await clip.step(
          page,
          'Click the left face at x = 0 with Grow selection enabled'
        )
        await page.mouse.click(605, 475)
      }
      const selected = page
        .getByText((dim === 2 ? 4 : 16) + ' selected', { exact: true })
        .first()
      await expect(selected).toBeVisible()
      await clip.step(page, 'Check the selection before assigning an ID', {
        target: selected,
      })
      await input('Value / Calculator').locator('input').fill('7')
      const assign = button('Assign to Selected')
      await assign.scrollIntoViewIfNeeded()
      await clip.step(page, 'ImmersX will impose zero Dirichlet data on ID 7', {
        target: assign,
      })
      await assign.click()
      await page.waitForTimeout(1000)
      await button('Save and Add to Pipeline').click()
      await save('tagged.vtu')
      await page.waitForTimeout(1600)
      await clip.step(page, 'Add a Calculator to the tagged mesh', {
        target: button('Filter'),
      })
      await button('Filter').click()
      await menu('Calculator').click()
      await page.waitForTimeout(1100)
      await page.getByText('Properties', { exact: true }).first().click()
      await button('Default').click()
      const properties = page.locator('.v-expansion-panel-content:visible')
      await properties.locator('.v-select').click()
      await menu('Point Data').click()
      await page.waitForTimeout(600)
      const fields = properties.locator(
        '.v-text-field:not(.v-select) input:visible'
      )
      for (const [index, value] of ['1 + coordsX', 'rhs'].entries()) {
        await fields.nth(index).fill(value)
        await fields.nth(index).press('Tab')
        await page.waitForTimeout(550)
      }
      await clip.step(page, 'Compute rhs = 1 + coordsX on Point Data', {
        seconds: 3,
      })
      await button('Apply').click()
      await page.waitForTimeout(1600)
      await page.getByText('Display', { exact: true }).first().click()
      await choose('Color by', 'rhs')
      await page.waitForTimeout(900)
      await clip.step(page, 'Check that rhs increases from 1 to 2 along x', {
        seconds: 3,
      })
      await button('Save Result').click()
      await save('source.vtu')
      await expect(
        page.getByText('Saved pipeline result to source.vtu')
      ).toBeVisible()
      await clip.step(
        page,
        'Use source.vtu as the File input in the Poisson workflow',
        { seconds: 3 }
      )
      await clip.finish()
    } finally {
      await page.close()
    }
  })
}
