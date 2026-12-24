import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from 'playwright'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const root = fileURLToPath(new URL('../../', import.meta.url))
const workspace = await mkdtemp('/tmp/dealiix-mcp-')
const socket = join(workspace, 'workflow.sock')
const client = new Client({ name: 'dealiix-desktop-demo', version: '0.1.0' })
let app

async function call(name, args = {}, expectedError) {
  const reply = await client.callTool({ name, arguments: args })
  const data = reply.structuredContent
  assert.ok(data, JSON.stringify(reply))
  if (expectedError)
    assert.equal(data.error?.code, expectedError, JSON.stringify(data))
  else assert.ok(!data.error && !reply.isError, JSON.stringify(data))
  return data
}

try {
  app = await electron.launch({
    args: [root, '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: join(workspace, 'profile'),
      XDG_CONFIG_HOME: join(workspace, 'config'),
      XDG_STATE_HOME: join(workspace, 'state'),
      CORAL_MCP_SOCKET: socket,
      CORAL_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        join(root, 'test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  const page = await app.firstWindow()
  await page.getByTestId('flow-canvas').waitFor()
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        join(root, 'dist-electron/tools/workflow-mcp/server.mjs'),
        '--desktop-socket',
        socket,
      ],
    })
  )
  const service = await call('describe_service')
  assert.equal(service.id, 'mock')
  assert.equal(service.mode, 'desktop')
  const snapshot = await call('get_active_workflow')
  const edited = await call('add_workflow_node', {
    document: snapshot.document,
    type: 'int',
    id: 'mcp-number',
    settings: { name: 'MCP Number', value: 7 },
  })
  const positioned = await call('move_workflow_node', {
    document: edited.document,
    id: 'mcp-number',
    position: { x: 120, y: 145 },
  })
  const applied = await call('apply_active_workflow', {
    ...positioned,
    revision: snapshot.revision,
  })
  const node = page
    .locator('.svelte-flow__node')
    .filter({ hasText: 'MCP Number' })
  await node.waitFor()
  assert.deepEqual(applied.document.workflow.nodes['0'].position, {
    x: 120,
    y: 145,
  })
  const validated = await call('validate_workflow', {
    document: applied.document,
  })
  assert.equal(validated.result.valid, true)
  const submitted = await call('submit_workflow', {
    document: applied.document,
    request_key: 'desktop-demo',
  })
  const status = await call('inspect_workflow_run', {
    run_id: submitted.result.run_id,
  })
  assert.equal(status.result.run_id, submitted.result.run_id)
  await call(
    'apply_active_workflow',
    { ...positioned, revision: snapshot.revision },
    'workflow_conflict'
  )
  await page.keyboard.press(
    process.platform === 'darwin' ? 'Meta+z' : 'Control+z'
  )
  await node.waitFor({ state: 'detached' })
  const undone = await call('get_active_workflow')
  assert.deepEqual(undone.document.workflow.nodes, {})
  let { document } = await call('edit_workflow_dashboard', {
    document: undone.document,
    edits: [
      { action: 'put_view', view: 'details', name: 'Result details' },
      {
        action: 'put_panel',
        view: 'dashboard',
        panel: 'controls',
        label: 'Simulation controls',
        grid: { x: 0, y: 0, w: 6, h: 4 },
        items: [{ id: 'run', kind: 'run_controls' }],
      },
      {
        action: 'put_item',
        view: 'dashboard',
        panel: 'controls',
        item: {
          id: 'details',
          kind: 'dashboard_link',
          view_id: 'details',
          label: 'Result details',
        },
      },
    ],
  })
  let canvas = await call('apply_active_workflow', {
    document,
    revision: undone.revision,
  })
  await call('open_active_dashboard')
  const panel = page.locator('[data-panel="controls"]')
  await panel.waitFor()
  assert.equal(await panel.getAttribute('gs-w'), '6')
  ;({ document } = await call('edit_workflow_dashboard', {
    document: canvas.document,
    edits: [
      {
        action: 'put_panel',
        view: 'dashboard',
        panel: 'controls',
        grid: { x: 0, y: 0, w: 12, h: 4 },
      },
    ],
  }))
  canvas = await call('apply_active_workflow', {
    document,
    revision: canvas.revision,
  })
  await page.locator('[data-panel="controls"][gs-w="12"]').waitFor()
  await page
    .getByRole('button', { name: 'Result details', exact: true })
    .click()
  await page
    .getByRole('navigation', { name: 'Dashboard path' })
    .locator('[aria-current="location"]')
    .filter({ hasText: /^Result details$/ })
    .waitFor()
  assert.equal(
    canvas.document.extensions['dealiix.dashboard.v1'].views.dashboard.panels[0]
      .items.length,
    2
  )
  console.log(
    'Desktop MCP created a dashboard, resized its open GridStack panel and followed a page link.'
  )
  console.log(
    'Desktop MCP applied a visible positioned node, validated and submitted the graph, rejected a stale edit and supported editor undo.'
  )
} finally {
  await client.close()
  await app?.close()
  await rm(workspace, { recursive: true, force: true })
}
