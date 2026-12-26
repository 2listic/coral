import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

test('bool renders a saved boolean on the canvas and submits changes', async ({}, info) => {
  const helper = info.outputPath('backend.cjs')
  const profile = info.outputPath('backend.json')
  const network = info.outputPath('workflow.json')
  const targetHandle = 'enabled'
  await mkdir(dirname(profile), { recursive: true })
  await writeFile(profile, '{}')
  await writeFile(
    network,
    JSON.stringify({
      version: 1,
      registry: 'independent',
      registries: {
        independent: {
          bool: {
            inputs: {},
            outputs: { flag: { name: 'Result', type: 'bool' } },
          },
          'independent::Check': { inputs: {}, outputs: {} },
        },
      },
      workflow: {
        nodes: {
          0: {
            kind: 'registered',
            type: 'bool',
            configuration: { value: 'true' },
            position: { x: 50, y: 70 },
          },
          1: {
            kind: 'registered',
            type: 'independent::Check',
            position: { x: 350, y: 70 },
            instance_ports: {
              inputs: [
                {
                  port_id: 'enabled',
                  name: 'Enabled',
                  configuration_path: ['Enabled'],
                  type: 'bool',
                },
              ],
            },
          },
        },
        edges: {
          0: {
            source: { node: '0', port: 'flag' },
            target: { node: '1', port: targetHandle },
          },
        },
      },
    })
  )
  await writeFile(
    helper,
    `
    const request = JSON.parse(require('node:fs').readFileSync(0, 'utf8'))
    const { version, operation } = request
    let result
    if (operation === 'describe') {
      result = {
        __backend: { id: 'independent', version: 'test', operations: ['describe', 'validate', 'submit', 'status'],
          configuration_digest: '',
          registry_digest: 'sha256:' + '2'.repeat(64) },
        bool: { display_name: 'bool', scalar: 'boolean', node_type: 'elementary_constructor',
          value: 'false', inputs: {}, outputs: { flag: { name: 'Result', type: 'bool' } },
          configuration: {
            value: { value: 'false', default_value: 'false', documentation: '',
              pattern: '[Bool]', pattern_description: '[Bool]' },
          },
        },
        'independent::Check': { node_type: 'void_function',
          inputs: {}, outputs: {},
          configuration_exposable: true,
          configuration: {
            Active: { value:'true',default_value:'true',documentation:'',pattern:'[Bool]',pattern_description:'[Bool]' },
            Enabled: { value: 'true', default_value: 'true', documentation: '',
              pattern: '[Bool]', pattern_description: '[Bool]' },
          },
        },
      }
    } else if (operation === 'submit') {
      const { nodes, edges } = request.network.workflow
      const [edge] = Object.values(edges)
      if (nodes['0'].name !== 'Enable check' || nodes['0'].configuration?.value !== 'false' ||
          nodes['1'].instance_ports?.inputs[0].configuration_path[0]!=='Active' ||
          Object.keys(edges).length !== 1 || edge?.source.port !== 'flag' ||
          edge.target.port !== ${JSON.stringify(targetHandle)}) {
        throw Error('Expected the updated bool wired to the boolean input')
      }
      result = { run_id: 'run-' + '3'.repeat(32), revision: 1, state: 'succeeded', nodes: {} }
    }
    console.log(JSON.stringify({ version, operation, result }))
  `
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
      CORAL_CONFIGURATION: '',
    },
  })
  try {
    const page = await app.firstWindow()
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      })
    }, network)
    const choose = async (menu: string, action: string) => {
      await page.getByTitle(menu, { exact: true }).click()
      await page.getByRole('button', { name: action, exact: true }).click()
    }
    const sidebar = page.getByTestId('sidebar')
    await sidebar.hover()
    await expect(
      sidebar.getByTestId('sidebar-node').filter({ hasText: 'bool' })
    ).toBeVisible()
    await choose('File', 'Import Graph')
    const port = page.locator('.parameter-handle[data-handleid="enabled"]')
    await expect(port).toHaveCount(1)
    await expect(page.getByText('Enabled', { exact: true })).toBeVisible()
    // A settings rename changes the displayed leaf, not either endpoint.
    const renamed = JSON.parse(await readFile(network, 'utf8'))
    const field = renamed.workflow.nodes[1].instance_ports.inputs[0]
    field.name = 'Active'
    field.configuration_path = ['Active']
    await writeFile(network, JSON.stringify(renamed))
    await choose('File', 'Import Graph')
    await expect(page.getByText('Active', { exact: true })).toBeVisible()
    await expect(port).toHaveCount(1)
    await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
    const option = page.getByRole('group', { name: 'Bool', exact: true })
    const checked = option.getByRole('checkbox', { name: 'Toggle Bool' })
    await expect(checked).toBeChecked()
    // A primitive's value is edited on its port: with no other setting, it has no configuration.
    await expect(
      option.getByRole('button', { name: 'Configure Bool' })
    ).toHaveCount(0)
    await option.getByTitle('Toggle Bool').click()
    await expect(checked).not.toBeChecked()
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(checked).toBeChecked()
    await page.getByRole('button', { name: 'Redo', exact: true }).click()
    await expect(checked).not.toBeChecked()

    await option.getByTitle('Edit name').click()
    const name = page.getByRole('textbox', { name: 'Network node name' })
    await name.fill('Enable check')
    await name.press('Enter')
    await expect(
      page.getByRole('checkbox', { name: 'Toggle Enable check' })
    ).not.toBeChecked()
    await page.getByRole('button', { name: 'Run', exact: true }).click()
    await expect(page.getByText('succeeded', { exact: true })).toBeVisible()
  } finally {
    await app.close()
  }
})
