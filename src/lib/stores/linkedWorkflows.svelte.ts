import { SvelteMap } from 'svelte/reactivity'
import { bindWorkflowLinks } from '../../../protocol/linkBindings'
import {
  asLinkedDocument,
  compactWorkflow,
  executionWorkflow,
  hasWorkflowLinks,
  linkInstances,
  linkSourceKey,
  type LinkedDocument,
  type LinkedWorkflowFile,
  type WorkflowGraph,
  type WorkflowNode,
} from '../../../protocol/linkedWorkflows'
import type {
  LocalWorkflowSource,
  LocalWorkflowTarget,
  SavedWorkflow,
} from '../types/executionService'
import { WorkflowRequestError } from '../types/executionService'
import { enterSubnetwork, snapshotRootWorkflow } from './graphNavigation.svelte'
import { graphHistoryState, graphStackState } from './graphStack.svelte'
import { getNodes, getNodesSnapshot, setNodes } from './nodes.svelte'
import { subnetworkExport } from '../graph/subnetworkExport'
import { parameterNodeEditorState } from './parameterNodeEditor.svelte'
import { canvasActivityState } from './canvasActivity.svelte'
import { toastState } from './toastsStore.svelte'
import { workflowService } from './workflowService.svelte'

type Instance = {
  identity: string
  node: WorkflowNode
  file: LinkedWorkflowFile
  scope: string
  contents: string
}

function relativeSource(
  target: LocalWorkflowTarget,
  source: LocalWorkflowSource
) {
  const separator = source.directory.includes('\\') ? '\\' : '/'
  const file =
    source.directory.replace(/[/\\]$/, '') + separator + source.fileName
  return window.electron.workflow.relativeFile(target, file)
}

function instances(document: LinkedDocument) {
  const found: Instance[] = []
  function visit(graph: WorkflowGraph, scope: string, parent: string[]) {
    for (const [key, node] of Object.entries(graph.nodes)) {
      const path = [...parent, node.id ?? key]
      if (!node.workflow) continue
      const file = node.metadata?.linked_workflow
      if (file)
        found.push({
          identity: JSON.stringify(path),
          node,
          file,
          scope,
          contents: JSON.stringify([
            compactWorkflow(node.workflow, (child) => child.path),
            node.inputs,
            node.outputs,
          ]),
        })
      visit(node.workflow, node.registry ?? scope, path)
    }
  }
  visit(document.workflow, document.registry, [])
  return found
}

let origin: LocalWorkflowTarget | undefined
let generation = -1
let baseline = $state.raw(new SvelteMap<string, Instance>())
let revisions = new SvelteMap<string, LocalWorkflowSource>()
let pending: Promise<void> | undefined
let diagnostic = $state('')

const snapshot = () =>
  asLinkedDocument(workflowService.saveDocument(snapshotRootWorkflow()))
const stamp = () =>
  JSON.stringify([
    graphStackState.generation,
    graphStackState.path,
    graphHistoryState.revision,
  ])
const current = () => generation === graphStackState.generation
const capture = (document: LinkedDocument) => {
  const entries = instances(document)
  baseline = new SvelteMap(entries.map((item) => [item.identity, item]))
  revisions = new SvelteMap(
    entries.map(({ file }) => [linkSourceKey(file.source), file.source])
  )
}

async function replaceVisible(document: SavedWorkflow) {
  const path = graphStackState.path
  graphStackState.returnToRoot()
  workflowService.applyDesktopDocument(document, false)
  for (const segment of path) {
    const node = getNodesSnapshot().find(
      ({ id, data }) => String(data.stable_id ?? id) === segment
    )
    if (!node) break
    await enterSubnetwork(node.id)
  }
  capture(snapshot())
}

function pendingWrites(entries: Instance[]) {
  const writes = new SvelteMap<string, Instance>()
  for (const item of entries) {
    const previous = baseline.get(item.identity)
    // Moving a linked group to a different parent or adding another instance
    // does not change the file unless its actual contents changed.
    const key = linkSourceKey(item.file.source)
    const known =
      previous ??
      [...baseline.values()].find(
        (entry) => linkSourceKey(entry.file.source) === key
      )
    if (!known || known.contents === item.contents) continue
    const duplicate = writes.get(key)
    if (duplicate && duplicate.contents !== item.contents)
      throw new Error(
        'Two instances have different edits to the same linked workflow.'
      )
    writes.set(key, item)
  }
  return writes
}

async function synchronize(reload: boolean) {
  if (!current() || !origin || !baseline.size) return
  const started = generation
  const before = stamp()
  const document = snapshot()
  const entries = instances(document)
  const writes = reload
    ? new SvelteMap<string, Instance>()
    : pendingWrites(entries)
  if (writes.size) workflowService.validateLinkedDocument(document)
  for (const [key, item] of [...writes].reverse()) {
    if (started !== generation || !current()) return
    const source = revisions.get(key) ?? item.file.source
    const saved = await canvasActivityState.track(
      'Saving linked workflow',
      () =>
        window.electron.workflow.saveLink(
          { ...item.file, source },
          item.node,
          document.registries,
          item.scope
        )
    )
    revisions.set(key, saved)
    baseline.set(item.identity, item)
  }
  if (started !== generation || !current()) return
  const persisted = {
    ...document,
    workflow: compactWorkflow(document.workflow, (file) => file.path),
  }
  const resolved = await window.electron.workflow.resolveLinks(
    persisted,
    origin
  )
  const next = new SvelteMap(
    instances(resolved).map((item) => [item.identity, item])
  )
  const changed =
    reload ||
    entries.some((item) => {
      const key = linkSourceKey(item.file.source)
      const candidate = next.get(item.identity)
      const authored = writes.get(key)
      const known = revisions.get(key) ?? item.file.source
      return (
        candidate?.file.source.revision !== known.revision ||
        Boolean(authored && authored.contents !== item.contents)
      )
    })
  if (
    !changed ||
    before !== stamp() ||
    JSON.stringify(snapshot().workflow) !== JSON.stringify(document.workflow)
  )
    return
  workflowService.validateLinkedDocument(resolved)
  await replaceVisible(resolved)
}

export const linkedWorkflows = {
  get directory() {
    return current() ? origin?.directory : undefined
  },
  get hasLinks() {
    return current() && baseline.size > 0
  },
  get diagnostic() {
    return diagnostic
  },

  sourcesToSave() {
    if (!this.hasLinks || !origin) return []
    return [...pendingWrites(instances(snapshot()))]
      .reverse()
      .map(([key, item]) => ({ ...(revisions.get(key) ?? item.file.source) }))
  },

  adopt(source: LocalWorkflowTarget | undefined, document?: SavedWorkflow) {
    origin = source && {
      directory: source.directory,
      fileName: source.fileName,
    }
    generation = graphStackState.generation
    diagnostic = ''
    baseline.clear()
    revisions.clear()
    if (document && hasWorkflowLinks(asLinkedDocument(document).workflow))
      capture(snapshot())
  },

  async sync(reload = false) {
    if (!this.hasLinks) return
    if (pending) {
      await pending
      if (!reload) return
    }
    const task = synchronize(reload)
    pending = task
    try {
      await task
      diagnostic = ''
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (diagnostic !== message) toastState.add({ message, type: 'error' })
      diagnostic = message
      throw error
    } finally {
      if (pending === task) pending = undefined
    }
  },

  async poll() {
    if (!this.hasLinks || pending || parameterNodeEditorState.isOpen) return
    if (getNodesSnapshot().some(({ dragging }) => dragging)) return
    try {
      await this.sync()
    } catch {
      // Retain the local canvas after a conflict. Reload is explicit.
    }
  },

  async exportGroup(path: string[], target: LocalWorkflowTarget) {
    if (workflowService.unresolvedWorkflowProfile)
      throw new Error(
        'Resolve the workflow profile before exporting a subnetwork.'
      )
    const before = stamp()
    await this.sync()
    const assertCurrent = () => {
      if (stamp() !== before)
        throw new Error(
          'The active workflow changed. Export the subnetwork again.'
        )
    }
    assertCurrent()
    const parent = asLinkedDocument(
      await workflowService.saveLocalDocument(
        snapshotRootWorkflow(),
        target,
        false
      )
    )
    const { document, key, owner } = subnetworkExport(parent, path)
    const child = await this.forSave(document, target)
    workflowService.validateLinkedDocument(
      await window.electron.workflow.resolveLinks(child, target)
    )
    assertCurrent()
    const source = await window.electron.workflow.saveLocal(
      target,
      JSON.stringify(child, null, 2),
      null
    )

    // Resolve the new file through the normal importer before changing the canvas.
    const replace = async (root: LocalWorkflowTarget) => {
      assertCurrent()
      const container = owner?.source ?? root
      const link = { path: await relativeSource(container, source) }
      const group = { ...document.workflow.nodes[key], link }
      delete group.workflow
      const linked = await window.electron.workflow.resolveLinks(
        {
          ...document,
          workflow: { nodes: { [key]: group }, edges: {} },
        },
        container
      )
      const saved = linked.workflow.nodes[key].metadata?.linked_workflow
      if (saved?.source.revision !== source.revision)
        throw new Error(
          'The exported file changed on disk. Export the subnetwork again.'
        )
      const network = workflowService.validateLinkedDocument(linked)
      assertCurrent()
      const currentParent = snapshot()
      const currentGroup = subnetworkExport(currentParent, path).document
        .workflow.nodes[key]
      if (
        JSON.stringify(currentGroup) !==
        JSON.stringify(document.workflow.nodes[key])
      )
        throw new Error('The selected subnetwork changed. Export it again.')

      Object.assign(currentGroup, linked.workflow.nodes[key])
      workflowService.validateLinkedDocument(currentParent)
      const identity = JSON.stringify(path)
      const added = instances(currentParent).find(
        (item) => item.identity === identity
      )
      if (!added) throw new Error('Could not resolve the exported subnetwork.')

      // Only the selected instance changes. Keep the current canvas, its
      // parent-facing handles, edge IDs, selection and navigation history.
      graphHistoryState.checkpoint()
      setNodes(
        getNodes().map((node) =>
          node.id === key
            ? {
                ...node,
                data: { ...node.data, ...network.workflow.nodes[key] },
              }
            : node
        )
      )
      // Keep any pending writes to siblings and enclosing linked files.
      if (!this.hasLinks) this.adopt(root)
      baseline.set(identity, added)
      revisions.set(linkSourceKey(source), source)
    }
    return { source, replace }
  },

  async insert(
    source: LocalWorkflowSource,
    parent: LocalWorkflowTarget | undefined,
    embed: boolean
  ) {
    if (!parent && !embed)
      throw new Error('Save the parent workflow before linking a file.')
    await this.sync()
    const before = stamp()
    const document = snapshot()
    const resolved = await window.electron.workflow.insertLink(
      {
        ...document,
        workflow: compactWorkflow(document.workflow, (file) => file.path),
      },
      parent
        ? { directory: parent.directory, fileName: parent.fileName }
        : { directory: source.directory, fileName: '' },
      source,
      embed
    )
    if (before !== stamp())
      throw new Error(
        'The active workflow changed. Try inserting the subnetwork again.'
      )
    workflowService.validateLinkedDocument(resolved)
    workflowService.applyDesktopDocument(resolved)
    this.adopt(parent, resolved)
  },

  bindActiveLinks(document: SavedWorkflow): SavedWorkflow {
    const bound = bindWorkflowLinks(
      this.hasLinks ? snapshot() : undefined,
      asLinkedDocument(document)
    )
    // Saving a linked child in place keeps its canvas and history intact.
    // Use the acknowledged revision when validating a subsequent MCP edit.
    for (const { metadata } of linkInstances(bound.workflow)) {
      const file = metadata!.linked_workflow!
      const saved = revisions.get(linkSourceKey(file.source))
      if (saved) file.source = { ...saved }
    }
    return bound
  },

  async forExecution(document: SavedWorkflow) {
    const graph = asLinkedDocument(document)
    if (!hasWorkflowLinks(graph.workflow)) return document
    const persisted = {
      ...graph,
      workflow: compactWorkflow(graph.workflow, (file) => file.path),
    }
    const resolved = await window.electron.workflow.resolveLinks(
      persisted,
      origin
    )
    return executionWorkflow(resolved)
  },

  async prepareExecution(document: SavedWorkflow) {
    const bound = asLinkedDocument(this.bindActiveLinks(document))
    const authored = asLinkedDocument(executionWorkflow(bound))
    const disk = asLinkedDocument(await this.forExecution(bound))
    if (
      JSON.stringify(authored.extensions?.linked_workflow_revisions) !==
        JSON.stringify(disk.extensions?.linked_workflow_revisions) ||
      JSON.stringify(authored.extensions?.linked_workflow_profiles) !==
        JSON.stringify(disk.extensions?.linked_workflow_profiles)
    )
      throw new WorkflowRequestError({
        code: 'workflow_conflict',
        message:
          'A linked workflow changed. Reload the canvas and prepare the run again.',
      })
    return authored
  },

  async forSave(document: SavedWorkflow, target: LocalWorkflowTarget) {
    const graph = asLinkedDocument(document)
    const paths = new SvelteMap<string, string>()
    for (const { metadata } of linkInstances(graph.workflow)) {
      const { source } = metadata!.linked_workflow!
      if (paths.has(linkSourceKey(source))) continue
      paths.set(linkSourceKey(source), await relativeSource(target, source))
    }
    return {
      ...graph,
      workflow: compactWorkflow(graph.workflow, (file) =>
        paths.get(linkSourceKey(file.source))
      ),
    }
  },
}
