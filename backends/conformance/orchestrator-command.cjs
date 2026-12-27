const { join } = require('node:path')
const backend = process.env.CORAL_TEST_BACKEND || 'python'
if (!['python', 'node'].includes(backend))
  throw new Error('Unknown CORAL_TEST_BACKEND')
module.exports =
  backend === 'node'
    ? [
        process.execPath,
        process.env.CORAL_NODE_ENTRY || join(__dirname, '../node/src/main.mjs'),
      ]
    : [
        process.env.PYTHON || 'python3',
        join(__dirname, '../python/src/orchestrator'),
      ]
