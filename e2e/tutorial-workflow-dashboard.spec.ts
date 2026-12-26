import { test } from '@playwright/test'
import { dashboardRun } from './fixtures/workflow-dashboard'
import { manualSnapshot } from './tutorials/manual-snapshot'

test('runs a draft from exposed inputs and keeps the prepared workflow defaults', async ({}, info) => {
  test.skip(!process.env.CORAL_MANUAL_CAPTURE, 'Manual screenshot only')
  const { app, page, panel } = await dashboardRun(info)
  try {
    await manualSnapshot(page, 'dashboard-run-succeeded', panel)
  } finally {
    await app.close()
  }
})
