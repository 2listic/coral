import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { connectHandles } from './helpers'

test("a literal's value port forwarded to a CORAL stage becomes a locked stage input", async ({}, info) => {
  const profile = info.outputPath('backend.json')
  await mkdir(dirname(profile), { recursive: true })
  const greeting = {
    value: 'hello',
    default_value: 'hello',
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  }
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: { Greeting: greeting },
    })
  )
  const workflow = {
    version: 1,
    backend: { id: 'mock' },
    workflow: {
      nodes: {
        0: {
          type: 'std::string',
          name: 'Mesh from parent',
          value: 'fine',
          position: { x: 100, y: 100 },
        },
        1: {
          type: 'mock::Child',
          node_type: 'network',
          name: 'ADAN56',
          position: { x: 520, y: 100 },
          value: {
            backend: { id: 'coral', plugin: 'fixture' },
            workflow: {
              nodes: {
                0: {
                  type: 'std::string',
                  node_type: 'elementary_constructor',
                  name: 'Mesh label',
                  value: 'coarse',
                  position: { x: 100, y: 100 },
                },
              },
              edges: {},
            },
          },
        },
      },
      edges: {},
    },
  }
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
    // Discovery is done once a node only the mock publishes is in the palette.
    const sidebar = page.getByTestId('sidebar')
    await sidebar.hover()
    await expect(
      sidebar.getByTestId('sidebar-node').filter({ hasText: 'Model controls' })
    ).toBeVisible({ timeout: 60_000 })
    await page.getByTestId('flow-canvas').hover()
    await page.getByTestId('import-graph-input').setInputFiles({
      name: 'stage.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(workflow)),
    })

    const stage = page.getByRole('group', { name: 'ADAN56', exact: true })
    const stageInput = stage
      .locator('.input-port')
      .filter({ hasText: 'Mesh label' })
      .locator('.svelte-flow__handle')
    const back = page.getByRole('button', { name: 'Back', exact: true })
    await expect(stageInput).toHaveCount(0)

    await stage.getByTitle('Open subnetwork').click()
    const valuePort = page
      .getByRole('group', { name: 'Mesh label', exact: true })
      .locator('[data-handleid="input-0"]')
    await expect(valuePort).toHaveClass(/group-port-internal/)
    await valuePort.dblclick()
    await expect(valuePort).toHaveClass(/group-port-exposed/)
    await back.click()
    await expect(stageInput).toBeVisible()

    const edges = page.locator('.svelte-flow__edge')
    // A drag right after Back can miss the stage's new input; a missed drag adds no edge.
    await expect(async () => {
      await connectHandles(
        page,
        page
          .getByRole('group', { name: 'Mesh from parent', exact: true })
          .locator('.svelte-flow__handle-right')
          .first(),
        stageInput
      )
      await expect(edges).toHaveCount(1, { timeout: 1_000 })
    }).toPass({ timeout: 15_000 })

    await stage.getByTitle('Open subnetwork').click()
    await expect(valuePort).toHaveAttribute('title', /parent canvas/)
    await valuePort.dblclick()
    await expect(valuePort).toHaveClass(/group-port-exposed/)
    await back.click()
    await expect(edges).toHaveCount(1)
  } finally {
    await app.close()
  }
})
