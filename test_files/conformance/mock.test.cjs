const { test } = require('node:test')
const { fixture, read, write } = require('../protocol-mock/client.cjs')
const { leaf } = require('./capabilities.cjs')
const { registerConformance } = require('./scenarios.cjs')
registerConformance(test, 'Node mock', (t, profileName) => {
  const client = fixture(t)
  if (profileName === 'full') {
    const profile = read(client.profile)
    profile.configuration.Archive = leaf('true')
    write(client.profile, profile)
  }
  return {
    resource: { target_type: 'mock::Child', resource_id: 'demo-controls' },
    preview: 'mock::Executable',
    requireReplaySource: true,
    replayArtifactBytes: ['hello\n', 'hello\n'],
    requiredFeatures: ['configure_validation', 'source_language:mock'],
    sourceSample: { language: 'mock', source: 'value 42' },
    candidateQuery: 'gain',
    invalidDraft(configuration) {
      configuration.Archive = leaf('sometimes')
      return ['Archive']
    },
    editDraft(configuration) {
      configuration.Greeting.value = 'updated'
    },
    controlStage: 'mock::Stage',
    required: [
      'describe',
      'configure',
      'validate',
      'submit',
      'status',
      'pause',
      'resume',
      'cancel',
    ],
    exchange: client.exchange,
  }
})
