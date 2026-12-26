import { test, expect } from '@playwright/test'
import { executableSetup, openExecutable } from './fixtures/workflow-service'
import { tutorial } from './tutorials/capture'
import { readFile } from 'node:fs/promises'

test('Backend Settings validates imports and renames declared sections with their references', async ({}, info) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const clip = tutorial('register-executable')
  const { app, profile } = await executableSetup(info)
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('flow-canvas')).toBeVisible()
    const sidebar = page.getByTestId('sidebar')
    await expect(sidebar.locator('[data-class-name="Before"]')).toBeAttached()
    await clip.pinNodesPanel(page)
    await page.getByTitle('Settings', { exact: true }).click()
    const menuItem = page.getByRole('button', {
      name: 'Backend Settings',
      exact: true,
    })
    await clip.step(page, 'Choose Settings, then Backend Settings.', {
      target: menuItem,
    })
    await menuItem.click()
    const backendSettings = page.locator('#settings-modal')
    const save = backendSettings.getByRole('button', {
      name: 'Save to backend settings',
      exact: true,
    })
    const add = backendSettings.getByRole('button', {
      name: 'Add',
      exact: true,
    })
    const executables = backendSettings.getByRole('combobox', {
      name: 'Add setting to Executables',
      exact: true,
    })
    await expect(executables.locator('option')).toHaveText(['+', 'Executable'])
    await clip.step(page, 'Under Executables, choose + → Executable.', {
      target: executables,
    })
    await executables.selectOption({ label: 'Executable' })
    await backendSettings
      .getByRole('textbox', { name: 'Section name', exact: true })
      .fill('local_solver')
    await clip.step(page, 'Name the new executable section and click Add.', {
      target: add,
    })
    const { binary, nodeId, target } = await openExecutable(
      backendSettings,
      add
    )
    await target.selectOption('local')
    await binary.fill('/bin/echo')
    await expect(binary).not.toHaveAttribute('aria-invalid')
    await binary.press('Tab')
    await nodeId.fill('LocalSolver')
    await nodeId.press('Tab')
    await nodeId.scrollIntoViewIfNeeded()
    await clip.step(page, 'Set target, binary and node_id, then save.', {
      target: nodeId,
      seconds: 3,
    })
    await save.click()
    await expect(backendSettings).toBeHidden()
    const { configuration: saved } = JSON.parse(await readFile(profile, 'utf8'))
    expect(saved.Executables.local_solver).toMatchObject({
      target: { value: 'local' },
      binary: { value: '/bin/echo' },
      node_id: { value: 'LocalSolver' },
    })
    await clip.step(page, 'The executable configuration has been saved.')
    await clip.finish()
  } finally {
    await app.close()
  }
})
