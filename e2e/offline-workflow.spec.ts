import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('opens a delegated workflow offline and preserves its scopes and extensions', async ({}, info) => {
  const source = JSON.parse(
    await readFile(resolve('schemas/examples/workflow-v1.json'), 'utf8')
  )
  source.extensions = { 'test.future': { flags: ['alpha', 7] } }
  const first = source.workflow.nodes[0]
  first.name = 'Fluid'
  const other = structuredClone(first)
  other.name = 'Solid'
  other.registry = 'structural'
  source.workflow.nodes[1] = other
  source.registries.structural = structuredClone(source.registries.analysis)
  source.registries.structural['example::sample-integer'].outputs.result.type =
    'pressure'
  source.registries.structural['example::sample-text'].inputs.text.type =
    'pressure'
  const input = info.outputPath('source.json')
  const output = info.outputPath('copy.json')
  await mkdir(dirname(input), { recursive: true })
  await writeFile(input, JSON.stringify(source))
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      CORAL_BACKEND_COMMAND: '',
      CORAL_CONFIGURATION: '',
      ELECTRON_USERDATA: info.outputPath('userdata'),
    },
  })
  try {
    const page = await app.firstWindow()
    await app.evaluate(({ ipcMain }, directory) => {
      ipcMain.removeHandler('pick-save-path')
      ipcMain.handle('pick-save-path', () => ({
        directory,
        fileName: 'copy.json',
      }))
    }, dirname(output))
    const open = async (path: string) => {
      await page.getByTestId('import-graph-input').setInputFiles(path)
      for (const name of ['Fluid', 'Solid']) {
        await page
          .getByRole('group', { name, exact: true })
          .getByTitle('Open subnetwork')
          .click()
        await expect(page.locator('.svelte-flow__edge')).toHaveCount(2)
        if (name === 'Fluid') {
          const before = await readFile(path, 'utf8')
          await page.getByTitle('File', { exact: true }).click()
          await page
            .getByRole('menu')
            .getByRole('button', { name: 'Save', exact: true })
            .click()
          await expect(
            page.getByText('Cannot save from a subnetwork')
          ).toBeVisible()
          await page.getByRole('button', { name: 'OK', exact: true }).click()
          expect(await readFile(path, 'utf8')).toBe(before)
        }
        await page.getByRole('button', { name: 'Back', exact: true }).click()
      }
    }
    await open(input)
    await page.getByTitle('File', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Download Graph', exact: true })
      .click()
    await expect
      .poll(async () => readFile(output, 'utf8').catch(() => ''))
      .not.toBe('')
    const saved = JSON.parse(await readFile(output, 'utf8'))
    expect(saved.registry).toBe(source.registry)
    expect(saved.registries).toEqual(source.registries)
    expect(saved.extensions).toEqual(source.extensions)
    expect(saved.required_features).toEqual(source.required_features)
    const child = saved.workflow.nodes[0]
    expect(child.registry).toBe('analysis')
    expect(child.configuration).toEqual(source.workflow.nodes[0].configuration)
    expect(child.workflow.edges).toEqual(
      source.workflow.nodes[0].workflow.edges
    )
    expect(child.workflow.nodes[2].value).toBe(4)
    await open(output)
  } finally {
    await app.close()
  }
})
