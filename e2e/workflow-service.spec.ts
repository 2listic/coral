import { simulateDragToCanvas } from './helpers'
import { pinNodesPanel, tutorial } from './tutorials/capture'
import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

test('the standard editor submits its saved graph to the workflow backend', async ({}, info) => {
  const helper = info.outputPath('backend.cjs')
  const profile = info.outputPath('profile', 'backend.config.json')
  const network = join(dirname(profile), 'network.json')
  await mkdir(dirname(profile), { recursive: true })
  await writeFile(profile, '{}')
  const savedLeaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  })
  await writeFile(
    network,
    JSON.stringify({
      version: 1,
      backend: { id: 'independent' },
      workflow: {
        nodes: {
          0: {
            type: 'independent::Check',
            name: 'Opened check',
            configuration: {
              Enabled: savedLeaf('false'),
              Nested: { Mode: savedLeaf('baseline') },
              Text: savedLeaf('true'),
              run_policy: savedLeaf('always'),
              parameters: {},
            },
          },
        },
        edges: {},
      },
    })
  )
  await writeFile(
    helper,
    `
    const fs = require('node:fs')
    const request = JSON.parse(fs.readFileSync(0, 'utf8'))
    const profile = process.argv[3]
    let { enabled = 'false' } = profile ? JSON.parse(fs.readFileSync(profile, 'utf8')) : {}
    const { version, operation } = request
    const outputs = { parameters: { name: 'Parameters', type: 'independent::file' } }
    const digest = () => 'sha256:' + (enabled === 'true' ? '4' : '1').repeat(64)
    const registry_digest = 'sha256:' + '2'.repeat(64)
    const run_id = 'run-' + '3'.repeat(32)
    let result
    if (operation === 'configure') {
      if (request.configuration_digest !== digest()) throw Error('Expected the configuration revision being edited')
      enabled = request.configuration.Enabled.value
      fs.writeFileSync(profile, JSON.stringify({ enabled }))
    }
    if (operation === 'describe' || operation === 'configure') {
      const Enabled = { value: 'false', default_value: 'false', documentation: '', pattern: '[Bool]', pattern_description: '[Bool]' }
      const Mode = ${JSON.stringify({ ...savedLeaf('baseline'), pattern: '[Selection baseline|alternate ]' })}
      const Text = ${JSON.stringify(savedLeaf('true'))}
      const run_policy = ${JSON.stringify(savedLeaf('always'))}
      result = {
        __backend: {
          id: 'independent', version: 'test', operations: ['describe', 'configure', 'migrate', 'validate', 'submit', 'status', 'logs'],
          configuration_digest: digest(), registry_digest, configuration_file: true, configuration: { Enabled: { ...Enabled, value: enabled } },
        },
        'independent::Check': {
          type: 'independent::Check', node_type: 'void_function', inputs: {}, outputs,
          display_name: 'Check', class_name: 'Independent', configuration: { Enabled, Nested: { Mode }, Text, run_policy, parameters: {} },
          configuration_exposable: true,
        },
      }
    } else if (operation === 'migrate') {
      const node = request.document.workflow.nodes['0']
      result = { network: {
        version: 1, registry: 'independent',
        registries: { independent: { [node.type]: { inputs: {}, outputs } } },
        workflow: { nodes: { 0: { kind: 'registered', type: node.type, name: node.name,
          configuration: { Enabled: node.configuration.Enabled.value,
            Nested: { Mode: node.configuration.Nested.Mode.value }, Text: node.configuration.Text.value,
            run_policy: node.configuration.run_policy.value, parameters: {} },
        } }, edges: {} },
      }, changes: [] }
    } else if (operation === 'validate') {
      result = { valid: true }
    } else if (operation === 'submit') {
      const file = JSON.parse(fs.readFileSync(require('node:path').join(require('node:path').dirname(profile),'network.json')))
      require('node:assert/strict').deepEqual(request.network,file)
      const node = request.network.workflow.nodes['0']
      if (request.network.version !== 1 || !request.network.registries.independent ||
          !request.request_key || node.kind !== 'registered' || node.configuration?.Enabled !== 'true' ||
          node.configuration?.Nested?.Mode !== 'alternate' ||
          node.configuration?.Text !== 'true' ||
          node.configuration?.run_policy !== 'always' ||
          node.configuration?.parameters?.['Time step'] !== '0.002' ||
          node.configuration?.parameters?.['Solver settings']?.['Solver kind'] !== 'direct' ||
          node.instance_ports.inputs[0].type !== 'bool' ||
          node.instance_ports.inputs[0].port_id !== 'enabled' ||
          enabled !== 'true' || request.configuration_digest !== digest() ||
          request.registry_digest !== registry_digest) throw Error('Expected the saved exposed graph and both revisions')
      result = { run_id, revision: 1, state: 'queued', nodes: {} }
    } else if (operation === 'status') {
      result = { run_id, revision: 2, state: 'succeeded', nodes: { 0: { qualified_id: '0', state: 'succeeded' } } }
    } else if (operation === 'logs') {
      result = { run_id, next_cursor: request.cursor ? null : 'more',
        node_paths: { opaque: ['solver', 'stage_one'] },
        logs: { opaque: request.cursor ? 'Finished reading' : 'Backend ran the configured graph' } }
    }
    console.log(JSON.stringify({ version, operation, result }))
  `
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
      CORAL_CONFIGURATION: profile,
    },
  })
  try {
    const page = await app.firstWindow()
    await app.evaluate(
      ({ dialog, ipcMain }, expected) => {
        ipcMain.removeHandler('pick-save-path')
        ipcMain.handle('pick-save-path', () => ({
          directory: expected.start,
          fileName: 'network.json',
        }))
        dialog.showOpenDialog = async (parentOrOptions, options) => {
          const actual = options ?? parentOrOptions
          if (
            !('defaultPath' in actual) ||
            actual.defaultPath !== expected.start
          ) {
            throw new Error(
              'Expected the workflow picker to start beside the profile'
            )
          }
          return { canceled: false, filePaths: [expected.network] }
        }
      },
      { start: dirname(profile), network }
    )
    await expect(page.getByTestId('flow-canvas')).toBeVisible()
    await expect(page.getByLabel('Execution location')).toHaveCount(0)
    await expect(page.getByLabel('Execution mode')).toHaveCount(0)
    const sidebar = page.getByTestId('sidebar')
    await pinNodesPanel(page)
    await expect(sidebar.getByTestId('sidebar-node-class')).toHaveText(
      'Independent Independent -> Check'
    )
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Backend Settings', exact: true })
      .click()
    const backendSettings = page.locator('#settings-modal')
    await expect(
      backendSettings.getByRole('heading', {
        name: 'Backend Settings',
        exact: true,
      })
    ).toBeVisible()
    await backendSettings
      .getByRole('checkbox', { name: 'Enabled', exact: true })
      .press('Space')
    await backendSettings
      .getByRole('button', { name: 'Save to backend settings', exact: true })
      .click()
    await expect(page.getByText('Backend configuration saved')).toBeVisible()
    await expect(backendSettings).toBeHidden()
    await page.getByTitle('Import / Export', { exact: true }).click()
    await expect(
      page.getByRole('button', { name: 'Import Nodes', exact: true })
    ).toHaveCount(0)
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    const configured = page.getByRole('group', {
      name: 'Opened check',
      exact: true,
    })
    await expect(
      configured.locator('[data-handleid="parameters"]')
    ).toBeVisible()
    await expect(
      configured.getByText('Parameters', { exact: true })
    ).toBeVisible()
    await page.getByRole('button', { name: 'Configure Opened check' }).click()
    const enabled = page.getByRole('checkbox', { name: 'Enabled', exact: true })
    const mode = page.getByRole('combobox', { name: 'Mode', exact: true })
    await expect(enabled).not.toBeChecked()
    await enabled.press('Space')
    await expect(enabled).toBeChecked()
    await mode.selectOption('alternate')
    await expect(page.getByRole('textbox', { name: 'Text' })).toHaveValue(
      'true'
    )
    await page
      .getByRole('button', { name: 'Add parameter', exact: true })
      .click()
    await page
      .getByRole('textbox', { name: 'Parameter name' })
      .fill('Time step')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await page.getByRole('textbox', { name: 'Time step' }).fill('0.002')
    await page.getByRole('button', { name: 'Add section', exact: true }).click()
    await page
      .getByRole('textbox', { name: 'Section name' })
      .fill('Solver settings')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await page.locator('summary').filter({ hasText: 'Solver settings' }).click()
    await page
      .locator('details')
      .filter({
        has: page.locator('summary').filter({ hasText: 'Solver settings' }),
      })
      .last()
      .getByRole('button', { name: 'Add parameter', exact: true })
      .click()
    await page
      .getByRole('textbox', { name: 'Parameter name' })
      .fill('Solver kind')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await page.getByRole('textbox', { name: 'Solver kind' }).fill('direct')
    await page.getByTitle('Expose Enabled as a graph input').click()
    await expect(enabled).toBeDisabled()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByRole('button', { name: 'Configure Opened check' }).click()
    await expect(enabled).toBeChecked()
    await expect(enabled).toBeDisabled()
    await expect(mode).toHaveValue('alternate')
    await expect(page.getByRole('textbox', { name: 'Time step' })).toHaveValue(
      '0.002'
    )
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.getByTitle('Import / Export', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Download Graph', exact: true })
      .click()
    await expect
      .poll(async () => JSON.parse(await readFile(network, 'utf8')).registry)
      .toBe('independent')
    await page.getByTitle('Import / Export', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(
      page.getByRole('button', { name: 'Configure Opened check' })
    ).toBeVisible()
    await page.getByRole('button', { name: 'Configure Opened check' }).click()
    await expect(page.getByRole('textbox', { name: 'Time step' })).toHaveValue(
      '0.002'
    )
    await page.locator('summary').filter({ hasText: 'Solver settings' }).click()
    await expect(
      page.getByRole('textbox', { name: 'Solver kind' })
    ).toHaveValue('direct')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.getByTitle('Run', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Validate graph', exact: true })
      .click()
    await expect(
      page.getByText('Workflow is valid', { exact: true })
    ).toBeVisible()
    await page.getByTitle('Run', { exact: true }).click()
    await page.getByRole('button', { name: 'Run new job', exact: true }).click()
    await expect(page.getByText('succeeded', { exact: true })).toBeVisible()
    const paletteToggle = page.getByTitle(
      'Switch between fixed and collapsible menu'
    )
    await paletteToggle.click()
    await page.getByTitle('View logs from the current job').click()
    await expect(
      page.getByText('Backend ran the configured graph', { exact: false })
    ).toBeVisible()

    await page.getByRole('button', { name: 'Next log page' }).click()
    await expect(
      page.getByText('Finished reading', { exact: false })
    ).toBeVisible()
    await expect(
      page.getByText('solver → stage_one', { exact: false })
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Next log page' })
    ).toHaveCount(0)

    const logDialog = page.locator('#out-log-modal .modal')
    const canvas = page.getByTestId('flow-canvas')
    const logFitsCanvas = async () => {
      const [dialog, area] = await Promise.all([
        logDialog.boundingBox(),
        canvas.boundingBox(),
      ])
      return Boolean(
        dialog &&
          area &&
          dialog.x >= area.x &&
          dialog.y >= area.y &&
          dialog.x + dialog.width <= area.x + area.width &&
          dialog.y + dialog.height <= area.y + area.height &&
          Math.abs(dialog.x + dialog.width / 2 - area.x - area.width / 2) < 2 &&
          Math.abs(dialog.y + dialog.height / 2 - area.y - area.height / 2) < 2
      )
    }
    await expect.poll(logFitsCanvas).toBe(true)
    await paletteToggle.click()
    await page.mouse.move(800, 400)
    await expect.poll(logFitsCanvas).toBe(true)
  } finally {
    await app.close()
  }
})

test('Backend Settings validates imports and renames declared sections with their references', async ({}, info) => {
  const helper = info.outputPath('backend.cjs')
  const clip = tutorial('register-executable')
  const profile = info.outputPath('backend.config.json')
  const incompatible = info.outputPath('incompatible.json')
  const compatible = info.outputPath('compatible.json')
  await mkdir(dirname(profile), { recursive: true })
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  })
  const settingsFile = (value: string, plugin?: string) =>
    JSON.stringify({
      backend: { id: 'independent', ...(plugin && { plugin }) },
      configuration: {
        Label: { ...leaf(value), default_value: 'Before' },
        Hosts: {
          cluster: { address: leaf('cluster.example.test') },
          local: { address: leaf('127.0.0.1') },
        },
        Executables: {
          solver: {
            target: leaf('cluster'),
            binary: leaf('/bin/true'),
            node_id: leaf('StableSolver'),
          },
        },
        workflow_locations: { results: { host: leaf('cluster') } },
      },
    })
  const initial = settingsFile('Before')
  const typedLeaf = (kind: string) => ({
    type: 'object',
    properties: {
      value: { type: 'string' },
      editor: { properties: { kind: { const: kind } }, required: ['kind'] },
    },
    required: ['value', 'editor'],
  })
  const configurationSchema = {
    type: 'object',
    additionalProperties: false,
    required: ['Label', 'Hosts', 'Executables', 'workflow_locations'],
    properties: {
      Label: {
        properties: { value: { not: { const: 'Rejected by schema' } } },
      },
      Hosts: {
        type: 'object',
        additionalProperties: false,
        patternProperties: {
          '^[A-Za-z][A-Za-z0-9_-]*$': {
            title: 'Host section',
            type: 'object',
            additionalProperties: false,
            properties: {
              address: true,
              Limits: {
                title: 'Limits section',
                type: 'object',
                additionalProperties: false,
                properties: {
                  Tolerance: typedLeaf('number'),
                  Retries: typedLeaf('integer'),
                },
              },
            },
          },
        },
      },
      Executables: {
        type: 'object',
        additionalProperties: false,
        patternProperties: {
          '^[A-Za-z][A-Za-z0-9_-]*$': {
            title: 'Executable',
            type: 'object',
            additionalProperties: false,
            required: ['target', 'binary', 'node_id'],
            properties: {
              target: {
                $ref: 'https://github.com/2listic/dealiiX-platform/schemas/parameters.schema.json#/$defs/leaf',
                properties: {
                  value: {
                    'x-coral-keys-of': ['Hosts'],
                    default: 'local',
                  },
                },
              },
              binary: { properties: { value: { pattern: '^/' } } },
              node_id: { properties: { value: { minLength: 1 } } },
              timeout: typedLeaf('number'),
              output: {
                description: 'Choose a path or a group of settings.',
                anyOf: [
                  {
                    properties: { value: { type: 'string' } },
                    required: ['value'],
                  },
                  {
                    type: 'object',
                    properties: { nested: true },
                    additionalProperties: false,
                  },
                ],
              },
              batch_queue: { properties: { value: { type: 'string' } } },
            },
            if: {
              properties: {
                target: { properties: { value: { const: 'local' } } },
              },
            },
            then: { properties: { batch_queue: false } },
          },
        },
      },
      workflow_locations: true,
    },
  }
  await writeFile(profile, initial)
  await writeFile(incompatible, settingsFile('Wrong', 'other-plugin'))
  await writeFile(compatible, settingsFile('After'))
  await writeFile(
    helper,
    `
    const fs = require('node:fs')
    const request = JSON.parse(fs.readFileSync(0, 'utf8'))
    const { version, operation } = request
    const path = process.argv[3]
    let { configuration } = path
      ? JSON.parse(fs.readFileSync(path, 'utf8'))
      : JSON.parse(${JSON.stringify(initial)})
    const digest = () => 'sha256:' + require('node:crypto').createHash('sha256')
      .update(JSON.stringify(configuration)).digest('hex')
    if (operation === 'configure') {
      if (!path || request.configuration_digest !== digest()) throw Error('Expected the current configuration')
      configuration = request.configuration
      if (configuration.Label.value !== 'Invalid') {
        fs.writeFileSync(path, JSON.stringify({ backend: { id: 'independent' }, configuration }))
      }
    } else if (operation !== 'describe') throw Error('Expected describe or configure')
    const value = configuration.Label.value
    if (value === 'Invalid') {
      console.log(JSON.stringify({ version, operation, error: {
        code: 'invalid_configuration', message: 'Choose a valid backend label',
      } }))
    } else {
      console.log(JSON.stringify({ version, operation, result: {
        __backend: {
          id: 'independent', version: 'test', operations: ['describe', 'configure'],
          configuration_digest: digest(), configuration, configuration_file: true, registry_digest: 'sha256:' + '2'.repeat(64),
          configuration_schema: ${JSON.stringify(configurationSchema)},
          configuration_section_renames: [
            { path: ['Hosts'], key_pattern: '^[A-Za-z][A-Za-z0-9_-]*$', references: [['Executables', '*', 'target'], ['workflow_locations', '*', 'host']] },
            { path: ['Executables'] },
          ],
        },
        'independent::Check': {
          type: 'independent::Check', node_type: 'void_function',
          inputs: {}, outputs: {}, class_name: value,
        },
        'independent::QueueExample': {
          type: 'independent::QueueExample', node_type: 'void_function',
          inputs: {}, outputs: {}, display_name: 'Queue example', class_name: 'Queue example',
          configuration: { Catalog: { Queues: { short: {}, long: {} } }, Queue: ${JSON.stringify(leaf('short'))} },
          configuration_schema: {
            properties: { Queue: { properties: { value: { 'x-coral-keys-of': ['Catalog', 'Queues'] } } } },
          },
        },
        'independent::BrokenTemplate': {
          type: 'independent::BrokenTemplate', node_type: 'void_function',
          inputs: {}, outputs: {}, class_name: 'Broken template',
          configuration: { Label: configuration.Label },
          configuration_schema: { required: ['Unknown'] },
        },
      } }))
    }
  `
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
      CORAL_CONFIGURATION: profile,
    },
  })
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('flow-canvas')).toBeVisible()
    const sidebar = page.getByTestId('sidebar')
    await expect(sidebar.locator('[data-class-name="Before"]')).toBeAttached()
    await expect(
      sidebar.locator('[data-class-name="Broken template"]')
    ).toHaveCount(0)
    await expect(
      page.getByText('Discovery skipped independent::BrokenTemplate', {
        exact: false,
      })
    ).toBeVisible()
    await clip.pinNodesPanel(page)
    await page.getByTitle('Settings', { exact: true }).click()
    const menuItem = page.getByRole('button', {
      name: 'Backend Settings',
      exact: true,
    })
    await clip.step(page, 'Choose Settings, then Backend Settings.', {
      target: menuItem,
    })
    await menuItem.click()
    const backendSettings = page.locator('#settings-modal')
    await app.evaluate(
      ({ dialog }, paths) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [paths.shift()!],
        })
      },
      [incompatible, compatible]
    )
    await expect(
      backendSettings.getByRole('heading', { name: 'Backend Settings' })
    ).toBeVisible()
    await expect(
      backendSettings.getByRole('button', { name: 'Validate & Sync' })
    ).toHaveCount(0)
    const label = backendSettings.getByRole('textbox', { name: 'Label' })
    await expect(label).toHaveValue('Before')
    await expect(
      backendSettings.getByRole('button', { name: 'Delete parameter Label' })
    ).toHaveCount(0)
    await expect(
      backendSettings.getByRole('button', { name: 'Delete section Hosts' })
    ).toHaveCount(0)
    const hosts = backendSettings.getByRole('combobox', {
      name: 'Add setting to Hosts',
      exact: true,
    })
    await expect(hosts.locator('option')).toHaveText(['+', 'Host section'])
    const importFile = backendSettings.getByRole('button', {
      name: 'Import from file',
    })
    await importFile.click()
    await expect(backendSettings.getByRole('alert')).toContainText(
      'independent/other-plugin'
    )
    await expect(label).toHaveValue('Before')
    expect(await readFile(profile, 'utf8')).toEqual(initial)
    const save = backendSettings.getByRole('button', {
      name: 'Save to backend settings',
      exact: true,
    })
    await label.fill('Rejected by schema')
    await save.click()
    await expect(label).toHaveAttribute('aria-invalid', 'true')
    await expect(label).toBeFocused()
    await expect(backendSettings.getByText('1 problem')).toBeVisible()
    expect(await readFile(profile, 'utf8')).toEqual(initial)
    await label.fill('Invalid')
    await save.click()
    await expect(
      page.getByText('Choose a valid backend label', { exact: false })
    ).toBeVisible()
    expect(await readFile(profile, 'utf8')).toEqual(initial)
    await importFile.click()
    await expect(label).toHaveValue('After')
    expect(await readFile(profile, 'utf8')).toEqual(initial)
    await expect(
      backendSettings.getByRole('button', { name: 'Rename section Hosts' })
    ).toHaveCount(0)
    await expect(
      backendSettings.getByRole('button', { name: 'Rename section results' })
    ).toHaveCount(0)
    await backendSettings
      .getByRole('button', { name: 'Rename section cluster' })
      .click()
    const name = backendSettings.getByRole('textbox', {
      name: 'New section name',
    })
    const rename = backendSettings.getByRole('button', {
      name: 'Rename',
      exact: true,
    })
    await expect(name).toHaveValue('cluster')
    await name.fill(' ')
    await rename.click()
    await expect(backendSettings.getByRole('alert')).toContainText(
      'Enter a section name'
    )
    await name.fill('local')
    await rename.click()
    await expect(backendSettings.getByRole('alert')).toContainText(
      'already in use'
    )
    await name.fill('invalid host')
    await rename.click()
    await expect(backendSettings.getByRole('alert')).toContainText('must match')
    await name.fill('hpc')
    await name.press('Enter')
    await expect(
      backendSettings.getByRole('button', { name: 'Rename section hpc' })
    ).toBeVisible()
    await backendSettings
      .getByRole('button', { name: 'Rename section solver' })
      .click()
    await name.fill('solver-v2')
    await rename.click()
    const existingSolver = backendSettings
      .locator('summary')
      .filter({ hasText: 'solver-v2' })
    await existingSolver.locator('span').first().click()
    const existingTarget = existingSolver.locator('..').getByRole('combobox', {
      name: 'target',
      exact: true,
    })
    await expect(existingTarget).toHaveValue('hpc')
    await expect(existingTarget.locator('option')).toHaveText(['local', 'hpc'])

    await backendSettings.locator('summary').filter({ hasText: 'hpc' }).click()
    await expect(
      backendSettings.getByRole('button', { name: 'Delete parameter address' })
    ).toBeVisible()
    const add = backendSettings.getByRole('button', {
      name: 'Add',
      exact: true,
    })
    await backendSettings
      .getByRole('button', { name: 'Add Limits', exact: true })
      .click()
    await backendSettings
      .locator('summary')
      .getByText('Limits', { exact: true })
      .click()
    await backendSettings.getByRole('button', { name: 'Add Tolerance' }).click()
    const tolerance = backendSettings.getByRole('spinbutton', {
      name: 'Tolerance',
    })
    await expect(tolerance).toHaveAttribute('step', 'any')
    await tolerance.fill('0.25')
    await tolerance.press('Tab')
    await backendSettings.getByRole('button', { name: 'Add Retries' }).click()
    const retries = backendSettings.getByRole('spinbutton', { name: 'Retries' })
    await expect(retries).toHaveAttribute('step', '1')
    await retries.fill('3')
    await retries.press('Tab')

    const executables = backendSettings.getByRole('combobox', {
      name: 'Add setting to Executables',
      exact: true,
    })
    await expect(executables.locator('option')).toHaveText(['+', 'Executable'])
    await clip.step(page, 'Under Executables, choose + → Executable.', {
      target: executables,
    })
    await executables.selectOption({ label: 'Executable' })
    await backendSettings
      .getByRole('textbox', { name: 'Section name', exact: true })
      .fill('local_solver')
    await clip.step(page, 'Name the new executable section and click Add.', {
      target: add,
    })
    await add.click()
    const summary = backendSettings
      .locator('summary')
      .filter({ hasText: 'local_solver' })
    await summary.locator('span').first().click()
    const executable = summary.locator('..')
    const binary = executable.getByRole('textbox', {
      name: 'binary',
      exact: true,
    })
    const nodeId = executable.getByRole('textbox', {
      name: 'node_id',
      exact: true,
    })
    const target = executable.getByRole('combobox', {
      name: 'target',
      exact: true,
    })
    await expect(binary).toHaveValue('')
    await expect(nodeId).toHaveValue('')
    await expect(target).toHaveValue('local')
    await expect(
      executable.getByRole('button', { name: 'Delete parameter binary' })
    ).toHaveCount(0)
    await expect(
      executable.getByRole('button', { name: 'Delete section local_solver' })
    ).toBeVisible()
    const addTimeout = executable.getByRole('button', { name: 'Add timeout' })
    const addQueue = executable.getByRole('button', { name: 'Add batch_queue' })
    await expect(addTimeout).toBeVisible()
    await expect(addQueue).toHaveCount(0)
    await target.selectOption('hpc')
    await expect(addQueue).toBeVisible()
    await target.selectOption('local')
    await expect(addQueue).toHaveCount(0)
    await addTimeout.click()
    await expect(addTimeout).toHaveCount(0)
    await executable
      .getByRole('button', { name: 'Delete parameter timeout' })
      .click()
    await page
      .locator('#confirm-action')
      .getByRole('button', { name: 'Delete', exact: true })
      .click()
    await expect(
      executable.getByRole('spinbutton', { name: 'timeout' })
    ).toHaveCount(0)
    await addTimeout.click()
    if (!clip.enabled) {
      const output = executable.getByRole('combobox', { name: 'Add output as' })
      await expect(output).toHaveCount(1)
      await expect(output).toHaveAccessibleDescription(
        'Choose a path or a group of settings.'
      )
      await expect(output.locator('option')).toHaveText([
        'Add as…',
        'Text',
        'Section',
      ])
      await output.selectOption('text')
      await expect(
        executable.getByRole('textbox', { name: 'output', exact: true })
      ).toBeFocused()
      await executable
        .getByRole('button', { name: 'Delete parameter output' })
        .click()
      await page
        .locator('#confirm-action')
        .getByRole('button', { name: 'Delete', exact: true })
        .click()
      await output.selectOption('section')
      await expect(
        executable.locator('summary').filter({ hasText: /^output/ })
      ).toBeFocused()
      await expect(output).toHaveCount(0)
    }
    await save.click()
    await expect(binary).toHaveAttribute('aria-invalid', 'true')
    await binary.fill('/bin/echo')
    await expect(binary).not.toHaveAttribute('aria-invalid')
    await binary.press('Tab')
    await nodeId.fill('LocalSolver')
    await nodeId.press('Tab')
    if (clip.enabled) await nodeId.scrollIntoViewIfNeeded()
    await clip.step(page, 'Set target, binary and node_id, then save.', {
      target: nodeId,
      seconds: 3,
    })
    await save.click()
    await expect(backendSettings).toBeHidden()
    await expect(sidebar.locator('[data-class-name="After"]')).toBeAttached()
    const { configuration: saved, backend } = JSON.parse(
      await readFile(profile, 'utf8')
    )
    expect(saved.Executables.local_solver).toMatchObject({
      target: { value: 'local' },
      binary: { value: '/bin/echo' },
      node_id: { value: 'LocalSolver' },
      timeout: { value: '0' },
      ...(!clip.enabled && { output: {} }),
    })
    await clip.step(page, 'The executable configuration has been saved.')
    await clip.finish()
    delete saved.Executables.local_solver
    expect({ configuration: saved, backend }).toEqual({
      backend: { id: 'independent' },
      configuration: {
        Label: { ...leaf('After'), default_value: 'Before' },
        Hosts: {
          hpc: {
            address: leaf('cluster.example.test'),
            Limits: {
              Tolerance: {
                ...leaf('0'),
                value: '0.25',
                pattern: '[Double]',
                pattern_description: '[Double]',
                editor: { kind: 'number' },
                __extra: true,
              },
              Retries: {
                ...leaf('0'),
                value: '3',
                pattern: '[Integer]',
                pattern_description: '[Integer]',
                editor: { kind: 'integer' },
                __extra: true,
              },
            },
          },
          local: { address: leaf('127.0.0.1') },
        },
        Executables: {
          'solver-v2': {
            target: leaf('hpc'),
            binary: leaf('/bin/true'),
            node_id: leaf('StableSolver'),
          },
        },
        workflow_locations: { results: { host: leaf('hpc') } },
      },
    })
    await simulateDragToCanvas(
      page,
      sidebar
        .locator('[data-class-name="Queue example"]')
        .getByTestId('sidebar-node')
    )
    await page.getByRole('button', { name: 'Configure Queue example' }).click()
    const queue = page.getByRole('combobox', { name: 'Queue', exact: true })
    await expect(queue.locator('option')).toHaveText(['short', 'long'])
    await queue.selectOption('long')
    await expect(queue).toHaveValue('long')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await writeFile(profile, settingsFile('Rejected by schema'))
    const invalidDiscovery = await page.evaluate(() =>
      window.electron?.workflow.exchange({ version: 1, operation: 'describe' })
    )
    expect(invalidDiscovery).toMatchObject({
      error: {
        code: 'invalid_configuration',
        message: expect.stringContaining('configuration/Label/value'),
      },
    })
    await expect(sidebar.locator('[data-class-name="After"]')).toBeAttached()
  } finally {
    await app.close()
  }
})
