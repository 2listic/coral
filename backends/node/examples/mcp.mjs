// Exercise the published workflow over stdio with the same profile as the editor.
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { backend, config } from './profile.mjs'

const document = JSON.parse(readFileSync(process.argv[3], 'utf8'))
const client = new Client({ name: 'coral-tutorial', version: '1' })
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [
    resolve(
      import.meta.dirname,
      '../../../dist-electron/tools/workflow-mcp/server.mjs'
    ),
    '--backend',
    backend,
    '--configuration',
    config,
  ],
  env: process.env,
})
async function call(name, args) {
  const reply = await client.callTool({ name, arguments: args })
  if (reply.isError || !reply.structuredContent?.result)
    throw Error(JSON.stringify(reply.content))
  return reply.structuredContent.result
}
try {
  await client.connect(transport)
  if (!(await call('validate_workflow', { document })).valid)
    throw Error('Workflow failed validation')
  let result = await call('submit_workflow', {
    document,
    request_key: randomUUID(),
  })
  console.error('Submitted', result.run_id)
  const deadline = Date.now() + 300000
  while (!['succeeded', 'failed', 'cancelled'].includes(result.state)) {
    if (Date.now() > deadline) throw Error('Still running: ' + result.run_id)
    await delay(1000)
    result = await call('inspect_workflow_run', { run_id: result.run_id })
  }
  console.log(JSON.stringify(result, null, 2))
  if (result.state !== 'succeeded') process.exitCode = 1
} finally {
  await client.close()
}
