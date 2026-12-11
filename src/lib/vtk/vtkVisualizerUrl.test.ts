import { describe, expect, it } from 'vitest'
import { buildVtkVisualizerUrl } from './vtkVisualizerUrl'

describe('VTK visualizer deep links', () => {
  it('passes the shared dataset path to the visualizer', () => {
    const url = new URL(
      buildVtkVisualizerUrl(
        'https://visualizer.example/my-app',
        '{workdir}/inputs/ADAN 56.vtk'
      )
    )

    expect(url.pathname).toBe('/my-app/api/open')
    expect(url.searchParams.get('file')).toBe('inputs/ADAN 56.vtk')
  })

  it('rejects absolute and escaping file names', () => {
    expect(() =>
      buildVtkVisualizerUrl('http://localhost:8008', '/tmp/solution.vtu')
    ).toThrow(/relative/)
    expect(() =>
      buildVtkVisualizerUrl(
        'http://localhost:8008',
        '{workdir}/../solution.vtu'
      )
    ).toThrow(/remain inside/)
  })
})
