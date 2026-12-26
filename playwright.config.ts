import { defineConfig } from '@playwright/test'
import './e2e/isolated-launch'

export default defineConfig({
  testDir: './e2e',
  testIgnore:
    process.env.CORAL_TUTORIAL_DIR || process.env.CORAL_MANUAL_CAPTURE
      ? []
      : // tutorial-recorder tests the recorder itself during the ordinary suite.
        /[/\\]tutorial-(?!recorder\.spec\.ts$).*\.spec\.ts$/,
  timeout: 60_000,
  workers: 1,
  retries: 1,
  use: {
    video: 'on-first-retry',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
})
