<script lang="ts">
  import type { DashboardInputControl } from '../dashboard/model'
  import {
    validSliderRange,
    type DashboardField,
  } from '../parameters/dashboardFields'
  import ToggleSwitch from './layout/ToggleSwitch.svelte'

  let {
    control,
    field,
    disabled,
  }: {
    control: DashboardInputControl
    field?: DashboardField
    disabled: boolean
  } = $props()

  let value = $state<string>()
  const displayValue = $derived(value ?? field?.leaf.value ?? '')
  const label = $derived(control.label ?? field?.label)

  function updateValue(next: string) {
    if (!field) return
    field.leaf.value = next
    value = next
  }
</script>

{#if field && control.kind === 'slider' && validSliderRange(field, control.start, control.end)}
  <label class="range-control">
    <span>{label}</span>
    <input
      type="range"
      min={control.start}
      max={control.end}
      step={field.kind === 'integer' ? 1 : 'any'}
      value={displayValue}
      {disabled}
      oninput={(event) => updateValue(event.currentTarget.value)}
    />
  </label>
  <output aria-hidden="true">{displayValue}</output>
{:else if field?.kind === 'boolean' && control.kind === 'toggle'}
  <ToggleSwitch
    {label}
    checked={displayValue === 'true'}
    {disabled}
    onchange={(event) =>
      updateValue(String((event.currentTarget as HTMLInputElement).checked))}
  />
{:else}
  <p>
    {label ?? (control.kind === 'slider' ? 'Slider' : 'Switch')}: input
    unavailable.
  </p>
{/if}

<style>
  .range-control {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  :global(.dashboard-view) .range-control {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  :global(.dashboard-view) output {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  input {
    flex: 1;
    min-width: 0;
  }
</style>
