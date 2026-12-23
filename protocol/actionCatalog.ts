import * as z from 'zod/v4'

/**
 * The catalog describes a subset of desktop tools. An absent entry says
 * nothing about availability. Use tools/list for tools and argument schemas.
 */
export const actionCatalogUri = 'coral://actions/v1'

const toolName = z
  .string()
  .regex(/^[a-zA-Z0-9_.-]+$/)
  .max(128)
const resultField = z.string().min(1).max(128)

export const actionCatalogSchema = z.object({
  version: z.literal(1),
  coverage: z.literal('partial'),
  context: z.object({
    surface: z.enum(['standalone', 'graph', 'dashboard', 'dashboard_editor']),
    view_path: z.array(z.string()).optional(),
  }),
  actions: z.array(
    z.object({
      tool: toolName,
      prerequisites: z.array(
        z.object({
          argument: resultField,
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
