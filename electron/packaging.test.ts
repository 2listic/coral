import { createRequire } from 'node:module'
import { expect, test } from 'vitest'

const { packagerConfig } = createRequire(import.meta.url)('../forge.config.cjs')
const ignored = (path: string) =>
  packagerConfig.ignore.some((rule: RegExp) => rule.test(path))

test('Forge can reach the desktop entry points and runtime assets', () => {
  for (const file of [
    'package.json',
    'dist/index.html',
    'dist/assets/index.js',
    'dist-electron/electron/main.js',
    'dist-electron/electron/preload.js',
    'dist-electron/tools/workflow-mcp/managed.mjs',
    'electron/assets/coral-orange.png',
    'schemas/workflow-v1.schema.json',
    'schemas/desktop/frontend-settings.schema.json',
    'node_modules/node-pty/lib/index.js',
  ]) {
    let path = ''
    for (const segment of file.split('/')) {
      path += '/' + segment
      expect(ignored(path), path).toBe(false)
    }
  }
  expect(packagerConfig.prune).not.toBe(false)
})

test('Forge ignores local files, lookalike directories and development artifacts', () => {
  for (const path of [
    '/.env',
    '/local_runs',
    '/new-directory',
    '/backend',
    '/dist-backup',
    '/dist-electron/electron/main.js.map',
    '/dist-electron/electron/packaging.test.js',
    '/electron/main.ts',
    '/electron/assets/private.txt',
    '/schemas/examples',
    '/schemas/desktop/.env.local',
    '/node_modules/.cache',
  ]) {
    expect(ignored(path), path).toBe(true)
  }
})
