<script lang="ts">
  import { Handle, Position } from '@xyflow/svelte'
  import {
    directionFor,
    getGroupExposure,
    groupPortKey,
    setGroupExposure,
  } from '../../graph/groupExposure'
  import { edgeHandle, parameterHandlePath } from '../../graph/handleIds'
  import { isShareableGroupOutput, portId } from '../../graph/networkNode'
  import { getEdges, getNodes, setNodes } from '../../stores/nodes.svelte'
  import {
    graphHistoryState,
    graphStackState,
  } from '../../stores/graphStack.svelte'
  import { isForwardedConfigurationInput } from '../../parameters/parameterNodeCanvas'
  import type { NodeDefinitions } from '../../types/nodeTypes'

  let {
    nodeId,
    id,
    type,
    position,
    portType,
    className,
  }: {
    nodeId: string
    id: string
    type: 'source' | 'target'
    position: Position
    portType: string
    className?: string
  } = $props()

  const context = $derived(graphStackState.getTopContext())
  const node = $derived(getNodes().find((item) => item.id === nodeId))
  const nodeData = $derived(node?.data as NodeDefinitions | undefined)
  const stableId = $derived(nodeData && portId(nodeData, directionFor(id), id))
  const locked = $derived(
    node && context?.lockedGroupPorts?.[groupPortKey(node, id)]
  )
  const used = $derived(
    getEdges().filter(
      (edge) => edge[type] === nodeId && edgeHandle(edge, type) === id
    ).length
  )
  const blockedByInternalEdge = $derived(
    context?.explicitGroup &&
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
  const forwarded = $derived(
    Boolean(node && isForwardedConfigurationInput(node, id))
  )
  const forwardedOnParent = $derived(
    parameterHandlePath(id)?.path[0] === '$workflow' &&
      Boolean(
        nodeData && 'workflow_inputs' in nodeData && nodeData.workflow_inputs
      )
  )
  const exposed = $derived(
    forwarded ||
      forwardedOnParent ||
      Boolean(
        node &&
          !blockedByInternalEdge &&
          getGroupExposure(node, id) !== undefined
      )
  )
  const showExposure = $derived(
    context?.explicitGroup ||
      forwardedOnParent ||
      graphStackState.forwardsConfigurationInputs()
  )

  function toggle(event: MouseEvent | KeyboardEvent) {
    if (!context?.explicitGroup) return
    event.stopPropagation()
    event.preventDefault()
    if (!node || !nodeData || !stableId || reason) return
    graphHistoryState.checkpoint()
    const externalId = JSON.stringify([nodeData.stable_id ?? nodeId, stableId])
    setNodes(
      getNodes().map((item) =>
        item.id === nodeId
          ? setGroupExposure(item, id, exposed ? undefined : externalId)
          : item
      )
    )
  }
</script>

<Handle
  {id}
  {type}
  {position}
  class={[
    className,
    showExposure && (exposed ? 'group-port-exposed' : 'group-port-internal'),
  ]}
  title={showExposure
    ? [
        forwardedOnParent
          ? 'Exposed from child workflow'
          : exposed
            ? 'Exposed on parent'
            : 'Internal port',
        `ID: ${stableId ?? id}`,
        `Type: ${portType}`,
        forwarded
          ? 'Change exposure in the node configuration.'
          : context?.explicitGroup
            ? (reason ?? 'Double-click to change exposure.')
            : undefined,
      ]
        .filter(Boolean)
        .join('\n')
    : undefined}
  aria-label={showExposure
    ? `${exposed ? 'Exposed' : 'Internal'} port ${stableId ?? id}, ${portType}`
    : undefined}
  tabindex={context?.explicitGroup ? 0 : undefined}
  ondblclick={toggle}
  onkeydown={(event) => {
    if (event.key === 'Enter' || event.key === ' ') toggle(event)
  }}
/>

<style>
  :global(.svelte-flow__handle.group-port-exposed),
  :global(.svelte-flow__handle.group-port-internal) {
    pointer-events: auto;
  }

  :global(.svelte-flow__handle.group-port-exposed) {
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: #188445;
  }
  :global(.svelte-flow__handle.group-port-internal) {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #171717;
  }
</style>
