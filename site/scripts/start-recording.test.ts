import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

// start-recording.mjs listens to the Playwright recorder through a private
// context method. A Playwright upgrade can remove it. Fail here, not when
// someone records a tutorial.
describe('tutorial recorder bridge', () => {
  it('is still provided by the installed Playwright', () => {
    const require = createRequire(import.meta.url)
    // The package exports hide lib/, so locate it from the entry point.
    const root = dirname(require.resolve('playwright-core'))
    const core = join(root, 'lib/coreBundle.js')
    const version = JSON.parse(
      readFileSync(join(root, 'package.json'), 'utf8')
    ).version
    expect(
      readFileSync(core, 'utf8'),
      `Playwright ${version} no longer has _enableRecorder; update site/scripts/start-recording.mjs`
    ).toContain('_enableRecorder')
  })
})
