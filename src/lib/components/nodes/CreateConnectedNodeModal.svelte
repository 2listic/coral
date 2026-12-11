<script lang="ts">
  /**
   * Modal shown when the user drops a connection onto empty canvas space and
   * multiple compatible node types exist. Lets the user pick the type and set
   * the node name before confirming creation.
   */
  import Modal from '../layout/Modal.svelte'
  import Button from '../layout/Button.svelte'
  import {
    type CompatibleNodeOption,
    compatibleNodeOptionLabel,
    returnNodeName,
  } from '../../graph/canvasNodeUtils'
  import { NodeType } from '../../types/nodeTypes'

  interface Props {
    modalId: string
    /** Compatible node options for the dangling connection. */
    options: CompatibleNodeOption[]
    /** Type string of the originating handle, shown as a hint. */
    sourceType: string
    /** Name suggested by the destination when linking a workflow input. */
    suggestedName?: string
    onCreate: (_option: CompatibleNodeOption, _name: string) => void
    onCancel: () => void
  }

  let {
    modalId,
    options,
    sourceType,
    suggestedName,
    onCreate,
    onCancel,
  }: Props = $props()

  // Composite key used as <select> value to uniquely identify an option even
  // when multiple node definitions share the same type (different handle indices).
  // eslint-disable-next-line svelte/prefer-writable-derived
  let selectedOptionId = $state('')
  let nodeName = $state('')

  // Network nodes share type === 'coral::Network', so use their unique name as identifier.
  // Standard nodes use type, which is their unique identifier.
  const optionId = (option: CompatibleNodeOption) =>
    option.nodeDefinition.node_type === NodeType.NETWORK
      ? `${option.nodeDefinition.name}-${option.handleId}`
      : `${option.nodeDefinition.type}-${option.handleId}`

  const optionDefaultNodeName = (option: CompatibleNodeOption): string =>
    suggestedName ?? returnNodeName(option.nodeDefinition)

  // Fires when `options` changes (i.e. modal opens with a new set of choices).
  // Resets selection to the first option.
  // The ternary guards against an empty array.
  $effect(() => {
    selectedOptionId = options[0] ? optionId(options[0]) : ''
  })

  // Fires when `selectedOptionId` changes. Syncs nodeName to the option's default.
  $effect(() => {
    const selectedOption = options.find(
      (option) => optionId(option) === selectedOptionId
    )
    if (selectedOption) {
      nodeName = optionDefaultNodeName(selectedOption)
    }
  })

  const handleCreate = () => {
    const selectedOption = options.find(
      (option) => optionId(option) === selectedOptionId
    )
    if (!selectedOption) {
      return
    }
    onCreate(selectedOption, nodeName.trim())
  }
</script>

<Modal id={modalId} size="sm" onClose={onCancel}>
  <div class="create-connected-node-form">
    <h2>Create Connected Node</h2>
    <p class="helper-text">
      Compatible with output type <code>{sourceType}</code>
    </p>

    <label for="connected-node-type">Node type</label>
    <select
      id="connected-node-type"
      bind:value={selectedOptionId}
      class="input-field"
    >
      {#each options as option (optionId(option))}
        <option value={optionId(option)}>
          {compatibleNodeOptionLabel(option)}
        </option>
      {/each}
    </select>

    <label for="connected-node-name">Node name</label>
    <input
      id="connected-node-name"
      type="text"
      bind:value={nodeName}
      class="input-field"
      placeholder="Enter node name"
    />

    <div class="button-container">
      <Button variant="action" onclick={handleCreate}>Create</Button>
    </div>
  </div>
</Modal>

<style>
  h2 {
    margin: 1.5rem 0 0.5rem;
    text-align: center;
  }

  .helper-text {
    margin: 0 0 1rem;
    text-align: center;
    opacity: 0.8;
  }

  .create-connected-node-form {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .input-field {
    padding: 1vh;
    border: 1px solid var(--ternary-color);
    border-radius: 8px;
    font-size: 1rem;
    background: var(--secondary-color);
  }

  .button-container {
    margin-top: 1vh;
    display: flex;
    gap: 1vh;
    justify-content: flex-end;
  }
</style>
