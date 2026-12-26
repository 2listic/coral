import {
  _electron as electron,
  expect,
  type TestInfo,
  type ElectronApplication,
  type Page,
} from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { pinNodesPanel, simulateDragToCanvas } from '../helpers'

export async function launchRun(
  info: TestInfo,
  visualizer = 'http://127.0.0.1:8008',
  vtkPath = 'run/dataset.vtu'
) {
  const helper = info.outputPath('backend.cjs')
  const profile = info.outputPath('backend.config.json')
  const preset = info.outputPath('preset.json')
  await mkdir(dirname(profile), { recursive: true })
  await writeFile(profile, '{}')
  await writeFile(
    preset,
    JSON.stringify({ settings: { urlVisualizer: visualizer } })
  )
  await writeFile(
    helper,
    `
    const fs = require('node:fs')
    const request = JSON.parse(fs.readFileSync(0, 'utf8'))
    const { version, operation } = request
    if (process.argv.slice(2).join(' ') !== 'exchange') throw Error('Expected exchange without a configuration option')
    const profilePath = process.env.TEST_RUN_STATE
    const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'))
    const configuration_digest = ''
    const registry_digest = 'sha256:' + '2'.repeat(64)
    const source = 'run-' + '3'.repeat(32)
    const replay = 'run-' + '4'.repeat(32)
    const mesh = { name: 'mesh', type: 'Mesh' }
    const completed = { 0: { qualified_id: '0', state: 'succeeded' }, 1: { qualified_id: '1', state: 'succeeded' } }
    const status = (run_id, state, extra = {}) => ({ run_id, revision: state === 'cancelled' ? 4 : 1 + (extra.scheduling?.revision ?? 0), state, nodes: {}, ...extra })
    let result
    let error
    switch (operation) {
      case 'describe':
        result = { __backend: { id: 'independent', version: 'test', configuration_digest, registry_digest,
          operations: profile.operations ?? ['describe', 'validate', 'submit', 'outputs', 'status', 'export_run_bash', 'replay', 'cancel', 'pause', 'resume'] },
          GenerateMesh: { type: 'GenerateMesh', display_name: 'Generate mesh', node_type: 'void_function',
            inputs: {}, outputs: { mesh } },
          InspectMesh: { type: 'InspectMesh', display_name: 'Inspect mesh', node_type: 'void_function',
            inputs: { mesh }, outputs: {} },
          SolveFlow: { type: 'SolveFlow', display_name: 'Solve flow', node_type: 'void_function',
            inputs: { mesh }, outputs: { flow: { name: 'flow', type: 'VTU' } } },
        }
        break
      case 'validate':
      case 'submit': {
        if (request.network.registry !== 'independent' || request.configuration_digest !== configuration_digest || request.registry_digest !== registry_digest)
          throw Error('Expected the root workflow and both revisions')
        const { nodes, edges } = request.network.workflow
        const [edge] = Object.values(edges)
        if (Object.keys(nodes).length !== 2 || Object.keys(edges).length !== 1 ||
            nodes[edge.source.node].type !== 'GenerateMesh' || nodes[edge.target.node].type !== 'SolveFlow' ||
            edge.source.port !== 'mesh' || edge.target.port !== 'mesh')
          throw Error('Expected the mesh generator connected to the flow solver')
        if (operation === 'submit') result = status(source, 'succeeded', { nodes: completed })
        else if (profile.reject) error = { code: 'invalid_network', message: 'Rejected by backend' }
        else result = { valid: true }
        break
      }
      case 'outputs':
        if (request.run_id !== source) throw Error('Expected the latest run')
        result = { run_id: source, outputs: { '1': [
          { name: 'results/flow.vtu', media_type: 'application/vnd.vtk', view_path: ${JSON.stringify(vtkPath)} },
          { name: 'result.pvsm', media_type: 'application/vnd.paraview.state+xml', view_path: 'run/scene.pvsm' },
        ] } }
        break
      case 'export_run_bash':
        if (request.run_id !== source) throw Error('Expected the successful source run')
        result = { run_id: source, script: 'echo recorded' }
        break
      case 'replay':
        if (request.run_id !== source) throw Error('Expected the successful source run')
        result = status(replay, 'running', { source_run_id: source, scheduling: { revision: 0, state: 'active' } })
        break
      case 'pause':
      case 'resume':
        if (request.run_id !== replay) throw Error('Expected the same replayed run')
        profile.scheduling = operation === 'pause'
          ? { revision: 1, state: 'paused' }
          : { revision: 2, state: 'active' }
        fs.writeFileSync(profilePath, JSON.stringify(profile))
        result = status(replay, 'running', { scheduling: profile.scheduling })
        break
      case 'cancel':
        if (request.run_id !== replay) throw Error('Expected the replayed run')
        profile.cancelled = true
        fs.writeFileSync(profilePath, JSON.stringify(profile))
        result = status(replay, 'cancelled')
        break
      case 'status':
        result = request.run_id === source ? status(source, 'succeeded', { nodes: completed }) : status(replay,
          profile.cancelled ? 'cancelled' : 'running',
          profile.cancelled ? {} : { scheduling: profile.scheduling ?? { revision: 0, state: 'active' } })
        break
    }
    console.log(JSON.stringify(error ? { version, operation, error } : { version, operation, result }))
    `
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
      CORAL_CONFIGURATION: profile + '.unused',
      TEST_RUN_STATE: profile,
      CORAL_SETTINGS_PRESET: preset,
    },
  })
  return { app, profile }
}

export async function runScene(
  app: ElectronApplication,
  page: Page,
  visualizer = 'http://127.0.0.1:8008'
) {
  await pinNodesPanel(page)
  await page.getByTitle('Settings', { exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Backend Settings', exact: true })
  ).toHaveCount(0)
  await page.getByTitle('Settings', { exact: true }).click()
  const checkExternalLinks = (expected: string[]) =>
    app.evaluate(
      ({ ipcMain }, { origin, expected }) => {
        ipcMain.removeHandler('open-external-url')
        ipcMain.handle('open-external-url', (_event, link: string) => {
          const url = new URL(link)
          const success =
            url.origin === origin &&
            url.pathname === '/api/open' &&
            url.searchParams.get('file') === expected.shift()
          return { success, error: success ? undefined : link }
        })
      },
      { origin: visualizer, expected }
    )
  const latestRun = page.getByTitle('Latest run', { exact: true })
  const action = (name: string) =>
    page.getByRole('button', { name, exact: true })
  const canvas = page.getByTestId('flow-canvas')
  const nodes = canvas.locator('.svelte-flow__node')
  const generator = page
    .getByTestId('sidebar-node')
    .filter({ hasText: 'Generate mesh' })
  await expect(generator).toBeVisible()
  await simulateDragToCanvas(page, generator)
  // The first node is centered automatically. Leave room to its right.
  const pane = canvas.locator('.svelte-flow__pane')
  await nodes.hover()
  const box = await nodes.boundingBox()
  if (!box) throw new Error('Expected the mesh generator on the canvas')
  await page.mouse.move(box.x + box.width / 2, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x - 100, box.y + 20, { steps: 20 })
  await page.mouse.up()
  const output = nodes.locator('.svelte-flow__handle-right')
  await expect(output).toBeVisible()
  return { checkExternalLinks, latestRun, action, canvas, nodes, output, pane }
}
