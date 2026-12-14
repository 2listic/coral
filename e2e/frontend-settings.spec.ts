import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

test('frontend settings validate, persist and switch the root backend', async ({}, info) => {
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
    await page.getByTitle('Settings', { exact: true }).click()
    await expect(settings).toBeHidden()
    const menu = page.getByRole('menu')
    await expect(
      menu.getByRole('button', { name: 'Backend Settings', exact: true })
    ).toBeVisible()
    await menu
      .getByRole('button', { name: 'Frontend Settings', exact: true })
      .click()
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
    await expect(initialPalette).toBeVisible()
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(settings).toBeHidden()
    await expect(alternativePalette).toBeVisible()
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

    await page.getByTitle('Settings', { exact: true }).click()
    await menu
      .getByRole('button', { name: 'Frontend Settings', exact: true })
      .click()
    const root = settings.getByRole('combobox', {
      name: 'Add setting at top level',
    })
    await expect(root.locator('option')).toHaveText([
      '+',
      'Section',
      'Bool',
      'Integer',
      'Double',
      'Text',
      'Multiline text',
      'File name',
      'Directory name',
      'Selection',
    ])
    await root.selectOption('section')
    await settings
      .getByRole('textbox', { name: 'Section name', exact: true })
      .fill('Presentation')
    const add = settings.getByRole('button', { name: 'Add', exact: true })
    await add.click()
    const heading = settings
      .locator('summary')
      .filter({ hasText: 'Presentation' })
    await expect(
      heading.getByRole('button', { name: 'Delete section Presentation' })
    ).toBeVisible()
    const presentation = heading.getByRole('combobox', {
      name: 'Add setting to Presentation',
    })
    await presentation.selectOption('bool')
    const parameterName = settings.getByRole('textbox', {
      name: 'Parameter name',
      exact: true,
    })
    await parameterName.fill('Show preview')
    await add.click()
    await settings
      .getByRole('checkbox', { name: 'Show preview' })
      .press('Space')

    await presentation.selectOption('selection')
    await parameterName.fill('View')
    await settings
      .getByRole('textbox', { name: 'Choice 1', exact: true })
      .fill('Overview')
    await settings.getByRole('button', { name: 'Add choice' }).click()
    await settings
      .getByRole('textbox', { name: 'Choice 2', exact: true })
      .fill('Detail')
    await add.click()
    await settings
      .getByRole('combobox', { name: 'View', exact: true })
      .selectOption('Detail')

    await root.selectOption('multiline')
    await parameterName.fill('Notes')
    await add.click()
    await settings
      .getByRole('textbox', { name: 'Notes' })
      .fill('First line\nSecond line')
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
  } finally {
    await restarted.close()
  }
})
