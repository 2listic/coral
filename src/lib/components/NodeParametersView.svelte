<script lang="ts">
  import {
    instanceFileName,
    instancePortId,
  } from '../../../protocol/dynamicPorts.mjs'
  import Button from './layout/Button.svelte'
  import RunConditionFields from './RunConditionFields.svelte'
  import SelectionFields from './SelectionFields.svelte'
  import { parameterHandle } from '../graph/handleIds'
  import ParametersView from './ParametersView.svelte'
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
    primitiveInputReadOnly,
    staleParameterEdges,
  } from '../parameters/parameterNodeCanvas'
  import { elementaryValueConfiguration } from '../parameters/primitiveConfiguration'
  import { getNodes } from '../stores/nodes.svelte'
  import type { StandardNodeDefinition } from '../types/nodeTypes'
  import { graphStackState } from '../stores/graphStack.svelte'
  import { canvasRunState } from '../stores/canvasRun.svelte'
  import { workflowService } from '../stores/workflowService.svelte'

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
    try {
      await parameterNodeEditorState.save()
      toastState.add({ message: 'Parameters saved', type: 'success' })
    } catch (error) {
      toastState.add({
        message:
          error instanceof Error ? error.message : 'Failed to save parameters',
        type: 'error',
      })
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

  const backToGraph = async () => {
    if (
      document?.edited &&
      !(await confirmAction({
        message: 'Discard unsaved parameter changes and return to the graph?',
        confirmText: 'Discard',
        confirmVariant: 'delete',
      }))
    ) {
      return
    }
    parameterNodeEditorState.close()
  }
</script>

<div class="parameter-editor">
  {#if document}
    {#if document.kind === 'configuration' && document.preview}
      {#if document.preview.loading}<p>Loading configuration…</p>{/if}
      {#if document.preview.message}<p class="preview-message">
          {document.preview.message}
        </p>{/if}
    {/if}
    {#if document.kind === 'configuration' && document.filePorts}
      {@const heading = Object.values(document.dynamicPorts ?? {}).some(
        (family) => family.binding === 'name'
      )
        ? 'Instance ports'
        : 'File ports'}
      <section class="file-ports" aria-label={heading}>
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
                  <Button type="submit" size="small"
                    >Add {noun} {direction.label.toLowerCase()}</Button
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
      <RunConditionFields
        condition={document.runWhen}
        parameters={document.parameters}
        exposures={document.exposures}
        onchange={parameterNodeEditorState.setRunCondition}
      />
    {/if}
    <div class="editor-content">
      {#if document.kind === 'configuration' && document.selection}
        <SelectionFields
          selection={document.selection}
          onEdit={() => parameterNodeEditorState.markEdited()}
        />
      {:else}
        <ParametersView
          parameters={document.parameters}
          {readOnly}
          openSections={document.kind === 'configuration'
            ? document.openSections
            : undefined}
          exposures={document.exposures}
          primitiveValue={elementary && node
            ? {
                type: elementary.type,
                connected: primitiveInputReadOnly(node.id),
                value: evaluated?.input_value,
              }
            : undefined}
          onExposureChange={document.kind === 'configuration' &&
          document.configurationExposable === false
            ? undefined
            : changeExposures}
          onChange={(next) => parameterNodeEditorState.replaceParameters(next)}
          onEdit={() => parameterNodeEditorState.markEdited()}
        />
      {/if}
    </div>
    <div class="editor-footer">
      <div class="editor-actions">
        <Button
          variant="action"
          size="small"
          disabled={document.saving || readOnly}
          onclick={save}
        >
          {document.saving ? 'Saving…' : 'Save'}
        </Button>
        <Button size="small" onclick={backToGraph}>Back to graph</Button>
      </div>
      <div class="editor-info">
        {#if document.kind === 'resource'}
          <span class="editor-label">{document.source.resource_id}</span>
        {:else}
          <span class="editor-label">{document.name} · Node configuration</span>
        {/if}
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
          <span>Evaluated output</span>
          <output>{String(evaluated.output_value)}</output>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .preview-message {
    margin: 0 1rem 0.5rem;
    padding: 0.5rem 0.75rem;
    border-left: 3px solid var(--link-color);
    border-radius: 4px;
    background: var(--surface-color);
    white-space: pre-line;
  }

  .parameter-editor {
    position: relative;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    /* Clears the top-right overlay once for the whole page; the tree below
       no longer needs its own top gap. */
    padding-top: 3.5rem;
    /* Side margins grow with the window: none up to ~960px, at most 12rem. */
    padding-inline: clamp(0rem, 10vw - 6rem, 12rem);
    background: var(--background-color);
    color: var(--ternary-color);
  }

  .file-ports {
    max-height: 45%;
    overflow: auto;
    padding: 1rem;
    border-bottom: 1px solid var(--border-color);
  }

  .file-ports h3,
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

  .editor-content {
    min-height: 0;
    flex: 1;
  }

  .editor-content :global(.parameters-view) {
    box-sizing: border-box;
    height: 100%;
    /* Keeps the last rows scrollable above the footer. */
    padding-bottom: 8rem;
  }

  .editor-content :global(.tree) {
    padding-top: 1rem;
  }

  .editor-footer {
    position: absolute;
    left: 1rem;
    right: 1rem;
    bottom: 1rem;
    z-index: 10;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    pointer-events: none;
  }

  .editor-actions {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    border-radius: 62rem;
    background: var(--surface-color);
    box-shadow: 0 0.2rem 0.8rem
      color-mix(in srgb, var(--ternary-color) 8%, transparent);
  }

  .editor-info {
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    max-width: 100%;
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    background: var(--surface-color);
    font-size: 0.8rem;
  }

  .editor-label {
    overflow: hidden;
    font-family: monospace;
    text-overflow: ellipsis;
    white-space: nowrap;
    opacity: 0.7;
  }
</style>
