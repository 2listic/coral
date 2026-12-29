import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { work } from './profile.mjs'

export function download(url, filename, sha256) {
  const data = execFileSync('curl', ['-fsSL', '--retry', '3', url], {
    maxBuffer: 8 * 1024 * 1024,
  })
  if (createHash('sha256').update(data).digest('hex') !== sha256)
    throw Error('Unexpected contents for ' + url)
  writeFileSync(join(work, filename), data, { flag: 'wx' })
  return data.toString()
}

// Bind only the case directory. Never pass the Docker socket or parent workspace.
export function run(directory, image, args, platform = []) {
  execFileSync(
    'docker',
    [
      'run',
      '--rm',
      '--network',
      'none',
      ...platform,
      '--env',
      'OMP_NUM_THREADS=1',
      '--env',
      'DEAL_II_NUM_THREADS=1',
      '--mount',
      'type=bind,source=' + directory + ',target=/case',
      '--workdir',
      '/case',
      image,
      ...args,
    ],
    { stdio: 'inherit' }
  )
}

export function solver(node_id, script, image, inputs, path) {
  return {
    kind: 'General executable',
    node_id,
    target: 'local',
    binary: process.execPath,
    argv: [script, image, ...inputs.map((key) => '{inputs.' + key + '}')],
    inputs: Object.fromEntries(inputs.map((key) => [key, { type: 'file' }])),
    outputs: { result: { type: 'file', path } },
  }
}
