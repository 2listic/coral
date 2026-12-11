<script lang="ts">
  import { tick } from 'svelte'
  import type { WorkflowDocument } from '../types/executionService'
  import { workflowService } from '../stores/workflowService.svelte'
  import { dashboardFields } from '../parameters/dashboardFields'
  import Button from './layout/Button.svelte'

  let dialog: HTMLDialogElement
  let workflow = $state.raw<WorkflowDocument>()
  let title = $state('')
  let runId = $state('')
  let pending = $state(false)
  let error = $state('')
  const groups = $derived(workflow ? dashboardFields(workflow) : [])
  const run = $derived(workflowService.getRun(runId))
  const states = $derived(Object.values(run?.nodes ?? {}))
  const finished = $derived(
    states.filter((node) =>
      ['succeeded', 'skipped', 'failed', 'cancelled'].includes(node.state)
    ).length
  )

  /** Open a fresh run draft for the current root workflow. */
  export async function open(source: WorkflowDocument, label: string) {
    // The symbol-keyed saved document carries signatures and extension metadata.
    // Only the editable graph needs a private copy.
    workflow = { ...source, workflow: structuredClone(source.workflow) }
    title = label
    error = ''
    await tick()
    dialog.showModal()
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (!workflow || pending || !workflowService.operations.includes('submit'))
      return
    pending = true
    error = ''
    try {
      const result = await workflowService.submit(workflow)
      runId = result.run_id
    } catch (reason) {
      error = reason instanceof Error ? reason.message : String(reason)
    } finally {
      pending = false
    }
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="dashboard-title"
  onkeydown={(event) => event.stopPropagation()}
>
  <header>
    <div>
      <p>Workflow dashboard</p>
      <h1 id="dashboard-title">{title}</h1>
    </div>
    <Button onclick={() => dialog.close()}>Back to editor</Button>
  </header>
  <div class="columns">
    <form onsubmit={submit}>
      <h2>Run inputs</h2>
      {#key workflow}
        {#each groups as group (group.key)}
          <fieldset disabled={pending}>
            <legend>{group.name}</legend>
            {#each group.fields as field (field.key)}
              <label>
                <span>{field.label}</span>
                {#if field.kind === 'boolean'}
                  <input
                    type="checkbox"
                    checked={field.leaf.value === 'true'}
                    onchange={(event) =>
                      (field.leaf.value = String(event.currentTarget.checked))}
                  />
                {:else if field.kind === 'selection'}
                  <select
                    value={field.leaf.value}
                    required
                    onchange={(event) =>
                      (field.leaf.value = event.currentTarget.value)}
                  >
                    {#if !field.choices.includes(field.leaf.value)}
                      <option value="" selected disabled
                        >Choose an option</option
                      >
                    {/if}
                    {#each field.choices as option (option)}
                      <option value={option}>{option}</option>
                    {/each}
                  </select>
                {:else if field.kind === 'integer' || field.kind === 'number'}
                  <input
                    type="number"
                    value={field.leaf.value}
                    required
                    step={field.kind === 'integer' ? 1 : 'any'}
                    min={field.leaf.editor?.minimum}
                    max={field.leaf.editor?.maximum}
                    oninput={(event) =>
                      (field.leaf.value = event.currentTarget.value)}
                  />
                {:else}
                  <input
                    type="text"
                    value={field.leaf.value}
                    oninput={(event) =>
                      (field.leaf.value = event.currentTarget.value)}
                  />
                {/if}
              </label>
            {/each}
          </fieldset>
        {:else}
          <p>This workflow has no exposed inputs to edit here.</p>
        {/each}
      {/key}
      {#if workflowService.operations.includes('submit')}
        <Button type="submit" variant="action" disabled={pending}
          >{pending ? 'Submitting…' : 'Start run'}</Button
        >
      {:else}
        <p>Workflow submission is unavailable on the current backend.</p>
      {/if}
      {#if error}<p role="alert">{error}</p>{/if}
    </form>
    <section aria-labelledby="run-heading">
      <h2 id="run-heading">Last dashboard run</h2>
      <div role="status">
        {#if run}
          <strong>{run.state}</strong>
          <p><code>{run.run_id}</code></p>
          {#if states.length}
            <progress
              value={finished}
              max={states.length}
              aria-label="Nodes finished"
            ></progress>
            <p>{finished} of {states.length} nodes finished</p>
          {/if}
          {#if run.error}<p>{run.error.message}</p>{/if}
        {:else}
          <p>No run submitted from this dashboard.</p>
        {/if}
      </div>
    </section>
  </div>
</dialog>

<style>
  dialog {
    box-sizing: border-box;
    inset: 0;
    width: 100vw;
    height: 100vh;
    max-width: none;
    max-height: none;
    margin: 0;
    border: 0;
    padding: clamp(1.25rem, 5vw, 4rem);
    color: var(--ternary-color);
    background: var(--surface-color);
  }
  header,
  .columns {
    max-width: 70rem;
    margin-inline: auto;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    margin-bottom: 2rem;
  }
  header p {
    margin: 0 0 0.4rem;
  }
  h1,
  h2,
  p {
    overflow-wrap: anywhere;
  }
  h1,
  h2 {
    margin: 0;
  }
  h1 {
    font-size: clamp(1.5rem, 3vw, 2.4rem);
  }
  h2 {
    font-size: 1.15rem;
    margin-bottom: 1.2rem;
  }
  .columns {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    align-items: start;
    gap: 1.25rem;
  }
  form,
  section {
    background: var(--primary-color);
    padding: 1.5rem;
    border: 1px solid var(--border-color);
    border-radius: 0.65rem;
  }
  fieldset {
    margin: 0 0 1.25rem;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    font-weight: 600;
    margin-bottom: 0.5rem;
  }
  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding-block: 0.45rem;
  }
  label span {
    overflow-wrap: anywhere;
  }
  input:not([type='checkbox']),
  select {
    background: var(--primary-color);
    border: 1px solid var(--border-color);
    border-radius: 0.3rem;
    padding: 0.4rem;
    width: 52%;
    min-width: 0;
    box-sizing: border-box;
  }
  progress {
    width: 100%;
  }
  @media (max-width: 720px) {
    .columns {
      grid-template-columns: 1fr;
    }
  }
</style>
