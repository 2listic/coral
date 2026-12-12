<script lang="ts">
  import { outcomeLabels, type NodeRunStatus } from '../types/executionService'
  import { isSubGraphNodeDefinition, type LeanNodes } from '../types/nodeTypes'
  import { parameterAtPath } from '../parameters/parameterPorts'

  let { nodes, states }: { nodes: LeanNodes; states: NodeRunStatus[] } =
    $props()

  type State = NodeRunStatus['state']
  const labels: Record<State, string> = {
    queued: 'Waiting',
    running: 'Running',
    succeeded: 'Succeeded',
    failed: 'Failed',
    cancelled: 'Cancelled',
    skipped: 'Skipped',
  }
  const priority: State[] = [
    'failed',
    'running',
    'queued',
    'cancelled',
    'skipped',
    'succeeded',
  ]
  type Stage = {
    status: NodeRunStatus
    name: string
    context: string
    path: string
  }
  type Group = {
    key: string
    name: string
    stages: Stage[]
    status?: NodeRunStatus
  }

  function indexNodes(
    graph: LeanNodes,
    index: Map<string, string>,
    parents: string[] = []
  ) {
    for (const [key, node] of Object.entries(graph)) {
      const path = [...parents, node.stable_id ?? key]
      const file =
        node.configuration &&
        parameterAtPath(node.configuration, ['path'])?.value
      index.set(
        JSON.stringify(path),
        node.name || file || node.type.split('::').at(-1) || key
      )
      if (isSubGraphNodeDefinition(node))
        indexNodes(node.value.workflow.nodes, index, path)
    }
  }

  const groups = $derived.by(() => {
    const names = new Map<string, string>()
    indexNodes(nodes, names)
    const groupIds = new Set(
      Object.entries(nodes).flatMap(([key, node]) =>
        isSubGraphNodeDefinition(node) ? [node.stable_id ?? key] : []
      )
    )
    const byGroup: Record<string, Group> = {}

    for (const status of states) {
      const path = status.node_path?.length
        ? status.node_path
        : [status.qualified_id]
      const parts = path.map(
        (id, index) => names.get(JSON.stringify(path.slice(0, index + 1))) ?? id
      )
      const nested = path.length > 1 || groupIds.has(path[0])
      const key = nested ? 'group:' + path[0] : 'workflow'
      const group = byGroup[key] ?? {
        key,
        name: nested ? parts[0] : 'Workflow',
        stages: [],
      }
      if (nested && path.length === 1) group.status = status
      else
        group.stages.push({
          status,
          name: parts.at(-1)!,
          context: parts.slice(1, -1).join(' / '),
          path: path.join(' / '),
        })
      byGroup[key] = group
    }
    return Object.values(byGroup)
  })

  function summary(group: Group) {
    const states = group.stages.map(({ status }) => status.state)
    const total = states.length
    const finished = states.filter(
      (state) => state !== 'queued' && state !== 'running'
    ).length
    const state = priority.find(
      (state) => states.includes(state) || group.status?.state === state
    )
    return { total, finished, state }
  }

  function outcome(status: NodeRunStatus) {
    if (status.outcome) return outcomeLabels[status.outcome]
    if (status.reused) return 'Reused'
    return undefined
  }
</script>

{#if groups.length}
  <div class="stage-groups">
    {#each groups as group (group.key)}
      {@const result = summary(group)}
      <details>
        <summary>
          <span class="summary-row">
            <span class="group-name" title={group.name}>{group.name}</span>
            {#if result.total}
              <span class="count" title="Finished nodes"
                >{result.finished}/{result.total}</span
              >
            {/if}
            {#if result.state}
              <span class="badge" data-state={result.state}
                >{labels[result.state]}</span
              >
            {/if}
          </span>
        </summary>
        {#if group.status?.error}
          <p class="detail">{group.status.error.message}</p>
        {/if}
        {#if group.stages.length}
          <ul>
            {#each group.stages as { status, name, context, path } (status.qualified_id)}
              {@const reason = outcome(status)}
              <li>
                <span class="node-name" title={path}>
                  <span>{name}</span>
                  {#if context}<small>{context}</small>{/if}
                </span>
                <span class="badge" data-state={status.state}
                  >{labels[status.state]}</span
                >
                {#if reason || status.error}
                  <p class="detail">
                    {[reason, status.error?.message]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </details>
    {/each}
  </div>
{:else}
  <p>Stage statuses appear once the service reports them.</p>
{/if}

<style>
  .stage-groups {
    display: grid;
    gap: 0.4rem;
    font-size: 0.9rem;
  }
  details {
    min-width: 0;
    border: 1px solid var(--border-color);
    border-radius: 0.35rem;
  }
  summary {
    padding: 0.4rem 0.5rem;
    cursor: pointer;
  }
  .summary-row {
    display: inline-flex;
    width: calc(100% - 1rem);
    align-items: center;
    gap: 0.45rem;
    vertical-align: middle;
  }
  .group-name,
  .node-name > * {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .group-name {
    flex: 1;
    font-weight: 600;
  }
  .count,
  .node-name small {
    opacity: 0.72;
  }
  .count {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content;
    align-items: start;
    gap: 0.25rem 0.5rem;
    border-top: 1px solid var(--border-color);
    padding: 0.4rem 0.5rem;
  }
  .node-name > * {
    display: block;
  }
  .detail {
    grid-column: 1 / -1;
    margin: 0;
    font-size: 0.82rem;
    overflow-wrap: anywhere;
  }
  details > .detail {
    padding: 0.4rem 0.5rem;
  }
  .badge {
    --tone: var(--border-color-hover);
    display: inline-block;
    border-radius: 999px;
    background: color-mix(in srgb, var(--tone) 16%, transparent);
    padding: 0.1rem 0.45rem;
    font-size: 0.78rem;
    white-space: nowrap;
  }
  .badge[data-state='failed'] {
    --tone: var(--button-delete-bg);
  }
  .badge[data-state='running'] {
    --tone: #3a78bd;
  }
  .badge[data-state='succeeded'] {
    --tone: #22844d;
  }
</style>
