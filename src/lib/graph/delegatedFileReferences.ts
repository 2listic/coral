import { graphStackState, type GraphContext } from '../stores/graphStack.svelte'
import { fileConnections, portsOfType } from './fileConnections'
import type {
  FileReferenceTemplates,
  SubGraphNodeDefinition,
} from '../types/nodeTypes'
export function delegatedFileReferences(contexts?: GraphContext[]) {
  const contextAt = (depth: number) =>
    contexts ? contexts.at(-1 - depth) : graphStackState.getParentContext(depth)
  for (let depth = 0; ; depth++) {
    const child = contextAt(depth)
    if (!child) return
    if (!child.usesRegistryPorts) continue
    const parent = contextAt(depth + 1)
    const owner = parent?.current.nodes.find((n) => n.id === child.parentNodeId)
    const stage = owner?.data as SubGraphNodeDefinition | undefined
    const templates = stage?.file_references
    if (!stage || !owner || !templates) return

    return {
      type: stage.type,
      templates,
      connections: fileConnections(
        owner.id,
        stage,
        {
          inputs: portsOfType(stage, 'inputs', templates.file_type),
          outputs: portsOfType(stage, 'outputs', templates.file_type),
        },
        depth + 1,
        contexts
      ),
    }
  }
}

export function unresolvedFileReferences(
  value: string,
  templates: FileReferenceTemplates,
  valid: Set<string>
) {
  const unknown = new Set<string>()
  for (const template of [
    templates.inputs,
    templates.outputs,
    templates.input_directory,
  ]) {
    if (!template) continue
    const [prefix, suffix] = template.split('{id}')
    if (!prefix || !suffix) continue
    let at = 0
    while ((at = value.indexOf(prefix, at)) !== -1) {
      const end = value.indexOf(suffix, at + prefix.length)
      if (end < 0) {
        unknown.add(value.slice(at))
        break
      }
      const token = value.slice(at, end + suffix.length)
      if (!valid.has(token)) unknown.add(token)
      at = end + suffix.length
    }
  }
  return [...unknown]
}
