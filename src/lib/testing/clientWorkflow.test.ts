import { expect, it } from 'vitest'
import {
  openEditorWorkflow,
  saveEditorWorkflow,
} from '../../../protocol/client/workflow'
import { editorSource } from '../../../protocol/workflow.mjs'
import portable from '../../../schemas/examples/portable-workflow.json'
import type { SavedWorkflow } from '../types/executionService'

it('opens and saves a public snapshot in Node without live definitions', () => {
  const saved = { ...portable, version: 1 } satisfies SavedWorkflow
  const offline = { __backend: { id: 'portable' } }
  const { network, definitions } = openEditorWorkflow(saved, offline)
  expect(definitions).toHaveProperty('int')
  expect(
    saveEditorWorkflow({ ...network, [editorSource]: saved }, offline).workflow
  ).toEqual(saved.workflow)
})

it('rejects invalid local overrides before encoding and identifies the field owner', () => {
  const definition = {
    type: 'example',
    inputs: [],
    outputs: [],
    arguments: [],
    configuration: {},
    configuration_schema: { type: 'object', required: ['Mesh'] },
  }
  expect(() =>
    saveEditorWorkflow(
      {
        workflow: {
          nodes: { 0: { type: 'example', name: 'Solver' } },
          edges: {},
        },
      },
      { __backend: { id: 'local' }, example: definition }
    )
  ).toThrow(/Solver.*Mesh/)
})
