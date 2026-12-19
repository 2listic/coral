import type { DashboardPanel, DashboardView } from './model'

export const dashboardTemplates = {
  blank: 'Empty dashboard',
  execution_left: 'Execution on the left',
  execution_top: 'Execution on top',
} as const

export type DashboardTemplate = keyof typeof dashboardTemplates

export function templateDashboard(template: DashboardTemplate): DashboardView {
  const name = dashboardTemplates[template]
  if (template === 'blank') return { name, panels: [] }

  const left = template === 'execution_left'
  const controls: DashboardPanel = {
    id: 'execution',
    label: 'Execution',
    grid: left ? { x: 0, y: 0, w: 4, h: 8 } : { x: 0, y: 0, w: 12, h: 4 },
    items: [
      { id: 'controls', kind: 'run_controls' },
      { id: 'status', kind: 'run_status' },
    ],
  }
  const stages: DashboardPanel = {
    id: 'stages',
    label: 'Run stages',
    grid: left ? { x: 4, y: 0, w: 8, h: 4 } : { x: 6, y: 4, w: 6, h: 6 },
    items: [{ id: 'stages', kind: 'stages' }],
  }
  const inputs: DashboardPanel = {
    id: 'inputs',
    label: 'Run inputs',
    grid: left ? { x: 8, y: 4, w: 4, h: 6 } : { x: 0, y: 4, w: 6, h: 6 },
    items: [{ id: 'inputs', kind: 'inputs' }],
  }

  return {
    name,
    panels: left ? [controls, stages, inputs] : [controls, inputs, stages],
  }
}
