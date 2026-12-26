import { backendTimeoutMs } from '../../../protocol/workflowTimeouts.ts'
import type { DashboardDocument } from '../../../src/lib/dashboard/model.js'
import type { ExecutionDiagnostic } from '../../../src/lib/types/executionService.js'
import { execFile } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Ajv2020 } from 'ajv/dist/2020.js'
import {
  checkRegistryConfiguration,
  registryConfigurationValidator,
} from '../../../protocol/client/registryConfiguration.ts'

export type JsonObject = Record<string, unknown>
export type Diagnostic = ExecutionDiagnostic & {
  configuration_path?: string[]
  documentation_url?: string
}

type BackendHeader = JsonObject & {
  id: string
  operations?: string[]
  features?: string[]
  configuration_file?: boolean
  configuration?: JsonObject
  configuration_schema?: JsonObject | boolean
  configuration_digest?: string
  registry_digest?: string
}

export type Definition = JsonObject & {
  type: string
  value?: string | { registry?: Registry }
  parameter_resource?: { target_type: string; resource_id: string }
}

export type Registry = Record<string, unknown> & { __backend?: BackendHeader }

type Transport = (
  request: JsonObject,
  configurationRevision?: string
) => Promise<unknown>

type Reply =
  | { version: 1; operation?: string; error: Diagnostic }
  | { version: 1; operation: string; result: JsonObject }

export class DiagnosticError extends Error {
  readonly diagnostic: Diagnostic

  constructor(diagnostic: Diagnostic) {
    super(diagnostic.message)
    this.diagnostic = diagnostic
  }
}

export function fail(code: string, message: string): never {
  throw new DiagnosticError({ code, message })
}

const schemas = new URL('../../../schemas/', import.meta.url)
const ajv = new Ajv2020({ strictTypes: false, ownProperties: true })
const configurationAjv = registryConfigurationValidator()
for (const file of readdirSync(schemas).filter((file) =>
  file.endsWith('.schema.json')
)) {
  const schema = JSON.parse(readFileSync(new URL(file, schemas), 'utf8'))
  ajv.addSchema(schema)
  configurationAjv.addSchema(schema)
}

const schemaId = 'https://github.com/2listic/dealiiX-platform/schemas/'
const workflowSchema = ajv.compile({
  $ref: schemaId + 'workflow-v1.schema.json',
})
export const executionSchemaUrl = new URL(
  'execution-service.schema.json',
  schemas
)
export const dashboardSchemaUrl = new URL('dashboard-v1.schema.json', schemas)
const dashboardSchema = ajv.compile<DashboardDocument>({
  $ref: schemaId + 'dashboard-v1.schema.json',
})

export function checkDashboard(document: unknown) {
  if (!dashboardSchema(document))
    fail('invalid_dashboard', ajv.errorsText(dashboardSchema.errors))
  return document
}

const requestSchema = ajv.compile({
  $ref: schemaId + 'execution-service.schema.json#/$defs/request',
})
const replySchema = ajv.compile<Reply>({
  $ref: schemaId + 'execution-service.schema.json#/$defs/response',
})

export function checkWorkflow<T>(document: T): T {
  if (!workflowSchema(document))
    fail('invalid_workflow', ajv.errorsText(workflowSchema.errors))
  return document
}

export function definitionFor(registry: Registry, type: string): Definition {
  if (type.startsWith('__') || !Object.hasOwn(registry, type))
    fail('unknown_node', `Unknown registered type ${type}`)
  return registry[type] as Definition
}

export function registryAt(registry: Registry, scope: string[]): Registry {
  for (const stage of scope) {
    const value = definitionFor(registry, stage).value
    if (typeof value !== 'object' || !value.registry)
      fail('unknown_scope', `${stage} has no delegated registry`)
    registry = value.registry
  }
  return registry
}

export type Discovery = {
  registry: Registry
  digests: { configuration_digest: string; registry_digest: string }
  header: BackendHeader
  configuration?: string
}

export class Backend {
  private snapshot?: Promise<Discovery>

  private readonly command: string
  private readonly args: string[]
  private readonly configuration?: string

  private readonly transport?: Transport

  constructor(
    command: string,
    args: string[],
    configuration?: string,
    transport?: Transport
  ) {
    this.transport = transport
    this.command = command
    this.args = args
    this.configuration = configuration
  }

  describe(refresh = false): Promise<Discovery> {
    if (this.transport || refresh || !this.snapshot) {
      const current = this.discover().catch((error) => {
        if (this.snapshot === current) this.snapshot = undefined
        throw error
      })
      this.snapshot = current
    }
    return this.snapshot
  }

  async call(
    discovery: Discovery,
    operation: string,
    fields: JsonObject,
    configurationRevision?: string
  ): Promise<Reply> {
    if (!discovery.header.operations?.includes(operation))
      fail(
        'unsupported_operation',
        `The selected service does not advertise ${operation}`
      )
    if (
      operation === 'configure' &&
      fields.validate_only === true &&
      !discovery.header.features?.includes('configure_validation')
    )
      fail(
        'unsupported_operation',
        'The selected service does not advertise configure_validation'
      )
    return this.exchange(
      operation,
      fields,
      discovery.configuration,
      configurationRevision
    )
  }

  async configure(
    discovery: Discovery,
    configuration: JsonObject,
    configurationRevision?: string
  ): Promise<Reply> {
    try {
      const reply = await this.call(
        discovery,
        'configure',
        {
          configuration_digest: discovery.digests.configuration_digest,
          configuration,
        },
        configurationRevision
      )
      if ('result' in reply) {
        const updated = (reply.result as Registry).__backend
        if (
          updated?.id !== discovery.header.id ||
          updated.configuration_file !== discovery.header.configuration_file
        ) {
          fail(
            'invalid_backend_response',
            'Configure returned a different backend identity or configuration-file capability'
          )
        }
      }
      return reply
    } finally {
      // A stale or interrupted write also requires a new discovery before editing again.
      this.snapshot = undefined
    }
  }

  private async discover(): Promise<Discovery> {
    const boot = await this.describeRegistry()
    const config = boot.__backend?.configuration_file
      ? this.configuration
      : undefined
    const registry = config ? await this.describeRegistry(config) : boot
    const header = registry.__backend
    if (
      !header ||
      (config &&
        (!header.configuration_file || header.id !== boot.__backend?.id))
    )
      fail(
        'invalid_discovery',
        'The selected configuration changed the backend identity or configuration-file capability'
      )
    const { configuration_digest, registry_digest } = header
    if (configuration_digest === undefined || registry_digest === undefined)
      fail(
        'invalid_discovery',
        'The service did not publish both workflow digests'
      )
    return {
      registry,
      header,
      configuration: config,
      digests: { configuration_digest, registry_digest },
    }
  }

  private async describeRegistry(configuration?: string): Promise<Registry> {
    const reply = await this.exchange('describe', {}, configuration)
    if ('error' in reply) throw new DiagnosticError(reply.error)
    return reply.result
  }

  private async exchange(
    operation: string,
    fields: JsonObject,
    configuration?: string,
    configurationRevision?: string
  ): Promise<Reply> {
    const request = { ...fields, version: 1, operation }
    if (!requestSchema(request))
      fail('invalid_request', ajv.errorsText(requestSchema.errors))
    const checking = operation === 'configure' && fields.validate_only === true
    if (this.transport)
      return this.checkReply(
        await this.transport(request, configurationRevision),
        operation,
        checking
      )
    const args = [
      ...this.args,
      ...(configuration ? ['--configuration', configuration] : []),
      'exchange',
    ]
    const stdout = await new Promise<string>((resolve, reject) => {
      const child = execFile(
        this.command,
        args,
        {
          cwd: fileURLToPath(new URL('../../../', import.meta.url)),
          timeout: backendTimeoutMs,
          maxBuffer: 32 * 1024 * 1024,
        },
        (error, output, stderr) => {
          if (error) {
            if (stderr) process.stderr.write(stderr)
            reject(
              new DiagnosticError({
                code: 'backend_transport',
                message: `Backend exchange exited with ${error.signal ?? error.code ?? 'an error'}`,
              })
            )
          } else {
            resolve(output)
          }
        }
      )
      // execFile reports startup errors and unsuccessful exit through its callback.
      child.stdin?.on('error', () => {})
      child.stdin?.end(JSON.stringify(request))
    })
    let reply: unknown
    try {
      reply = JSON.parse(stdout)
    } catch {
      fail('invalid_backend_response', 'Backend exchange did not return JSON')
    }
    return this.checkReply(reply, operation, checking)
  }

  private checkReply(
    reply: unknown,
    operation: string,
    checking: boolean
  ): Reply {
    if (
      !replySchema(reply) ||
      (reply.operation !== undefined && reply.operation !== operation)
    )
      fail(
        'invalid_backend_response',
        'Backend exchange returned an invalid reply for ' + operation
      )
    if (
      'result' in reply &&
      (operation === 'describe' || operation === 'configure')
    ) {
      if (checking) {
        if ('__backend' in reply.result)
          fail(
            'invalid_backend_response',
            'A draft check returned discovery data'
          )
        return reply
      }
      try {
        return {
          ...reply,
          result: checkRegistryConfiguration(reply.result, configurationAjv),
        }
      } catch (error) {
        fail(
          'invalid_configuration',
          error instanceof Error ? error.message : String(error)
        )
      }
    }
    return reply
  }
}
