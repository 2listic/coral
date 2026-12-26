import { openWorkflow, saveWorkflow } from '../../../protocol/workflow.mjs'
import { canvasRegistry, publicRegistry } from '../../../protocol/registry.mjs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import {
  importGraphFromProtocol,
  parseGraphWithQualifiedIds,
} from '../graph/graphParser'
import { getEdgesSnapshot, getNodesSnapshot } from '../stores/nodes.svelte'
import {
  getRegistryBackend,
  setServiceRegistry,
} from '../stores/registryStore.svelte'
import { protocolErrors } from './protocolSchemas'

it('round-trips an offline graph using its native registry fixture', async () => {
  const fixture = resolve('test_files/protocol-mock')
  const registry = JSON.parse(
    await readFile(join(fixture, 'registry.json'), 'utf8')
  )
  expect(protocolErrors('native-registry', registry)).toEqual([])
  const published = publicRegistry(registry)
  expect(published['mock::sink']).not.toHaveProperty('type')
  expect(setServiceRegistry(canvasRegistry(published))).toEqual([])

  const graph = JSON.parse(
    await readFile(join(fixture, 'network.json'), 'utf8')
  )
  const imported = await importGraphFromProtocol(graph)
  expect(imported.invalidEdges).toEqual([])
  expect(getNodesSnapshot().map(({ data }) => data.type)).toEqual([
    'std::string',
    'mock::sink',
  ])
  expect(getEdgesSnapshot()).toHaveLength(1)

  const identity = getRegistryBackend()
  expect(identity).toEqual(graph.backend)
  const exported = parseGraphWithQualifiedIds(
    getNodesSnapshot(),
    getEdgesSnapshot(),
    identity
  )
  expect(exported.backend).toEqual(graph.backend)
  const saved = saveWorkflow({ ...exported, version: 1 }, registry)
  expect(protocolErrors('workflow-v1', saved)).toEqual([])
  const native = openWorkflow(saved, registry).network
  expect(
    protocolErrors('network-execution', {
      ...exported,
      workflow: { ...exported.workflow, edges: native.workflow.edges },
    })
  ).toEqual([])
  expect(native.workflow.edges).toEqual(graph.workflow.edges)
})
