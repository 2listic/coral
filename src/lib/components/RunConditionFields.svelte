<script lang="ts">
  import type { RunCondition, ParameterExposure } from '../types/nodeTypes'
  import type { ParameterTree } from '../types/parameterTypes'
  import { conditionFields } from '../parameters/runCondition'

  let {
    condition,
    parameters,
    exposures,
    onchange,
  }: {
    condition: RunCondition | null
    parameters: ParameterTree
    exposures: ParameterExposure[]
    onchange: (_condition: RunCondition | null) => void
  } = $props()

  const fields = $derived(conditionFields(parameters, exposures))
  const selected = $derived(
    fields.find(
      (field) => JSON.stringify(field.path) === JSON.stringify(condition?.path)
    )
  )

  function choose(field: (typeof fields)[number] | undefined) {
    onchange(
      field
        ? {
            path: [...field.path],
            equals:
              field.choices && !field.choices.includes(field.value)
                ? (field.choices[0] ?? '')
                : field.value,
          }
        : { path: [], equals: '' }
    )
  }
</script>

<section aria-label="Execution condition">
  <label
    ><input
      type="checkbox"
      checked={condition !== null}
      disabled={!condition && !fields.length}
      onchange={(event) =>
        event.currentTarget.checked ? choose(undefined) : onchange(null)}
    />
    Only run when</label
  >
  {#if condition}
    <label
      >Parameter
      <select
        aria-label="Condition parameter"
        value={selected ? JSON.stringify(selected.path) : ''}
        onchange={(event) =>
          choose(
            fields.find(
              (field) =>
                JSON.stringify(field.path) === event.currentTarget.value
            )
          )}
      >
        <option value="" disabled
          >{condition.path.length
            ? 'Missing parameter: ' + condition.path.join(' / ')
            : 'Choose a parameter'}</option
        >
        {#each fields as field (JSON.stringify(field.path))}
          <option value={JSON.stringify(field.path)}
            >{field.path.join(' / ')}</option
          >
        {/each}
      </select>
    </label>
    {#if selected}
      <label
        >Equals
        {#if selected.choices}
          <select
            aria-label="Condition value"
            value={condition.equals}
            onchange={(event) =>
              onchange({
                path: selected.path,
                equals: event.currentTarget.value,
              })}
          >
            {#if !selected.choices.includes(condition.equals)}
              <option value={condition.equals} disabled
                >Choose an accepted value</option
              >
            {/if}
            {#each selected.choices as choice (choice)}<option value={choice}
                >{choice}</option
              >{/each}
          </select>
        {:else}
          <input
            aria-label="Condition value"
            value={condition.equals}
            oninput={(event) =>
              onchange({
                path: selected.path,
                equals: event.currentTarget.value,
              })}
          />
        {/if}
      </label>
    {/if}
  {/if}
</section>

<style>
  section,
  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  section {
    flex-wrap: wrap;
    padding: 0.6rem 1rem;
    border-bottom: 1px solid var(--border-color);
  }
  input,
  select {
    font: inherit;
    max-width: 100%;
  }
</style>
