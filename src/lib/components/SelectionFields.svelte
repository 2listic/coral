<script lang="ts">
  import Button from './layout/Button.svelte'
  import type { SelectionValue } from '../parameters/selectionValue'

  let {
    selection,
    onEdit,
  }: { selection: SelectionValue; onEdit?: () => void } = $props()
</script>

<fieldset>
  <legend>Choices</legend>
  {#each selection.choices as choice, index (index)}
    <div class="choice">
      <input
        aria-label={`Choice ${index + 1}`}
        value={choice}
        oninput={(event) => {
          const value = event.currentTarget.value
          if (selection.value === choice) selection.value = value
          selection.choices[index] = value
          onEdit?.()
        }}
      />
      <Button
        size="small"
        title={`Remove choice ${index + 1}`}
        onclick={() => {
          selection.choices.splice(index, 1)
          if (!selection.choices.includes(selection.value))
            selection.value = selection.choices[0] ?? ''
          onEdit?.()
        }}>Remove</Button
      >
    </div>
  {/each}
  <Button
    size="small"
    onclick={() => {
      selection.choices.push('')
      onEdit?.()
    }}>Add choice</Button
  >
  <label
    >Selected value
    <select bind:value={selection.value} onchange={() => onEdit?.()}>
      {#each selection.choices as choice, index (index)}
        <option value={choice}>{choice}</option>
      {/each}
    </select>
  </label>
</fieldset>

<style>
  fieldset {
    display: grid;
    gap: 0.5rem;
    border: 0;
    margin: 0;
    padding: 1rem;
    max-width: 32rem;
  }
  legend {
    font-weight: bold;
  }
  .choice,
  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  /* The global rule sets only the text colour, so the background must follow
     the theme too, or dark mode shows light text on the browser's white. */
  input,
  select {
    flex: 1;
    min-width: 0;
    font: inherit;
    padding: 0.25rem 0.4rem;
    background: var(--primary-color);
    color: var(--ternary-color);
    border: 1px solid var(--xy-edge-stroke, #555);
    border-radius: 3px;
  }
</style>
