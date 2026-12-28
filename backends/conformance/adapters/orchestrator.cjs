const orchestratorCommand = require('../orchestrator-command.cjs')
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { leaf } = require('../scenarios/capabilities.cjs')
const { subprocess } = require('../subprocess.cjs')

function orchestrator(t, profileName, target) {
  const home = mkdtempSync(join(tmpdir(), 'coral-conformance-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const file = join(home, 'backend.json')
  const runs = join(home, 'runs')
  const configuration = {
    General: { runs_directory: leaf(runs) },
    Hosts: {},
    Executables: {},
    'Default node settings': { Parameters: {} },
  }
  if (profileName === 'full') {
    const stage = join(home, 'stage')
    // A counterexample to assuming that replay must return the original bytes:
    // keep the program and recorded inputs unchanged, but vary its local result.
    writeFileSync(
      stage,
      [
        '#!/bin/sh',
        'if [ -f "$1" ]; then',
        '  printf "replayed sample" > sample.txt',
        'else',
        '  printf "original sample" > sample.txt',
        '  touch "$1"',
        'fi',
        '',
      ].join('\n'),
      { mode: 0o700 }
    )
    writeFileSync(
      join(home, 'controls.json'),
      JSON.stringify({ 'Time step': leaf('0.001') })
    )
    configuration.Hosts.local = {
      connection: leaf('Local'),
      root: leaf(home),
      directories: { workdir: leaf(home), rundir: leaf(join(home, 'work')) },
    }
    configuration.workflow_locations = {
      shared: {
        target: leaf('local'),
        directory: leaf(home),
        writable: leaf('true'),
      },
    }
    configuration.Executables.Stage = {
      target: leaf('local'),
      kind: leaf('General executable'),
      node_id: leaf('Stage'),
      binary: leaf(stage),
      argv: { 0: leaf(join(home, 'has-produced-sample')) },
      dependency_ports: leaf('true'),
      outputs: { sample: { type: leaf('file'), path: leaf('sample.txt') } },
    }
    configuration.Executables.Solver = {
      target: leaf('local'),
      kind: leaf('V1 compatible backend'),
      transport: leaf('CLI'),
      node_id: leaf('Solver'),
      binary: leaf('/bin/true'),
      environment: { CORAL_PLUGIN: leaf(join(home, 'solver.so')) },
    }
    configuration['Default node settings'].Parameters.Parameters = {
      target: leaf('local'),
    }
  }
  const release = join(home, 'release')
  if (profileName === 'controls') {
    // The test releases the first stage only after receiving a pause reply.
    // Bound the wait even if the test process disappears.
    const barrier = join(home, 'barrier')
    writeFileSync(
      barrier,
      [
        '#!/bin/sh',
        'n=0',
        'while [ ! -f "$1" ]; do',
        '  n=$((n + 1))',
        '  [ "$n" -lt 1200 ] || exit 1',
        '  sleep 0.05',
        'done',
        '',
      ].join('\n'),
      { mode: 0o700 }
    )
    configuration.Hosts.local = {
      connection: leaf('Local'),
      root: leaf(home),
      directories: { workdir: leaf(home), rundir: leaf(join(home, 'work')) },
    }
    configuration.Executables.Barrier = {
      target: leaf('local'),
      kind: leaf('General executable'),
      node_id: leaf('Barrier'),
      binary: leaf(barrier),
      argv: { 0: leaf(release) },
      dependency_ports: leaf('true'),
    }
  }
  if (target) {
    configuration.Hosts.local ??= {
      connection: leaf('Local'),
      root: leaf(home),
      directories: { workdir: leaf(home), rundir: leaf(join(home, 'work')) },
    }
    configuration.Executables.Delegated = {
      kind: leaf('V1 compatible backend'),
      transport: leaf('CLI'),
      node_id: leaf('Delegated'),
      target: leaf('local'),
      ...target,
    }
  }
  writeFileSync(
    file,
    JSON.stringify({ backend: { id: 'orchestrator' }, configuration })
  )
  const command = [...orchestratorCommand, '--configuration', file]
  const env = {
    ...process.env,
    HOME: home,
    PATH: home + ':' + process.env.PATH,
    XDG_CONFIG_HOME: home,
    XDG_STATE_HOME: home,
  }
  return {
    requireReplaySource: true,
    replayArtifactBytes: ['original sample', 'replayed sample'],
    controlStage: 'orchestrator::Barrier',
    releaseStage: () => writeFileSync(release, ''),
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
    resource: {
      target_type: 'orchestrator::Solver',
      resource_id: 'controls.json',
    },
    preview: 'orchestrator::Parameters',
    requiredFeatures: ['configure_validation', 'source_language:bash'],
    sourceSample: {
      language: 'bash',
      source: '/bin/echo hello',
      options: { mode: 'propose', local_workdir: home },
    },
    candidateQuery: 'stage',
    invalidDraft(configuration) {
      configuration.General.runs_directory.value = ''
      return ['General', 'runs_directory']
    },
    editDraft(configuration) {
      configuration.General.runs_directory.value = join(
        home,
        'another-directory'
      )
    },
    replaceRecordedArtifact({ run_id, name, producer }) {
      const state = JSON.parse(
        readFileSync(join(runs, run_id, producer, 'state.json'), 'utf8')
      )
      const path = join(state.directory, name)
      // A size-only revision must miss this change, even if the fixture changes.
      const bytes = readFileSync(path)
      if (!bytes.length) throw new Error('Expected a non-empty artifact')
      bytes[0] ^= 1
      writeFileSync(path, bytes)
    },
    serve: ['--', ...command],
    env,
    exchange: subprocess(command[0], [...command.slice(1), 'exchange'], env),
  }
}
module.exports = { orchestrator }
