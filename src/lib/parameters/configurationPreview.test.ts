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
  const preview = {
    message: 'Mesh settings',
    inherited_configuration: {
      Mesh: { width: field('1'), height: field('2'), depth: field('3') },
    },
  }
  const resolve = vi
    .spyOn(workflowService, 'resolveFiles')
    .mockResolvedValue(preview)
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
    // The file was replaced while the modal was open. Validate against its new schema.
    resolve.mockResolvedValue({
      ...preview,
      configuration_schema: {
        properties: {
          Mesh: {
            required: ['depth'],
            properties: { width: { properties: { value: { enum: ['5'] } } } },
          },
        },
      },
    })
    await expect(editor.save()).rejects.toThrow('Mesh / width / value')
    expect(getNodes()[0].data.configuration).toEqual(definition.configuration)
    width.value = '5'
    await editor.save()
    expect(getNodes()[0].data.configuration).toEqual({
      label: field('mesh'),
      Mesh: { width: { ...field('1'), value: '5' }, height: field('2') },
    })
  } finally {
    editor.close()
    setNodes([])
    vi.restoreAllMocks()
  }
})

it('restores schema-backed controls and clears a reset override on save', async () => {
  const field = (value: string): ParameterLeaf => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  })
  const enabled = { ...field('true'), editor: { kind: 'boolean' } }
  const mode = {
    ...field('fast'),
    editor: { kind: 'selection', choices: ['fast', 'accurate'] },
  }
  const definition = {
    type: 'demo::Solver',
    node_type: 'void_function',
    configuration_exposable: true,
    configuration_schema: { required: ['Solver'] },
    inputs: [],
    outputs: [],
    arguments: [],
    configuration: { Solver: { enabled, mode } },
  }
  const overrides = {
    Solver: { enabled: field('false'), mode: field('accurate') },
    Note: field('keep'),
  }
  setServiceRegistry({ [definition.type]: definition })
  setNodes([
    {
      id: 'solver',
      position: { x: 0, y: 0 },
      data: { ...definition, configuration: overrides },
    },
  ])
  try {
    editor.openConfiguration('Solver', overrides, {
      nodeId: 'solver',
      configurationExposable: true,
    })
    expect(editor.document?.parameters.Solver).toEqual({
      enabled: { ...enabled, value: 'false' },
      mode: { ...mode, value: 'accurate' },
    })
    const defaults = editor.configurationDefaults
    expect(defaults).toEqual(definition.configuration)
    editor.resetConfigurationEntry(
      {
        ...editor.document!.parameters,
        Solver: {
          ...(editor.document!.parameters.Solver as ParameterTree),
          enabled,
        },
      },
      ['Solver', 'enabled']
    )
    await editor.save()
    expect(getNodes()[0].data.configuration).toEqual({
      Solver: { mode: { ...mode, value: 'accurate' } },
      Note: field('keep'),
    })
  } finally {
    editor.close()
    setNodes([])
  }
})

it('keeps edited template values across a new connection and releases them on reset', async () => {
  const field = (value: string): ParameterLeaf => ({
    value,
    default_value: value,
    documentation: '',
    editor: { kind: 'text' },
  })
  const initial = {
    parameters: {
      Resolution: { degree: field('1'), inherited: field('2') },
      material: field('Ogden'),
    },
  }
  const definition = {
    type: 'demo::Deck',
    node_type: 'function',
    configuration_preview: true,
    inputs: [],
    outputs: [],
    arguments: [],
    configuration: { parameters: {} },
  }
  setServiceRegistry({ [definition.type]: definition })
  setNodes([{ id: 'd', position: { x: 0, y: 0 }, data: definition }])
  vi.spyOn(workflowService, 'operations', 'get').mockReturnValue([
    'resolve_files',
  ])
  const preview = vi
    .spyOn(workflowService, 'resolveFiles')
    .mockResolvedValue({ message: '', inherited_configuration: initial })
  const open = async (settings: ParameterTree) => {
    editor.openConfiguration('Deck', settings, { nodeId: 'd' })
    await vi.waitFor(() =>
      expect(
        editor.document?.kind === 'configuration' &&
          editor.document.preview?.loading
      ).toBe(false)
    )
  }
  try {
    await open(definition.configuration)
    editor.markEdited(['parameters', 'Resolution', 'degree'])
    editor.markEdited(['parameters', 'material'])
    await editor.save()
    const expected = {
      parameters: {
        Resolution: { degree: field('1') },
        material: field('Ogden'),
      },
    }
    expect(getNodes()[0].data.configuration).toEqual(expected)
    editor.close()
    preview.mockResolvedValue({
      message: 'Template resolved at execution',
      inherited_configuration: { parameters: {} },
    })
    await open(expected)
    await editor.save()
    expect(getNodes()[0].data.configuration).toEqual(expected)
    editor.close()
    preview.mockResolvedValue({ message: '', inherited_configuration: initial })
    await open(expected)
    editor.markEdited(['parameters', 'Resolution', 'degree'])
    editor.resetConfigurationEntry(initial, ['parameters', 'Resolution'])
    await editor.save()
    expect(getNodes()[0].data.configuration).toEqual({
      parameters: { material: field('Ogden') },
    })
  } finally {
    editor.close()
    setNodes([])
    vi.restoreAllMocks()
  }
})
