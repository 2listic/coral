import { readFileSync } from 'node:fs'
import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { executionSchemaUrl, fail } from './backend.ts'
import type { Backend, JsonObject } from './backend.ts'
import { serviceOperations } from './serviceOperations.ts'
import { tool } from './tool.ts'

const operations: string[] = JSON.parse(
  readFileSync(executionSchemaUrl, 'utf8')
).$defs.operation.enum
const contractUri = 'dealiix://workflow/execution-service.schema.json'

const desktopCatalog = z.object({
  version: z.literal(1),
  actions: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string(),
      description: z.string(),
      tool: z.string().optional(),
    })
  ),
})
type Desktop = (request: JsonObject) => Promise<unknown>

async function discoverDesktopActions(desktop?: Desktop) {
  if (!desktop) return []
  const result = desktopCatalog.safeParse(
    await desktop({ action: 'action_catalog' })
  )
  if (!result.success)
    fail(
      'invalid_desktop_response',
      'Expected the desktop read action catalog v1'
    )
  return result.data.actions
}

export function registerActionCatalog(
  server: McpServer,
  backend: Backend,
  desktop?: Desktop
) {
  async function describe() {
    const { header } = await backend.describe(true)
    return {
      version: 1,
      contract_uri: contractUri,
      backend: {
        id: header.id,
        features: header.features ?? [],
        operations: operations.map((id) => ({
          id,
          advertised: header.operations?.includes(id) ?? false,
          ...(serviceOperations.some((operation) => operation === id) && {
            generic_tool: true,
          }),
        })),
        extensions: (header.operations ?? []).filter(
          (id) => !operations.includes(id)
        ),
      },
      desktop: await discoverDesktopActions(desktop),
    }
  }

  const description =
    'Read the active backend capabilities and available desktop actions.'
  const uri = 'coral://actions/v1'
  server.registerResource(
    'coral-action-catalog',
    uri,
    {
      description,
      mimeType: 'application/json',
    },
    async () => ({
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify(await describe()),
        },
      ],
    })
  )
  server.registerTool(
    'describe_coral_actions',
    {
      description,
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    () => tool(describe)
  )

  if (desktop)
    server.registerTool(
      'read_desktop_action',
      {
        description:
          'Read the active desktop session using an action ID from describe_coral_actions.',
        inputSchema: z.object({ id: z.string().min(1) }),
        annotations: { readOnlyHint: true },
      },
      ({ id }) =>
        tool(async () => {
          const actions = await discoverDesktopActions(desktop)
          if (!actions.some((entry) => entry.id === id))
            fail(
              'unsupported_operation',
              'The desktop does not advertise this read action.'
            )
          return { result: await desktop({ action: 'read_action', id }) }
        })
    )
}
