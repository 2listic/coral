import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import { workflowSearchTerms } from '../../../protocol/workflowSearch.ts'
import type {
  SavedWorkflowOrigin,
  WorkflowEntry,
  WorkflowLocation,
} from '../../../src/lib/types/executionService.js'
import { DiagnosticError, checkWorkflow, fail } from './backend.ts'
import type { Backend, JsonObject } from './backend.ts'
import { tool } from './tool.ts'

const name = z.string().min(1).max(255)
const revision = z.string().min(1)
const saveOptions = z.object({
  revision,
  copy: z.boolean().default(false),
  interface_group: z
    .string()
    .min(1)
    .nullish()
    .describe(
      'For a local file or a copy, name an embedded top-level group by ID to expose only that group when linked. Keep standalone inputs in the file. Pass null to clear the selection.'
    ),
  include_backend_configuration: z
    .boolean()
    .optional()
    .describe(
      'Portable copies only. Choose true to embed the portable backend profile or false to omit it. Preview first when using desktop settings.'
    ),
})
const reference = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('local'), name, revision }),
  z.object({
    kind: z.literal('archive'),
    location_id: z.string().min(1),
    name,
    revision,
  }),
])
type Reference = z.infer<typeof reference>
type Entry = { reference: Reference; collection: string; terms?: string[] }
type Desktop = (request: JsonObject) => Promise<unknown>
const query = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .describe(
    'Describe the saved workflow using its purpose or solver. Use a filename if known.'
  )
const commonWords = new Set(
  'a an and apri aprire con dei degli del della delle di e fammi for il in la le mostrami of open per rete the un una vedere with workflow network'.split(
    ' '
  )
)
const synonyms: Record<string, string> = {
  griglia: 'mesh',
  volumetrica: 'volume',
  simulazione: 'simulation',
  results: 'result',
  risultati: 'result',
}
const words = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []
const tokens = (value: string) =>
  new Set(
    words(value)
      .filter((word) => !commonWords.has(word))
      .map((word) => synonyms[word] ?? word)
  )
const basename = (value: string) => value.replace(/(?:\.network)?\.json$/i, '')

function score(entry: Entry, description: string) {
  const title = basename(entry.reference.name)
  const requested = tokens(basename(description))
  const filename = tokens(title)
  const metadata = tokens((entry.terms ?? []).join(' '))
  const exact =
    words(title).join(' ') === words(basename(description)).join(' ')
  const matched = [...requested].filter(
    (word) => filename.has(word) || metadata.has(word)
  )
  const titleMatches = matched.filter((word) => filename.has(word)).length
  return {
    ...entry,
    exact,
    complete: requested.size > 0 && matched.length === requested.size,
    score: exact ? 1000 : matched.length * 3 + titleMatches * 2,
  }
}

function result<T>(reply: Awaited<ReturnType<Backend['call']>>): T {
  if ('error' in reply) throw new DiagnosticError(reply.error)
  return reply.result as T
}

export function registerSavedWorkflowTools(
  server: McpServer,
  backend: Backend,
  desktop: Desktop
) {
  async function load(
    entry: Reference
  ): Promise<{ document: unknown; origin: SavedWorkflowOrigin }> {
    if (entry.kind === 'local') {
      const current = (await desktop({
        action: 'read_saved_local',
        name: entry.name,
      })) as {
        document: unknown
        source: Extract<SavedWorkflowOrigin, { kind: 'local' }>['source']
      }
      if (current.source.revision !== entry.revision)
        fail(
          'workflow_conflict',
          'The saved file has changed. Search again before opening it.'
        )
      return {
        document: current.document,
        origin: { kind: 'local', source: current.source },
      }
    }
    const discovery = await backend.describe()
    const { configuration_digest } = discovery.digests
    const opened = result<WorkflowEntry & { network: unknown }>(
      await backend.call(discovery, 'read_workflow', {
        workflow_name: entry.name,
        location_id: entry.location_id,
        configuration_digest,
      })
    )
    if (opened.revision !== entry.revision)
      fail(
        'workflow_conflict',
        'The archived file has changed. Search again before opening it.'
      )
    return {
      document: opened.network,
      origin: {
        kind: 'archive',
        source: {
          name: opened.name,
          revision: opened.revision,
          location_id: entry.location_id,
          configuration_digest,
        },
      },
    }
  }

  async function search(description: string) {
    const discovery = await backend.describe()
    const locations = (discovery.header.workflow_locations ??
      []) as WorkflowLocation[]
    const catalogs = await Promise.allSettled([
      desktop({ action: 'list_saved_local' }).then((value) => {
        const { entries } = value as {
          entries: (WorkflowEntry & { terms: string[] })[]
        }
        return entries.map(
          ({ terms, ...entry }): Entry => ({
            reference: { kind: 'local', ...entry },
            collection: 'Local workflow directory',
            terms,
          })
        )
      }),
      ...locations.map(async (location) => {
        const { entries } = result<{ entries: WorkflowEntry[] }>(
          await backend.call(discovery, 'list_workflows', {
            location_id: location.id,
            configuration_digest: discovery.digests.configuration_digest,
          })
        )
        return entries.map(
          (entry): Entry => ({
            reference: { kind: 'archive', location_id: location.id, ...entry },
            collection: location.label,
          })
        )
      }),
    ])
    const unavailableCollections = catalogs.flatMap((catalog, index) =>
      catalog.status === 'rejected'
        ? [locations[index - 1]?.label ?? 'Local workflow directory']
        : []
    )
    const entries = catalogs.flatMap((catalog) =>
      catalog.status === 'fulfilled' ? catalog.value : []
    )
    if (!entries.some((entry) => score(entry, description).exact)) {
      const archived = entries.filter(
        (entry) => entry.reference.kind === 'archive'
      )
      for (let i = 0; i < archived.length; i += 4) {
        await Promise.all(
          archived.slice(i, i + 4).map(async (entry) => {
            try {
              const { document } = await load(entry.reference)
              entry.terms = workflowSearchTerms(document)
            } catch {
              if (!unavailableCollections.includes(entry.collection))
                unavailableCollections.push(entry.collection)
            }
          })
        )
      }
    }
    const ranked = entries
      .map((entry) => score(entry, description))
      .filter((entry) => entry.score > 0)
      .sort(
        (left, right) =>
          right.score - left.score ||
          left.reference.name.localeCompare(right.reference.name)
      )
    return { ranked, unavailableCollections }
  }

  const candidate = ({ reference, collection }: Entry) => ({
    reference,
    collection,
  })
  server.registerTool(
    'search_saved_workflows',
    {
      description:
        'Find saved workflows by description or filename in Coral’s workflow directory and configured archive collections. Return references for opening a selected result.',
      inputSchema: z.object({
        query,
        limit: z.number().int().min(1).max(50).default(10),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ query: description, limit }) =>
      tool(async () => {
        const { ranked, unavailableCollections } = await search(description)
        return {
          matches: ranked.slice(0, limit).map(candidate),
          unavailable_collections: unavailableCollections,
        }
      })
  )

  server.registerTool(
    'read_saved_workflow',
    {
      description:
        'Read an exact local or archived workflow reference without replacing the open canvas.',
      inputSchema: z.object({ reference }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ reference }) =>
      tool(async () => {
        const { document } = await load(reference)
        return { document: checkWorkflow(document), reference }
      })
  )

  server.registerTool(
    'preview_active_workflow_save',
    {
      description:
        'Read the destination, backend configuration source and inclusion, and pending linked files for a desktop workflow save at the current canvas revision. For a portable copy, report that the desktop will ask for a new filename. This preview does not save anything.',
      inputSchema: saveOptions,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (options) =>
      tool(
        async () =>
          (await desktop({ action: 'plan_save', ...options })) as JsonObject
      )
  )

  server.registerTool(
    'save_active_workflow',
    {
      description:
        'Save the active desktop workflow using the chosen file or archive. Pass its current canvas revision. For a new workflow or an explicit portable copy, the desktop asks for a filename.',
      inputSchema: saveOptions,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    (options) =>
      tool(
        async () =>
          (await desktop({ action: 'save', ...options })) as JsonObject
      )
  )

  server.registerTool(
    'open_saved_workflow',
    {
      description:
        'Open a saved workflow on the Coral canvas from a description or a search_saved_workflows reference. Report incompatible connections omitted by the editor in removed_edges. Return candidates without opening anything if the description is ambiguous. Use only when the user asks to open a workflow.',
      inputSchema: z.xor([z.object({ query }), z.object({ reference })]),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    (args) =>
      tool(async () => {
        const { revision } = (await desktop({ action: 'snapshot' })) as {
          revision: string
        }
        let selected: Reference
        if ('reference' in args) {
          selected = args.reference
        } else {
          const { ranked, unavailableCollections } = await search(args.query)
          const [first, next] = ranked
          const unique =
            first &&
            (first.exact
              ? !next?.exact
              : first.complete && (!next || next.score <= first.score - 3))
          if (!unique || unavailableCollections.length)
            return {
              status: first ? 'choose_workflow' : 'no_match',
              matches: ranked.slice(0, 10).map(candidate),
              unavailable_collections: unavailableCollections,
            }
          selected = first.reference
        }
        const { document, origin } = await load(selected)
        const opened = (await desktop({
          action: 'open_saved',
          revision,
          document: checkWorkflow(document),
          origin,
        })) as JsonObject
        return { status: 'opened', name: selected.name, ...opened }
      })
  )
}
