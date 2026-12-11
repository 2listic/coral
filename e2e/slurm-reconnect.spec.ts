import { _electron as electron, expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'

// The tutorial Compose stack supplies the SSH identity, known hosts and Slurm.
test('a submitted Slurm job survives desktop restart and its artifact is readable', async ({}, info) => {
  test.skip(
    process.env.DEALIIX_SLURM_E2E !== '1',
    'Requires the local tutorial Compose stack'
  )
  test.setTimeout(150_000)
  const service = 'dealiix-virtual-human-electron-backend-1'
  const root = '/tmp/dealiix-contract-' + randomUUID()
  const docker = (...args: string[]) =>
    execFileSync('docker', args, { encoding: 'utf8' })
  docker('exec', service, 'mkdir', '-p', root + '/tools')
  docker('cp', 'schemas', service + ':' + root + '/schemas')
  docker(
    'cp',
    'tools/orchestrator',
    service + ':' + root + '/tools/orchestrator'
  )
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '',
    pattern_description: '',
  })
  const profile = {
    runs_directory: leaf(root + '/records'),
    Hosts: {
      cluster: {
        address: leaf('coral-ssh-slurm'),
        workdir: leaf(root),
        rundir: leaf(root + '/jobs'),
        scheduler: leaf('slurm'),
        ssh: {
          user: leaf('root'),
          identity_file: leaf('/run/tutorial-ssh/id_ed25519'),
          known_hosts_file: leaf(
            '/app/shared-data/virtual-human/known-hosts/coral-ssh-slurm'
          ),
        },
      },
    },
    Executables: {
      Probe: {
        node_id: leaf('Probe'),
        target: leaf('cluster'),
        binary: leaf('/bin/sh'),
        argv: {
          0: leaf('-c'),
          1: leaf('sleep 9 && echo local-slurm > result.txt'),
        },
      },
    },
  }
  const file = info.outputPath('profile.json')
  await writeFile(file, JSON.stringify(profile))
  docker('cp', file, service + ':' + root + '/profile.json')
  const command = [
    execFileSync('which', ['docker'], { encoding: 'utf8' }).trim(),
    'exec',
    '-i',
    service,
    'python3',
    root + '/tools/orchestrator/orchestrator',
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
        DEALIIX_BACKEND_COMMAND: JSON.stringify(command),
        DEALIIX_CONFIGURATION: '',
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
    const { run_id } = await exchange('submit', {
      configuration_digest: header.configuration_digest,
      registry_digest: header.registry_digest,
      request_key: randomUUID(),
      network,
    })
    const record = root + '/records/' + run_id + '/0/state.json'
    const state = () => JSON.parse(docker('exec', service, 'cat', record))
    await expect
      .poll(() => {
        try {
          return state().job_id
        } catch {
          return undefined
        }
      })
      .toBeTruthy()
    const job = state().job_id
    const running = docker(
      'exec',
      'dealiix-virtual-human-coral-ssh-slurm-1',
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
    const key = Object.keys(outputs).find((id) =>
      outputs[id].some((f: { name: string }) => f.name === 'result.txt')
    )
    expect(key).toBeDefined()
    const artifact = await exchange('artifact', {
      run_id,
      node_path: node_paths[key!],
      name: 'result.txt',
      offset: 0,
    })
    expect(Buffer.from(artifact.data, 'base64').toString()).toBe(
      'local-slurm\n'
    )
    const evidence = info.outputPath('slurm-job.json')
    await writeFile(
      evidence,
      JSON.stringify({
        job,
        run_id,
        node_path: node_paths[key!],
        revision: artifact.artifact_revision,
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
