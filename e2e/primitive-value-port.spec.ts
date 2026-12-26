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

test('edits a nested literal on its group and restores it when disconnected', async ({
  page,
}) => {
  const signature = (type: string) => ({
    inputs: { value: { name: 'value', type, configuration_path: ['value'] } },
    outputs: { result: { name: 'result', type } },
  })
  const workflow = {
    version: 1,
    registry: 'coral',
    registries: { coral: { int: signature('int'), bool: signature('bool') } },
    workflow: {
      nodes: {
        0: {
          kind: 'registered',
          type: 'int',
          name: 'Count',
          value: 9,
          position: { x: 0, y: 0 },
        },
        1: {
          kind: 'group',
          name: 'Mesh',
          position: { x: 450, y: 0 },
          inputs: {
            'Refinements "3D"': { node: 'inner', port: 'levels' },
            Enabled: { node: 'flag', port: 'value' },
          },
          outputs: {},
          workflow: {
            nodes: {
              0: {
                kind: 'registered',
                id: 'flag',
                type: 'bool',
                name: 'Generate',
                value: true,
                position: { x: 0, y: 0 },
              },
              1: {
                kind: 'group',
                id: 'inner',
                name: 'Options',
                position: { x: 450, y: 0 },
                inputs: { levels: { node: 'setting', port: 'value' } },
                outputs: {},
                workflow: {
                  nodes: {
                    0: {
                      kind: 'registered',
                      id: 'setting',
                      type: 'int',
                      name: 'Depth',
                      value: 3,
                    },
                  },
                  edges: {},
                },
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
    name: 'nested-literals.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workflow)),
  })
  const group = page.getByRole('group', { name: 'Mesh', exact: true })
  const field = group.getByRole('textbox', {
    name: 'Input value for Refinements "3D"',
  })
  await expect(field).toHaveValue('3')
  await expect(group.getByText('int · optional')).toBeVisible()
  const enabled = group.getByRole('checkbox', { name: 'Toggle Enabled' })
  await expect(enabled).toBeChecked()
  await group.getByTitle('Toggle Enabled').click()
  await expect(enabled).not.toBeChecked()
  await field.fill('2.5')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await field.fill('7')
  await field.blur()
  await expect(field).toHaveAttribute('aria-invalid', 'false')
  await connectHandles(
    page,
    page
      .getByRole('group', { name: 'Count', exact: true })
      .locator('.svelte-flow__handle-right')
      .first(),
    group.locator('.svelte-flow__handle-left').first()
  )
  await expect(field).toBeDisabled()
  await expect(field).toHaveValue('from Count')
  await expect(enabled).toBeEnabled()
  const inner = page.getByRole('group', { name: 'Options', exact: true })
  const innerField = inner.getByRole('textbox', {
    name: 'Input value for levels',
  })
  await group.getByTitle('Open subnetwork').click()
  await expect(innerField).toHaveValue('from Count')
  await expect(innerField).toBeDisabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.locator('.svelte-flow__edge path').first().click({ force: true })
  await page.keyboard.press('Backspace')
  await expect(field).toBeEnabled()
  await expect(field).toHaveValue('7')
  await group.getByTitle('Open subnetwork').click()
  await expect(innerField).toHaveValue('7')
  await expect(innerField).toBeEnabled()
  await expect(inner.locator('.svelte-flow__handle-left')).toHaveClass(
    /group-port-exposed/
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(field).toHaveValue('7')
  await expect(enabled).not.toBeChecked()
})
