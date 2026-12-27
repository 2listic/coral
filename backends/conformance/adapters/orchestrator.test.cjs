const { served } = require('../http.cjs')
const { test } = require('node:test')
const { registerConformance } = require('../scenarios/scenarios.cjs')
const { historicalArtifactScenario } = require('../scenarios/capabilities.cjs')
const { orchestrator } = require('./orchestrator.cjs')

const name =
  process.env.CORAL_TEST_BACKEND === 'node'
    ? 'Node orchestrator'
    : 'Python orchestrator'

registerConformance(test, name, orchestrator, historicalArtifactScenario)

registerConformance(
  test,
  name + ' over HTTP',
  served(orchestrator),
  historicalArtifactScenario
)
