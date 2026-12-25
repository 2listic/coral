<script lang="ts">
  import { tick } from 'svelte'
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
  import {
    assertConfiguration,
    configurationProblems,
    configurationRequiredBlanks,
  } from '../parameters/configurationSchema'
  import type { ConfigurationSectionRename } from '../parameters/parameterSectionRename'
  import type {
    ConfigurationSchema,
    ParameterTree,
  } from '../types/parameterTypes'
  import type { ConfigurationValidation } from '../types/executionService'
  import type { SettingsDraft, SettingsTarget } from '../types/settingsFile'
  import { isParameterLeaf } from '../parameters/parameterFileFormat'
  import ShortcutSettings from './ShortcutSettings.svelte'
  import {
    readShortcuts,
    shortcutConflict,
    shortcutSection,
  } from '../shortcuts'
  import McpConnectionStatus from './McpConnectionStatus.svelte'
  import ParametersView from './ParametersView.svelte'
  import ConfigurationError from './ConfigurationError.svelte'
  import PiProfileStatus from './PiProfileStatus.svelte'
  import Button from './layout/Button.svelte'
  import Modal, { getModal } from './layout/Modal.svelte'

  let {
    modalId,
    scope,
    onSaveWorkflow,
    children,
    onSaveFrontend,
    onClose,
    switching = false,
    connecting = false,
    disableSave = false,
    hiddenRootEntries = [],
  }: {
    modalId: string
    scope: 'backend' | 'frontend'
    onSaveWorkflow?: (_profile?: {
      configuration: ParameterTree
      digest: string
    }) => Promise<boolean>
    children?: import('svelte').Snippet
    onSaveFrontend?: (_draft: ParameterTree) => Promise<void>
    onClose?: () => void
    switching?: boolean
    connecting?: boolean
    disableSave?: boolean
    hiddenRootEntries?: string[]
  } = $props()
  const programs = $derived(
    scope === 'backend' && workflowService.workflowProgramsAvailable
  )
  const title = $derived(
    programs
      ? 'Workflow programs'
      : scope === 'backend'
        ? 'Backend Settings'
        : 'Frontend Settings'
  )
  const desktop = Boolean(window.electron)
  let parameters = $state<ParameterTree>()
  let shortcuts = $state(readShortcuts())
  const conflict = $derived(
    scope === 'frontend' ? shortcutConflict(shortcuts) : undefined
  )
  // The shortcut section has a dedicated editor, outside the generic tree.
  const preferences = desktop
    ? frontendSettingsSchema
    : browserFrontendSettingsSchema
  const frontendFields = {
    ...preferences,
    properties: Object.fromEntries(
      Object.entries(preferences.properties).filter(
        ([key]) => key !== 'Shortcuts'
      )
    ),
  }
  function loadFields(tree: ParameterTree) {
    if (scope === 'frontend') {
      shortcuts = readShortcuts(tree)
      parameters = { ...tree }
      delete parameters.Shortcuts
    } else parameters = tree
  }
  let configurationSchema = $state.raw<ConfigurationSchema>()
  let sectionRenames = $state<ConfigurationSectionRename[]>([])
  let backendRevision = ''
  let importedTarget: SettingsTarget | undefined
  let busy = $state(false)
  let error = $state.raw<Error>()
  let backendProfileFile = $state<string>()
  let parametersView = $state<ReturnType<typeof ParametersView>>()
  /** Set by a Save that found problems: from then on they follow the edits. */
  let checkingDraft = $state(false)
  let canCheck = $state(false)
  let check = $state.raw<ConfigurationValidation>()
  // The snapshot reads every field, so a value edited in place re-checks the draft.
  const problems = $derived(
    check?.problems ??
      (checkingDraft && parameters
        ? configurationProblems(
            $state.snapshot(parameters),
            configurationSchema
          )
        : [])
  )
  // Marked before any Save, so the user sees what is still to fill in.
  const requiredBlanks = $derived(
    parameters && configurationSchema
      ? configurationRequiredBlanks(
          configurationSchema,
          $state.snapshot(parameters)
        )
      : []
  )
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

  export async function open(draft?: SettingsDraft) {
    if (busy || (scope === 'backend' && !workflowService.getConfiguration()))
      return
    getModal(modalId)?.open()
    await canvasActivityState.track('Loading settings', loadConfiguration)
    if (draft && parameters) {
      try {
        applyDraft(draft)
      } catch (cause) {
        error = cause instanceof Error ? cause : new Error(String(cause))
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
    error = undefined
    checkingDraft = false
    canCheck = false
    check = undefined
    busy = true
    try {
      if (scope === 'frontend') {
        const fields = await frontendSettingsState.getConfiguration()
        loadFields(fields)
        savedMcpSettings = mcpSettings(fields)
      } else {
        const configuration = workflowService.getConfiguration()
        if (!configuration) return
        sectionRenames = workflowService.getConfigurationSectionRenames()
        parameters = configuration.parameters
        configurationSchema = configuration.schema
        canCheck = configuration.canCheck
        backendRevision = configuration.digest
        backendProfileFile = desktop
          ? await window.electron.workflow.backendProfileFile()
          : undefined
      }
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error(String(cause))
    } finally {
      busy = false
    }
  }

  async function checkConfiguration() {
    if (!parameters || busy || !canCheck) return
    error = undefined
    check = undefined
    checkingDraft = true
    busy = true
    try {
      if (!problems.length)
        check = await workflowService.checkConfiguration(
          $state.snapshot(parameters),
          backendRevision,
          importedTarget
        )
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error(String(cause))
    } finally {
      busy = false
    }
    await tick()
    if (problems.length) parametersView?.showFirstProblem()
  }

  async function saveConfiguration(
    destination?: 'file' | 'workflow' | 'session'
  ) {
    if (!parameters || busy || conflict) return
    error = undefined
    // The backend checks the same schema: a draft that fails it stays here,
    // with every problem beside its field.
    if (
      configurationProblems($state.snapshot(parameters), configurationSchema)
        .length
    ) {
      checkingDraft = true
      await tick()
      parametersView?.showFirstProblem()
      return
    }
    busy = true
    try {
      const draft = $state.snapshot(parameters)
      let workflowSaved = false
      const mcpChanged =
        desktop &&
        scope === 'frontend' &&
        mcpSettings(draft) !== savedMcpSettings
      const profileChanged =
        desktop &&
        scope === 'frontend' &&
        frontendSettingsState.changesPiProfile(draft)
      if (scope === 'frontend') {
        draft.Shortcuts = shortcutSection(shortcuts)
        if (
          (switching || frontendSettingsState.changesBackend(draft)) &&
          (getNodesSnapshot().length ||
            graphStackState.canGoBack ||
            workflowService.runs.length)
        ) {
          if (
            !(await confirmAction({
              title: 'Switch root backend?',
              message:
                'The current graph will close and the run list will clear when the new root backend is ready.',
              confirmText: 'Switch backend',
              cancelText: 'Keep editing',
              confirmVariant: 'action',
            }))
          )
            return
        }
        await canvasActivityState.track('Saving frontend settings', () =>
          (onSaveFrontend ?? frontendSettingsState.save)(draft)
        )
      } else if (
        !desktop &&
        onSaveWorkflow &&
        workflowService.workflowProfileAvailable
      ) {
        if (
          !(await onSaveWorkflow({
            configuration: draft,
            digest: backendRevision,
          }))
        )
          return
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
        message: programs
          ? 'Programs applied. Save the workflow to keep them.'
          : scope === 'backend'
            ? !desktop && workflowService.workflowProfileAvailable
              ? 'Workflow download requested with backend settings'
              : destination === 'workflow'
                ? workflowSaved
                  ? 'Backend settings saved with the workflow'
                  : 'Backend configuration attached. Save the workflow to keep it.'
                : 'Backend configuration saved'
            : 'Frontend settings saved',
        type: 'success',
      })
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error(String(cause))
    } finally {
      busy = false
    }
  }

  function applyDraft(draft: SettingsDraft) {
    assertConfiguration(draft.parameters, configurationSchema)
    check = undefined
    loadFields(draft.parameters)
    importedTarget = draft.target
  }

  async function selectBackend() {
    const select = window.electron?.frontendSettings?.selectBackend
    const command = parameters?.['Backend command']
    if (busy || !select || !isParameterLeaf(command)) return
    error = undefined
    busy = true
    try {
      const entry = await select()
      if (
        !entry ||
        !getModal(modalId)?.isVisible() ||
        parameters?.['Backend command'] !== command
      )
        return
      const next = JSON.stringify([entry])
      if (next === command.value) return
      command.value = next
      // Never hand the previous backend's profile or companion to a new one.
      for (const key of ['Backend configuration file', 'Backend MCP command']) {
        const field = parameters[key]
        if (isParameterLeaf(field)) field.value = ''
      }
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error(String(cause))
    } finally {
      busy = false
    }
  }

  async function importConfiguration() {
    if (!parameters || busy) return
    error = undefined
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
      error = cause instanceof Error ? cause : new Error(String(cause))
    } finally {
      busy = false
    }
  }
</script>

<Modal id={modalId} closeOnBackdrop={!busy} beforeClose={() => !busy} {onClose}>
  <div class="settings-dialog">
    <h2>{title}</h2>
    {#if parameters}
      <!-- A div scrolls: Chromium does not clip a scrolling fieldset inside a flex column. -->
      <div class="dialog-body">
        <fieldset disabled={busy}>
          {@render children?.()}
          {#if programs}
            <p>
              Use a host name from the backend, such as <code>local</code>.
              Applying these settings can run registration commands. Only add
              programs you trust.
            </p>
          {/if}
          {#if desktop && scope === 'backend' && workflowService.workflowProfileAvailable}
            <p>
              Save to workflow embeds these settings in the workflow.
              {#if backendProfileFile}
                Save to backend settings updates the external file. A local
                workflow saved afterwards references that file.
              {/if}
            </p>
          {/if}
          {#snippet rootFieldAction(key: string)}
            {#if scope === 'frontend' && key === 'Backend command' && window.electron?.frontendSettings?.selectBackend}
              <div class="backend-picker">
                <Button size="small" onclick={selectBackend} disabled={busy}>
                  Select backend…
                </Button>
                <span
                  >Choose a trusted directory. Save runs the backend with your
                  permissions.</span
                >
              </div>
            {/if}
          {/snippet}
          <ParametersView
            {rootFieldAction}
            bind:this={parametersView}
            {parameters}
            {hiddenRootEntries}
            {problems}
            {requiredBlanks}
            completeRequiredEntries
            {sectionRenames}
            configurationSchema={scope === 'frontend'
              ? frontendFields
              : configurationSchema}
            typedAdditions={scope === 'backend'}
            declaredSettingsOnly={scope === 'frontend'}
            onChange={(draft) => {
              check = undefined
              parameters = draft
            }}
            onEdit={() => (check = undefined)}
          />
        </fieldset>
        {#if desktop && scope === 'frontend'}
          <McpConnectionStatus />
          <PiProfileStatus />
        {/if}
        {#if scope === 'frontend'}
          <fieldset disabled={busy}>
            <ShortcutSettings bind:bindings={shortcuts} {conflict} />
          </fieldset>
        {/if}
      </div>
    {/if}
    {#if error}
      <ConfigurationError {error} />
    {:else if busy && !parameters}
      <p role="status">Loading settings…</p>
    {/if}
    <div class="actions">
      {#if check?.valid}
        <p role="status">Configuration valid. No changes saved.</p>
      {/if}
      {#if problems.length}
        <!-- Save stays enabled: the backend checks rules the schema cannot express. -->
        <p class="problem-summary" aria-live="polite">
          {problems.length === 1 ? '1 problem' : `${problems.length} problems`}
          <button
            type="button"
            class="link-button"
            onclick={() => parametersView?.showFirstProblem()}
            >Show the first</button
          >
        </p>
      {/if}
      <Button onclick={() => getModal(modalId)?.close()} disabled={busy}
        >Cancel</Button
      >
      {#if parameters}
        {#if canCheck}
          <Button onclick={checkConfiguration} disabled={busy}>Check</Button>
        {/if}
        {#if !desktop}
          <Button
            variant="action"
            onclick={() => saveConfiguration()}
            disabled={busy || disableSave || Boolean(conflict)}
            >{programs
              ? 'Apply to workflow'
              : connecting
                ? 'Connect'
                : onSaveWorkflow && workflowService.workflowProfileAvailable
                  ? 'Save to workflow'
                  : 'Save'}</Button
          >
        {:else}
          <Button onclick={importConfiguration} disabled={busy}
            >Import from file</Button
          >
          {#if scope === 'frontend'}
            <Button
              variant="action"
              onclick={() => saveConfiguration()}
              disabled={busy || disableSave || Boolean(conflict)}
              >{connecting ? 'Connect' : 'Save'}</Button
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
            {:else if frontendSettingsState.httpBackend && !backendProfileFile}
              <Button
                variant="action"
                onclick={() => saveConfiguration('session')}
                disabled={busy}>Save</Button
              >
            {/if}
          {/if}
        {/if}
      {/if}
    </div>
  </div>
</Modal>

<style>
  .backend-picker {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
    font-size: 0.875rem;
  }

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
    align-items: center;
    gap: 0.75rem;
    padding-top: 1rem;
  }
  .problem-summary {
    margin: 0 auto 0 0;
    color: var(--problem-color);
  }
  .link-button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--link-color);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
