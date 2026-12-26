import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { SavedWorkflow } from '../../src/lib/types/executionService'
import {
  compactWorkflow,
  linkedInterfaceSelection,
  executionWorkflow,
  type LinkedDocument,
  type WorkflowGraph,
} from '../../protocol/linkedWorkflows'
import {
  createWorkflowLink,
  resolveWorkflowLinks,
  saveLinkedWorkflow,
} from './linkedWorkflows'
import { readLocalWorkflow } from './localWorkflowFiles'

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'coral-links-'))
})
afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

const graph = (
  nodes: WorkflowGraph['nodes'] = {},
  edges: WorkflowGraph['edges'] = {}
): LinkedDocument => ({
  version: 1,
  registry: 'test',
  registries: { test: {} },
  workflow: { nodes, edges },
})
const link = (path: string) => ({
  kind: 'group',
  inputs: {},
  outputs: {},
  link: { path },
})
const check = (document: unknown) => document as SavedWorkflow
const write = (name: string, document: SavedWorkflow) =>
  writeFile(join(folder, name), JSON.stringify(document))
const read = async (name: string) =>
  JSON.parse(await readFile(join(folder, name), 'utf8'))
const materialize = (document: SavedWorkflow) =>
  resolveWorkflowLinks(
    document,
    { directory: folder, fileName: 'root.json' },
    check
  )

it('resolves nested sources, pins their revisions and persists a reference-only parent', async () => {
  await write('middle.json', graph({ 0: link('leaf.json') }))
  await write('leaf.json', graph())
  const root = graph({ 0: link('middle.json') })
  const resolved = await materialize(root)
  expect(compactWorkflow(resolved.workflow, (file) => file.path)).toEqual(
    root.workflow
  )
  expect(executionWorkflow(resolved)).toMatchObject({
    extensions: {
      linked_workflow_revisions: [
        {
          path: 'middle.json',
          node_path: ['0'],
          revision: expect.stringMatching(/^sha256:/),
        },
        {
          path: 'leaf.json',
          node_path: ['0', '0'],
          revision: expect.stringMatching(/^sha256:/),
        },
      ],
    },
  })
  expect(executionWorkflow(resolved)).not.toHaveProperty('required_features')
})

it('selects only embedded root groups by effective ID and allows clearing a stale selector', () => {
  const document = graph({
    0: { kind: 'registered', type: 'File' },
    1: { kind: 'group', id: 'organ', workflow: { nodes: {}, edges: {} } },
    2: link('linked.json'),
  })
  expect(linkedInterfaceSelection(document, 'organ')).toEqual({
    id: 'organ',
    key: '1',
  })
  for (const id of ['0', '1', '2', 'missing'])
    expect(() => linkedInterfaceSelection(document, id)).toThrow(
      'embedded top-level'
    )
  document.extensions = { 'dealiix.linked_interface.v1': '5' }
  expect(() => linkedInterfaceSelection(document)).toThrow('clear')
  expect(linkedInterfaceSelection(document, null)).toBeNull()
})

it('links the advertised interface and uses its backend without importing standalone inputs', async () => {
  const content = graph({ 0: { kind: 'registered', type: 'solver' } })
  const child = graph(
    {
      0: { kind: 'registered', type: 'File' },
      1: {
        kind: 'group',
        inputs: { input: { node: '0', port: 'input' } },
        outputs: {},
        workflow: content.workflow,
      },
    },
    {
      0: {
        source: { node: '0', port: 'file' },
        target: { node: '1', port: 'input' },
      },
    }
  )
  child.extensions = { 'dealiix.linked_interface.v1': '1' }
  const profile = { backend: { id: 'test' }, configuration: {} }
  child.backend_configuration = profile
  await write('child.json', child)
  const root = graph({ 0: link('child.json') })
  const resolved = await materialize(root)
  const group = resolved.workflow.nodes[0]
  expect(group.workflow).toEqual(content.workflow)
  expect(executionWorkflow(resolved)).toMatchObject({
    required_features: ['linked_workflow_profiles'],
    extensions: {
      linked_workflow_profiles: [{ node_path: ['0'], document: profile }],
    },
  })
  expect(compactWorkflow(resolved.workflow, (file) => file.path)).toEqual({
    nodes: { 0: { ...root.workflow.nodes[0], inputs: group.inputs } },
    edges: {},
  })
  await saveLinkedWorkflow(
    group.metadata!.linked_workflow!,
    group,
    child.registries,
    child.registry,
    check
  )
  expect(await read('child.json')).toEqual(child)
})

it('retains a file dashboard as template metadata without installing it on the parent', async () => {
  const child = graph({
    0: {
      kind: 'group',
      id: 'wrapper',
      inputs: {},
      outputs: {},
      workflow: graph().workflow,
    },
  })
  const document = {
    version: 1,
    default_view: 'view',
    views: { view: { name: 'Child', panels: [] } },
  }
  child.extensions = { 'dealiix.dashboard.v1': document }
  await write('child.json', child)
  const root = graph({ 0: link('child.json') })
  const resolved = await materialize(root)
  expect(resolved.extensions).toBeUndefined()
  expect(
    resolved.workflow.nodes[0].metadata?.linked_workflow?.dashboard_template
  ).toEqual({ document, wrapper: 'wrapper' })
  expect(compactWorkflow(resolved.workflow, (file) => file.path)).toEqual(
    root.workflow
  )
  const embedded = await createWorkflowLink(
    graph(),
    { directory: folder, fileName: 'root.json' },
    (await readLocalWorkflow(join(folder, 'child.json'))).source,
    true,
    check
  )
  expect(embedded.workflow.nodes[0].metadata?.dashboard_template).toEqual({
    document,
    wrapper: 'wrapper',
  })
  expect(embedded.extensions).toBeUndefined()
})

it('rejects a cycle, a missing file and a removed port in use', async () => {
  await write('root.json', graph({ 0: link('child.json') }))
  await write('child.json', graph({ 0: link('root.json') }))
  await expect(materialize(graph({ 0: link('child.json') }))).rejects.toThrow(
    'Circular workflow link'
  )
  await expect(materialize(graph({ 0: link('missing.json') }))).rejects.toThrow(
    'missing.json'
  )
  await write('child.json', graph())
  await expect(
    materialize(
      graph(
        {
          0: {
            ...link('child.json'),
            outputs: { result: { node: '5', port: 'value' } },
          },
        },
        {
          0: {
            source: { node: '0', port: 'result' },
            target: { node: '1', port: 'value' },
          },
        }
      )
    )
  ).rejects.toThrow('connected port result was removed')
})

it('saves child content and refuses to replace newer edits from another editor', async () => {
  await write('child.json', graph())
  const root = await materialize(graph({ 0: link('child.json') }))
  const child = root.workflow.nodes[0]
  const file = child.metadata!.linked_workflow!
  child.workflow!.nodes[3] = {
    kind: 'registered',
    type: 'int',
    name: 'Updated',
  }
  const saved = await saveLinkedWorkflow(
    file,
    child,
    root.registries,
    root.registry,
    check
  )
  expect(saved.revision).not.toBe(file.source.revision)
  expect((await read('child.json')).workflow.nodes[3].name).toBe('Updated')
  expect(
    (await readLocalWorkflow(join(folder, 'child.json'))).source.revision
  ).toBe(saved.revision)
  child.workflow!.nodes[3].name = 'Older window'
  await expect(
    saveLinkedWorkflow(file, child, root.registries, root.registry, check)
  ).rejects.toThrow('changed on disk')
  expect((await read('child.json')).workflow.nodes[3].name).toBe('Updated')
})

it.each([false, true])(
  'reserves numeric stable IDs and storage keys when inserting a workflow (embed %s)',
  async (embed) => {
    await write('child.json', graph())
    const parent = graph({
      '0': { kind: 'group', id: '2', workflow: graph().workflow },
      '1': { kind: 'group', id: '3', workflow: graph().workflow },
    })
    const result = await createWorkflowLink(
      parent,
      { directory: folder, fileName: 'root.json' },
      (await readLocalWorkflow(join(folder, 'child.json'))).source,
      embed,
      check
    )
    expect(Object.keys(result.workflow.nodes)).toEqual(['0', '1', '4'])
    expect(result.workflow.nodes['4'].workflow).toBeDefined()
  }
)

it('resolves linked profiles relative to the owning workflow', async () => {
  const profile = { backend: { id: 'test' }, configuration: {} }
  const file = join(folder, 'profile.json')
  await writeFile(file, JSON.stringify(profile))
  const child = graph()
  child.backend_configuration = {
    backend: profile.backend,
    digest: 'sha256:' + '1'.repeat(64),
    path: 'profile.json',
  }
  await write('child.json', child)
  const parent = graph({ 0: link('child.json') })
  const resolved = await materialize(parent)
  expect(
    resolved.workflow.nodes[0].metadata?.linked_workflow?.backend_profile
      ?.document
  ).toEqual(profile)
  child.backend_configuration.path = file
  await write('child.json', child)
  await expect(materialize(parent)).rejects.toThrow(
    'Invalid backend profile path'
  )
})
