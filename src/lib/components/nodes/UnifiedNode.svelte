<script module lang="ts">
  import { nodeColor } from '../colors'
  import type { Node as FlowNode } from '@xyflow/svelte'
  import type {
    SubGraphNodeDefinition,
    OverloadNodeDefinition,
    StandardNodeDefinition as StandardNodeDefinitionType,
    NodeType as FlowNodeType,
  } from '../../types/nodeTypes'
  // unused exports
  export type ElementaryConstructor = FlowNode<
    StandardNodeDefinitionType,
    FlowNodeType.ELEMENTARY_CONSTRUCTOR
  >
  export type EmptyConstructor = FlowNode<
    StandardNodeDefinitionType,
    FlowNodeType.EMPTY_CONSTRUCTOR
  >
  export type Constructor = FlowNode<
    StandardNodeDefinitionType,
    FlowNodeType.CONSTRUCTOR
  >
  export type Abstract = FlowNode<
    StandardNodeDefinitionType,
    FlowNodeType.ABSTRACT
  >
  export type VoidMethod = FlowNode<
    StandardNodeDefinitionType,
    FlowNodeType.VOID_METHOD
  >
  export type VoidConstMethod = FlowNode<
    StandardNodeDefinitionType,
    FlowNodeType.VOID_CONST_METHOD
  >
  export type VoidFunction = FlowNode<
    StandardNodeDefinitionType,
    FlowNodeType.VOID_FUNCTION
  >
  export type Function = FlowNode<
    StandardNodeDefinitionType,
    FlowNodeType.FUNCTION
  >
  export type Network = FlowNode<SubGraphNodeDefinition, FlowNodeType.NETWORK>
  export type Overload = FlowNode<OverloadNodeDefinition, FlowNodeType.OVERLOAD>
  export type UnifiedNodeType =
    | ElementaryConstructor
    | EmptyConstructor
    | Constructor
    | Abstract
    | VoidMethod
    | VoidConstMethod
    | VoidFunction
    | Function
    | Network
    | Overload
</script>

<script lang="ts">
  import { outcomeLabels } from '../../types/executionService'
  import { hasNodeConfiguration } from '../../stores/registryStore.svelte'
  import DualisticActivity from '../layout/DualisticActivity.svelte'
  import { Position, useSvelteFlow, type NodeProps } from '@xyflow/svelte'
  import { getModal } from '../layout/Modal.svelte'
  import NodeDefinitionDialog from './NodeDefinitionDialog.svelte'
  import { parameterNodeEditorState } from '../../stores/parameterNodeEditor.svelte'
  import {
    findParameterExposure,
    nodeParameterExposures,
    parameterAtPath,
  } from '../../parameters/parameterPorts'
  import {
    primitiveValueHandle,
    primitiveValueSource,
    saveNodeConfiguration,
  } from '../../parameters/parameterNodeCanvas'
  import {
    elementaryValueConfiguration,
    primitiveConfiguration,
  } from '../../parameters/primitiveConfiguration'
  import {
    ConnectionType,
    NodeType,
    SELF,
    Type,
    TypeField,
    isNumericType,
  } from '../../types/nodeTypes'
  import {
    getEdgesSnapshot,
    getNextNodeId,
    getNodesSnapshot,
    removeNode,
    setEdges,
    setNodes,
  } from '../../stores/nodes.svelte'
  import { clearConnectionCache } from '../../graph/connectionsValidation'
  import EditIcon from '../icons/EditIcon.svelte'
  import SettingsIcon from '../icons/SettingsIcon.svelte'
  import InfoIcon from '../icons/InfoIcon.svelte'
  import ToggleSwitch from '../layout/ToggleSwitch.svelte'
  import RefreshIcon from '../icons/RefreshIcon.svelte'
  import SuccessIcon from '../icons/SuccessIcon.svelte'
  import TrashIcon from '../icons/TrashIcon.svelte'
  import EditNodeNameModal from './EditNodeNameModal.svelte'
  import { enterSubnetwork } from '../../stores/graphNavigation.svelte'
  import {
    graphHistoryState,
    graphStackState,
  } from '../../stores/graphStack.svelte'
  import { canvasRunState } from '../../stores/canvasRun.svelte'
  import { explodeNetworkNodeInGraph } from '../../graph/networkNodeCanvas'
  import { portName } from '../../graph/handleIds'
  import { groupLiteral } from '../../graph/groupLiteral'
  import { groupPortLabels } from '../../graph/groupPortLabels'
  import { toastState } from '../../stores/toastsStore.svelte'
  import OpenIcon from '../icons/OpenIcon.svelte'
  import CubeIcon from '../icons/CubeIcon.svelte'
  import ExplosionIcon from '../icons/ExplosionIcon.svelte'
  import ConfigurationPorts from './ConfigurationPorts.svelte'
  import GroupPortHandle from './GroupPortHandle.svelte'
  import {
    isParameterLeaf,
    isSelectionParameter,
    parameterSelectionOptions,
    parameterTreeAtPath,
  } from '../../parameters/parameterFileFormat'
  import { workflowService } from '../../stores/workflowService.svelte'
  import {
    openLegacyParameterResource,
    legacyParameterResourceUnavailable,
  } from '../../parameters/parameterNodeActions'
  import {
    isOverloadNodeDefinition,
    type NodeDefinitions,
    type StandardNodeDefinition,
  } from '../../types/nodeTypes'
  import {
    resolveOutputTypeCandidates,
    returnNodeName,
  } from '../../graph/canvasNodeUtils'
  import { displayTypeName, variantLabels } from '../../registry/nodePalette'
  import {
    delegatedFileReferences,
    unresolvedFileReferences,
  } from '../../graph/delegatedFileReferences'
  import { isVtkFileName } from '../../vtk/vtkFileFormat'
  import { openVtkFile } from '../../vtk/vtkActions'
  import {
    finalizeOverloadNode,
    overloadInputTypes,
    overloadOutputTypes,
    overloadStatus,
    unfinalizeOverloadNode,
  } from '../../registry/overloadResolution'
  import { getOverloadCandidates } from '../../stores/overloadResolution.svelte'

  let {
    id,
    data,
    type,
    selected = false,
  }: NodeProps<UnifiedNodeType> = $props()

  // data.is_valid = true
  let isValid = $derived(data?.is_valid ?? true)
  let isNetworkNode = $derived(data.node_type === NodeType.NETWORK)
  // An overload family node has no `value`.
  const valueForNode = (): string | undefined =>
    'value' in data && data.value != null ? String(data.value) : undefined
  let scalar = $derived('scalar' in data ? data.scalar : undefined)
  let isLiteral = $derived(
    Boolean(scalar) ||
      data.node_type === NodeType.ELEMENTARY_CONSTRUCTOR ||
      data.node_type === NodeType.PRIMITIVE
  )
  let literalType = $derived(
    scalar && data.type !== Type.UNSIGNED_INT
      ? {
          boolean: Type.BOOLEAN,
          integer: Type.INT,
          number: Type.DOUBLE,
          string: Type.STRING,
        }[scalar]
      : data.type
  )
  let isBooleanLiteral = $derived(isLiteral && literalType === Type.BOOLEAN)
  let primitive = $derived(primitiveConfiguration(data))
  let elementary = $derived(elementaryValueConfiguration(data))
  // The primitive's `value` port, drawn with its literal field inline.
  let valueHandle = $derived(
    elementary ? primitiveValueHandle(data) : undefined
  )
  let valueSource = $derived(valueHandle ? primitiveValueSource(id) : undefined)
  let connectedPrimitive = $derived(Boolean(valueSource))
  let hasLegacyParameterResource = $derived(
    ('parameter_resource' in data && Boolean(data.parameter_resource)) ||
      (isLiteral &&
        !isBooleanLiteral &&
        Boolean((data as StandardNodeDefinition).parameter_bindings))
  )
  let link = $derived(
    isNetworkNode
      ? (data as SubGraphNodeDefinition).value?.linked_workflow
      : undefined
  )
  let color = $derived(link ? 'var(--linked-workflow-border)' : nodeColor(type))
  let isOverloadNode = $derived(data.node_type === NodeType.OVERLOAD)
  // The variants this family can still be, given its edges; read from the one
  // canvas-wide resolution that all family nodes share. Empty for other nodes.
  let overloadCandidates = $derived(
    isOverloadNode && isOverloadNodeDefinition(data)
      ? (getOverloadCandidates(id) ?? data.candidates)
      : []
  )
  // A family's own type is a placeholder, so the tooltip lists its variants' types.
  let typeTooltip = $derived(
    isOverloadNode
      ? overloadCandidates
          .map((candidate) => displayTypeName(candidate.type))
          .join('\n')
      : displayTypeName(data.type)
  )
  let currentOverloadStatus = $derived(
    isOverloadNode && isOverloadNodeDefinition(data)
      ? overloadStatus(data, overloadCandidates)
      : null
  )
  let isOverloadFinalized = $derived(
    isOverloadNode && isOverloadNodeDefinition(data) && data.finalized === true
  )
  let overloadStatusKind = $derived(
    isOverloadFinalized ? 'finalized' : currentOverloadStatus
  )
  let overloadStatusLabel = $derived(
    overloadStatusKind === 'finalized'
      ? 'finalized'
      : overloadStatusKind === 'resolved'
        ? 'resolved'
        : overloadStatusKind === 'partially_constrained'
          ? `${overloadCandidates.length} variants remain`
          : overloadStatusKind === 'invalid'
            ? 'no compatible variant'
            : `${overloadCandidates.length} variants`
  )
  let variantOptions = $derived.by(() => {
    if (overloadCandidates.length < 2) return []
    const labels = variantLabels(overloadCandidates)
    return overloadCandidates.map((candidate, index) => ({
      type: candidate.type,
      label: labels[index],
    }))
  })
  type ArgumentPortRows = {
    inputs: number[]
    outputs: number[]
    count: number
    passthrough: number[]
  }

  const buildArgumentPortRows = (
    definition: NodeDefinitions
  ): ArgumentPortRows => {
    const inputs: number[] = []
    const outputs: number[] = []
    const passThroughRows: Record<number, number> = {}
    let nextRow = 0

    definition.inputs.forEach((argumentIndex, handleIndex) => {
      const argument = definition.arguments[argumentIndex]
      const hasMatchingOutput =
        argument?.connection_type === ConnectionType.PASSTHROUGH &&
        definition.outputs.some((outputIndex) => outputIndex === argumentIndex)

      if (hasMatchingOutput) {
        const existingRow = passThroughRows[argumentIndex]
        if (existingRow != null) {
          inputs[handleIndex] = existingRow
          return
        }

        passThroughRows[argumentIndex] = nextRow
      }

      inputs[handleIndex] = nextRow
      nextRow += 1
    })

    definition.outputs.forEach((argumentIndex, handleIndex) => {
      if (argumentIndex !== SELF) {
        const passThroughRow = passThroughRows[argumentIndex]
        if (passThroughRow != null) {
          outputs[handleIndex] = passThroughRow
          return
        }
      }

      outputs[handleIndex] = nextRow
      nextRow += 1
    })

    return {
      inputs,
      outputs,
      count: nextRow,
      passthrough: Object.values(passThroughRows),
    }
  }

  let argumentPortRows = $derived.by(() => buildArgumentPortRows(data))
  let portRowCount = $derived(Math.max(1, argumentPortRows.count))

  // A family lists one type per remaining variant, shown one per line.
  const inputPortTypes = (
    argumentIndex: number,
    handleIndex: number
  ): string[] => {
    const argumentType = data.arguments[argumentIndex]?.type
    const types = isOverloadNodeDefinition(data)
      ? overloadInputTypes(data, handleIndex)
      : []
    return types.length > 0 ? types : argumentType ? [argumentType] : []
  }

  const outputPortInfo = (argumentIndex: number, handleIndex: number) => {
    if (argumentIndex === SELF) {
      const outputTypes = resolveOutputTypeCandidates(data, handleIndex)
      return {
        name: 'output',
        types: outputTypes.length > 0 ? outputTypes : ['unknown'],
      }
    }

    const argument = data.arguments[argumentIndex]
    if (
      !argument ||
      ![ConnectionType.OUTPUT, ConnectionType.PASSTHROUGH].includes(
        argument.connection_type
      )
    ) {
      return null
    }

    const types = isOverloadNodeDefinition(data)
      ? overloadOutputTypes(data, handleIndex)
      : []
    return {
      name: argument.name,
      types: types.length > 0 ? types : [argument.type],
    }
  }
  const isPassthroughArgument = (argumentIndex: number): boolean =>
    data.arguments[argumentIndex]?.connection_type ===
      ConnectionType.PASSTHROUGH &&
    data.outputs.some((outputIndex) => outputIndex === argumentIndex)
  let definitionAnchor = $state<DOMRect>()
  let nodeDisplayName = $derived(returnNodeName(data))
  let groupInputLabels = $derived(groupPortLabels(data, 'inputs'))
  let groupOutputLabels = $derived(groupPortLabels(data, 'outputs'))
  const stateLabels = {
    skipped: 'Skipped',
    queued: 'Waiting',
    running: 'Running',
    succeeded: 'Succeeded',
    failed: 'Failed',
    cancelled: 'Cancelled',
  }
  const runStatus = $derived(
    canvasRunState.node(
      graphStackState.generation,
      graphStackState.nodePath(id, data.stable_id),
      workflowService.getRun,
      workflowService.isRunPending
    )
  )
  const primitiveValues = $derived(
    primitive || data.arguments.some((arg) => arg.runtime_value)
      ? canvasRunState.values(
          graphStackState.generation,
          graphStackState.nodePath(id, data.stable_id),
          workflowService.getRun,
          workflowService.isRunPending
        )
      : undefined
  )
  // A connected field names its source until a run of this revision reports the value.
  const connectedValue = $derived(
    valueSource &&
      (primitiveValues?.input_value === undefined
        ? {
            text: `from ${valueSource.source}`,
            tooltip: `Value from ${valueSource.source}; shown here after the next run`,
          }
        : {
            text: String(primitiveValues.input_value),
            tooltip: `Value from ${valueSource.source}, as of the last run`,
          })
  )
  const runStatusLabel = $derived(
    runStatus &&
      (runStatus.error
        ? `${runStatus.outcome ? outcomeLabels[runStatus.outcome] : stateLabels[runStatus.state]}. ${runStatus.error.message}`
        : runStatus.reused
          ? 'Succeeded (reused existing outputs)'
          : runStatus.outcome
            ? outcomeLabels[runStatus.outcome]
            : stateLabels[runStatus.state])
  )

  const { updateNodeData } = useSvelteFlow()

  let editNodeModalId = $derived(`edit-node-${id}`)
  let configuration = $derived(
    elementary
      ? // A primitive's `value` is edited on its port, so the gear opens only for its other settings.
        Object.keys(elementary.configuration).some(
          (key) => key !== 'value' && key !== '__extra'
        )
        ? elementary.configuration
        : undefined
      : (('dynamic_ports' in data && data.dynamic_ports
          ? (data.configuration ?? {})
          : undefined) ??
          (!isBooleanLiteral &&
          !(isLiteral && hasLegacyParameterResource) &&
          'configuration' in data &&
          (hasNodeConfiguration(data.type) ||
            ('configuration_exposures' in data &&
              Boolean(data.configuration_exposures)))
            ? data.configuration
            : undefined))
  )
  let configurationUnavailable = $derived(
    !configuration && hasLegacyParameterResource
      ? legacyParameterResourceUnavailable()
      : undefined
  )
  let vtkFile = $derived.by(() => {
    const path = configuration?.path
    const fileName = isParameterLeaf(path)
      ? path.value
      : isLiteral && [Type.STRING, Type.STR].includes(literalType as Type)
        ? primitive
          ? (primitiveValues?.output_value ??
            (!connectedPrimitive && primitive.output_value.value === '{value}'
              ? primitive.value.value
              : undefined))
          : valueForNode()
        : undefined
    return isVtkFileName(fileName) ? fileName : undefined
  })

  const configurationSelection = (argumentIndex: number) => {
    const path = data.arguments[argumentIndex]?.configuration_path
    if (!configuration || !path?.length) return null
    const parent = parameterTreeAtPath(configuration, path.slice(0, -1))
    const leaf = parent?.[path[path.length - 1]]
    if (!parent || !isParameterLeaf(leaf) || !isSelectionParameter(leaf)) {
      return null
    }
    return {
      path,
      value: leaf.value,
      options: parameterSelectionOptions(parent, leaf),
      input: findParameterExposure(
        nodeParameterExposures(data as StandardNodeDefinition),
        path
      )?.input,
    }
  }

  const saveConfigurationSelection = (path: string[], value: string) => {
    if (!configuration) return
    const next = $state.snapshot(configuration)
    const leaf = parameterAtPath(next, path)
    if (!leaf || leaf.value === value) return
    leaf.value = value
    saveNodeConfiguration(id, next)
  }

  const literalInputValue = () =>
    elementary?.configuration.value.value ?? valueForNode()

  const referenceRequest = $derived(
    isLiteral &&
      [Type.STRING, Type.STR, 'string'].includes(literalType) &&
      !connectedPrimitive &&
      !hasLegacyParameterResource &&
      workflowService.parameterOperations.includes('resolve_files')
      ? delegatedFileReferences()
      : undefined
  )
  let fileReferences = $state<{
    choices: { token: string; label: string }[]
    valid: Set<string>
  }>()
  let referenceError = $state('')
  $effect(() => {
    const request = referenceRequest
    fileReferences = undefined
    referenceError = ''
    if (!request) return
    let current = true
    void workflowService
      .resolveFiles(request.type, request.connections)
      .then((reply) => {
        if (current && reply)
          fileReferences = {
            choices: reply.choices ?? [],
            valid: new Set(reply.valid),
          }
      })
      .catch((error) => {
        if (current) referenceError = String(error)
      })
    return () => {
      current = false
    }
  })
  const unresolved = $derived(
    fileReferences && referenceRequest
      ? unresolvedFileReferences(
          literalInputValue() ?? '',
          referenceRequest.templates,
          fileReferences.valid
        )
      : []
  )

  const updateLiteralInput = (value: string) => {
    if (elementary && 'configuration' in data && data.configuration) {
      const current = elementary.configuration
      updateNodeData(id, {
        configuration: { ...current, value: { ...current.value, value } },
      })
    } else {
      updateNodeData(id, { value })
    }
  }

  const openConfiguration = () => {
    if ('selection_source' in data && data.selection_source) {
      parameterNodeEditorState.openSelection(
        nodeDisplayName,
        id,
        [...(data.choices ?? data.arguments[data.outputs[0]].choices ?? [])],
        valueForNode() ?? ''
      )
      return
    }
    if (!configuration) {
      if (hasLegacyParameterResource)
        void openLegacyParameterResource(id, data as StandardNodeDefinition)
      return
    }
    parameterNodeEditorState.openConfiguration(
      nodeDisplayName,
      $state.snapshot(configuration),
      {
        nodeId: id,
        configurationExposable:
          ('configuration_exposable' in data &&
            data.configuration_exposable === true) ||
          ('configuration_exposures' in data &&
            Boolean(data.configuration_exposures)),
        exposures: nodeParameterExposures(
          $state.snapshot(data) as StandardNodeDefinition
        ),
      }
    )
  }

  const isValidNum = (value: string | null | undefined, type = literalType) => {
    // Primitive/elementary nodes may start with a null value; coerce so `.trim()` is always safe.
    const safeValue = value ?? ''
    const numValue = Number(safeValue)
    switch (type) {
      case Type.UNSIGNED_INT:
      case Type.UNSIGNED:
        return (
          /^[+-]?\d+$/.test(safeValue) &&
          numValue >= 0 &&
          numValue <= 4294967295
        )
      case Type.INT:
        return (
          !isNaN(numValue) &&
          Number.isInteger(numValue) &&
          safeValue.trim() !== ''
        )
      case Type.DOUBLE:
      case Type.FLOAT:
        return Number.isFinite(numValue) && safeValue.trim() !== ''
    }
  }

  const literalEditor = $derived({
    name: nodeDisplayName,
    value: literalInputValue(),
    boolean: isBooleanLiteral,
    connected: connectedValue,
    invalid: !isValid || unresolved.length > 0,
    update: updateLiteralInput,
  })

  const groupEditors = $derived(
    isNetworkNode
      ? data.inputs.map((_, index) => {
          const field = groupLiteral(data, index)
          if (!field) return
          const source = primitiveValueSource(
            id,
            portName(data, 'inputs', index)
          )
          return {
            name: groupInputLabels[index]?.label ?? field.name,
            value: field.value,
            boolean: field.type === Type.BOOLEAN,
            connected: source && {
              text: `from ${source.source}`,
              tooltip: `Value from ${source.source}`,
            },
            invalid:
              !source &&
              isNumericType(field.type) &&
              !isValidNum(field.value, field.type),
            update: (value: string) =>
              updateNodeData(id, { value: field.withValue(value) }),
          }
        })
      : []
  )

  /**
   * Validate elementary constructor values on mount and when value changes
   * Also clear connection cache when is_valid changes
   */
  $effect(() => {
    if (isNumericType(literalType)) {
      const expectedIsValid =
        connectedPrimitive || isValidNum(literalInputValue())

      // Only update if validation state differs from current state
      if (expectedIsValid !== data.is_valid) {
        updateNodeData(id, { is_valid: expectedIsValid })
        clearConnectionCache()
      }
    } else {
      // Non-numeric types are for now always valid
      if (data?.is_valid !== true) {
        updateNodeData(id, { is_valid: true })
      }
    }
  })

  // let nodes = useNodes()
  // $effect(() => {
  //   console.log(nodes.current)
  //   console.log(data)
  // })

  const handleExplodeSubnetwork = () => {
    try {
      graphHistoryState.checkpoint()
      const exploded = explodeNetworkNodeInGraph(
        id,
        getNodesSnapshot(),
        getEdgesSnapshot(),
        getNextNodeId
      )
      setNodes(exploded.nodes)
      setEdges(exploded.edges)
      graphStackState.remapGroupLocks(exploded.movedGroupPorts)
      clearConnectionCache()
      toastState.add({
        message: `Exploded subnetwork "${data.name ?? data.type}"`,
        timeout: 2200,
      })
    } catch (error) {
      console.error('Failed to explode subnetwork:', error)
      toastState.add({
        message:
          error instanceof Error
            ? error.message
            : 'Failed to explode subnetwork',
        type: 'error',
      })
    }
  }

  /**
   * Pins a family to one variant (Finalize, Choose variant), or releases it
   * when no type is given (Show variants), as one undoable edit.
   */
  const setOverloadFinalization = (candidateType?: string) => {
    if (!isOverloadNodeDefinition(data)) return

    graphHistoryState.checkpoint()
    updateNodeData(
      id,
      candidateType
        ? finalizeOverloadNode(data, candidateType)
        : unfinalizeOverloadNode(data)
    )
    clearConnectionCache()
  }
</script>

<div
  class:selected-node={selected}
  class="custom-node"
  data-run-state={runStatus?.state}
  role="group"
  aria-label={nodeDisplayName}
  aria-describedby={runStatusLabel ? `node-run-status-${id}` : undefined}
  title={link ? `Linked workflow: ${link.path}` : runStatusLabel}
  style="--border-color: {color}"
>
  {#if runStatusLabel}
    <span id={`node-run-status-${id}`} class="run-status-description">
      {runStatusLabel}
    </span>
  {/if}
  {#if runStatus?.state === 'running'}
    <span class="run-status-spinner"><DualisticActivity /></span>
  {/if}
  {#if runStatus?.outcome}
    <small class="node-outcome">{outcomeLabels[runStatus.outcome]}</small>
  {/if}
  <!-- Headers -->
  <div class="node-header">
    <div style="font-size: x-small;">ID {id}</div>
    <div class="node-labels">
      <div class="node-name" title={typeTooltip}>
        {nodeDisplayName}
      </div>
      {#if isOverloadNode && overloadStatusKind}
        <div class="overload-status-row">
          <span class="overload-status" data-status={overloadStatusKind}>
            {overloadStatusLabel}
          </span>
          {#if currentOverloadStatus === 'resolved'}
            <button
              class="overload-action"
              title={isOverloadFinalized
                ? 'Show the variants this node can still become'
                : 'Narrow the ports to the resolved variant'}
              onclick={(event) => {
                event.stopPropagation()
                setOverloadFinalization(
                  isOverloadFinalized ? undefined : overloadCandidates[0]?.type
                )
              }}
              onmousedown={(event) => event.stopPropagation()}
            >
              {#if isOverloadFinalized}
                <RefreshIcon width="14px" height="14px" rotation={0} />
                Show variants
              {:else}
                <SuccessIcon width="14px" />
                Finalize
              {/if}
            </button>
          {:else if variantOptions.length > 0}
            <select
              class="overload-action nodrag"
              aria-label="Choose variant"
              title="Keep one variant; the connected nodes narrow to it"
              onchange={(event) =>
                setOverloadFinalization(event.currentTarget.value)}
              onmousedown={(event) => event.stopPropagation()}
            >
              <option value="" selected disabled>Choose variant</option>
              {#each variantOptions as option (option.type)}
                <option value={option.type}>{option.label}</option>
              {/each}
            </select>
          {/if}
        </div>
      {/if}
    </div>
    <div class="node-buttons">
      {#if configuration || hasLegacyParameterResource || ('selection_source' in data && data.selection_source)}
        <button
          class="node-button nodrag"
          title={configurationUnavailable ?? 'Configure node'}
          aria-label={`Configure ${nodeDisplayName}`}
          disabled={Boolean(configurationUnavailable)}
          onclick={openConfiguration}
        >
          <SettingsIcon width="20px" height="20px" />
        </button>
      {/if}
      {#if isNetworkNode}
        <button
          class="node-button"
          title="Open subnetwork"
          onclick={() => enterSubnetwork(id)}
        >
          <OpenIcon width="20px" height="20px" />
        </button>
        {#if data.type === TypeField.CORAL_NETWORK && !link}
          <button
            class="node-button"
            title="Explode subnetwork"
            onclick={handleExplodeSubnetwork}
          >
            <ExplosionIcon width="20px" height="20px" />
          </button>
        {/if}
      {:else}
        {#if vtkFile}
          <button
            class="node-button vtk-button"
            title="Open VTK file in visualizer"
            aria-label="Open VTK file in visualizer"
            onclick={() => openVtkFile(vtkFile)}
          >
            <CubeIcon width="20px" height="20px" />
          </button>
        {/if}
        <button
          class="node-button"
          title="Edit name"
          onclick={() => getModal(editNodeModalId)?.open()}
        >
          <EditIcon width="20px" height="20px" />
        </button>
      {/if}
      <button
        class="node-button"
        title="Show node definition"
        aria-label={`Show node definition for ${nodeDisplayName}`}
        onclick={(event) => {
          event.stopPropagation()
          definitionAnchor = event.currentTarget.getBoundingClientRect()
        }}
        onmousedown={(event) => event.stopPropagation()}
      >
        <InfoIcon width="20px" />
      </button>
      <button
        class="node-button"
        title="Delete"
        onclick={() => {
          graphHistoryState.checkpoint()
          removeNode(id)
        }}
      >
        <TrashIcon width="20px" height="20px" />
      </button>
    </div>
  </div>

  {#if data.inputs.length > 0 || data.outputs.length > 0}
    <!-- Each handle sits in its port row, so it stays level with its label -->
    <div
      class="port-columns"
      class:unlabelled={data.arguments.length === 0}
      style="--port-row-count: {portRowCount};"
    >
      {#each argumentPortRows.passthrough as row (row)}
        <div
          class="passthrough-guide"
          style="grid-row: {row + 1};"
          title="This input is forwarded to the matching output."
          aria-hidden="true"
        >
          <span>↔ passthrough</span>
        </div>
      {/each}

      {#each data.inputs as i, index (index)}
        {@const isValueInput = valueHandle === portName(data, 'inputs', index)}
        {@const groupEditor = groupEditors[index]}
        <div
          class="port-label input-port"
          style="grid-row: {(argumentPortRows.inputs[index] ?? index) + 1};"
        >
          <GroupPortHandle
            nodeId={id}
            id={portName(data, 'inputs', index)}
            type="target"
            position={Position.Left}
            portType={inputPortTypes(i, index).join(' | ')}
            className={isPassthroughArgument(i)
              ? 'passthrough-handle'
              : undefined}
            tooltip={isValueInput
              ? connectedValue?.tooltip
              : groupEditor?.connected?.tooltip}
          />
          {#if ['input', 'pass_through'].includes(data.arguments[i]?.connection_type)}
            <div class="input-label" title={groupInputLabels[index]?.title}>
              {groupEditor?.name ??
                groupInputLabels[index]?.label ??
                data.arguments[i].name}
            </div>
            {#if isValueInput}
              {@render literalField(literalEditor)}
            {:else}
              {#each inputPortTypes(i, index) as portType (portType)}
                <div class="input-type">
                  {displayTypeName(portType)}{groupEditor ? ' · optional' : ''}
                </div>
              {/each}
              {#if groupEditor}
                {@render literalField(groupEditor)}
              {/if}
            {/if}
          {/if}
        </div>
      {/each}

      {#each data.outputs as i, index (index)}
        {@const output =
          data.arguments.length > 0 ? outputPortInfo(i, index) : null}
        {@const selection = output ? configurationSelection(i) : null}
        {@const runtimePort = data.arguments[i]}
        {@const namedRuntimeValue = runtimePort?.port_id
          ? primitiveValues?.port_values?.[runtimePort.port_id]
          : undefined}
        {@const runtimeValue =
          namedRuntimeValue ?? primitiveValues?.output_value}
        <div
          class="port-label output-port"
          style="grid-row: {(argumentPortRows.outputs[index] ?? index) + 1};"
        >
          <GroupPortHandle
            nodeId={id}
            id={portName(data, 'outputs', index)}
            type="source"
            position={Position.Right}
            portType={output?.types.join(' | ') ?? ''}
            className={isPassthroughArgument(i)
              ? 'passthrough-handle'
              : undefined}
          />
          {#if output}
            {#if 'selection_source' in data && data.selection_source}
              <select
                class="output-choice nodrag"
                aria-label={output.name}
                value={valueForNode()}
                onmousedown={(event) => event.stopPropagation()}
                onchange={(event) => {
                  graphHistoryState.checkpoint()
                  updateNodeData(id, { value: event.currentTarget.value })
                }}
              >
                {#each data.choices ?? data.arguments[i]?.choices ?? [] as choice (choice)}
                  <option value={choice}>{choice}</option>
                {/each}
              </select>
            {:else if selection}
              <select
                class="output-choice nodrag"
                aria-label={output.name}
                value={selection.value}
                disabled={selection.input || selection.options.length === 0}
                onchange={(event) =>
                  saveConfigurationSelection(
                    selection.path,
                    event.currentTarget.value
                  )}
                onmousedown={(event) => event.stopPropagation()}
              >
                {#if !selection.options.includes(selection.value)}
                  <option value={selection.value} disabled
                    >Choose an option</option
                  >
                {/if}
                {#each selection.options as option (option)}
                  <option value={option}>{option}</option>
                {/each}
              </select>
            {:else}
              <div class="output-label" title={groupOutputLabels[index]?.title}>
                {groupOutputLabels[index]?.label ?? output.name}
              </div>
              {#if runtimePort?.runtime_value && runtimeValue !== undefined}
                <output
                  aria-label={namedRuntimeValue === undefined
                    ? 'Read JSON field result'
                    : output.name}>{String(runtimeValue)}</output
                >
              {/if}
            {/if}
            {#each output.types as portType (portType)}
              <div class="output-type">{displayTypeName(portType)}</div>
            {/each}
          {/if}
        </div>
      {/each}
    </div>
  {/if}

  <ConfigurationPorts {id} {data} />

  <!-- Literal input field: in the `value` port row, or below the ports for a node without one -->
  {#snippet literalField(field: typeof literalEditor)}
    <div class="value-row" class:nodrag={field.boolean}>
      {#if field.connected}
        <input
          type="text"
          aria-label={`Input value for ${field.name}`}
          title={field.connected.tooltip}
          value={field.connected.text}
          disabled
        />
      {:else if field.boolean}
        <ToggleSwitch
          size="small"
          checked={field.value === 'true'}
          ariaLabel={`Toggle ${field.name}`}
          title={`Toggle ${field.name}`}
          onchange={(event) => {
            graphHistoryState.checkpoint()
            field.update(
              (event.currentTarget as HTMLInputElement).checked
                ? 'true'
                : 'false'
            )
          }}
        />
      {:else}
        <!-- All other elementary constructors -->
        <!-- onfocus/onblur bracket the edit gesture so undo restores the pre-edit value -->
        <input
          type="text"
          aria-label={`Input value for ${field.name}`}
          class:is-invalid={field.invalid}
          aria-invalid={field.invalid}
          aria-describedby={unresolved.length
            ? 'file-warning-' + id
            : undefined}
          class:vtk-file-input={Boolean(vtkFile)}
          value={field.value}
          readonly={hasLegacyParameterResource}
          onfocus={() => graphHistoryState.begin()}
          onblur={() => graphHistoryState.commit()}
          oninput={(evt) => {
            field.update(evt.currentTarget.value)
          }}
        />
      {/if}
    </div>
  {/snippet}

  {#if isLiteral}
    {#if !valueHandle}
      {@render literalField(literalEditor)}
    {/if}
    {#if fileReferences?.choices.length}
      <select
        class="nodrag"
        aria-label="Insert connected File"
        onchange={(event) => {
          graphHistoryState.checkpoint()
          updateLiteralInput(event.currentTarget.value)
          event.currentTarget.selectedIndex = 0
        }}
      >
        <option value="" selected disabled>Use connected File…</option>
        {#each fileReferences.choices as { token, label } (token)}
          <option value={token}>{label}</option>
        {/each}
      </select>
    {/if}
    {#if referenceError}<small>{referenceError}</small>{/if}
    {#if unresolved.length}
      <small id={'file-warning-' + id}
        >Unresolved File reference: {unresolved.join(', ')}. Check the stage’s
        File connections.</small
      >
    {/if}
  {/if}
</div>

<EditNodeNameModal
  modalId={editNodeModalId}
  nodeId={id}
  currentName={nodeDisplayName}
/>

{#if definitionAnchor}
  <NodeDefinitionDialog
    name={nodeDisplayName}
    json={JSON.stringify(data, null, 2)}
    anchor={definitionAnchor}
    onclose={() => (definitionAnchor = undefined)}
  />
{/if}

<style>
  .custom-node {
    position: relative;
    padding: 15px;
    border-radius: 5px;
    background: var(--node-run-bg, var(--primary-color));
    border: 2px solid var(--border-color);
    min-width: 200px;
    transition:
      box-shadow 0.18s ease,
      border-color 0.18s ease,
      filter 0.18s ease,
      background-color 0.18s ease;
  }

  .custom-node[data-run-state] {
    --node-run-bg: var(--run-waiting-bg);
    --ternary-color: var(--run-text);
    --secondary-color: var(--run-secondary);
    color: var(--ternary-color);
    transition-property: box-shadow, border-color, filter;
  }

  .custom-node[data-run-state='running'] {
    --node-run-bg: var(--run-running-bg);
  }

  .custom-node[data-run-state='succeeded'] {
    --node-run-bg: var(--run-succeeded-bg);
  }

  .custom-node[data-run-state='failed'] {
    --node-run-bg: var(--run-failed-bg);
  }

  .run-status-description {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .run-status-spinner {
    position: absolute;
    inset-block-start: -0.6rem;
    inset-inline-end: 0.55rem;
    inline-size: 1rem;
    block-size: 1rem;
    padding: 0.12rem;
    border-radius: 50%;
    background: var(--node-run-bg);
    pointer-events: none;
  }

  .selected-node {
    border-color: var(--border-color-hover);
    box-shadow:
      0 0 0 3px color-mix(in srgb, var(--border-color) 28%, transparent),
      0 10px 24px color-mix(in srgb, var(--ternary-color) 14%, transparent);
    filter: saturate(1.06);
  }

  .node-header {
    margin-bottom: 1vh;
    display: flex;
    justify-content: space-between;
    gap: 1vw;
  }

  .node-labels {
    display: flex;
    min-width: 0;
    flex-direction: column;
  }

  .overload-status-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    margin-top: 4px;
  }

  .overload-status {
    --status-color: var(--ternary-color);
    padding: 1px 8px;
    border: 1px solid var(--status-color);
    border-radius: 999px;
    color: var(--status-color);
    font-size: 0.8rem;
    white-space: nowrap;
  }

  .overload-status[data-status='resolved'],
  .overload-status[data-status='finalized'] {
    --status-color: var(--status-ok-color);
  }

  .overload-status[data-status='finalized'] {
    background: color-mix(in srgb, var(--status-color) 15%, transparent);
  }

  .overload-status[data-status='invalid'] {
    --status-color: var(--status-error-color);
  }

  .overload-action {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 1px 8px;
    border: 1px solid var(--border-color);
    border-radius: 3px;
    background-color: var(--secondary-color);
    color: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .overload-action:hover {
    border-color: var(--border-color-hover);
  }

  .node-name {
    font-weight: bold;
    text-align: center;
    cursor: help;
    overflow-wrap: anywhere;
  }

  .node-buttons {
    display: flex;
    gap: 0.4vw;
  }

  .node-button {
    cursor: pointer;
    border: 1px solid var(--border-color);
    border-radius: 3px;
    padding: 1px;
    display: flex;
    align-items: center;
    align-self: flex-start;
    background-color: var(--secondary-color);
  }

  .node-button:hover {
    border: 1px solid var(--border-color-hover);
  }

  input[type='text'] {
    background-color: var(--secondary-color);
    border: 1px solid var(--border-color);
    border-radius: 4px;
    padding: 0.2rem 0.4rem;
    width: 100%;
    box-sizing: border-box;
  }

  input.is-invalid {
    border: 2px solid red;
  }

  .node-button:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .value-row {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }

  .value-row input[type='text'] {
    flex: 1;
    min-width: 0;
  }

  /* In the `value` port row the field is as wide as its content, so it sets
     neither its column's width nor, through the equal columns, the node's. */
  .input-port .value-row {
    margin-top: 0.25rem;
  }

  .input-port .value-row input[type='text'] {
    flex: 0 1 auto;
    width: auto;
    field-sizing: content;
    min-width: 8ch;
    max-width: 12rem;
    padding: 0.25rem 0.5rem;
  }

  input.vtk-file-input {
    background-color: var(--button-vtk-bg);
    border-color: var(--button-vtk-bg);
    color: var(--button-vtk-text);
    font-family: monospace;
  }

  input.vtk-file-input:focus {
    border-color: var(--button-vtk-hover);
    outline: 2px solid color-mix(in srgb, var(--button-vtk-bg) 35%, transparent);
  }

  /* Inputs, passthrough guides, outputs; the middle column is empty, so
     0 wide, on a node without passthrough rows. */
  .port-columns {
    display: grid;
    grid-template-columns:
      minmax(min-content, 1fr) auto
      minmax(min-content, 1fr);
    grid-template-rows: repeat(var(--port-row-count), minmax(3.5rem, auto));
    column-gap: 2vh;
  }

  /* Without a passthrough guide the empty middle column still has a gap on
     each side; together they make one 0.75rem gap. */
  .port-columns:not(:has(.passthrough-guide)) {
    column-gap: 0.375rem;
  }

  /* Literals have handles but no port labels */
  .port-columns.unlabelled {
    grid-template-rows: repeat(var(--port-row-count), 1.25rem);
  }

  /* A row fills its grid row and reaches over the node's padding (15px) and
     border (2px) on its handle's side, so the handle, centred at the row's
     edge, sits on the node border level with its label. */
  .port-label {
    position: relative;
    display: flex;
    min-width: 0;
    flex-direction: column;
    justify-content: center;
    padding-block: 0.25rem;
  }

  .input-port {
    grid-column: 1;
    margin-left: -17px;
    padding-left: 17px;
  }

  .output-port {
    grid-column: 3;
    margin-right: -17px;
    padding-right: 17px;
  }

  .passthrough-guide {
    grid-column: 2;
    align-self: center;
    display: flex;
    min-width: 7rem;
    align-items: center;
    gap: 0.5rem;
    pointer-events: none;
    color: color-mix(in srgb, var(--border-color-hover) 72%, transparent);
    font-size: 0.7rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .passthrough-guide::before,
  .passthrough-guide::after {
    flex: 1;
    min-width: 1.5rem;
    border-top: 2px dashed currentColor;
    content: '';
  }

  .passthrough-guide span {
    padding: 0.15rem 0.4rem;
    border: 1px solid currentColor;
    border-radius: 999px;
    background: var(--primary-color);
  }

  .input-label {
    font-weight: bold;
  }

  .input-type {
    font-family: monospace;
    font-size: smaller;
    white-space: nowrap;
  }

  .output-label {
    font-weight: bold;
    text-align: right;
  }

  .output-choice {
    width: 100%;
    padding: 0.2rem 0.4rem;
    border: 1px solid var(--border-color);
    border-radius: 4px;
    background-color: var(--secondary-color);
    color: inherit;
  }

  .output-choice:hover:not(:disabled) {
    border-color: var(--border-color-hover);
    cursor: pointer;
  }

  .output-type {
    font-family: monospace;
    font-size: smaller;
    text-align: right;
    white-space: nowrap;
  }

  :global(.passthrough-handle) {
    background: var(--border-color-hover);
    border-color: var(--border-color-hover);
  }
</style>
