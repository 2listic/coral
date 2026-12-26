import Ajv2020 from 'ajv/dist/2020.js'
import { registryConfigurationValidator } from '../../../protocol/client/registryConfiguration'
import { executionResponse } from '../../../protocol/workflowResponse'
import workflow from '../../../schemas/workflow-v1.schema.json'
import service from '../../../schemas/execution-service.schema.json'
import type {
  ExecutionReply,
  ExecutionRequest,
} from '../types/executionService'

// Load the contract only for HTTP connections, leaving the offline demo small.
const wire = new Ajv2020({ strictTypes: false })
const configuration = registryConfigurationValidator()
const schemas = import.meta.glob<object>('../../../schemas/*.schema.json', {
  import: 'default',
  eager: true,
})
for (const schema of Object.values(schemas)) {
  wire.addSchema(schema)
  configuration.addSchema(schema)
}
const validate = wire.getSchema<ExecutionReply>(
  `${service.$id}#/$defs/response`
)

export function browserResponse(request: ExecutionRequest, document: unknown) {
  if (!validate) throw new Error('Missing execution response schema')
  return executionResponse(request, document, validate, configuration)
}

export function checkBrowserDocument(document: unknown) {
  const valid = wire.getSchema(workflow.$id)
  if (!valid || !valid(document))
    throw new Error('Invalid workflow. ' + wire.errorsText(valid?.errors))
}
