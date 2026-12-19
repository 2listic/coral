import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { simulateDragToCanvas } from './helpers'

test('a new workflow detaches from its source and offers to save before running', async ({}, info) => {
  const profile = info.outputPath('backend.json')
  const original = info.outputPath('original.json')
  const directory = info.outputPath('workflows')
  const saved = resolve(directory, 'new-workflow.json')
  const source = await readFile(
    resolve('test_files/protocol-mock/example-workflow.json'),
    'utf8'
  )
  const setting = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  })
  await mkdir(directory, { recursive: true })
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: { Greeting: setting('hello') },
    })
  )
  await writeFile(original, source)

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
    await app.evaluate(({ dialog }, original) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [original],
      })
    }, original)

    const canvas = page.getByTestId('flow-canvas')
    const nodes = canvas.locator('.svelte-flow__node')
    const paletteToggle = page.getByRole('button', {
      name: 'Switch between fixed and collapsible menu',
    })
    await paletteToggle.click()
    await expect(paletteToggle).toHaveAttribute('aria-pressed', 'true')
    const selection = page
      .getByTestId('sidebar')
      .getByTestId('sidebar-node')
      .filter({ hasText: 'Selection' })
    await expect(selection).toBeVisible({ timeout: 15_000 })
    await page.evaluate(async (workflowDirectory) => {
      const { configuration } = await window.electron.frontendSettings.get()
      await window.electron.frontendSettings.save({
        ...configuration,
        'Workflow directory': workflowDirectory,
      })
    }, setting(directory))
    const selectWorkflowAction = async (name: string) => {
      await page
        .getByRole('button', { name: 'Import / Export', exact: true })
        .click()
      await page
        .getByRole('menu')
        .getByRole('button', { name, exact: true })
        .click()
    }
    const newWorkflow = async () => {
      await selectWorkflowAction('New')
      await expect(
        page.getByRole('heading', { name: 'Create a new workflow?' })
      ).toBeVisible()
      await page
        .locator('#confirm-action')
        .getByRole('button', { name: 'New workflow', exact: true })
        .click()
      await expect(nodes).toHaveCount(0)
    }
    const addSelection = async () => {
      await simulateDragToCanvas(page, selection)
      await expect(nodes).toHaveCount(1)
    }
    const startRun = async () => {
      await page.getByTitle('Run', { exact: true }).click()
      await page
        .getByRole('button', { name: 'Run new job', exact: true })
        .click()
      await expect(
        page.getByRole('heading', { name: 'Save workflow before running?' })
      ).toBeVisible()
    }
    const pendingRuns = () =>
      readdir(`${profile}.runs`).catch((error) => {
        if (error.code !== 'ENOENT') throw error
        return []
      })

    await selectWorkflowAction('Import Graph')
    await expect(nodes.first()).toBeVisible()
    await newWorkflow()
    await addSelection()

    await app.evaluate(
      ({ dialog }, { saved, directory }) => {
        let pickerCount = 0
        dialog.showSaveDialog = async (...args) => {
          const { defaultPath } = args.at(-1) as { defaultPath: string }
          if (defaultPath !== `${directory}/Untitled Project.json`)
            throw new Error(`Unexpected workflow save default ${defaultPath}`)
          return ++pickerCount === 1
            ? { canceled: true, filePath: '' }
            : { canceled: false, filePath: saved }
        }
      },
      { saved, directory }
    )

    await startRun()
    await page.getByRole('button', { name: 'Save and run' }).click()
    await expect(
      page.getByRole('heading', { name: 'Save workflow before running?' })
    ).toBeHidden()
    expect(await pendingRuns()).toEqual([])
    expect(await readdir(directory)).toEqual([])

    await startRun()
    await page.getByRole('button', { name: 'Save and run' }).click()
    await expect(page.getByText('succeeded', { exact: true })).toBeVisible()
    const workflow = JSON.parse(await readFile(saved, 'utf8'))
    expect(Object.values(workflow.workflow.nodes)).toEqual([
      expect.objectContaining({ type: 'mock::Selection' }),
    ])
    expect(await readFile(original, 'utf8')).toBe(source)

    await newWorkflow()
    await addSelection()
    await page
      .getByRole('complementary', { name: 'Workflow actions' })
      .getByRole('button', { name: 'Open dashboard', exact: true })
      .click()
    const dashboard = page.getByRole('dialog')
    await dashboard
      .getByRole('button', { name: 'Start run', exact: true })
      .click()
    await dashboard.getByRole('button', { name: 'Run without saving' }).click()
    await expect(
      dashboard.getByText('succeeded', { exact: true })
    ).toBeVisible()
    expect(await readdir(directory)).toEqual(['new-workflow.json'])
    expect(await readFile(original, 'utf8')).toBe(source)
  } finally {
    await app.close()
  }
})
