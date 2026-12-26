import {
  _electron as electron,
  type Page,
  type TestInfo,
} from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export async function frontendSetup(info: TestInfo) {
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
        CORAL_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
        CORAL_CONFIGURATION: initial,
      },
    })
  return { launch, initial, alternative, invalid, imported }
}
export function frontendFields(page: Page) {
  const settings = page.locator('#frontend-settings-modal')
  const initialPalette = page.locator(
    '[data-testid=sidebar-node-class][data-class-name=Initial]'
  )
  const alternativePalette = page.locator(
    '[data-testid=sidebar-node-class][data-class-name=Alternative]'
  )
  const settingsButton = page.getByTitle('Settings', { exact: true })
  const menu = page.getByRole('menu')
  const frontendSettings = menu.getByRole('button', {
    name: 'Frontend Settings',
    exact: true,
  })
  const backendProfile = settings.getByRole('textbox', {
    name: 'Backend configuration file',
  })
  return {
    settings,
    initialPalette,
    alternativePalette,
    settingsButton,
    menu,
    frontendSettings,
    backendProfile,
  }
}
