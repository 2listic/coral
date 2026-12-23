const { configurationDiagnostic, validator } = require('../conformance/schemas.cjs')
const workflow = require('../../protocol/mockWorkflow.mjs')

module.exports = {
  ...workflow,
  prepare(network, registry, resource) {
    return workflow.prepare(network, registry, resource, {
      configurationDiagnostic,
      validateNetwork: validator('network'),
    })
  },
}
