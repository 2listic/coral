import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { Backend } from './backend.ts'
import { findCompanion } from './companion.ts'
import { registerOrchestratorBash } from './orchestratorBash.ts'
import { createAdministrationServer } from './administrationServer.ts'

const { values } = parseArgs({
  options: {
    backend: { type: 'string' },
    'backend-arg': { type: 'string', multiple: true },
    configuration: { type: 'string' },
    'backend-docs': { type: 'string' },
  },
})
if (!values.backend)
  throw new Error(
    'Usage: orchestrator-admin.ts --backend PROGRAM [--backend-arg ARG] [--configuration FILE] [--backend-docs FILE]'
  )
const backend = new Backend(
  values.backend,
  values['backend-arg'] ?? [],
  values.configuration
)

const documentationFile =
  values['backend-docs'] && resolve(values['backend-docs'])
const spec = await findCompanion({
  command: [values.backend, ...(values['backend-arg'] ?? [])],
})
serveStdio(() =>
  createAdministrationServer(
    backend,
    documentationFile,
    undefined,
    undefined,
    spec?.kind === 'configuration-admin' && spec.bash
      ? registerOrchestratorBash
      : undefined
  )
)
