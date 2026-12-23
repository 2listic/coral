import { tutorial } from './tutorials/capture'
import { manualSnapshot } from './tutorials/manual-snapshot'
import { _electron as electron, expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { join, resolve } from 'node:path'

const fileType = 'orchestrator::LocalFile'
const stageType = 'orchestrator::TxtToCsv'
const artifactName = 'lines.csv'

const fileNode = (id: string, name: string, produced: boolean) => ({
  kind: 'registered',
  id,
  name,
  type: fileType,
  configuration: {
    path: produced ? artifactName : '',
    location: produced ? 'rundir' : 'workdir',
    target: 'TxtToCsv',
    input_file: !produced,
    output_file: produced,
  },
})

const workflow = {
  version: 1,
  registry: 'orchestrator',
  registries: {
    orchestrator: {
      int: {
        inputs: {
          value: { name: 'value', type: 'int', configuration_path: ['value'] },
        },
        outputs: { self: { name: 'self', type: 'int' } },
      },
      [fileType]: {
        inputs: {
          'Produced by': { name: 'Produced by', type: 'orchestrator::file' },
        },
        outputs: {
          'Read by': { name: 'Read by', type: 'orchestrator::file' },
        },
      },
      [stageType]: {
        inputs: {},
        outputs: {},
        dynamic_ports: {
          inputs: {
            type: 'orchestrator::file',
            label: 'Input file',
            binding: 'alias',
          },
          outputs: {
            type: 'orchestrator::file',
            label: 'Output file',
            binding: 'alias',
          },
        },
      },
    },
  },
  workflow: {
    nodes: {
      0: fileNode('0', 'Text input (.txt)', false),
      1: {
        kind: 'registered',
        id: '1',
        type: stageType,
        file_inputs: [{ id: 'source', port_id: 'source' }],
        file_outputs: [{ id: 'table', port_id: 'table' }],
      },
      2: fileNode('2', 'CSV result', true),
      3: {
        kind: 'registered',
        id: 'selection',
        name: 'Record count',
        type: 'int',
        configuration: { value: '2', output_value: '{value}' },
      },
    },
    edges: {
      0: {
        source: { node: '0', port: 'Read by' },
        target: { node: '1', port: 'source' },
      },
      1: {
        source: { node: '1', port: 'table' },
        target: { node: '2', port: 'Produced by' },
      },
    },
  },
  extensions: {
    'dealiix.dashboard.v1': {
      version: 1,
      default_view: 'main',
      views: {
        main: {
          name: 'TXT to CSV',
          panels: [
            {
              id: 'run',
              label: 'Input and execution',
              items: [
                {
                  id: 'input',
                  kind: 'file_input',
                  source: { node_path: ['0'] },
                },
                {
                  id: 'count',
                  kind: 'inputs',
                  fields: [
                    {
                      node_path: ['selection'],
                      configuration_path: ['value'],
                    },
                  ],
                },
                { id: 'start', kind: 'run_controls' },
                { id: 'status', kind: 'run_status' },
              ],
            },
            {
              id: 'result',
              label: 'CSV result',
              items: [
                {
                  id: 'plot',
                  kind: 'csv_plot',
                  source: { node_path: ['1'], name: artifactName },
                  x_column: 'line',
                  y_columns: ['characters'],
                },
              ],
            },
          ],
        },
      },
    },
  },
}

for (const linked of [false, true]) {
  test(`runs TXT to CSV from the ${linked ? 'linked' : 'root'} dashboard through the UI and MCP`, async ({}, info) => {
    const name = 'text-to-csv.network.json'
    const network = info.outputPath(name)
    const child = info.outputPath('linked-text-to-csv.network.json')
    const config = info.outputPath('profile.json')
    const socketDirectory = await mkdtemp('/tmp/coral-dashboard-run-')
    const socket = join(socketDirectory, 'session.sock')
    const nodePath = linked ? ['text-conversion', '0'] : ['0']
    const countPath = linked ? ['text-conversion', 'selection'] : ['selection']
    const parentDocument = linked
      ? {
          ...workflow,
          workflow: {
            nodes: {
              0: {
                kind: 'group',
                id: 'text-conversion',
                name: 'Text conversion',
                inputs: {},
                outputs: {},
                link: { path: 'linked-text-to-csv.network.json' },
              },
            },
            edges: {},
          },
          extensions: {
            'dealiix.dashboard.v1': {
              version: 1,
              default_view: 'main',
              views: {
                main: {
                  name: 'Overview',
                  panels: [
                    {
                      id: 'organ',
                      items: [
                        {
                          id: 'linked',
                          kind: 'dashboard_link',
                          view_id: 'text',
                        },
                      ],
                    },
                  ],
                },
                text: {
                  name: 'TXT to CSV',
                  linked_source: {
                    node_path: ['text-conversion'],
                    view_id: 'main',
                  },
                  panels: [],
                },
              },
            },
          },
        }
      : workflow
    const rootHost = {
      address: '',
      workdir: info.outputPath('workdir'),
      rundir: info.outputPath('stages'),
    }
    const { workdir, rundir } = linked
      ? {
          workdir: info.outputPath('child-workdir'),
          rundir: info.outputPath('child-stages'),
        }
      : rootHost
    const records = info.outputPath('records')
    const first = info.outputPath('sample.txt')
    const second = info.outputPath('replacement.txt')
    const interpreter = execFileSync(
      'python3',
      ['-c', 'import sys; print(sys.executable)'],
      {
        encoding: 'utf8',
      }
    ).trim()
    const backend = resolve('backend/orchestrator')
    const profile = {
      runs_directory: records,
      Hosts: { local: rootHost },
      Executables: {
        TxtToCsv: {
          target: 'local',
          binary: interpreter,
          node_id: 'TxtToCsv',
          instance_file_ports: true,
          argv: [
            resolve('e2e/fixtures/text-to-csv.py'),
            '{input:source}',
            '{output:table}',
          ],
        },
      },
    }
    const original = JSON.stringify(parentDocument)
    await mkdir(info.outputDir, { recursive: true })
    await Promise.all([
      mkdir(workdir, { recursive: true }),
      mkdir(rundir, { recursive: true }),
      writeFile(network, original),
      ...(linked
        ? [
            mkdir(rootHost.workdir, { recursive: true }),
            mkdir(rootHost.rundir, { recursive: true }),
          ]
        : []),
      writeFile(first, 'alpha\nwith, comma\n'),
      writeFile(second, 'Caffè e tè\r\n\r\n'),
      writeFile(
        info.outputPath('profile-source.json'),
        JSON.stringify(profile)
      ),
    ])
    await writeFile(
      config,
      execFileSync(interpreter, [
        backend,
        'compile-profile',
        info.outputPath('profile-source.json'),
      ])
    )
    if (linked) {
      const source = info.outputPath('child-profile-source.json')
      await writeFile(
        source,
        JSON.stringify({
          ...profile,
          Hosts: { local: { address: '', workdir, rundir } },
        })
      )
      const backend_configuration = JSON.parse(
        execFileSync(interpreter, [backend, 'compile-profile', source], {
          encoding: 'utf8',
        })
      )
      await writeFile(
        child,
        JSON.stringify({ ...workflow, backend_configuration })
      )
    }

    const app = await electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        CORAL_MCP_SOCKET: socket,
        DEALIIX_MCP_SOCKET: socket,
        DEALIIX_E2E_BACKGROUND: '1',
        DEALIIX_CONFIGURATION: config,
        DEALIIX_BACKEND_COMMAND: JSON.stringify([interpreter, backend]),
        ELECTRON_USERDATA: info.outputPath('userdata'),
      },
    })
    const client = new Client({ name: 'dashboard-run-test', version: '1' })
    try {
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: [
            resolve('dist-electron/tools/workflow-mcp/server.mjs'),
            '--desktop-socket',
            socket,
          ],
        })
      )
      const page = await app.firstWindow()
      if (process.platform === 'darwin') {
        expect(
          await app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().some(
              (window) =>
                window.isVisible() || window.isFocusable() || window.isFocused()
            )
          )
        ).toBe(false)
      }
      const choose = (file: string | null) =>
        app.evaluate(({ dialog }, file) => {
          dialog.showOpenDialog = async () => ({
            canceled: file === null,
            filePaths: file === null ? [] : [file],
          })
        }, file)
      await expect(page.getByTestId('sidebar-node').first()).toBeVisible()
      await choose(network)
      await page.getByTitle('Import / Export', { exact: true }).click()
      await page
        .getByRole('button', { name: 'Import Graph', exact: true })
        .click()
      await expect(page.getByText('New graph was loaded').last()).toBeVisible()
      await page
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', { name: 'Dashboard', exact: true })
        .click()

      const dashboard = page.getByRole('dialog', { name, exact: true })
      const openChild = async () => {
        if (linked)
          await dashboard
            .getByRole('button', { name: 'TXT to CSV', exact: true })
            .click()
      }
      await openChild()
      const activeDashboard = async () =>
        (
          await client.callTool({
            name: 'get_active_dashboard',
            arguments: {},
          })
        ).structuredContent

      const start = dashboard.getByRole('button', {
        name: 'Start run',
        exact: true,
      })
      const plot = dashboard.getByRole('img', {
        name: artifactName,
        exact: true,
      })
      const status = dashboard
        .getByRole('status')
        .filter({ hasText: 'nodes finished' })
      await expect(
        dashboard.getByRole('button', {
          name: 'Select a file before running',
          exact: true,
        })
      ).toBeEnabled()
      await expect(plot).toHaveCount(0)
      await expect.poll(activeDashboard).toMatchObject({
        view_path: linked ? ['main', 'text'] : ['main'],
        files: [
          {
            node_path: nodePath,
            path: '',
            status: 'missing',
            needs_selection: true,
          },
        ],
      })
      const missing = await client.callTool({
        name: 'prepare_active_dashboard_run',
        arguments: { revision: (await activeDashboard())?.revision },
      })
      expect(missing.structuredContent).toMatchObject({
        error: { code: 'missing_input', node_path: nodePath },
      })

      await choose(null)
      await start.click()
      await expect(
        dashboard.getByText(
          'Text input (.txt) · Select a file before running',
          {
            exact: true,
          }
        )
      ).toBeVisible()
      await expect(
        dashboard.getByText('No run submitted from this dashboard.')
      ).toBeVisible()
      expect(await readdir(rundir)).toEqual([])

      const result = async (csv: string) => {
        await expect(status).toContainText('succeeded', { timeout: 15_000 })
        await expect(plot).toBeVisible()
        const run = await status.locator('code').innerText()
        expect(
          await readFile(
            join(rundir, run, linked ? '0_1' : '1', artifactName),
            'utf8'
          )
        ).toBe(csv)
      }
      await choose(first)
      await start.click()
      await expect(dashboard.getByText(/sample\.txt$/)).toBeVisible()
      await expect(
        dashboard.getByRole('button', { name: 'Open file', exact: true })
      ).toBeEnabled()
      await result('line,text,characters\n1,alpha,5\n2,"with, comma",11\n')

      const firstRun = await status.locator('code').innerText()
      const beforeReplace = await activeDashboard()
      const firstDraft = await client.callTool({
        name: 'prepare_active_dashboard_run',
        arguments: { revision: beforeReplace?.revision },
      })
      expect(firstDraft.structuredContent).toMatchObject({
        validation: { valid: true },
      })
      await choose(second)
      const replacement = await client.callTool({
        name: 'choose_active_dashboard_input',
        arguments: { revision: beforeReplace?.revision, node_path: nodePath },
      })
      expect(replacement.structuredContent).toMatchObject({ selected: true })
      expect(
        await readFile(
          join(workdir, String(replacement.structuredContent?.path)),
          'utf8'
        )
      ).toBe('Caffè e tè\r\n\r\n')
      await expect(dashboard.getByText(/replacement\.txt$/)).toBeVisible()
      await dashboard
        .getByRole('spinbutton', { name: 'value', exact: true })
        .fill('7')
      await expect.poll(activeDashboard).toMatchObject({
        inputs: [
          { node_path: countPath, configuration_path: ['value'], value: '7' },
        ],
      })
      const stale = await client.callTool({
        name: 'submit_active_dashboard_run',
        arguments: { draft_id: firstDraft.structuredContent?.draft_id },
      })
      expect(stale.structuredContent).toMatchObject({
        error: { code: 'dashboard_conflict' },
      })

      const prepared = await client.callTool({
        name: 'prepare_active_dashboard_run',
        arguments: { revision: (await activeDashboard())?.revision },
      })
      expect(prepared.structuredContent).toMatchObject({
        validation: { valid: true },
      })
      const submit = () =>
        client.callTool({
          name: 'submit_active_dashboard_run',
          arguments: { draft_id: prepared.structuredContent?.draft_id },
        })
      const secondRun = (await submit()).structuredContent?.run_id
      expect(typeof secondRun).toBe('string')
      expect(secondRun).not.toBe(firstRun)
      expect((await submit()).structuredContent?.run_id).toBe(secondRun)
      await expect(status.locator('code')).toHaveText(String(secondRun))
      await result('line,text,characters\n1,Caffè e tè,10\n2,,0\n')
      const csvPreview = await client.callTool({
        name: 'preview_workflow_artifact',
        arguments: {
          run_id: secondRun,
          node_path: linked ? ['text-conversion', '1'] : ['1'],
          name: artifactName,
        },
      })
      expect(csvPreview.structuredContent).toMatchObject({
        kind: 'text',
        columns: ['line', 'text', 'characters'],
        text: 'line,text,characters\n1,Caffè e tè,10\n2,,0\n',
        next_offset: null,
      })
      const conversionPath = linked ? ['text-conversion', '1'] : ['1']
      const logs = async (cursor?: string | null, limit?: number) => {
        const reply = await client.callTool({
          name: 'inspect_workflow_run',
          arguments: {
            run_id: secondRun,
            operation: 'logs',
            node_path: conversionPath,
            ...(cursor && { cursor }),
            ...(limit && { limit }),
          },
        })
        expect(reply.isError).toBeFalsy()
        return reply.structuredContent?.result as {
          logs: Record<string, string>
          next_cursor: string | null
        }
      }
      const completeLog = await logs()
      const logParts: string[] = []
      let cursor: string | null = null
      do {
        const chunk = await logs(cursor, 8)
        logParts.push(...Object.values(chunk.logs))
        expect(chunk.next_cursor ?? undefined).not.toBe(cursor)
        cursor = chunk.next_cursor
      } while (cursor && logParts.length < 20)
      expect(cursor).toBeNull()
      expect(logParts.length).toBeGreaterThan(1)
      expect(logParts.join('')).toContain('Converting TXT → CSV')
      expect(logParts.join('')).toBe(Object.values(completeLog.logs).join(''))

      const document = JSON.parse(
        await readFile(
          join(records, String(secondRun), 'workflow.json'),
          'utf8'
        )
      )
      const follow = (target: { revision: unknown } | { document: unknown }) =>
        client.callTool({
          name: 'follow_workflow_run',
          arguments: { run_id: secondRun, ...target },
        })
      const followed = await follow({ document })
      expect(followed.structuredContent).toMatchObject({
        scope: 'desktop_session',
        run: { run_id: secondRun, state: 'succeeded' },
      })
      const known = await client.callTool({
        name: 'get_known_workflow_runs',
        arguments: { limit: 1 },
      })
      expect(known.structuredContent).toMatchObject({
        scope: 'desktop_session',
        total: 2,
        runs: [{ run_id: secondRun, state: 'succeeded' }],
      })
      const incompatible = structuredClone(document)
      incompatible.workflow.nodes = {}
      incompatible.workflow.edges = {}
      const rejected = await follow({ document: incompatible })
      expect(rejected.isError).toBe(true)
      expect(rejected.structuredContent).toMatchObject({
        error: { code: 'run_workflow_mismatch' },
      })
      const staleRevision = await follow({ revision: 'stale-revision' })
      expect(staleRevision.structuredContent).toMatchObject({
        error: { code: 'workflow_conflict' },
      })
      await expect(dashboard).toBeVisible()
      const executed = JSON.parse(
        await readFile(join(records, String(secondRun), 'network.json'), 'utf8')
      )
      const executedGraph = linked
        ? executed.workflow.nodes['0'].value.workflow
        : executed.workflow
      const runNodes = Object.values(executedGraph.nodes) as {
        name: string
        configuration?: { value?: { value: string } }
      }[]
      expect(
        runNodes.find(({ name }) => name === 'Record count')?.configuration
          ?.value?.value
      ).toBe('7')
      await page
        .getByRole('complementary', { name: 'Dashboard actions' })
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', { name: 'Graph editor', exact: true })
        .click()
      await page
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', { name: 'Dashboard', exact: true })
        .click()
      await openChild()
      await expect.poll(activeDashboard).toMatchObject({
        files: [{ node_path: nodePath, path: '', status: 'missing' }],
        inputs: [{ node_path: countPath, value: '2' }],
      })
      expect(await readFile(network, 'utf8')).toBe(original)
      if (linked) {
        expect(await readdir(rootHost.workdir)).toEqual([])
        expect(await readdir(rootHost.rundir)).toEqual([])
        const file = JSON.parse(await readFile(child, 'utf8'))
        expect(file.workflow.nodes['0'].configuration.path).toBe('')
        expect(file.workflow.nodes['3'].configuration.value).toBe('2')
        expect(file.extensions).toEqual(workflow.extensions)
      }
    } finally {
      await Promise.all([client.close(), app.close()])
      await rm(socketDirectory, { recursive: true, force: true })
    }
  })
}

test('thermal inspection compares files and detection settings', async ({}, info) => {
  test.skip(
    !process.env.CORAL_MANUAL_CAPTURE &&
      !process.env.CORAL_THERMAL_TEST &&
      !process.env.DEALIIX_TUTORIAL_DIR,
    'Requires the thermal example dependencies'
  )
  test.setTimeout(110000)
  const base = info.outputPath('thermal')
  const inputs = join(base, 'inputs')
  const interpreter = execFileSync(
    process.env.CORAL_MANUAL_PYTHON || 'python3',
    ['-c', 'import sys; print(sys.executable)'],
    { encoding: 'utf8' }
  ).trim()
  execFileSync(
    interpreter,
    [resolve('backend/examples/thermal-dashboard/prepare.py'), base],
    { stdio: 'inherit' }
  )
  const file = join(base, 'dashboard.json')
  const original = await readFile(file, 'utf8')
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      DEALIIX_E2E_BACKGROUND: '1',
      DEALIIX_CONFIGURATION: join(base, 'backend.config.json'),
      DEALIIX_BACKEND_COMMAND: JSON.stringify([
        interpreter,
        resolve('backend/orchestrator'),
      ]),
      ELECTRON_USERDATA: info.outputPath('userdata'),
    },
  })
  try {
    const page = await app.firstWindow()
    await page.setViewportSize({ width: 1390, height: 1210 })
    const choose = (path: string) =>
      app.evaluate(({ dialog }, p) => {
        dialog.showOpenDialog = async () => ({
          canceled: !p,
          filePaths: p ? [p] : [],
        })
      }, path)
    await expect(page.getByTestId('sidebar-node').first()).toBeVisible({
      timeout: 15000,
    })
    await page.getByTestId('import-graph-input').setInputFiles(file)
    await expect(page.getByText('New graph was loaded').last()).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    const dashboard = page.getByRole('dialog', {
      name: 'dashboard.json',
      exact: true,
    })
    const status = dashboard
      .getByRole('status')
      .filter({ hasText: 'nodes finished' })
    const start = dashboard.getByRole('button', {
      name: 'Start run',
      exact: true,
    })
    await choose('')
    await start.click()
    await expect(
      dashboard.getByText('No run submitted from this dashboard.')
    ).toBeVisible()
    const limit = dashboard.getByRole('slider', {
      name: 'Temperature rise (K)',
    })
    const area = dashboard.getByRole('slider', { name: 'Minimum area (mm²)' })
    const contours = dashboard.getByRole('checkbox', {
      name: 'Show threshold contours',
    })
    await expect(limit).toHaveValue('8')
    await expect(area).toHaveValue('6')
    await expect(contours).toBeChecked()
    const clip = tutorial('compare-thermal-scans')
    await clip.step(page, 'Choose a scan, then run the prepared workflow.', {
      target: start,
    })
    let last = '',
      profile = '',
      initialImage = ''
    for (const [sample, threshold, minimum, lines, areas, label] of [
      ['board-a', 8, 6, true, [75, 17], 'board-a'],
      ['board-a', 8, 1, true, [75, 17, 1], 'single-pixel'],
      ['board-a', 11, 6, true, [33], 'higher-threshold'],
      ['board-a', 8, 6, false, [75, 17], 'no-contours'],
      ['board-b', 8, 6, true, [17], 'board-b'],
    ] as const) {
      if (!last || sample === 'board-b') {
        await choose(join(inputs, sample + '.csv'))
        if (last)
          await clip.step(page, 'Replace the input with board B and run again.')
        if (last)
          await dashboard
            .getByRole('button', { name: 'Replace file', exact: true })
            .click()
      }
      for (const [slider, target, min] of [
        [limit, threshold, 3],
        [area, minimum, 1],
      ] as const) {
        await slider.press('Home')
        for (let i = min; i < target; i++) await slider.press('ArrowRight')
        await expect(slider).toHaveValue(String(target))
      }
      if ((await contours.isChecked()) !== lines) await contours.press('Space')
      await start.click()
      if (last) await expect(status.locator('code')).not.toHaveText(last)
      await expect(status).toContainText('succeeded', { timeout: 30000 })
      last = await status.locator('code').innerText()
      await expect(
        dashboard.getByRole('img', { name: 'profile.csv', exact: true })
      ).toBeVisible()
      await expect(
        dashboard.getByRole('img', { name: 'map.png', exact: true })
      ).toBeVisible()
      const run = join(base, 'runs', last)
      const zones = await readFile(join(run, '5', 'zones.csv'), 'utf8')
      expect(
        zones
          .trim()
          .split('\n')
          .slice(1)
          .map((x) => Number(x.split(',')[1]))
      ).toEqual(areas)
      const csv = await readFile(join(run, '3', 'profile.csv'), 'utf8')
      const png = (await readFile(join(run, '7', 'map.png'))).toString('base64')
      if (!profile) {
        profile = csv
        initialImage = png
      }
      expect(csv === profile).toBe(sample === 'board-a')
      if (label !== 'board-a') expect(png === initialImage).toBe(false)
      await expect
        .poll(() =>
          dashboard
            .locator('img[alt="map.png"]')
            .evaluate((img: HTMLImageElement) => img.naturalWidth)
        )
        .toBeGreaterThan(0)
      if (label === 'board-a') {
        await manualSnapshot(page, 'thermal-dashboard', dashboard)
        await clip.step(page, 'Read the CSV profile and heat map for board A.')
      }
      if (label === 'board-b')
        await clip.step(
          page,
          'Compare board B using the results of its new run.'
        )
    }
    await clip.finish()
    expect(await readFile(file, 'utf8')).toBe(original)
  } finally {
    await app.close()
  }
})
