<script lang="ts">
  import { tick } from 'svelte'
  import { SvelteMap } from 'svelte/reactivity'
  import SelectionFields from './SelectionFields.svelte'
  import TrashIcon from './icons/TrashIcon.svelte'
  import RefreshIcon from './icons/RefreshIcon.svelte'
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
  import type {
    ConfigurationSchema,
    ParameterLeaf,
    ParameterNode,
    ParameterTree,
  } from '../types/parameterTypes'
  import {
    allowsConfigurationEntry,
    completeConfigurationEntries,
    configurationEntryIssue,
    configurationEntryAlternatives,
    configurationEntryHints,
    configurationEntryRules,
    configurationFieldHelp,
    configurationSchemaHelp,
    configurationSettingType,
    joinConfigurationEntryRules,
    preservesConfiguration,
    type ConfigurationFieldHelp,
    type ConfigurationProblem,
  } from '../parameters/configurationSchema'
  import {
    alignConfigurationEditor,
    configurationEditors,
    createConfigurationLeaf,
    draftConfigurationEntry,
    initialConfigurationSetting,
    requiredConfigurationLeaf,
    settingTypes,
    storedSettingType,
    type SettingChoice,
    type SettingType,
  } from '../parameters/configurationEntryDraft'
  import ConfigurationError from './ConfigurationError.svelte'
  import FieldHelp from './FieldHelp.svelte'
  import type { ParameterExposure } from '../types/nodeTypes'
  import {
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
    parameterExposureForField,
  } from '../parameters/parameterPorts'
  import {
    canRenameSection,
    checkSectionNamePattern,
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
    onEdit: (_path: string[]) => void
    /** Names that can be edited in settings collections declared by the backend. */
    sectionRenames?: ConfigurationSectionRename[]
    /** Offer typed additions throughout a settings draft. */
    typedAdditions?: boolean
    configurationSchema?: ConfigurationSchema
    declaredSettingsOnly?: boolean
    /** Show absent schema-declared settings in place, rather than in the add menu. */
    inlineSettings?: boolean
    inherited?: ParameterTree
    onReset?: (_parameters: ParameterTree, _path: string[]) => void
    /** Paths of registry sections that accept new entries. */
    openSections?: string[][]
    /** Frontend-only parameter port exposure state. */
    exposures?: ParameterExposure[]
    /** A primitive's configuration: its root `value` leaf is edited on the canvas port, so it is not drawn. */
    primitive?: boolean
    hiddenRootEntries?: string[]
    /** Title of the card holding the fields outside any section; none when omitted. */
    rootHeading?: string
    /** Optional controls for a visible top-level field. */
    rootFieldAction?: import('svelte').Snippet<[string]>
    /** Failures of the tree, each shown under the entry it concerns. */
    problems?: ConfigurationProblem[]
    /** Paths of empty fields that still need a value, each marked "required". */
    requiredBlanks?: string[][]
    /** Add the entries the schema requires after a section is added or a choice changes. */
    completeRequiredEntries?: boolean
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
    configurationSchema,
    declaredSettingsOnly = false,
    inlineSettings = false,
    inherited,
    onReset,
    openSections = [],
    exposures = [],
    primitive = false,
    hiddenRootEntries = [],
    rootHeading,
    rootFieldAction,
    problems = [],
    requiredBlanks = [],
    completeRequiredEntries = false,
    onExposureChange,
  }: Props = $props()

  let view = $state<HTMLDivElement>()

  // A problem shows on the deepest entry of its path that exists, so a
  // required entry still missing is reported on its section.
  const shownProblems = $derived(
    problems.map(({ path, message }) => {
      let node: unknown = parameters
      let depth = 0
      while (
        depth < path.length &&
        isParameterTree(node) &&
        Object.hasOwn(node, path[depth])
      )
        node = node[path[depth++]]
      return { path: path.slice(0, depth), message }
    })
  )

  const problemsAt = (path: string[]) => [
    ...new Set(
      shownProblems
        .filter(
          (problem) =>
            problem.path.length === path.length &&
            path.every((part, index) => problem.path[index] === part)
        )
        .map(({ message }) => message)
    ),
  ]

  const requiredKeys = $derived(
    new Set(requiredBlanks.map((path) => JSON.stringify(path)))
  )

  /** Problems on a section and on everything inside it. */
  const problemsWithin = (path: string[]) =>
    shownProblems.filter((problem) =>
      path.every((part, index) => problem.path[index] === part)
    ).length

  /**
   * Opens the sections around the first problem on screen, scrolls to it and
   * focuses the field or section it describes.
   */
  export function showFirstProblem() {
    const problem = view?.querySelector<HTMLElement>('.field-problems')
    if (!problem) return
    for (
      let section = problem.closest('details');
      section;
      section = section.parentElement?.closest('details') ?? null
    )
      section.open = true
    problem.scrollIntoView({ block: 'center' })
    view
      ?.querySelector<HTMLElement>(
        `[aria-describedby="${CSS.escape(problem.id)}"]`
      )
      ?.focus({ preventScroll: true })
  }

  const isHiddenEntry = (path: string[], key: string) =>
    path.length === 0 &&
    ((primitive && key === 'value') || hiddenRootEntries.includes(key))

  const hasRootLeaves = $derived(
    Object.entries(parameters).some(
      ([key, node]) =>
        key !== '__extra' && !isHiddenEntry([], key) && isParameterLeaf(node)
    )
  )

  const setParameters = (next: ParameterTree) => onChange(next)
  const entryId = (path: string[]) =>
    `${editorId}-entry-${encodeURIComponent(JSON.stringify(path))}`
  const rootOptionalGroups = $derived(optionalSettingGroups(parameters, []))

  const hasLeaf = (tree: ParameterTree): boolean =>
    Object.entries(tree).some(
      ([key, node]) =>
        key !== '__extra' &&
        (isParameterLeaf(node) || (isParameterTree(node) && hasLeaf(node)))
    )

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

    const updated = parameterExposureForField(parameters, path, leaf, current)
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
  const genericChoices: SettingChoice[] = [
    { type: 'section', label: 'Section' },
    ...Object.entries(settingTypes).map(([type, { label }]) => ({
      type: type as SettingType,
      label,
    })),
  ]
  let settingChoice = $state.raw<SettingChoice>()
  let settingType = $state<SettingType>('text')
  let settingValue = $state('')
  let settingSelection = $state<SelectionValue>({ choices: [''], value: '' })
  const settingKeyChoices = $derived(
    initialSetting(settingChoice?.schema, settingType).keyChoices
  )
  let sectionAction = $state<keyof typeof sectionActions>('duplicate')
  const sectionForm = $derived(sectionActions[sectionAction])
  let sectionName = $state('')
  let sectionError = $state.raw<Error>()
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
        ...current,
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
    sectionError = undefined
    getModal(sectionModalId)?.open()
  }

  function initialSetting(
    schema: ConfigurationSchema | undefined,
    type: SettingType
  ) {
    return initialConfigurationSetting(
      configurationSchema,
      parameters,
      schema,
      type
    )
  }

  function fieldHelp(path: string[], key: string): ConfigurationFieldHelp {
    return configurationSchema === undefined
      ? {}
      : configurationFieldHelp(configurationSchema, path, key, parameters)
  }

  // Named fields may have a UI label. Dynamic entries keep their user-chosen key.
  function settingLabel(path: string[], key: string, title?: string) {
    if (!inlineSettings || !title || configurationSchema === undefined)
      return key
    return configurationEntryRules(configurationSchema, path).some(
      (rule) => rule.name === key
    )
      ? title
      : key
  }

  const editors = $derived(
    configurationEditors(configurationSchema, parameters)
  )
  const conflicts = $derived(
    completeRequiredEntries
      ? [...editors.values()].filter((editor) => editor.conflict)
      : []
  )

  function alignEditor(editor: (typeof conflicts)[number]) {
    if (configurationSchema === undefined || readOnly) return
    const next = $state.snapshot(parameters) as ParameterTree
    alignConfigurationEditor(configurationSchema, next, editor)
    if (!preservesConfiguration(configurationSchema, parameters, next)) {
      toastState.add({
        message: `The schema does not allow this type change for ${editor.path.join(' / ')}.`,
        type: 'error',
      })
      return
    }
    setParameters(next)
  }

  function schemaReadOnlyFields(path: string[]) {
    const root = configurationSchema
    return new Set(
      root === undefined
        ? []
        : configurationEntryRules(root, path)
            .filter(
              ({ name, schema }) =>
                name &&
                configurationEntryHints(root, schema).hint.readOnly === true
            )
            .map(({ name }) => name)
    )
  }

  function createLeaf(
    type: SettingType,
    value: string,
    choices: string[],
    schema?: ConfigurationSchema
  ) {
    return createConfigurationLeaf(
      configurationSchema,
      parameters,
      type,
      value,
      choices,
      schema
    )
  }

  /** Records a choice; in a settings draft, also adds the entries it now requires. */
  function markChosen(sectionPath: string[], key: string) {
    if (completeRequiredEntries && configurationSchema !== undefined) {
      const next = $state.snapshot(parameters) as ParameterTree
      if (
        completeConfigurationEntries(
          configurationSchema,
          next,
          sectionPath,
          (schema) =>
            requiredConfigurationLeaf(configurationSchema, parameters, schema)
        ).length
      ) {
        setParameters(next)
        return
      }
    }
    onEdit([...sectionPath, key])
  }

  function draftEntry(choice: SettingChoice) {
    return draftConfigurationEntry(
      configurationSchema,
      parameters,
      choice,
      typedAdditions
    )
  }

  function probeName(tree: ParameterTree, choice: SettingChoice) {
    if (choice.name) return choice.name
    const pattern = choice.pattern && new RegExp(choice.pattern, 'u')
    const literal = choice.pattern?.match(/^\^([A-Za-z0-9_-]+)\$$/)?.[1]
    if (literal) return literal
    const stem = choice.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')
    const candidates = Array.from(
      { length: Object.keys(tree).length + 1 },
      (_, index) => [String(index), `${stem}_${index}`, `entry_${index}`]
    ).flat()
    return [stem, 'entry', 'x', 'X', ...candidates].find(
      (name) => name && !(name in tree) && (!pattern || pattern.test(name))
    )
  }

  function settingChoices(
    tree: ParameterTree,
    path: string[],
    kind: 'all' | 'named' | 'free' = 'all'
  ): SettingChoice[] {
    if (declaredSettingsOnly && path.length) return []
    const root = configurationSchema
    if (root === undefined) return genericChoices
    const snapshot = $state.snapshot(parameters) as ParameterTree
    const choices: Record<string, SettingChoice> = {}
    for (const rule of joinConfigurationEntryRules(
      configurationEntryRules(root, path)
    )) {
      const { name, pattern } = rule
      if (declaredSettingsOnly && !name) continue
      if (kind === 'named' && !name) continue
      if (kind === 'free' && name) continue
      if (name && (name in tree || isHiddenEntry(path, name))) continue
      if (
        kind === 'named' &&
        configurationEntryHints(root, rule.schema).hint.readOnly === true
      )
        continue
      const { title, description } = configurationSchemaHelp(root, rule.schema)
      // A native option holds one line: the description's first sentence.
      const summary = description?.split(/(?<=\.)\s/)[0] ?? title
      for (const schema of configurationEntryAlternatives(root, rule.schema)) {
        const { leaf, hint } = configurationEntryHints(root, schema)
        const preferred =
          configurationSettingType(root, schema) ?? (name ? 'text' : undefined)
        for (const { type, label } of genericChoices) {
          if (
            schema !== true &&
            (leaf
              ? type === 'section' || (preferred && preferred !== type)
              : type !== 'section' ||
                (hint.type !== undefined && hint.type !== 'object'))
          )
            continue
          const choice = {
            type,
            label: name
              ? `${name} (${label})${summary ? ` — ${summary}` : ''}`
              : (title ?? label),
            name,
            pattern,
            schema,
          }
          if (
            kind === 'named' &&
            type === 'section' &&
            name &&
            sectionRenameRuleAt(sectionRenames, path)?.fixed_keys?.includes(
              name
            )
          )
            continue
          const key = probeName(tree, choice)
          if (key !== undefined) {
            if (key in tree) continue
            const candidate = draftEntry(choice)
            const { __extra: _extra, ...unmarked } = candidate
            if (
              !allowsConfigurationEntry(
                root,
                snapshot,
                path,
                key,
                candidate,
                true
              ) &&
              !(
                _extra &&
                allowsConfigurationEntry(
                  root,
                  snapshot,
                  path,
                  key,
                  unmarked,
                  true
                )
              )
            )
              continue
          }
          const optionId = JSON.stringify([name, pattern, type])
          if (!Object.hasOwn(choices, optionId)) choices[optionId] = choice
        }
      }
    }
    return Object.values(choices)
  }

  function optionalSettingGroups(tree: ParameterTree, path: string[]) {
    const root = configurationSchema
    if (!inlineSettings || readOnly || root === undefined) return []
    type OptionalSetting = {
      name: string
      label: string
      description?: string
      choices: SettingChoice[]
    }
    const byName = new SvelteMap<string, OptionalSetting>()
    const groups: [string, OptionalSetting[]][] = []
    const ungrouped: OptionalSetting[] = []
    for (const choice of settingChoices(tree, path, 'named')) {
      if (choice.schema === undefined || !choice.name) continue
      const existing = byName.get(choice.name)
      if (existing) {
        existing.choices.push(choice)
        continue
      }
      const { hint } = configurationEntryHints(root, choice.schema)
      const annotation = hint['x-coral-group']
      const group = typeof annotation === 'string' ? annotation.trim() : ''
      const { title, description } = configurationSchemaHelp(
        root,
        choice.schema
      )
      const item = {
        name: choice.name,
        label: title ?? choice.name,
        description: description ?? title,
        choices: [choice],
      }
      byName.set(choice.name, item)
      const entries = group
        ? groups.find(([label]) => label === group)?.[1]
        : ungrouped
      if (entries) entries.push(item)
      else groups.push([group, [item]])
    }
    // Keep group order by first occurrence and list the unannotated entries last.
    if (ungrouped.length) groups.push(['', ungrouped])
    return groups
  }

  function hasAddMenu(path: string[]) {
    return (
      !inlineSettings ||
      configurationSchema === undefined ||
      configurationEntryRules(configurationSchema, path).some(
        ({ name }) => !name
      )
    )
  }

  async function addOptionalSetting(path: string[], choice: SettingChoice) {
    if (readOnly || !choice.name) return
    const next = $state.snapshot(parameters) as ParameterTree
    const entry = draftEntry(choice)
    try {
      insertEntry(
        next,
        path,
        choice.name,
        entry,
        choice.type === 'section',
        choice,
        true
      )
      await tick()
      const rendered = view?.querySelector<HTMLElement>(
        `#${CSS.escape(entryId([...path, choice.name]))}`
      )
      if (rendered?.matches('summary')) rendered.focus()
      else
        rendered
          ?.querySelector<HTMLElement>(
            '.param-value input, .param-value select, .param-value textarea'
          )
          ?.focus()
    } catch (error) {
      toastState.add({
        message: error instanceof Error ? error.message : String(error),
        type: 'error',
      })
    }
  }

  function chooseSettingType(
    path: string[],
    choices: SettingChoice[],
    select: HTMLSelectElement
  ) {
    const choice = choices[select.selectedIndex - 1]
    select.value = ''
    if (!choice) return
    settingChoice = choice
    if (choice.type === 'section') {
      editSectionName(path, '', 'add-section')
    } else {
      settingType = choice.type
      const { value, choices } = initialSetting(choice.schema, choice.type)
      settingValue = value
      settingSelection = { choices: choices.length ? choices : [''], value }
      editSectionName(path, '', 'add-parameter')
    }
    if (choice.name) sectionName = choice.name
  }

  function confirmSectionName(event: SubmitEvent) {
    event.preventDefault()
    const nextParameters = $state.snapshot(parameters) as ParameterTree
    const newName = sectionName.trim()
    try {
      if (sectionAction === 'rename') {
        const rule = sectionRenameRuleAt(sectionRenames, sectionPath)
        if (!rule) throw new Error('This section cannot be renamed.')
        const renamed = renameParameterSection(
          nextParameters,
          rule,
          sectionKey,
          newName,
          configurationSchema
        )
        if (newName !== sectionKey) setParameters(renamed)
      } else if (sectionAction === 'duplicate') {
        duplicateSection(nextParameters, newName)
      } else {
        addEntry(nextParameters, newName, sectionAction === 'add-section')
      }
      getModal(sectionModalId)?.close()
    } catch (error) {
      sectionError = error instanceof Error ? error : new Error(String(error))
    }
  }

  function addEntry(next: ParameterTree, name: string, section: boolean) {
    let entry: ParameterNode
    if (section) {
      entry = draftEntry(settingChoice ?? { type: 'section', label: 'Section' })
    } else if (typedAdditions || configurationSchema !== undefined) {
      entry = createSetting()
    } else {
      entry = {
        value: '',
        default_value: '',
        documentation: '',
        pattern: '[Anything]',
        pattern_description: '[Anything]',
      }
    }
    insertEntry(next, sectionPath, name, entry, section, settingChoice, section)
  }

  function insertEntry(
    next: ParameterTree,
    path: string[],
    name: string,
    entry: ParameterNode,
    section: boolean,
    choice: SettingChoice | undefined,
    draft: boolean
  ) {
    const parent = parameterTreeAtPath(next, path)
    if (
      !parent ||
      readOnly ||
      (!typedAdditions &&
        configurationSchema === undefined &&
        !isOpenSection(path))
    )
      throw new Error('Entries cannot be added here.')
    if (!name) throw new Error('Enter a name.')
    const rule = sectionRenameRuleAt(sectionRenames, path)
    if (
      name === '__extra' ||
      name in parent ||
      (section && rule?.fixed_keys?.includes(name))
    )
      throw new Error(`The name “${name}” is unavailable.`)
    if (configurationSchema !== undefined) {
      if (choice?.name && choice.name !== name)
        throw new Error(`Enter “${choice.name}” for the field name.`)
      if (choice?.pattern && !new RegExp(choice.pattern, 'u').test(name))
        throw new Error(`The field name must match ${choice.pattern}.`)
      if (
        !allowsConfigurationEntry(
          configurationSchema,
          next,
          path,
          name,
          entry,
          draft
        )
      ) {
        delete entry.__extra
        const issue = configurationEntryIssue(
          configurationSchema,
          next,
          path,
          name,
          entry,
          draft,
          choice?.schema
        )
        if (issue) throw issue
      }
    }
    if (section) checkSectionNamePattern(rule, name)
    parent[name] = entry
    if (section && completeRequiredEntries && configurationSchema !== undefined)
      completeConfigurationEntries(
        configurationSchema,
        next,
        [...path, name],
        (schema) =>
          requiredConfigurationLeaf(configurationSchema, parameters, schema)
      )
    setParameters(next)
  }

  function createSetting(): ParameterLeaf {
    if (settingType === 'selection') {
      validateSelection(settingSelection)
      return createLeaf(
        settingType,
        settingSelection.value,
        settingSelection.choices,
        settingChoice?.schema
      )
    }
    return createLeaf(
      settingType,
      configurationSchema === undefined
        ? settingTypes[settingType].value
        : settingValue,
      [],
      settingChoice?.schema
    )
  }

  function duplicateSection(nextParameters: ParameterTree, newName: string) {
    const parentTree = parameterTreeAtPath(nextParameters, sectionPath)
    const sourceNode = parentTree?.[sectionKey]
    if (!parentTree || !isParameterTree(sourceNode))
      throw new Error(`Section “${sectionKey}” could not be duplicated.`)
    if (!newName) throw new Error('Enter a section name.')
    if (newName in parentTree)
      throw new Error(`A section named “${newName}” already exists.`)
    const copy =
      configurationSchema === undefined
        ? markAsExtra(sourceNode)
        : structuredClone(sourceNode)
    if (configurationSchema !== undefined) {
      const issue = configurationEntryIssue(
        configurationSchema,
        nextParameters,
        sectionPath,
        newName,
        copy
      )
      if (issue) throw issue
    }
    checkSectionNamePattern(
      sectionRenameRuleAt(sectionRenames, sectionPath),
      newName
    )
    parentTree[newName] = copy
    setParameters(nextParameters)
    toastState.add({
      message: `Section ${sectionKey} duplicated as ${newName}`,
      type: 'success',
    })
  }

  function removalCandidate(path: string[], key: string) {
    const next = $state.snapshot(parameters) as ParameterTree
    const parent = parameterTreeAtPath(next, path)
    if (!parent || !Object.hasOwn(parent, key)) return
    delete parent[key]
    return next
  }

  function canDeleteEntry(
    path: string[],
    key: string,
    entry: ParameterNode | boolean | undefined,
    openSection: boolean
  ): boolean {
    if (readOnly || typeof entry !== 'object') return false
    if (inheritedEntry(path, key) !== undefined) return false
    const section = isParameterTree(entry)
    if (
      section &&
      sectionRenameRuleAt(sectionRenames, path)?.fixed_keys?.includes(key)
    )
      return false
    if (configurationSchema === undefined)
      return typedAdditions || openSection || (section && isExtraNode(entry))
    const next = removalCandidate(path, key)
    return (
      next !== undefined &&
      preservesConfiguration(configurationSchema, parameters, next)
    )
  }

  function inheritedEntry(path: string[], key: string) {
    return inherited && parameterTreeAtPath(inherited, path)?.[key]
  }

  function resetEntry(path: string[], key: string) {
    if (readOnly || !onReset) return
    const root = $state.snapshot(inherited)
    const defaults = root && parameterTreeAtPath(root, path)?.[key]
    if (typeof defaults !== 'object') return
    const next = $state.snapshot(parameters) as ParameterTree
    const parent = parameterTreeAtPath(next, path)
    if (!parent) return
    parent[key] = defaults
    const entryPath = [...path, key]
    const wouldRemoveExposure = exposures.some(
      ({ path }) =>
        isWithin(path, entryPath) &&
        !isParameterLeaf(
          parameterTreeAtPath(next, path.slice(0, -1))?.[path[path.length - 1]]
        )
    )
    if (
      wouldRemoveExposure ||
      (configurationSchema !== undefined &&
        !preservesConfiguration(configurationSchema, parameters, next))
    ) {
      toastState.add({
        message: `Cannot reset ${key} with the current configuration and exposed ports.`,
        type: 'error',
      })
      return
    }
    onReset(next, entryPath)
  }

  async function deleteEntry(path: string[], key: string) {
    if (
      !(await confirmAction({
        message: `Delete "${key}"?`,
        confirmText: 'Delete',
        confirmVariant: 'delete',
      }))
    ) {
      return
    }
    const entry = parameterTreeAtPath(parameters, path)?.[key]
    if (!entry || !canDeleteEntry(path, key, entry, isOpenSection(path))) return
    const next = removalCandidate(path, key)
    if (!next) return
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
    // only this final assignment triggers Svelte reactivity.
    setParameters(next)
    toastState.add({ message: `${key} removed`, type: 'success' })
  }

  function updateBoolean(
    leaf: ParameterLeaf,
    event: Event,
    path: string[],
    key: string
  ) {
    leaf.value = (event.target as HTMLInputElement).checked ? 'true' : 'false'
    markChosen(path, key)
  }
</script>

<div class="parameters-view" bind:this={view}>
  {#each conflicts as editor (JSON.stringify(editor.path))}
    <p role="status" class="type-warning">
      <strong>{editor.path.join(' / ')}</strong> declares {settingTypes[
        editor.conflict!
      ].label}. The schema specifies {settingTypes[editor.type].label}.
      <button
        type="button"
        class="row-btn"
        disabled={readOnly ||
          schemaReadOnlyFields(editor.path.slice(0, -1)).has(
            editor.path.at(-1)!
          )}
        onclick={() => alignEditor(editor)}>Update type in draft</button
      >
    </p>
  {/each}
  <div class="tree">
    {#snippet exposureHeader()}
      <div class="exposure-header" aria-hidden="true">
        <span class="row-columns with-exposure">
          <span>Input</span>
          <span>Output</span>
          <span></span>
        </span>
      </div>
    {/snippet}

    {#snippet addSetting(tree: ParameterTree, path: string[])}
      {#if (typedAdditions || configurationSchema !== undefined) && !readOnly && hasAddMenu(path)}
        {@const choices = settingChoices(
          tree,
          path,
          inlineSettings ? 'free' : 'all'
        )}
        <select
          class="add-setting"
          disabled={!choices.length}
          aria-label={path.length
            ? `Add setting to ${path.join(' / ')}`
            : 'Add setting at top level'}
          title={choices.length
            ? 'Add setting'
            : 'No compatible settings to add'}
          onclick={(event) => event.stopPropagation()}
          onchange={(event) =>
            chooseSettingType(path, choices, event.currentTarget)}
        >
          <option value="" disabled selected>+</option>
          {#each choices as choice (choice)}
            <option
              value={choice.name
                ? `${choice.name}:${choice.type}`
                : choice.type}>{choice.label}</option
            >
          {/each}
        </select>
      {/if}
    {/snippet}

    {#snippet optionalSettings(
      groups: ReturnType<typeof optionalSettingGroups>,
      path: string[]
    )}
      {#each groups as [group, entries] (group)}
        <div
          class="optional-settings"
          role="group"
          aria-label={group || 'Optional settings'}
        >
          {#if group}<span class="optional-heading">{group}</span>{/if}
          {#each entries as { name, label, description, choices } (name)}
            {@const descriptionId = description
              ? `${entryId([...path, name])}-description`
              : undefined}
            {#snippet fieldName()}
              <span class="optional-name">{label}</span>
              {#if description}<span id={descriptionId}>{description}</span
                >{/if}
            {/snippet}
            {#if choices.length === 1}
              <button
                type="button"
                class="optional-setting"
                aria-label={`Add ${name}`}
                aria-describedby={descriptionId}
                onclick={() => addOptionalSetting(path, choices[0])}
              >
                <span aria-hidden="true">+</span>
                {@render fieldName()}
              </button>
            {:else}
              <label class="optional-setting">
                {@render fieldName()}
                <select
                  aria-label={`Add ${name} as`}
                  aria-describedby={descriptionId}
                  onchange={(event) => {
                    const select = event.currentTarget
                    const choice = choices[select.selectedIndex - 1]
                    select.value = ''
                    if (choice) addOptionalSetting(path, choice)
                  }}
                >
                  <option value="" disabled selected>Add as…</option>
                  {#each choices as choice (choice.type)}
                    <option value={choice.type}
                      >{choice.type === 'section'
                        ? 'Section'
                        : settingTypes[choice.type].label}</option
                    >
                  {/each}
                </select>
              </label>
            {/if}
          {/each}
        </div>
      {/each}
    {/snippet}

    {#snippet problemList(messages: string[], id: string)}
      <ul class="field-problems" {id}>
        {#each messages as message (message)}<li>{message}</li>{/each}
      </ul>
    {/snippet}

    {#snippet resetSetting(path: string[], key: string)}
      <button
        type="button"
        class="delete-btn"
        aria-label={`Reset ${key} to default`}
        title="Reset to default"
        onclick={(event) => {
          event.stopPropagation()
          resetEntry(path, key)
        }}><RefreshIcon width="16px" height="16px" rotation={0} /></button
      >
    {/snippet}

    {#snippet renderEntries(
      tree: ParameterTree,
      depth: number,
      path: string[],
      only: 'all' | 'leaves' | 'sections'
    )}
      {@const renameRule = sectionRenameRuleAt(sectionRenames, path)}
      {@const schemaReadOnly = schemaReadOnlyFields(path)}
      {@const canAdd =
        !readOnly && configurationSchema === undefined && isOpenSection(path)}
      <!-- Leaves before sections, as deal.II writes parameter files: a section's
           own settings come first, then its subsections. -->
      {@const entries = Object.entries(tree)
        .filter(
          ([key, node]) =>
            key !== '__extra' &&
            !isHiddenEntry(path, key) &&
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
      {#each entries as [key, val] (key)}
        {@const canDelete = canDeleteEntry(path, key, val, canAdd)}
        {@const canReset =
          !readOnly && onReset && inheritedEntry(path, key) !== undefined}
        {#if isParameterLeaf(val)}
          {@const help = fieldHelp(path, key)}
          {@const documentation =
            val.documentation || help.description || help.title}
          {@const exposure = exposureAt([...path, key])}
          {@const inputLocked =
            readOnly || schemaReadOnly.has(key) || Boolean(exposure?.input)}
          {@const declared = editors.get(JSON.stringify([...path, key]))}
          {@const inputType =
            declared?.type ??
            (isSelectionParameter(val) || exposure?.type === 'selection'
              ? 'selection'
              : exposure?.type === 'bool'
                ? 'bool'
                : storedSettingType(val))}
          {#if onExposureChange && depth === 0 && key === firstLeaf}
            {@render exposureHeader()}
          {/if}
          {@const placeholder = help.example
            ? `e.g: ${help.example}`
            : undefined}
          {@const toggle = inputType === 'bool'}
          {@const fieldId = `${editorId}-field-${encodeURIComponent(JSON.stringify([...path, key]))}`}
          {@const rowProblems = problemsAt([...path, key])}
          {@const problemId = rowProblems.length
            ? `${fieldId}-problems`
            : undefined}
          {@const required = requiredKeys.has(JSON.stringify([...path, key]))}
          <div
            class="param-leaf"
            class:invalid={!!problemId}
            id={inlineSettings ? entryId([...path, key]) : undefined}
          >
            {#if documentation || help.form || help.example}
              <FieldHelp
                name={key}
                text={documentation}
                {help}
                extra={val.__extra}
              />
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
              title={documentation}
              >{settingLabel(path, key, help.title)}</svelte:element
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
              {#if toggle}
                <ToggleSwitch
                  ariaLabel={settingLabel(path, key, help.title)}
                  title={documentation}
                  size="small"
                  checked={val.value === 'true'}
                  disabled={inputLocked}
                  onchange={(event) => updateBoolean(val, event, path, key)}
                />
              {:else if inputType === 'selection'}
                {@const declaredOptions = declared?.choices}
                {@const options =
                  exposure?.choices ??
                  declaredOptions ??
                  parameterSelectionOptions(tree, val)}
                <select
                  id={fieldId}
                  aria-invalid={problemId ? true : undefined}
                  aria-describedby={problemId}
                  aria-required={required || undefined}
                  value={val.value}
                  disabled={inputLocked}
                  onchange={(e) => {
                    val.value = (e.target as HTMLSelectElement).value
                    markChosen(path, key)
                  }}
                >
                  {#if (declaredOptions || val.selection_options) && !options.includes(val.value)}
                    <option value={val.value} disabled>Choose an option</option>
                  {/if}
                  {#each options as opt (opt)}
                    <option value={opt}>{opt}</option>
                  {/each}
                </select>
              {:else if inputType === 'integer' || inputType === 'double'}
                <input
                  id={fieldId}
                  aria-invalid={problemId ? true : undefined}
                  aria-describedby={problemId}
                  aria-required={required || undefined}
                  type="number"
                  value={val.value}
                  {placeholder}
                  disabled={inputLocked}
                  min={declared?.conflict ? undefined : val.editor?.minimum}
                  max={declared?.conflict ? undefined : val.editor?.maximum}
                  step={inputType === 'integer' ? '1' : 'any'}
                  oninput={(e) => {
                    val.value = (e.target as HTMLInputElement).value
                    onEdit([...path, key])
                  }}
                />
              {:else if inputType === 'multiline' || /[\r\n]/.test(val.value) || /[\r\n]/.test(val.default_value)}
                <textarea
                  id={fieldId}
                  aria-invalid={problemId ? true : undefined}
                  aria-describedby={problemId}
                  aria-required={required || undefined}
                  rows="5"
                  value={val.value}
                  {placeholder}
                  disabled={inputLocked}
                  oninput={(event) => {
                    val.value = event.currentTarget.value
                    onEdit([...path, key])
                  }}
                ></textarea>
              {:else}
                <input
                  id={fieldId}
                  aria-invalid={problemId ? true : undefined}
                  aria-describedby={problemId}
                  aria-required={required || undefined}
                  type="text"
                  value={val.value}
                  {placeholder}
                  disabled={inputLocked}
                  oninput={(e) => {
                    val.value = (e.target as HTMLInputElement).value
                    onEdit([...path, key])
                  }}
                />
              {/if}
              {#if required}
                <small class="required-note">required</small>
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
                <ToggleSwitch
                  size="small"
                  ariaLabel={`Expose ${key} as input`}
                  title={`Expose ${key} as a graph input`}
                  checked={exposure?.input ?? false}
                  onchange={(event) =>
                    toggleExposure(event, [...path, key], val, 'input')}
                />
                <ToggleSwitch
                  size="small"
                  ariaLabel={`Expose ${key} as output`}
                  title={`Expose ${key} as a graph output`}
                  checked={exposure?.output ?? false}
                  onchange={(event) =>
                    toggleExposure(event, [...path, key], val, 'output')}
                />
              {/if}
              {#if canDelete}
                <button
                  type="button"
                  class="delete-btn"
                  aria-label={`Delete parameter ${key}`}
                  title="Delete parameter"
                  onclick={() => deleteEntry(path, key)}
                  ><TrashIcon width="16px" height="16px" /></button
                >
              {:else if canReset && !inputLocked}
                {@render resetSetting(path, key)}
              {:else}
                <span></span>
              {/if}
            </span>
          </div>
          {#if problemId}
            {@render problemList(rowProblems, problemId)}
          {/if}
          {#if depth === 0 && !readOnly}
            {@render rootFieldAction?.(key)}
          {/if}
        {:else}
          {@const help = fieldHelp(path, key)}
          {@const label = settingLabel(path, key, help.title)}
          {@const sectionPath = [...path, key]}
          {@const ownProblems = problemsAt(sectionPath)}
          {@const problemCount = problemsWithin(sectionPath)}
          {@const problemId = ownProblems.length
            ? `${editorId}-section-${encodeURIComponent(JSON.stringify(sectionPath))}-problems`
            : undefined}
          <details
            class:card={depth === 0}
            class:has-problems={problemCount > 0}
            use:setInitialOpen={depth < 1}
          >
            <summary
              id={inlineSettings ? entryId(sectionPath) : undefined}
              class:extra={isExtraNode(val)}
              aria-describedby={problemId}
            >
              <span>{label}</span>
              {#if help.title && help.title.toLowerCase() !== label.toLowerCase()}
                <span class="section-title">{help.title}</span>
              {/if}
              {#if problemCount}
                <span class="problem-count"
                  >{problemCount === 1
                    ? '1 problem'
                    : `${problemCount} problems`}</span
                >
              {/if}
              {#if help.description}
                <FieldHelp name={key} text={help.description} {help} />
              {/if}
              {#if !declaredSettingsOnly}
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
              {/if}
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
              {@render addSetting(val as ParameterTree, [...path, key])}
              <span
                class="row-columns"
                class:with-exposure={!!onExposureChange}
              >
                {#if onExposureChange}<span></span><span></span>{/if}
                {#if canDelete}
                  <button
                    type="button"
                    class="delete-btn"
                    aria-label={`Delete section ${key}`}
                    title="Delete section"
                    onclick={(e) => {
                      e.stopPropagation()
                      deleteEntry(path, key)
                    }}><TrashIcon width="16px" height="16px" /></button
                  >
                {:else if canReset}
                  {@render resetSetting(path, key)}
                {:else}
                  <span></span>
                {/if}
              </span>
            </summary>
            <div class="section-content">
              {#if problemId}
                {@render problemList(ownProblems, problemId)}
              {/if}
              {@render renderEntries(
                val as ParameterTree,
                depth + 1,
                [...path, key],
                'all'
              )}
              {#if inlineSettings}
                {@render optionalSettings(
                  optionalSettingGroups(val as ParameterTree, sectionPath),
                  sectionPath
                )}
              {/if}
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
    {#if problemsAt([]).length}
      {@render problemList(problemsAt([]), `${editorId}-problems`)}
    {/if}
    {#if hasRootLeaves || rootOptionalGroups.length}
      <div class="card">
        {#if rootHeading}<h3 class="card-heading">{rootHeading}</h3>{/if}
        {@render renderEntries(parameters, 0, [], 'leaves')}
        {@render optionalSettings(rootOptionalGroups, [])}
      </div>
    {/if}
    {@render addSetting(parameters, [])}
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
        bind:value={sectionName}
        oninput={() => (sectionError = undefined)}
        aria-invalid={!!sectionError}
        aria-describedby={sectionError ? sectionErrorId : undefined}
      />
    </label>
    {#if sectionAction === 'add-parameter' && settingKeyChoices !== undefined}
      <label class="section-field">
        <span>Initial value</span>
        <select bind:value={settingSelection.value}>
          {#each settingKeyChoices as choice (choice)}
            <option value={choice}>{choice}</option>
          {/each}
        </select>
      </label>
    {:else if (typedAdditions || configurationSchema !== undefined) && sectionAction === 'add-parameter' && settingType === 'selection'}
      <SelectionFields
        selection={settingSelection}
        onEdit={() => (sectionError = undefined)}
      />
    {:else if configurationSchema !== undefined && sectionAction === 'add-parameter'}
      <label class="section-field">
        <span>Initial value</span>
        {#if settingType === 'bool'}
          <select bind:value={settingValue}>
            <option value="false">False</option>
            <option value="true">True</option>
          </select>
        {:else if settingType === 'multiline'}
          <textarea rows="4" bind:value={settingValue}></textarea>
        {:else}
          <input type="text" bind:value={settingValue} />
        {/if}
      </label>
    {/if}
    {#if sectionError}
      <ConfigurationError error={sectionError} id={sectionErrorId} />
    {/if}
    <div class="section-actions">
      <Button onclick={() => getModal(sectionModalId)?.close()}>Cancel</Button>
      <Button type="submit" variant="action">
        {sectionForm.submit}
      </Button>
    </div>
  </form>
</Modal>

<style>
  .type-warning {
    border-inline-start: 3px solid light-dark(#a26307, #eac165);
    padding-inline-start: 0.75rem;
    overflow-wrap: anywhere;
  }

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
  .param-name.extra {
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

  .required-note,
  .exposed-note {
    font-size: 0.7rem;
    font-style: italic;
    opacity: 0.7;
    white-space: nowrap;
  }

  .param-value input::placeholder,
  .param-value textarea::placeholder {
    color: light-dark(#909090, #b6b6b6);
    opacity: 1;
  }

  .param-leaf input:disabled,
  .param-leaf select:disabled,
  .param-leaf textarea:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .param-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 0.95rem;
  }

  .param-leaf input[type='text'],
  .param-leaf input[type='number'],
  .param-leaf select,
  .param-leaf textarea {
    width: 100%;
    min-width: 0;
  }

  .param-doc-space {
    flex: 0 0 1.2rem;
  }

  .param-leaf.invalid input[type='text'],
  .param-leaf.invalid input[type='number'],
  .param-leaf.invalid select,
  .param-leaf.invalid textarea {
    border-color: var(--problem-color);
  }

  /* Indented past the help button, under the field name. */
  .field-problems {
    margin: 0 0.25rem 0.35rem 1.95rem;
    padding: 0;
    list-style: none;
    color: var(--problem-color);
    font-size: 0.85rem;
    overflow-wrap: anywhere;
  }

  details.has-problems > summary {
    box-shadow: inset 3px 0 0 var(--problem-color);
  }

  .problem-count {
    color: var(--problem-color);
    font-size: 0.85rem;
    font-weight: normal;
  }

  .section-title {
    font-weight: normal;
    opacity: 0.7;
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

  .add-setting:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  /* The + placeholder is what the closed button draws, so it stays centred;
     the long entry labels read from the left. */
  .add-setting option:not(:first-child) {
    text-align: left;
  }

  .optional-settings {
    display: grid;
    gap: 0.25rem;
    margin-block: 0.65rem;
  }

  .optional-heading {
    font-weight: 600;
    font-size: 0.85rem;
  }

  .optional-setting {
    display: flex;
    flex-wrap: wrap;
    column-gap: 0.55rem;
    padding: 0.3rem 0.5rem;
    border: 1px dashed transparent;
    border-radius: 0.3rem;
    color: var(--ternary-color);
    background: transparent;
    font: inherit;
    text-align: start;
    cursor: pointer;
    opacity: 0.8;
  }

  .optional-setting:hover,
  .optional-setting:focus-visible {
    border-color: currentColor;
    background: var(--background-color-secondary);
    opacity: 1;
  }

  .optional-name {
    font-weight: 600;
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

  .section-actions {
    display: flex;
    justify-content: center;
    gap: 1rem;
  }
</style>
