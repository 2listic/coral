import { describe, expect, it, vi } from 'vitest'
import { previewWorkflowArtifact } from './artifactPreview.ts'
import type { Backend } from './backend.ts'
import type { ToolImage } from './tool.ts'

const request = {
  run_id: 'run-example',
  node_path: ['group', 'stage'],
  name: 'result.csv',
  offset: 0,
}

function service(
  mediaType: string,
  bytes = Buffer.alloc(0),
  opt: { changed?: boolean; badOffset?: boolean } = {}
) {
  const describe = vi.fn<Backend['describe']>()
  const call = vi
    .fn<Backend['call']>()
    .mockImplementation(async (_discovery, operation, { run_id, offset }) => {
      if (operation === 'outputs')
        return {
          version: 1,
          operation,
          result: {
            run_id,
            outputs: {
              stage: [
                {
                  name: request.name,
                  media_type: mediaType,
                  view_path: 'group/result.csv',
                  artifact_revision: 'first',
                },
              ],
            },
            node_paths: { stage: request.node_path },
          },
        }
      const start = Number(offset)
      const end = Math.min(start + 4096, bytes.length)
      return {
        version: 1,
        operation,
        result: {
          name: request.name,
          media_type: mediaType,
          artifact_revision: opt.changed && start ? 'second' : 'first',
          data: bytes.subarray(start, end).toString('base64'),
          next_offset:
            end < bytes.length ? (opt.badOffset ? start : end) : null,
        },
      }
    })
  return { describe, call }
}

describe('MCP artifact previews', () => {
  it('returns CSV columns and pages Unicode without dropping bytes', async () => {
    const header = '"name, label",value\r\n'
    const contents =
      header + 'a'.repeat(8191 - Buffer.byteLength(header)) + 'è,2\r\n'
    const backend = service('text/csv', Buffer.from(contents))
    const first = await previewWorkflowArtifact(backend, request, [])
    expect(first).toMatchObject({
      columns: ['name, label', 'value'],
      artifact_revision: 'first',
      next_offset: 8191,
    })
    const second = await previewWorkflowArtifact(
      backend,
      { ...request, offset: 8191, artifact_revision: 'first' },
      []
    )
    expect(second).toMatchObject({ text: 'è,2\r\n', next_offset: null })
    expect('text' in first && first.text + 'è,2\r\n').toBe(contents)
    for (const [, operation, fields] of backend.call.mock.calls)
      if (operation === 'artifact')
        expect(fields).toMatchObject({
          node_path: request.node_path,
          artifact_revision: 'first',
        })
  })

  it('rejects a stale revision and an invalid continuation', async () => {
    const data = Buffer.alloc(9000, 0x61)
    await expect(
      previewWorkflowArtifact(
        service('text/plain', data, { changed: true }),
        request,
        []
      )
    ).rejects.toMatchObject({ diagnostic: { code: 'artifact_changed' } })
    await expect(
      previewWorkflowArtifact(
        service('text/plain', data, { badOffset: true }),
        request,
        []
      )
    ).rejects.toMatchObject({
      diagnostic: { code: 'invalid_backend_response' },
    })
    await expect(
      previewWorkflowArtifact(
        service('text/plain', data),
        { ...request, offset: 1 },
        []
      )
    ).rejects.toMatchObject({ diagnostic: { code: 'invalid_request' } })
  })

  it('returns media references without reading video bytes', async () => {
    const backend = service('video/mp4')
    const result = await previewWorkflowArtifact(backend, request, [])
    expect(result).toMatchObject({
      kind: 'reference',
      view_path: 'group/result.csv',
    })
    expect(backend.call.mock.calls.map(([, operation]) => operation)).toEqual([
      'outputs',
    ])
  })

  it('returns small images as MCP image content and large images as references', async () => {
    const images: ToolImage[] = []
    const data = Buffer.from([137, 80, 78, 71])
    const result = await previewWorkflowArtifact(
      service('image/png', data),
      request,
      images
    )
    expect(result).toMatchObject({ kind: 'image' })
    expect(result).not.toHaveProperty('data')
    expect(images).toEqual([
      { type: 'image', mimeType: 'image/png', data: data.toString('base64') },
    ])
    const large = await previewWorkflowArtifact(
      service('image/png', Buffer.alloc(512 * 1024 + 1)),
      request,
      images
    )
    expect(large).toMatchObject({
      kind: 'reference',
      preview_unavailable: 'image_exceeds_preview_limit',
    })
    expect(images).toHaveLength(1)
  })
})
