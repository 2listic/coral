const { test } = require('node:test')
const { registerConformance } = require('../scenarios/scenarios.cjs')
const { historicalArtifactScenario } = require('../scenarios/capabilities.cjs')
const { orchestrator } = require('./orchestrator.cjs')

registerConformance(
  test,
  'Python orchestrator',
  orchestrator,
  historicalArtifactScenario
)
