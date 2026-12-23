import type { WorkflowDocument } from '../types/executionService'

export function workflowExecutionKey(network: WorkflowDocument) {
  return JSON.stringify(network.workflow, function (key, value: unknown) {
    // Canvas labels, placement and serialization timestamps do not affect the run.
    if (typeof this.type === 'string' && (key === 'position' || key === 'name'))
      return undefined
    if (this.workflow && key === 'date_time_utc') return undefined
    return value
  })
}
