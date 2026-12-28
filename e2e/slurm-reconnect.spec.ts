import { _electron as electron, expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

// Use a private Compose scheduler on CI, or the explicitly selected tutorial stack.
test('a submitted Slurm job survives desktop restart and its artifact is readable', async ({}, info) => {
  test.skip(
    process.env.DEALIIX_SLURM_E2E !== '1',
    'Requires the SSH/Slurm Compose test stack'
  )
  test.setTimeout(150_000)
  const key = process.env.CORAL_SLURM_TEST_KEY
  const service = 'dealiix-virtual-human-electron-backend-1'
  const scheduler = key
    ? process.env.CORAL_SLURM_CONTAINER
    : 'dealiix-virtual-human-coral-ssh-slurm-1'
  if (!scheduler) throw new Error('Missing isolated Slurm container')
  const root = '/tmp/dealiix-contract-' + randomUUID()
  const docker = (...args: string[]) =>
    execFileSync('docker', args, { encoding: 'utf8' })
  let port = '22'
  let knownHosts = '/app/shared-data/virtual-human/known-hosts/coral-ssh-slurm'
  if (key) {
    port = docker('port', scheduler, '22/tcp').trim().split(':').at(-1)!
    knownHosts = info.outputPath('known_hosts')
    const publicKey = docker(
      'exec',
      scheduler,
      'cat',
      '/etc/ssh/ssh_host_ed25519_key.pub'
    )
    await writeFile(knownHosts, '[127.0.0.1]:' + port + ' ' + publicKey)
  } else {
    docker('exec', service, 'mkdir', '-p', root + '/backends')
    docker('cp', 'schemas', service + ':' + root + '/schemas')
    docker('cp', 'backends/python', service + ':' + root + '/backends/python')
  }
  const records = key ? info.outputPath('records') : root + '/records'
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '',
    pattern_description: '',
  })
  const profile = {
    General: { runs_directory: leaf(records) },
    Hosts: {
      cluster: {
        address: leaf(key ? '127.0.0.1' : 'coral-ssh-slurm'),
        connection: leaf('SSH'),
        root: leaf(root),
        directories: { workdir: leaf(root), rundir: leaf(root + '/jobs') },
        slurm_profiles: { batch: { nodes: leaf('1') } },
        ssh: {
          user: leaf('root'),
          port: leaf(port),
          identity_file: leaf(key ?? '/run/tutorial-ssh/id_ed25519'),
          known_hosts_file: leaf(knownHosts),
        },
      },
    },
    Executables: {
      Probe: {
        kind: leaf('General executable'),
        slurm_profile: leaf('batch'),
        node_id: leaf('Probe'),
        target: leaf('cluster'),
        binary: leaf('/bin/sh'),
        argv: {
          0: leaf('-c'),
          1: leaf('echo started && sleep 12 && echo local-slurm > result.txt'),
        },
      },
    },
  }
  const file = info.outputPath('profile.json')
  await writeFile(
    file,
    JSON.stringify({ backend: { id: 'orchestrator' }, configuration: profile })
  )
  if (!key) docker('cp', file, service + ':' + root + '/profile.json')
  const command = key
    ? [resolve('backends/python/src/orchestrator'), '--configuration', file]
    : [
        execFileSync('which', ['docker'], { encoding: 'utf8' }).trim(),
        'exec',
        '-i',
        service,
        'python3',
        root + '/backends/python/src/orchestrator',
        '--configuration',
        root + '/profile.json',
      ]
  const launch = () =>
    electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: info.outputPath('user'),
        CORAL_BACKEND_COMMAND: JSON.stringify(command),
        CORAL_CONFIGURATION: '',
      },
    })
  let app = await launch()
  try {
    let page = await app.firstWindow()
    const exchange = async (operation: string, fields = {}) => {
      const reply = await page.evaluate(
        async (request) => window.electron.workflow.exchange(request as never),
        { version: 1, operation, ...fields }
      )
      if ('error' in reply) throw new Error(JSON.stringify(reply.error))
      return reply.result as any
    }
    const header = (await exchange('describe')).__backend
    const type = 'orchestrator::Probe'
    const network = {
      version: 1,
      registry: 'root',
      registries: { root: { [type]: { inputs: {}, outputs: {} } } },
      workflow: {
        nodes: { 0: { kind: 'registered', id: 'probe', type } },
        edges: {},
      },
    }
    const submit = () =>
      exchange('submit', {
        configuration_digest: header.configuration_digest,
        registry_digest: header.registry_digest,
        request_key: randomUUID(),
        network,
      })
    async function waitForJob(id: string) {
      const record = records + '/' + id + '/0/state.json'
      let job: string | undefined
      await expect
        .poll(
          () => {
            try {
              const content = key
                ? readFileSync(record, 'utf8')
                : docker('exec', service, 'cat', record)
              job = JSON.parse(content).job_id
              return job
            } catch (error) {
              if (key && (error as NodeJS.ErrnoException).code !== 'ENOENT')
                throw error
              return undefined
            }
          },
          { timeout: 30000 }
        )
        .toBeTruthy()
      return job
    }
    const { run_id } = await submit()
    const job = await waitForJob(run_id)
    const running = docker(
      'exec',
      scheduler,
      'scontrol',
      'show',
      'job',
      String(job)
    )
    expect(running).toContain('JobId=' + job)
    await app.close()
    app = await launch()
    page = await app.firstWindow()
    await exchange('describe')
    await expect
      .poll(async () => (await exchange('status', { run_id })).state, {
        timeout: 65_000,
      })
      .toBe('succeeded')
    const { outputs, node_paths } = await exchange('outputs', { run_id })
    const outputId = Object.keys(outputs).find((id) =>
      outputs[id].some((f: { name: string }) => f.name === 'result.txt')
    )
    expect(outputId).toBeDefined()
    const artifact = await exchange('artifact', {
      run_id,
      node_path: node_paths[outputId!],
      name: 'result.txt',
      offset: 0,
    })
    expect(Buffer.from(artifact.data, 'base64').toString()).toBe(
      'local-slurm\n'
    )
    const status = await exchange('status', { run_id })
    expect(status.nodes['0'].state).toBe('succeeded')
    const { logs } = await exchange('logs', { run_id })
    expect(logs['0']).toContain('started')
    const second = await submit()
    const cancelledJob = await waitForJob(second.run_id)
    await exchange('cancel', { run_id: second.run_id })
    await expect
      .poll(
        async () => (await exchange('status', { run_id: second.run_id })).state,
        { timeout: 30000 }
      )
      .toBe('cancelled')
    expect(
      docker('exec', scheduler, 'squeue', '-h', '-o', '%i').trim().split('\n')
    ).not.toContain(cancelledJob)
    const evidence = info.outputPath('slurm-job.json')
    await writeFile(
      evidence,
      JSON.stringify({
        job,
        run_id,
        node_path: node_paths[outputId!],
        revision: artifact.artifact_revision,
        cancelled_run_id: second.run_id,
        cancelled_job_id: cancelledJob,
      })
    )
    await info.attach('slurm-job', {
      path: evidence,
      contentType: 'application/json',
    })
  } finally {
    await app.close()
  }
})
