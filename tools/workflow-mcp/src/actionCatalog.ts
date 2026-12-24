import type { McpServer } from '@modelcontextprotocol/server'
import {
  actionCatalogGuidance,
  actionCatalogSchema,
  actionCatalogUri,
} from '../../../protocol/actionCatalog.ts'
import {
  configurationActions,
  workflowActions,
} from '../../../protocol/serviceActions.ts'
import { fail } from './backend.ts'
import type { Backend, JsonObject } from './backend.ts'

type Desktop = (request: JsonObject) => Promise<unknown>

/**
 * Register the read-only action resource for a Coral MCP endpoint.
 * @param server MCP server that publishes the catalog.
 * @param backend Source of capabilities for standalone servers.
 * @param desktop Optional bridge to the active desktop session.
 * @param endpoint The extended tool set registered on this server.
 * @param extraTools Read-only companion tools with no revision prerequisites.
 * @returns Nothing. Each read resolves the current catalog.
 */
export function registerActionCatalog(
  server: McpServer,
  backend: Backend,
  desktop?: Desktop,
  endpoint?: 'assistant' | 'administration',
  extraTools: string[] = []
) {
  server.registerResource(
    'coral-action-catalog',
    actionCatalogUri,
    {
      description: `${actionCatalogGuidance} Use tools/list for tools and argument schemas.`,
      mimeType: 'application/json',
    },
    async () => {
      const reply = desktop
        ? await desktop({
            action: 'action_catalog',
            ...(endpoint && { endpoint }),
          })
        : await standaloneCatalog(backend, endpoint === 'administration')
      const result = actionCatalogSchema.safeParse(reply)
      if (!result.success)
        fail(
          'invalid_desktop_response',
          'Expected the desktop action catalog v1'
        )
      for (const tool of extraTools)
        result.data.actions.push({ tool, prerequisites: [] })
      return {
        contents: [
          {
            uri: actionCatalogUri,
            mimeType: 'application/json',
            text: JSON.stringify(result.data),
          },
        ],
      }
    }
  )
}

// ── Private helpers ──

async function standaloneCatalog(backend: Backend, admin: boolean) {
  const { header } = await backend.describe(true)
  const editable = Boolean(
    header.operations?.includes('configure') && header.configuration
  )
  return {
    version: 1,
    coverage: 'complete',
    context: { surface: 'standalone' },
    actions: admin
      ? configurationActions('administration', editable, false)
      : workflowActions(header.operations ?? []),
  }
}
