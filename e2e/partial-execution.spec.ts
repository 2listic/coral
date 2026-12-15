import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('aborts locally and submits the accepted preflight offer', async ({}, info) => {
  const profile = info.outputPath('profile.json')
  await mkdir(dirname(profile), { recursive: true })
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: {
        Greeting: {
          value: 'hello',
          default_value: 'hello',
          documentation: '',
          pattern: '[Anything]',
          pattern_description: '',
        },
      },
    })
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      DEALIIX_CONFIGURATION: profile,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('sidebar-node').first()).toBeVisible()
    await app.evaluate(({ ipcMain }) => {
      const requests: string[] = []
      ipcMain.removeHandler('workflow:exchange')
      ipcMain.handle('workflow:exchange', (_event, req) => {
        requests.push(req.accept_partial ?? req.operation)
        if (!req.accept_partial)
          return {
            version: 1,
            operation: req.operation,
            error: {
              code: 'partial_execution_available',
              message: 'Remote solver unavailable',
              partial: {
                unavailable: [['simulation', 'solver']],
                token: 'offer-1',
              },
            },
          }
        if (req.accept_partial !== 'offer-1') throw Error('Wrong offer')
        return {
          version: 1,
          operation: 'submit',
          result: {
            run_id: 'run-' + '1'.repeat(32),
            revision: 1,
            state: 'succeeded',
            nodes: {},
          },
        }
      })
      Object.assign(globalThis, { partialRequests: requests })
    })
    for (const [action, choice] of [
      ['Validate graph', 'Abort'],
      ['Run new job', 'Proceed'],
    ]) {
      await page.getByTitle('Run', { exact: true }).click()
      await page.getByRole('button', { name: action, exact: true }).click()
      await expect(
        page.getByText('simulation / solver', { exact: false })
      ).toBeVisible()
      await page.getByRole('button', { name: choice, exact: true }).click()
    }
    await expect
      .poll(() =>
        app.evaluate(() => Reflect.get(globalThis, 'partialRequests'))
      )
      .toEqual(['validate', 'submit', 'offer-1'])
  } finally {
    await app.close()
  }
})
