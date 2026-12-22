import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

test('selects a connected File inside CORAL and identifies a broken reference', async ({}, info) => {
  const file = 'orchestrator::LocalFile'
  const stage = 'orchestrator::Coral'
  const type = 'orchestrator::file'
  const text = 'std::string'
  const filePorts = { inputs: {}, outputs: { read: { name: 'Read by', type } } }
  const stagePorts = { inputs: {}, outputs: {} }
  const literalPorts = {
    inputs: {},
    outputs: { self: { name: 'self', type: text } },
  }
  const registry = {
    __backend: {
      id: 'orchestrator',
      version: 'test',
      operations: ['describe', 'resolve_files'],
      configuration_digest: '',
      registry_digest: 'sha256:' + 'a'.repeat(64),
    },
    [file]: { ...filePorts, type: file, node_type: 'void_function' },
    [stage]: {
      ...stagePorts,
      type: stage,
      display_name: 'Reference solver',
      node_type: 'network',
      dynamic_ports: {
        inputs: { type, label: 'Input file', binding: 'alias' },
      },
      file_references: {
        file_type: type,
        inputs: '{input:{id}}',
        outputs: '{output:{id}}',
      },
      value: {
        registry: {
          __backend: { id: 'coral' },
          [text]: {
            ...literalPorts,
            type: text,
            node_type: 'elementary_constructor',
            value: '',
          },
        },
      },
    },
  }
  const document = {
    version: 1,
    registry: 'orchestrator',
    registries: {
      orchestrator: { [file]: filePorts, [stage]: stagePorts },
      coral: { [text]: literalPorts },
    },
    workflow: {
      nodes: {
        '0': {
          kind: 'registered',
          type: file,
          configuration: { path: 'case.prm' },
        },
        '1': {
          kind: 'delegated',
          type: stage,
          name: 'Solver',
          registry: 'coral',
          file_inputs: [{ id: 'settings' }],
          workflow: {
            nodes: {
              '0': {
                kind: 'registered',
                type: text,
                name: 'Request path',
                value: 'old.prm',
              },
            },
            edges: {},
          },
        },
      },
      edges: {
        '0': {
          source: { node: '0', port: 'read' },
          target: { node: '1', port: 'input-file-1' },
        },
      },
    },
  }
  const source = info.outputPath('workflow.json')
  const helper = info.outputPath('describe.cjs')
  await mkdir(dirname(source), { recursive: true })
  await writeFile(source, JSON.stringify(document))
  await writeFile(
    helper,
    `const request = JSON.parse(require('node:fs').readFileSync(0, 'utf8'))
    const connections = request.connections
    const choices = connections?.inputs['input-file-1']?.length
      ? [{ token: '{input:settings}', label: 'Input · settings — case.prm' }] : []
    const result = request.operation === 'describe' ? ${JSON.stringify(registry)}
      : { choices, valid: ['{input:settings}', '{input:case.prm}'] }
    console.log(JSON.stringify({version: 1, operation: request.operation, result}))`
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      DEALIIX_CONFIGURATION: '',
      DEALIIX_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
    },
  })
  try {
    const page = await app.firstWindow()
    const paletteToggle = page.getByTitle(
      'Switch between fixed and collapsible menu'
    )
    if ((await paletteToggle.getAttribute('aria-pressed')) !== 'true')
      await paletteToggle.click()
    await expect(
      page.getByTestId('sidebar-node').filter({ hasText: 'Reference solver' })
    ).toBeVisible({ timeout: 15000 })
    await page.getByTestId('import-graph-input').setInputFiles(source)
    await page
      .getByRole('group', { name: 'Solver', exact: true })
      .getByTitle('Open subnetwork')
      .click()
    const literal = page.getByRole('group', {
      name: 'Request path',
      exact: true,
    })
    const edit = literal.getByRole('textbox')
    await expect(edit).toHaveValue('old.prm')
    const picker = literal.getByRole('combobox', {
      name: 'Insert connected File',
    })
    await picker.selectOption({ label: 'Input · settings — case.prm' })
    await expect(edit).toHaveValue('{input:settings}')
    await expect(edit).toHaveAttribute('aria-invalid', 'false')
    await edit.fill('{input:typo}')
    await expect(
      literal.getByText(/Unresolved File reference.*typo/)
    ).toBeVisible()
    await edit.fill('{input:case.prm}')
    await expect(edit).toHaveAttribute('aria-invalid', 'false')
    await picker.selectOption('{input:settings}')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page
      .getByRole('group', { name: 'Solver', exact: true })
      .getByTitle('Open subnetwork')
      .click()
    await expect(edit).toHaveValue('{input:settings}')
  } finally {
    await app.close()
  }
})
