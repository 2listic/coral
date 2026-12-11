import { expect, it, vi } from 'vitest'
import { getNodes, setNodes } from '../stores/nodes.svelte'
import { parameterNodeEditorState as editor } from '../stores/parameterNodeEditor.svelte'
import { workflowService } from '../stores/workflowService.svelte'
import { setServiceRegistry } from '../stores/registryStore.svelte'
import type { ParameterLeaf, ParameterTree } from '../types/parameterTypes'

it('edits inherited fields on an arbitrary node and saves only overrides and exposed values', async () => {
  const field = (value: string): ParameterLeaf => ({
    value,
    default_value: value,
    documentation: '',
    editor: { kind: 'text' },
  })
  const definition = {
    type: 'demo::Mesh',
    node_type: 'function',
    configuration_preview: true,
    configuration_exposable: true,
    inputs: [],
    outputs: [],
    arguments: [],
    configuration: { label: field('mesh') },
  }
  setServiceRegistry({ [definition.type]: definition })
  setNodes([{ id: 'm', position: { x: 0, y: 0 }, data: definition }])
  vi.spyOn(workflowService, 'operations', 'get').mockReturnValue([
    'resolve_files',
  ])
  const resolve = vi.spyOn(workflowService, 'resolveFiles').mockResolvedValue({
    message: 'Mesh settings',
    inherited_configuration: {
      Mesh: { width: field('1'), height: field('2'), depth: field('3') },
    },
  })
  try {
    editor.openConfiguration('Mesh', definition.configuration, {
      nodeId: 'm',
      configurationExposable: true,
      exposures: [
        {
          path: ['Mesh', 'height'],
          type: 'string',
          input: true,
          output: false,
        },
      ],
    })
    await vi.waitFor(() =>
      expect(editor.document?.parameters.Mesh).toBeDefined()
    )
    expect(resolve).toHaveBeenCalledWith('demo::Mesh', {
      inputs: {},
      outputs: {},
    })
    const mesh = editor.document!.parameters.Mesh as ParameterTree
    const width = mesh.width as ParameterLeaf
    width.value = '4'
    await editor.save()
    expect(getNodes()[0].data.configuration).toEqual({
      label: field('mesh'),
      Mesh: { width: { ...field('1'), value: '4' }, height: field('2') },
    })
  } finally {
    editor.close()
    setNodes([])
    vi.restoreAllMocks()
  }
})
