import { _electron as electron, expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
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

test('selects a required TXT from the dashboard, runs Python and previews its CSV', async ({}, info) => {
  const name = 'text-to-csv.network.json'
  const network = info.outputPath(name)
  const config = info.outputPath('profile.json')
  const workdir = info.outputPath('workdir')
  const rundir = info.outputPath('stages')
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
    Hosts: { local: { address: '', workdir, rundir } },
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
  const original = JSON.stringify(workflow)
  await mkdir(info.outputDir, { recursive: true })
  await Promise.all([
    mkdir(workdir, { recursive: true }),
    mkdir(rundir, { recursive: true }),
    writeFile(network, original),
    writeFile(first, 'alpha\nwith, comma\n'),
    writeFile(second, 'Caffè e tè\r\n\r\n'),
    writeFile(info.outputPath('profile-source.json'), JSON.stringify(profile)),
  ])
  await writeFile(
    config,
    execFileSync(interpreter, [
      backend,
      'compile-profile',
      info.outputPath('profile-source.json'),
    ])
  )

  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      DEALIIX_E2E_BACKGROUND: '1',
      DEALIIX_CONFIGURATION: config,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([interpreter, backend]),
      ELECTRON_USERDATA: info.outputPath('userdata'),
    },
  })
  try {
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
    const start = dashboard.getByRole('button', {
      name: 'Start run',
      exact: true,
    })
    const plot = dashboard.getByRole('img', { name: artifactName, exact: true })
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

    await choose(null)
    await start.click()
    await expect(
      dashboard.getByText('Text input (.txt) · Select a file before running', {
        exact: true,
      })
    ).toBeVisible()
    await expect(
      dashboard.getByText('No run submitted from this dashboard.')
    ).toBeVisible()
    expect(await readdir(rundir)).toEqual([])

    const result = async (csv: string) => {
      await expect(status).toContainText('succeeded', { timeout: 15_000 })
      await expect(plot).toBeVisible()
      const run = await status.locator('code').innerText()
      expect(await readFile(join(rundir, run, '1', artifactName), 'utf8')).toBe(
        csv
      )
    }
    await choose(first)
    await start.click()
    await expect(dashboard.getByText(/sample\.txt$/)).toBeVisible()
    await expect(
      dashboard.getByRole('button', { name: 'Open file', exact: true })
    ).toBeEnabled()
    await result('line,text,characters\n1,alpha,5\n2,"with, comma",11\n')

    const firstRun = await status.locator('code').innerText()
    await choose(second)
    await dashboard
      .getByRole('button', { name: 'Replace file', exact: true })
      .click()
    await expect(dashboard.getByText(/replacement\.txt$/)).toBeVisible()
    await start.click()
    await expect(status.locator('code')).not.toHaveText(firstRun)
    await result('line,text,characters\n1,Caffè e tè,10\n2,,0\n')
    expect(await readFile(network, 'utf8')).toBe(original)
  } finally {
    await app.close()
  }
})
