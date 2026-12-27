const { test } = require('node:test')
const { registerConformance } = require('../scenarios/scenarios.cjs')
const { historicalArtifactScenario } = require('../scenarios/capabilities.cjs')
const { orchestrator } = require('./orchestrator.cjs')

registerConformance(
  test,
  process.env.CORAL_TEST_BACKEND === 'node'
    ? 'Node orchestrator'
    : 'Python orchestrator',
  orchestrator,
  historicalArtifactScenario
)
