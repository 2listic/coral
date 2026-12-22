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
  expect(setServiceRegistry(registry)).toEqual([])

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
  expect(protocolErrors('network-execution', exported)).toEqual([])
})
