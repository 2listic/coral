<script lang="ts">
  import frontendSettingsSchema from '../../../schemas/desktop/frontend-settings.schema.json'
  import { confirmAction } from '../stores/confirmation.svelte'
  import { canvasActivityState } from '../stores/canvasActivity.svelte'
  import {
    browserFrontendSettingsSchema,
    frontendSettingsState,
  } from '../stores/frontendSettings.svelte'
  import { graphStackState } from '../stores/graphStack.svelte'
  import { getNodesSnapshot } from '../stores/nodes.svelte'
  import { toastState } from '../stores/toastsStore.svelte'
  import { workflowService } from '../stores/workflowService.svelte'
  import { assertConfiguration } from '../parameters/configurationSchema'
  import type { ConfigurationSectionRename } from '../parameters/parameterSectionRename'
  import type {
    ConfigurationSchema,
    ParameterTree,
  } from '../types/parameterTypes'
  import type { SettingsDraft, SettingsTarget } from '../types/settingsFile'
  import McpConnectionStatus from './McpConnectionStatus.svelte'
  import ParametersView from './ParametersView.svelte'
  import PiProfileStatus from './PiProfileStatus.svelte'
  import Button from './layout/Button.svelte'
  import Modal, { getModal } from './layout/Modal.svelte'

  let {
    modalId,
    scope,
    onSaveWorkflow,
  }: {
    modalId: string
    scope: 'backend' | 'frontend'
    onSaveWorkflow?: () => Promise<boolean>
  } = $props()
  const title = $derived(
    scope === 'backend' ? 'Backend Settings' : 'Frontend Settings'
  )
  const desktop = Boolean(window.electron)
  let parameters = $state<ParameterTree>()
  let configurationSchema = $state.raw<ConfigurationSchema>()
  let sectionRenames = $state<ConfigurationSectionRename[]>([])
  let backendRevision = ''
  let importedTarget: SettingsTarget | undefined
  let busy = $state(false)
  let error = $state('')
  let savedMcpSettings = ''
  const mcpSettings = (draft: ParameterTree) =>
    JSON.stringify(
      [
        'Enable MCP servers',
        'Start backend MCP automatically',
        'MCP port',
        'Backend MCP command',
      ].map((key) => {
        const entry = draft[key]
        return typeof entry === 'object' ? entry?.value : undefined
      })
    )
  let backendProfileFile = $state<string>()

  export async function open(draft?: SettingsDraft) {
    if (busy || (scope === 'backend' && !workflowService.getConfiguration()))
      return
    getModal(modalId)?.open()
    await canvasActivityState.track('Loading settings', loadConfiguration)
    if (draft && parameters) {
      try {
        applyDraft(draft)
      } catch (cause) {
        error = cause instanceof Error ? cause.message : String(cause)
      }
    }
  }

  async function loadConfiguration() {
    parameters = undefined
    configurationSchema =
      scope === 'frontend'
        ? desktop
          ? frontendSettingsSchema
          : browserFrontendSettingsSchema
        : undefined
    sectionRenames = []
    importedTarget = undefined
    error = ''
    busy = true
    try {
      if (scope === 'frontend') {
        parameters = await frontendSettingsState.getConfiguration()
        savedMcpSettings = mcpSettings(parameters)
      } else {
        const configuration = workflowService.getConfiguration()
        if (!configuration) return
        sectionRenames = workflowService.getConfigurationSectionRenames()
        parameters = configuration.parameters
        configurationSchema = configuration.schema
        backendRevision = configuration.digest
        backendProfileFile = desktop
          ? await window.electron.workflow.backendProfileFile()
          : undefined
      }
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      busy = false
    }
  }

  async function saveConfiguration(destination?: 'file' | 'workflow') {
    if (!parameters || busy) return
    busy = true
    error = ''
    try {
      const draft = $state.snapshot(parameters)
      const mcpChanged =
        desktop &&
        scope === 'frontend' &&
        mcpSettings(draft) !== savedMcpSettings
      const profileChanged =
        desktop &&
        scope === 'frontend' &&
        frontendSettingsState.changesPiProfile(draft)
      let workflowSaved = false
      if (scope === 'frontend') {
        if (
          frontendSettingsState.changesBackend(draft) &&
          (getNodesSnapshot().length || graphStackState.canGoBack)
        ) {
          if (
            !(await confirmAction({
              title: 'Switch root backend?',
              message:
                'The current graph will close when the new root backend is ready.',
              confirmText: 'Switch backend',
              cancelText: 'Keep editing',
              confirmVariant: 'action',
            }))
          )
            return
        }
        await canvasActivityState.track('Saving frontend settings', () =>
          frontendSettingsState.save(draft)
        )
      } else if (!desktop && destination === 'workflow') {
        await workflowService.saveBrowserProfile(draft, backendRevision)
        workflowSaved = (await onSaveWorkflow?.()) ?? false
      } else {
        await canvasActivityState.track('Saving backend settings', () =>
          workflowService.configure(
            draft,
            backendRevision,
            importedTarget,
            destination
          )
        )
        if (destination === 'workflow')
          workflowSaved = (await onSaveWorkflow?.()) ?? false
      }
      if (mcpChanged) savedMcpSettings = mcpSettings(draft)
      if (!mcpChanged && !profileChanged) getModal(modalId)?.close()
      toastState.add({
        message:
          scope === 'backend'
            ? destination === 'workflow'
              ? workflowSaved
                ? 'Backend settings saved with the workflow'
                : 'Backend configuration attached. Save the workflow to keep it.'
              : 'Backend configuration saved'
            : 'Frontend settings saved',
        type: 'success',
      })
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      busy = false
    }
  }

  function applyDraft(draft: SettingsDraft) {
    assertConfiguration(draft.parameters, configurationSchema)
    parameters = draft.parameters
    importedTarget = draft.target
  }

  async function importConfiguration() {
    if (!parameters || busy) return
    error = ''
    busy = true
    try {
      await canvasActivityState.track('Importing settings', async () => {
        if (scope === 'backend') {
          const draft = await window.electron.workflow.importConfiguration()
          if (draft) applyDraft(draft)
        } else {
          const configuration =
            await window.electron.frontendSettings.importConfiguration()
          if (configuration) applyDraft({ parameters: configuration })
        }
      })
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      busy = false
    }
  }
</script>

<Modal id={modalId} closeOnBackdrop={!busy}>
  <div class="settings-dialog">
    <h2>{title}</h2>
    {#if parameters}
      <!-- A div scrolls: Chromium does not clip a scrolling fieldset inside a flex column. -->
      <div class="dialog-body">
        <fieldset disabled={busy}>
          <ParametersView
            {parameters}
            {sectionRenames}
            {configurationSchema}
            typedAdditions={scope === 'backend'}
            declaredSettingsOnly={scope === 'frontend'}
            onChange={(draft) => (parameters = draft)}
            onEdit={() => {}}
          />
        </fieldset>
        {#if desktop && scope === 'frontend'}
          <McpConnectionStatus />
          <PiProfileStatus />
        {/if}
      </div>
    {/if}
    {#if error}
      <p role="alert">{error}</p>
    {:else if busy && !parameters}
      <p role="status">Loading settings…</p>
    {/if}
    <div class="actions">
      <Button onclick={() => getModal(modalId)?.close()} disabled={busy}
        >Cancel</Button
      >
      {#if parameters}
        {#if desktop}
          <Button onclick={importConfiguration} disabled={busy}
            >Import from file</Button
          >
        {/if}
        {#if scope === 'frontend'}
          <Button
            variant="action"
            onclick={() => saveConfiguration()}
            disabled={busy}>Save</Button
          >
        {:else}
          {#if backendProfileFile}
            <Button
              variant="action"
              onclick={() => saveConfiguration('file')}
              disabled={busy}>Save to backend settings</Button
            >
          {/if}
          {#if workflowService.workflowProfileAvailable}
            <Button
              variant={backendProfileFile ? 'default' : 'action'}
              onclick={() => saveConfiguration('workflow')}
              disabled={busy}>Save to workflow</Button
            >
          {/if}
        {/if}
      {/if}
    </div>
  </div>
</Modal>

<style>
  /* Same frame as the node configuration modal: only the tree scrolls. */
  .settings-dialog {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    width: min(60rem, calc(100vw - 4rem));
    max-height: calc(100vh - 6rem);
    padding: 0.5rem 1rem;
  }
  h2 {
    margin: 0;
  }
  .dialog-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding-right: 0.5rem;
  }
  fieldset {
    border: 0;
    min-width: 0;
    padding: 0;
    margin: 0;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.75rem;
    padding-top: 1rem;
  }
</style>
