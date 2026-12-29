import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const backend = resolve(import.meta.dirname, '../bin/coral-backend')
export const workspace = resolve(process.argv[2] || '.')
export const work = join(workspace, 'work')
export const runs = join(workspace, 'runs')
export const config = join(workspace, 'backend.config.json')

export function initialize() {
  if (!process.argv[2]) throw Error('Provide a fresh workspace path')
  mkdirSync(workspace, { recursive: true })
  mkdirSync(work)
  mkdirSync(runs)
}

export function profile(Executables, Parameters) {
  const raw = join(workspace, 'settings.json')
  writeFileSync(
    raw,
    JSON.stringify(
      {
        General: { runs_directory: join(workspace, 'records') },
        Hosts: {
          local: {
            connection: 'Local',
            root: workspace,
            directories: { workdir: work, rundir: runs, visualizer_root: runs },
            ...(process.env.VISUALIZER_URL && {
              visualizer_url: process.env.VISUALIZER_URL,
            }),
          },
        },
        Executables,
        'Default node settings': { Parameters },
      },
      null,
      2
    ),
    { flag: 'wx' }
  )
  writeFileSync(config, execFileSync(backend, ['compile-profile', raw]), {
    flag: 'wx',
  })
  console.log(config)
}
