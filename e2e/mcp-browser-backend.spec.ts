import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { request as requestHttp } from 'node:http'
import {
  createServer as createHttpsServer,
  request as requestHttps,
} from 'node:https'
import { resolve } from 'node:path'
import { startPythonBridge } from './pythonBridge'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect, test } from '@playwright/test'
import { exchangeOverHttp, remoteBackendUrl } from '../protocol/workflowHttp'

const origin = 'http://127.0.0.1:4173'
const connect = async (
  endpoint: string,
  token: string,
  extraEnv: Record<string, string> = {}
) => {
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
      env: { ...process.env, ...extraEnv, CORAL_BACKEND_TOKEN: token },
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
        await readFile('backends/python/examples/network.json', 'utf8')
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

test('authenticated HTTPS root configuration persists and rejects a stale write', async ({}, info) => {
  const certificate = info.outputPath('loopback.crt')
  const key = info.outputPath('loopback.key')
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      key,
      '-out',
      certificate,
      '-days',
      '1',
      '-subj',
      '/CN=Coral test',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
    ],
    { stdio: 'ignore' }
  )
  const tls = { cert: await readFile(certificate), key: await readFile(key) }

  // The documented demo mode allows the same restricted edit in a container.
  // Keep the backend on loopback; terminate TLS in a test-only reverse proxy.
  const bridge = await startPythonBridge(info, origin, 'demo')
  const proxy = createHttpsServer(tls, (incoming, outgoing) => {
    const request = requestHttp(
      bridge.endpoint,
      {
        method: incoming.method,
        headers: { ...incoming.headers, host: new URL(bridge.endpoint).host },
      },
      (reply) => {
        outgoing.writeHead(reply.statusCode ?? 502, reply.headers)
        reply.pipe(outgoing)
      }
    )
    request.on('error', () => outgoing.destroy())
    incoming.pipe(request)
  })
  proxy.listen(0, '127.0.0.1')
  try {
    await once(proxy, 'listening')
    const address = proxy.address()
    if (!address || typeof address === 'string')
      throw new Error('Missing HTTPS listener')
    const endpoint = remoteBackendUrl(
      `https://127.0.0.1:${address.port}/exchange`
    )
    const token = await bridge.ready
    const client = await connect(endpoint, token, {
      NODE_EXTRA_CA_CERTS: certificate,
    })
    try {
      const readRoot = async () => {
        const reply = await client.callTool({
          name: 'describe_backend_configuration',
          arguments: { configuration_path: [], refresh: true },
        })
        expect(
          reply.isError,
          JSON.stringify(reply.structuredContent)
        ).toBeFalsy()
        return reply.structuredContent as {
          configuration_digest: string
          configuration: {
            Executables: {
              CountLines: { argv: Record<string, { value: string }> }
            }
          }
        }
      }
      const initial = await readRoot()
      expect(initial).toMatchObject({
        operations: expect.arrayContaining(['configure']),
        destination: 'backend_profile',
        using_configuration_file: false,
        configuration: {
          Executables: { CountLines: { argv: { 0: { value: '-l' } } } },
        },
      })
      const draft = structuredClone(initial.configuration)
      draft.Executables.CountLines.argv['0'].value = '-w'
      const saved = await client.callTool({
        name: 'apply_backend_configuration',
        arguments: {
          configuration: draft,
          configuration_digest: initial.configuration_digest,
        },
      })
      expect(saved.isError, JSON.stringify(saved.structuredContent)).toBeFalsy()
      expect(saved.structuredContent).toMatchObject({
        destination: 'backend_profile',
        save_required: false,
      })
      const committed = await readRoot()
      expect(committed.configuration_digest).not.toBe(
        initial.configuration_digest
      )
      expect(
        committed.configuration.Executables.CountLines.argv['0'].value
      ).toBe('-w')

      // Check the backend's rejection, not just the MCP client's earlier guard.
      draft.Executables.CountLines.argv['0'].value = '-c'
      const body = JSON.stringify({
        version: 1,
        operation: 'configure',
        configuration: draft,
        configuration_digest: initial.configuration_digest,
      })
      const stale = await new Promise<{ status?: number; json: unknown }>(
        (resolve, reject) => {
          const request = requestHttps(
            endpoint,
            {
              method: 'POST',
              ca: tls.cert,
              headers: {
                authorization: 'Bearer ' + token,
                origin,
                'content-type': 'application/json',
                'content-length': Buffer.byteLength(body),
              },
            },
            (response) => {
              let json = ''
              response.setEncoding('utf8').on('data', (part) => {
                json += part
              })
              response.on('end', () => {
                try {
                  resolve({
                    status: response.statusCode,
                    json: JSON.parse(json),
                  })
                } catch (error) {
                  reject(error)
                }
              })
              response.on('error', reject)
            }
          )
          request.on('error', reject).end(body)
        }
      )
      expect(stale).toMatchObject({
        status: 200,
        json: { error: { code: 'stale_configuration' } },
      })
      expect(await readRoot()).toEqual(committed)
      const file = JSON.parse(
        await readFile(info.outputPath('backend.config.json'), 'utf8')
      )
      expect(file.configuration.Executables.CountLines.argv['0'].value).toBe(
        '-w'
      )
    } finally {
      await client.close()
    }
  } finally {
    try {
      await new Promise<void>((done) => proxy.close(() => done()))
    } finally {
      await bridge.close()
    }
  }
})

test('one MCP client discovers, checks and publishes a node through the editable bridge', async ({}, info) => {
  const bridge = await startPythonBridge(info, origin, 'editable')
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
