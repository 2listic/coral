import {
  importSubnetworkDashboard,
  linkedDashboardEdits,
  type SubnetworkDashboardTemplate,
} from './templates'
import { expect, it } from 'vitest'
import { dashboardInputControlsError } from './layout'
import { dashboardOutputSections } from './workflowPorts'
import {
  ConnectionType,
  NodeType,
  Type,
  TypeField,
  type LeanNodes,
} from '../types/nodeTypes'
import {
  canLinkDashboard,
  declaredArtifacts,
  type DashboardDocument,
} from './model'

it('reads an exposed artifact from its nested producer', () => {
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern_description: '[Anything]',
  })
  const file = (name: string, output: boolean, path: string) => ({
    type: TypeField.ORCHESTRATOR_LOCAL_FILE,
    name,
    configuration: {
      input_file: leaf(String(!output)),
      output_file: leaf(String(output)),
      path: leaf(path),
    },
  })
  const workflow = {
    workflow: {
      nodes: {
        0: {
          name: 'Organ',
          stable_id: 'organ',
          type: TypeField.CORAL_NETWORK,
          node_type: NodeType.NETWORK as const,
          arguments: [],
          inputs: [],
          outputs: [],
          group_ports: { inputs: [], outputs: ['surface'] },
          group_bindings: {
            inputs: [],
            outputs: [{ node: 'stage', port: 'vtu' }],
          },
          value: {
            author: '',
            date_time_utc: '',
            version: 1 as const,
            workflow: {
              nodes: {
                0: { type: 'solver', stable_id: 'stage' },
                1: file('Mesh input', false, ''),
              },
              edges: {},
            },
          },
        },
        1: file('Solved mesh', true, '{rundir}/surface.vtu'),
      },
      edges: { 0: { source: 0, target: 1, source_output: 0, target_input: 0 } },
    },
  }
  expect(dashboardOutputSections(workflow, () => undefined)).toEqual([
    {
      path: [],
      items: [
        {
          kind: 'file_output',
          label: 'Solved mesh',
          nodeName: 'Solved mesh',
          source: { node_path: ['organ', 'stage'], name: 'surface.vtu' },
        },
      ],
    },
    {
      path: [{ key: 'organ', name: 'Organ' }],
      items: [
        {
          kind: 'file_input',
          label: 'Mesh input',
          nodePath: ['organ', '1'],
          optional: false,
        },
      ],
    },
  ])
})

it('includes a subnetwork file only when every enclosing group exposes it', () => {
  const group = (
    id: string,
    nodes: LeanNodes,
    target: string,
    port: string
  ) => ({
    name: id,
    stable_id: id,
    type: TypeField.CORAL_NETWORK,
    node_type: NodeType.NETWORK as const,
    arguments: [],
    inputs: [],
    outputs: [],
    value: {
      author: '',
      date_time_utc: '',
      version: 1,
      workflow: { nodes, edges: {} },
    },
    group_ports: { inputs: [], outputs: ['public'] },
    group_bindings: { inputs: [], outputs: [{ node: target, port }] },
  })
  const inner = group(
    'inner',
    {
      0: {
        type: 'solver',
        stable_id: 'solver',
        file_outputs: [{ path: 'image.png', port_id: 'image' }, 'private.csv'],
      },
    },
    'solver',
    'image'
  )
  const outer = group('outer', { 0: inner }, 'inner', 'public')
  expect(declaredArtifacts({ nodes: { 0: outer }, edges: {} })).toEqual([
    {
      source: { node_path: ['outer', 'inner', 'solver'], name: 'image.png' },
      label: 'outer / inner / solver / image.png',
      nodeName: 'solver',
    },
  ])
})

it('offers explicit File outputs and excludes files used only as inputs', () => {
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern_description: '[Anything]',
  })
  const file = (name: string, output: boolean) => ({
    type: TypeField.ORCHESTRATOR_LOCAL_FILE,
    name,
    configuration: { path: leaf(name), output_file: leaf(String(output)) },
  })
  const sources = declaredArtifacts({
    nodes: {
      0: { type: 'solver', stable_id: 'solver' },
      1: file('input.csv', false),
      2: file('connected.png', false),
      3: file('output.csv', true),
    },
    edges: { 0: { source: 0, target: 2, target_input: 0 } },
  })
  expect(sources.map(({ source }) => source)).toEqual([
    { node_path: ['solver'], name: 'connected.png' },
    { node_path: ['3'], name: 'output.csv' },
  ])
})

it('offers a fixed stage result inside an unexported group', () => {
  const nodes: LeanNodes = {
    0: {
      type: TypeField.CORAL_NETWORK,
      node_type: NodeType.NETWORK,
      name: 'Organ',
      stable_id: 'organ',
      group_bindings: { inputs: [], outputs: [] },
      arguments: [],
      inputs: [],
      outputs: [],
      value: {
        author: '',
        date_time_utc: '',
        version: 1,
        workflow: {
          nodes: {
            0: {
              type: 'solver',
              stable_id: 'solver',
            },
          },
          edges: {},
        },
      },
    },
  }
  expect(
    declaredArtifacts({ nodes, edges: {} }, (type) =>
      type === 'solver'
        ? {
            arguments: [
              {
                name: 'result',
                type: Type.ORCHESTRATOR_FILE,
                connection_type: ConnectionType.OUTPUT,
                file_path: 'result.pvd',
              },
            ],
            outputs: [0],
          }
        : undefined
    ).map(({ source }) => source)
  ).toEqual([{ node_path: ['organ', 'solver'], name: 'result.pvd' }])
})

it('allows reused child views and prevents cycles', () => {
  const views: DashboardDocument['views'] = {
    main: {
      name: 'Main',
      panels: [
        {
          id: 'links',
          items: [{ id: 'to-child', kind: 'dashboard_link', view_id: 'child' }],
        },
      ],
    },
    child: { name: 'Child', panels: [] },
    other: { name: 'Other', panels: [] },
  }
  expect(canLinkDashboard(views, 'other', 'child')).toBe(true)
  expect(canLinkDashboard(views, 'child', 'main')).toBe(false)
  expect(canLinkDashboard(views, 'main', 'main')).toBe(false)
  expect(canLinkDashboard(views, 'main', 'missing')).toBe(false)
})

it('rejects duplicate control destinations across views', () => {
  const destination = {
    node_path: ['stage'],
    configuration_path: ['iterations'],
  }
  const document: DashboardDocument = {
    version: 1,
    default_view: 'main',
    views: {
      main: {
        name: 'Main',
        panels: [
          {
            id: 'inputs',
            items: [
              { id: 'slider', kind: 'slider', destination, start: 0, end: 5 },
            ],
          },
        ],
      },
      child: {
        name: 'Child',
        panels: [
          {
            id: 'inputs',
            items: [
              {
                id: 'duplicate',
                kind: 'slider',
                destination: structuredClone(destination),
                start: 1,
                end: 10,
              },
            ],
          },
        ],
      },
    },
  }
  expect(dashboardInputControlsError(document)).toBe(
    'An input can be assigned to only one slider or switch'
  )
  document.views.child.panels = []
  expect(dashboardInputControlsError(document)).toBeUndefined()
})

it('imports child views by copy, rebases wrapper paths and reconnects dashboard links', () => {
  const root: DashboardDocument = {
    version: 1,
    default_view: 'root',
    views: { root: { name: 'Root', panels: [] } },
  }
  const document: DashboardDocument = {
    version: 1,
    default_view: 'main',
    views: {
      main: {
        name: 'Main',
        panels: [
          {
            id: 'panel',
            items: [
              { id: 'inputs', kind: 'inputs' },
              { id: 'next', kind: 'dashboard_link', view_id: 'results' },
            ],
          },
        ],
      },
      results: {
        name: 'Results',
        panels: [
          {
            id: 'results',
            items: [
              {
                id: 'curve',
                kind: 'open_artifact',
                source: {
                  node_path: ['stored-wrapper', 'solver'],
                  name: 'trace.csv',
                },
              },
            ],
          },
        ],
      },
    },
  }
  const fields = [
    {
      node_path: ['organ', 'mesh'],
      configuration_path: ['parameters', 'resolution'],
    },
  ]
  const result = importSubnetworkDashboard(
    root,
    {
      path: ['organ'],
      wrapper: 'stored-wrapper',
      label: 'Organ dashboard',
      document,
    },
    fields
  )
  expect(Object.keys(root.views)).toEqual(['root'])
  const imported = result.views[result.entry].panels[0].items
  expect(imported[0]).toMatchObject({ fields })
  expect(imported[1]).toMatchObject({ kind: 'dashboard_link' })
  if (imported[1].kind !== 'dashboard_link') throw new Error('Missing link')
  expect(result.views[imported[1].view_id].panels[0].items[0]).toMatchObject({
    source: { node_path: ['organ', 'solver'], name: 'trace.csv' },
  })
  expect(document.views.results.panels[0].items[0]).toMatchObject({
    source: { node_path: ['stored-wrapper', 'solver'] },
  })
})

it('detaches nested linked pages, scopes their inputs and keeps media paths relative to the parent', () => {
  const root: DashboardDocument = {
    version: 1,
    default_view: 'root',
    views: { root: { name: 'Root', panels: [] } },
  }
  const child: SubnetworkDashboardTemplate = {
    path: ['heart'],
    wrapper: 'wrapped',
    label: 'Heart',
    source: {
      directory: '/demo/organs',
      fileName: 'heart.json',
      revision: '1',
    },
    document: {
      version: 1,
      default_view: 'summary',
      views: {
        summary: {
          name: 'Summary',
          panels: [
            {
              id: 'p',
              items: [
                { kind: 'dashboard_link', id: 'next', view_id: 'next' },
                {
                  kind: 'inputs',
                  id: 'params',
                  fields: [
                    {
                      node_path: ['wrapped', 'mesh'],
                      configuration_path: ['n'],
                    },
                  ],
                },
              ],
            },
          ],
        },
        next: {
          name: 'Cell',
          panels: [],
          linked_source: { node_path: ['wrapped', 'cells'], view_id: 'cell' },
        },
      },
    },
  }
  const nested: SubnetworkDashboardTemplate = {
    path: ['heart', 'cells'],
    label: 'Cell',
    source: {
      directory: '/demo/organs/cells',
      fileName: 'cell.json',
      revision: '2',
    },
    document: {
      version: 1,
      default_view: 'cell',
      views: {
        cell: {
          name: 'Cell',
          panels: [
            {
              id: 'p',
              items: [
                { kind: 'inputs', id: 'fields' },
                { kind: 'local_video', id: 'video', path: 'movie.mp4' },
                {
                  kind: 'toggle',
                  id: 'switch',
                  destination: {
                    node_path: ['solver'],
                    configuration_path: ['enabled'],
                  },
                },
              ],
            },
          ],
        },
      },
    },
  }
  const templates = [child, nested]
  const fields = [
    { node_path: ['heart', 'mesh'], configuration_path: ['n'] },
    { node_path: ['heart', 'cells', 'solver'], configuration_path: ['steps'] },
  ]
  const before = structuredClone(templates)
  const { entry, views } = importSubnetworkDashboard(root, child, fields, {
    directory: '/demo',
    templates,
  })
  const [next, inputs] = views[entry].panels[0].items
  expect(inputs).toMatchObject({ fields: [fields[0]] })
  if (next.kind !== 'dashboard_link') throw new Error('Missing link')
  expect(views[next.view_id].panels[0].items).toMatchObject([
    { fields: [fields[1]] },
    { path: 'organs/cells/movie.mp4' },
    {
      destination: {
        node_path: ['heart', 'cells', 'solver'],
        configuration_path: ['enabled'],
      },
    },
  ])
  expect(Object.values(views).every((view) => !view.linked_source)).toBe(true)
  expect(
    linkedDashboardEdits(
      root,
      { ...root, views: { ...root.views, ...views } },
      templates
    )
  ).toEqual([])
  expect(templates).toEqual(before)
})
