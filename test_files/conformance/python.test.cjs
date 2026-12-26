const { test } = require('node:test')
const { registerConformance } = require('./scenarios.cjs')
const { historicalArtifactScenario } = require('./capabilities.cjs')
const { orchestrator } = require('./orchestrator.cjs')

registerConformance(
  test,
  'Python orchestrator',
  orchestrator,
  historicalArtifactScenario
)
