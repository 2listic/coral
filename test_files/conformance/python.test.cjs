const { test } = require('node:test')
const { registerConformance } = require('./scenarios.cjs')
const { orchestrator } = require('./orchestrator.cjs')

registerConformance(test, 'Python orchestrator', orchestrator)
