const { served } = require('../http.cjs')
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { join } = require('node:path')
const { fixture, read, write } = require('../../mock/tests/client.cjs')
const { historicalArtifactScenario, leaf } = require('../scenarios/capabilities.cjs')
const { registerConformance } = require('../scenarios/scenarios.cjs')

function mock(t, profileName) {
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
    replaceRecordedArtifact({ run_id, name, producer }) {
      const path = join(client.profile + '.runs', run_id + '.json')
      const run = read(path)
      const file = run.plan.files[producer].find(
        (id) => run.plan.effective[id].path.value === name
      )
      assert.ok(file, 'Expected a declared output in the mock fixture')
      // Change the bytes while preserving the original output length.
      const size = Buffer.byteLength(run.plan.contents[file])
      assert.ok(size > 0)
      const replacement = 'x'.repeat(size)
      assert.notEqual(replacement, run.plan.contents[file])
      run.plan.contents[file] = replacement
      write(path, run)
    },
    serve: ['--backend', join(__dirname, '../../mock'), '--configuration', client.profile],
    exchange: client.exchange,
  }
}

registerConformance(test, 'Node mock', mock, historicalArtifactScenario)

registerConformance(
  test,
  'Node mock over HTTP',
  served(mock),
  historicalArtifactScenario
)
