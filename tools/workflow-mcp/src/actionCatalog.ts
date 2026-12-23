import type { McpServer } from '@modelcontextprotocol/server'
import {
  actionCatalogSchema,
  actionCatalogUri,
} from '../../../protocol/actionCatalog.ts'
import { fail } from './backend.ts'
import type { JsonObject } from './backend.ts'

type Desktop = (request: JsonObject) => Promise<unknown>

/**
 * Register the read-only desktop action resource.
 * @param server MCP server that publishes the catalog.
 * @param desktop Optional bridge to the active desktop session.
 * @returns Nothing. Standalone servers publish an empty partial catalog.
 */
export function registerActionCatalog(server: McpServer, desktop?: Desktop) {
  server.registerResource(
    'coral-action-catalog',
    actionCatalogUri,
    {
      description:
        'This partial catalog describes selected desktop actions. Omitted tools may still be available. Use tools/list for tools and argument schemas.',
      mimeType: 'application/json',
    },
    async () => {
      const reply = desktop
        ? await desktop({ action: 'action_catalog' })
        : {
            version: 1,
            coverage: 'partial',
            context: { surface: 'standalone' },
            actions: [],
          }
      const result = actionCatalogSchema.safeParse(reply)
      if (!result.success)
        fail(
          'invalid_desktop_response',
          'Expected the desktop action catalog v1'
        )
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
