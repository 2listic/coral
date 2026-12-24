import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import type {
  ExecutionResults,
  RunArtifact,
} from '../../../src/lib/types/executionService.js'
import { readCsvHeader } from '../../../src/lib/dashboard/csvPlot.ts'
import { type Backend, fail } from './backend.ts'
import { tool, type ToolImage } from './tool.ts'

const name = z.string().min(1)
const inlineImages = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
])
const imageLimit = 512 * 1024
const textLimit = 8192
const textMime = /^(?:text\/|application\/(?:json|xml|yaml|x-yaml)(?:$|[;+]))/i

const mediaKind = (mediaType: string) => {
  const mime = mediaType.split(';', 1)[0].trim().toLowerCase()
  if (inlineImages.has(mime)) return { mime, kind: 'image' as const }
  if (textMime.test(mime)) return { mime, kind: 'text' as const }
  return { mime, kind: 'reference' as const }
}

function utf8Page(bytes: Buffer, limit: number) {
  let end = Math.min(bytes.length, limit)
  // Keep the first byte of a split character for the next page.
  while (end > 0 && end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--
  return bytes.subarray(0, end)
}

const previewInput = z.object({
  run_id: name,
  node_path: z.array(name).min(1),
  name,
  offset: z.number().int().nonnegative().safe().default(0),
  artifact_revision: name.optional(),
})

export async function previewWorkflowArtifact(
  backend: Pick<Backend, 'describe' | 'call'>,
  {
    run_id,
    node_path,
    name,
    offset,
    artifact_revision,
  }: z.output<typeof previewInput>,
  images: ToolImage[]
) {
  if (offset > 0 && !artifact_revision)
    fail(
      'invalid_request',
      'An artifact revision is required after the first page'
    )
  const discovery = await backend.describe()
  const listing = await backend.call(discovery, 'outputs', { run_id })
  if ('error' in listing) return listing
  const { outputs, node_paths } = listing.result as ExecutionResults['outputs']
  const key = JSON.stringify(node_path)
  const candidates = Object.entries(outputs).filter(
    ([id]) => JSON.stringify(node_paths?.[id] ?? [id]) === key
  )
  const files = candidates.length === 1 ? candidates[0][1] : []
  const found: RunArtifact | undefined = files.find(
    (file) => file.name === name
  )
  if (!found)
    fail(
      artifact_revision ? 'artifact_changed' : 'unknown_output',
      'The producing node does not list this artifact.'
    )
  if (
    artifact_revision &&
    found.artifact_revision &&
    artifact_revision !== found.artifact_revision
  )
    fail('artifact_changed', 'The listed artifact has a different revision.')
  const { mime, kind } = mediaKind(found.media_type)
  const reference = { run_id, node_path, ...found }
  if (kind !== 'text' && offset !== 0)
    fail('invalid_request', 'Offsets apply only to text previews.')
  if (kind === 'reference') return { ...reference, kind }

  const limit = kind === 'image' ? imageLimit : textLimit
  const chunks: Buffer[] = []
  let length = 0
  let next: number | null = offset
  let revision = artifact_revision ?? found.artifact_revision
  while (next !== null && length <= limit) {
    const current: number = next
    const reply = await backend.call(discovery, 'artifact', {
      run_id,
      ...(node_paths?.[candidates[0][0]]
        ? { node_path }
        : { qualified_id: candidates[0][0] }),
      name,
      offset: current,
      artifact_revision: revision,
    })
    if ('error' in reply) return reply
    const chunk = reply.result as ExecutionResults['artifact']
    if (revision && revision !== chunk.artifact_revision)
      fail(
        'artifact_changed',
        'The artifact changed while reading its preview.'
      )
    if (chunk.name !== name || chunk.media_type !== found.media_type)
      fail(
        'invalid_backend_response',
        'The backend returned a different artifact.'
      )
    revision = chunk.artifact_revision
    const bytes = Buffer.from(chunk.data, 'base64')
    if (bytes.toString('base64') !== chunk.data)
      fail(
        'invalid_backend_response',
        'The backend returned invalid artifact bytes.'
      )
    next = chunk.next_offset
    if (next !== null && (!bytes.length || next !== current + bytes.length))
      fail(
        'invalid_backend_response',
        'The backend returned an invalid artifact continuation.'
      )
    chunks.push(bytes)
    length += bytes.length
  }
  const meta = { ...reference, kind, artifact_revision: revision }
  if (kind === 'image') {
    if (next !== null || length > limit)
      return {
        ...meta,
        kind: 'reference',
        preview_unavailable: 'image_exceeds_preview_limit',
      }
    images.push({
      type: 'image',
      mimeType: mime,
      data: Buffer.concat(chunks).toString('base64'),
    })
    return meta
  }
  const page = utf8Page(Buffer.concat(chunks), limit)
  const continuation = page.length < length || next !== null
  let preview: string
  try {
    preview = new TextDecoder('utf-8', {
      fatal: true,
      ignoreBOM: offset !== 0,
    }).decode(page)
  } catch {
    fail(
      'invalid_artifact_encoding',
      'The text artifact is not valid UTF-8 at this offset.'
    )
  }
  let columns: string[] | undefined
  if (offset === 0 && mime === 'text/csv') {
    try {
      columns = readCsvHeader(preview, !continuation)
    } catch {
      // Return the excerpt even when the first record cannot be parsed.
    }
  }
  return {
    ...meta,
    text: preview,
    ...(columns && { columns }),
    next_offset: continuation ? offset + page.length : null,
  }
}

export function registerArtifactPreview(server: McpServer, backend: Backend) {
  server.registerTool(
    'preview_workflow_artifact',
    {
      description:
        'Read an excerpt of a published text artifact, preview a small image, or get references for a video or dataset. Continue text with next_offset and the returned artifact_revision. Get the node and filename from the run outputs.',
      inputSchema: previewInput,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    (args) => {
      const images: ToolImage[] = []
      return tool(async () => {
        return previewWorkflowArtifact(backend, args, images)
      }, images)
    }
  )
}
