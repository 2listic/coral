/** Rebuild the editor's offline registry from the native CORAL fixture. */
import { readFile, writeFile } from 'node:fs/promises'
import { format } from 'prettier'
import { publicRegistry } from '../protocol/registry.mjs'

const source = new URL(
  '../test_files/native-default-nodes.json',
  import.meta.url
)
const target = new URL('../src/lib/data/defaultNodes.json', import.meta.url)
const native = JSON.parse(await readFile(source, 'utf8'))
const published = publicRegistry({
  ...native,
  __backend: { id: 'coral', type_matching: 'coral-cpp' },
})
await writeFile(
  target,
  await format(JSON.stringify(published), { parser: 'json' })
)
