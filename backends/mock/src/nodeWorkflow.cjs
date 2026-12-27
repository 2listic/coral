const { configurationDiagnostic, validator } = require('../../../schemas/validator.cjs')
const workflow = require('./mockWorkflow.mjs')

module.exports = {
  ...workflow,
  prepare(network, registry, resource, savedScopes) {
    return workflow.prepare(network, registry, resource, {
      configurationDiagnostic,
      // Canonical requests already passed the workflow-v1 schema before
      // lowering. Its internal addresses can include transparent groups.
      validateNetwork: savedScopes ? undefined : validator('network'),
    })
  },
}
