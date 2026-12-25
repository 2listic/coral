import { simulateDragToCanvas } from './helpers'
import { pinNodesPanel, tutorial } from './tutorials/capture'
import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

test('the Run menu uses the root backend operations and their diagnostics', async ({}, info) => {
  const createClip = tutorial('create-connected-node')
  const runClip = tutorial('run-workflow')
  const viewerClip = tutorial('open-vtk')
  const recordRun = runClip.enabled || viewerClip.enabled
  const helper = info.outputPath('backend.cjs')
  const profile = info.outputPath('backend.config.json')
  const preset = info.outputPath('preset.json')
  const { CORAL_TUTORIAL_VISUALIZER_URL: url, CORAL_TUTORIAL_VTK_FILE: file } =
    process.env
  if (viewerClip.enabled && (!url || !file))
    throw new Error(
      'Use npm run tutorials:record -- open-vtk to start Coral Visualizer.'
    )
  const visualizer = viewerClip.enabled
    ? new URL(url!).origin
    : 'http://127.0.0.1:8008'
  const vtkPath = viewerClip.enabled ? file! : 'run/dataset.vtu'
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
  try {
    const page = await app.firstWindow()
    // Keep the run ID and log filename on one line in the collapsed jobs table.
    if (recordRun) await page.setViewportSize({ width: 1600, height: 1000 })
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
    if (!viewerClip.enabled)
      await checkExternalLinks([vtkPath, 'run/scene.pvsm'])
    const run = page.getByTitle('Run', { exact: true })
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
    await createClip.connectPorts(
      page,
      'Drag the mesh output to empty space on the canvas.',
      output,
      pane
    )
    const choice = page.getByRole('combobox', { name: 'Node type' })
    await expect(choice).toBeVisible()
    await createClip.step(page, 'Choose a compatible node for the mesh.', {
      target: choice,
    })
    await choice.selectOption({ label: 'Solve flow (mesh)' })
    await createClip.step(page, 'Click Create to connect Solve flow.', {
      target: action('Create'),
    })
    await action('Create').click()
    await expect(nodes).toHaveCount(2)
    await expect(canvas.locator('.svelte-flow__edge')).toHaveCount(1)
    await page.getByTitle('Layout', { exact: true }).click()
    await createClip.step(page, 'Choose Horizontal to line up the two nodes.', {
      target: action('Horizontal'),
    })
    await action('Horizontal').click()
    const layout = page.getByText('Horizontal graph layout updated')
    await expect(layout).toBeVisible()
    if (recordRun) await expect(layout).toBeHidden({ timeout: 10000 })
    await createClip.frameNodes(canvas, nodes.first(), nodes.last())
    await createClip.step(
      page,
      'The new solver is already connected to the mesh.'
    )
    await createClip.finish()

    await runClip.frameNodes(canvas, nodes.first(), nodes.last())
    await runClip.step(
      page,
      'Check that the mesh output connects to Solve flow.'
    )
    await run.click()
    await expect(action('View latest outputs')).toBeDisabled()
    await expect(action('Export replay script')).toBeDisabled()
    await expect(action('Replay latest run')).toBeDisabled()
    await expect(action('Cancel latest run')).toBeDisabled()
    await expect(action('Pause latest run')).toBeDisabled()
    await runClip.step(page, 'Choose Run → Validate graph.', {
      target: action('Validate graph'),
    })
    await action('Validate graph').click()
    const valid = page.getByText('Workflow is valid', { exact: true })
    await expect(valid).toBeVisible()
    await runClip.step(page, 'Check that the workflow is valid.')

    await run.click()
    await runClip.step(page, 'Open Run again and choose Run new job.', {
      target: action('Run new job'),
    })
    if (recordRun) await expect(valid).toBeHidden({ timeout: 10000 })
    await action('Run new job').click()
    const succeeded = page.getByRole('cell', { name: 'succeeded' })
    await expect(succeeded).toBeVisible()
    await expect(nodes.locator('[data-run-state="succeeded"]')).toHaveCount(2)
    if (recordRun) await expect(succeeded).toBeInViewport({ ratio: 0.95 })
    await runClip.step(page, 'Both nodes are green. The run succeeded.', {
      target: succeeded,
    })
    await runClip.finish()
    await run.click()
    await viewerClip.step(
      page,
      'For a completed run, choose View latest outputs.',
      { target: action('View latest outputs') }
    )
    await action('View latest outputs').click()
    await expect(
      page.getByText('results/flow.vtu', { exact: false })
    ).toBeVisible()
    const opened = page.getByText('New window opened', { exact: true })
    await viewerClip.step(page, 'Choose Open VTK dataset next to the result.', {
      target: action('Open VTK dataset'),
    })
    const windowOpened = viewerClip.enabled
      ? app.waitForEvent('window')
      : undefined
    await action('Open VTK dataset').click()
    await expect(opened).toHaveCount(1, { timeout: 15_000 })
    if (windowOpened) {
      await viewerClip.pause()
      const view = await windowOpened
      await view.setViewportSize({ width: 1440, height: 900 })
      await expect(
        view
          .getByRole('listbox')
          .getByText(vtkPath.split('/').at(-1)!, { exact: true })
          .first()
      ).toBeVisible({ timeout: 30_000 })
      // The pipeline is populated before the first image arrives from VTK.
      const renderedFrame = view.locator('canvas + img[src^="blob:"]')
      await expect(renderedFrame).toBeVisible({ timeout: 15_000 })
      const waitForFrame = (previous?: string | null) =>
        expect
          .poll(
            () =>
              renderedFrame.evaluate(
                (image: HTMLImageElement, previous) =>
                  image.complete &&
                  image.naturalWidth > 0 &&
                  image.src !== previous,
                previous
              ),
            { timeout: 15_000 }
          )
          .toBe(true)
      await waitForFrame()
      const flowExample = process.env.CORAL_TUTORIAL_FLOW_EXAMPLE === '1'
      if (flowExample) {
        // Leave space for the scalar bar on the right of the mesh.
        await view.locator('canvas:has(+ img[src^="blob:"])').hover()
        await view.mouse.wheel(0, 100)
        const color = view
          .locator('div.v-input')
          .filter({ has: view.getByText('Color by', { exact: true }) })
          .first()
        await viewerClip.step(
          view,
          'Open Color by to inspect the fields in flow.vtu.',
          { target: color }
        )
        await color.click()
        const speed = view.getByRole('option', {
          name: 'Speed (Point)',
          exact: true,
        })
        await expect(speed).toBeVisible()
        await viewerClip.step(view, 'Choose Speed to color the mesh.', {
          target: speed,
        })
        const previous = await renderedFrame.getAttribute('src')
        await speed.click()
        await expect(color).toContainText('Speed (Point)')
        await waitForFrame(previous)
      }
      await viewerClip.step(
        view,
        flowExample
          ? 'Speed peaks at the throat.'
          : 'Inspect the VTU result in Coral Visualizer.',
        { seconds: 4 }
      )
      await viewerClip.pause()
      await view.close()
      await checkExternalLinks(['run/scene.pvsm'])
      await expect(opened).toHaveCount(0, { timeout: 10000 })
    }
    await viewerClip.finish()
    await action('Restore ParaView scene').click()
    await expect(opened).toHaveCount(viewerClip.enabled ? 1 : 2)
    await action('Close').click()

    // Exercise the rejection only after both tutorial recordings have stopped.
    await writeFile(profile, '{"reject":true}')
    await run.click()
    await action('Validate graph').click()
    await expect(
      page.getByText('invalid_network: Rejected by backend')
    ).toBeVisible()
    await writeFile(profile, '{}')

    await run.click()
    const destination = info.outputPath('replay.sh')
    await app.evaluate(({ session }, path) => {
      session.defaultSession.once('will-download', (_, item) => {
        item.setSavePath(path)
      })
    }, destination)
    await action('Export replay script').click()
    await expect
      .poll(() => readFile(destination, 'utf8').catch(() => ''))
      .toBe('echo recorded')
    await run.click()
    await action('Replay latest run').click()
    await expect(page.getByRole('cell', { name: 'running' })).toBeVisible()
    await run.click()
    await action('Pause latest run').click()
    await expect(
      page.getByRole('cell', { name: 'Paused', exact: true })
    ).toBeVisible()
    await run.click()
    await action('Resume latest run').click()
    await expect(
      page.getByRole('cell', { name: 'running', exact: true })
    ).toBeVisible()
    await run.click()
    await action('Cancel latest run').click()
    await action('Cancel run').click()
    await expect(page.getByRole('cell', { name: 'cancelled' })).toBeVisible()
  } finally {
    await app.close()
  }
})
