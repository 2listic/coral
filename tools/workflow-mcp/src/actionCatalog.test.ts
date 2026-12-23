import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { describe, expect, it, vi } from 'vitest'
import {
  actionCatalogSchema,
  actionCatalogUri,
} from '../../../protocol/actionCatalog.ts'
import { describeDesktopActions } from '../../../src/lib/stores/desktopActionCatalog.ts'
import { Backend } from './backend.ts'
import { createWorkflowServer } from './workflowServer.ts'

async function readCatalog(client: Client) {
  const { contents } = await client.readResource({ uri: actionCatalogUri })
  const resource = contents[0]
  if (!('text' in resource)) throw new Error('Expected catalog JSON')
  return actionCatalogSchema.parse(JSON.parse(resource.text))
}

describe('desktop action discovery', () => {
  it('reports partial coverage even without a desktop', async () => {
    const server = createWorkflowServer(new Backend('', [], undefined, vi.fn()))
    const client = new Client({ name: 'standalone-test', version: '1' })
    const [local, remote] = InMemoryTransport.createLinkedPair()
    await server.connect(remote)
    await client.connect(local)
    try {
      expect(await readCatalog(client)).toEqual({
        version: 1,
        coverage: 'partial',
        context: { surface: 'standalone' },
        actions: [],
      })
    } finally {
      await client.close()
      await server.close()
    }
  })

  it('resolves published tool names and prerequisites against tools/list', async () => {
    const backendExchange = vi.fn()
    const backend = new Backend('', [], undefined, backendExchange)
    let catalog = describeDesktopActions(true, undefined, true)
    const desktop = vi.fn(async (_request: Record<string, unknown>) => catalog)
    const server = createWorkflowServer(backend, desktop)
    const client = new Client({ name: 'catalog-test', version: '1' })
    const [local, remote] = InMemoryTransport.createLinkedPair()
    await server.connect(remote)
    await client.connect(local)
    try {
      const { tools } = await client.listTools()
      const toolsByName = new Map(tools.map((tool) => [tool.name, tool]))
      expect(toolsByName.has('describe_coral_actions')).toBe(false)
      expect(toolsByName.has('read_desktop_action')).toBe(false)
      const graph = await readCatalog(client)
      expect(graph.coverage).toBe('partial')
      catalog = { ...catalog, coverage: 'complete' }
      expect((await readCatalog(client)).coverage).toBe('complete')
      expect(toolsByName.has('apply_active_workflow')).toBe(true)
      expect(graph.actions.map(({ tool }) => tool)).not.toContain(
        'apply_active_workflow'
      )
      expect(
        graph.actions.find(({ tool }) => tool === 'save_active_workflow')
      ).toEqual({
        tool: 'save_active_workflow',
        prerequisites: [
          {
            argument: 'revision',
            from: { tool: 'get_active_workflow', path: ['revision'] },
          },
        ],
      })
      expect(graph.actions.map(({ tool }) => tool)).not.toContain(
        'get_active_dashboard'
      )
      catalog = describeDesktopActions(
        true,
        { shown: true, editing: true, view_path: ['heart'] },
        false
      )
      const dashboard = await readCatalog(client)
      expect(dashboard.context).toEqual({
        surface: 'dashboard_editor',
        view_path: ['heart'],
      })
      expect(dashboard.actions.map(({ tool }) => tool)).toContain(
        'get_active_dashboard'
      )
      expect(dashboard.actions.map(({ tool }) => tool)).not.toContain(
        'save_active_workflow'
      )
      for (const { tool, prerequisites } of [
        ...graph.actions,
        ...dashboard.actions,
      ]) {
        expect(toolsByName.has(tool)).toBe(true)
        for (const prerequisite of prerequisites) {
          expect(toolsByName.has(prerequisite.from.tool)).toBe(true)
          expect(toolsByName.get(tool)?.inputSchema.required).toContain(
            prerequisite.argument
          )
        }
      }
      catalog = describeDesktopActions(false, { shown: true }, false)
      expect((await readCatalog(client)).actions).toEqual([])
      expect(desktop.mock.calls).toEqual([
        [{ action: 'action_catalog' }],
        [{ action: 'action_catalog' }],
        [{ action: 'action_catalog' }],
        [{ action: 'action_catalog' }],
      ])
      expect(backendExchange).not.toHaveBeenCalled()
    } finally {
      await client.close()
      await server.close()
    }
  })
})
