const assert = require('node:assert/strict')
const { ajv, validator } = require('../../schemas/validator.cjs')

const coveredSchemas = new Set()
const validates = (schema, document, fragment) => {
  const validate = validator(schema, fragment)
  assert.ok(validate(document), ajv.errorsText(validate.errors))
  coveredSchemas.add(schema)
}
// Keep the expected minimum independent of the schema under test.
const config = ['configuration_digest']
const graph = [...config, 'registry_digest', 'network']
const run = ['run_id']
const location = [...config, 'location_id']
const documentFields = [...location, 'workflow_name']
const resource = [...config, 'target_type', 'resource_id']
const mandatory = {
  describe: [],
  import_workflow_source: [...config, 'source'],
  discover_nodes: config,
  inspect_discovered_nodes: [...config, 'scope', 'candidate_ids'],
  configure: [...config, 'configuration'],
  validate: graph,
  submit: graph,
  status: run,
  pause: run,
  resume: run,
  cancel: run,
  logs: run,
  outputs: run,
  replay: run,
  export_run_bash: run,
  artifact: [...run, 'name', 'offset'],
  migrate: ['document'],
  list_workflows: location,
  read_workflow: documentFields,
  write_workflow: [...documentFields, 'expected_revision', 'network'],
  resolve_files: [...config, 'target_type', 'connections'],
  read_parameters: resource,
  write_parameters: [...resource, 'parameters', 'expected_revision'],
}
const success = new Set()

function checkExchange(request, response) {
  validates('execution-service', response, '#/$defs/response')
  if (response.operation) assert.equal(response.operation, request.operation)
  if ('result' in response) {
    if (request.operation === 'configure') {
      assert.ok(
        request.validate_only
          ? 'valid' in response.result
          : '__backend' in response.result,
        'Configuration checks and saves must return distinct results'
      )
    }
    validates('execution-service', request, '#/$defs/request')
    if (!success.has(response.operation)) {
      // Mutate an actual successful exchange. A permissive schema must fail CI.
      const acceptsRequest = validator('execution-service', '#/$defs/request')
      const acceptsResponse = validator('execution-service', '#/$defs/response')
      const { operation } = request
      for (const field of ['version', 'operation', 'result']) {
        const invalid = { ...response }
        delete invalid[field]
        assert.equal(
          acceptsResponse(invalid),
          false,
          operation + ' response missing ' + field
        )
      }
      const failure = {
        version: 1,
        operation,
        error: { code: 'example', message: 'Example diagnostic' },
      }
      assert.ok(acceptsResponse(failure), operation + ' rejected a diagnostic')
      assert.equal(
        acceptsResponse({ ...failure, error: { message: 'No code' } }),
        false,
        operation
      )
      assert.equal(
        acceptsResponse({ ...response, unexpected: true }),
        false,
        operation
      )
      for (const key of ['version', 'operation', ...mandatory[operation]]) {
        const invalid = { ...request }
        delete invalid[key]
        assert.equal(
          acceptsRequest(invalid),
          false,
          operation + ' missing ' + key
        )
      }
      assert.equal(
        acceptsRequest({ ...request, unexpected: true }),
        false,
        operation
      )
      assert.equal(
        acceptsResponse({ ...response, result: null }),
        false,
        operation
      )
      assert.equal(
        acceptsResponse({
          ...response,
          error: { code: 'oops', message: 'failure' },
        }),
        false,
        operation
      )
      success.add(operation)
    }
  }
  return response
}
const revision = ({
  __backend: { configuration_digest, registry_digest },
}) => ({
  configuration_digest,
  registry_digest,
})

module.exports = { checkExchange, revision, validates, coveredSchemas, success }
