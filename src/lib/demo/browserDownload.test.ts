import { afterEach, expect, it, vi } from 'vitest'
import { workflowService } from '../stores/workflowService.svelte'
import { browserMock } from './browserMock'
afterEach(() => {
  workflowService.adoptBackend(null, true)
  vi.unstubAllGlobals()
})

async function download(secondRevision: string, changedBeforeRead = false) {
  const demo = browserMock('starter')
  const writer = {
    write: vi.fn(),
    close: vi.fn(),
    abort: vi.fn(async () => {}),
  }
  const picker = vi.fn(async () => ({ createWritable: async () => writer }))
  vi.stubGlobal('window', { showSaveFilePicker: picker })
  await workflowService.useBrowserBackend(async (request) => {
    if (request.operation !== 'artifact') return demo.exchange(request)
    if (changedBeforeRead) {
      expect(request.offset).toBe(0)
      expect(request.artifact_revision).toBe('v1')
      return {
        version: 1,
        operation: 'artifact',
        error: {
          code: 'artifact_changed',
          message: 'Artifact is missing or differs from the recorded result',
        },
      }
    }
    return {
      version: 1,
      operation: 'artifact',
      result: {
        name: 'example.csv',
        media_type: 'text/csv',
        data: btoa(request.offset ? 'cd' : 'ab'),
        artifact_revision: request.offset ? secondRevision : 'v1',
        next_offset: request.offset ? null : 2,
      },
    }
  })
  const save = () =>
    workflowService.downloadArtifact(
      'run-1',
      { name: 'example.csv', node_path: ['1'] },
      'v1'
    )
  return { save, writer, picker }
}

it('writes in order and commits the file only after the last chunk', async () => {
  const { save, writer } = await download('v1')
  await save()
  expect(
    writer.write.mock.calls.map(([bytes]) => new TextDecoder().decode(bytes))
  ).toEqual(['ab', 'cd'])
  expect(writer.close).toHaveBeenCalledOnce()
  expect(writer.abort).not.toHaveBeenCalled()
})

it('aborts a partially written download if the artifact changes', async () => {
  const { save, writer } = await download('v2')
  await expect(save()).rejects.toThrow(/revision changed/)
  expect(writer.abort).toHaveBeenCalledOnce()
  expect(writer.close).not.toHaveBeenCalled()
})

it('reports a changed historical listing without writing a first chunk', async () => {
  const { save, writer } = await download('v1', true)
  await expect(save()).rejects.toThrow(
    'artifact_changed: Artifact is missing or differs from the recorded result'
  )
  expect(writer.write).not.toHaveBeenCalled()
  expect(writer.close).not.toHaveBeenCalled()
  expect(writer.abort).toHaveBeenCalledOnce()
})

it('does not start a fallback download after cancellation', async () => {
  const { save, writer, picker } = await download('v1')
  picker.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
  await save()
  expect(writer.write).not.toHaveBeenCalled()
})

it('streams past the preview limit without buffering the whole file', async () => {
  const size = 1024 * 1024
  const data = btoa('x'.repeat(size))
  let written = 0
  const writer = {
    async write(bytes: ArrayBuffer) {
      written += bytes.byteLength
    },
    close: vi.fn(),
    abort: vi.fn(async () => {}),
  }
  vi.stubGlobal('window', {
    showSaveFilePicker: async () => ({ createWritable: async () => writer }),
  })
  const demo = browserMock('starter')
  await workflowService.useBrowserBackend(async (request) => {
    if (request.operation !== 'artifact') return demo.exchange(request)
    expect(request.offset).toBe(written)
    const next = written + size
    return {
      version: 1,
      operation: 'artifact',
      result: {
        name: 'large.bin',
        media_type: 'application/octet-stream',
        data,
        artifact_revision: 'v1',
        next_offset: next === 33 * size ? null : next,
      },
    }
  })
  await workflowService.downloadArtifact('run-1', {
    name: 'large.bin',
    node_path: ['1'],
  })
  expect(written).toBe(33 * size)
  expect(writer.close).toHaveBeenCalledOnce()
})
