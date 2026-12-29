import { test, expect } from '@playwright/test'
import {
  backendDestination,
  cases,
} from './fixtures/backend-settings-destination'
import { waitForToasts } from './helpers'
import { tutorial } from './tutorials/capture'
import { readFile } from 'node:fs/promises'

test('Register a general executable in an execution environment', async ({}, info) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const clip = tutorial('register-executable')
  const { app, page, profile, check, checkDraft, save, saveDraft } =
    await backendDestination(info, cases[2])
  try {
    await page.setViewportSize({ width: 1360, height: 1040 })
    await waitForToasts(page)
    const settings = page.locator('#settings-modal')
    const add = settings.getByRole('combobox', {
      name: 'Add setting to Executables',
      exact: true,
    })
    await clip.step(page, 'Under Programs, choose + and select Program.', {
      target: add,
    })
    await add.selectOption({ label: 'Program' })
    await settings.getByRole('textbox', { name: 'Section name' }).fill('Print')
    const confirm = settings.getByRole('button', { name: 'Add', exact: true })
    await clip.step(page, 'Name the program and click Add.', {
      target: confirm,
    })
    await confirm.click()
    const summary = settings.locator('summary').filter({ hasText: /^Print/ })
    await summary.locator('span').first().click()
    const program = summary.locator('..')
    const kind = program.getByLabel('Program type', { exact: true })
    await kind.selectOption('General executable')
    await kind.evaluate((element) =>
      element.scrollIntoView({ block: 'center' })
    )
    await clip.step(
      page,
      'Choose General executable for a command such as printf.',
      { target: kind }
    )
    await program
      .getByLabel('Execution environment', { exact: true })
      .selectOption('local')
    const binary = program.getByLabel('Executable', { exact: true })
    await binary.fill('printf')
    await binary.press('Tab')
    await clip.step(
      page,
      'Enter a command on PATH or a path to the executable.',
      { target: binary }
    )
    await clip.step(page, 'Check the draft before saving it.', {
      target: check,
    })
    await checkDraft()
    await clip.step(
      page,
      'Save the program to the selected backend settings file.',
      { target: save }
    )
    await saveDraft()
    const { configuration } = JSON.parse(await readFile(profile, 'utf8'))
    expect(configuration.Executables.Print).toMatchObject({
      kind: { value: 'General executable' },
      target: { value: 'local' },
      binary: { value: 'printf' },
    })
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const reply = await window.electron.workflow.exchange({
            version: 1,
            operation: 'describe',
          })
          return (
            'result' in reply &&
            reply.operation === 'describe' &&
            'orchestrator::Print' in reply.result
          )
        })
      )
      .toBe(true)
    await clip.step(page, 'The backend now offers Print as a workflow node.')
    await clip.finish()
  } finally {
    await app.close()
  }
})
