import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { app, ipcMain, nativeTheme } from 'electron/main'
import Ajv2020 from 'ajv/dist/2020.js'
import type {
  FrontendPreferences,
  FrontendSettingsSnapshot,
  FrontendSettingsSave,
} from '../../src/lib/types/frontendSettings.js'
import type { ParameterLeaf } from '../../src/lib/types/parameterTypes.js'
import { readShortcuts, shortcutConflict } from '../../src/lib/shortcuts.js'
import store from './storage.js'
import { desktopMcpSettings } from './managedMcp.js'
import { pickSettingsFile } from './settingsFiles.js'
import {
  registerWorkflowService,
  type BackendLaunch,
} from './workflowService.js'

const leaf = (
  value: string,
  documentation: string,
  pattern = '[Anything]'
): ParameterLeaf => ({
  value,
  default_value: value,
  documentation,
  pattern,
  pattern_description: pattern,
})

function backendLaunch(
  commandValue: string,
  configuration: string
): BackendLaunch | undefined {
  if (!commandValue && !configuration) return
  let command: unknown
  try {
    command = JSON.parse(commandValue)
  } catch {
    throw new Error(
      'Backend command must be a JSON array of executable and arguments.'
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
  configureMcp: (
    preferences: FrontendPreferences,
    launch?: BackendLaunch
  ) => Promise<void>
) {
  const path = join(app.getPath('userData'), 'frontend.config.json')
  const preset = store.get('settings')
  const previousTheme = store.get('colorMode')
  const defaults: FrontendPreferences = {
    'Backend command': leaf(
      process.env.DEALIIX_BACKEND_COMMAND ?? '',
      'JSON array of executable and arguments. The first entry must be an absolute path.'
    ),
    'Backend configuration file': leaf(
      process.env.DEALIIX_CONFIGURATION ?? '',
      'Optional absolute file path. Used if the backend advertises configuration-file support.'
    ),
    'Enable MCP servers': {
      ...leaf(
        'false',
        'Allow local MCP clients to edit and run workflows through the desktop.',
        '[Bool]'
      ),
      value: 'false',
    },
    'Start backend MCP automatically': {
      ...leaf(
        'true',
        "Start the selected backend's MCP server when its descriptor or command is available.",
        '[Bool]'
      ),
      value: 'true',
    },
    'MCP port': leaf(
      '38123',
      'Local port shared by the Platform and backend MCP endpoints.',
      '[Integer range 1...65535 (inclusive)]'
    ),
    'Backend MCP command': leaf(
      '',
      'Optional JSON array of executable and arguments. Blank discovers a server from the selected backend.'
    ),
    'Workflow directory': leaf(
      '',
      'Absolute local directory shown when opening or saving a workflow. Blank uses the selected backend configuration file directory when supported.'
    ),
    'Success notification duration (ms)': leaf(
      '',
      'Milliseconds to display green notifications, including MCP confirmations. Enter a whole number from 1 to 300000, or leave blank for the original durations.'
    ),
    'Error notification duration (ms)': leaf(
      '',
      'Milliseconds to display red notifications. Enter a whole number from 1 to 300000, or leave blank for the original durations.'
    ),
    'Preview refresh interval': leaf(
      '1000',
      'Milliseconds between checks for a new revision of a visible dashboard preview.',
      '[Integer range 100...60000]'
    ),
    'Activity animation': {
      ...leaf(
        'pulse',
        'Animation for running nodes and palette discovery.',
        '[Selection pulse|spin ]'
      ),
      value: 'pulse',
    },
    Theme: {
      ...leaf(
        'auto',
        'Follow the system appearance with auto.',
        '[Selection auto|light|dark ]'
      ),
      value:
        previousTheme === 'light' || previousTheme === 'dark'
          ? previousTheme
          : 'auto',
    },
    'VTK visualizer URL': leaf(
      preset?.urlVisualizer ?? '',
      'HTTP(S) endpoint for the VTK visualizer.'
    ),
    'Project server URL': leaf(
      preset?.urlRemoteServer ?? '',
      'HTTP(S) endpoint for login and shared projects.'
    ),
    'Pi profile directory': leaf(
      '',
      'Absolute path to the Pi profile that supplies the assistant’s credentials and model. Blank uses Pi’s default.'
    ),
  }
  const ajv = new Ajv2020({ strictTypes: false })
  const schema = (name: string) =>
    JSON.parse(readFileSync(join(appPath, 'schemas', name), 'utf8'))
  ajv.addSchema(schema('parameters.schema.json'))
  const valid = ajv.compile<FrontendPreferences>(
    schema('desktop/frontend-settings.schema.json')
  )
  const migrateNotificationDurations = (document: unknown) => {
    if (!document || typeof document !== 'object' || Array.isArray(document))
      return document

    const updated = { ...(document as Record<string, unknown>) }
    for (const kind of ['Success', 'Error'] as const) {
      const oldName = `${kind} notification duration (s)` as const
      const name = `${kind} notification duration (ms)` as const
      if (!Object.hasOwn(updated, oldName)) continue
      const previous = updated[oldName]
      delete updated[oldName]
      if (Object.hasOwn(updated, name)) continue

      const seconds = (previous as Partial<ParameterLeaf> | null)?.value
      const value = typeof seconds === 'string' && seconds !== ''
        ? String(Number(seconds) * 1000)
        : seconds
      updated[name] = { ...defaults[name], value }
    }
    return updated
  }
  const validate = (document: unknown) => {
    if (!valid(document))
      throw new Error(
        `Invalid frontend settings: ${ajv.errorsText(valid.errors)}`
      )
    const conflict = shortcutConflict(readShortcuts(document))
    if (conflict) throw new Error(conflict)
    for (const name of ['VTK visualizer URL', 'Project server URL'] as const) {
      const { value } = document[name]
      if (!value) continue
      if (
        !URL.canParse(value) ||
        !['http:', 'https:'].includes(new URL(value).protocol)
      ) {
        throw new Error(`${name} must be an HTTP(S) URL.`)
      }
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
      document['Backend configuration file'].value
    )
  }

  let preferences = defaults
  let active: BackendLaunch | undefined
  let warning: string | undefined
  try {
    const supplied = migrateNotificationDurations(
      JSON.parse(readFileSync(path, 'utf8'))
    )
    active = validate(supplied)
    preferences = { ...defaults, ...(supplied as FrontendPreferences) }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
      warning = `Could not load frontend.config.json: ${error instanceof Error ? error.message : String(error)}`
    try {
      active = validate(defaults)
    } catch (error) {
      warning ??= error instanceof Error ? error.message : String(error)
    }
  }
  const service = registerWorkflowService(
    appPath,
    active,
    () => preferences['Workflow directory']?.value
  )
  const applyTheme = () => {
    const theme = preferences.Theme.value
    nativeTheme.themeSource = theme === 'auto' ? 'system' : theme
  }
  applyTheme()
  void configureMcp(preferences, active)
  const snapshot = (): FrontendSettingsSnapshot => ({
    configuration: preferences,
    warning,
  })
  const save = async (input: unknown): Promise<FrontendSettingsSave> => {
    const document = migrateNotificationDurations(input)
    const launch = validate(document)
    const updated = { ...defaults, ...(document as FrontendPreferences) }
    const backendChanged = JSON.stringify(launch) !== JSON.stringify(active)
    const registry = await service.switchBackend(launch, () => {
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
    })
    active = launch
    preferences = updated
    warning = undefined
    applyTheme()
    await configureMcp(preferences, active)
    return { ...snapshot(), registry, backendChanged }
  }

  ipcMain.handle('frontend-settings:get', snapshot)
  ipcMain.handle('settings:import-file', async (event) => {
    const selected = await pickSettingsFile(
      event,
      'Import settings from file',
      app.getPath('userData')
    )
    if (!selected) return null
    const document = migrateNotificationDurations(selected.document)
    if (valid(document)) {
      validate(document)
      return { scope: 'frontend', parameters: { ...defaults, ...document } }
    }
    return { scope: 'backend', ...service.importSettings(selected.document) }
  })
  ipcMain.handle('frontend-settings:import', async (event) => {
    const selected = await pickSettingsFile(
      event,
      'Import frontend settings',
      app.getPath('userData')
    )
    if (!selected) return null
    const document = migrateNotificationDurations(selected.document)
    validate(document)
    return { ...defaults, ...(document as FrontendPreferences) }
  })
  ipcMain.handle('frontend-settings:save', (_event, document: unknown) =>
    save(document)
  )
  ipcMain.handle('frontend-settings:theme', (_event, value: unknown) =>
    save({
      ...preferences,
      Theme: { ...preferences.Theme, value },
    })
  )
  return { snapshot, workflowPickerDirectory: service.workflowPickerDirectory }
}
