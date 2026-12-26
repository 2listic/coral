import { test, expect } from '@playwright/test'
import { launchRun, runScene } from './fixtures/run-scene'
import { tutorial } from './tutorials/capture'

test('the Run menu uses the root backend operations and their diagnostics', async ({}, info) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const createClip = tutorial('create-connected-node')
  const runClip = tutorial('run-workflow')
  const viewerClip = tutorial('open-vtk')
  const recordRun = runClip.enabled || viewerClip.enabled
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
  const { app } = await launchRun(info, visualizer, vtkPath)
  try {
    const page = await app.firstWindow()
    // Keep the run ID and log filename on one line in the collapsed jobs table.
    if (recordRun) await page.setViewportSize({ width: 1600, height: 1000 })
    const { checkExternalLinks, run, action, canvas, nodes, output, pane } =
      await runScene(app, page, visualizer)
    if (!viewerClip.enabled)
      await checkExternalLinks([vtkPath, 'run/scene.pvsm'])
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
  } finally {
    await app.close()
  }
})
