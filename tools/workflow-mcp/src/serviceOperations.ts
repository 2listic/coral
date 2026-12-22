import { readFile } from 'node:fs/promises'
import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { executionSchemaUrl, fail } from './backend.ts'
import type { Backend } from './backend.ts'
import { tool } from './tool.ts'

const inputs = z.record(z.string(), z.unknown())
const uri = 'dealiix://workflow/execution-service.schema.json'

// Canvas submissions and profile selection go through their own tools.
// For these operations the service contract already supplies all field and
// reply validation, including protection against stale writes.
const queries = [
  'resolve_files',
  'read_parameters',
  'artifact',
  'list_workflows',
  'read_workflow',
  'migrate',
] as const
const writes = ['write_parameters', 'write_workflow'] as const
export const serviceOperations = [...queries, ...writes]

export function registerServiceOperations(server: McpServer, backend: Backend) {
  server.registerResource(
    'execution-service-schema',
    uri,
    {
      description: 'Coral execution service v1 requests and responses',
      mimeType: 'application/schema+json',
    },
    async () => ({
      contents: [
        {
          uri,
          mimeType: 'application/schema+json',
          text: await readFile(executionSchemaUrl, 'utf8'),
        },
      ],
    })
  )

  for (const [name, operations, readOnly] of [
    ['query_execution_service', queries, true],
    ['write_execution_service', writes, false],
  ] as const) {
    server.registerTool(
      name,
      {
        description: readOnly
          ? 'Read backend-owned workflow, file, parameter or result data using the v1 contract. Read describe_service for supported operations and the execution-service-schema resource for the request fields. Artifact reads use offsets and the returned artifact_revision.'
          : 'Persist a backend-owned parameter resource or save to a configured workflow archive. Supply the expected revision and other fields documented in the v1 execution-service-schema resource.',
        inputSchema: z.object({
          operation: z.enum(operations),
          fields: inputs,
        }),
        annotations: {
          readOnlyHint: readOnly,
          destructiveHint: !readOnly,
          openWorldHint: true,
        },
      },
      ({ operation, fields }) =>
        tool(async () => {
          if (
            Object.hasOwn(fields, 'version') ||
            Object.hasOwn(fields, 'operation')
          )
            fail(
              'invalid_request',
              'Pass only the operation-specific request fields'
            )
          return backend.call(await backend.describe(), operation, fields)
        })
    )
  }
}
