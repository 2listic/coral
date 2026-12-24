import { mcpToolTimeoutMs } from '../../../protocol/workflowTimeouts.ts'
import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { Server } from '@modelcontextprotocol/server'
import type { BackendLaunch } from '../../../src/lib/types/frontendSettings.js'

type Companion =
  | { kind: 'configuration-admin'; documentation?: string; bash?: boolean }
  | { kind: 'stdio'; command: string[]; cwd: string }

function commandArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value[0] !== '' &&
    value.every(
      (argument) => typeof argument === 'string' && !argument.includes('\0')
    )
  )
}

export async function findCompanion(
  launch: BackendLaunch,
  override?: string[]
): Promise<Companion | undefined> {
  if (override)
    return { kind: 'stdio', command: override, cwd: dirname(override[0]) }
  // Check an interpreter's entry point first, then the backend executable.
  for (const program of [launch.command[1], launch.command[0]]) {
    if (!program || !isAbsolute(program)) continue
    const manifest = program + '.mcp.json'
    let contents: string
    try {
      contents = await readFile(manifest, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
      throw error
    }
    const spec = JSON.parse(contents)
    const directory = dirname(manifest)
    if (
      spec?.kind === 'configuration-admin' &&
      (spec.documentation === undefined ||
        typeof spec.documentation === 'string')
    ) {
      return {
        kind: 'configuration-admin',
        bash: spec.bash === true,
        documentation: spec.documentation
          ? resolve(directory, spec.documentation)
          : undefined,
      } as const
    }
    if (spec?.kind === 'stdio' && commandArray(spec.command)) {
      const [executable, ...args] = spec.command
      return {
        kind: 'stdio',
        command: [resolve(directory, executable), ...args],
        cwd: directory,
      } as const
    }
    throw new Error('Invalid backend MCP descriptor')
  }
}

export function companionClient(
  spec: Extract<Companion, { kind: 'stdio' }>,
  launch: BackendLaunch
) {
  const [executable, ...args] = spec.command
  const client = new Client({ name: 'dealiix-desktop', version: '0.1.0' })
  const transport = new StdioClientTransport({
    command: executable,
    args,
    cwd: spec.cwd,
    env: {
      CORAL_BACKEND_COMMAND: JSON.stringify(launch.command),
      CORAL_CONFIGURATION: launch.configuration ?? '',
      // Existing third-party companions can still read the previous names.
      DEALIIX_BACKEND_COMMAND: JSON.stringify(launch.command),
      DEALIIX_CONFIGURATION: launch.configuration ?? '',
    },
  })
  return { client, connect: () => client.connect(transport, { timeout: 5000 }) }
}

export function companionServer(client: Client) {
  const upstream = client.getServerCapabilities()
  const server = new Server(
    client.getServerVersion() ?? { name: 'backend-mcp', version: '0.1.0' },
    {
      instructions: client.getInstructions(),
      capabilities: {
        ...(upstream?.tools && { tools: {} }),
        ...(upstream?.resources && { resources: {} }),
        ...(upstream?.prompts && { prompts: {} }),
      },
    }
  )
  if (upstream?.tools) {
    server.setRequestHandler('tools/list', ({ params }) =>
      client.request({ method: 'tools/list', params })
    )
    server.setRequestHandler('tools/call', ({ params }) =>
      client.callTool(params, { timeout: mcpToolTimeoutMs })
    )
  }
  if (upstream?.resources) {
    server.setRequestHandler('resources/list', ({ params }) =>
      client.request({ method: 'resources/list', params })
    )
    server.setRequestHandler('resources/templates/list', ({ params }) =>
      client.request({ method: 'resources/templates/list', params })
    )
    server.setRequestHandler('resources/read', ({ params }) =>
      client.readResource(params)
    )
  }
  if (upstream?.prompts) {
    server.setRequestHandler('prompts/list', ({ params }) =>
      client.request({ method: 'prompts/list', params })
    )
    server.setRequestHandler('prompts/get', ({ params }) =>
      client.getPrompt(params)
    )
  }
  return server
}
