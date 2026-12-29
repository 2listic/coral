import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect, test } from '@playwright/test'

test('MCP edits a backend profile with schema defaults and stable executable identity', async ({}, info) => {
  const source = info.outputPath('source.json')
  const profile = info.outputPath('backend.config.json')
  const workdir = info.outputPath('work')
  await mkdir(workdir, { recursive: true })
  await writeFile(
    source,
    JSON.stringify({
      General: { runs_directory: info.outputPath('records') },
      Hosts: {},
      Executables: {},
    })
  )
  const interpreter = execFileSync(
    'python3',
    ['-c', 'import sys; print(sys.executable)'],
    {
      encoding: 'utf8',
    }
  ).trim()
  await writeFile(
    profile,
    execFileSync(interpreter, [
      'backends/python/src/orchestrator',
      'compile-profile',
      source,
    ])
  )
  const original = await readFile(profile, 'utf8')
  const client = new Client({ name: 'configuration-regression', version: '1' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        resolve('dist-electron/tools/workflow-mcp/server.mjs'),
        '--backend',
        interpreter,
        '--backend-arg',
        resolve('backends/python/src/orchestrator'),
        '--configuration',
        profile,
      ],
    })
  )
  try {
    const call = (name: string, args: Record<string, unknown> = {}) =>
      client.callTool({ name, arguments: args })
    const read = async (path: string[]) =>
      (
        await call('describe_backend_configuration', {
          configuration_path: path,
          refresh: true,
        })
      ).structuredContent
    const initial = await read(['Hosts'])
    expect(initial).toMatchObject({
      using_configuration_file: true,
      configuration: {},
      entries: expect.arrayContaining([
        expect.objectContaining({
          alternatives: expect.arrayContaining([
            expect.objectContaining({
              drafts: expect.arrayContaining([
                expect.objectContaining({
                  type: 'section',
                  entry: expect.any(Object),
                }),
              ]),
            }),
          ]),
        }),
      ]),
    })
    const leaf = (value: string) => ({
      value,
      default_value: value,
      documentation: '',
      editor: { kind: 'text' },
    })
    const executable = {
      action: 'add',
      path: ['Executables', 'RunPythonScript'],
      entry: {
        target: leaf('local'),
        kind: leaf('General executable'),
        node_id: leaf('RunPythonScript'),
        binary: leaf(interpreter),
        instance_file_ports: leaf('true'),
        instance_argv: leaf('true'),
      },
    }
    const preview = (
      edits: unknown[],
      digest = initial?.configuration_digest
    ) =>
      call('preview_backend_configuration', {
        edits,
        configuration_digest: digest,
      })
    expect(
      (await preview([executable])).structuredContent?.error
    ).toMatchObject({
      code: 'invalid_configuration',
      message: expect.stringContaining('Hosts'),
    })
    const draft = (
      await preview([
        {
          action: 'add',
          path: ['Hosts', 'local'],
          entry: {
            connection: leaf('Local'),
            root: leaf(workdir),
            directories: {
              workdir: leaf(workdir),
              rundir: leaf(info.outputPath('runs')),
            },
          },
        },
        executable,
      ])
    ).structuredContent
    expect(draft).toMatchObject({ valid: true })
    expect(initial?.features).toContain('configure_validation')
    const check = (configuration: unknown, validate_only?: boolean) =>
      call('check_backend_configuration', {
        configuration,
        configuration_digest: draft?.configuration_digest,
        validate_only,
      })
    expect((await check(draft?.configuration, true)).structuredContent).toEqual(
      {
        valid: true,
        problems: [],
        configuration_digest: initial?.configuration_digest,
      }
    )
    const overlap = structuredClone(draft?.configuration) as {
      Hosts: { local: { directories: { rundir: { value: string } } } }
    }
    overlap.Hosts.local.directories.rundir.value = info.outputPath('records')
    expect((await check(overlap)).structuredContent).toEqual({
      valid: true,
      configuration_digest: initial?.configuration_digest,
    })
    expect((await check(overlap, true)).structuredContent).toEqual({
      valid: false,
      problems: [
        {
          path: ['Hosts', 'local', 'directories', 'rundir'],
          message: expect.stringContaining('distinct from runs_directory'),
        },
      ],
      configuration_digest: initial?.configuration_digest,
    })
    overlap.Hosts.local.directories.rundir.value = 'relative'
    expect((await check(overlap, true)).structuredContent?.error).toMatchObject(
      {
        code: 'invalid_configuration',
      }
    )
    expect(await readFile(profile, 'utf8')).toBe(original)
    const apply = (configuration: unknown, digest: unknown) =>
      call('apply_backend_configuration', {
        configuration,
        configuration_digest: digest,
      })
    const applied = await apply(
      draft?.configuration,
      draft?.configuration_digest
    )
    expect(applied.structuredContent).toMatchObject({
      destination: 'backend_profile',
      save_required: false,
      result: {
        'orchestrator::RunPythonScript': {
          dynamic_ports: {
            inputs: expect.any(Object),
            outputs: expect.any(Object),
          },
          configuration: { arguments: expect.any(Object) },
        },
      },
    })
    expect(
      (await preview([executable])).structuredContent?.error
    ).toMatchObject({
      code: 'stale_configuration',
    })
    const configured = await read([])
    const digest = configured?.configuration_digest
    const replaced = await preview(
      [
        {
          action: 'replace',
          path: ['Executables'],
          entry: {
            RunPythonScript: {
              ...executable.entry,
              node_id: leaf('Replacement'),
            },
          },
        },
      ],
      digest
    )
    expect(replaced.structuredContent?.error).toMatchObject({
      code: 'configuration_entry_identity_changed',
      configuration_path: ['Executables', 'RunPythonScript'],
    })
    const modified = await preview(
      [
        { action: 'rename', path: ['Hosts', 'local'], name: 'worker' },
        {
          action: 'set_value',
          path: ['Executables', 'RunPythonScript', 'instance_file_ports'],
          value: 'false',
        },
        {
          action: 'remove',
          path: ['Executables', 'RunPythonScript', 'instance_argv'],
        },
      ],
      digest
    )
    expect(modified.structuredContent).toMatchObject({
      valid: true,
      configuration: {
        Executables: {
          RunPythonScript: {
            target: { value: 'worker', default_value: 'worker' },
            instance_file_ports: { value: 'false', default_value: 'true' },
          },
        },
      },
    })
    const changed = await apply(
      modified.structuredContent?.configuration,
      digest
    )
    expect(changed.isError).toBeFalsy()
    const saved = await read(['Executables'])
    const settings = saved?.configuration as Record<
      string,
      Record<string, unknown>
    >
    expect(settings.RunPythonScript.instance_argv).toBeUndefined()
    expect(saved?.configuration_digest).not.toBe(digest)
  } finally {
    await client.close()
  }
})

test('the unified MCP checks a mock draft without writing the profile', async ({}, info) => {
  const profile = info.outputPath('legacy.json')
  const original = JSON.stringify({
    backend: { id: 'mock' },
    configuration: {
      Greeting: {
        value: 'hello',
        default_value: 'hello',
        documentation: '',
        pattern: '[Anything]',
        pattern_description: '[Anything]',
      },
    },
  })
  await writeFile(profile, original)
  const client = new Client({ name: 'configuration-capability', version: '1' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        resolve('dist-electron/tools/workflow-mcp/server.mjs'),
        '--backend',
        process.execPath,
        '--backend-arg',
        resolve('backends/mock/src/backend.cjs'),
        '--configuration',
        profile,
      ],
    })
  )
  try {
    const configuration = JSON.parse(original).configuration
    configuration.Greeting.value = 'draft'
    const check = (validate_only: boolean) =>
      client.callTool({
        name: 'check_backend_configuration',
        arguments: { configuration, validate_only },
      })
    expect((await check(false)).structuredContent?.valid).toBe(true)
    const result = await check(true)
    expect(result.isError).toBeFalsy()
    expect(result.structuredContent).toMatchObject({
      valid: true,
      problems: [],
    })
    expect(await readFile(profile, 'utf8')).toBe(original)
  } finally {
    await client.close()
  }
})
