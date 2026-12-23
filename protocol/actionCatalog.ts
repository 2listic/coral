import * as z from 'zod/v4'

/** Discover desktop action metadata. Tool schemas are still published by tools/list. */
export const actionCatalogUri = 'coral://actions/v1'

const toolName = z
  .string()
  .regex(/^[a-zA-Z0-9_.-]+$/)
  .max(128)
const resultField = z.string().min(1).max(128)

export const actionCatalogSchema = z.object({
  version: z.literal(1),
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
