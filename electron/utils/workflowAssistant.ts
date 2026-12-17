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
type Turn = {
  draft?: Draft
  proposal?: Draft
  backendConfigured?: boolean
  cancelled: boolean
  agent?: AgentSession
}

const discover = [
  'search_nodes',
  'describe_node',
  'get_active_workflow',
  'describe_backend_configuration',
]
const edit = ['add_workflow_node', 'connect_workflow_ports']
const configure = ['register_executable', 'update_executable']
const instructions = [
  'You are the dealiiX-platform workflow assistant. Answer in the user’s language.',
  'Use the active workflow and the selected backend registry as the source of truth.',
  'Use stable workflow instance IDs and public port IDs. Inspect registered node types and ports before editing.',
  'When the user asks to create or update a backend node type, read its editable configuration and use register_executable for a new entry or update_executable for an existing entry. Send the full definition when updating and keep the registered identity. Make these changes before staging workflow edits. Backend changes persist immediately and refresh discovery. Inspect the refreshed type and ports before using it.',
  'When the user asks to create or configure a node type for reuse, leave it in the palette. Stage an instance or a connection only if the user also asks for a canvas edit. Call propose_workflow only for those staged edits.',
  'The editor applies a proposal only after the user clicks Apply to workflow. Report any validation error.',
].join(' ')

export function registerWorkflowAssistant(
  window: () => BrowserWindow | null,
  dispatch: Dispatch,
  profileOverride: () => string | undefined
) {
  let client: Client | undefined
  let session: ReturnType<typeof createSession> | undefined
  let turn: Turn | undefined
  let proposal: Draft | undefined
  let applying = false
  let senderId: number | undefined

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
        createAssistantServer: () => McpServer
      }
    }
    const [local, remote] = InMemoryTransport.createLinkedPair()
    const connection = new Client({ name: 'dealiix-assistant', version: '1' })
    const server = desktopWorkflowMcp(dispatch).createAssistantServer()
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

  async function draftIsCurrent(draft: Draft, signal?: AbortSignal) {
    const { revision } = await call('get_active_workflow', {}, signal)
    return draft.revision === revision
  }

  async function createSession() {
    const pi = await import('@earendil-works/pi-coding-agent')
    const agentDir = profileOverride() || pi.getAgentDir()
    const connection = await connectMcp()
    const { tools } = await connection.listTools()
    const customTools = tools
      .filter(
        ({ name }) =>
          discover.includes(name) ||
          edit.includes(name) ||
          configure.includes(name)
      )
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
            if (configure.includes(name) && turn.draft)
              throw new Error(
                'Configure backend types before staging workflow changes so the draft uses the refreshed registry.'
              )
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
              if (
                configure.includes(name) &&
                (data.result as JsonObject | undefined)
                  ?.configuration_applied === true
              )
                turn.backendConfigured = true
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
        const current = turn
        const draft = current?.draft
        if (current?.backendConfigured && !draft?.changes.length)
          return {
            content: [
              {
                type: 'text',
                text: 'The backend configuration is already saved. There are no canvas edits to approve.',
              },
            ],
            details: undefined,
          }
        if (!draft?.changes.length || !current)
          throw new Error('Stage at least one change first.')
        if (!(await draftIsCurrent(draft, signal))) {
          current.draft = undefined
          current.proposal = undefined
          throw new Error(
            'The canvas changed. Read the current workflow before proposing edits.'
          )
        }
        await validate(draft, signal)
        current.proposal = draft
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
    const cwd = app.getAppPath()
    const settings = pi.SettingsManager.create(cwd, agentDir)
    const resources = new pi.DefaultResourceLoader({
      cwd,
      agentDir,
      settingsManager: pi.SettingsManager.inMemory(),
      systemPrompt: [instructions, connection.getInstructions()]
        .filter(Boolean)
        .join(' '),
      noExtensions: true,
      noSkills: true,
      noPromptTemplates: true,
      noThemes: true,
      noContextFiles: true,
    })
    await resources.reload()
    const { session: agent } = await pi.createAgentSession({
      cwd,
      agentDir,
      settingsManager: settings,
      resourceLoader: resources,
      sessionManager: pi.SessionManager.inMemory(),
      tools: [...customTools, propose].map(({ name }) => name),
      customTools: [...customTools, propose],
    })
    return { agent, profile: agentDir }
  }

  function portLabel(value: unknown) {
    const { node, port } = value as { node: string; port: string }
    return `${node}.${port}`
  }

  function getSession() {
    if (session) return session
    const loading = createSession()
    session = loading
    void loading.catch(() => {
      if (session === loading) session = undefined
    })
    return loading
  }

  async function status() {
    const { agent, profile } = await getSession()
    const model = agent.model
    return { profile, model: model && `${model.provider}/${model.id}` }
  }

  function reset() {
    if (turn) turn.cancelled = true
    void session?.then(
      ({ agent }) => agent.dispose(),
      () => {}
    )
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
      return await handler(event, input)
    })
  }

  handle('status', status)
  handle('reload', () => {
    reset()
    return status()
  })
  handle('prompt', async (event, text) => {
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
      const { agent } = await getSession()
      if (current.cancelled) return {}
      if (!agent.model)
        throw new Error('Configure a model in Pi and reload the Pi profile.')
      current.agent = agent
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
      if (current.proposal) {
        const ready = await draftIsCurrent(current.proposal).catch(() => false)
        if (ready && !current.cancelled) proposal = current.proposal
        else
          send({
            kind: 'text',
            delta:
              '\nThe canvas changed or is being edited. The workflow proposal was discarded.',
          })
      }
      return { proposal: proposal && { changes: proposal.changes } }
    } finally {
      unsubscribe?.()
      turn = undefined
    }
  })
  handle('abort', async () => {
    if (!turn) return
    turn.cancelled = true
    await turn.agent?.abort()
  })
  handle('apply', async () => {
    if (!proposal || applying || turn)
      throw new Error('There is no proposal ready to apply.')
    const draft = proposal
    proposal = undefined
    applying = true
    try {
      if (!(await draftIsCurrent(draft)))
        throw new Error(
          'The canvas changed. Ask the assistant to prepare the workflow edits again.'
        )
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
