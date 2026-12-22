<script lang="ts">
  import { Handle, Position } from '@xyflow/svelte'
  import './group-port-handle.css'
  import {
    getGroupExposure,
    groupPortLock,
    setGroupExposure,
  } from '../../graph/groupExposure'
  import { edgeHandle, widgetHandle } from '../../graph/handleIds'
  import { isShareableGroupOutput } from '../../graph/networkNode'
  import { getEdges, getNodes, setNodes } from '../../stores/nodes.svelte'
  import {
    graphHistoryState,
    graphStackState,
  } from '../../stores/graphStack.svelte'
  import { configurationInputPath } from '../../parameters/parameterPorts'
  import type { NodeDefinitions } from '../../types/nodeTypes'

  let {
    nodeId,
    id,
    type,
    position,
    portType,
    className,
    tooltip,
  }: {
    nodeId: string
    id: string
    type: 'source' | 'target'
    position: Position
    portType: string
    className?: string
    tooltip?: string
  } = $props()

  const context = $derived(graphStackState.getTopContext())
  const node = $derived(getNodes().find((item) => item.id === nodeId))
  const nodeData = $derived(node?.data as NodeDefinitions | undefined)
  const direction = $derived(type === 'source' ? 'outputs' : 'inputs')
  const locked = $derived(
    node && groupPortLock(context?.lockedGroupPorts, node, id, direction)
  )
  const used = $derived(
    getEdges().filter(
      (edge) => edge[type] === nodeId && edgeHandle(edge, type) === id
    ).length
  )
  // Inside a CORAL stage only inputs bound to a configuration value can become stage inputs.
  const stageInput = $derived(
    Boolean(
      context?.forwardsConfigurationInputs &&
        type === 'target' &&
        nodeData &&
        configurationInputPath(nodeData, id) !== undefined
    )
  )
  const togglable = $derived(Boolean(context?.explicitGroup) || stageInput)
  const blockedByInternalEdge = $derived(
    togglable &&
      nodeData &&
      (type === 'source'
        ? !isShareableGroupOutput(nodeData, id, used)
        : used > 0)
  )
  const reason = $derived(
    locked !== undefined
      ? 'Already connected or exposed on the parent canvas.'
      : blockedByInternalEdge
        ? 'This port has no remaining capacity for an external connection.'
        : undefined
  )
  const exposed = $derived(
    Boolean(
      node &&
        !blockedByInternalEdge &&
        getGroupExposure(node, id, direction) !== undefined
    )
  )
  const showExposure = $derived(
    Boolean(context?.explicitGroup || context?.forwardsConfigurationInputs)
  )

  function toggle(event: MouseEvent | KeyboardEvent) {
    if (!togglable) return
    event.stopPropagation()
    event.preventDefault()
    if (!node || !nodeData || reason) return
    graphHistoryState.checkpoint()
    const externalId = JSON.stringify([nodeData.stable_id ?? nodeId, id])
    setNodes(
      getNodes().map((item) =>
        item.id === nodeId
          ? setGroupExposure(
              item,
              id,
              exposed ? undefined : externalId,
              direction
            )
          : item
      )
    )
  }
</script>

<Handle
  id={widgetHandle(id)}
  {type}
  {position}
  class={[
    className,
    showExposure && (exposed ? 'group-port-exposed' : 'group-port-internal'),
  ]}
  title={showExposure
    ? [
        exposed ? 'Exposed on parent' : 'Internal port',
        `ID: ${id}`,
        `Type: ${portType}`,
        tooltip,
        togglable ? (reason ?? 'Double-click to change exposure.') : undefined,
      ]
        .filter(Boolean)
        .join('\n')
    : tooltip}
  aria-label={showExposure
    ? `${exposed ? 'Exposed' : 'Internal'} port ${id}, ${portType}`
    : undefined}
  tabindex={togglable ? 0 : undefined}
  ondblclick={toggle}
  onkeydown={(event) => {
    if (event.key === 'Enter' || event.key === ' ') toggle(event)
  }}
/>
