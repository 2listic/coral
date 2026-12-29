import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { createInterface } from 'node:readline'
import type { TestInfo } from '@playwright/test'

export async function startPythonBridge(
  info: TestInfo,
  origin: string,
  mode: 'fixed' | 'demo' | 'editable' | 'workflow' = 'fixed'
) {
  const host = '127.0.0.1'
  const listener = createServer()
  await new Promise<void>((ready, reject) => {
    listener.once('error', reject).listen(0, host, ready)
  })
  const { port } = listener.address() as { port: number }
  await new Promise<void>((ready) => listener.close(() => ready()))

  const profile = JSON.parse(
    await readFile('backends/python/examples/browser-demo.profile.json', 'utf8')
  )
  if (mode === 'workflow') {
    profile.Executables = {}
    profile['Default node settings'].Parameters = {}
  }
  profile.General.runs_directory = info.outputPath('records')
  profile.Hosts.local.directories.workdir = info.outputPath('work')
  profile.Hosts.local.directories.rundir = info.outputPath('runs')
  await mkdir(profile.Hosts.local.directories.workdir, { recursive: true })
  const config = info.outputPath('profile.json')
  await writeFile(config, JSON.stringify(profile))
  const compiled = info.outputPath('backend.config.json')
  await writeFile(
    compiled,
    execFileSync('python3', [
      'backends/python/src/orchestrator',
      'compile-profile',
      config,
    ])
  )

  const endpoint = `http://${host}:${port}/exchange`
  const bridge = spawn(
    'python3',
    [
      'tools/coral-serve/coral-serve',
      '--origin',
      origin,
      '--port',
      String(port),
      '--configuration',
      compiled,
      '--',
      'python3',
      'backends/python/src/orchestrator',
      '--service-mode',
      mode,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  )
  const output = createInterface({ input: bridge.stdout })
  const ready = new Promise<string>((resolve, reject) => {
    bridge.once('error', reject)
    bridge.once('exit', (code) =>
      reject(new Error(`The connector exited (${code})`))
    )
    output.on('line', (line) => {
      const prefix = 'Session token: '
      if (line.startsWith(prefix)) resolve(line.slice(prefix.length))
    })
  })
  bridge.stderr.resume()
  return {
    endpoint,
    port,
    ready,
    async close() {
      output.close()
      if (bridge.exitCode === null && bridge.signalCode === null) {
        bridge.kill()
        await once(bridge, 'exit')
      }
    },
  }
}
