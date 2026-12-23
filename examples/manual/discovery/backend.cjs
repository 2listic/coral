const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')

if (process.argv.slice(2).join(' ') !== 'exchange') {
  process.stderr.write('Usage: node backend.cjs exchange\n')
  process.exitCode = 2
} else {
  const request = JSON.parse(readFileSync(0, 'utf8'))
  const { operation } = request
  const types = {
    'sample::Inspect': {
      type: 'sample::Inspect',
      inputs: {},
      outputs: {},
    },
  }
  const reply = { version: 1, operation }
  if (operation === 'describe') {
    reply.result = {
      __backend: {
        id: 'manual-discovery',
        operations: ['describe'],
        configuration_digest: '',
        registry_digest:
          'sha256:' +
          createHash('sha256').update(JSON.stringify(types)).digest('hex'),
      },
      ...types,
    }
  } else {
    reply.error = {
      code: 'unsupported_operation',
      message: 'This example only provides discovery.',
    }
  }
  process.stdout.write(JSON.stringify(reply) + '\n')
}
