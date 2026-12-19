import { test, expect } from './fixtures'
import { connectHandles } from './helpers'

test("a literal's value field follows the connection to its value port", async ({
  page,
}) => {
  const workflow = {
    version: 1,
    workflow: {
      nodes: {
        0: {
          type: 'int',
          name: 'Refinement',
          value: '4',
          position: { x: 80, y: 120 },
        },
        1: {
          type: 'int',
          name: 'Levels',
          value: '3',
          position: { x: 460, y: 120 },
        },
      },
      edges: {},
    },
  }
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'literals.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workflow)),
  })

  const refinement = page.getByRole('group', {
    name: 'Refinement',
    exact: true,
  })
  const levels = page.getByRole('group', { name: 'Levels', exact: true })
  const field = levels.getByRole('textbox', { name: 'Input value for Levels' })
  await expect(field).toHaveValue('3')
  await expect(field).toBeEnabled()

  await connectHandles(
    page,
    refinement.locator('.svelte-flow__handle-right').first(),
    levels.locator('.svelte-flow__handle-left').first()
  )
  const edges = page.locator('.svelte-flow__edge')
  await expect(edges).toHaveCount(1)
  await expect(field).toHaveValue('from Refinement')
  await expect(field).toBeDisabled()

  await refinement
    .getByRole('textbox', { name: 'Input value for Refinement' })
    .fill('5')
  await expect(field).toHaveValue('from Refinement')

  await edges.locator('path').first().click({ force: true })
  await page.keyboard.press('Backspace')
  await expect(edges).toHaveCount(0)
  await expect(field).toBeEnabled()
  await expect(field).toHaveValue('3')
})
