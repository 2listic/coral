<script lang="ts">
  import SelectionFields from './SelectionFields.svelte'
  import {
    validateSelection,
    type SelectionValue,
  } from '../parameters/selectionValue'
  import Button from './layout/Button.svelte'
  import ToggleSwitch from './layout/ToggleSwitch.svelte'
  import Modal, { getModal } from './layout/Modal.svelte'
  import { toastState } from '../stores/toastsStore.svelte'
  import { confirmAction } from '../stores/confirmation.svelte'
  import type { ParameterLeaf, ParameterTree } from '../types/parameterTypes'
  import type { ParameterExposure, ParameterPortType } from '../types/nodeTypes'
  import {
    isBooleanParameter,
    isExtraNode,
    isParameterLeaf,
    isParameterTree,
    isSelectionParameter,
    markAsExtra,
    parameterSelectionOptions,
    parameterTreeAtPath,
  } from '../parameters/parameterFileFormat'
  import {
    findParameterExposure,
    parameterPortType,
  } from '../parameters/parameterPorts'
  import {
    canRenameSection,
    renameParameterSection,
    sectionRenameRuleAt,
    type ConfigurationSectionRename,
  } from '../parameters/parameterSectionRename'

  interface Props {
    /** Tree to edit, owned by the host. */
    parameters: ParameterTree
    readOnly?: boolean
    /** Replaces the tree after structural edits. */
    onChange: (_parameters: ParameterTree) => void
    /** Reports a leaf value edited in place, which `onChange` does not see. */
    onEdit: () => void
    /** Names that can be edited in settings collections declared by the backend. */
    sectionRenames?: ConfigurationSectionRename[]
    /** Paths of registry sections that accept new entries. */
    openSections?: string[][]
    /** Frontend-only parameter port exposure state. */
    exposures?: ParameterExposure[]
    primitiveValue?: {
      type: ParameterPortType
      connected: boolean
      value?: string | number | boolean
    }
    /** Called when a parameter input/output switch changes; false keeps the old state. */
    onExposureChange?: (
      _exposures: ParameterExposure[],
      _withParameterEdit?: boolean
    ) => boolean | Promise<boolean>
  }

  let {
    parameters,
    readOnly = false,
    onChange,
    onEdit,
    sectionRenames = [],
    openSections = [],
    exposures = [],
    primitiveValue,
    onExposureChange,
  }: Props = $props()

  const setParameters = (next: ParameterTree) => onChange(next)

  const markEdited = () => onEdit()

  const exposureAt = (path: string[]) => findParameterExposure(exposures, path)

  const setExposure = (
    path: string[],
    leaf: ParameterLeaf,
    direction: 'input' | 'output',
    enabled: boolean
  ) => {
    const current = exposureAt(path)
    const next = exposures
      .filter(
        (exposure) =>
          exposure.path.length !== path.length ||
          !exposure.path.every((segment, index) => segment === path[index])
      )
      .map((exposure) => ({ ...exposure, path: [...exposure.path] }))

    const choices = isSelectionParameter(leaf)
      ? parameterSelectionOptions(
          parameterTreeAtPath(parameters, path.slice(0, -1)) ?? {},
          leaf
        )
      : current?.choices
    const updated: ParameterExposure = {
      path: [...path],
      ...(choices && { choices }),
      type:
        leaf.editor?.port_type ??
        (choices
          ? 'selection'
          : (primitiveValue?.type ??
            current?.type ??
            (isBooleanParameter(leaf)
              ? 'bool'
              : leaf.editor
                ? ({ integer: 'int', number: 'double' }[leaf.editor.kind] ??
                  'string')
                : parameterPortType(leaf.pattern_description)))),
      input: current?.input ?? false,
      output: current?.output ?? false,
    }
    updated[direction] = enabled
    if (updated.input || updated.output) next.push(updated)
    return onExposureChange?.(next) ?? true
  }

  // A declined change leaves `exposures` as it was, so `checked` does not
  // change and Svelte would not reset the box the user just clicked.
  const toggleExposure = async (
    event: Event,
    path: string[],
    leaf: ParameterLeaf,
    direction: 'input' | 'output'
  ) => {
    const box = event.target as HTMLInputElement
    if (!(await setExposure(path, leaf, direction, box.checked))) {
      box.checked = !box.checked
    }
  }
  const sectionActions = {
    duplicate: {
      title: 'Duplicate Section',
      label: 'New section name',
      submit: 'Duplicate',
    },
    rename: {
      title: 'Rename Section',
      label: 'New section name',
      submit: 'Rename',
    },
    'add-parameter': {
      title: 'Add Parameter',
      label: 'Parameter name',
      submit: 'Add',
    },
    'add-section': {
      title: 'Add Section',
      label: 'Section name',
      submit: 'Add',
    },
  }
  let sectionAction = $state<keyof typeof sectionActions>('duplicate')
  const sectionForm = $derived(sectionActions[sectionAction])
  let sectionName = $state('')
  let sectionError = $state('')
  let sectionKey = ''
  let sectionPath: string[] = []
  const editorId = $props.id()
  const sectionModalId = `${editorId}-parameter-section-modal`
  const sectionErrorId = `${sectionModalId}-error`
  const selectionModalId = `${editorId}-selection-input`
  let selectionInput = $state<SelectionValue>({ choices: [], value: '' })
  let selectionPath: string[] = []
  let selectionError = $state('')

  function editSelectionInput(path: string[], leaf: ParameterLeaf) {
    const current = exposureAt(path)
    selectionPath = path
    selectionInput = {
      choices: [...(current?.choices ?? [leaf.value])],
      value: leaf.value,
    }
    selectionError = ''
    getModal(selectionModalId)?.open()
  }

  async function applySelectionInput() {
    try {
      validateSelection(selectionInput)
      const current = exposureAt(selectionPath)
      const next = exposures.filter((item) => item !== current)
      next.push({
        path: selectionPath,
        type: 'selection',
        input: true,
        output: current?.output ?? false,
        choices: [...selectionInput.choices],
      })
      if (!(await onExposureChange?.(next, true))) return
      const updated = $state.snapshot(parameters)
      const parent = parameterTreeAtPath(updated, selectionPath.slice(0, -1))
      const leaf = parent?.[selectionPath[selectionPath.length - 1]]
      if (isParameterLeaf(leaf)) leaf.value = selectionInput.value
      setParameters(updated)
      getModal(selectionModalId)?.close()
    } catch (error) {
      selectionError = error instanceof Error ? error.message : String(error)
    }
  }
  const isWithin = (path: string[], prefix: string[]) =>
    prefix.length <= path.length &&
    prefix.every((key, index) => key === path[index])
  const isOpenSection = (path: string[]) =>
    openSections.some((prefix) => isWithin(path, prefix))

  // Action: sets open once on mount, then lets the browser own the state.
  // No update() → Svelte never re-applies this on re-renders, so user-opened
  // sections stay open when the tree is mutated (e.g. after a duplication).
  function setInitialOpen(node: HTMLDetailsElement, open: boolean) {
    node.open = open
  }

  function editSectionName(
    path: string[],
    key: string,
    action: typeof sectionAction
  ) {
    sectionPath = path
    sectionKey = key
    sectionAction = action
    sectionName =
      action === 'rename' ? key : action === 'duplicate' ? `${key}_copy` : ''
    sectionError = ''
    getModal(sectionModalId)?.open()
  }

  function confirmSectionName(event: SubmitEvent) {
    event.preventDefault()
    const nextParameters = $state.snapshot(parameters) as ParameterTree
    const newName = sectionName.trim()
    try {
      if (sectionAction === 'rename') {
        const rule = sectionRenameRuleAt(sectionRenames, sectionPath)
        if (!rule) throw new Error('This section cannot be renamed.')
        renameParameterSection(nextParameters, rule, sectionKey, newName)
        if (newName !== sectionKey) setParameters(nextParameters)
      } else if (sectionAction === 'duplicate') {
        duplicateSection(nextParameters, newName)
      } else {
        addEntry(nextParameters, newName, sectionAction === 'add-section')
      }
      getModal(sectionModalId)?.close()
    } catch (error) {
      sectionError = error instanceof Error ? error.message : String(error)
    }
  }

  function addEntry(next: ParameterTree, name: string, section: boolean) {
    const parent = parameterTreeAtPath(next, sectionPath)
    if (!parent || !isOpenSection(sectionPath))
      throw new Error('Entries cannot be added here.')
    if (!name) throw new Error('Enter a name.')
    if (name === '__extra' || name in parent)
      throw new Error(`The name “${name}” is unavailable.`)
    parent[name] = section
      ? {}
      : {
          value: '',
          default_value: '',
          documentation: '',
          pattern: '[Anything]',
          pattern_description: '[Anything]',
        }
    setParameters(next)
  }

  function duplicateSection(nextParameters: ParameterTree, newName: string) {
    const parentTree = parameterTreeAtPath(nextParameters, sectionPath)
    const sourceNode = parentTree?.[sectionKey]
    if (!parentTree || !isParameterTree(sourceNode))
      throw new Error(`Section “${sectionKey}” could not be duplicated.`)
    if (!newName) throw new Error('Enter a section name.')
    if (newName in parentTree)
      throw new Error(`A section named “${newName}” already exists.`)
    parentTree[newName] = markAsExtra(sourceNode) as ParameterTree
    setParameters(nextParameters)
    toastState.add({
      message: `Section ${sectionKey} duplicated as ${newName}`,
      type: 'success',
    })
  }

  /**
   * Deletes a copied entry or one added under an open section after confirmation.
   * @param path - Path to the parent tree.
   * @param key  - Key of the node to delete within its parent.
   */
  async function deleteExtraNode(path: string[], key: string) {
    if (!parameters) return
    if (
      !(await confirmAction({
        message: `Delete "${key}"?`,
        confirmText: 'Delete',
        confirmVariant: 'delete',
      }))
    ) {
      return
    }
    // Deep-clone so intermediate mutations don't touch the live reactive store.
    const next = $state.snapshot(parameters) as ParameterTree
    // parent is a reference into next — mutations propagate back via JS reference semantics.
    const parent = parameterTreeAtPath(next, path)
    if (!parent) return
    const entryPath = [...path, key]
    const remaining = exposures.filter(
      (exposure) => !isWithin(exposure.path, entryPath)
    )
    if (
      remaining.length !== exposures.length &&
      onExposureChange &&
      !(await onExposureChange(remaining))
    )
      return
    // mutation here propagates back to next.
    delete parent[key]
    // only this final assignment triggers Svelte reactivity.
    setParameters(next)
    toastState.add({ message: `${key} removed`, type: 'success' })
  }

  function parsePatternType(leaf: ParameterLeaf): 'number' | 'text' {
    if (leaf.editor)
      return ['integer', 'number'].includes(leaf.editor.kind)
        ? 'number'
        : 'text'
    const desc = leaf.pattern_description ?? ''
    if (desc.startsWith('[Integer') || desc.startsWith('[Double'))
      return 'number'
    return 'text'
  }

  function updateBoolean(leaf: ParameterLeaf, event: Event) {
    leaf.value = (event.target as HTMLInputElement).checked ? 'true' : 'false'
    markEdited()
  }
</script>

<div class="parameters-view">
  <div class="tree">
    {#snippet exposureHeader(secondColumn: boolean, placeholder: boolean)}
      <div
        class="exposure-header"
        class:second-column={secondColumn}
        class:placeholder
      >
        <div class="exposure-switches" aria-hidden="true">
          <span>Input</span>
          <span>{primitiveValue ? '' : 'Output'}</span>
        </div>
      </div>
    {/snippet}

    {#snippet renderTree(tree: ParameterTree, depth: number, path: string[])}
      {@const renameRule = sectionRenameRuleAt(sectionRenames, path)}
      {@const canAdd = !readOnly && isOpenSection(path)}
      {@const entries = Object.entries(tree).filter(
        ([key]) => key !== '__extra'
      )}
      {@const leafKeys = entries
        .filter(([, node]) => isParameterLeaf(node))
        .map(([key]) => key)}
      {#each entries as [key, val] (key)}
        {#if isParameterLeaf(val)}
          {@const exposure = exposureAt([...path, key])}
          {@const primitiveInput =
            primitiveValue && path.length === 0 && key === 'value'}
          {@const inputLocked =
            readOnly ||
            (primitiveInput
              ? primitiveValue?.connected
              : Boolean(exposure?.input))}
          {@const inputType =
            isSelectionParameter(val) || exposure?.type === 'selection'
              ? 'selection'
              : isBooleanParameter(val) || exposure?.type === 'bool'
                ? 'bool'
                : parsePatternType(val)}
          <!-- Column headers before a level's first leaf. Inside a section the
               leaves form two grid columns (≥900px): the second header always
               fills its cell, so a lone leaf starts on the row below. -->
          {#if onExposureChange && key === leafKeys[0]}
            {@render exposureHeader(false, false)}
            {#if depth > 0}
              {@render exposureHeader(true, leafKeys.length === 1)}
            {/if}
          {/if}
          <div class="param-leaf">
            {#if val.documentation}
              <span
                class="param-doc"
                class:extra={val.__extra}
                title={val.documentation}>i</span
              >
            {/if}
            {#if primitiveInput && primitiveValue?.connected}
              <label>
                <span class="param-name">{key}</span>
                <input
                  type="text"
                  value={primitiveValue.value ?? ''}
                  disabled
                />
              </label>
            {:else if inputType === 'bool' && onExposureChange}
              <div class="param-toggle" class:extra={val.__extra}>
                <ToggleSwitch
                  label={key}
                  title={val.documentation || undefined}
                  size="small"
                  checked={val.value === 'true'}
                  disabled={inputLocked}
                  onchange={(event) => updateBoolean(val, event)}
                />
              </div>
            {:else}
              <label title={val.documentation || undefined}>
                <span class="param-name" class:extra={val.__extra}>{key}</span>
                {#if inputType === 'bool'}
                  <input
                    type="checkbox"
                    checked={val.value === 'true'}
                    disabled={inputLocked}
                    onchange={(event) => updateBoolean(val, event)}
                  />
                {:else if inputType === 'selection'}
                  {@const options =
                    exposure?.choices ?? parameterSelectionOptions(tree, val)}
                  <select
                    value={val.value}
                    disabled={inputLocked}
                    onchange={(e) => {
                      val.value = (e.target as HTMLSelectElement).value
                      markEdited()
                    }}
                  >
                    {#if val.selection_options && !options.includes(val.value)}
                      <option value={val.value} disabled
                        >Choose an option</option
                      >
                    {/if}
                    {#each options as opt (opt)}
                      <option value={opt}>{opt}</option>
                    {/each}
                  </select>
                {:else if inputType === 'number'}
                  <input
                    type="number"
                    value={val.value}
                    disabled={inputLocked}
                    min={val.editor?.minimum}
                    max={val.editor?.maximum}
                    step={(
                      val.editor
                        ? val.editor.kind === 'integer'
                        : val.pattern_description?.startsWith('[Integer')
                    )
                      ? '1'
                      : 'any'}
                    onchange={(e) => {
                      val.value = (e.target as HTMLInputElement).value
                      markEdited()
                    }}
                  />
                {:else}
                  <input
                    type="text"
                    value={val.value}
                    disabled={inputLocked}
                    oninput={(e) => {
                      val.value = (e.target as HTMLInputElement).value
                      markEdited()
                    }}
                  />
                {/if}
                {#if exposure?.input && !readOnly}
                  <small
                    class="exposed-note"
                    title={`${key} is a graph input: a connected value is used instead of this one`}
                    >from input</small
                  >
                {/if}
              </label>
            {/if}
            <!-- Row actions sit before the switches, which stay last so they
                 line up under the Input/Output headings. -->
            {#if canAdd && onExposureChange && !isSelectionParameter(val)}
              <button
                type="button"
                class="duplicate-btn"
                aria-label={`Configure selection input for ${key}`}
                onclick={() => editSelectionInput([...path, key], val)}
                >Selection input…</button
              >
            {/if}
            {#if canAdd}
              <button
                type="button"
                class="delete-btn"
                aria-label={`Delete parameter ${key}`}
                onclick={() => deleteExtraNode(path, key)}>× Delete</button
              >
            {/if}
            {#if onExposureChange && (!primitiveValue || primitiveInput)}
              <div class="exposure-switches">
                <ToggleSwitch
                  size="small"
                  ariaLabel={`Expose ${key} as input`}
                  title={`Expose ${key} as a graph input`}
                  checked={exposure?.input ?? false}
                  onchange={(event) =>
                    toggleExposure(event, [...path, key], val, 'input')}
                />
                {#if !primitiveValue}
                  <ToggleSwitch
                    size="small"
                    ariaLabel={`Expose ${key} as output`}
                    title={`Expose ${key} as a graph output`}
                    checked={exposure?.output ?? false}
                    onchange={(event) =>
                      toggleExposure(event, [...path, key], val, 'output')}
                  />
                {/if}
              </div>
            {/if}
          </div>
        {:else}
          <details use:setInitialOpen={depth < 1}>
            <summary class:extra={isExtraNode(val)}>
              {key}
              <button
                type="button"
                class="duplicate-btn"
                disabled={readOnly}
                title="Duplicate section"
                onclick={(e) => {
                  e.stopPropagation()
                  editSectionName(path, key, 'duplicate')
                }}>⧉ Copy</button
              >
              {#if canRenameSection(renameRule, key)}
                <button
                  type="button"
                  class="rename-btn"
                  disabled={readOnly}
                  aria-label={`Rename section ${key}`}
                  onclick={(event) => {
                    event.stopPropagation()
                    editSectionName(path, key, 'rename')
                  }}>Rename</button
                >
              {/if}
              {#if isExtraNode(val) || canAdd}
                <button
                  type="button"
                  class="delete-btn"
                  disabled={readOnly}
                  title="Delete section"
                  onclick={(e) => {
                    e.stopPropagation()
                    deleteExtraNode(path, key)
                  }}>× Delete</button
                >
              {/if}
            </summary>
            <div class="section-content">
              {@render renderTree(val as ParameterTree, depth + 1, [
                ...path,
                key,
              ])}
            </div>
          </details>
        {/if}
      {/each}
      {#if canAdd}
        <div class="section-add-actions">
          <Button
            size="small"
            onclick={() => editSectionName(path, '', 'add-parameter')}
            >Add parameter</Button
          >
          <Button
            size="small"
            onclick={() => editSectionName(path, '', 'add-section')}
            >Add section</Button
          >
        </div>
      {/if}
    {/snippet}

    {@render renderTree(parameters, 0, [])}
  </div>
</div>

<Modal id={selectionModalId} size="sm">
  <h2>Configure selection input</h2>
  <SelectionFields selection={selectionInput} />
  {#if selectionError}<p role="alert">{selectionError}</p>{/if}
  <div class="section-actions">
    <Button onclick={() => getModal(selectionModalId)?.close()}>Cancel</Button>
    <Button variant="action" onclick={applySelectionInput}
      >Apply selection</Button
    >
  </div>
</Modal>

<Modal id={sectionModalId} size="sm">
  <form class="section-modal" onsubmit={confirmSectionName}>
    <h2>{sectionForm.title}</h2>
    <label class="section-field">
      <span>{sectionForm.label}</span>
      <input
        type="text"
        class="section-input"
        bind:value={sectionName}
        oninput={() => (sectionError = '')}
        aria-invalid={sectionError !== ''}
        aria-describedby={sectionError ? sectionErrorId : undefined}
      />
    </label>
    {#if sectionError}<p id={sectionErrorId} role="alert">
        {sectionError}
      </p>{/if}
    <div class="section-actions">
      <Button onclick={() => getModal(sectionModalId)?.close()}>Cancel</Button>
      <Button type="submit" variant="action">
        {sectionForm.submit}
      </Button>
    </div>
  </form>
</Modal>

<style>
  .parameters-view {
    width: 100%;
    height: 100%;
    background-color: var(--background-color);
    overflow-y: auto;
    color: var(--ternary-color);
  }

  .tree {
    padding: 7rem 2rem 2rem 1rem;
  }

  details {
    margin: 0.25rem 0;
  }

  summary {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    cursor: pointer;
    font-weight: 600;
    padding: 0.4rem 0.25rem;
    border-radius: 3px;
    user-select: none;
    list-style: none;
  }

  /* Chrome/Safari render their own disclosure triangle on <summary> by default.
     list-style:none (above) removes it in Firefox; this removes it in WebKit. */
  summary::-webkit-details-marker {
    display: none;
  }

  /* ::before inserts a virtual first child with no HTML node.
     Because summary is a flex container, it becomes the leftmost flex item. */
  summary::before {
    content: '▸';
    flex: 0 0 auto;
    width: 1rem;
    text-align: center;
  }

  /* details[open] matches when the browser has set the open attribute.
     The > child combinator ensures we only target the direct summary, not nested ones. */
  details[open] > summary::before {
    content: '▾';
  }

  summary:hover {
    background: var(--background-color-secondary);
  }

  .duplicate-btn {
    margin-left: auto;
    opacity: 0;
  }

  .duplicate-btn,
  .rename-btn,
  .delete-btn {
    border: 1px solid transparent;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font-size: 0.9rem;
    padding: 0.3rem 0.4rem;
    border-radius: 4px;
    flex: 0 0 auto;
  }

  summary:hover .duplicate-btn,
  summary:focus-within .duplicate-btn,
  summary:hover .delete-btn,
  summary:focus-within .delete-btn,
  .param-leaf:hover .delete-btn,
  .param-leaf:focus-within .delete-btn {
    opacity: 1;
  }

  .duplicate-btn:hover,
  .rename-btn:hover,
  .delete-btn:hover {
    border-color: var(--ternary-color);
  }

  .delete-btn {
    opacity: 0;
  }

  .section-content {
    padding-left: 1rem;
    border-left: 1px solid var(--xy-edge-stroke, #333);
    margin-left: 0.5rem;
  }

  summary.extra,
  .param-toggle.extra,
  .param-name.extra,
  .param-doc.extra {
    color: var(--link-color);
  }

  @media (min-width: 900px) {
    /* only apply when viewport is ≥ 900px */
    .section-content {
      display: grid;
      grid-template-columns: 1fr 1fr; /* two equal-width columns */
      column-gap: 2.5rem;
    }

    /* :global() needed because <details> rendered inside a snippet */
    .section-content :global(details) {
      grid-column: 1 / -1; /* span both columns so a section never splits across them */
    }
  }

  .param-leaf {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.25rem;
  }

  .param-leaf > label,
  .param-toggle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex: 1;
    min-width: 0;
  }

  .param-toggle :global(.toggle) {
    flex: 1;
    min-width: 0;
    justify-content: space-between;
    font-size: 0.85rem;
  }

  .param-toggle :global(.toggle-label) {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  /* Two fixed-width columns at the right edge of the row; the header uses the
     same box, so its labels sit over the switches. */
  .exposure-switches {
    display: grid;
    grid-template-columns: repeat(2, 3rem);
    justify-items: center;
    align-items: center;
    flex: 0 0 auto;
    font-size: 0.7rem;
  }

  .exposure-header {
    display: flex;
    justify-content: flex-end;
    padding: 0.25rem 0.25rem 0;
    opacity: 0.7;
  }

  /* One column below 900px, so only the first header is needed there. */
  .exposure-header.second-column {
    display: none;
  }

  .exposure-header.placeholder {
    visibility: hidden;
  }

  .exposed-note {
    flex: 0 0 auto;
    font-size: 0.7rem;
    font-style: italic;
    opacity: 0.7;
    white-space: nowrap;
  }

  @media (min-width: 900px) {
    .exposure-header.second-column {
      display: flex;
    }
  }

  .param-leaf input:disabled,
  .param-leaf select:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .param-name {
    flex: 1 1 50%;
    font-size: 0.85rem;
  }

  .param-leaf input[type='text'],
  .param-leaf input[type='number'],
  .param-leaf select {
    flex: 1 1 50%;
    padding: 0.25rem 0.4rem;
    background: var(--primary-color);
    color: var(--ternary-color);
    border: 1px solid var(--xy-edge-stroke, #555);
    border-radius: 3px;
    font-size: 0.85rem;
    min-width: 0;
  }

  .param-leaf input[type='checkbox'] {
    width: 1rem;
    height: 1rem;
    margin-left: auto;
  }

  .param-doc {
    flex: 0 0 auto;
    width: 1.2rem;
    height: 1.2rem;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: var(--primary-color);
    border: 1px solid var(--xy-edge-stroke, #555);
    font-size: 0.7rem;
    /* cursor: help; */
  }

  .section-modal {
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .section-add-actions {
    grid-column: 1 / -1;
    display: flex;
    gap: 0.4rem;
  }

  .section-modal h2 {
    margin: 0;
    text-align: center;
  }

  .section-modal p {
    margin: 0;
  }

  .section-field {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    font-weight: 600;
  }

  .section-input {
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--ternary-color);
    border-radius: 8px;
    background: var(--secondary-color);
    font: inherit;
  }

  .section-actions {
    display: flex;
    justify-content: center;
    gap: 1rem;
  }
</style>
