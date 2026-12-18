import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const cases = [
  {
    withFile: false,
    destination: 'workflow',
    label: 'Save to workflow without an external profile',
  },
  {
    withFile: true,
    destination: 'workflow',
    label: 'Save to workflow with an external profile available',
  },
  {
    withFile: true,
    destination: 'file',
    label: 'Save to the selected backend settings file',
  },
] as const

for (const { withFile, destination, label } of cases) {
  test(label, async ({}, info) => {
    const profile = info.outputPath('desktop.json')
    const network = info.outputPath('workflow.json')
    const xdg = info.outputPath('configuration')
    const implicitFile = resolve(xdg, 'dealiix/orchestrator.json')
    const leaf = (value: string) => ({
      value,
      default_value: value,
      documentation: '',
      pattern: '[Anything]',
      pattern_description: '[Anything]',
    })
    await mkdir(dirname(profile), { recursive: true })
    await writeFile(
      profile,
      JSON.stringify({
        backend: { id: 'orchestrator' },
        configuration: {
          runs_directory: leaf(info.outputPath('runs')),
          max_parallel_stages: leaf('2'),
          Hosts: {},
          Executables: {},
          Parameters: { Parameters: {} },
        },
      })
    )
    await writeFile(
      network,
      JSON.stringify({
        version: 1,
        registry: 'orchestrator',
        registries: { orchestrator: {} },
        workflow: { nodes: {}, edges: {} },
      })
    )
    const app = await electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: info.outputPath('userdata'),
        XDG_CONFIG_HOME: xdg,
        XDG_STATE_HOME: info.outputPath('state'),
        DEALIIX_CONFIGURATION: withFile ? profile : '',
        DEALIIX_BACKEND_COMMAND: JSON.stringify([
          resolve('backend/orchestrator'),
        ]),
      },
    })
    try {
      const page = await app.firstWindow()
      const menu = async (group: string, label: string) => {
        await page.getByTitle(group, { exact: true }).click()
        await page
          .getByRole('menu')
          .getByRole('button', { name: label, exact: true })
          .click()
      }
      await expect
        .poll(
          async () =>
            page.evaluate(async () => {
              const reply = await window.electron.workflow.exchange({
                version: 1,
                operation: 'describe',
              })
              return (
                'result' in reply &&
                reply.operation === 'describe' &&
                reply.result.__backend.workflow_configuration
              )
            }),
          { timeout: 15000 }
        )
        .toBe(true)
      await app.evaluate(({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [file],
        })
      }, network)
      await menu('Import / Export', 'Import Graph')
      await expect(page.getByText('New graph was loaded').last()).toBeVisible()
      await menu('Settings', 'Backend Settings')
      const settings = page.locator('#settings-modal')
      await expect(settings.getByText('Save configuration in')).toHaveCount(0)
      await expect(
        settings.getByRole('button', { name: 'Save to backend settings' })
      ).toHaveCount(withFile ? 1 : 0)
      await settings
        .getByLabel('max_parallel_stages', { exact: true })
        .fill('3')
      const button =
        destination === 'file' ? 'Save to backend settings' : 'Save to workflow'
      await settings.getByRole('button', { name: button, exact: true }).click()
      await expect(settings).toBeHidden()

      const saved = () => readFile(network, 'utf8').then(JSON.parse)
      if (destination === 'file') {
        expect(
          (await readFile(profile, 'utf8').then(JSON.parse)).configuration
            .max_parallel_stages.value
        ).toBe('3')
        await menu('Import / Export', 'Save')
        await expect
          .poll(async () => (await saved()).backend_configuration?.path)
          .toBe('desktop.json')
      } else {
        await expect
          .poll(
            async () =>
              (await saved()).backend_configuration?.configuration
                .max_parallel_stages.value
          )
          .toBe('3')
        expect(
          (await readFile(profile, 'utf8').then(JSON.parse)).configuration
            .max_parallel_stages.value
        ).toBe('2')
        await expect(readFile(implicitFile, 'utf8')).rejects.toMatchObject({
          code: 'ENOENT',
        })
      }
    } finally {
      await app.close()
    }
  })
}
