import { expect, it } from 'vitest'
import { parseBash } from './bashWords.ts'
import { proposeCommands } from './bashProposal.ts'

it('separates the SSH host, command template and editable arguments', () => {
  const script = `count="$1"
ssh alice@compute.test "cd case && /path/to/executable --option arg1 arg2 --option $count"
ssh alice@compute.test 'cd case && /bin/pwd'`
  const { document, edits } = proposeCommands(
    parseBash(script, ['3']),
    '/remote home'
  )
  expect(edits.map((e) => e.path)).toEqual([
    ['Hosts', 'compute_test'],
    ['Executables', 'executable'],
    ['Executables', 'pwd'],
  ])
  expect(edits[0]).toMatchObject({
    action: 'add',
    entry: {
      ssh: { user: { value: 'alice' } },
      address: { value: 'compute.test' },
      workdir: { value: '/remote home/case' },
    },
  })
  expect(edits[1]).toMatchObject({
    entry: {
      binary: { value: '/usr/bin/env' },
      argv: {
        0: { value: '-C' },
        1: { value: '{workdir}' },
        2: { value: '/path/to/executable' },
        3: { value: '--option' },
        4: { value: '{config.arg2}' },
        6: { value: '--option' },
        7: { value: '{config.arg5}' },
      },
    },
  })
  const { nodes, edges } = document.workflow
  expect(nodes['0']).toMatchObject({
    type: 'orchestrator::executable',
    configuration: { arg2: 'arg1', arg3: 'arg2', arg5: '3' },
  })
  expect(edges['1']).toEqual({
    source: { node: '0', port: 'Completed' },
    target: { node: '1', port: 'After' },
  })
})

it('keeps distinct users, working directories and local launches separate', () => {
  const text = `ssh a@host '/bin/pwd'
ssh b@host 'cd /work && /bin/pwd'
ssh a@host 'cd /work && /bin/pwd'
/usr/bin/sort "a b"`
  const { document, edits } = proposeCommands(
    parseBash(text, []),
    '/home/a',
    '/tmp/work'
  )
  expect(
    edits.filter((e) => e.path[0] === 'Hosts').map((e) => e.path[1])
  ).toEqual(['host', 'host_2', 'host_3', 'local'])
  expect(edits.find((e) => e.path[1] === 'local')).toMatchObject({
    entry: { workdir: { value: '/tmp/work' } },
  })
  expect(document.workflow.nodes['3']).toMatchObject({
    type: 'orchestrator::sort',
  })
})

it.each([
  "ssh host 'cd relative && /bin/pwd'",
  "ssh host 'cd - && /bin/pwd'",
  "ssh host -c 'cd /work && /bin/pwd'",
  "ssh -bad 'cd /work && /bin/pwd'",
  "ssh host 'cd /work; /bin/pwd'",
  "ssh host 'cd /work && /bin/pwd && /bin/pwd'",
  "ssh host 'cd /work && /bin/echo $(date)'",
  "ssh host 'cd /work && /bin/echo $HOME'",
  "ssh host 'cd /work && /bin/pwd | sort'",
  "ssh host 'cd /work && relative'",
  "ssh host 'cd /work && /bin/pwd\n/bin/pwd'",
  '/bin/pwd',
])('rejects ambiguous or unsupported commands: %s', (script) => {
  expect(() => proposeCommands(parseBash(script, []))).toThrow()
})
