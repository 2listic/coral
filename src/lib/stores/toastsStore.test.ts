import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toastState } from './toastsStore.svelte'

const duration = (value: string) => ({
  value,
  default_value: '',
  documentation: '',
})

describe('notification durations', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    for (const toast of toastState.current) toastState.dismiss(toast.id)
    toastState.useFrontendDurations({})
    vi.useRealTimers()
  })

  it('keeps the existing durations when frontend preferences are unset', () => {
    toastState.useFrontendDurations({
      'Success notification duration (s)': duration(''),
    })
    toastState.add({ message: 'MCP confirmation', timeout: 2200 })
    toastState.add({ message: 'Default success' })
    toastState.add({ message: 'Default error', type: 'error' })
    expect(toastState.current.map(({ timeout }) => timeout)).toEqual([
      2200, 5000, 10000,
    ])
  })

  it('uses the configured durations for timed confirmations and errors only', () => {
    toastState.useFrontendDurations({
      'Success notification duration (s)': duration('1'),
      'Error notification duration (s)': duration('2'),
    })
    toastState.add({ message: 'MCP confirmation', timeout: 2200 })
    toastState.add({ message: 'Error', type: 'error', timeout: 4100 })
    toastState.add({ message: 'Pinned error', type: 'error', timeout: 0 })
    toastState.add({ message: 'Warning', type: 'warning' })

    vi.advanceTimersByTime(1000)
    expect(toastState.current.map(({ message }) => message)).toEqual([
      'Error',
      'Pinned error',
      'Warning',
    ])
    vi.advanceTimersByTime(1000)
    expect(toastState.current.map(({ message }) => message)).toEqual([
      'Pinned error',
      'Warning',
    ])
    vi.advanceTimersByTime(8000)
    expect(toastState.current.map(({ message }) => message)).toEqual([
      'Pinned error',
    ])
  })
})
