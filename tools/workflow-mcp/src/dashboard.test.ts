import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { Backend, type JsonObject } from './backend.ts'
import { createWorkflowServer } from './workflowServer.ts'

it.each(['live', 'saved'])(
  'binds a delegated literal from the %s registry and overrides only the run copy',
  async (source) => {
    const type = 'unsigned int'
    const stage = { inputs: {}, outputs: {} }
    const signature = { inputs: {}, outputs: { self: { name: 'self', type } } }
    const literal = {
      kind: 'registered',
      type,
      name: 'N refinements',
      value: '0',
      configuration: { value: '0' },
    }
    const document = {
      version: 1,
      registry: 'test',
      registries: { test: { Stage: stage }, child: { [type]: signature } },
      workflow: {
        nodes: {
          0: {
            kind: 'delegated',
            id: 'disk',
            type: 'Stage',
            registry: 'child',
            workflow: { nodes: { 7: literal }, edges: {} },
          },
        },
        edges: {},
      },
    }
    const backend = new Backend('', [])
    vi.spyOn(backend, 'describe').mockResolvedValue({
      header: { id: 'test', operations: ['describe'], configuration: {} },
      registry:
        source === 'saved'
          ? {}
          : {
              Stage: {
                ...stage,
                type: 'Stage',
                node_type: 'network',
                value: {
                  registry: {
                    [type]: {
                      ...signature,
                      type,
                      node_type: 'elementary_constructor',
                      value: '0',
                    },
                  },
                },
              },
            },
      digests: { configuration_digest: 'settings', registry_digest: 'nodes' },
    })
    const server = createWorkflowServer(backend)
    const client = new Client({ name: 'dashboard-test', version: '1' })
    const [local, remote] = InMemoryTransport.createLinkedPair()
    await server.connect(remote)
    await client.connect(local)
    onTestFinished(async () => {
      await client.close()
      await server.close()
    })
    async function call(name: string, args: JsonObject = {}) {
      const result = await client.callTool({
        name,
        arguments: { document, ...args },
      })
      expect(
        result.isError,
        JSON.stringify(result.content).slice(0, 400)
      ).toBeFalsy()
      return result.structuredContent as JsonObject
    }
    const destination = {
      node_path: ['disk', '7'],
      configuration_path: ['value'],
    }
    expect(await call('inspect_workflow_dashboard')).toMatchObject({
      inputs: [{ ...destination, type, kind: 'integer', minimum: 0 }],
    })
    expect(
      await call('expose_dashboard_input', {
        node_path: destination.node_path,
        parameter_path: ['value'],
        type,
      })
    ).toEqual({ document })
    const edited = await call('edit_workflow_dashboard', {
      edits: [
        {
          action: 'put_view',
          view: 'mesh',
          name: 'Disk mesh',
          template: 'blank',
        },
        {
          action: 'put_panel',
          view: 'mesh',
          panel: 'parameters',
          label: 'Mesh refinement',
          grid: { x: 0, y: 0, w: 8, h: 7 },
          items: [
            {
              kind: 'slider',
              id: 'refinement',
              label: 'N refinements',
              destination,
              start: 0,
              end: 6,
            },
          ],
        },
      ],
    })
    const run = await call('prepare_dashboard_run', {
      document: edited?.document,
      inputs: [{ ...destination, value: '3' }],
    })
    expect(run).toMatchObject({
      document: {
        workflow: {
          nodes: {
            0: {
              workflow: {
                nodes: { 7: { value: '3', configuration: { value: '3' } } },
              },
            },
          },
        },
      },
    })
    expect(edited?.document).toMatchObject(document)
  }
)
