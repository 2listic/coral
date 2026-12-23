import { tutorial } from './tutorials/capture'
import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

test('frontend settings validate, persist and switch the root backend', async ({}, info) => {
  const clip = tutorial('configure-backend')
  const helper = info.outputPath('backend.cjs')
  const initial = info.outputPath('initial.json')
  const alternative = info.outputPath('alternative.json')
  const invalid = info.outputPath('invalid.json')
  const imported = info.outputPath('frontend-settings.json')
  const userData = info.outputPath('userdata')
  await mkdir(dirname(helper), { recursive: true })
  await Promise.all([
    writeFile(initial, '{"id":"initial"}'),
    writeFile(alternative, '{"id":"alternative"}'),
    writeFile(invalid, '{"error":true}'),
    writeFile(
      helper,
      `
      const fs = require('node:fs')
      const { version, operation } = JSON.parse(fs.readFileSync(0, 'utf8'))
      const { id, error } = process.argv[2] === '--configuration'
        ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) : { id: 'initial' }
      if (operation !== 'describe') throw Error('Expected backend describe')
      const configuration_digest = 'sha256:' + '1'.repeat(64)
      const registry_digest = 'sha256:' + (id === 'initial' ? '2' : '3').repeat(64)
      const result = {
        __backend: { id: 'settings-test', version: 'test', configuration_digest, registry_digest, operations: ['describe', 'configure'], configuration: {}, configuration_file: true },
        [id + '::Check']: {
          type: id + '::Check', node_type: 'void_function', inputs: {}, outputs: {},
          display_name: 'Check', class_name: id,
        },
      }
      console.log(JSON.stringify(error ? {
        version, operation, error: { code: 'bad_profile', message: 'Invalid backend profile' },
      } : { version, operation, result }))
    `
    ),
  ])
  const launch = () =>
    electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: userData,
        DEALIIX_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
        DEALIIX_CONFIGURATION: initial,
      },
    })
  const app = await launch()
  try {
    const page = await app.firstWindow()
    const settings = page.locator('#frontend-settings-modal')
    const initialPalette = page.locator(
      '[data-testid=sidebar-node-class][data-class-name=Initial]'
    )
    const alternativePalette = page.locator(
      '[data-testid=sidebar-node-class][data-class-name=Alternative]'
    )
    await expect(initialPalette).toBeVisible()
    await clip.pinNodesPanel(page)
    const settingsButton = page.getByTitle('Settings', { exact: true })
    await clip.step(page, 'Open Settings.', { target: settingsButton })
    await settingsButton.click()
    await expect(settings).toBeHidden()
    const menu = page.getByRole('menu')
    await expect(
      menu.getByRole('button', { name: 'Backend Settings', exact: true })
    ).toBeVisible()
    const frontendSettings = menu.getByRole('button', {
      name: 'Frontend Settings',
      exact: true,
    })
    await clip.step(page, 'Choose Frontend Settings.', {
      target: frontendSettings,
    })
    await frontendSettings.click()
    await expect(
      settings.getByRole('heading', { name: 'Frontend Settings' })
    ).toBeVisible()
    const backendProfile = settings.getByRole('textbox', {
      name: 'Backend configuration file',
    })
    await expect(backendProfile).toHaveValue(initial)
    await backendProfile.fill(invalid)
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(settings.getByRole('alert')).toContainText(
      'Invalid backend profile'
    )
    await expect(initialPalette).toBeVisible()
    await expect(
      readFile(info.outputPath('userdata', 'frontend.config.json'))
    ).rejects.toHaveProperty('code', 'ENOENT')

    const draft = await page.evaluate(
      async () => (await window.electron.frontendSettings.get()).configuration
    )
    draft['Backend configuration file'].value = alternative
    draft.Theme.value = 'dark'
    // Import saved settings from before the duration unit changed.
    for (const kind of ['Success', 'Error'] as const) {
      delete draft[`${kind} notification duration (ms)`]
      draft[`${kind} notification duration (s)`] = {
        value: kind === 'Success' ? '2' : '',
        default_value: '',
        documentation: 'Duration in seconds.',
        pattern: '[Anything]',
        pattern_description: '[Anything]',
      }
    }
    draft.Shortcuts = {}
    draft.Presentation = {
      'Show preview': {
        value: 'true',
        default_value: 'false',
        documentation: '',
        editor: { kind: 'boolean' },
      },
      View: {
        value: 'Detail',
        default_value: 'Overview',
        documentation: '',
        editor: { kind: 'selection', choices: ['Overview', 'Detail'] },
      },
    }
    draft.Notes = {
      value: 'First line\nSecond line',
      default_value: '',
      documentation: '',
      editor: { kind: 'multiline' },
    }
    await writeFile(imported, JSON.stringify(draft))
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      })
    }, imported)
    await settings.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(settings).toBeHidden()
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Import settings from file' })
      .click()
    await expect(backendProfile).toHaveValue(alternative)
    await expect(settings.getByRole('combobox', { name: 'Theme' })).toHaveValue(
      'dark'
    )
    const successDuration = settings.getByRole('textbox', {
      name: 'Success notification duration (ms)',
    })
    const errorDuration = settings.getByRole('textbox', {
      name: 'Error notification duration (ms)',
    })
    await expect(successDuration).toHaveValue('2000')
    await expect(errorDuration).toHaveValue('')
    await successDuration.fill('5')
    await errorDuration.fill('20')
    await expect(initialPalette).toBeVisible()
    await clip.step(page, 'Check the Backend configuration file and save.', {
      target: backendProfile,
      seconds: 3,
    })
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(settings).toBeHidden()
    await expect(alternativePalette).toBeVisible()
    await clip.step(
      page,
      'The palette now shows nodes from the selected backend.'
    )
    await clip.finish()
    await expect(initialPalette).toHaveCount(0)
    await expect(page.locator('html')).toHaveClass('dark')
    const saved = JSON.parse(
      await readFile(
        info.outputPath('userdata', 'frontend.config.json'),
        'utf8'
      )
    )
    expect(saved['Backend configuration file'].value).toBe(alternative)
    expect(saved.Theme.value).toBe('dark')
    expect(saved['Success notification duration (ms)'].value).toBe('5')
    expect(saved['Error notification duration (ms)'].value).toBe('20')
    expect(saved).not.toHaveProperty('Success notification duration (s)')
    expect(saved).not.toHaveProperty('Error notification duration (s)')

    await page.getByTitle('Settings', { exact: true }).click()
    await menu
      .getByRole('button', { name: 'Frontend Settings', exact: true })
      .click()
    const root = settings.getByRole('combobox', {
      name: 'Add setting at top level',
    })
    await expect(root).toBeDisabled()
    const heading = settings
      .locator('summary')
      .filter({ hasText: 'Presentation' })
    await expect(
      heading.getByRole('button', { name: 'Delete section Presentation' })
    ).toBeVisible()
    await expect(
      heading.getByRole('combobox', { name: 'Add setting to Presentation' })
    ).toBeDisabled()
    await expect(
      settings.getByRole('button', { name: 'Delete parameter Theme' })
    ).toHaveCount(0)
    await settings
      .getByRole('button', { name: 'Delete parameter Workflow directory' })
      .click()
    await page
      .locator('#confirm-action')
      .getByRole('button', { name: 'Delete', exact: true })
      .click()
    const workflowDirectory =
      'Workflow directory (Text) — Optional directory initially shown by the native workflow file pickers.'
    await expect(root.locator('option')).toHaveText(['+', workflowDirectory])
    await root.selectOption({ label: workflowDirectory })
    await settings.getByRole('button', { name: 'Add', exact: true }).click()
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(settings).toBeHidden()
  } finally {
    await app.close()
  }
  const restarted = await launch()
  try {
    const page = await restarted.firstWindow()
    await expect(
      page.locator(
        '[data-testid=sidebar-node-class][data-class-name=Alternative]'
      )
    ).toBeVisible()
    await expect(page.locator('html')).toHaveClass('dark')
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Frontend Settings', exact: true })
      .click()
    const settings = page.locator('#frontend-settings-modal')
    await expect(
      settings.getByRole('checkbox', { name: 'Show preview' })
    ).toBeChecked()
    await expect(
      settings.getByRole('combobox', { name: 'View', exact: true })
    ).toHaveValue('Detail')
    await expect(settings.getByRole('textbox', { name: 'Notes' })).toHaveValue(
      'First line\nSecond line'
    )
    await expect(
      settings.getByRole('textbox', { name: 'Success notification duration (ms)' })
    ).toHaveValue('5')
    await expect(
      settings.getByRole('textbox', { name: 'Error notification duration (ms)' })
    ).toHaveValue('20')
  } finally {
    await restarted.close()
  }
})
