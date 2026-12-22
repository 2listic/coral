import { exchangeOverHttp } from '../../protocol/workflowHttp.js'
import { execFile } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { shell } from 'electron'
import {
  BrowserWindow,
  dialog,
  ipcMain,
  type OpenDialogOptions,
} from 'electron/main'
import Ajv2020 from 'ajv/dist/2020.js'
import {
  checkRegistryConfiguration,
  registryConfigurationValidator,
} from '../../protocol/registryConfiguration.js'
import {
  executionVersion,
  type BackendAssociation,
  type DashboardInputFile,
  type ExecutionReply,
  type LocalWorkflowTarget,
  type LocalWorkflowSource,
  type WorkflowProfile,
  type ExecutionRequest,
  type RegistryDocument,
  type RegistryProgress,
  type SavedWorkflow,
} from '../../src/lib/types/executionService.js'
import type {
  BackendSettingsDocument,
  SettingsDraft,
  SettingsTarget,
} from '../../src/lib/types/settingsFile.js'
import { pickSettingsFile } from './settingsFiles.js'
import { downloadArtifact } from './downloadArtifact.js'
import { localInputFile, stageLocalInput } from './dashboardInputFiles.js'
import {
  readDashboardCsv,
  readDashboardVideo,
  readLocalWorkflow,
  saveLocalWorkflow,
} from './localWorkflowFiles.js'
import {
  createWorkflowLink,
  resolveWorkflowLinks,
  saveLinkedWorkflow,
} from './linkedWorkflows.js'
import {
  relativeWorkflowPath,
  type LinkedWorkflowFile,
  type WorkflowNode,
} from '../../protocol/linkedWorkflows.js'

const terminal = new Set(['succeeded', 'failed', 'cancelled'])
const mutations = new Set([
  'configure',
  'submit',
  'cancel',
  'pause',
  'resume',
  'replay',
  'write_workflow',
  'write_parameters',
])
const linkedEditorOperations = new Set([
  'resolve_files',
  'read_parameters',
  'write_parameters',
])

import type { BackendLaunch } from '../../src/lib/types/frontendSettings.js'
export type { BackendLaunch } from '../../src/lib/types/frontendSettings.js'

export type WorkflowLaunch =
  | BackendLaunch
  | {
      http: { endpoint: string; token: string; origin: string }
      configuration?: never
    }

type BackendSession = {
  launch: WorkflowLaunch
  operations: NonNullable<RegistryDocument['__backend']['operations']>
  revision?: string
  configurationValidation?: boolean
  configurationFile?: true
  workflowConfiguration?: true
  profile?: BackendSettingsDocument
  identity?: SettingsTarget
  configuration?: RegistryDocument['__backend']['configuration']
  watched: Set<string>
}

const newSession = (launch: WorkflowLaunch): BackendSession => ({
  launch,
  operations: [],
  watched: new Set(),
})

const acceptRegistry = (
  session: BackendSession,
  registry: RegistryDocument
): BackendSession => {
  const { id, configuration_digest, operations } = registry.__backend
  const revision = `${id}:${configuration_digest}`
  const next =
    session.revision && session.revision !== revision
      ? { ...newSession(session.launch), profile: session.profile }
      : session
  next.revision = revision
  next.identity = registry.__backend
  next.configuration = registry.__backend.configuration
  next.operations = operations ?? []
  next.configurationValidation = registry.__backend.features?.includes(
    'configure_validation'
  )
  next.configurationFile = registry.__backend.configuration_file
  next.workflowConfiguration = registry.__backend.workflow_configuration
  return next
}

const effectiveLaunch = (session: BackendSession): WorkflowLaunch =>
  'http' in session.launch || session.configurationFile
    ? session.launch
    : { command: session.launch.command }

function requireSettingsTarget(target: SettingsTarget, active: SettingsTarget) {
  const qualified = ({ id, plugin }: SettingsTarget) =>
    plugin ? `${id}/${plugin}` : id
  if (target.id !== active.id || target.plugin !== active.plugin)
    throw new Error(
      `Settings target ${qualified(target)}. The active backend is ${qualified(active)}.`
    )
  if (target.version !== undefined && target.version !== active.version)
    throw new Error(`Settings require backend version ${target.version}.`)
  for (const plugin of target.plugins ?? []) {
    if (
      !active.plugins?.some(
        ({ id, version }) =>
          id === plugin.id &&
          (plugin.version === undefined || version === plugin.version)
      )
    )
      throw new Error(`Settings require backend plugin ${plugin.id}.`)
  }
}

type BackendControl = {
  importSettings(document: unknown): SettingsDraft
  workflowPickerDirectory(): string | undefined
  switchBackend(
    backend: WorkflowLaunch | undefined,
    persist: () => void
  ): Promise<RegistryDocument | null>
}

/**
 * Registers the JSON bridge for the root workflow backend.
 * @param appPath - Application root containing the protocol schemas.
 * @param startup - Root command and configuration selected at startup.
 * @param workflowDirectory - The current native workflow picker preference.
 * @returns The control for validating and switching the active backend.
 * @throws If the bundled schemas are invalid.
 */
export function registerWorkflowService(
  appPath: string,
  startup: BackendLaunch | undefined,
  workflowDirectory: () => string | undefined
): BackendControl {
  let active = startup && newSession(startup)
  let scoped: BackendSession | undefined
  let inspectionOnly = false
  let profileRevision = 0
  const runSessions = new Map<string, BackendSession>()
  const resetProfile = () => {
    profileRevision++
    scoped = undefined
    inspectionOnly = false
  }
  let switching = false
  let pendingMutations = 0
  ipcMain.handle('workflow:enabled', () => Boolean(active))

  const ajv = new Ajv2020({ strictTypes: false })
  const configurationAjv = registryConfigurationValidator()
  const schemaDirectory = join(appPath, 'schemas')
  let serviceId: string | undefined
  let backendSettingsId: string | undefined
  let workflowId: string | undefined
  for (const file of readdirSync(schemaDirectory)) {
    if (!file.endsWith('.schema.json')) continue
    const schema = JSON.parse(readFileSync(join(schemaDirectory, file), 'utf8'))
    ajv.addSchema(schema)
    configurationAjv.addSchema(schema)
    if (file === 'execution-service.schema.json') serviceId = schema.$id
    if (file === 'backend-settings.schema.json') backendSettingsId = schema.$id
    if (file === 'workflow-v1.schema.json') workflowId = schema.$id
  }
  if (!serviceId || !backendSettingsId)
    throw new Error('Missing workflow or settings schemas')
  const requestSchema = ajv.getSchema<ExecutionRequest>(
    `${serviceId}#/$defs/request`
  )
  const responseSchema = ajv.getSchema<ExecutionReply>(
    `${serviceId}#/$defs/response`
  )
  const progressSchema = ajv.getSchema<RegistryProgress>(
    `${serviceId}#/$defs/registryProgress`
  )
  const backendSettingsSchema =
    ajv.getSchema<BackendSettingsDocument>(backendSettingsId)
  if (!requestSchema || !responseSchema || !backendSettingsSchema)
    throw new Error('Missing workflow or settings schemas')

  const isBackendSettings = (
    document: unknown
  ): document is BackendSettingsDocument =>
    backendSettingsSchema(document) === true
  const checkImportTarget = (session: BackendSession, target: unknown) => {
    if (target === undefined) return
    const header = { backend: target, configuration: {} }
    if (!isBackendSettings(header))
      throw new Error('Invalid backend settings identity.')
    if (!session.identity)
      throw new Error('Wait for the active backend registry to load.')
    requireSettingsTarget(header.backend, session.identity)
  }

  const importSettings = (document: unknown): SettingsDraft => {
    if (!isBackendSettings(document))
      throw new Error(
        'Choose frontend settings or a backend settings file with a valid identity and configuration.'
      )
    if (!active?.operations.includes('configure'))
      throw new Error('The active backend does not offer configuration.')
    checkImportTarget(active, document.backend)
    return { parameters: document.configuration, target: document.backend }
  }

  ipcMain.handle('workflow:import-configuration', async (event) => {
    const session = active
    if (!session?.operations.includes('configure')) return null
    const selected = await pickSettingsFile(
      event,
      'Import backend settings',
      workflowPickerDirectory()
    )
    if (!selected) return null
    if (session !== active)
      throw new Error('The active backend has changed. Reopen Settings.')
    return importSettings(selected.document)
  })

  const workflowPickerDirectory = () => {
    const file = active && effectiveLaunch(active).configuration
    return workflowDirectory() || (file && dirname(file))
  }

  ipcMain.handle('workflow:save-default', (_event, name: string) => {
    if (typeof name !== 'string') throw new Error('Expected a workflow name')
    const directory = workflowPickerDirectory()
    return directory ? join(directory, basename(name)) : basename(name)
  })

  ipcMain.handle('workflow:read-local', (_event, file: string) =>
    readLocalWorkflow(file)
  )

  ipcMain.handle(
    'workflow:read-dashboard-csv',
    (_event, directory: string, path: string) =>
      readDashboardCsv(directory, path)
  )

  ipcMain.handle(
    'workflow:read-dashboard-video',
    (_event, directory: string, path: string) =>
      readDashboardVideo(directory, path)
  )

  ipcMain.handle(
    'workflow:save-local',
    (_event, target, content, expectedRevision) =>
      saveLocalWorkflow(target, content, expectedRevision)
  )

  ipcMain.handle('workflow:open', async (event) => {
    const session = active
    if (!session) throw new Error('No workflow backend is configured')
    const options: OpenDialogOptions = {
      title: 'Open workflow',
      defaultPath: workflowPickerDirectory(),
      properties: ['openFile'],
      filters: [{ name: 'Workflow JSON', extensions: ['json'] }],
    }
    const parent = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePaths } = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options)
    if (session !== active) return null
    return canceled || !filePaths[0] ? null : readLocalWorkflow(filePaths[0])
  })

  const workflowSchema = workflowId
    ? ajv.getSchema<SavedWorkflow>(workflowId)
    : undefined
  if (!workflowSchema) throw new Error('Missing workflow schema')
  const checkDocument = (document: unknown): SavedWorkflow => {
    if (!workflowSchema(document))
      throw new Error(
        `Invalid saved workflow: ${ajv.errorsText(workflowSchema.errors, { separator: '; ' })}`
      )
    return document as SavedWorkflow
  }

  ipcMain.handle(
    'workflow:resolve-links',
    (_event, document: SavedWorkflow, origin?: LocalWorkflowTarget) =>
      resolveWorkflowLinks(document, origin, checkDocument)
  )
  ipcMain.handle(
    'workflow:insert-link',
    (
      _event,
      document: SavedWorkflow,
      origin: LocalWorkflowTarget,
      source: LocalWorkflowSource,
      embed: boolean
    ) => createWorkflowLink(document, origin, source, embed, checkDocument)
  )
  ipcMain.handle(
    'workflow:save-link',
    (
      _event,
      link: LinkedWorkflowFile,
      group: WorkflowNode,
      registries: SavedWorkflow['registries'],
      scope: string
    ) => saveLinkedWorkflow(link, group, registries, scope, checkDocument)
  )

  const pendingInputProfiles = new Map<string, Promise<RegistryDocument>>()
  const inputTarget = async (file: DashboardInputFile) => {
    const base = active
    const baseRevision = base?.revision
    const session = scoped ?? base
    const revision = session?.revision
    const generation = profileRevision
    const checkCurrent = () => {
      if (
        session !== (scoped ?? active) ||
        revision !== session?.revision ||
        base !== active ||
        baseRevision !== base?.revision ||
        generation !== profileRevision
      )
        throw new Error('The active backend has changed. Reopen the dashboard.')
    }
    let configuration = session?.configuration
    if (file?.linked_profile) {
      const { document, digest } = file.linked_profile
      if (!base) return
      const key = JSON.stringify([generation, baseRevision, document])
      let pending = pendingInputProfiles.get(key)
      if (!pending) {
        pending = describeProfile(base, document).finally(() =>
          pendingInputProfiles.delete(key)
        )
        pendingInputProfiles.set(key, pending)
      }
      const { __backend: backend } = await pending
      if (digest && digest !== backend.configuration_digest)
        throw new Error('The linked workflow profile changed on disk.')
      configuration = backend.configuration
    }
    const target = await localInputFile(configuration, file)
    checkCurrent()
    return target && { target, checkCurrent }
  }

  ipcMain.handle(
    'workflow:input-file-status',
    async (_event, file: DashboardInputFile) => {
      const resolved = await inputTarget(file)
      if (!resolved) return 'unavailable'
      return resolved.target.existing ? 'available' : 'missing'
    }
  )

  ipcMain.handle(
    'workflow:choose-input-file',
    async (event, file: DashboardInputFile) => {
      const resolved = await inputTarget(file)
      if (!resolved)
        throw new Error(
          'Select a local backend with a single directory for this input.'
        )
      const { target, checkCurrent } = resolved
      const options: OpenDialogOptions = {
        title:
          'Select input file' +
          (typeof file.label === 'string' ? ' · ' + file.label : ''),
        defaultPath: target.existing ?? target.root,
        properties: ['openFile'],
      }
      const parent = BrowserWindow.fromWebContents(event.sender)
      const { canceled, filePaths } = parent
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options)
      if (canceled || !filePaths[0]) return null
      checkCurrent()
      return stageLocalInput(target, filePaths[0])
    }
  )

  ipcMain.handle(
    'workflow:open-input-file',
    async (_event, file: DashboardInputFile) => {
      const resolved = await inputTarget(file)
      if (!resolved?.target.existing)
        throw new Error('The input file is unavailable.')
      const error = await shell.openPath(resolved.target.existing)
      if (error) throw new Error(error)
    }
  )

  const callCommand = async (
    { command, configuration }: BackendLaunch,
    request: ExecutionRequest,
    onProgress?: (_batch: RegistryProgress) => void,
    profile?: BackendSettingsDocument
  ): Promise<string> => {
    return new Promise<string>((resolve, reject) => {
      const child = execFile(
        command[0],
        [
          ...command.slice(1),
          ...(configuration ? ['--configuration', configuration] : []),
          'exchange',
        ],
        {
          timeout: 180_000,
          maxBuffer: 16 * 1024 * 1024,
          env: onProgress
            ? { ...process.env, DEALIIX_REGISTRY_PROGRESS: '1' }
            : process.env,
        },
        (error, stdout) => {
          if (error) reject(error)
          else resolve(stdout)
        }
      )
      if (onProgress && progressSchema) {
        const prefix = 'dealiix-registry-progress '
        let pending = ''
        child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
          const lines = (pending + chunk).split('\n')
          pending = lines.pop() ?? ''
          for (const line of lines) {
            if (!line.startsWith(prefix)) continue
            try {
              const batch: unknown = JSON.parse(line.slice(prefix.length))
              if (!progressSchema(batch)) continue
              const verified = batch as RegistryProgress
              if (verified.completed <= verified.total)
                onProgress({
                  ...verified,
                  nodes: checkRegistryConfiguration(
                    verified.nodes,
                    configurationAjv
                  ),
                })
            } catch {
              // The final stdout response still controls the accepted registry.
            }
          }
        })
      }
      child.stdin?.on('error', reject)
      child.stdin?.end(
        JSON.stringify(
          profile ? { request, backend_profile: profile } : request
        )
      )
    })
  }

  const call = async (
    launch: WorkflowLaunch,
    request: ExecutionRequest,
    onProgress?: (_batch: RegistryProgress) => void,
    profile?: BackendSettingsDocument
  ): Promise<ExecutionReply> => {
    let document: unknown
    if ('http' in launch) {
      const { endpoint, token, origin } = launch.http
      const reply = await exchangeOverHttp(
        endpoint,
        token,
        profile ? { request, backend_profile: profile } : request,
        { origin }
      )
      if (!reply.ok)
        throw new Error(`Python backend returned HTTP ${reply.status}.`)
      document = await reply.json()
    } else {
      document = JSON.parse(
        await callCommand(launch, request, onProgress, profile)
      )
    }
    if (!responseSchema(document)) {
      throw new Error('The backend returned an invalid execution response')
    }
    const response = document as ExecutionReply
    if ('result' in response && response.operation !== request.operation) {
      throw new Error('The backend replied to a different operation')
    }
    if ('result' in response && response.operation === 'configure') {
      const checked = !('__backend' in response.result)
      if (
        request.operation !== 'configure' ||
        checked !== !!request.validate_only
      )
        throw new Error('Unexpected configuration response from the backend')
      if (checked) return response
    }
    if (
      'result' in response &&
      (response.operation === 'describe' ||
        response.operation === 'configure') &&
      '__backend' in response.result
    ) {
      try {
        return {
          ...response,
          result: checkRegistryConfiguration(response.result, configurationAjv),
        }
      } catch (error) {
        return {
          version: executionVersion,
          operation: response.operation,
          error: {
            code: 'invalid_configuration',
            message: error instanceof Error ? error.message : String(error),
          },
        }
      }
    }
    return response
  }

  const send = (
    session: BackendSession,
    request: ExecutionRequest,
    progress?: (_batch: RegistryProgress) => void
  ) => call(effectiveLaunch(session), request, progress, session.profile)

  const describeProfile = async (base: BackendSession, document: unknown) => {
    if (!base.workflowConfiguration || !base.identity)
      throw new Error(
        'The active backend does not support workflow configuration.'
      )
    if (!isBackendSettings(document))
      throw new Error('Invalid backend profile.')
    requireSettingsTarget(document.backend, base.identity)
    const reply = await send(
      { ...base, profile: document },
      { version: executionVersion, operation: 'describe' }
    )
    if (base !== active) throw new Error('The active backend has changed.')
    if ('error' in reply) throw new Error(reply.error.message)
    if (reply.operation !== 'describe')
      throw new Error('Expected the backend registry.')
    requireSettingsTarget(document.backend, reply.result.__backend)
    return reply.result
  }

  ipcMain.handle(
    'workflow:relative-file',
    (_event, target: LocalWorkflowTarget, file: string) => {
      const path = relative(target.directory, file)
      if (
        !path ||
        resolve(target.directory, path) ===
          resolve(target.directory, target.fileName)
      )
        throw new Error('Choose a different file for this reference.')
      return path.split('\\').join('/')
    }
  )

  const backendProfileFile = () =>
    active && effectiveLaunch(active).configuration
  ipcMain.handle('workflow:backend-profile-file', backendProfileFile)

  ipcMain.handle(
    'workflow:inspect-profile',
    async (
      event,
      association: BackendAssociation,
      origin?: LocalWorkflowTarget,
      locate = false
    ): Promise<WorkflowProfile | null> => {
      // Import can start while the renderer's initial registry request is pending.
      const startup = active
      if (startup && !startup.identity) {
        const reply = await discover(startup)
        if (startup !== active)
          throw new Error('The active backend has changed.')
        if ('error' in reply) throw new Error(reply.error.message)
        if (reply.operation !== 'describe')
          throw new Error('Expected the backend registry.')
        active = acceptRegistry(startup, reply.result)
      }
      const base = active
      if (!base?.workflowConfiguration || !base.identity)
        throw new Error(
          'The active backend does not support workflow configuration.'
        )
      let file: string | undefined
      let document: unknown
      if (locate) {
        const selected = await pickSettingsFile(
          event,
          'Locate backend profile',
          origin?.directory ?? workflowPickerDirectory()
        )
        if (!selected) return null
        file = selected.file
        document = selected.document
      } else if ('path' in association) {
        if (!origin)
          throw new Error(
            'A local workflow path is required to resolve the backend profile.'
          )
        if (!relativeWorkflowPath(association.path))
          throw new Error('Invalid backend profile path.')
        file = resolve(origin.directory, association.path)
        document = JSON.parse(await readFile(file, 'utf8'))
      } else {
        document = association
      }
      if (!isBackendSettings(document))
        throw new Error('Invalid backend profile.')
      requireSettingsTarget(association.backend, base.identity)
      return { document, registry: await describeProfile(base, document), file }
    }
  )

  ipcMain.handle(
    'workflow:activate-profile',
    async (_event, document: unknown, blocked: boolean) => {
      if (switching || pendingMutations)
        throw new Error('Wait for the current backend operation to finish.')
      const base = active
      const revision = ++profileRevision
      if (
        document !== undefined &&
        (!base?.workflowConfiguration || !isBackendSettings(document))
      )
        throw new Error(
          'The active backend does not support this workflow profile.'
        )
      const profile = isBackendSettings(document) ? document : undefined
      const session =
        base &&
        (profile
          ? {
              ...newSession(base.launch),
              configurationFile: base.configurationFile,
              profile,
            }
          : base)
      if (!session) {
        resetProfile()
        inspectionOnly = blocked
        return null
      }
      const reply = await discover(session)
      if (base !== active || revision !== profileRevision)
        throw new Error(
          'The backend configuration changed while opening the workflow.'
        )
      if ('error' in reply) throw new Error(reply.error.message)
      if (reply.operation !== 'describe')
        throw new Error('Expected the backend registry.')
      if (profile)
        requireSettingsTarget(profile.backend, reply.result.__backend)
      const next = acceptRegistry(session, reply.result)
      scoped = profile ? next : undefined
      if (!profile) active = next
      inspectionOnly = blocked
      return reply.result
    }
  )

  ipcMain.handle(
    'workflow:download-artifact',
    async (event, document: unknown) => {
      if (!requestSchema(document)) throw new Error('Invalid artifact request')
      const request = document as ExecutionRequest
      const session =
        request.operation === 'artifact'
          ? (runSessions.get(request.run_id) ?? scoped ?? active)
          : undefined
      const selectedProfile = profileRevision
      if (
        request.operation !== 'artifact' ||
        request.offset !== 0 ||
        !session?.operations.includes('artifact')
      )
        throw new Error('Artifact download unavailable')
      const options = { defaultPath: basename(request.name) }
      const parent = BrowserWindow.fromWebContents(event.sender)
      const result = parent
        ? await dialog.showSaveDialog(parent, options)
        : await dialog.showSaveDialog(options)
      if (result.canceled || !result.filePath) return false
      await downloadArtifact(
        result.filePath,
        async (offset, revision) => {
          if (selectedProfile !== profileRevision)
            throw new Error('Backend changed during download')
          const reply = await send(session, {
            ...request,
            offset,
            artifact_revision: revision,
          })
          if ('error' in reply) throw new Error(reply.error.message)
          if (
            selectedProfile !== profileRevision ||
            reply.operation !== 'artifact'
          )
            throw new Error('Artifact session changed')
          return reply.result
        },
        request.artifact_revision
      )
      return true
    }
  )

  const discover = async (
    session: BackendSession,
    onProgress?: (_batch: RegistryProgress) => void
  ): Promise<ExecutionReply> => {
    const request = {
      version: executionVersion,
      operation: 'describe',
    } as const
    if ('http' in session.launch || session.identity || session.profile)
      return send(session, request, onProgress)

    const file = session.launch.configuration
    const reply = await call(
      { command: session.launch.command },
      request,
      file ? undefined : onProgress
    )
    if ('error' in reply || reply.operation !== 'describe') return reply
    if (!file || !reply.result.__backend.configuration_file) return reply

    const configured = await call(session.launch, request, onProgress)
    if (
      'result' in configured &&
      configured.operation === 'describe' &&
      (!configured.result.__backend.configuration_file ||
        configured.result.__backend.id !== reply.result.__backend.id)
    )
      throw new Error(
        'The selected configuration file changed the backend identity or file capability'
      )
    return configured
  }

  const watch = (session: BackendSession, run_id: string) => {
    const { watched } = session
    if (!session.operations.includes('status') || watched.has(run_id)) return
    watched.add(run_id)
    const tick = async () => {
      if (
        runSessions.get(run_id) !== session ||
        !session.operations.includes('status')
      ) {
        watched.delete(run_id)
        return
      }
      try {
        const response = await send(session, {
          version: executionVersion,
          operation: 'status',
          run_id,
        })
        if (runSessions.get(run_id) !== session) return
        for (const window of BrowserWindow.getAllWindows()) {
          window.webContents.send('workflow:status', response, run_id)
        }
        if (
          'error' in response ||
          (response.operation === 'status' &&
            terminal.has(response.result.state))
        ) {
          watched.delete(run_id)
          return
        }
      } catch {
        // A temporary transport failure leaves the run active on the backend.
      }
      if (runSessions.get(run_id) === session)
        setTimeout(() => void tick(), 750).unref()
    }
    setTimeout(() => void tick(), 250).unref()
  }

  ipcMain.handle(
    'workflow:exchange',
    async (
      event,
      document: unknown,
      target: unknown,
      profile: unknown
    ): Promise<ExecutionReply> => {
      if (!requestSchema(document)) {
        return {
          version: executionVersion,
          error: {
            code: 'invalid_request',
            message: ajv.errorsText(requestSchema.errors),
          },
        }
      }
      const request = document as ExecutionRequest
      const errorReply = (code: string, message: string): ExecutionReply => ({
        version: executionVersion,
        operation: request.operation,
        error: { code, message },
      })
      const base = active
      const overlay = scoped
      const revision = profileRevision
      const runSession =
        'run_id' in request ? runSessions.get(request.run_id) : undefined
      if (profile !== undefined) {
        if (
          !base?.workflowConfiguration ||
          !base.identity ||
          !linkedEditorOperations.has(request.operation) ||
          !isBackendSettings(profile)
        )
          return errorReply(
            'invalid_workflow_profile',
            'The linked workflow profile cannot handle this request.'
          )
        try {
          requireSettingsTarget(profile.backend, base.identity)
        } catch (error) {
          return errorReply(
            'incompatible_backend',
            error instanceof Error ? error.message : String(error)
          )
        }
      }
      const session =
        isBackendSettings(profile) && base
          ? { ...base, profile }
          : request.operation === 'configure' && !request.validate_only
            ? base
            : (runSession ?? overlay ?? base)
      if (
        inspectionOnly &&
        (request.operation === 'validate' || request.operation === 'submit')
      )
        return errorReply(
          'missing_workflow_profile',
          'Select a compatible backend profile to run this workflow.'
        )
      if (!session)
        return errorReply(
          'backend_unavailable',
          'No workflow backend is configured'
        )
      if (
        profile === undefined &&
        request.operation !== 'describe' &&
        !session.operations.includes(request.operation)
      )
        return errorReply(
          'unsupported_operation',
          'The active backend does not offer this operation'
        )
      if (request.operation === 'configure') {
        if (request.validate_only && !session.configurationValidation)
          return errorReply(
            'unsupported_operation',
            'The active backend does not offer configuration checks.'
          )
        if (
          !request.validate_only &&
          !backendProfileFile() &&
          !('http' in session.launch && !session.workflowConfiguration)
        )
          return errorReply(
            'workflow_profile_required',
            'Save backend configuration in the active workflow.'
          )
        try {
          checkImportTarget(session, target)
        } catch (error) {
          return errorReply(
            'incompatible_backend',
            error instanceof Error ? error.message : String(error)
          )
        }
      }
      const mutation = mutations.has(request.operation)
      if (switching && mutation)
        return errorReply('backend_busy', 'Settings are updating the backend')
      if (mutation) pendingMutations++
      try {
        const onProgress =
          request.operation === 'describe'
            ? (batch: RegistryProgress) => {
                if (
                  base === active &&
                  revision === profileRevision &&
                  !event.sender.isDestroyed()
                )
                  event.sender.send('workflow:registry-progress', batch)
              }
            : undefined
        const response =
          request.operation === 'describe'
            ? await discover(session, onProgress)
            : await send(session, request)
        if (
          base !== active ||
          overlay !== scoped ||
          revision !== profileRevision
        )
          return errorReply('backend_changed', 'The active backend has changed')
        if (
          'result' in response &&
          (response.operation === 'describe' ||
            response.operation === 'configure') &&
          '__backend' in response.result
        ) {
          const next = acceptRegistry(session, response.result)
          if (session === scoped) scoped = next
          else active = next
        }
        if (
          'result' in response &&
          (response.operation === 'submit' ||
            response.operation === 'replay' ||
            response.operation === 'pause' ||
            response.operation === 'resume' ||
            response.operation === 'status') &&
          !terminal.has(response.result.state)
        ) {
          runSessions.set(response.result.run_id, session)
          watch(session, response.result.run_id)
        }
        return response
      } catch (error) {
        return errorReply('backend_unavailable', String(error))
      } finally {
        if (mutation) pendingMutations--
      }
    }
  )
  return {
    importSettings,
    workflowPickerDirectory,
    async switchBackend(backend, persist) {
      if (switching || pendingMutations)
        throw new Error('Wait for the current backend operation to finish')
      switching = true
      try {
        const unchanged =
          backend &&
          active &&
          'command' in active.launch &&
          'command' in backend &&
          active.launch.configuration === backend.configuration &&
          active.launch.command.length === backend.command.length &&
          active.launch.command.every(
            (argument, index) => argument === backend.command[index]
          )
        const candidate = backend
          ? unchanged
            ? active
            : newSession(backend)
          : undefined
        let registry: RegistryDocument | null = null
        if (candidate) {
          const reply = await discover(candidate)
          if ('error' in reply)
            throw new Error(`${reply.error.code}: ${reply.error.message}`)
          if (reply.operation !== 'describe')
            throw new Error('Expected the backend registry')
          registry = reply.result
        }
        persist()
        resetProfile()
        runSessions.clear()
        active =
          candidate && registry
            ? acceptRegistry(candidate, registry)
            : undefined
        return registry
      } finally {
        switching = false
      }
    },
  }
}
