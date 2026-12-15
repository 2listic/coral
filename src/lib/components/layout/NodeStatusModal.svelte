<script lang="ts">
  import Modal, { getModal } from './Modal.svelte'
  import Button from './Button.svelte'
  import SuccessIcon from '../icons/SuccessIcon.svelte'
  import ErrorIcon from '../icons/ErrorIcon.svelte'
  import {
    outcomeLabels,
    type NodeRunStatus,
  } from '../../types/executionService'

  interface Props {
    modalId: string
    nodes: Record<string, NodeRunStatus>
    isJobTerminal?: boolean
    title?: string
    onClose?: () => void
  }

  let {
    modalId,
    nodes,
    isJobTerminal = false,
    title = 'Nodes Execution Status',
    onClose,
  }: Props = $props()

  const labels = {
    queued: 'Waiting',
    running: 'Running',
    succeeded: 'Succeeded',
    failed: 'Failed',
    cancelled: 'Cancelled',
    skipped: 'Skipped',
  }

  const handleClose = () => {
    getModal(modalId)?.close()
  }
</script>

<Modal id={modalId} size="sm" {onClose}>
  <div class="status-modal">
    <h2>{title}</h2>
    <div class="status-list">
      {#each Object.entries(nodes) as [key, node] (key)}
        <div class="status-row" title={node.error?.message}>
          <span class="node-id">
            {#each node.node_path ?? [key] as part, index (index)}
              {#if index}<span class="id-separator">→</span>{/if}
              <span class="id-part">{part}</span>
            {/each}
          </span>
          <span
            class="status-badge"
            class:failed={node.state === 'failed'}
            class:running={node.state === 'running'}
          >
            {#if node.state === 'succeeded'}<SuccessIcon width="16px" />{/if}
            {#if node.state === 'failed'}<ErrorIcon width="16px" />{/if}
            {node.outcome
              ? outcomeLabels[node.outcome]
              : node.reused
                ? 'Reused'
                : labels[node.state]}
          </span>
        </div>
      {:else}
        <div class="empty-state">
          <div class="empty-state-copy">
            {#if isJobTerminal}
              <strong>No node ever started</strong>
            {:else}
              <strong>No nodes have reported yet</strong>
            {/if}
          </div>
        </div>
      {/each}
    </div>
    <div class="actions">
      <Button size="small" onclick={handleClose}>Close</Button>
    </div>
  </div>
</Modal>

<style>
  .status-modal {
    padding: 1vh;
  }
  .status-modal h2 {
    margin: 0 0 1vh 0;
    text-align: center;
  }
  .status-list {
    max-height: 50vh;
    overflow-y: auto;
    padding: 0 4vh;
  }
  .status-row {
    display: flex;
    justify-content: space-between;
    padding: 0.3vh 0.5vh;
    border-bottom: 1px solid var(--border-color);
  }
  .node-id {
    display: flex;
    align-items: center;
    gap: 0.5em;
  }
  .empty-state {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2vh 0;
  }
  .empty-state-copy {
    max-width: 28rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    text-align: center;
  }
  /* .id-part {
    font-weight: 500;
  }
  .id-separator {
    font-size: 0.9em;
    padding: 0 0.1em;
  } */
  .status-badge {
    display: flex;
    align-items: center;
    gap: 0.4em;
  }
  .failed {
    color: var(--button-delete-bg);
  }
  .running {
    animation: pulse 1.5s ease-in-out infinite;
  }
  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.4;
    }
  }
  .actions {
    display: flex;
    justify-content: center;
    margin-top: 1vh;
  }
</style>
