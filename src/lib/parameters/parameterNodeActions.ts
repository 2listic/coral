import type { StandardNodeDefinition } from '../types/nodeTypes'
import { parameterNodeEditorState } from '../stores/parameterNodeEditor.svelte'
import { workflowService } from '../stores/workflowService.svelte'
import { graphStackState } from '../stores/graphStack.svelte'
import { toastState } from '../stores/toastsStore.svelte'
import { legacyParameterResource } from './parameterPorts'

export const legacyParameterResourceUnavailable = (): string | undefined => {
  if (!workflowService.enabled)
    return 'Configure a backend to open this parameter resource'
  if (!workflowService.parameterOperations.includes('read_parameters'))
    return 'The active backend does not support parameter editing'
}

/** Keeps explicitly bound resources in earlier workflows editable. */
export const openLegacyParameterResource = async (
  nodeId: string,
  data: StandardNodeDefinition
): Promise<void> => {
  try {
    const reason = legacyParameterResourceUnavailable()
    if (reason) throw new Error(reason)
    const resource = legacyParameterResource(
      data,
      graphStackState.getExecutionNodeType()
    )
    if (!resource)
      throw new Error('No owning stage for this parameter resource')
    await parameterNodeEditorState.openResource(
      {
        targetType: resource.target_type,
        resourceId: resource.resource_id,
      },
      { nodeId, exposures: data.parameter_bindings?.exposures }
    )
  } catch (error) {
    toastState.add({
      message:
        error instanceof Error ? error.message : 'Failed to open parameters',
      type: 'error',
    })
  }
}
