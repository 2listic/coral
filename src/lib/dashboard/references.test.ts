import { expect, it } from 'vitest'
import type { WorkflowDocument } from '../types/executionService'
import type { DashboardDocument } from './model'
import {
  dashboardArtifactKey,
  dashboardNodeReferenceDiagnostics,
  dashboardReferenceDiagnostics,
  newDashboardReferenceError,
} from './references'

it('distinguishes an occupied parameter, an incompatible widget and an unreported output', () => {
  const flag = ['flag']
  const source = { node_path: ['producer'], name: 'series.csv' }
  const workflow: WorkflowDocument = {
    workflow: {
      nodes: {
        0: { type: 'solver', stable_id: 'producer' },
        1: {
          type: 'solver',
          stable_id: 'consumer',
          configuration: {
            flag: {
              value: 'true',
              default_value: 'true',
              documentation: '',
              pattern_description: '[Bool]',
            },
          },
          configuration_exposures: {
            exposures: [
              {
                path: flag,
                input_port_id: 'flag',
                type: 'bool',
                input: true,
                output: false,
              },
            ],
          },
        },
      },
      edges: {
        0: {
          source: 0,
          target: 1,
          target_handle: 'flag',
        },
      },
    },
  }
  const layout: DashboardDocument = {
    version: 1,
    default_view: 'main',
    views: {
      main: {
        name: 'Main',
        panels: [
          {
            id: 'data',
            items: [
              {
                id: 'flag',
                kind: 'toggle',
                destination: {
                  node_path: ['consumer'],
                  configuration_path: flag,
                },
              },
              { id: 'video', kind: 'video', source },
              {
                id: 'plot',
                kind: 'csv_plot',
                source,
                x_column: 'time',
                y_columns: ['value'],
              },
            ],
          },
        ],
      },
    },
  }
  const definition = () => undefined
  const diagnose = (artifacts?: Set<string>) =>
    dashboardReferenceDiagnostics(layout, workflow, definition, artifacts)
  expect(diagnose().map(({ code, severity }) => [code, severity])).toEqual([
    ['dashboard_input_occupied', 'error'],
    ['invalid_dashboard_type', 'error'],
    ['dashboard_output_pending', 'pending'],
  ])
  expect(diagnose(new Set()).at(-1)).toMatchObject({
    code: 'dashboard_output_missing',
    severity: 'unavailable',
    item_id: 'plot',
  })
  expect(diagnose(new Set([dashboardArtifactKey(source)]))).toHaveLength(2)
  expect(newDashboardReferenceError(diagnose(), diagnose())).toBeUndefined()
  expect(
    dashboardNodeReferenceDiagnostics(layout, (path) =>
      path.at(0) === 'producer' ? 'unresolved' : 'missing'
    ).map(({ code }) => code)
  ).toEqual([
    'unknown_dashboard_node',
    'unresolved_dashboard_link',
    'unresolved_dashboard_link',
  ])
})
