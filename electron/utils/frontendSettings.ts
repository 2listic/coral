import { webUrl } from '../../src/lib/execution/webUrl.js'
import { handleEditor } from './editorIpc.js'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { app, nativeTheme } from 'electron/main'
import Ajv2020 from 'ajv/dist/2020.js'
import type {
  BackendChoice,
  BackendConnection,
  FrontendPreferences,
  FrontendSettingsSnapshot,
  FrontendSettingsSave,
} from '../../src/lib/types/frontendSettings.js'
import { readShortcuts, shortcutConflict } from '../../src/lib/shortcuts.js'
import { migrateNotificationDurations } from '../../src/lib/parameters/frontendPreferenceDefaults.js'
import store from './storage.js'
import { builtinNode, frontendDefaults } from './frontendDefaults.js'
import { launchSetting } from './launchEnv.js'
import { desktopMcpSettings } from './managedMcp.js'
import { pickSettingsFile } from './settingsFiles.js'
import {
  registerWorkflowService,
  type BackendLaunch,
  type WorkflowLaunch,
} from './workflowService.js'
import {
  localBackendUrl,
  remoteBackendUrl,
} from '../../protocol/workflowHttp.js'

function selectConnection(
  input: BackendConnection,
  command?: BackendLaunch
): { choice: BackendChoice; launch?: WorkflowLaunch } {
  const { kind } = input
  if (kind === 'command') return { choice: { kind }, launch: command }
  if (kind === 'mock') return { choice: { kind } }
  if (kind !== 'local' && kind !== 'remote')
    throw new Error('Unknown backend selection.')
  const { origin, token } = input
  if (typeof token !== 'string' || !token.trim())
    throw new Error('Enter a session token.')
  if (
    typeof origin !== 'string' ||
    !URL.canParse(origin) ||
    new URL(origin).origin !== origin ||
    !/^https?:\/\//.test(origin)
  )
    throw new Error(
      'Enter the HTTP or HTTPS origin configured on the HTTP server.'
    )
  const endpoint =
    kind === 'local'
      ? localBackendUrl(input.port)
      : remoteBackendUrl(input.endpoint)
  return {
    choice:
      kind === 'local'
        ? { kind, port: input.port, origin }
        : { kind, endpoint, origin },
    launch: { http: { endpoint, token, origin } },
  }
}

function backendLaunch(
  commandValue: string,
  configuration: string,
  root: string
): BackendLaunch | undefined {
  if (!commandValue && !configuration) return
  let command: unknown
  try {
    command =
      commandValue === builtinNode
        ? [
            join(
              root,
              'bin',
              process.platform === 'win32' ? 'node.exe' : 'node'
            ),
            join(root, 'src', 'main.mjs'),
          ]
        : JSON.parse(commandValue)
  } catch {
    throw new Error(
      'Backend command must be builtin:node or a JSON array of executable and arguments.'
    )
  }
  if (
    !Array.isArray(command) ||
    !command.length ||
    !command.every(
      (argument) => typeof argument === 'string' && !argument.includes('\0')
    ) ||
    !isAbsolute(command[0])
  ) {
    throw new Error(
      'Backend command must start with an absolute executable path.'
    )
  }
  if (
    configuration &&
    (!isAbsolute(configuration) || configuration.includes('\0'))
  ) {
    throw new Error('Backend configuration must be an absolute file path.')
  }
  return { command, ...(configuration && { configuration }) }
}

/** Loads the private desktop preferences before the root backend and window start. */
export function registerFrontendSettings(
  appPath: string,
  configureMcp: (preferences: FrontendPreferences) => Promise<void>
) {
  const path = join(app.getPath('userData'), 'frontend.config.json')
  const preset = store.get('settings')
  const previousTheme = store.get('colorMode')
  const defaults = frontendDefaults({
    backendCommand: launchSetting('BACKEND_COMMAND'),
    configurationFile: launchSetting('CONFIGURATION'),
    previousTheme,
    visualizerUrl: preset?.urlVisualizer,
    projectServerUrl: preset?.urlRemoteServer,
  })
  const ajv = new Ajv2020({ strictTypes: false })
  const schema = (name: string) =>
    JSON.parse(readFileSync(join(appPath, 'schemas', name), 'utf8'))
  ajv.addSchema(schema('parameters.schema.json'))
  const valid = ajv.compile<FrontendPreferences>(
    schema('desktop/frontend-settings.schema.json')
  )
  const retiredMcpKeys = [
    'Enable MCP servers',
    'Start backend MCP automatically',
    'Backend MCP command',
  ]
  const validate = (document: unknown) => {
    if (!valid(document))
      throw new Error(
        `Invalid frontend settings: ${ajv.errorsText(valid.errors)}`
      )
    // The unified endpoint grants configuration access. Never infer consent
    // from either switch used by the retired two-server setup.
    for (const key of retiredMcpKeys)
      if (Object.hasOwn(document, key))
        throw new Error(
          `Unsupported setting "${key}". Remove the old MCP settings and set "Enable MCP" explicitly.`
        )
    const conflict = shortcutConflict(readShortcuts(document))
    if (conflict) throw new Error(conflict)
    for (const name of ['VTK visualizer URL', 'Project server URL'] as const) {
      const { value } = document[name]
      if (!value) continue
      if (!webUrl(value))
        throw new Error(`${name} must be an HTTP(S) URL without credentials.`)
    }
    const interval = document['Preview refresh interval']?.value
    if (
      interval !== undefined &&
      (!/^\d+$/.test(interval) ||
        Number(interval) < 100 ||
        Number(interval) > 60_000)
    )
      throw new Error(
        'Preview refresh interval must be 100 to 60000 milliseconds.'
      )
    const workflowDirectory = document['Workflow directory']?.value
    if (
      workflowDirectory &&
      (!isAbsolute(workflowDirectory) || workflowDirectory.includes('\0'))
    )
      throw new Error('Workflow directory must be an absolute local path.')
    const piProfile = document['Pi profile directory']?.value
    if (piProfile && (!isAbsolute(piProfile) || piProfile.includes('\0')))
      throw new Error('Pi profile directory must be an absolute local path.')
    desktopMcpSettings(document)
    return backendLaunch(
      document['Backend command'].value,
      document['Backend configuration file'].value,
      join(
        app.isPackaged ? process.resourcesPath : join(appPath, 'dist-electron'),
        'node-backend'
      )
    )
  }

  let preferences = defaults
  let startup: BackendLaunch | undefined
  let connection: BackendChoice = { kind: 'command' }
  let warning: string | undefined
  const mcpOff = { ...defaults['Enable MCP'], value: 'false' as const }
  try {
    const supplied = migrateNotificationDurations(
      JSON.parse(readFileSync(path, 'utf8'))
    )
    if (
      supplied &&
      typeof supplied === 'object' &&
      !Array.isArray(supplied) &&
      retiredMcpKeys.some((key) => Object.hasOwn(supplied, key))
    ) {
      // Discard the retired switches only on startup. Never write the file here.
      const settings = supplied as Record<string, unknown>
      for (const key of retiredMcpKeys) delete settings[key]
      settings['Enable MCP'] = mcpOff
      warning =
        'Ignored obsolete MCP settings. MCP is off. Review Enable MCP in Frontend Settings and save to update the file.'
    }
    startup = validate(supplied)
    // Only a missing file gets the fresh-install default. Existing profiles
    // must explicitly enable the listener, even if they predate both switches.
    preferences = {
      ...defaults,
      'Enable MCP': mcpOff,
      ...(supplied as FrontendPreferences),
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      // An unreadable profile may contain an explicit opt-out.
      preferences = { ...defaults, 'Enable MCP': mcpOff }
      warning = `Could not load frontend.config.json: ${error instanceof Error ? error.message : String(error)}`
    }
    try {
      startup = validate(preferences)
    } catch (error) {
      warning ??= error instanceof Error ? error.message : String(error)
    }
  }
  const service = registerWorkflowService(
    appPath,
    startup,
    () => preferences['Workflow directory']?.value
  )
  const applyTheme = () => {
    const theme = preferences.Theme.value
    nativeTheme.themeSource = theme === 'auto' ? 'system' : theme
  }
  applyTheme()
  void configureMcp(preferences)
  let active: WorkflowLaunch | undefined = startup
  const snapshot = (): FrontendSettingsSnapshot => ({
    configuration: preferences,
    connection,
    warning,
  })
  // The new-install default must not re-enable a disabled listener on import.
  const completePreferences = (
    document: FrontendPreferences
  ): FrontendPreferences => ({
    ...defaults,
    'Enable MCP': preferences['Enable MCP'],
    ...document,
  })
  const save = async (
    input: unknown,
    selected?: BackendConnection
  ): Promise<FrontendSettingsSave> => {
    const draft = migrateNotificationDurations(input)
    // Only the local command editor can change the next desktop launch.
    // Other connections keep both saved fields, even when switching in one dialog.
    const document =
      (selected ?? connection).kind !== 'command' &&
      draft &&
      typeof draft === 'object' &&
      !Array.isArray(draft)
        ? {
            ...draft,
            'Backend command': preferences['Backend command'],
            'Backend configuration file':
              preferences['Backend configuration file'],
          }
        : draft
    const command = validate(document)
    const { choice, launch } = selected
      ? selectConnection(selected, command)
      : {
          choice: connection,
          launch: connection.kind === 'command' ? command : active,
        }
    const updated = completePreferences(document as FrontendPreferences)
    const backendChanged =
      choice.kind !== connection.kind ||
      JSON.stringify(launch) !== JSON.stringify(active)
    const persist = () => {
      const temporary = `${path}.${randomUUID()}.tmp`
      try {
        writeFileSync(temporary, JSON.stringify(updated, null, 2) + '\n', {
          mode: 0o600,
          flag: 'wx',
        })
        renameSync(temporary, path)
      } finally {
        rmSync(temporary, { force: true })
      }
    }
    let registry = null
    if (backendChanged || choice.kind === 'command')
      registry = await service.switchBackend(launch, persist)
    else persist()
    active = launch
    connection = choice
    preferences = updated
    warning = undefined
    applyTheme()
    await configureMcp(preferences)
    return { ...snapshot(), registry, backendChanged }
  }

  handleEditor('frontend-settings:get', snapshot)
  handleEditor('settings:import-file', async (event) => {
    const selected = await pickSettingsFile(
      event,
      'Import settings from file',
      app.getPath('userData')
    )
    if (!selected) return null
    const document = migrateNotificationDurations(selected.document)
    if (valid(document)) {
      validate(document)
      return { scope: 'frontend', parameters: completePreferences(document) }
    }
    return { scope: 'backend', ...service.importSettings(selected.document) }
  })
  handleEditor('frontend-settings:import', async (event) => {
    const selected = await pickSettingsFile(
      event,
      'Import frontend settings',
      app.getPath('userData')
    )
    if (!selected) return null
    const document = migrateNotificationDurations(selected.document)
    validate(document)
    return completePreferences(document as FrontendPreferences)
  })
  handleEditor(
    'frontend-settings:save',
    (_event, document: unknown, selected?: BackendConnection) =>
      save(document, selected)
  )
  handleEditor('frontend-settings:theme', (_event, value: unknown) =>
    save({
      ...preferences,
      Theme: { ...preferences.Theme, value },
    })
  )
  return { snapshot, workflowPickerDirectory: service.workflowPickerDirectory }
}
