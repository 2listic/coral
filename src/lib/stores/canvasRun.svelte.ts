import {
  WorkflowRequestError,
  type ExecutionDiagnostic,
  type NodeRunStatus,
  type RunStatus,
  type ValidationResult,
} from '../types/executionService'
import { graphHistoryState } from './graphStack.svelte'

type Activity = {
  graph: number
  revision: number
  workflow: string
  runId?: string
  validated?: ValidationResult['nodes']
  diagnostic?: ExecutionDiagnostic
}

let activity = $state<Activity>()
let lastAttempt = 0

export const canvasRunState = {
  async track<Result extends RunStatus | ValidationResult>(
    graph: number,
    workflow: string,
    operation: 'submit' | 'validate' | 'reconnect',
    request: () => Promise<Result>
  ): Promise<Result> {
    const attempt = ++lastAttempt
    const revision = graphHistoryState.revision
    const previous =
      activity?.graph === graph && activity.workflow === workflow
        ? activity
        : undefined
    const previousRun = operation === 'validate' ? previous?.runId : undefined
    if (operation === 'submit') {
      activity = previous?.validated
        ? {
            graph,
            revision: previous.revision,
            workflow,
            validated: previous.validated,
          }
        : undefined
    }
    try {
      const result = await request()
      if (attempt !== lastAttempt) return result
      const runId = 'run_id' in result ? result.run_id : previousRun
      const validated = 'valid' in result ? result.nodes : undefined
      activity =
        runId || validated
          ? { graph, revision, workflow, runId, validated }
          : undefined
      return result
    } catch (error) {
      if (attempt === lastAttempt && operation !== 'reconnect') {
        const diagnostic =
          error instanceof WorkflowRequestError ? error.diagnostic : undefined
        activity =
          previousRun || diagnostic?.qualified_id || diagnostic?.node_path
            ? { graph, revision, workflow, runId: previousRun, diagnostic }
            : undefined
      }
      throw error
    }
  },

  adoptReplay(
    graph: number,
    workflow: string | undefined,
    source: string,
    runId: string
  ) {
    if (activity?.graph !== graph || activity.runId !== source) return false
    if (activity.workflow !== workflow) {
      if (workflow !== undefined) activity = undefined
      return false
    }
    activity = { graph, revision: graphHistoryState.revision, workflow, runId }
    return true
  },

  runId(graph: number) {
    return activity?.graph === graph ? activity.runId : undefined
  },

  node(
    graph: number,
    nodePath: string[],
    getRun: (_runId: string) => RunStatus | undefined,
    isRunPending: (_runId: string) => boolean
  ): NodeRunStatus | undefined {
    if (activity?.graph !== graph) return
    const error = activity.diagnostic
    const matches = (path: string[] | undefined, key?: string) =>
      path
        ? path.length === nodePath.length &&
          path.every((id, i) => id === nodePath[i])
        : nodePath.length === 1 && key === nodePath[0]
    if (error && matches(error.node_path, error.qualified_id))
      return {
        qualified_id: error.qualified_id ?? '',
        node_path: nodePath,
        state: 'failed',
        error,
      }
    const run = activity.runId ? getRun(activity.runId) : undefined
    const nodes =
      run && isRunPending(run.run_id)
        ? run.nodes
        : (activity.validated ?? run?.nodes)
    return Object.values(nodes ?? {}).find((node) =>
      matches(node.node_path, node.qualified_id)
    )
  },

  values(
    graph: number,
    nodePath: string[],
    getRun: (_runId: string) => RunStatus | undefined,
    isRunPending: (_runId: string) => boolean
  ):
    | Pick<NodeRunStatus, 'input_value' | 'output_value' | 'port_values'>
    | undefined {
    if (activity?.revision !== graphHistoryState.revision) return
    return this.node(graph, nodePath, getRun, isRunPending)
  },

  clear() {
    lastAttempt++
    activity = undefined
  },
}
