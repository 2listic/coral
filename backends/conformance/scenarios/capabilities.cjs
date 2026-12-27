const assert = require('node:assert/strict')
const { setTimeout: delay } = require('node:timers/promises')
const { revision, validates } = require('../client.cjs')
const service = require('../../../schemas/execution-service.schema.json')

function leaf(value) {
  return {
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  }
}

// Both subprocess profiles install a stage producing sample.txt. The web
// adapter supplies a prepared board scan through the same artifact API.
function fileGraph(id) {
  return {
    workflow: {
      nodes: {
        0: { type: id + '::Stage' },
        1: {
          type: id + '::LocalFile',
          configuration: {
            path: leaf('sample.txt'),
            input_file: leaf('false'),
            output_file: leaf('true'),
            location: leaf('rundir'),
          },
        },
      },
      edges: { 0: { source: 0, source_output: 1, target: 1, target_input: 0 } },
    },
  }
}

function checkTransition(run, next) {
  assert.equal(next.run_id, run.run_id)
  assert.ok(next.revision >= run.revision)
  if (next.revision === run.revision) assert.deepEqual(next, run)
  if (run.scheduling && next.scheduling)
    assert.ok(next.scheduling.revision >= run.scheduling.revision)
  return next
}

async function observe(run, result, adapter, reached) {
  for (let i = 0; i < 40 && !reached(run); i++) {
    assert.ok(['queued', 'running'].includes(run.state), JSON.stringify(run))
    await (adapter.advance?.() ?? delay(50))
    run = checkTransition(run, await result('status', { run_id: run.run_id }))
  }
  assert.ok(
    reached(run),
    'Timed out waiting for run state: ' + JSON.stringify(run)
  )
  return run
}

function complete(run, result, adapter) {
  return observe(run, result, adapter, (r) => r.state === 'succeeded')
}

async function artifactReference(result, run_id) {
  const listing = await result('outputs', { run_id })
  assert.equal(listing.run_id, run_id)
  const [producer, files] =
    Object.entries(listing.outputs).find(([, items]) => items.length) ?? []
  assert.ok(files?.length, 'Expected at least one result')
  const { name, media_type, artifact_revision } = files[0]
  const node_path = listing.node_paths?.[producer]
  const ref = {
    run_id,
    name,
    ...(node_path ? { node_path } : { qualified_id: producer }),
  }
  return { producer, ref, media_type, artifact_revision }
}

async function readArtifact(result, reject, run_id) {
  const { ref, media_type, artifact_revision } = await artifactReference(
    result,
    run_id
  )
  await reject(
    'artifact',
    { ...ref, offset: 0, artifact_revision: 'obsolete' },
    'artifact_changed'
  )
  let offset = 0
  let revision = artifact_revision
  const buffers = []
  do {
    assert.ok(
      buffers.length < 256,
      'Artifact pagination did not terminate for a small fixture'
    )
    const chunk = await result('artifact', {
      ...ref,
      offset,
      ...(revision && { artifact_revision: revision }),
    })
    assert.equal(chunk.name, ref.name)
    assert.equal(chunk.media_type, media_type)
    revision ??= chunk.artifact_revision
    assert.equal(chunk.artifact_revision, revision)
    const bytes = Buffer.from(chunk.data, 'base64')
    assert.ok(bytes.length > 0)
    assert.equal(bytes.toString('base64'), chunk.data)
    buffers.push(bytes)
    if (chunk.next_offset !== null)
      assert.equal(chunk.next_offset, offset + bytes.length)
    offset = chunk.next_offset
  } while (offset !== null)
  return { ref, revision, bytes: Buffer.concat(buffers) }
}

// Update the isolated fixture only after the listing, before any artifact
// request. A made-up revision would not prove the retained listing went stale.
function historicalArtifactScenario(scenario) {
  scenario(
    'ART-01 historical output changed before its first read',
    ['submit', 'status', 'outputs', 'artifact'],
    async ({ adapter, header, registry, result, reject }) => {
      const network = fileGraph(header.id)
      const run = await complete(
        await result('submit', { ...revision(registry), network }),
        result,
        adapter
      )
      const { producer, ref, artifact_revision } = await artifactReference(
        result,
        run.run_id
      )
      assert.ok(
        artifact_revision,
        'The fixture must publish a revision with its listing'
      )
      adapter.replaceRecordedArtifact({ ...ref, producer })
      await reject(
        'artifact',
        { ...ref, offset: 0, artifact_revision },
        'artifact_changed'
      )
      assert.deepEqual(await result('status', { run_id: run.run_id }), run)
    },
    'full'
  )
}

async function exerciseCapabilities({
  adapter,
  header,
  registry,
  args,
  result,
  reject,
  completed,
}) {
  const supported = (op) => header.operations.includes(op)
  const scope = { configuration_digest: header.configuration_digest }
  const staleDigest =
    'sha256:' + (scope.configuration_digest.endsWith('0') ? '1' : '0').repeat(64)
  if (supported('import_workflow_source')) {
    const sample = adapter.sourceSample
    assert.ok(sample, 'Provide source for the fixture’s own language')
    const draft = await result('import_workflow_source', { ...scope, ...sample })
    assert.equal(draft.configuration_digest, scope.configuration_digest)
    validates('workflow-v1', draft.document)
    await reject(
      'import_workflow_source',
      { ...scope, ...sample, language: 'unknown' },
      'unsupported_language'
    )
    if (scope.configuration_digest)
      await reject(
        'import_workflow_source',
        { ...sample, configuration_digest: staleDigest },
        'stale_configuration'
      )
  }
  if (supported('discover_nodes')) {
    const found = await result('discover_nodes', {
      ...scope,
      query: adapter.candidateQuery,
    })
    assert.ok(found.scopes.includes(found.scope))
    const ids = found.candidates.map(({ id }) => id)
    assert.equal(new Set(ids).size, ids.length)
    assert.ok(ids.length, 'Full fixture must provide a candidate')
    const selection = { ...scope, scope: found.scope, candidate_ids: [ids[0]] }
    const proposal = await result('inspect_discovered_nodes', selection)
    assert.notDeepEqual(proposal.configuration, header.configuration)
    if (header.features?.includes('configure_validation')) {
      const check = await result('configure', {
        ...scope,
        configuration: proposal.configuration,
        validate_only: true,
      })
      assert.deepEqual(check, { valid: true, problems: [] })
    }
    const after = (await result('describe')).__backend
    assert.deepEqual(after.configuration, header.configuration)
    assert.equal(after.configuration_digest, header.configuration_digest)
    assert.equal(after.registry_digest, header.registry_digest)
    await reject(
      'inspect_discovered_nodes',
      { ...selection, configuration_digest: staleDigest },
      'stale_configuration'
    )
  }
  if (supported('migrate')) {
    const original = fileGraph(header.id)
    const migrated = await result('migrate', { document: original })
    assert.deepEqual(migrated.network.workflow, original.workflow)
    assert.deepEqual(
      (await result('migrate', { document: migrated.network })).changes,
      []
    )
  }
  if (supported('write_workflow')) {
    const location = header.workflow_locations.find((l) => l.writable)
    assert.ok(location)
    const collection = { ...scope, location_id: location.id }
    const file = { ...collection, workflow_name: 'trial.json' }
    const create = { ...file, expected_revision: null, network: args.network }
    const first = await result('write_workflow', create)
    assert.deepEqual((await result('list_workflows', collection)).entries, [
      first,
    ])
    await reject('write_workflow', create, 'workflow_conflict')
    const network = { ...args.network, extensions: { 'test.note': 'next' } }
    const update = { ...file, expected_revision: first.revision, network }
    const next = await result('write_workflow', update)
    assert.notEqual(first.revision, next.revision)
    await reject(
      'write_workflow',
      { ...update, network: args.network },
      'workflow_conflict'
    )
    assert.deepEqual(await result('read_workflow', file), { ...next, network })
  }
  if (supported('resolve_files')) {
    const query = {
      ...scope,
      target_type: adapter.preview,
      connections: { inputs: {}, outputs: {} },
    }
    const preview = await result('resolve_files', query)
    assert.ok(preview.message)
    if (preview.inherited_configuration)
      validates('parameters', preview.inherited_configuration)
    await reject(
      'resolve_files',
      { ...query, configuration_digest: '' },
      'stale_configuration'
    )
  }
  if (supported('read_parameters')) {
    const query = { ...scope, ...adapter.resource }
    const first = await result('read_parameters', query)
    validates('parameters', first.parameters)
    if (supported('write_parameters')) {
      const parameters = structuredClone(first.parameters)
      parameters['Time step'].value = '0.002'
      const write = { ...query, parameters, expected_revision: first.revision }
      const saved = await result('write_parameters', write)
      assert.notEqual(saved.revision, first.revision)
      await reject(
        'write_parameters',
        { ...write, parameters: first.parameters },
        'parameter_conflict'
      )
      assert.deepEqual(await result('read_parameters', query), {
        ...saved,
        parameters,
      })
    }
  }

  const network = adapter.artifactGraph?.(registry) ?? fileGraph(header.id)
  const submission = { ...revision(registry), network }
  assert.equal((await result('validate', submission)).valid, true)
  const final = await complete(
    await result('submit', submission),
    result,
    adapter
  )
  const query = { run_id: final.run_id }
  assert.deepEqual(await result('status', query), final)
  for (const op of ['pause', 'resume', 'cancel']) {
    if (!supported(op)) continue
    const reply = await result(op, query)
    assert.equal(reply.run_id, final.run_id)
    assert.equal(reply.state, final.state)
  }
  if (supported('logs')) {
    const page = await result('logs', { ...query, limit: 4 })
    assert.equal(page.run_id, query.run_id)
    assert.ok(
      Object.values(page.logs).reduce((n, s) => n + Buffer.byteLength(s), 0) <=
        4
    )
  }
  const sourceArtifact = supported('artifact')
    ? await readArtifact(result, reject, final.run_id)
    : undefined
  if (supported('export_run_bash')) {
    const exported = await result('export_run_bash', query)
    assert.equal(exported.run_id, query.run_id)
    assert.ok(exported.script.trim())
    assert.deepEqual(await result('status', query), final)
  }
  if (supported('replay')) {
    const replay = await result('replay', query)
    assert.notEqual(replay.run_id, final.run_id)
    const checkSource = (run) => {
      if (adapter.requireReplaySource || run.source_run_id !== undefined)
        assert.equal(
          run.source_run_id,
          final.run_id,
          'Unexpected replay source_run_id'
        )
    }
    checkSource(replay)
    const replayed = await complete(replay, result, adapter)
    checkSource(replayed)
    assert.deepEqual(await result('status', query), final)
    if (sourceArtifact) {
      const replayArtifact = await readArtifact(result, reject, replayed.run_id)
      assert.equal(replayArtifact.ref.name, sourceArtifact.ref.name)
      const sourceAgain = await readArtifact(result, reject, final.run_id)
      assert.deepEqual(sourceAgain, sourceArtifact)
      if (adapter.replayArtifactBytes) {
        const [original, next] = adapter.replayArtifactBytes
        assert.deepEqual(sourceArtifact.bytes, Buffer.from(original))
        assert.deepEqual(replayArtifact.bytes, Buffer.from(next))
      }
      if (!replayArtifact.bytes.equals(sourceArtifact.bytes)) {
        assert.notEqual(replayArtifact.revision, sourceArtifact.revision)
        await reject(
          'artifact',
          {
            ...replayArtifact.ref,
            offset: 0,
            artifact_revision: sourceArtifact.revision,
          },
          'artifact_changed'
        )
      }
    }
  }
  if (supported('configure')) {
    const configuration = structuredClone(header.configuration)
    adapter.editDraft(configuration)
    const saved = await result('configure', { ...scope, configuration })
    assert.notEqual(
      saved.__backend.configuration_digest,
      header.configuration_digest
    )
    const after = await result('describe')
    assert.deepEqual(
      after.__backend.configuration,
      saved.__backend.configuration
    )
    assert.equal(
      after.__backend.configuration_digest,
      saved.__backend.configuration_digest
    )
    await reject(
      'configure',
      { ...scope, configuration: header.configuration },
      'stale_configuration'
    )
  }
  const known = service.$defs.operation.enum.filter(supported)
  assert.deepEqual([...completed].sort(), known.sort())
}

module.exports = {
  historicalArtifactScenario,
  exerciseCapabilities,
  leaf,
  complete,
  checkTransition,
  observe,
}
