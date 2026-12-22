<script lang="ts">
  import {
    instanceFileName,
    instancePortId,
  } from '../../../protocol/dynamicPorts.mjs'
  import Button from './layout/Button.svelte'
  import PlusIcon from './icons/PlusIcon.svelte'
  import Modal, { getModal } from './layout/Modal.svelte'
  import RunConditionFields from './RunConditionFields.svelte'
  import SelectionFields from './SelectionFields.svelte'
  import { parameterHandle } from '../graph/handleIds'
  import ParametersView from './ParametersView.svelte'
  import ConfigurationError from './ConfigurationError.svelte'
  import { ConfigurationValidationError } from '../parameters/configurationSchema'
  import {
    parameterNodeEditorState,
    type FilePortField,
  } from '../stores/parameterNodeEditor.svelte'
  import { confirmAction } from '../stores/confirmation.svelte'
  import { toastState } from '../stores/toastsStore.svelte'
  import type { ParameterExposure } from '../types/nodeTypes'
  import {
    checkSelectionConnections,
    filePortRemovalImpact,
    staleParameterEdges,
  } from '../parameters/parameterNodeCanvas'
  import { elementaryValueConfiguration } from '../parameters/primitiveConfiguration'
  import { getNodes } from '../stores/nodes.svelte'
  import type { StandardNodeDefinition } from '../types/nodeTypes'
  import { graphStackState } from '../stores/graphStack.svelte'
  import { canvasRunState } from '../stores/canvasRun.svelte'
  import { workflowService } from '../stores/workflowService.svelte'

  const modalId = 'node-configuration-modal'
  let configurationError = $state.raw<ConfigurationValidationError>()
  let document = $derived(parameterNodeEditorState.document)
  let readOnly = $derived(
    document?.kind === 'resource'
      ? !document.writable
      : document?.preview?.loading
  )
  let node = $derived(getNodes().find((node) => node.id === document?.nodeId))
  let elementary = $derived(
    document?.kind === 'configuration' && node
      ? elementaryValueConfiguration(node.data as StandardNodeDefinition)
      : undefined
  )
  let evaluated = $derived(
    elementary && node
      ? canvasRunState.values(
          graphStackState.generation,
          graphStackState.nodePath(node.id, node.data.stable_id),
          workflowService.getRun,
          workflowService.isRunPending
        )
      : undefined
  )

  const fileDirections = [
    { field: 'file_inputs', label: 'Input', reference: 'input' },
    { field: 'file_outputs', label: 'Output', reference: 'output' },
  ] as const
  let portNames = $state<Record<FilePortField, string>>({
    file_inputs: '',
    file_outputs: '',
  })
  let portErrors = $state<Partial<Record<FilePortField, string>>>({})

  function addFilePort(field: FilePortField) {
    try {
      parameterNodeEditorState.addFilePort(field, portNames[field].trim())
      portNames[field] = ''
      delete portErrors[field]
    } catch (error) {
      portErrors[field] = error instanceof Error ? error.message : String(error)
    }
  }

  async function removeFilePort(field: FilePortField, index: number) {
    if (document?.kind !== 'configuration' || !document.filePorts) return
    const file = document.filePorts[field]?.[index]
    if (file === undefined) return
    const direction = field === 'file_inputs' ? 'inputs' : 'outputs'
    const { locked, connections } = filePortRemovalImpact(
      document.nodeId,
      direction,
      file
    )
    if (locked) {
      portErrors[field] =
        'Remove the connection or exposure on the parent canvas first.'
      return
    }
    if (
      connections &&
      !(await confirmAction({
        message: `Saving will remove ${connections} ${connections === 1 ? 'connection' : 'connections'} from this port.`,
        confirmText: 'Remove port',
        confirmVariant: 'delete',
      }))
    )
      return
    parameterNodeEditorState.removeFilePort(field, index)
    delete portErrors[field]
  }

  const save = async () => {
    configurationError = undefined
    try {
      await parameterNodeEditorState.save()
      toastState.add({ message: 'Parameters saved', type: 'success' })
      // Saving ends the edit; on failure the modal stays open with the draft.
      getModal(modalId)?.close()
    } catch (error) {
      if (error instanceof ConfigurationValidationError) {
        configurationError = error
      } else {
        toastState.add({
          message:
            error instanceof Error
              ? error.message
              : 'Failed to save parameters',
          type: 'error',
        })
      }
    }
  }

  const changeExposures = async (
    next: ParameterExposure[],
    withParameterEdit = false
  ): Promise<boolean> => {
    if (!document) return false
    if (node) {
      for (const exposure of next) {
        if (exposure.type !== 'selection' || !exposure.choices) continue
        const previous = document.exposures.find(
          (item) =>
            item.path.length === exposure.path.length &&
            item.path.every((part, i) => part === exposure.path[i])
        )
        if (
          previous?.type === 'selection' &&
          previous.choices?.length === exposure.choices.length &&
          previous.choices.every((choice) => exposure.choices?.includes(choice))
        )
          continue
        for (const direction of ['input', 'output'] as const) {
          if (exposure[direction])
            checkSelectionConnections(
              node,
              parameterHandle(direction, exposure.path),
              exposure.choices
            )
        }
      }
    }
    const removed = staleParameterEdges(document.nodeId, next).length
    if (
      removed > 0 &&
      !(await confirmAction({
        message: `This removes ${removed} ${removed === 1 ? 'connection' : 'connections'} from the graph. Continue?`,
        confirmText: 'Remove',
        confirmVariant: 'delete',
      }))
    ) {
      return false
    }
    parameterNodeEditorState.updateExposures(next, withParameterEdit)
    return true
  }

  const confirmDiscard = async () =>
    !document?.edited ||
    (await confirmAction({
      message: 'Discard unsaved parameter changes?',
      confirmText: 'Discard',
      confirmVariant: 'delete',
    }))

  const closeEditor = async () => {
    if (await confirmDiscard()) getModal(modalId)?.close()
  }

  // The store decides when the editor is open; the modal follows it.
  $effect(() => {
    if (parameterNodeEditorState.isOpen) getModal(modalId)?.open()
    else getModal(modalId)?.close()
  })
</script>

<Modal
  id={modalId}
  closeOnBackdrop={false}
  beforeClose={confirmDiscard}
  onClose={() => {
    configurationError = undefined
    parameterNodeEditorState.close()
  }}
>
  {#if document}
    <div class="configuration-dialog">
      <h2>
        {document.kind === 'resource'
          ? document.source.resource_id
          : `${document.name} · Node configuration`}
      </h2>
      {#if document.kind === 'configuration' && document.preview}
        {#if document.preview.loading}<p>Loading configuration…</p>{/if}
        {#if document.preview.message}<p class="preview-message">
            {document.preview.message}
          </p>{/if}
      {/if}
      {#if configurationError}<ConfigurationError
          error={configurationError}
        />{/if}
      <div class="dialog-body">
        {@render blocks()}
      </div>
      <div class="dialog-footer">
        <div class="editor-info">
          <span>
            {#if readOnly}
              Read-only parameters.
            {:else}
              Save records these values {document.kind === 'resource'
                ? 'in the backend'
                : 'on this node'}.
            {/if}
          </span>
          {#if evaluated?.output_value !== undefined && !document.edited}
            <span
              >Evaluated output <output>{String(evaluated.output_value)}</output
              ></span
            >
          {/if}
        </div>
        <Button onclick={closeEditor}>{readOnly ? 'Close' : 'Cancel'}</Button>
        <Button
          variant="action"
          disabled={document.saving ||
            readOnly ||
            (document.kind === 'configuration' && document.preview?.loading)}
          onclick={save}
        >
          {document.saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  {/if}
</Modal>

<!-- One card per contract source: instance ports (dynamic_ports), the execution
     condition (supports_run_when → run_when), then the configuration template. -->
{#snippet blocks()}
  {#if document}
    {#if document.kind === 'configuration' && document.filePorts}
      {@const heading = Object.values(document.dynamicPorts ?? {}).some(
        (family) => family.binding === 'name'
      )
        ? 'Instance ports'
        : 'File ports'}
      <section class="file-ports card" aria-label={heading}>
        <h3>{heading}</h3>
        <div class="file-port-lists">
          {#each fileDirections.filter((direction) => document?.kind === 'configuration' && document.filePorts?.[direction.field] !== undefined) as direction (direction.field)}
            {@const family =
              document.dynamicPorts?.[
                direction.field === 'file_inputs' ? 'inputs' : 'outputs'
              ]}
            {@const noun = family?.binding === 'name' ? 'port' : 'file'}
            <div class="file-port-list">
              <h4>{family?.label} <small>{family?.type}</small></h4>
              <!-- The add form comes before the list, so the input and output
                   name fields stay on one row however many ports exist. -->
              {#if !family?.actions || family.actions.includes('add')}
                <form
                  onsubmit={(event) => {
                    event.preventDefault()
                    addFilePort(direction.field)
                  }}
                >
                  <input
                    aria-label={`New ${noun} ${direction.label.toLowerCase()} name`}
                    placeholder={family?.binding === 'path'
                      ? 'mox.json'
                      : family?.label}
                    bind:value={portNames[direction.field]}
                  />
                  <Button
                    type="submit"
                    size="small"
                    ariaLabel={`Add ${noun} ${direction.label.toLowerCase()}`}
                    ><span class="icon-label"
                      ><PlusIcon width="14px" height="14px" />{direction.label}
                      {noun}</span
                    ></Button
                  >
                </form>
              {/if}
              {#if portErrors[direction.field]}
                <div role="alert">{portErrors[direction.field]}</div>
              {/if}
              <ul>
                {#each document.filePorts[direction.field] ?? [] as entry, index (JSON.stringify(entry))}
                  {@const name = instanceFileName(entry)}
                  <li>
                    <code
                      title={instancePortId(
                        entry,
                        direction.field === 'file_inputs'
                          ? 'inputs'
                          : 'outputs',
                        index
                      )}>{name}</code
                    >
                    {#if (!family?.actions || family.actions.includes('reorder')) && (document.filePorts[direction.field]?.length ?? 0) > 1}
                      {#each [-1, 1] as offset (offset)}
                        {@const neighbor =
                          document.filePorts[direction.field]?.[index + offset]}
                        <button
                          type="button"
                          aria-label={`Move ${name} ${offset < 0 ? 'up' : 'down'}`}
                          disabled={neighbor === undefined ||
                            (direction.field === 'file_inputs' &&
                              document.requiredInputs?.includes(name) &&
                              document.requiredInputs.includes(
                                instanceFileName(neighbor)
                              ))}
                          onclick={() =>
                            parameterNodeEditorState.moveFilePort(
                              direction.field,
                              index,
                              offset < 0 ? -1 : 1
                            )}>{offset < 0 ? '↑' : '↓'}</button
                        >
                      {/each}
                    {/if}
                    {#if !family?.actions || family.actions.includes('remove')}
                      <button
                        type="button"
                        aria-label={`Remove ${noun} ${direction.label.toLowerCase()} ${name}`}
                        disabled={direction.field === 'file_inputs' &&
                          document.requiredInputs?.includes(name)}
                        title={direction.field === 'file_inputs' &&
                        document.requiredInputs?.includes(name)
                          ? 'Required by the executable arguments'
                          : undefined}
                        onclick={() => removeFilePort(direction.field, index)}
                        >Remove</button
                      >
                    {/if}
                  </li>
                {/each}
              </ul>
            </div>
          {/each}
        </div>
      </section>
    {/if}
    {#if document.kind === 'configuration' && document.runWhen !== undefined}
      <div class="card">
        <h3>Execution condition</h3>
        <RunConditionFields
          condition={document.runWhen}
          parameters={document.parameters}
          exposures={document.exposures}
          onchange={parameterNodeEditorState.setRunCondition}
        />
      </div>
    {/if}
    <div class="editor-content">
      {#if document.kind === 'configuration' && document.selection}
        <div class="card">
          <SelectionFields
            selection={document.selection}
            onEdit={() => parameterNodeEditorState.markEdited()}
          />
        </div>
      {:else}
        <ParametersView
          parameters={document.parameters}
          configurationSchema={document.kind === 'configuration'
            ? document.configurationSchema
            : undefined}
          rootHeading="Configuration"
          {readOnly}
          inherited={parameterNodeEditorState.configurationDefaults}
          onReset={(next, path) =>
            parameterNodeEditorState.resetConfigurationEntry(next, path)}
          openSections={document.kind === 'configuration'
            ? document.openSections
            : undefined}
          exposures={document.exposures}
          primitive={Boolean(elementary)}
          onExposureChange={elementary ||
          (document.kind === 'configuration' &&
            document.configurationExposable === false)
            ? undefined
            : changeExposures}
          onChange={(next) => parameterNodeEditorState.replaceParameters(next)}
          onEdit={() => parameterNodeEditorState.markEdited()}
        />
      {/if}
    </div>
  {/if}
{/snippet}

<style>
  .preview-message {
    /* Ends where the cards end: the body below keeps this space for its scrollbar. */
    margin: 0 0.5rem 0 0;
    padding: 0.5rem 0.75rem;
    border-left: 3px solid var(--link-color);
    border-radius: 4px;
    background: var(--surface-color);
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
    white-space: pre-line;
  }

  /* Title and footer stay put; only the body scrolls, however long the tree. */
  .configuration-dialog {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    /* One column of rows: wider only spreads names and fields apart. */
    width: min(60rem, calc(100vw - 4rem));
    max-height: calc(100vh - 6rem);
    padding: 0.5rem 1rem;
    color: var(--ternary-color);
  }

  .configuration-dialog h2 {
    margin: 0;
  }

  .dialog-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding-right: 0.5rem;
  }

  /* Same card as the top-level blocks drawn by ParametersView. */
  .card {
    margin: 0 0 1rem;
    padding: 0.75rem 1rem;
    border-radius: 8px;
    background: var(--surface-color);
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
  }

  .card h3 {
    margin: 0.25rem 0.25rem 0.5rem;
    font-size: 1rem;
  }

  .dialog-footer {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding-top: 1rem;
  }

  .file-ports h4,
  .file-ports ul {
    margin: 0 0 0.5rem;
  }

  .file-port-lists,
  .file-port-list form {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.75rem;
  }

  .file-port-list {
    flex: 1 1 15rem;
    min-width: 0;
  }

  .file-port-list form {
    margin-bottom: 0.5rem;
  }

  /* Plain buttons keep their aria-labels; the colours match Button's default. */
  .file-port-list li button {
    margin-inline-start: 0.6rem;
    padding: 0.1rem 0.5rem;
    border: 1px solid var(--ternary-color);
    border-radius: 8px;
    background-color: var(--secondary-color);
    color: var(--ternary-color);
    font-size: 0.8rem;
    cursor: pointer;
  }

  .file-port-list li button:hover:not(:disabled) {
    border-color: var(--border-color-hover);
  }

  .file-port-list li button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .file-port-list input {
    min-width: 0;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--border-color);
    border-radius: 4px;
    background-color: var(--background-color);
  }

  .icon-label {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .editor-info {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    margin-right: auto;
    min-width: 0;
    font-size: 0.8rem;
    opacity: 0.8;
  }
</style>
