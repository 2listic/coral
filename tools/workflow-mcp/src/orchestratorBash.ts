import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { fail, type Backend } from './backend.ts'
import { maxScriptLength, parseBash } from './bashWords.ts'
import { importCommands } from './bashWorkflow.ts'
import { proposeCommands } from './bashProposal.ts'
import { tool } from './tool.ts'

export function registerOrchestratorBash(server: McpServer, backend: Backend) {
  const names = ['export_run_bash', 'import_workflow_bash']
  const annotations = { readOnlyHint: true, openWorldHint: true }
  server.registerTool(
    names[0],
    {
      description:
        'Return a Bash replay script for a successful recorded Python orchestrator run. Review embedded settings, external inputs and host paths before running or sharing. Export does not submit a run.',
      inputSchema: z.object({ run_id: z.string().regex(/^run-[a-f0-9]{32}$/) }),
      annotations,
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
    names[1],
    {
      description:
        'Parse a straight-line Bash script into a new workflow without running the script. Use one command per line with quoted literals or double-quoted variables. Match registered file commands or propose hosts and executable entries for new local and SSH commands. Validate the returned document before submission.',
      inputSchema: z.object({
        mode: z
          .enum(['registered', 'propose'])
          .default('registered')
          .describe(
            'Registered mode requires import_workflow_bash in the backend features. Propose mode returns a Python orchestrator document and add-only edits for new local or SSH commands without discovery, execution or writes. Review with preview_backend_configuration. SSH syntax: ssh host "cd /work && /absolute/program args".'
          ),
        remote_home: z
          .string()
          .optional()
          .describe(
            'Absolute SSH login directory for a relative cd or an omitted cd.'
          ),
        local_workdir: z
          .string()
          .optional()
          .describe(
            'Absolute working directory for local commands in propose mode.'
          ),
        script: z.string().min(1).max(maxScriptLength),
        arguments: z
          .array(z.string().max(16384))
          .max(256)
          .default([])
          .describe('Values for quoted positional parameters starting at $1'),
      }),
      annotations,
    },
    ({ script, arguments: args, mode, remote_home, local_workdir }) =>
      tool(async () => {
        const commands = parseBash(script, args)
        if (mode === 'propose')
          return proposeCommands(commands, remote_home, local_workdir)
        const discovery = await backend.describe(true)
        if (!discovery.header.features?.includes('import_workflow_bash'))
          fail(
            'unsupported_operation',
            'This service does not advertise import_workflow_bash'
          )
        return importCommands(commands, discovery)
      })
  )

  return names
}
