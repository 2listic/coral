import { test, expect } from '@playwright/test'
import { frontendSetup, frontendFields } from './fixtures/frontend-settings'
import { tutorial } from './tutorials/capture'

test('frontend settings validate, persist and switch the root backend', async ({}, info) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const clip = tutorial('configure-backend')
  const { launch, initial, alternative } = await frontendSetup(info)
  const app = await launch()
  try {
    const page = await app.firstWindow()
    const {
      settings,
      initialPalette,
      alternativePalette,
      settingsButton,
      menu,
      frontendSettings,
      backendProfile,
    } = frontendFields(page)
    await expect(initialPalette).toBeVisible()
    await clip.pinNodesPanel(page)
    await clip.step(page, 'Open Settings.', { target: settingsButton })
    await settingsButton.click()
    await expect(settings).toBeHidden()
    await expect(
      menu.getByRole('button', { name: 'Backend Settings', exact: true })
    ).toBeVisible()
    await clip.step(page, 'Choose Frontend Settings.', {
      target: frontendSettings,
    })
    await frontendSettings.click()
    await expect(
      settings.getByRole('heading', { name: 'Frontend Settings' })
    ).toBeVisible()
    await expect(backendProfile).toHaveValue(initial)
    await backendProfile.fill(alternative)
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
  } finally {
    await app.close()
  }
})
