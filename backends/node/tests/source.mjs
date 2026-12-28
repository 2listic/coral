// Expose pure translator functions to the existing Python unit fixtures. No
// test-only protocol operations are registered in the production service.
import { readFileSync } from 'node:fs'
import { diagnostic } from '../src/core.mjs'
import { configuration } from '../src/configuration.mjs'
import {
  parseCommands,
  propose,
  registered,
  pythonGraph,
  importSource,
} from '../src/source.mjs'
const operations = {
  parse: parseCommands,
  propose: (commands, options, tree) =>
    propose(commands, options, configuration(tree)),
  registered: (commands, tree, registry) =>
    registered(commands, configuration(tree), registry),
  python_graph: pythonGraph,
  import_source: (config, request, registry) =>
    importSource(config, request, () => registry),
}
const [operation, ...args] = JSON.parse(readFileSync(0, 'utf8'))
try {
  console.log(JSON.stringify({ result: await operations[operation](...args) }))
} catch (e) {
  console.log(JSON.stringify({ error: diagnostic(e) }))
}
