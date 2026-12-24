import {
  explicitFilePorts,
  instanceFileName,
} from '../../../protocol/dynamicPorts.mjs'
import { configurationPreviewConnections } from '../graph/fileConnections'
import {
  isParameterTree,
  restoreExposableParameterControls,
} from '../parameters/parameterFileFormat'
import type {
  ConfigurationSchema,
  ParameterTree,
} from '../types/parameterTypes'
import { assertConfiguration } from '../parameters/configurationSchema'
import {
  type DynamicPorts,
  type InstanceFilePorts,
  type NodeDefinitions,
  type ParameterExposure,
  type RunCondition,
} from '../types/nodeTypes'
import { withInstanceFilePorts } from '../../../protocol/workflow.mjs'
import {
  saveNodeConfiguration,
  saveSelectionValue,
  setNodeParameterExposures,
} from '../parameters/parameterNodeCanvas'
import { getNodes } from './nodes.svelte'
import { workflowService } from './workflowService.svelte'
import type { ParameterSource } from '../types/executionService'
import type { BackendSettingsDocument } from '../types/settingsFile'

import { getNodeData, isNodeInRegistry } from './registryStore.svelte'

import {
  conditionFields,
  validateRunCondition,
} from '../parameters/runCondition'
import {
  validateSelection,
  type SelectionValue,
} from '../parameters/selectionValue'

import {
  explicitParameters,
  inheritedParameters,
  withoutParameterOverrides,
} from '../parameters/configurationPreview'

type ParameterDocument = {
  nodeId: string
  parameters: ParameterTree
  edited: boolean
  saving: boolean
  exposures: ParameterExposure[]
}

type ResourceDocument = ParameterDocument & {
  kind: 'resource'
  writable: boolean
  source: ParameterSource
  profile?: BackendSettingsDocument
  revision: string
}

type ConfigurationDocument = ParameterDocument & {
  kind: 'configuration'
  name: string
  runWhen?: RunCondition | null
  preview?: {
    inherited: ParameterTree
    original: ParameterTree
    editedPaths: string[][]
    message: string
    loading: boolean
  }
  selection?: SelectionValue
  configurationExposable?: boolean
  configurationSchema?: ConfigurationSchema
  template?: ParameterTree
  resetPaths?: string[][]
  openSections: string[][]
  filePorts?: InstanceFilePorts
  dynamicPorts?: DynamicPorts
  requiredInputs?: string[]
  editedFilePorts?: boolean
  pendingExposures?: boolean
}

export type FilePortField = 'file_inputs' | 'file_outputs'

export type ParameterNodeEditorOptions = {
  nodeId: string
  exposures?: ParameterExposure[]
  configurationExposable?: boolean
}

let document = $state<ResourceDocument | ConfigurationDocument | null>(null)

function configurationDefaults(view: ConfigurationDocument) {
  return view.preview
    ? inheritedParameters(view.preview.inherited, view.template ?? {})
    : view.template
}

function resolveConfigurationPreview(nodeId: string, node: NodeDefinitions) {
  return workflowService.resolveFiles(
    node.type,
    configurationPreviewConnections(nodeId, node)
  )
}

function openSections(tree: ParameterTree, path: string[] = []): string[][] {
  const entries = Object.entries(tree).filter(([key]) => key !== '__extra')
  if (entries.length === 0) return [path]
  return entries.flatMap(([key, child]) =>
    isParameterTree(child) ? openSections(child, [...path, key]) : []
  )
}

export const parameterNodeEditorState = {
  get document() {
    return document
  },
  get configurationDefaults() {
    return document?.kind === 'configuration'
      ? configurationDefaults(document)
      : undefined
  },
  get isOpen() {
    return document !== null
  },
  /**
   * Opens a parameter tree supplied by the backend for an existing resource.
   */
  async openResource(
    { targetType, resourceId }: { targetType: string; resourceId: string },
    { nodeId, exposures = [] }: ParameterNodeEditorOptions
  ): Promise<void> {
    const result = await workflowService.readParameters(targetType, resourceId)
    document = {
      kind: 'resource',
      nodeId,
      edited: false,
      saving: false,
      exposures: exposures.map((exposure) => ({
        ...exposure,
        path: [...exposure.path],
      })),
      ...result,
    }
  },
  openSelection(
    name: string,
    nodeId: string,
    choices: string[],
    value: string
  ): void {
    document = {
      kind: 'configuration',
      name,
      nodeId,
      selection: { choices, value },
      parameters: {},
      openSections: [],
      exposures: [],
      edited: false,
      saving: false,
    }
  },
  openConfiguration(
    name: string,
    parameters: ParameterTree,
    {
      nodeId,
      exposures = [],
      configurationExposable = false,
    }: ParameterNodeEditorOptions
  ): void {
    const node = getNodes().find((node) => node.id === nodeId)?.data as
      | NodeDefinitions
      | undefined
    const type = node?.type
    const registered =
      typeof type === 'string' && isNodeInRegistry(type)
        ? getNodeData(type)
        : undefined
    const template = registered?.configuration
    const configurationSchema =
      registered && 'configuration_schema' in registered
        ? $state.snapshot(registered.configuration_schema)
        : undefined
    const dynamicPorts = registered?.dynamic_ports
    const effective =
      configurationSchema !== undefined && template
        ? inheritedParameters(template, parameters)
        : parameters
    const filePorts: InstanceFilePorts | undefined = dynamicPorts && {}
    for (const side of ['inputs', 'outputs'] as const) {
      if (!filePorts || !dynamicPorts?.[side]) continue
      const field = `file_${side}` as const
      const entries =
        node && field in node ? (node as InstanceFilePorts)[field] : undefined
      filePorts[field] = $state.snapshot(entries ?? registered?.[field] ?? [])
    }
    document = {
      kind: 'configuration',
      name,
      nodeId,
      configurationExposable,
      configurationSchema,
      template: template && $state.snapshot(template),
      runWhen:
        node && 'run_when' in node && node.run_when
          ? $state.snapshot(node.run_when)
          : registered?.supports_run_when
            ? null
            : undefined,
      filePorts,
      dynamicPorts,
      requiredInputs: registered?.file_inputs?.map(instanceFileName),
      openSections: template ? openSections(template) : [],
      parameters: structuredClone(
        configurationExposable && template
          ? restoreExposableParameterControls(template, effective)
          : effective
      ),
      exposures: structuredClone(exposures),
      edited: false,
      saving: false,
    }
    if (
      node &&
      registered &&
      'configuration_preview' in registered &&
      registered.configuration_preview &&
      workflowService.parameterOperations.includes('resolve_files')
    ) {
      const view = document
      view.preview = {
        inherited: {},
        original: structuredClone(parameters),
        editedPaths: [],
        message: '',
        loading: true,
      }
      void resolveConfigurationPreview(nodeId, node)
        .then((result) => {
          if (document !== view || !view.preview || !result) return
          view.preview.message = result.message ?? ''
          view.preview.inherited = result.inherited_configuration ?? {}
          view.parameters = inheritedParameters(
            $state.snapshot(configurationDefaults(view)) ?? {},
            $state.snapshot(view.parameters)
          )
        })
        .catch((error) => {
          if (document === view && view.preview)
            view.preview.message = String(error)
        })
        .finally(() => {
          if (document === view && view.preview) view.preview.loading = false
        })
    }
  },
  resetConfigurationEntry(parameters: ParameterTree, path: string[]) {
    if (document?.kind !== 'configuration') return
    document.parameters = parameters
    document.resetPaths ??= []
    document.resetPaths.push(path)
    if (document.preview)
      document.preview.editedPaths = document.preview.editedPaths.filter(
        (edited) => !path.every((key, index) => edited[index] === key)
      )
    document.edited = true
  },
  updateExposures(
    exposures: ParameterExposure[],
    withParameterEdit = false
  ): void {
    if (!document) return
    document.exposures = exposures.map((exposure) => ({
      ...exposure,
      path: [...exposure.path],
    }))
    // A user-defined selection port and its configuration leaf must be saved together.
    if (
      document.kind === 'configuration' &&
      (withParameterEdit || document.pendingExposures)
    ) {
      document.pendingExposures = true
      document.edited = true
      return
    }
    // Through the nodes store, which holds the graph level the editor was
    // opened from: the canvas is unmounted while the editor is open.
    setNodeParameterExposures(
      document.nodeId,
      $state.snapshot(document.exposures),
      document.kind === 'configuration'
        ? 'configuration_exposures'
        : 'parameter_bindings'
    )
  },
  addFilePort(field: FilePortField, id: string): void {
    if (document?.kind !== 'configuration' || !document.filePorts) return
    const ports = document.filePorts[field]
    if (!ports) return
    const side = field === 'file_inputs' ? 'inputs' : 'outputs'
    const family = document.dynamicPorts?.[side]
    if (!family || (family.actions && !family.actions.includes('add'))) return
    const binding = family.binding
    if (!id.trim()) throw new Error('Enter a port name.')
    if (binding === 'alias' && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(id)) {
      throw new Error(
        'Use letters, digits or underscores, starting with a letter or underscore.'
      )
    }
    if (
      binding === 'path' &&
      (id.split('/').some((part) => !part || part === '.' || part === '..') ||
        ['{', '}', '\\', '\0', '\r', '\n'].some((ch) => id.includes(ch)))
    ) {
      throw new Error(
        'Enter a relative file path, such as output/terminals.csv.'
      )
    }
    if (
      binding !== 'name' &&
      ports.some((port) => instanceFileName(port) === id)
    )
      throw new Error('A port with this name already exists.')
    // Never reuse an ID removed in the same gear session: its wires still exist until Save.
    const port_id = crypto.randomUUID()
    document.filePorts[field] = [
      ...explicitFilePorts(ports, side),
      binding === 'path' ? { path: id, port_id } : { id, port_id },
    ]
    document.editedFilePorts = true
    document.edited = true
  },
  moveFilePort(field: FilePortField, index: number, offset: -1 | 1): void {
    if (document?.kind !== 'configuration' || !document.filePorts) return
    const side = field === 'file_inputs' ? 'inputs' : 'outputs'
    const actions = document.dynamicPorts?.[side]?.actions
    if (actions && !actions.includes('reorder')) return
    const ports = document.filePorts[field]
    const next = index + offset
    if (
      !ports ||
      index < 0 ||
      index >= ports.length ||
      next < 0 ||
      next >= ports.length
    )
      return
    const required =
      field === 'file_inputs' ? document.requiredInputs : undefined
    if (
      required?.includes(instanceFileName(ports[index])) &&
      required.includes(instanceFileName(ports[next]))
    )
      return
    const pinned = explicitFilePorts(
      ports,
      field === 'file_inputs' ? 'inputs' : 'outputs'
    )
    pinned.splice(next, 0, ...pinned.splice(index, 1))
    document.filePorts[field] = pinned
    document.editedFilePorts = true
    document.edited = true
  },
  removeFilePort(field: FilePortField, index: number): void {
    if (document?.kind !== 'configuration' || !document.filePorts) return
    const side = field === 'file_inputs' ? 'inputs' : 'outputs'
    const actions = document.dynamicPorts?.[side]?.actions
    if (actions && !actions.includes('remove')) return
    const ports = document.filePorts[field]
    if (
      !ports ||
      (field === 'file_inputs' &&
        document.requiredInputs?.includes(instanceFileName(ports[index])))
    )
      return
    document.filePorts[field] = explicitFilePorts(
      ports,
      field === 'file_inputs' ? 'inputs' : 'outputs'
    ).filter((_, i) => i !== index)
    document.editedFilePorts = true
    document.edited = true
  },
  setRunCondition(condition: RunCondition | null): void {
    if (document?.kind !== 'configuration' || document.runWhen === undefined)
      return
    document.runWhen = condition
    document.edited = true
  },
  replaceParameters(parameters: ParameterTree): void {
    if (!document) return
    document.parameters = parameters
    document.edited = true
  },
  markEdited(path?: string[]): void {
    if (!document) return
    document.edited = true
    if (path && document.kind === 'configuration' && document.preview) {
      // A deliberately entered value stays explicit even if the current
      // template happens to supply the same value.
      const paths = document.preview.editedPaths
      if (
        !paths.some(
          (p) => p.length === path.length && p.every((k, i) => k === path[i])
        )
      )
        paths.push(path)
    }
  },
  async save(): Promise<void> {
    if (!document) return
    document.saving = true
    try {
      if (document.kind === 'resource') {
        if (!document.writable)
          throw new Error('These parameters are read-only')
        const updated = await workflowService.writeParameters(
          document.source,
          { revision: document.revision },
          $state.snapshot(document.parameters),
          $state.snapshot(document.profile)
        )
        document.revision = updated.revision
      } else if (document.selection) {
        const node = getNodes().find((item) => item.id === document?.nodeId)
        const selection = $state.snapshot(document.selection)
        validateSelection(selection)
        if (node) saveSelectionValue(node, selection)
      } else {
        const view = document
        if (view.preview?.loading)
          throw new Error('Wait for the configuration preview to load')
        const current = getNodes().find((node) => node.id === view.nodeId)
        const ports = document.editedFilePorts
          ? $state.snapshot(document.filePorts)
          : undefined
        const definition =
          ports && typeof current?.data.type === 'string'
            ? withInstanceFilePorts(getNodeData(current.data.type), ports)
            : undefined
        const condition = $state.snapshot(document.runWhen)
        if (condition)
          validateRunCondition(
            condition,
            conditionFields(document.parameters, document.exposures)
          )
        const edited = $state.snapshot(document.parameters)
        const defaults = $state.snapshot(configurationDefaults(document))
        const resets = $state.snapshot(document.resetPaths ?? [])
        const original = document.preview
          ? $state.snapshot(document.preview.original)
          : edited
        const configuration =
          document.preview || resets.length
            ? explicitParameters(
                edited,
                defaults ?? {},
                withoutParameterOverrides(original, resets),
                [
                  ...document.exposures.map((e) => e.path),
                  ...(document.preview?.editedPaths ?? []),
                ]
              )
            : edited
        let effective = inheritedParameters(
          $state.snapshot(view.template) ?? {},
          configuration
        )
        if (view.preview && current) {
          // A connected template can change while the editor is open.
          const node = definition
            ? { ...current.data, ...definition, ...ports }
            : current.data
          const preview = await resolveConfigurationPreview(
            view.nodeId,
            node as NodeDefinitions
          )
          if (document !== view) return
          if (!preview) throw new Error('Configuration preview is unavailable')
          effective = inheritedParameters(
            preview.inherited_configuration ?? {},
            effective
          )
          if (preview.configuration_schema !== undefined)
            assertConfiguration(effective, preview.configuration_schema)
        }
        assertConfiguration(effective, view.configurationSchema)
        saveNodeConfiguration(
          document.nodeId,
          configuration,
          definition && {
            ...ports,
            arguments: definition.arguments,
            inputs: definition.inputs,
            outputs: definition.outputs,
          },
          document.pendingExposures
            ? $state.snapshot(document.exposures)
            : undefined,
          condition
        )
        if (document.preview) {
          document.preview.original = configuration
          document.preview.editedPaths = []
        }
        document.resetPaths = undefined
        document.pendingExposures = false
      }
      document.edited = false
    } finally {
      if (document) document.saving = false
    }
  },
  close(): void {
    document = null
  },
}
