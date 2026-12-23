import * as z from 'zod/v4'

/**
 * Listed tools are usable in the editor state at read time once their
 * prerequisites are met. Partial catalogs can omit usable tools.
 */
export const actionCatalogUri = 'coral://actions/v1'

export const actionCatalogGuidance =
  'Listed tools are usable in the editor state at read time once their prerequisites are met. A partial catalog can omit usable tools. A complete catalog covers the current MCP endpoint. When an entry lists operations, choose one of them. The editor checks again at invocation.'

const toolName = z
  .string()
  .regex(/^[a-zA-Z0-9_.-]+$/)
  .max(128)
const resultField = z.string().min(1).max(128)

export const actionCatalogSchema = z.object({
  version: z.literal(1),
  coverage: z.enum(['partial', 'complete']),
  context: z.object({
    surface: z.enum(['standalone', 'graph', 'dashboard', 'dashboard_editor']),
    view_path: z.array(z.string()).optional(),
  }),
  actions: z.array(
    z.object({
      tool: toolName,
      operations: z.array(toolName).min(1).optional(),
      prerequisites: z.array(
        z.object({
          argument: resultField,
          when: z.object({ scope: z.enum(['graph', 'dashboard']) }).optional(),
          from: z.object({
            tool: toolName,
            path: z.array(resultField).min(1),
          }),
        })
      ),
    })
  ),
})

export type ActionCatalog = z.infer<typeof actionCatalogSchema>
