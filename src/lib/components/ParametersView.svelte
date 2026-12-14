<script lang="ts">
  import SelectionFields from './SelectionFields.svelte'
  import TrashIcon from './icons/TrashIcon.svelte'
  import PlusIcon from './icons/PlusIcon.svelte'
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
    /** Offer typed additions throughout a settings draft. */
    typedAdditions?: boolean
    /** Paths of registry sections that accept new entries. */
    openSections?: string[][]
    /** Frontend-only parameter port exposure state. */
    exposures?: ParameterExposure[]
    primitiveValue?: {
      type: ParameterPortType
      connected: boolean
      value?: string | number | boolean
    }
    /** Title of the card holding the fields outside any section; none when omitted. */
    rootHeading?: string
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
    typedAdditions = false,
    openSections = [],
    exposures = [],
    primitiveValue,
    rootHeading,
    onExposureChange,
  }: Props = $props()

  const hasRootLeaves = $derived(
    Object.entries(parameters).some(
      ([key, node]) => key !== '__extra' && isParameterLeaf(node)
    )
  )

  const setParameters = (next: ParameterTree) => onChange(next)

  const hasLeaf = (tree: ParameterTree): boolean =>
    Object.entries(tree).some(
      ([key, node]) =>
        key !== '__extra' &&
        (isParameterLeaf(node) || (isParameterTree(node) && hasLeaf(node)))
    )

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
  const settingTypes = {
    bool: { label: 'Bool', kind: 'boolean', pattern: '[Bool]', value: 'false' },
    integer: {
      label: 'Integer',
      kind: 'integer',
      pattern: '[Integer]',
      value: '0',
    },
    double: {
      label: 'Double',
      kind: 'number',
      pattern: '[Double]',
      value: '0',
    },
    text: { label: 'Text', kind: 'text', pattern: '[Anything]', value: '' },
    multiline: {
      label: 'Multiline text',
      kind: 'multiline',
      pattern: '[Anything]',
      value: '',
    },
    file: {
      label: 'File name',
      kind: 'text',
      pattern: '[FileName]',
      value: '',
    },
    directory: {
      label: 'Directory name',
      kind: 'text',
      pattern: '[DirectoryName]',
      value: '',
    },
    selection: { label: 'Selection' },
  } as const
  type SettingType = keyof typeof settingTypes
  let settingType = $state<SettingType>('text')
  let settingSelection = $state<SelectionValue>({ choices: [''], value: '' })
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
  // Only trees with an open section can offer "Make dropdown"; elsewhere the column would stay empty.
  const dropdownColumn = $derived(
    !!onExposureChange && !readOnly && openSections.length > 0
  )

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

  function chooseSettingType(path: string[], select: HTMLSelectElement) {
    const type = select.value
    select.value = ''
    if (type === 'section') {
      editSectionName(path, '', 'add-section')
    } else if (Object.hasOwn(settingTypes, type)) {
      settingType = type as SettingType
      settingSelection = { choices: [''], value: '' }
      editSectionName(path, '', 'add-parameter')
    }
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
    if (!parent || readOnly || (!typedAdditions && !isOpenSection(sectionPath)))
      throw new Error('Entries cannot be added here.')
    if (!name) throw new Error('Enter a name.')
    if (name === '__extra' || name in parent)
      throw new Error(`The name “${name}” is unavailable.`)
    if (section) {
      const rule = sectionRenameRuleAt(sectionRenames, sectionPath)
      if (rule?.fixed_keys?.includes(name))
        throw new Error(`The name “${name}” is unavailable.`)
      if (rule?.key_pattern && !new RegExp(rule.key_pattern).test(name))
        throw new Error(`The section name must match ${rule.key_pattern}.`)
      parent[name] = typedAdditions ? { __extra: true } : {}
    } else if (typedAdditions) {
      parent[name] = createSetting()
    } else {
      parent[name] = {
        value: '',
        default_value: '',
        documentation: '',
        pattern: '[Anything]',
        pattern_description: '[Anything]',
      }
    }
    setParameters(next)
  }

  function createSetting(): ParameterLeaf {
    if (settingType === 'selection') {
      validateSelection(settingSelection)
      const { choices, value } = settingSelection
      return {
        value,
        default_value: value,
        documentation: '',
        editor: { kind: 'selection', choices: [...choices] },
        __extra: true,
      }
    }
    const { kind, pattern, value } = settingTypes[settingType]
    return {
      value,
      default_value: value,
      documentation: '',
      editor: { kind },
      pattern,
      pattern_description: pattern,
      __extra: true,
    }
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
    {#snippet exposureHeader()}
      <div class="exposure-header" aria-hidden="true">
        <span class="row-columns with-exposure">
          <span>Input</span>
          <span>{primitiveValue ? '' : 'Output'}</span>
          <span></span>
        </span>
      </div>
    {/snippet}

    {#snippet renderEntries(
      tree: ParameterTree,
      depth: number,
      path: string[],
      only: 'all' | 'leaves' | 'sections'
    )}
      {@const renameRule = sectionRenameRuleAt(sectionRenames, path)}
      {@const canAdd = !readOnly && isOpenSection(path)}
      <!-- Leaves before sections, as deal.II writes parameter files: a section's
           own settings come first, then its subsections. -->
      {@const entries = Object.entries(tree)
        .filter(
          ([key, node]) =>
            key !== '__extra' &&
            (only === 'all' || (only === 'leaves') === isParameterLeaf(node))
        )
        .sort(
          ([, a], [, b]) =>
            Number(!isParameterLeaf(a)) - Number(!isParameterLeaf(b))
        )}
      {@const firstLeaf = entries.find(([, node]) =>
        isParameterLeaf(node)
      )?.[0]}
      <!-- One header per top-level section, covering its nested sections too:
           the columns sit at the same right edge at every depth. -->
      {#if onExposureChange && depth === 1 && hasLeaf(tree)}
        {@render exposureHeader()}
      {/if}
      {#if typedAdditions && !readOnly}
        <div class="section-add-actions">
          <select
            class="add-setting"
            aria-label={path.length
              ? `Add setting to ${path.join(' / ')}`
              : 'Add setting at top level'}
            title="Add setting"
            onchange={(event) => chooseSettingType(path, event.currentTarget)}
          >
            <option value="" disabled selected>+</option>
            <option value="section">Section</option>
            {#each Object.entries(settingTypes) as [type, { label }] (type)}
              <option value={type}>{label}</option>
            {/each}
          </select>
        </div>
      {/if}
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
          {#if onExposureChange && depth === 0 && key === firstLeaf}
            {@render exposureHeader()}
          {/if}
          {@const connectedPrimitive =
            primitiveInput && primitiveValue?.connected}
          {@const toggle = inputType === 'bool' && !connectedPrimitive}
          {@const fieldId = `${editorId}-field-${encodeURIComponent(JSON.stringify([...path, key]))}`}
          <div class="param-leaf">
            {#if val.documentation}
              <span
                class="param-doc"
                class:extra={val.__extra}
                title={val.documentation}>i</span
              >
            {:else}
              <span class="param-doc-space"></span>
            {/if}
            <!-- The switch names itself through ariaLabel; other fields take
                 their accessible name from this label. -->
            <svelte:element
              this={toggle ? 'span' : 'label'}
              for={toggle ? undefined : fieldId}
              class="param-name"
              class:extra={val.__extra}
              title={val.documentation || undefined}>{key}</svelte:element
            >
            {#if dropdownColumn}
              <span class="dropdown-cell">
                {#if canAdd && !isSelectionParameter(val)}
                  <button
                    type="button"
                    class="row-btn"
                    aria-label={`Make a dropdown for ${key}`}
                    title="Offer a fixed list of values, chosen on the canvas"
                    onclick={() => editSelectionInput([...path, key], val)}
                    >Make dropdown</button
                  >
                {/if}
              </span>
            {/if}
            <span class="param-value">
              {#if connectedPrimitive}
                <input
                  id={fieldId}
                  type="text"
                  value={primitiveValue?.value ?? ''}
                  disabled
                />
              {:else if toggle}
                <ToggleSwitch
                  ariaLabel={key}
                  title={val.documentation || undefined}
                  size="small"
                  checked={val.value === 'true'}
                  disabled={inputLocked}
                  onchange={(event) => updateBoolean(val, event)}
                />
              {:else if inputType === 'selection'}
                {@const options =
                  exposure?.choices ?? parameterSelectionOptions(tree, val)}
                <select
                  id={fieldId}
                  value={val.value}
                  disabled={inputLocked}
                  onchange={(e) => {
                    val.value = (e.target as HTMLSelectElement).value
                    markEdited()
                  }}
                >
                  {#if val.selection_options && !options.includes(val.value)}
                    <option value={val.value} disabled>Choose an option</option>
                  {/if}
                  {#each options as opt (opt)}
                    <option value={opt}>{opt}</option>
                  {/each}
                </select>
              {:else if inputType === 'number'}
                <input
                  id={fieldId}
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
                  id={fieldId}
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
            </span>
            <!-- Every row has the same cells, empty when not offered, so the
                 switches and the delete button line up with the header. -->
            <span class="row-columns" class:with-exposure={!!onExposureChange}>
              {#if onExposureChange}
                {#if !primitiveValue || primitiveInput}
                  <ToggleSwitch
                    size="small"
                    ariaLabel={`Expose ${key} as input`}
                    title={`Expose ${key} as a graph input`}
                    checked={exposure?.input ?? false}
                    onchange={(event) =>
                      toggleExposure(event, [...path, key], val, 'input')}
                  />
                {:else}
                  <span></span>
                {/if}
                {#if !primitiveValue}
                  <ToggleSwitch
                    size="small"
                    ariaLabel={`Expose ${key} as output`}
                    title={`Expose ${key} as a graph output`}
                    checked={exposure?.output ?? false}
                    onchange={(event) =>
                      toggleExposure(event, [...path, key], val, 'output')}
                  />
                {:else}
                  <span></span>
                {/if}
              {/if}
              {#if canAdd || (typedAdditions && !readOnly && isExtraNode(val))}
                <button
                  type="button"
                  class="delete-btn"
                  aria-label={`Delete parameter ${key}`}
                  title="Delete parameter"
                  onclick={() => deleteExtraNode(path, key)}
                  ><TrashIcon width="16px" height="16px" /></button
                >
              {:else}
                <span></span>
              {/if}
            </span>
          </div>
        {:else}
          <details class:card={depth === 0} use:setInitialOpen={depth < 1}>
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
              <span
                class="row-columns"
                class:with-exposure={!!onExposureChange}
              >
                {#if onExposureChange}<span></span><span></span>{/if}
                {#if isExtraNode(val) || canAdd}
                  <button
                    type="button"
                    class="delete-btn"
                    disabled={readOnly}
                    aria-label={`Delete section ${key}`}
                    title="Delete section"
                    onclick={(e) => {
                      e.stopPropagation()
                      deleteExtraNode(path, key)
                    }}><TrashIcon width="16px" height="16px" /></button
                  >
                {:else}
                  <span></span>
                {/if}
              </span>
            </summary>
            <div class="section-content">
              {@render renderEntries(
                val as ParameterTree,
                depth + 1,
                [...path, key],
                'all'
              )}
            </div>
          </details>
        {/if}
      {/each}
      {#if canAdd && only !== 'leaves'}
        <div class="section-add-actions">
          <Button
            size="small"
            ariaLabel="Add parameter"
            onclick={() => editSectionName(path, '', 'add-parameter')}
            ><span class="icon-label"
              ><PlusIcon width="14px" height="14px" />Parameter</span
            ></Button
          >
          <Button
            size="small"
            ariaLabel="Add section"
            onclick={() => editSectionName(path, '', 'add-section')}
            ><span class="icon-label"
              ><PlusIcon width="14px" height="14px" />Section</span
            ></Button
          >
        </div>
      {/if}
    {/snippet}

    <!-- Top level: one card for the fields outside any section, then one card per section. -->
    {#if hasRootLeaves}
      <div class="card">
        {#if rootHeading}<h3 class="card-heading">{rootHeading}</h3>{/if}
        {@render renderEntries(parameters, 0, [], 'leaves')}
      </div>
    {/if}
    {@render renderEntries(parameters, 0, [], 'sections')}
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
    {#if typedAdditions && sectionAction === 'add-parameter' && settingType === 'selection'}
      <SelectionFields
        selection={settingSelection}
        onEdit={() => (sectionError = '')}
      />
    {/if}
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
  /* The host dialog scrolls; the view itself sizes to its content. */
  .parameters-view {
    width: 100%;
    color: var(--ternary-color);
  }

  details {
    margin: 0.25rem 0;
    /* Lets the height below animate to and from auto, so the dialog grows and shrinks smoothly. */
    interpolate-size: allow-keywords;
  }

  details::details-content {
    height: 0;
    overflow: clip;
    transition:
      height 0.2s ease,
      content-visibility 0.2s allow-discrete;
  }

  details[open]::details-content {
    height: auto;
  }

  @media (prefers-reduced-motion: reduce) {
    details::details-content {
      transition: none;
    }
  }

  /* Top-level blocks: the fields outside any section, then each section. */
  .card {
    margin: 0 0 1rem;
    padding: 0.75rem 1rem;
    border-radius: 8px;
    background: var(--surface-color);
    /* As the jobs table: black, so it shows on the light modal gradient and vanishes in dark mode. */
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
  }

  .card-heading {
    margin: 0.25rem 0.25rem 0.5rem;
    font-size: 1rem;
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
  }

  .duplicate-btn,
  .rename-btn,
  .row-btn,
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

  .duplicate-btn:hover,
  .rename-btn:hover,
  .row-btn:hover,
  .delete-btn:hover {
    border-color: var(--ternary-color);
  }

  .row-btn {
    border-color: var(--border-color);
    font-size: 0.8rem;
    white-space: nowrap;
  }

  .delete-btn {
    display: inline-flex;
    padding: 0.2rem;
  }

  .section-content {
    padding-left: 1rem;
    border-left: 1px solid var(--xy-edge-stroke, #333);
    margin-left: 0.5rem;
  }

  summary.extra,
  .param-name.extra,
  .param-doc.extra {
    color: var(--link-color);
  }

  .param-leaf {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.25rem;
  }

  /* Fixed widths after the name keep every value field at the same x,
     whatever the depth, the name length or the field kind. */
  .dropdown-cell {
    flex: 0 0 7.5rem;
    display: flex;
    justify-content: flex-end;
  }

  .param-value {
    flex: 0 0 24rem;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.15rem;
    min-width: 0;
  }

  /* Fixed-width cells at the right edge of every row and of the header:
     Input, Output and delete, or only delete when nothing can be exposed. */
  .row-columns {
    display: grid;
    grid-template-columns: 2rem;
    justify-items: center;
    align-items: center;
    flex: 0 0 auto;
  }

  .row-columns.with-exposure {
    grid-template-columns: 3.5rem 3.5rem 2rem;
  }

  .exposure-header {
    display: flex;
    justify-content: flex-end;
    padding: 0.25rem 0.25rem 0;
    font-size: 0.8rem;
    opacity: 0.85;
  }

  .exposed-note {
    font-size: 0.7rem;
    font-style: italic;
    opacity: 0.7;
    white-space: nowrap;
  }

  .param-leaf input:disabled,
  .param-leaf select:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .param-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 0.95rem;
  }

  /* Same look as the other dialog fields, such as the File port name. */
  .param-leaf input[type='text'],
  .param-leaf input[type='number'],
  .param-leaf select {
    box-sizing: border-box;
    width: 100%;
    padding: 0.35rem 0.5rem;
    background: var(--background-color);
    color: var(--ternary-color);
    border: 1px solid var(--border-color);
    border-radius: 4px;
    min-width: 0;
  }

  .param-doc-space {
    flex: 0 0 1.2rem;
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
    display: flex;
    gap: 0.4rem;
  }

  .icon-label {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .add-setting {
    appearance: none;
    text-align: center;
    width: 2rem;
    height: 2rem;
    margin: 0.25rem;
    padding: 0;
    border: 1px solid var(--ternary-color);
    border-radius: 6px;
    background: var(--secondary-color);
    color: var(--ternary-color);
    cursor: pointer;
    font: inherit;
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
