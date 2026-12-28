import { _electron as electron, expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  cases,
  backendDestination,
} from './fixtures/backend-settings-destination'

for (const example of cases) {
  const { destination, label } = example
  test(label, async ({}, info) => {
    const {
      app,
      network,
      profile,
      implicitFile,
      menu,
      setLimit,
      checkDraft,
      saveDraft,
    } = await backendDestination(info, example)
    try {
      await setLimit()
      await checkDraft()
      await saveDraft()

      const saved = () => readFile(network, 'utf8').then(JSON.parse)
      if (destination === 'file') {
        expect(
          (await readFile(profile, 'utf8').then(JSON.parse)).configuration
            .General.max_parallel_stages.value
        ).toBe('3')
        await menu('File', 'Save')
        await expect
          .poll(async () => (await saved()).backend_configuration?.path)
          .toBe('desktop.json')
      } else {
        await expect
          .poll(
            async () =>
              (await saved()).backend_configuration?.configuration.General
                .max_parallel_stages.value
          )
          .toBe('3')
        expect(
          (await readFile(profile, 'utf8').then(JSON.parse)).configuration
            .General.max_parallel_stages.value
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

test('saves JSON reader defaults and an unlimited stage count', async ({}, info) => {
  const { app, page, network, checkDraft, saveDraft } =
    await backendDestination(info, cases[0])
  try {
    const settings = page.locator('#settings-modal')
    await expect(
      settings.getByText('json_selection_choices', { exact: true })
    ).toHaveCount(0)
    await settings
      .getByLabel('Maximum parallel stages', { exact: true })
      .fill('0')
    const defaults = settings.locator('details').filter({
      has: page.getByText('Default node settings', { exact: true }),
    })
    await defaults.getByText('Read JSON field', { exact: true }).click()
    await defaults.getByLabel('JSON Pointer', { exact: true }).fill('/solver')
    await defaults
      .getByLabel('Selection choices', { exact: true })
      .fill('["CG","LU"]')
    await checkDraft()
    await saveDraft()
    await expect
      .poll(
        async () =>
          (await readFile(network, 'utf8').then(JSON.parse))
            .backend_configuration?.configuration
      )
      .toMatchObject({
        General: { max_parallel_stages: { value: '0' } },
        'Default node settings': {
          Parameters: { Parameters: {} },
          'Read JSON field': {
            pointer: { value: '/solver' },
            selection_choices: { value: '["CG","LU"]' },
          },
        },
      })
  } finally {
    await app.close()
  }
})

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
      CORAL_BACKEND_COMMAND: JSON.stringify([
        resolve('backends/python/src/orchestrator'),
      ]),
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
    await expect(addExecutable).toBeEnabled()
    await addSection('local', 'Execution environment')
    await expect(addExecutable).toBeEnabled()
    await addSection('worker', 'Execution environment')
    const workerSummary = settings
      .locator('summary')
      .filter({ hasText: /^worker/ })
    await workerSummary.locator('span').first().click()
    const worker = workerSummary.locator('..')
    await worker.getByLabel('Connection', { exact: true }).selectOption('SSH')
    const address = worker.getByLabel('SSH address', { exact: true })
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
    await address.fill('cluster.example.org')
    await worker.getByLabel('Root directory', { exact: true }).fill('/data')
    const check = settings.getByRole('button', { name: 'Check', exact: true })
    const local = settings.locator('summary').filter({ hasText: /^local\b/ })
    await local.locator('span').first().click()
    const field = local
      .locator('..')
      .getByLabel('Root directory', { exact: true })
    await field.fill('relative')
    await check.click()
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await field.fill(info.outputPath('other'))
    await field.press('Tab')
    await expect(field).not.toHaveAttribute('aria-invalid')
    await expect(
      readFile(resolve(xdg, 'dealiix/orchestrator.json'))
    ).rejects.toMatchObject({ code: 'ENOENT' })
    await addSection('solver', 'Program', addExecutable)
    await settings.locator('summary').filter({ hasText: 'solver' }).click()
    const target = settings.getByRole('combobox', {
      name: 'Execution environment',
      exact: true,
    })
    await expect(target.locator('option')).toHaveText([
      'localhost',
      'local',
      'worker',
    ])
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
    await expect(target.locator('option')).toHaveText([
      'localhost',
      'local',
      'worker',
    ])
    await newName.fill('compute')
    await settings.getByRole('button', { name: 'Rename', exact: true }).click()
    await expect(target.locator('option')).toHaveText([
      'localhost',
      'local',
      'compute',
    ])
    await settings
      .getByRole('button', { name: 'Delete section compute', exact: true })
      .click()
    await page
      .locator('#confirm-action')
      .getByRole('button', { name: 'Delete', exact: true })
      .click()
    await expect(target.locator('option')).toHaveText(['localhost', 'local'])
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
      CORAL_BACKEND_COMMAND: JSON.stringify([
        resolve('backends/python/src/orchestrator'),
      ]),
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
    await addSection('local', 'Execution environment', 'Hosts')
    await addSection('solver', 'Program', 'Executables')
    const solver = settings.locator('summary').filter({ hasText: /^solver/ })
    await expect(solver).toContainText('Program')
    await solver.locator('span').first().click()

    const about = settings.getByRole('button', {
      name: 'About binary',
      exact: true,
    })
    const help = settings.getByRole('tooltip')
    await expect(help).toHaveCount(0)
    await about.evaluate((element) =>
      element.scrollIntoView({ block: 'center' })
    )
    await about.hover()
    await expect(help).toBeVisible()
    await expect(help).toContainText(
      'Command on PATH, absolute path, or path relative to the environment root.'
    )
    await expect(help).toContainText(
      'Enter a command, absolute path or path relative to the environment root.'
    )
    await expect(help).toContainText('e.g. printf')
    await page.mouse.move(0, 0)
    await expect(help).toBeHidden()

    await about.focus()
    await expect(help).toBeVisible()
    await about.press('Escape')
    await expect(help).toBeHidden()

    await expect(
      settings.getByRole('textbox', { name: 'Executable', exact: true })
    ).toHaveAttribute('placeholder', 'e.g: printf')
    const solverEntries = solver.locator('..')
    const palette = solverEntries.getByRole('group', { name: 'Palette' })
    await expect(palette.getByRole('button')).toHaveText([
      /Display name/,
      /Palette section/,
      /Palette subsection/,
      /Class name/,
      /Overload group/,
      /Variant name/,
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
      solverEntries.getByRole('textbox', { name: 'Display name' })
    ).toBeFocused()
    const addMpi = solverEntries.getByRole('group', { name: 'MPI' })
    await addMpi.getByRole('button', { name: 'Add mpi_enabled' }).click()
    await expect(
      solverEntries.getByRole('checkbox', { name: 'MPI enabled' })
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
    await solverEntries
      .getByRole('button', { name: 'Add environment', exact: true })
      .click()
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
      .filter({ hasText: /Command arguments/ })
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
      CORAL_BACKEND_COMMAND: JSON.stringify([
        resolve('backends/python/src/orchestrator'),
      ]),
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
    await addSection('local', 'Execution environment', 'Hosts')
    await addSection('solver', 'Program', 'Executables')
    await settings
      .locator('summary')
      .filter({ hasText: /^solver/ })
      .locator('span')
      .first()
      .click()
    const binary = settings.getByRole('textbox', {
      name: 'Executable',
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
      'Enter a command, absolute path or path relative to the environment root.'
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
      CORAL_BACKEND_COMMAND: JSON.stringify([
        resolve('backends/python/src/orchestrator'),
      ]),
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
    await addSection('local', 'Execution environment', 'Hosts')
    await addSection('solver', 'Program', 'Executables')
    await expand('solver')

    // An empty required field is marked until it holds a valid value.
    const binary = settings.getByRole('textbox', {
      name: 'Executable',
      exact: true,
    })
    const binaryRow = settings.locator('.param-leaf').filter({
      has: page.getByRole('textbox', { name: 'Executable', exact: true }),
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
    await expand('Outputs')
    await addSection('result', 'Port', 'Executables / solver / outputs')
    await expand('result')
    // The sections around the port hold its summary too; the port's own is innermost.
    const port = section('result').last()
    await expect(port.getByRole('combobox', { name: 'Port type' })).toHaveValue(
      'file'
    )
    await expect(
      port.getByRole('textbox', { name: 'File path' })
    ).toHaveAttribute('aria-required', 'true')

    // ...and those of the type it changes to; the old ones stay.
    await port.getByRole('combobox', { name: 'Port type' }).selectOption('int')
    await expect(
      port.locator('summary').filter({ hasText: /^Scalar output source/ })
    ).toHaveCount(1)
    await expect(port.getByRole('textbox', { name: 'File path' })).toBeVisible()
  } finally {
    await app.close()
  }
})
