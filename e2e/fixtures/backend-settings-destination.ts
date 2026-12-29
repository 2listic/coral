import {
  _electron as electron,
  expect,
  type Locator,
  type TestInfo,
} from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

export const cases = [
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

export async function backendDestination(
  info: TestInfo,
  { withFile, destination }: (typeof cases)[number]
) {
  const profile = info.outputPath('desktop.json')
  const network = info.outputPath('workflow.json')
  const xdg = info.outputPath('configuration')
  const implicitFile = resolve(xdg, 'dealiix/orchestrator.json')
  const showSshHost = withFile && destination === 'workflow'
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
        General: {
          runs_directory: leaf(info.outputPath('runs')),
          max_parallel_stages: leaf('2'),
        },
        Hosts: showSshHost
          ? {
              'slurm-container': {
                address: leaf('localhost'),
                connection: leaf('SSH'),
                root: leaf('/app/shared-data'),
                directories: {
                  workdir: leaf('/app/shared-data'),
                  rundir: leaf('/app/shared-data/runs'),
                },
                ssh: { user: leaf('root'), port: leaf('2222') },
              },
            }
          : {
              local: {
                connection: leaf('Local'),
                root: leaf(info.outputPath('local')),
              },
            },
        Executables: {},
        'Default node settings': {
          Parameters: { Parameters: {} },
          'Read JSON field': {
            pointer: leaf('/result'),
            selection_choices: leaf('["value"]'),
          },
        },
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
      CORAL_CONFIGURATION: withFile ? profile : '',
      CORAL_BACKEND_COMMAND: JSON.stringify([
        resolve('backends/python/src/orchestrator'),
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
    await page.getByTestId('import-graph-input').setInputFiles(network)
    await expect(page.getByText('New graph was loaded').last()).toBeVisible()
    await menu('Settings', 'Backend Settings')
    const settings = page.locator('#settings-modal')
    await expect(settings.getByText('Save configuration in')).toHaveCount(0)
    await expect(
      settings.getByRole('button', { name: 'Save to backend settings' })
    ).toHaveCount(withFile ? 1 : 0)
    let sshHost: Locator | undefined
    if (showSshHost) {
      const hostSummary = settings
        .locator('summary')
        .filter({ hasText: /^slurm-container/ })
      await hostSummary.locator('span').first().click()
      const host = hostSummary.locator('..')
      await host
        .locator('summary')
        .filter({ hasText: /SSH settings/ })
        .locator('span')
        .first()
        .click()
      await expect(host.getByLabel('SSH address', { exact: true })).toHaveValue(
        'localhost'
      )
      const port = host.getByLabel('Port', { exact: true })
      await expect(port).toHaveValue('2222')
      await port.scrollIntoViewIfNeeded()
      sshHost = host
    }
    async function setLimit() {
      await settings
        .getByLabel('Maximum parallel stages', { exact: true })
        .fill('3')
    }
    const check = settings.getByRole('button', { name: 'Check', exact: true })
    async function checkDraft() {
      const before = await readFile(profile, 'utf8')
      await check.click()
      await expect(
        settings.getByText('Configuration valid. No changes saved.')
      ).toBeVisible()
      await expect(settings).toBeVisible()
      expect(await readFile(profile, 'utf8')).toBe(before)
    }
    const button =
      destination === 'file' ? 'Save to backend settings' : 'Save to workflow'
    const save = settings.getByRole('button', { name: button, exact: true })
    async function saveDraft() {
      await save.click()
      await expect(settings).toBeHidden()
    }
    return {
      app,
      page,
      network,
      profile,
      implicitFile,
      menu,
      sshHost,
      check,
      setLimit,
      checkDraft,
      saveDraft,
      button,
      save,
    }
  } catch (error) {
    await app.close()
    throw error
  }
}
