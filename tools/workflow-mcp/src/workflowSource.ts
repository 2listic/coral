import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { fail, type Backend } from './backend.ts'
import { tool } from './tool.ts'

export function registerWorkflowSource(server: McpServer, backend: Backend) {
  server.registerTool(
    'export_run_bash',
    {
      description:
        'Return a Bash replay script for a successful recorded run. Review embedded settings, external inputs and host paths before running or sharing. Export does not submit a run.',
      inputSchema: z.object({ run_id: z.string().regex(/^run-[a-f0-9]{32}$/) }),
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    ({ run_id }) =>
      tool(async () => {
        const reply = await backend.call(
          await backend.describe(),
          'export_run_bash',
          { run_id }
        )
        if ('error' in reply) return { error: reply.error }
        if (reply.result.run_id !== run_id)
          return {
            error: {
              code: 'invalid_backend_response',
              message: 'The backend returned a different run',
            },
          }
        return reply.result
      })
  )

  server.registerTool(
    'import_workflow_source',
    {
      description:
        'Ask the selected backend to translate source code into a workflow draft. Read describe_service for source_language features. Send source unchanged. Review returned edits and validate the graph before submitting it. The backend may contact hosts and load plugins. It never executes the source.',
      inputSchema: z.object({
        source: z.string().min(1).max(262144),
        language: z.string().min(1).max(128).optional(),
        arguments: z.array(z.string().max(16384)).max(256).optional(),
        options: z
          .record(z.string(), z.string().max(16384))
          .optional()
          .describe('Backend-specific translator options.'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    (fields) =>
      tool(async () => {
        const discovery = await backend.describe(true)
        const { configuration_digest } = discovery.digests
        const reply = await backend.call(discovery, 'import_workflow_source', {
          ...fields,
          configuration_digest,
        })
        if ('error' in reply) return reply
        if (reply.result.configuration_digest !== configuration_digest)
          fail(
            'invalid_backend_response',
            'Source translation returned a different configuration revision'
          )
        return reply.result
      })
  )
}
