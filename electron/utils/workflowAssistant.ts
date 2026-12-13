import { app, ipcMain } from 'electron/main'
import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import type { AgentSession } from '@earendil-works/pi-coding-agent'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import type { McpServer } from '@modelcontextprotocol/server'
import Type from 'typebox'
import type {
  AssistantEvent,
  AssistantProposal,
} from '../../src/lib/types/workflowAssistant.js'

type JsonObject = Record<string, unknown>
type Dispatch = (request: JsonObject) => Promise<unknown>
type Draft = AssistantProposal & { document: JsonObject; revision: string }
type Turn = { draft?: Draft; proposal?: Draft; cancelled: boolean }

const discover = ['search_nodes', 'describe_node', 'get_active_workflow']
const edit = ['add_workflow_node', 'connect_workflow_ports']
const instructions = [
  'You are the dealiiX-platform workflow assistant. Answer in the user’s language.',
  'Use the active workflow and the selected backend registry as the source of truth.',
  'Use stable workflow instance IDs and public port IDs. Inspect registered node types and ports before editing.',
  'You can stage additions and connections. Call propose_workflow once the requested draft is complete.',
  'The editor applies a proposal only after the user clicks Apply to workflow. Report any validation error.',
].join(' ')

export function registerWorkflowAssistant(
  window: () => BrowserWindow | null,
  dispatch: Dispatch
) {
  const modelId = process.env.DEALIIX_ASSISTANT_MODEL || 'gpt-5.4-mini'
  let apiKey = process.env.OPENAI_API_KEY?.trim() || ''
  let runtime: ReturnType<typeof loadRuntime> | undefined
  let client: Client | undefined
  let session: AgentSession | undefined
  let turn: Turn | undefined
  let proposal: Draft | undefined
  let applying = false
  let senderId: number | undefined

  async function loadRuntime() {
    const pi = await import('@earendil-works/pi-coding-agent')
    const models = await pi.ModelRuntime.create({
      authPath: join(app.getPath('userData'), 'assistant-auth.json'),
      modelsPath: null,
      refreshOnCreate: false,
    })
    if (process.env.OPENAI_BASE_URL)
      models.registerProvider('openai', {
        baseUrl: process.env.OPENAI_BASE_URL,
      })
    const model = models.getModel('openai', modelId)
    if (!model) throw new Error(`Pi does not list OpenAI model ${modelId}.`)
    return { pi, models, model }
  }

  async function connectMcp() {
    if (client) return client
    const bundle = join(
      app.getAppPath(),
      'dist-electron/tools/workflow-mcp/managed.mjs'
    )
    const { desktopWorkflowMcp } = (await import(
      pathToFileURL(bundle).href
    )) as {
      desktopWorkflowMcp: (dispatch: Dispatch) => {
        createServer: () => McpServer
      }
    }
    const [local, remote] = InMemoryTransport.createLinkedPair()
    const connection = new Client({ name: 'dealiix-assistant', version: '1' })
    const server = desktopWorkflowMcp(dispatch).createServer()
    try {
      await server.connect(remote)
      await connection.connect(local)
      client = connection
      return client
    } catch (error) {
      await server.close()
      throw error
    }
  }

  async function call(
    name: string,
    args: JsonObject = {},
    signal?: AbortSignal
  ) {
    const result = await (
      await connectMcp()
    ).callTool({ name, arguments: args }, { signal })
    const data = result.structuredContent as JsonObject | undefined
    if (result.isError || data?.error || !data) {
      const message = (data?.error as { message?: string })?.message
      throw new Error(
        message ||
          result.content.find((item) => item.type === 'text')?.text ||
          `MCP tool ${name} failed.`
      )
    }
    return data
  }

  async function validate(draft: Draft, signal?: AbortSignal) {
    const reply = await call(
      'validate_workflow',
      { document: draft.document },
      signal
    )
    const result = reply.result as { valid?: boolean } | undefined
    if (result?.valid !== true)
      throw new Error(
        'Workflow validation failed: ' + JSON.stringify(result ?? reply)
      )
  }

  async function createSession() {
    const { pi, models, model } = await (runtime ??= loadRuntime())
    await models.setRuntimeApiKey('openai', apiKey)
    const connection = await connectMcp()
    const { tools } = await connection.listTools()
    const customTools = tools
      .filter(({ name }) => discover.includes(name) || edit.includes(name))
      .map(({ name, description, inputSchema }) => {
        const stagesChange = edit.includes(name)
        const { document: _document, ...properties } =
          inputSchema.properties ?? {}
        return pi.defineTool({
          name,
          label: name.replaceAll('_', ' '),
          description: stagesChange
            ? 'Stage a change to the active workflow. ' + (description ?? '')
            : (description ?? name),
          parameters: Type.Unsafe<JsonObject>(
            stagesChange
              ? {
                  ...inputSchema,
                  properties,
                  required:
                    inputSchema.required?.filter((key) => key !== 'document') ??
                    [],
                }
              : inputSchema
          ),
          executionMode: 'sequential',
          execute: async (_id, params, signal) => {
            if (!turn || turn.cancelled)
              throw new Error('The turn was stopped.')
            let data: JsonObject
            if (stagesChange) {
              if (!turn.draft) {
                const snapshot = await call('get_active_workflow', {}, signal)
                turn.draft = {
                  document: snapshot.document as JsonObject,
                  revision: snapshot.revision as string,
                  changes: [],
                }
              }
              const draft = turn.draft
              const updated = await call(
                name,
                { ...params, document: draft.document },
                signal
              )
              draft.document = updated.document as JsonObject
              draft.changes.push(
                name === 'add_workflow_node'
                  ? `Add ${params.id} (${params.type})`
                  : `Connect ${portLabel(params.source)} → ${portLabel(params.target)}`
              )
              turn.proposal = undefined
              data = { document: draft.document, changes: draft.changes }
            } else {
              data = await call(name, params, signal)
            }
            return {
              content: [{ type: 'text', text: JSON.stringify(data) }],
              details: undefined,
            }
          },
        })
      })
    const propose = pi.defineTool({
      name: 'propose_workflow',
      label: 'Propose workflow',
      description:
        'Validate the staged workflow and offer the changes to the user.',
      parameters: Type.Object({}),
      executionMode: 'sequential',
      execute: async (_id, _params, signal) => {
        if (!turn?.draft?.changes.length)
          throw new Error('Stage at least one change first.')
        await validate(turn.draft, signal)
        turn.proposal = turn.draft
        return {
          content: [
            {
              type: 'text',
              text: 'Validated. The proposal is ready for user approval.',
            },
          ],
          details: undefined,
        }
      },
    })
    const settings = pi.SettingsManager.inMemory()
    const cwd = app.getAppPath()
    const agentDir = app.getPath('userData')
    const resources = new pi.DefaultResourceLoader({
      cwd,
      agentDir,
      settingsManager: settings,
      systemPrompt: instructions,
      noExtensions: true,
      noSkills: true,
      noPromptTemplates: true,
      noThemes: true,
      noContextFiles: true,
    })
    await resources.reload()
    return (
      await pi.createAgentSession({
        modelRuntime: models,
        model,
        cwd,
        agentDir,
        settingsManager: settings,
        resourceLoader: resources,
        sessionManager: pi.SessionManager.inMemory(),
        tools: [...customTools, propose].map(({ name }) => name),
        customTools: [...customTools, propose],
        thinkingLevel: 'minimal',
      })
    ).session
  }

  function portLabel(value: unknown) {
    const { node, port } = value as { node: string; port: string }
    return `${node}.${port}`
  }

  function status() {
    return { model: modelId, configured: Boolean(apiKey) }
  }

  function reset() {
    if (turn) turn.cancelled = true
    session?.dispose()
    session = undefined
    proposal = undefined
  }

  function handle<T>(
    action: string,
    handler: (event: IpcMainInvokeEvent, input: unknown) => T
  ) {
    ipcMain.handle('workflow-assistant:' + action, async (event, input) => {
      if (event.sender.id !== window()?.webContents.id)
        throw new Error('The assistant is available in the main editor.')
      if (senderId !== event.sender.id) {
        senderId = event.sender.id
        event.sender.once('destroyed', reset)
      }
      try {
        return await handler(event, input)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new Error(
          apiKey ? message.replaceAll(apiKey, '[redacted]') : message
        )
      }
    })
  }

  handle('status', async () => {
    await (runtime ??= loadRuntime())
    return status()
  })
  handle('connect', async (_event, input) => {
    if (turn || applying)
      throw new Error('Wait for the current action to finish.')
    if (typeof input !== 'string' || !input.trim() || input.length > 1024)
      throw new Error('Enter an OpenAI API key.')
    await (runtime ??= loadRuntime())
    reset()
    apiKey = input.trim()
    return status()
  })
  handle('prompt', async (event, text) => {
    if (!apiKey) throw new Error('Connect an OpenAI API key first.')
    if (typeof text !== 'string' || !text.trim() || text.length > 8000)
      throw new Error('Enter a message of up to 8,000 characters.')
    if (turn || applying)
      throw new Error('Wait for the current action to finish.')
    const current: Turn = { cancelled: false }
    turn = current
    proposal = undefined
    let unsubscribe: (() => void) | undefined
    const send = (update: AssistantEvent) => {
      if (!current.cancelled && !event.sender.isDestroyed())
        event.sender.send('workflow-assistant:event', update)
    }
    try {
      const agent = session ?? (await createSession())
      if (current.cancelled) {
        agent.dispose()
        return {}
      }
      session = agent
      unsubscribe = agent.subscribe((update) => {
        if (
          update.type === 'message_update' &&
          update.assistantMessageEvent.type === 'text_delta'
        )
          send({ kind: 'text', delta: update.assistantMessageEvent.delta })
        if (update.type === 'tool_execution_start')
          send({ kind: 'tool', name: update.toolName.replaceAll('_', ' ') })
      })
      await agent.prompt(text.trim(), { expandPromptTemplates: false })
      if (current.cancelled) return {}
      const message = agent.messages.at(-1)
      if (message?.role === 'assistant' && message.stopReason === 'error')
        throw new Error(message.errorMessage || 'The model request failed.')
      proposal = current.proposal
      return { proposal: proposal && { changes: proposal.changes } }
    } finally {
      unsubscribe?.()
      turn = undefined
    }
  })
  handle('abort', async () => {
    if (!turn) return
    turn.cancelled = true
    await session?.abort()
  })
  handle('apply', async () => {
    if (!proposal || applying || turn)
      throw new Error('There is no proposal ready to apply.')
    const draft = proposal
    proposal = undefined
    applying = true
    try {
      await validate(draft)
      await call('apply_active_workflow', {
        revision: draft.revision,
        document: draft.document,
      })
    } finally {
      applying = false
    }
  })
  handle('discard', () => {
    proposal = undefined
  })
  handle('reset', reset)
  app.once('before-quit', () => {
    reset()
    void client?.close()
  })
}
