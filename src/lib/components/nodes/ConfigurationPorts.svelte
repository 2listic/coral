<script lang="ts">
  import { Position } from '@xyflow/svelte'
  import GroupPortHandle from './GroupPortHandle.svelte'
  import {
    isOverloadNodeDefinition,
    type NodeDefinitions,
  } from '../../types/nodeTypes'

  import {
    groupExposuresBySection,
    parameterPortId,
    nodeParameterExposures,
    parameterPathLabel,
    parameterPortCoralType,
  } from '../../parameters/parameterPorts'

  let { id, data }: { id: string; data: NodeDefinitions } = $props()

  let exposures = $derived(
    isOverloadNodeDefinition(data) ? [] : nodeParameterExposures(data)
  )
  let sections = $derived(groupExposuresBySection(exposures))
</script>

{#each sections as group (JSON.stringify(group.section))}
  {#if group.section.length > 0}
    <div class="section">{parameterPathLabel(group.section)}</div>
  {/if}
  {#each group.exposures as exposure (JSON.stringify(exposure.path))}
    <div class="row" title={parameterPathLabel(exposure.path)}>
      {#if exposure.input}
        <GroupPortHandle
          nodeId={id}
          id={parameterPortId(exposure, 'input')}
          type="target"
          position={Position.Left}
          className="parameter-handle"
          portType={parameterPortCoralType(exposure.type)}
        />
      {/if}
      <span class="entry"
        >{exposure.input_name ??
          exposure.output_name ??
          exposure.path.at(-1)}</span
      >
      <span class="entry-type">{parameterPortCoralType(exposure.type)}</span>
      {#if exposure.output}
        <GroupPortHandle
          nodeId={id}
          id={parameterPortId(exposure, 'output')}
          type="source"
          position={Position.Right}
          className="parameter-handle"
          portType={parameterPortCoralType(exposure.type)}
        />
      {/if}
    </div>
  {/each}
{/each}

<style>
  :global(.parameter-handle) {
    background: var(--button-action-bg);
    border-color: var(--button-action-hover);
  }

  /* Rows span the node's padding (15px) and border (2px), so a handle,
     placed at the row's edge, sits on the node border like any other. */
  .row {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin: 0 -17px;
    padding: 0.2rem 17px;
    font-size: 0.8rem;
  }

  .section {
    margin-top: 0.4rem;
    padding-top: 0.25rem;
    border-top: 1px solid var(--border-color);
    font-size: 0.75rem;
    opacity: 0.7;
  }

  .entry {
    font-weight: bold;
  }

  .entry-type {
    font-family: monospace;
    font-size: smaller;
  }
</style>
