import { test } from '@playwright/test'
import { manualSnapshot } from './tutorials/manual-snapshot'
import { waitForToasts } from './helpers'
import { tutorial } from './tutorials/capture'
import {
  cases,
  backendDestination,
} from './fixtures/backend-settings-destination'

for (const example of cases) {
  if (!example.withFile) continue
  const { label, destination } = example
  test(label, async ({}, info) => {
    test.skip(
      !process.env.CORAL_TUTORIAL_DIR && !process.env.CORAL_MANUAL_CAPTURE,
      'Documentation capture only'
    )
    const {
      app,
      page,
      sshHost,
      check,
      setLimit,
      checkDraft,
      saveDraft,
      button,
      save,
    } = await backendDestination(info, example)
    try {
      await page.setViewportSize({ width: 1360, height: 1080 })
      await waitForToasts(page)
      if (sshHost) await manualSnapshot(page, 'remote-setup-ssh-host', sshHost)
      await setLimit()
      const clip = tutorial(`save-backend-${destination}`)
      await clip.step(page, 'Check the changes before saving.', {
        target: check,
      })
      await checkDraft()
      await clip.step(page, `Choose ${button} as the destination.`, {
        target: save,
      })
      await saveDraft()
      await clip.step(
        page,
        destination === 'file'
          ? 'The selected backend settings file is updated.'
          : 'The profile is attached to the workflow.'
      )
      await clip.finish()
    } finally {
      await app.close()
    }
  })
}
