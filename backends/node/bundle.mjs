// Bundle the CLI and its dependencies. The worker starts this same entry point
// again, so neither the checkout nor a node_modules directory is needed at run time.
import { build } from 'esbuild'
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const output = resolve(process.argv[2] ?? join(root, 'out/node-backend'))
function copy(from, to = from) {
  const dest = join(output, to)
  mkdirSync(join(dest, '..'), { recursive: true })
  copyFileSync(join(root, from), dest)
}
for (const name of readdirSync(join(root, 'schemas')))
  if (name.endsWith('.schema.json')) copy('schemas/' + name)
copy('schemas/desktop/frontend-settings.schema.json')
copy('backends/node/bin/coral-backend', 'bin/coral-backend')
if (process.argv[3] === '--runtime') {
  const windows = process.platform === 'win32'
  const license = join(
    dirname(process.execPath),
    windows ? 'LICENSE' : '../LICENSE'
  )
  copyFileSync(
    process.execPath,
    join(output, 'bin', windows ? 'node.exe' : 'node')
  )
  if (existsSync(license)) copyFileSync(license, join(output, 'LICENSE.node'))
}
for (const name of [
  'archive_access',
  'parameter_access',
  'directory_guard',
  'artifact_access',
  'publish_files',
])
  copy('backends/python/src/' + name + '.py', 'host/' + name + '.py')

await build({
  entryPoints: [join(root, 'backends/node/src/main.mjs')],
  outfile: join(output, 'src/main.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  define: { 'import.meta.coralHostHelpers': JSON.stringify('../host/') },
  banner: {
    js: `import {createRequire as createNodeRequire} from 'node:module'
import {fileURLToPath as nodeFilePath} from 'node:url'
const require=createNodeRequire(import.meta.url)
const __dirname=nodeFilePath(new URL('../schemas/',import.meta.url))`,
  },
})
