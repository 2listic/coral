import { SvelteURL } from 'svelte/reactivity'
import frontendSettingsSchema from '../../../schemas/desktop/frontend-settings.schema.json'
import type {
  BackendConnection,
  FrontendSettingsSave,
  FrontendSettingsSnapshot,
  FrontendTheme,
} from '../types/frontendSettings'
import { readShortcuts, shortcutConflict } from '../shortcuts'
import type { ParameterTree } from '../types/parameterTypes'
import { assertConfiguration } from '../parameters/configurationSchema'
import {
  frontendPreference,
  migrateNotificationDurations,
  sharedFrontendDefaults,
} from '../parameters/frontendPreferenceDefaults'
import { workflowService } from './workflowService.svelte'
import { auth } from './auth.svelte'
import { currentProjectState } from './currentProjectStore.svelte'
import { toastState } from './toastsStore.svelte'
import { workflowAssistant } from './workflowAssistant.svelte'

let connection = $state<FrontendSettingsSnapshot['connection']>()
let configuration = $state<FrontendSettingsSnapshot['configuration']>()
const browserDefaults = {
  ...sharedFrontendDefaults(),
  'VTK visualizer URL': frontendPreference(
    '',
    'HTTP(S) endpoint for the VTK visualizer.'
  ),
}
const browserStorageKey = 'coral.frontend-settings'
export const browserFrontendSettingsSchema = {
  ...frontendSettingsSchema,
  properties: Object.fromEntries(
    Object.entries(frontendSettingsSchema.properties).filter(
      ([key]) => key === 'Shortcuts' || Object.hasOwn(browserDefaults, key)
    )
  ),
  // Older browser profiles have no Dashboard section. Merge defaults after validation.
  required: Object.keys(sharedFrontendDefaults()).filter(
    (key) => key !== 'Dashboard'
  ),
  additionalProperties: false,
}
let browserConfiguration = $state(browserDefaults)

export function validateBrowserSettings(draft: ParameterTree) {
  assertConfiguration(draft, browserFrontendSettingsSchema)
  const conflict = shortcutConflict(readShortcuts(draft))
  if (conflict) throw new Error(conflict)
  const interval = draft['Preview refresh interval']
  const value = typeof interval === 'object' && interval?.value
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    Number(value) < 100 ||
    Number(value) > 60_000
  )
    throw new Error(
      'Preview refresh interval must be 100 to 60000 milliseconds.'
    )
  const visualizer = draft['VTK visualizer URL']
  const address = typeof visualizer === 'object' && visualizer?.value
  if (typeof address === 'string' && address) {
    const url = URL.canParse(address) ? new SvelteURL(address) : undefined
    if (
      !url ||
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password
    )
      throw new Error(
        'VTK visualizer URL must be an HTTP(S) URL without credentials.'
      )
  }
}

function applyBrowserSettings(draft: ParameterTree) {
  validateBrowserSettings(draft)
  browserConfiguration = {
    ...browserDefaults,
    ...draft,
  } as typeof browserConfiguration
  toastState.useFrontendDurations(browserConfiguration)
}
const shortcuts = $derived(readShortcuts(configuration ?? browserConfiguration))

let mcpNoticeShown = false
async function showMcpNotice() {
  const bridge = globalThis.window?.electron?.frontendSettings
  if (!bridge?.mcpStatus || mcpNoticeShown) return
  const status = await bridge.mcpStatus().catch(() => undefined)
  if (!status?.platform || mcpNoticeShown) return
  mcpNoticeShown = true
  const key = 'coral.mcp.listenerNotice'
  try {
    if (window.localStorage.getItem(key)) return
    window.localStorage.setItem(key, 'shown')
  } catch {
    // Still show the notice once per session when storage is unavailable.
  }
  toastState.add({
    type: 'info',
    timeout: 12000,
    message: `MCP is listening at ${status.platform}. Clients with your token can change backend settings and run workflows with your permissions. To stop it, clear Enable MCP in Frontend Settings and save.`,
  })
}

async function load() {
  const bridge = globalThis.window?.electron?.frontendSettings
  if (!bridge) {
    try {
      const saved = globalThis.window?.localStorage.getItem(browserStorageKey)
      if (saved)
        applyBrowserSettings(
          migrateNotificationDurations(JSON.parse(saved)) as ParameterTree
        )
    } catch {
      // The defaults still work when storage is unavailable or invalid.
    }
    return
  }
  const saved = await bridge.get()
  connection = saved.connection
  configuration = saved.configuration
  toastState.useFrontendDurations(configuration)
  if (saved.warning) toastState.add({ message: saved.warning, type: 'error' })
  void showMcpNotice()
}

void load()

async function applySavedSettings(saved: FrontendSettingsSave) {
  const profileChanged =
    (configuration?.['Pi profile directory']?.value ?? '') !==
    (saved.configuration['Pi profile directory']?.value ?? '')
  if (
    configuration?.['Project server URL'].value !==
    saved.configuration['Project server URL'].value
  ) {
    currentProjectState.clear()
    await auth.clearToken()
  }
  connection = saved.connection
  configuration = saved.configuration
  toastState.useFrontendDurations(configuration)
  if (saved.backendChanged || saved.registry)
    workflowService.adoptBackend(saved.registry, saved.backendChanged)
  if (profileChanged) void workflowAssistant.reload()
  void showMcpNotice()
}

export const frontendSettingsState = {
  get shortcuts() {
    return shortcuts
  },
  get httpBackend() {
    return connection?.kind === 'local' || connection?.kind === 'remote'
  },
  get activityAnimation() {
    return configuration
      ? (configuration['Activity animation']?.value ?? 'pulse')
      : browserConfiguration['Activity animation'].value
  },
  get dashboard() {
    return configuration?.Dashboard ?? browserConfiguration.Dashboard
  },
  get previewRefreshMs() {
    return Number(
      configuration
        ? (configuration['Preview refresh interval']?.value ?? '1000')
        : browserConfiguration['Preview refresh interval'].value
    )
  },
  get theme() {
    return configuration?.Theme.value ?? browserConfiguration.Theme.value
  },
  get visualizerUrl() {
    return (
      configuration?.['VTK visualizer URL'].value ??
      browserConfiguration['VTK visualizer URL'].value
    )
  },
  get projectServerUrl() {
    return configuration?.['Project server URL'].value ?? ''
  },
  async getConfiguration() {
    const bridge = window.electron?.frontendSettings
    if (!bridge) return $state.snapshot(browserConfiguration)
    return (await bridge.get()).configuration
  },
  changesBackend(draft: ParameterTree) {
    if (connection && connection.kind !== 'command') return false
    return (['Backend command', 'Backend configuration file'] as const).some(
      (key) => {
        const previous = configuration?.[key]
        const value = draft[key]
        return (
          previous &&
          value &&
          typeof value === 'object' &&
          value.value !== previous.value
        )
      }
    )
  },
  changesPiProfile(draft: ParameterTree) {
    const entry = draft['Pi profile directory']
    return (
      (typeof entry === 'object' ? (entry.value ?? '') : '') !==
      (configuration?.['Pi profile directory']?.value ?? '')
    )
  },
  async save(draft: ParameterTree, connection?: BackendConnection) {
    const bridge = window.electron?.frontendSettings
    if (bridge) {
      await applySavedSettings(await bridge.save(draft, connection))
      return
    }
    applyBrowserSettings(draft)
    try {
      window.localStorage.setItem(browserStorageKey, JSON.stringify(draft))
    } catch {
      // Preferences remain active for this page when storage is disabled.
    }
  },
  async setTheme(theme: FrontendTheme) {
    const bridge = window.electron?.frontendSettings
    if (!bridge) {
      await frontendSettingsState.save({
        ...$state.snapshot(browserConfiguration),
        Theme: { ...browserDefaults.Theme, value: theme },
      })
      return
    }
    await applySavedSettings(await bridge.setTheme(theme))
  },
}
