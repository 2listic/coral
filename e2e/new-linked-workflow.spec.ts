import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

test('creates an empty linked workflow without leaving the parent canvas', async ({}, info) => {
  const parent = info.outputPath('parent.network.json')
  const child = info.outputPath('new-organ.network.json')
  const profile = info.outputPath('backend.json')
  const original = await readFile(
    resolve('test_files/protocol-mock/example-workflow.json'),
    'utf8'
  )
  await mkdir(resolve(parent, '..'), { recursive: true })
  await writeFile(parent, original)
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: {
        Greeting: {
          value: 'hello',
          default_value: 'hello',
          documentation: '',
          pattern: '[Anything]',
          pattern_description: '[Anything]',
        },
      },
    })
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_CONFIGURATION: profile,
      CORAL_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    const action = async (name: string) => {
      await page
        .getByTitle(
          name === 'New linked workflow' ? 'Linked workflows' : 'File',
          { exact: true }
        )
        .click()
      await page
        .getByRole('menu')
        .getByRole('button', { name, exact: true })
        .click()
    }
    await app.evaluate(
      ({ dialog }, { parent, child }) => {
        let pickerCount = 0
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [parent],
        })
        dialog.showSaveDialog = async (...args) => {
          const { title } = args.at(-1) as { title: string }
          if (title !== 'Save new linked workflow')
            throw new Error(`Unexpected save dialog ${title}`)
          pickerCount++
          return {
            canceled: pickerCount === 1,
            filePath: pickerCount === 2 ? parent : child,
          }
        }
      },
      { parent, child }
    )
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const reply = await window.electron.workflow.exchange({
            version: 1,
            operation: 'describe',
          })
          return reply.operation === 'describe'
        })
      )
      .toBe(true)
    await action('Import Graph')
    const nodes = page.getByTestId('flow-canvas').locator('.svelte-flow__node')
    await expect(nodes.first()).toBeVisible()
    const parentNodeCount = await nodes.count()

    await action('New linked workflow')
    await expect(nodes).toHaveCount(parentNodeCount)
    await expect(readFile(child)).rejects.toMatchObject({ code: 'ENOENT' })
    await action('New linked workflow')
    await expect(
      page.getByText('Choose a new name.', { exact: false })
    ).toBeVisible()
    expect(await readFile(parent, 'utf8')).toBe(original)
    await expect(nodes).toHaveCount(parentNodeCount)

    await action('New linked workflow')
    const group = page.getByTitle('Linked workflow: new-organ.network.json', {
      exact: true,
    })
    await expect(group).toBeVisible()
    await expect(nodes).toHaveCount(parentNodeCount + 1)
    expect(JSON.parse(await readFile(child, 'utf8')).workflow).toEqual({
      nodes: {},
      edges: {},
    })
    await group.getByRole('button', { name: 'Open subnetwork' }).click()
    await expect(nodes).toHaveCount(0)
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await action('Save')
    await expect
      .poll(async () =>
        Object.values(JSON.parse(await readFile(parent, 'utf8')).workflow.nodes)
      )
      .toContainEqual(
        expect.objectContaining({ link: { path: 'new-organ.network.json' } })
      )
    await action('Import Graph')
    await expect(group).toBeVisible()
  } finally {
    await app.close()
  }
})
