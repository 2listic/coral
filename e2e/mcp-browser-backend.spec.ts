import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { startPythonBridge } from './pythonBridge'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect, test } from '@playwright/test'
import { exchangeOverHttp } from '../protocol/workflowHttp'

const origin = 'http://127.0.0.1:4173'
const connect = async (endpoint: string, token: string) => {
  const client = new Client({ name: 'browser-exchange-test', version: '1' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        resolve('dist-electron/tools/workflow-mcp/server.mjs'),
        '--backend-url',
        endpoint,
        '--backend-origin',
        origin,
      ],
      env: { ...process.env, CORAL_BACKEND_TOKEN: token },
    })
  )
  return client
}
test('standalone MCP uses the browser connector’s authenticated v1 exchange', async ({}, info) => {
  const bridge = await startPythonBridge(info, origin)
  const { endpoint, ready } = bridge
  try {
    const token = await ready
    const asBrowser = await exchangeOverHttp(
      endpoint,
      token,
      {
        version: 1,
        operation: 'describe',
      },
      { origin }
    )
    expect(asBrowser.ok).toBe(true)
    const { operations, configuration_digest } = (await asBrowser.json()).result
      .__backend
    const accepted = await connect(endpoint, token)
    const rejected = await connect(endpoint, 'invalid-test-token')
    try {
      const discovery = await accepted.callTool({
        name: 'describe_service',
        arguments: {},
      })
      expect(discovery.structuredContent).toMatchObject({
        id: 'orchestrator',
        operations,
        configuration_digest,
      })
      expect(operations).not.toContain('discover_nodes')
      expect(operations).not.toContain('import_workflow_source')
      const localDraft = await accepted.callTool({
        name: 'import_workflow_source',
        arguments: {
          language: 'bash',
          source: '/bin/echo hello',
          options: { mode: 'propose', local_workdir: '/tmp' },
        },
      })
      expect(localDraft.structuredContent).toMatchObject({
        error: { code: 'unsupported_operation' },
      })
      const denied = await accepted.callTool({
        name: 'discover_nodes',
        arguments: { configuration_digest },
      })
      expect(denied.structuredContent).toMatchObject({
        error: { code: 'unsupported_operation' },
      })
      const names = (await accepted.listTools()).tools.map(({ name }) => name)
      expect(names).toContain('validate_workflow')
      expect(names).not.toContain('get_active_workflow')
      const document = JSON.parse(
        await readFile('backend/examples/network.json', 'utf8')
      )
      document.workflow.nodes = Object.fromEntries(
        ['1', '2', '3'].map((key) => [key, document.workflow.nodes[key]])
      )
      document.workflow.edges = Object.fromEntries(
        ['1', '2'].map((key) => [key, document.workflow.edges[key]])
      )
      const validated = await accepted.callTool({
        name: 'validate_workflow',
        arguments: { document },
      })
      expect(validated.structuredContent).toMatchObject({
        result: { valid: true },
      })
      const logs = await accepted.callTool({
        name: 'inspect_workflow_run',
        arguments: { run_id: 'any', operation: 'logs' },
      })
      expect(logs.structuredContent).toMatchObject({
        error: { code: 'unsupported_operation' },
      })
      const unauthorized = await rejected.callTool({
        name: 'describe_service',
        arguments: {},
      })
      expect(unauthorized.structuredContent).toMatchObject({
        error: {
          code: 'backend_transport',
          message: expect.stringContaining('401'),
        },
      })
    } finally {
      await Promise.all([accepted.close(), rejected.close()])
    }
  } finally {
    await bridge.close()
  }
})

test('one MCP client discovers, checks and publishes a node through the editable bridge', async ({}, info) => {
  const bridge = await startPythonBridge(info, origin, 'profile')
  try {
    const client = await connect(bridge.endpoint, await bridge.ready)
    try {
      const call = async (name: string, args: Record<string, unknown> = {}) => {
        const reply = await client.callTool({ name, arguments: args })
        expect(
          reply.isError,
          JSON.stringify(reply.structuredContent)
        ).toBeFalsy()
        return reply.structuredContent!
      }
      const { configuration_digest } = await call('describe_service')
      const translated = await call('import_workflow_source', {
        language: 'bash',
        source: '/usr/bin/wc -l input.txt',
        options: { mode: 'propose', local_workdir: '/tmp' },
      })
      expect(translated).toMatchObject({
        document: { registry: 'orchestrator' },
        configuration_digest,
      })
      const preview = await call('preview_backend_configuration', {
        configuration_digest,
        edits: translated.edits,
      })
      expect(
        await call('check_backend_configuration', {
          configuration_digest,
          configuration: preview.configuration,
          validate_only: true,
        })
      ).toMatchObject({ valid: true, problems: [] })
      const { scope, candidates } = await call('discover_nodes', {
        query: 'echo',
        configuration_digest,
      })
      const echo = (candidates as { label: string; id: string }[]).find(
        (item) => item.label === 'echo'
      )
      expect(echo).toBeDefined()
      const { configuration } = await call('inspect_discovered_nodes', {
        scope,
        candidate_ids: [echo!.id],
        configuration_digest,
      })
      const draft = { configuration, configuration_digest }
      expect(
        await call('check_backend_configuration', {
          ...draft,
          validate_only: true,
        })
      ).toMatchObject({ valid: true })
      expect(await call('describe_service')).toMatchObject({
        configuration_digest,
      })
      expect(
        await call('search_nodes', { query: 'orchestrator::echo' })
      ).toMatchObject({ nodes: [] })
      await call('apply_backend_configuration', draft)
      expect(
        await call('search_nodes', { query: 'orchestrator::echo' })
      ).toMatchObject({ nodes: [{ type: 'orchestrator::echo' }] })
      const stale = await client.callTool({
        name: 'apply_backend_configuration',
        arguments: draft,
      })
      expect(stale.structuredContent).toMatchObject({
        error: { code: 'stale_configuration' },
      })
    } finally {
      await client.close()
    }
  } finally {
    await bridge.close()
  }
})
