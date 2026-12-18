import { ipcMain } from 'electron/main'
import type { BrowserWindow } from 'electron/main'
import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, isAbsolute, join } from 'node:path'
import Ajv2020 from 'ajv/dist/2020.js'
import {
  listCatalogWorkflows,
  readCatalogWorkflow,
} from './localWorkflowFiles.js'

const operations = new Set([
  'describe',
  'validate',
  'submit',
  'status',
  'logs',
  'outputs',
  'read_parameters',
  'cancel',
  'pause',
  'resume',
  'replay',
  'list_workflows',
  'read_workflow',
])
const limit = 32 * 1024 * 1024

export function createWorkflowDesktop(
  window: () => BrowserWindow | null,
  workflowDirectory: () => string | undefined
) {
  const channel = 'workflow:desktop-session'
  const pending = new Map<
    string,
    { sender: number; reply: (value: unknown) => void }
  >()
  ipcMain.on(channel + ':reply', (event, id: string, value: unknown) => {
    const call = pending.get(id)
    if (call?.sender === event.sender.id) call.reply(value)
  })
  return async (command: {
    action?: string
    name?: unknown
  }): Promise<unknown> => {
    if (
      command.action === 'list_saved_local' ||
      command.action === 'read_saved_local'
    ) {
      try {
        const directory = workflowDirectory()
        if (command.action === 'list_saved_local')
          return {
            result: {
              entries: directory ? await listCatalogWorkflows(directory) : [],
            },
          }
        if (!directory || typeof command.name !== 'string')
          throw new Error(
            'Choose a workflow from the local workflow directory.'
          )
        return { result: await readCatalogWorkflow(directory, command.name) }
      } catch (error) {
        return {
          error: {
            code: 'workflow_storage_error',
            message: error instanceof Error ? error.message : String(error),
          },
        }
      }
    }
    return new Promise((resolve) => {
      const target = window()?.webContents
      const unavailable = (message: string) => ({
        error: { code: 'desktop_unavailable', message },
      })
      if (!target || target.isDestroyed() || target.isLoadingMainFrame()) {
        resolve(unavailable('The editor is still loading or was closed'))
        return
      }
      const id = randomUUID()
      const finish = (value: unknown) => {
        clearTimeout(timer)
        pending.delete(id)
        resolve(value)
      }
      const timer = setTimeout(
        () => finish(unavailable('The desktop did not respond')),
        62_000
      )
      timer.unref()
      pending.set(id, { sender: target.id, reply: finish })
      try {
        target.send(channel, id, command)
      } catch {
        finish(unavailable('The editor was closed'))
      }
    })
  }
}

export function serveWorkflowDesktop(
  path: string,
  appPath: string,
  dispatch: (command: { action?: string; name?: unknown }) => Promise<unknown>
) {
  const parent = lstatSync(dirname(path))
  if (
    !isAbsolute(path) ||
    !parent.isDirectory() ||
    (parent.mode & 0o077) !== 0 ||
    parent.uid !== process.getuid?.()
  ) {
    throw new Error(
      'The workflow session socket needs an absolute path in a private directory owned by this user'
    )
  }
  const ajv = new Ajv2020({ strictTypes: false, ownProperties: true })
  const directory = join(appPath, 'schemas')
  for (const name of readdirSync(directory).filter((name) =>
    name.endsWith('.schema.json')
  ))
    ajv.addSchema(JSON.parse(readFileSync(join(directory, name), 'utf8')))
  const workflow = ajv.compile({
    $ref: 'https://github.com/2listic/dealiiX-platform/schemas/workflow-v1.schema.json',
  })

  const server = createServer((socket) => {
    let buffers: Buffer[] = []
    let size = 0
    socket.on('error', () => socket.destroy())
    socket.setTimeout(63_000, () => socket.destroy())
    function send(reply: unknown) {
      socket.end(JSON.stringify(reply) + '\n')
    }
    function error(code: string, message: string) {
      send({ error: { code, message } })
    }
    socket.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) return socket.destroy()
      buffers.push(chunk)
      if (!chunk.includes(10)) return
      socket.removeAllListeners('data')
      let command
      try {
        command = JSON.parse(Buffer.concat(buffers).toString('utf8'))
      } catch {
        return error(
          'invalid_request',
          'Expected a JSON desktop session request'
        )
      }
      buffers = []
      const valid =
        command?.action === 'snapshot' ||
        command?.action === 'list_saved_local' ||
        (command?.action === 'read_saved_local' &&
          typeof command.name === 'string') ||
        (command?.action === 'open_dashboard' &&
          (command.view === undefined || typeof command.view === 'string') &&
          (command.run_id === undefined ||
            typeof command.run_id === 'string')) ||
        (command?.action === 'open_artifact' &&
          typeof command.run_id === 'string' &&
          typeof command.name === 'string' &&
          Array.isArray(command.node_path) &&
          command.node_path.every((id: unknown) => typeof id === 'string')) ||
        (command?.action === 'apply' &&
          typeof command.revision === 'string' &&
          (command.summary === undefined ||
            typeof command.summary === 'string') &&
          workflow(command.document)) ||
        (command?.action === 'open_saved' &&
          typeof command.revision === 'string' &&
          workflow(command.document) &&
          (command.origin?.kind === 'local' ||
            command.origin?.kind === 'archive')) ||
        (command?.action === 'exchange' &&
          operations.has(command.request?.operation))
      if (!valid)
        return error('invalid_request', 'Unsupported desktop session request')
      void dispatch(command).then(send, () =>
        error('desktop_unavailable', 'The desktop workflow request failed')
      )
    })
  })
  server.on('error', (error) =>
    console.error('Cannot open workflow MCP session:', error.message)
  )
  server.listen(path)
  return server
}
