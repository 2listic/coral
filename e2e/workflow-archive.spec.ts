import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('opens and saves workflows in backend collections with revision protection', async ({}, info) => {
  const profile = info.outputPath('backend.json')
  const shared = info.outputPath('backend.json.workflows', 'shared')
  const nativeDirectory = info.outputPath('native-workflows')
  const file = resolve(shared, 'case.network.json')
  const network = {
    version: 1,
    backend: { id: 'mock' },
    workflow: { nodes: {}, edges: {} },
  }
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  })
  await mkdir(dirname(profile), { recursive: true })
  await mkdir(shared, { recursive: true })
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: { Greeting: leaf('hello'), Archive: leaf('true') },
    })
  )
  await writeFile(file, JSON.stringify(network))
  await mkdir(nativeDirectory)
  const nativeGraph = JSON.stringify({ ...network, author: 'native picker' })
  await writeFile(resolve(nativeDirectory, 'native.json'), nativeGraph)
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      DEALIIX_CONFIGURATION: profile,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    const modal = page.locator('#workflow-archive-modal')
    await expect
      .poll(() =>
        page.evaluate(() => window.electron.workflow.saveDefault('graph.json'))
      )
      .toBe(resolve(dirname(profile), 'graph.json'))
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async (...args) => {
        const { defaultPath } = args.at(-1) as { defaultPath: string }
        return { canceled: false, filePaths: [defaultPath + '/native.json'] }
      }
    })
    const native = await page.evaluate(
      async ({ directory, setting }) => {
        const baseline =
          await window.electron.workflow.saveDefault('graph.json')
        const { configuration } = await window.electron.frontendSettings.get()
        await window.electron.frontendSettings.save({
          ...configuration,
          'Workflow directory': { ...setting, value: directory },
        })
        return {
          baseline,
          save: await window.electron.workflow.saveDefault('graph.json'),
          contents: (await window.electron.workflow.openWorkflow())?.content,
        }
      },
      { directory: nativeDirectory, setting: leaf(nativeDirectory) }
    )
    expect(native).toEqual({
      baseline: resolve(dirname(profile), 'graph.json'),
      save: resolve(nativeDirectory, 'graph.json'),
      contents: nativeGraph,
    })
    const choose = async (label: string) => {
      await page.getByTitle('Import / Export', { exact: true }).click()
      await page
        .getByRole('menu')
        .getByRole('button', { name: label, exact: true })
        .click()
    }
    const nativeFile = resolve(nativeDirectory, 'native.json')
    await choose('Import Graph')
    await expect(page.getByText('New graph was loaded').last()).toBeVisible()
    await choose('Save')
    await expect
      .poll(async () => JSON.parse(await readFile(nativeFile, 'utf8')).registry)
      .toBe('mock')
    const invalidFile = resolve(nativeDirectory, 'invalid.json')
    await writeFile(invalidFile, '{')
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      })
    }, invalidFile)
    await choose('Import Graph')
    await expect(page.getByText(/in JSON/)).toBeVisible()
    await choose('Save')
    await expect(
      page.getByText(`Graph saved in ${await realpath(nativeDirectory)}`)
    ).toHaveCount(2)
    expect(await readFile(invalidFile, 'utf8')).toBe('{')
    const nativeExternal = JSON.stringify({
      ...network,
      author: 'another local editor',
    })
    await writeFile(nativeFile, nativeExternal)
    await choose('Save')
    await expect(page.getByText(/Workflow changed on disk/)).toBeVisible()
    expect(await readFile(nativeFile, 'utf8')).toBe(nativeExternal)
    const conflict = page.locator('#confirm-action')
    await conflict.getByRole('button', { name: 'Keep draft', exact: true }).click()
    await expect(conflict).toBeHidden()

    await choose('Import Remote Graph')
    const files = modal.getByRole('listbox', { name: 'Workflow' })
    await expect(
      files.getByRole('option', { name: 'case.network.json' })
    ).toBeVisible()
    await files.selectOption('case.network.json')
    await modal.getByRole('button', { name: 'Open', exact: true }).click()
    await expect(modal).toBeHidden()

    await choose('Save')
    await expect
      .poll(async () => JSON.parse(await readFile(file, 'utf8')).registry)
      .toBe('mock')
    await choose('Save')
    await expect(
      page.getByText('Graph saved as case.network.json', { exact: true })
    ).toHaveCount(2)

    const external = JSON.stringify({ ...network, author: 'another editor' })
    await writeFile(file, external)
    await choose('Save')
    await expect(page.getByText(/workflow_conflict/)).toBeVisible()
    expect(await readFile(file, 'utf8')).toBe(external)
    await choose('Save Remote Graph')
    await expect(modal.getByRole('textbox', { name: 'File name' })).toHaveValue(
      'case.network.json'
    )
    await expect(modal.getByRole('option', { name: 'Examples' })).toHaveCount(0)
    await modal.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(modal.getByRole('alert')).toContainText('workflow_conflict')
    expect(await readFile(file, 'utf8')).toBe(external)

    await modal
      .getByRole('textbox', { name: 'File name' })
      .fill('copy.network.json')
    await modal.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(modal).toBeHidden()
    const copy = JSON.parse(
      await readFile(resolve(shared, 'copy.network.json'), 'utf8')
    )
    expect(copy.workflow).toEqual(network.workflow)

    await app.evaluate(({ ipcMain }, directory) => {
      ipcMain.removeHandler('pick-save-path')
      ipcMain.handle('pick-save-path', () => ({
        directory,
        fileName: 'untitled.json',
      }))
    }, nativeDirectory)
    await page.getByTestId('import-graph-input').setInputFiles({
      name: 'unsaved.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          ...network,
          workflow: {
            nodes: {
              0: {
                type: 'std::string',
                name: 'Unsaved marker',
                value: 'ready',
              },
            },
            edges: {},
          },
        })
      ),
    })
    await expect(
      page.getByRole('group', { name: 'Unsaved marker', exact: true })
    ).toBeVisible()
    await choose('Save')
    const untitledFile = resolve(nativeDirectory, 'untitled.json')
    await expect
      .poll(async () => {
        const saved = await readFile(untitledFile, 'utf8').catch(
          () => undefined
        )
        return saved && JSON.parse(saved).workflow.nodes[0].name
      })
      .toBe('Unsaved marker')
  } finally {
    await app.close()
  }
})
