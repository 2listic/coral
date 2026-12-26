import { _electron as electron, expect, type TestInfo } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pinNodesPanel } from '../helpers'

export async function typedWorkflow(info: TestInfo) {
  const file = info.outputPath('typed-workflow.json')
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      XDG_STATE_HOME: info.outputPath('state'),
      CORAL_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
      CORAL_CONFIGURATION: '',
    },
  })
  try {
    const page = await app.firstWindow()
    const canvas = page.getByTestId('flow-canvas')
    await canvas.waitFor({ state: 'visible' })
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, file)
    const nodes = canvas.locator('.svelte-flow__node')
    const edges = canvas.locator('.svelte-flow__edge')
    const tile = (type: string) =>
      page.getByTestId('sidebar-node').filter({
        has: page.getByText(type, { exact: true }),
      })
    await pinNodesPanel(page)
    await expect(nodes).toHaveCount(0)
    await expect(tile('int')).toBeVisible()
    const output = (i: number) =>
      nodes.nth(i).locator('.svelte-flow__handle-right').first()
    const input = nodes.nth(1).locator('.svelte-flow__handle-left').first()

    async function saveAndReopen() {
      const sourceValue = nodes
        .first()
        .getByRole('textbox', { name: 'Input value for Int' })
      await sourceValue.fill('42')
      await sourceValue.press('Tab')
      await page.getByTitle('Import / Export', { exact: true }).click()
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect
        .poll(async () => {
          const saved = await readFile(file, 'utf8').catch(() => '{}')
          return Object.keys(JSON.parse(saved).workflow?.edges ?? {}).length
        })
        .toBe(1)
      await page.getByTestId('import-graph-input').setInputFiles(file)
      await expect(page.getByText('New graph was loaded').last()).toBeVisible()
      await expect(edges).toHaveCount(1)
      await expect(sourceValue).toHaveValue('42')
      await page.getByTitle('Run', { exact: true }).click()
      await page
        .getByRole('button', { name: 'Validate graph', exact: true })
        .click()
      await expect(
        page.getByText('Workflow is valid', { exact: true })
      ).toBeVisible()
    }
    return {
      app,
      page,
      canvas,
      nodes,
      edges,
      tile,
      input,
      output,
      saveAndReopen,
    }
  } catch (error) {
    await app.close()
    throw error
  }
}
