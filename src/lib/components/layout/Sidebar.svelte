<script lang="ts">
  import { nodeColor } from '../colors'
  import {
    getAvailableNodes,
    getStoredNetworkNodes,
    removeNetworkNode,
  } from '../../stores/registryStore.svelte'
  import { dndNodeDataState } from '../../stores/dndStore.svelte'
  import {
    HIDDEN_SIDEBAR_NODE_TYPES,
    type NodeType,
    type NodeDefinitions,
    type SubGraphNodeDefinition,
  } from '../../types/nodeTypes'
  import { embeddedRegistry } from '../../registry/registryValidator'
  import { returnNodeName } from '../../graph/canvasNodeUtils'
  import {
    buildNodePalette,
    type NodePaletteTile,
  } from '../../registry/overloadResolution'
  import { fade } from 'svelte/transition'
  import { sideBarState } from '../../stores/sidebar.svelte'
  import { toastState } from '../../stores/toastsStore.svelte'
  import { workflowService } from '../../stores/workflowService.svelte'
  import DualisticActivity from './DualisticActivity.svelte'

  let isMouseOver = $state(false)
  const showNodeNames = $derived(isMouseOver || sideBarState.isExpanded)

  const availableNodes = $derived(getAvailableNodes())
  const storedNetworkNodes = $derived(getStoredNetworkNodes())

  let searchQuery = $state('')
  const filteredAvailableNodes = $derived(
    availableNodes?.filter((node) => {
      if (node.hidden) return false
      if (
        HIDDEN_SIDEBAR_NODE_TYPES.includes(node.node_type) &&
        !embeddedRegistry(node)
      )
        return false
      const query = searchQuery.toLowerCase()
      return [
        node.type,
        node.operation,
        node.display_name,
        node.palette_section,
        node.palette_subsection,
        node.variant_name,
        node.class_name,
        node.method_name,
        node.overload_group,
        node.description,
      ]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query))
    }) ?? []
  )
  const paletteItems = $derived(buildNodePalette(filteredAvailableNodes))

  const onDragStart = (event: DragEvent, node: NodeDefinitions) => {
    if (!event.dataTransfer) {
      return
    }
    dndNodeDataState.current = node
    event.dataTransfer.effectAllowed = 'move'
  }

  const returnNodeColor = (nodeTypeName: NodeType) => {
    return nodeColor(nodeTypeName)
  }

  const handleDelete = async (networkNodeName: string) => {
    try {
      await removeNetworkNode(networkNodeName)
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : `Failed to delete node ${networkNodeName}`
      toastState.add({ message: msg, type: 'error' })
      console.error(`Failed to delete node ${networkNodeName}`, msg)
    }
  }
</script>

<aside
  data-testid="sidebar"
  onmouseenter={() => (isMouseOver = true)}
  onmouseleave={() => (isMouseOver = false)}
>
  <div
    class="nodes-container"
    style:overflow-y={showNodeNames ? 'auto' : 'hidden'}
  >
    {#if storedNetworkNodes && storedNetworkNodes.length > 0}
      {#each storedNetworkNodes as Array<SubGraphNodeDefinition> as node (node)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          style="--borderColor: {returnNodeColor(node.node_type)}"
          class="node"
          data-testid="sidebar-node"
          data-node-type={node.node_type}
          ondragstart={(event) => onDragStart(event, node)}
          draggable={true}
        >
          {#if showNodeNames}
            <span transition:fade|global={{ duration: 250 }}>
              {returnNodeName(node)}
            </span>
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <svg
              class="close"
              onclick={() => handleDelete(node.name)}
              viewBox="0 0 12 12"
            >
              <circle cx="6" cy="6" r="6" />
              <line x1="3" y1="3" x2="9" y2="9" />
              <line x1="9" y1="3" x2="3" y2="9" />
            </svg>
          {/if}
        </div>
      {/each}
    {/if}
    {#if availableNodes}
      {#if showNodeNames}
        <input
          class="search-input"
          data-testid="sidebar-search"
          type="text"
          placeholder="Filter by type..."
          bind:value={searchQuery}
          transition:fade|global={{ duration: 250 }}
        />
      {/if}
      {#snippet paletteTile(tile: NodePaletteTile)}
        <div class="node-group">
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            style="--borderColor: {returnNodeColor(tile.node.node_type)}"
            class="node"
            data-testid="sidebar-node"
            data-node-type={tile.node.node_type}
            ondragstart={(event) => onDragStart(event, tile.node)}
            draggable={true}
          >
            {#if showNodeNames}
              <span transition:fade|global={{ duration: 250 }}>
                {tile.label}
              </span>
            {/if}
          </div>
        </div>
      {/snippet}
      {#each paletteItems as item (item.key)}
        {#if item.kind === 'class'}
          <section
            class="class-group"
            class:collapsed={!showNodeNames}
            data-testid="sidebar-node-class"
            data-class-name={item.label}
          >
            {#if showNodeNames}
              <div
                class="class-label"
                transition:fade|global={{ duration: 250 }}
              >
                {item.label}
              </div>
            {/if}
            {#each item.tiles as tile (tile.node.type)}
              {@render paletteTile(tile)}
            {/each}
            {#each item.subsections ?? [] as subsection (subsection.label)}
              <section
                class="class-group palette-subsection"
                class:collapsed={!showNodeNames}
                data-subsection-name={subsection.label}
              >
                {#if showNodeNames}
                  <div class="class-label subsection-label">
                    {subsection.label}
                  </div>
                {/if}
                {#each subsection.tiles as tile (tile.node.type)}
                  {@render paletteTile(tile)}
                {/each}
              </section>
            {/each}
          </section>
        {:else if item.kind === 'tile'}
          {@render paletteTile(item.tile)}
        {/if}
      {/each}
    {/if}
    {#if workflowService.paletteLoading}
      <div
        class="palette-activity"
        role="status"
        aria-label="Checking backend nodes"
      >
        <DualisticActivity size="1.25rem" />
      </div>
    {/if}
  </div>
</aside>

<style>
  aside {
    height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--background-color-secondary);
    font-size: 1rem;
  }

  .nodes-container {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    align-content: flex-start;
    padding-top: 10em;
    overflow-x: hidden;
    gap: 1rem;
    padding: 3.5rem 1rem 2rem 1rem;
    scrollbar-width: thin;
  }

  .palette-activity {
    display: flex;
    justify-content: center;
    width: 100%;
    padding-block: 0.25rem;
  }

  .node-group {
    display: contents;
  }

  .class-group {
    display: flex;
    width: 100%;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-start;
    gap: 0.75rem;
    padding: 0.35rem 0 0.75rem;
  }

  /* Collapsed tiles are wider than the narrow sidebar's content box: centre
     them like the ungrouped tiles, which the container centres. Without their
     labels the groups cannot be read, so tiles take the container's spacing. */
  .class-group.collapsed {
    justify-content: center;
    gap: 1rem;
    padding: 0;
  }

  .class-label {
    width: 100%;
    padding-left: 0.25rem;
    color: var(--ternary-color);
    font-weight: 600;
    text-align: left;
  }

  .palette-subsection {
    padding-block: 0.15rem;
  }

  .subsection-label {
    padding-left: 0.6rem;
    font-size: 0.88rem;
  }

  .search-input {
    width: 100%;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--ternary-color);
    border-radius: 4px;
    background: var(--background-color-secondary);
    color: var(--ternary-color);
    font-size: inherit;
    outline: none;
  }

  .search-input:focus {
    border-color: var(--border-color-hover);
  }

  .node {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
    margin: 0;
    border-radius: 5px;
    cursor: grab;
    border: 2px solid var(--borderColor, gray);
  }

  .node:hover {
    border-color: var(--border-color-hover);
  }

  .close {
    position: absolute;
    top: -10px;
    right: -10px;
    width: 20px;
    height: 20px;
    cursor: pointer;
    fill: var(--button-delete-bg);
    transition: transform 0.3s ease;
  }

  .close:hover {
    transform: scale(1.5);
  }

  .close line {
    stroke: var(--run-waiting-bg);
    stroke-width: 2;
  }
</style>
