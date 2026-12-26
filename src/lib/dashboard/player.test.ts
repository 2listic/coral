import { expect, it } from 'vitest'
import { displayNumber, minimumGridWidth } from './player'
import type { DashboardPanel } from './model'
import { dashboardDefaults } from '../parameters/frontendPreferenceDefaults'
import { configurationProblems } from '../parameters/configurationSchema'
import { frontendDefaults } from '../../../electron/utils/frontendDefaults'
import schema from '../../../schemas/desktop/frontend-settings.schema.json'

it('scales the width needed by the authored spans without changing their positions', () => {
  const panels: DashboardPanel[] = [
    {
      id: 'figure',
      grid: { x: 8, y: 0, w: 4, h: 6 },
      items: [
        {
          id: 'map',
          kind: 'image',
          source: { node_path: ['1'], name: 'map.png' },
        },
      ],
    },
    { id: 'controls', items: [{ id: 'start', kind: 'run_controls' }] },
  ]
  const before = structuredClone(panels)
  expect(minimumGridWidth(panels, 'Scientific', 1)).toBe(1200)
  expect(minimumGridWidth(panels, 'Compact', 1)).toBe(1050)
  expect(minimumGridWidth(panels, 'Presentation', 1.2)).toBe(1620)
  expect(panels).toEqual(before)
})

it('preserves non-numbers and uses multiples of three for engineering notation', () => {
  expect(displayNumber('007', 'Scientific')).toBe('007')
  expect(displayNumber(false, 'Decimal')).toBe('false')
  expect(displayNumber(0.708333, 'Automatic')).toBe('0.708333')
  expect(displayNumber(1e-8, 'Decimal')).toBe('0.00000001')
  expect(displayNumber(0.708333, 'Scientific')).toBe('7.08333e-1')
  expect(displayNumber(0.708333, 'Engineering')).toBe('708.333e-3')
  expect(displayNumber(-12345, 'Engineering')).toBe('-12.345e3')
  expect(displayNumber(0, 'Engineering')).toBe('0e0')
})

it('accepts existing desktop profiles and checks every dashboard setting', () => {
  const settings = frontendDefaults()
  expect(settings.Dashboard).toEqual(dashboardDefaults())
  delete settings.Dashboard
  expect(configurationProblems(settings, schema)).toEqual([])
  for (const key of Object.keys(dashboardDefaults()) as (keyof ReturnType<
    typeof dashboardDefaults
  >)[]) {
    settings.Dashboard = dashboardDefaults()
    settings.Dashboard[key].value = 'unknown'
    expect(configurationProblems(settings, schema).length).toBeGreaterThan(0)
  }
  for (const [scale, valid] of [
    ['79', false],
    ['80', true],
    ['100', true],
    ['150', true],
    ['151', false],
  ] as const) {
    settings.Dashboard = dashboardDefaults()
    settings.Dashboard['Font scale'].value = scale
    expect(configurationProblems(settings, schema).length === 0).toBe(valid)
  }
})
