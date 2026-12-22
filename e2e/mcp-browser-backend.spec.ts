import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { startPythonBridge } from './pythonBridge'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect, test } from '@playwright/test'
import { exchangeOverHttp } from '../protocol/workflowHttp'

test('standalone MCP uses the browser connector’s authenticated v1 exchange', async ({}, info) => {
  const origin = 'http://127.0.0.1:4173'
  const bridge = await startPythonBridge(info, origin)
  const { endpoint, ready } = bridge
  const connect = async (token: string) => {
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
    const accepted = await connect(token)
    const rejected = await connect('invalid-test-token')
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
