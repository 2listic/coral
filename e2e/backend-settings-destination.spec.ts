import { tutorial } from './tutorials/capture'
import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { manualSnapshot } from './tutorials/manual-snapshot'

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
          runs_directory: leaf(info.outputPath('runs')),
          max_parallel_stages: leaf('2'),
          Hosts: showSshHost
            ? {
                'slurm-container': {
                  address: leaf('localhost'),
                  workdir: leaf('/app/shared-data'),
                  rundir: leaf('/app/shared-data/runs'),
                  scheduler: leaf('slurm'),
                  ssh: { user: leaf('root'), port: leaf('2222') },
                },
              }
            : {},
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
        CORAL_CONFIGURATION: withFile ? profile : '',
        CORAL_BACKEND_COMMAND: JSON.stringify([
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
      await page.getByTestId('import-graph-input').setInputFiles(network)
      await expect(page.getByText('New graph was loaded').last()).toBeVisible()
      await menu('Settings', 'Backend Settings')
      const settings = page.locator('#settings-modal')
      await expect(settings.getByText('Save configuration in')).toHaveCount(0)
      await expect(
        settings.getByRole('button', { name: 'Save to backend settings' })
      ).toHaveCount(withFile ? 1 : 0)
      if (showSshHost) {
        const hostSummary = settings
          .locator('summary')
          .filter({ hasText: /^slurm-container/ })
        await hostSummary.locator('span').first().click()
        const host = hostSummary.locator('..')
        await host
          .locator('summary')
          .filter({ hasText: /^ssh/ })
          .locator('span')
          .first()
          .click()
        await expect(host.getByLabel('address', { exact: true })).toHaveValue(
          'localhost'
        )
        const port = host.getByLabel('port', { exact: true })
        await expect(port).toHaveValue('2222')
        await port.scrollIntoViewIfNeeded()
        await manualSnapshot(page, 'remote-setup-ssh-host', host)
      }
      await settings
        .getByLabel('max_parallel_stages', { exact: true })
        .fill('3')
      const check = settings.getByRole('button', { name: 'Check', exact: true })
      const clip = tutorial(`save-backend-${destination}`)
      await clip.step(page, 'Check the changes before saving.', {
        target: check,
      })
      const before = await readFile(profile, 'utf8')
      await check.click()
      await expect(
        settings.getByText('Configuration valid. No changes saved.')
      ).toBeVisible()
      await expect(settings).toBeVisible()
      expect(await readFile(profile, 'utf8')).toBe(before)
      const button =
        destination === 'file' ? 'Save to backend settings' : 'Save to workflow'
      const save = settings.getByRole('button', { name: button, exact: true })
      await clip.step(page, `Choose ${button} as the destination.`, {
        target: save,
      })
      await save.click()
      await expect(settings).toBeHidden()

      await clip.step(
        page,
        destination === 'file'
          ? 'The selected backend settings file is updated.'
          : 'The profile is attached to the workflow.'
      )
      await clip.finish()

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

test('offers executable targets from the draft hosts', async ({}, info) => {
  const xdg = info.outputPath('configuration')
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      XDG_CONFIG_HOME: xdg,
      XDG_STATE_HOME: info.outputPath('state'),
      CORAL_CONFIGURATION: '',
      CORAL_BACKEND_COMMAND: JSON.stringify([resolve('backend/orchestrator')]),
    },
  })
  try {
    const page = await app.firstWindow()
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Backend Settings', exact: true })
      .click()
    const settings = page.locator('#settings-modal')
    const addHost = settings.getByRole('combobox', {
      name: 'Add setting to Hosts',
      exact: true,
    })
    const addExecutable = settings.getByRole('combobox', {
      name: 'Add setting to Executables',
      exact: true,
    })
    const addSection = async (
      label: string,
      type: string,
      select = addHost
    ) => {
      await select.selectOption({ label: type })
      await settings.getByRole('textbox', { name: 'Section name' }).fill(label)
      await settings.getByRole('button', { name: 'Add', exact: true }).click()
    }
    await expect(addExecutable).toBeDisabled()
    await addSection('local', 'Host')
    await expect(addExecutable).toBeEnabled()
    await addSection('worker', 'Host')
    const workerSummary = settings
      .locator('summary')
      .filter({ hasText: /^worker/ })
    await workerSummary.locator('span').first().click()
    const worker = workerSummary.locator('..')
    await worker
      .getByRole('button', { name: 'Add address', exact: true })
      .click()
    const address = worker.getByLabel('address', { exact: true })
    await expect(address).toHaveAttribute(
      'placeholder',
      'e.g: cluster.example.org'
    )
    await address.click()
    await expect(address).toHaveValue('')
    await expect(address).toHaveJSProperty('selectionEnd', 0)
    const showingHint = () =>
      address.evaluate((field) => field.matches(':placeholder-shown'))
    expect(await showingHint()).toBe(true)
    const styles = await address.evaluate((field) => ({
      hint: getComputedStyle(field, '::placeholder').color,
      text: getComputedStyle(field).color,
      font: getComputedStyle(field).font,
    }))
    expect(styles.hint).not.toBe(styles.text)
    await address.press('t')
    await expect(address).toHaveValue('t')
    expect(await showingHint()).toBe(false)
    await expect(address).toHaveCSS('color', styles.text)
    await expect(address).toHaveCSS('font', styles.font)
    await address.clear()
    expect(await showingHint()).toBe(true)
    await address.press('Tab')
    await expect(address).toHaveValue('')
    for (const field of ['workdir', 'rundir']) {
      const directory = worker.getByLabel(field, { exact: true })
      await directory.fill(info.outputPath('worker', field))
      await directory.press('Tab')
    }
    const check = settings.getByRole('button', { name: 'Check', exact: true })
    const local = settings.locator('summary').filter({ hasText: /^local/ })
    await local.locator('span').first().click()
    for (const key of ['workdir', 'rundir']) {
      const entry = local.locator('..').getByLabel(key, { exact: true })
      await entry.fill(info.outputPath('local', key))
      await entry.press('Tab')
    }
    const runs = info.outputPath('worker', 'rundir')
    await settings.getByLabel('runs_directory', { exact: true }).fill(runs)
    await check.click()
    const field = worker.getByLabel('rundir', { exact: true })
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await expect(
      worker.getByText('Choose a directory distinct from runs_directory.')
    ).toBeVisible()
    await field.fill(info.outputPath('other'))
    await field.press('Tab')
    await expect(field).not.toHaveAttribute('aria-invalid')
    await expect(
      readFile(resolve(xdg, 'dealiix/orchestrator.json'))
    ).rejects.toMatchObject({ code: 'ENOENT' })
    await addSection('solver', 'Executable', addExecutable)
    await settings.locator('summary').filter({ hasText: 'solver' }).click()
    const target = settings.getByRole('combobox', {
      name: 'target',
      exact: true,
    })
    await expect(target.locator('option')).toHaveText(['local', 'worker'])
    await target.selectOption('local')
    await expect(
      settings.getByRole('button', {
        name: 'Delete section local',
        exact: true,
      })
    ).toHaveCount(0)
    await settings
      .getByRole('button', { name: 'Rename section worker', exact: true })
      .click()
    const newName = settings.getByRole('textbox', { name: 'New section name' })
    await newName.fill('x'.repeat(65))
    await settings.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(settings.getByText(/At most 64 characters/)).toBeVisible()
    await expect(target.locator('option')).toHaveText(['local', 'worker'])
    await newName.fill('compute')
    await settings.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(target.locator('option')).toHaveText(['local', 'compute'])
    await settings
      .getByRole('button', { name: 'Delete section compute', exact: true })
      .click()
    await page
      .locator('#confirm-action')
      .getByRole('button', { name: 'Delete', exact: true })
      .click()
    await expect(target.locator('option')).toHaveText(['local'])
    await expect(target).toHaveValue('local')
  } finally {
    await app.close()
  }
})

test('explains each field from the backend schema', async ({}, info) => {
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      XDG_CONFIG_HOME: info.outputPath('configuration'),
      XDG_STATE_HOME: info.outputPath('state'),
      CORAL_CONFIGURATION: '',
      CORAL_BACKEND_COMMAND: JSON.stringify([resolve('backend/orchestrator')]),
    },
  })
  try {
    const page = await app.firstWindow()
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Backend Settings', exact: true })
      .click()
    const settings = page.locator('#settings-modal')
    const addSection = async (name: string, type: string, under: string) => {
      await settings
        .getByRole('combobox', { name: `Add setting to ${under}`, exact: true })
        .selectOption({ label: type })
      await settings.getByRole('textbox', { name: 'Section name' }).fill(name)
      await settings.getByRole('button', { name: 'Add', exact: true }).click()
    }
    await addSection('local', 'Host', 'Hosts')
    await addSection('solver', 'Executable', 'Executables')
    const solver = settings.locator('summary').filter({ hasText: /^solver/ })
    await expect(solver).toContainText('Executable')
    await solver.locator('span').first().click()

    const about = settings.getByRole('button', {
      name: 'About binary',
      exact: true,
    })
    const help = settings.getByRole('tooltip')
    await expect(help).toHaveCount(0)
    await about.hover()
    await expect(help).toBeVisible()
    await expect(help).toContainText(
      'Absolute path on the selected host to the executable.'
    )
    await expect(help).toContainText('An absolute path, starting with /.')
    await expect(help).toContainText('e.g. /usr/bin/python3')
    await page.mouse.move(0, 0)
    await expect(help).toBeHidden()

    await about.focus()
    await expect(help).toBeVisible()
    await about.press('Escape')
    await expect(help).toBeHidden()

    await expect(
      settings.getByRole('textbox', { name: 'binary', exact: true })
    ).toHaveAttribute('placeholder', 'e.g: /usr/bin/python3')
    const solverEntries = solver.locator('..')
    const palette = solverEntries.getByRole('group', { name: 'Palette' })
    await expect(palette.getByRole('button')).toHaveText([
      /display_name/,
      /palette_section/,
      /palette_subsection/,
      /class_name/,
      /overload_group/,
      /variant_name/,
    ])
    const addDisplayName = palette.getByRole('button', {
      name: 'Add display_name',
    })
    await expect(addDisplayName).toHaveAccessibleDescription(
      'Name shown for this executable in the palette.'
    )
    await addDisplayName.press('Enter')
    await expect(addDisplayName).toHaveCount(0)
    await expect(
      solverEntries.getByRole('textbox', { name: 'display_name' })
    ).toBeFocused()
    const addMpi = solverEntries.getByRole('group', { name: 'MPI' })
    await addMpi.getByRole('button', { name: 'Add mpi_enabled' }).click()
    await expect(
      solverEntries.getByRole('checkbox', { name: 'mpi_enabled' })
    ).toBeChecked()
    await expect(
      solverEntries
        .getByRole('button', { name: 'Add file_target_id' })
        .locator('..')
    ).toHaveAttribute('aria-label', 'Optional settings')
    await expect(
      settings.getByRole('combobox', {
        name: 'Add setting to Executables / solver',
        exact: true,
      })
    ).toHaveCount(0)
    await solverEntries.getByRole('button', { name: 'Add environment' }).click()
    const addVariable = settings.getByRole('combobox', {
      name: 'Add setting to Executables / solver / environment',
      exact: true,
    })
    await expect(
      addVariable.locator('option').filter({ hasText: /^Text$/ })
    ).toHaveCount(1)

    // An argument has no help of its own: no ⓘ, not the tree format's text.
    await solverEntries.getByRole('button', { name: 'Add argv' }).click()
    await settings
      .getByRole('combobox', {
        name: 'Add setting to Executables / solver / argv',
        exact: true,
      })
      .selectOption({ label: 'Text' })
    await settings.getByRole('textbox', { name: 'Parameter name' }).fill('0')
    await settings.getByRole('button', { name: 'Add', exact: true }).click()
    await settings
      .locator('summary')
      .filter({ hasText: /^argv/ })
      .locator('span')
      .first()
      .click()
    await expect(
      settings.getByRole('textbox', { name: '0', exact: true })
    ).toBeVisible()
    await expect(
      settings.getByRole('button', { name: 'About 0', exact: true })
    ).toHaveCount(0)
  } finally {
    await app.close()
  }
})

test('shows the problems beside their fields once Save is pressed', async ({}, info) => {
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      XDG_CONFIG_HOME: info.outputPath('configuration'),
      XDG_STATE_HOME: info.outputPath('state'),
      CORAL_CONFIGURATION: '',
      CORAL_BACKEND_COMMAND: JSON.stringify([resolve('backend/orchestrator')]),
    },
  })
  try {
    const page = await app.firstWindow()
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Backend Settings', exact: true })
      .click()
    const settings = page.locator('#settings-modal')
    const addSection = async (name: string, type: string, under: string) => {
      await settings
        .getByRole('combobox', { name: `Add setting to ${under}`, exact: true })
        .selectOption({ label: type })
      await settings.getByRole('textbox', { name: 'Section name' }).fill(name)
      await settings.getByRole('button', { name: 'Add', exact: true }).click()
    }
    await addSection('local', 'Host', 'Hosts')
    await addSection('solver', 'Executable', 'Executables')
    await settings
      .locator('summary')
      .filter({ hasText: /^solver/ })
      .locator('span')
      .first()
      .click()
    const binary = settings.getByRole('textbox', {
      name: 'binary',
      exact: true,
    })
    // The footer count sits beside its link; section headers have their own.
    const showFirst = settings.getByRole('button', { name: 'Show the first' })
    const count = settings.locator('p').filter({
      has: page.getByRole('button', { name: 'Show the first' }),
    })

    // Nothing is marked while the user fills the new entries in.
    await expect(binary).not.toHaveAttribute('aria-invalid')
    await expect(showFirst).toHaveCount(0)

    await settings
      .getByRole('button', { name: /^Save to / })
      .first()
      .click()
    await expect(binary).toHaveAttribute('aria-invalid', 'true')
    const problemId = await binary.getAttribute('aria-describedby')
    await expect(settings.locator(`[id="${problemId}"]`)).toHaveText(
      'An absolute path, starting with /.'
    )
    const before = Number((await count.textContent())?.match(/\d+/)?.[0])

    // The problems follow the edits: a fixed field loses its message at once.
    await binary.fill('/usr/bin/python3')
    await expect(binary).not.toHaveAttribute('aria-invalid')
    await expect(settings.locator(`[id="${problemId}"]`)).toHaveCount(0)
    await expect(count).toHaveText(new RegExp(`^${before - 1} problems?`))
  } finally {
    await app.close()
  }
})

test('marks the required fields and adds the fields a choice requires', async ({}, info) => {
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      XDG_CONFIG_HOME: info.outputPath('configuration'),
      XDG_STATE_HOME: info.outputPath('state'),
      CORAL_CONFIGURATION: '',
      CORAL_BACKEND_COMMAND: JSON.stringify([resolve('backend/orchestrator')]),
    },
  })
  try {
    const page = await app.firstWindow()
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Backend Settings', exact: true })
      .click()
    const settings = page.locator('#settings-modal')
    const addSection = async (name: string, label: string, under: string) => {
      await settings
        .getByRole('combobox', { name: `Add setting to ${under}`, exact: true })
        .selectOption({ label })
      await settings.getByRole('textbox', { name: 'Section name' }).fill(name)
      await settings.getByRole('button', { name: 'Add', exact: true }).click()
    }
    const section = (name: string) =>
      settings.locator('details').filter({
        has: page
          .locator('summary')
          .filter({ hasText: new RegExp(`^${name}`) }),
      })
    const expand = (name: string) =>
      settings
        .locator('summary')
        .filter({ hasText: new RegExp(`^${name}`) })
        .locator('span')
        .first()
        .click()
    await addSection('local', 'Host', 'Hosts')
    await addSection('solver', 'Executable', 'Executables')
    await expand('solver')

    // An empty required field is marked until it holds a valid value.
    const binary = settings.getByRole('textbox', {
      name: 'binary',
      exact: true,
    })
    const binaryRow = settings.locator('.param-leaf').filter({
      has: page.getByRole('textbox', { name: 'binary', exact: true }),
    })
    await expect(binary).toHaveAttribute('aria-required', 'true')
    await expect(binaryRow.getByText('required', { exact: true })).toBeVisible()
    await binary.fill('/usr/bin/python3')
    await expect(binary).not.toHaveAttribute('aria-required')
    await expect(binaryRow.getByText('required', { exact: true })).toHaveCount(
      0
    )

    // A new output port gains the fields its first type requires...
    await settings
      .getByRole('button', { name: 'Add outputs', exact: true })
      .click()
    await expand('outputs')
    await addSection('result', 'Port', 'Executables / solver / outputs')
    await expand('result')
    // The sections around the port hold its summary too; the port's own is innermost.
    const port = section('result').last()
    await expect(port.getByRole('combobox', { name: 'type' })).toHaveValue(
      'file'
    )
    await expect(port.getByRole('textbox', { name: 'path' })).toHaveAttribute(
      'aria-required',
      'true'
    )

    // ...and those of the type it changes to; the old ones stay.
    await port.getByRole('combobox', { name: 'type' }).selectOption('int')
    await expect(
      port.locator('summary').filter({ hasText: /^from/ })
    ).toHaveCount(1)
    await expect(port.getByRole('textbox', { name: 'path' })).toBeVisible()
  } finally {
    await app.close()
  }
})
