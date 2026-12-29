import {
  _electron as electron,
  expect,
  type Locator,
  type TestInfo,
} from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export async function executableSetup(info: TestInfo) {
  const helper = info.outputPath('backend.cjs')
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
        dependency_ports: leaf('false'),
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
    $defs: {
      boolean: { properties: { value: { enum: ['true', 'false'] } } },
    },
    additionalProperties: false,
    required: ['Label', 'Hosts', 'Executables', 'workflow_locations'],
    properties: {
      Label: {
        properties: { value: { not: { const: 'Rejected by schema' } } },
      },
      dependency_ports: { $ref: '#/$defs/boolean', title: 'Dependency ports' },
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
          node_type: 'void_function',
          inputs: {}, outputs: {}, class_name: value,
        },
        'independent::QueueExample': {
          node_type: 'void_function',
          inputs: {}, outputs: {}, display_name: 'Queue example', class_name: 'Queue example',
          configuration: { Catalog: { Queues: { short: {}, long: {} } }, Queue: ${JSON.stringify(leaf('short'))} },
          configuration_schema: {
            properties: { Queue: { properties: { value: { 'x-coral-keys-of': ['Catalog', 'Queues'] } } } },
          },
        },
        'independent::BrokenTemplate': {
          node_type: 'void_function',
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
  return { app, profile, initial, leaf, settingsFile, incompatible, compatible }
}
export async function openExecutable(backendSettings: Locator, add: Locator) {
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
  return { binary, nodeId, target, executable }
}
